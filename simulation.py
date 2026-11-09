"""SUMO simulation shared by the desktop controller and the local web viewer."""
from __future__ import annotations

import csv
import hashlib
import json
import math
import os
from pathlib import Path
import random
import shutil
import socket
import subprocess
import sys
import time
from collections import defaultdict, deque
from datetime import datetime

ROOT = Path(__file__).resolve().parent
if os.environ.get("SUMO_HOME"):
    sys.path.append(str(Path(os.environ["SUMO_HOME"]) / "tools"))
import traci
from traci import constants as tc

KINDS = ("motorcycle", "car", "pedestrian")
PRESETS = {
    "low": dict(zip(KINDS, (1200, 300, 600))),
    "medium": dict(zip(KINDS, (2400, 600, 1200))),
    "high": dict(zip(KINDS, (24000, 6000, 12000))),
}
STEP = 0.2
MAX_RATE = 100_000


def validate_demand(demand):
    if not isinstance(demand, dict) or set(demand) != set(KINDS):
        raise ValueError("Cần đủ ba lưu lượng: motorcycle, car, pedestrian.")
    result = {}
    for kind in KINDS:
        value = demand[kind]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{kind}: lưu lượng phải là số.")
        if not 0 <= value <= MAX_RATE or not math.isfinite(value):
            raise ValueError(f"{kind}: nhập giá trị từ 0 đến {MAX_RATE}/giờ.")
        result[kind] = float(value)
    return result


def validate_seed(seed):
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 2**31 - 1:
        raise ValueError("Seed phải là số nguyên từ 0 đến 2147483647.")
    return seed


def advance_demand(credits, demand, dt):
    counts = {}
    for kind in KINDS:
        credits[kind] += demand[kind] * dt / 3600
        counts[kind] = math.floor(credits[kind] + 1e-10)
        credits[kind] -= counts[kind]
    return counts


class Simulation:
    def __init__(self, *, gui=False, seed=42, demand=None, output_root=None):
        self.gui = gui
        self.seed = validate_seed(seed)
        self.demand = validate_demand(demand if demand is not None else PRESETS["medium"])
        self.output_root = Path(output_root) if output_root else ROOT / "runs"
        self.connection = None
        self.process = None
        self.status = "idle"
        self.message = "Sẵn sàng — lưu lượng là kịch bản giả định."
        self.run_dir = None
        self._files = []
        network = ROOT / "sumo" / "pilot.net.xml"
        self.network_id = hashlib.sha256(network.read_bytes()).hexdigest() if network.exists() else ""
        self._reset_counters()

    def _reset_counters(self):
        self.sim_time = 0.0
        self.credits = dict.fromkeys(KINDS, 0.0)
        self.issued = dict.fromkeys(KINDS, 0)
        self.inserted = deque()
        self.inserted_total = 0
        self.arrived_total = 0
        self.teleports = 0
        self.collisions = 0
        self.entities = []
        self.signals = []
        self.pending = 0
        self._next_stat = 1.0
        self._started_wall = None
        self.rngs = {kind: random.Random(self.seed + i) for i, kind in enumerate(KINDS)}

    def start(self):
        if self.connection:
            self.status = "running"
            self.message = "Đang chạy"
            return
        config = ROOT / "sumo" / "pilot.sumocfg"
        if not config.exists():
            raise RuntimeError("Chưa có mạng thí điểm. Chạy python scripts/build_network.py trước.")
        self._reset_counters()
        self.output_root.mkdir(parents=True, exist_ok=True)
        for old_dir in sorted((d for d in self.output_root.glob("20*-*") if d.is_dir()), key=lambda d: d.name)[:-20]:
            shutil.rmtree(old_dir, ignore_errors=True)
        self.run_dir = self.output_root / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        self.run_dir.mkdir()
        for name in ("pilot.sumocfg", "pilot.net.xml", "pilot.types.rou.xml", "pilot.routes.json", "pilot.manifest.json"):
            shutil.copy2(ROOT / "sumo" / name, self.run_dir / name)
        network_id = hashlib.sha256((self.run_dir / "pilot.net.xml").read_bytes()).hexdigest()
        route_bytes = (self.run_dir / "pilot.routes.json").read_bytes()
        build = json.loads((self.run_dir / "pilot.manifest.json").read_text(encoding="utf-8"))
        if build.get("networkId") != network_id or build.get("routesSha256") != hashlib.sha256(route_bytes).hexdigest():
            raise RuntimeError("Mạng và route không cùng phiên bản. Dừng phiên, dựng lại mạng rồi khởi động lại máy chủ.")
        self.network_id = network_id
        routes = json.loads(route_bytes)
        self.route_pools = {}
        self.origin_choices = {}
        for kind in KINDS:
            origins = defaultdict(list)
            for route in sorted(routes[kind], key=lambda r: r["id"]):
                if not route["edges"]:
                    raise ValueError(f"Route rỗng: {route['id']}")
                for _ in range(max(1, int(route.get("weight", 1)))):
                    origins[route["edges"][0]].append(route)
            if not origins:
                raise ValueError(f"Không có route cho {kind}.")
            self.route_pools[kind] = dict(sorted(origins.items()))
            self.origin_choices[kind] = [
                edge for edge, pool in self.route_pools[kind].items()
                for _ in range(len(pool))
            ]
        self._log = (self.run_dir / "sumo.log").open("w", encoding="utf-8")
        self._demand_log = (self.run_dir / "demand.jsonl").open("w", encoding="utf-8")
        self._departures_log = (self.run_dir / "departures.jsonl").open("w", encoding="utf-8")
        self._stats_file = (self.run_dir / "statistics.csv").open("w", encoding="utf-8", newline="")
        self._files = [self._log, self._demand_log, self._departures_log, self._stats_file]
        self._stats = csv.writer(self._stats_file)
        self._stats.writerow(["simTime", "motorcycle", "car", "pedestrian", "pending", "insertedLast60", "halting", "meanSpeed", "issuedMotorcycle", "issuedCar", "issuedPedestrian"])
        binary = shutil.which("sumo-gui" if self.gui else "sumo")
        if not binary:
            self.close()
            raise RuntimeError("Không tìm thấy SUMO. Thêm SUMO/bin vào PATH.")
        with socket.socket() as port_socket:
            port_socket.bind(("127.0.0.1", 0))
            port = port_socket.getsockname()[1]
        command = [binary, "-c", str(self.run_dir / "pilot.sumocfg"), "--remote-port", str(port),
                   "--seed", str(self.seed), "--no-step-log", "true", "--duration-log.disable", "true",
                   "--tripinfo-output", str(self.run_dir / "tripinfo.xml"),
                   "--tripinfo-output.write-unfinished", "true"]
        if self.gui:
            command += ["--start", "--quit-on-end"]
        self.process = subprocess.Popen(command, stdout=self._log, stderr=self._log)
        try:
            self.connection = traci.connect(port=port, host="127.0.0.1", numRetries=20,
                                             waitBetweenRetries=0.1, proc=self.process)
            self.connection._socket.settimeout(10)
            for kind in ("motorcycle", "car"):
                for route in sorted(routes[kind], key=lambda r: r["id"]):
                    self.connection.route.add(route["id"], route["edges"])
            self.dimensions = {kind: (self.connection.vehicletype.getLength(kind),
                                      self.connection.vehicletype.getWidth(kind)) for kind in KINDS}
            version = self.connection.getVersion()
            manifest = {"seed": self.seed, "initialDemand": self.demand, "stepLength": STEP,
                        "sumoVersion": version, "syntheticDemand": True,
                        "networkSha256": self.network_id}
            self._write_json(self.run_dir / "manifest.json", manifest)
            self._record_demand()
            self._started_wall = time.perf_counter()
            self.status = "running"
            self.message = "Đang chạy"
        except Exception:
            self.close()
            raise

    @staticmethod
    def _write_json(path, data):
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def _record_demand(self):
        self._demand_log.write(json.dumps({"simTime": self.sim_time, "demand": self.demand}) + "\n")
        self._demand_log.flush()

    def set_demand(self, demand):
        self.demand = validate_demand(demand)
        if self.connection:
            self._record_demand()
        self.message = "Đã cập nhật nhu cầu cho bước tiếp theo."

    def pause(self):
        if self.connection:
            self.status = "paused"
            self.message = "Tạm dừng"

    def reset(self, seed=None):
        if seed is not None:
            self.seed = validate_seed(seed)
        self.close()
        self.start()

    def step(self):
        if self.status != "running" or not self.connection:
            return
        c = self.connection
        counts = advance_demand(self.credits, self.demand, STEP)
        for kind, count in counts.items():
            for _ in range(count):
                rng = self.rngs[kind]
                pools = self.route_pools[kind]
                origin = rng.choice(self.origin_choices[kind])
                route = rng.choice(pools[origin])
                object_id = f"{kind}_{self.issued[kind]:07d}"
                if kind == "pedestrian":
                    start_pos = route.get("startPos", 0)
                    max_pos = route.get("maxStartPos", start_pos)
                    pos = rng.uniform(start_pos, max_pos) if max_pos > start_pos else start_pos
                    c.person.add(object_id, route["edges"][0], pos, typeID=kind)
                    c.person.appendWalkingStage(object_id, route["edges"], route.get("endPos", -1))
                else:
                    c.vehicle.add(object_id, route["id"], typeID=kind, departLane="best", departPos="free", departSpeed="max")
                self.issued[kind] += 1
                self._departures_log.write(json.dumps({"simTime": round(self.sim_time, 6), "id": object_id,
                                                       "route": route["id"]}) + "\n")
        c.simulationStep()
        self.sim_time = c.simulation.getTime()
        departed = c.simulation.getDepartedIDList()
        self.inserted_total += len(departed)
        if departed:
            self.inserted.append((self.sim_time, len(departed)))
        while self.inserted and self.inserted[0][0] <= self.sim_time - 60:
            self.inserted.popleft()
        self.arrived_total += c.simulation.getArrivedNumber()
        self.teleports += c.simulation.getStartingTeleportNumber()
        self.collisions += c.simulation.getCollidingVehiclesNumber()
        for object_id in departed:
            c.vehicle.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_TYPE])
        for object_id in c.simulation.getDepartedPersonIDList():
            c.person.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED])
        self.entities = []
        for domain, pedestrian in ((c.vehicle, False), (c.person, True)):
            for object_id, values in domain.getAllSubscriptionResults().items():
                if not values or tc.VAR_POSITION not in values:
                    continue
                kind = "pedestrian" if pedestrian else values[tc.VAR_TYPE]
                length, width = self.dimensions[kind]
                x, y = values[tc.VAR_POSITION]
                self.entities.append({"id": object_id, "type": kind, "x": x, "y": y,
                                      "angle": values[tc.VAR_ANGLE], "speed": values[tc.VAR_SPEED],
                                      "length": length, "width": width})
        self.pending = len(c.simulation.getPendingVehicles())
        if self.sim_time + 1e-8 >= self._next_stat:
            self.signals = [{"id": light, "state": c.trafficlight.getRedYellowGreenState(light)}
                            for light in c.trafficlight.getIDList()]
            state = self.snapshot()
            m = state["metrics"]
            self._stats.writerow([self.sim_time, *(m["active"][k] for k in KINDS), self.pending,
                                  m["insertedLast60"], m["halting"], m["meanSpeed"],
                                  *(self.issued[k] for k in KINDS)])
            self._stats_file.flush()
            self._departures_log.flush()
            self._next_stat += 1

    def snapshot(self):
        active = dict.fromkeys(KINDS, 0)
        vehicles = []
        for entity in self.entities:
            active[entity["type"]] += 1
            if entity["type"] != "pedestrian":
                vehicles.append(entity)
        metrics = {"active": active, "pending": self.pending,
                   "insertedLast60": sum(count for _, count in self.inserted),
                   "halting": sum(e["speed"] < 0.1 for e in vehicles),
                   "meanSpeed": sum(e["speed"] for e in vehicles) / len(vehicles) if vehicles else 0,
                   "issued": self.issued.copy(), "insertedTotal": self.inserted_total,
                   "arrivedTotal": self.arrived_total, "teleports": self.teleports,
                   "collisions": self.collisions}
        return {"type": "state", "status": self.status, "simTime": self.sim_time,
                "networkId": self.network_id, "runId": self.run_dir.name if self.connection else None,
                "demand": self.demand.copy(), "seed": self.seed, "entities": self.entities,
                "metrics": metrics, "signals": self.signals, "message": self.message}

    def close(self):
        if self.connection:
            try:
                self.connection.close(wait=False)
            except (OSError, traci.exceptions.TraCIException, traci.exceptions.FatalTraCIError):
                pass
            finally:
                # TraCI can fail sending CMD_CLOSE before closing its socket after SUMO exits.
                if self.connection._socket is not None:
                    self.connection._socket.close()
                    self.connection._socket = None
            self.connection = None
        if self.process:
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.terminate()
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
            self.process = None
        if self.run_dir and self._files:
            elapsed = time.perf_counter() - self._started_wall if self._started_wall else 0
            summary = {"simTime": self.sim_time, "wallSeconds": elapsed,
                       "realtimeFactor": self.sim_time / elapsed if elapsed else 0,
                       "metrics": self.snapshot()["metrics"], "status": self.status,
                       "message": self.message}
            self._write_json(self.run_dir / "summary.json", summary)
        for file in self._files:
            file.close()
        self._files = []
        self.status = "idle"

    def fail(self, error):
        self.message = f"{error} — xem sumo.log trong thư mục lần chạy."
        self.status = "error"
        self.close()
        self.status = "error"

