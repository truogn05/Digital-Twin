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

HUST_CORRIDOR_WAYS = frozenset({"856290137", "856290140", "856290142", "856290143"})
CAMPUS_INTERNAL_WAYS = HUST_CORRIDOR_WAYS | frozenset({
    "905363915", "1217463137", "1217463138", "1217463139", "36730545", "179997645", "856290146",
    "183423974", "596802417", "708550654", "1106598502", "1106598504", "1196399806",
    "1206943184", "1206943185", "1445974102", "9990000001", "9990000002",
    "596802413", "596802451", "596802481", "787639813", "824886232",
    "1106598510", "1106598512", "1106598524", "1106598535",
    "1196399741", "1196399742", "1196399743", "1196399756",
    "1206423369", "1206423371", "1206423374", "1206532587", "1206532588",
    "1206838360", "1207074263", "1207074264", "1207215781", "1207215785", "1207503723",
    "9990000003", "9990000004", "9990000005", "9990000006", "9990000007",
    "596802431", "1222990805", "897520484", "12229908061", "12229908062",
})
CAMPUS_PED_SUBKINDS = frozenset({"campus_walk", "campus_midblock_cross", "campus_lane_walk"})
PED_VTYPE_MAX_SPEEDS = {
    "pedestrian": 1.4,
    "ped_normal": 1.35,
    "ped_fast": 1.65,
    "ped_slow": 1.05,
    "ped_jaywalker": 1.45,
    "ped_rash": 1.6,
}
PED_VTYPES_SAFE = ("ped_normal", "ped_normal", "ped_fast", "ped_slow")
PED_VTYPES_CAMPUS = ("ped_normal", "ped_fast", "ped_slow", "ped_jaywalker")
PED_VTYPES_JAYWALK = ("ped_normal", "ped_fast", "ped_slow", "ped_jaywalker", "ped_jaywalker", "ped_rash")

MAX_ACTIVE_MIDBLOCK_CROSSERS = 8
CORRIDOR_CONGESTED_VEHICLES = 6
CORRIDOR_MIN_SPEED = 3.0
CAMPUS_COLLISION_RADIUS = 1.5
CAMPUS_COLLISION_COOLDOWN = 5.0
CAMPUS_INCIDENT_DURATION = 1.5


def _way_id(edge_id: str) -> str:
    return edge_id.lstrip("-").split("#")[0].split(".")[0]


def _is_campus_road(road_id: str) -> bool:
    if not road_id:
        return False
    if road_id.lstrip(":-").startswith(("cross_", "med_")):
        return True
    return _way_id(road_id) in CAMPUS_INTERNAL_WAYS


def select_dwell_entities(dwell_points, pedestrian_demand, seed, ped_dimensions):
    """Deterministically populate stationary sitting students inside campus plazas."""
    if not dwell_points or pedestrian_demand <= 0:
        return []
    ordered = list(dwell_points)
    random.Random(seed + 97).shuffle(ordered)
    target = min(len(ordered), max(1, round(len(ordered) * min(1.0, pedestrian_demand / 1800.0))))
    ped_len, ped_wid = ped_dimensions
    return [
        {
            "id": f"dwell_{idx:03d}",
            "type": "pedestrian",
            "x": float(pt["x"]),
            "y": float(pt["y"]),
            "angle": float(pt.get("angle", 0.0)),
            "speed": 0.0,
            "length": ped_len,
            "width": ped_wid,
            "pose": "sit",
        }
        for idx, pt in enumerate(ordered[:target])
    ]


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
        self.dimensions = {"motorcycle": (2.0, 0.8), "car": (4.5, 1.8), "pedestrian": (0.5, 0.5)}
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
        self.campus_collisions = 0
        self.throttled_crossings = 0
        self.entities = []
        self.signals = []
        self.pending = 0
        self._next_stat = 1.0
        self._started_wall = None
        self._dwell_points = []
        self._dwell_entities = []
        self._campus_walk_routes = []
        self._campus_corridor_edges = []
        self._corridor_congested = False
        self._available_ped_vtypes = set()
        self._tracked_midblock_peds = {}
        self._ped_subkinds = {}
        self._ped_base_speeds = {}
        self._paused_peds = {}
        self._collision_cooldown = {}
        self._incident_until = {}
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
        self._dwell_points = list(build.get("dwellPoints") or [])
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
        self._campus_walk_routes = [
            route
            for route in sorted(routes["pedestrian"], key=lambda r: r["id"])
            if route.get("subkind") == "campus_walk"
            for _ in range(max(1, int(route.get("weight", 1))))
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
            self._available_ped_vtypes = set(self.connection.vehicletype.getIDList())
            self._campus_corridor_edges = [
                eid for eid in sorted(self.connection.edge.getIDList())
                if not eid.startswith(":") and _way_id(eid) in HUST_CORRIDOR_WAYS
            ]
            for eid in self._campus_corridor_edges:
                self.connection.edge.subscribe(eid, [tc.LAST_STEP_VEHICLE_NUMBER, tc.LAST_STEP_MEAN_SPEED])
            self._refresh_dwell_entities()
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

    def _refresh_dwell_entities(self):
        self._dwell_entities = select_dwell_entities(
            self._dwell_points,
            self.demand["pedestrian"],
            self.seed,
            self.dimensions["pedestrian"],
        )
        moving = [e for e in self.entities if e.get("pose") != "sit"]
        self.entities = moving + self._dwell_entities

    def _record_demand(self):
        self._demand_log.write(json.dumps({"simTime": self.sim_time, "demand": self.demand}) + "\n")
        self._demand_log.flush()

    def set_demand(self, demand):
        self.demand = validate_demand(demand)
        if self.connection:
            self._refresh_dwell_entities()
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

    def _should_throttle_midblock(self):
        return len(self._tracked_midblock_peds) >= MAX_ACTIVE_MIDBLOCK_CROSSERS or self._corridor_congested

    def _choose_ped_vtype(self, subkind, rng):
        if subkind in {"campus_midblock_cross", "campus_lane_walk"}:
            pool = PED_VTYPES_JAYWALK
        elif subkind == "campus_walk":
            pool = PED_VTYPES_CAMPUS
        else:
            pool = PED_VTYPES_SAFE
        if self._available_ped_vtypes:
            candidates = [vt for vt in pool if vt in self._available_ped_vtypes]
            if candidates:
                return rng.choice(candidates)
        return "pedestrian"

    def _select_ped_route_and_type(self, rng):
        origin = rng.choice(self.origin_choices["pedestrian"])
        route = rng.choice(self.route_pools["pedestrian"][origin])
        subkind = route.get("subkind", "external")
        if subkind == "campus_midblock_cross" and self._should_throttle_midblock() and self._campus_walk_routes:
            route = rng.choice(self._campus_walk_routes)
            subkind = route.get("subkind", "campus_walk")
            self.throttled_crossings += 1
        return route, self._choose_ped_vtype(subkind, rng)

    def _update_corridor_congestion(self):
        if not self.connection or not self._campus_corridor_edges:
            self._corridor_congested = False
            return
        results = self.connection.edge.getAllSubscriptionResults()
        total_vehicles = 0
        weighted_speed = 0.0
        local_jam = False
        for eid in self._campus_corridor_edges:
            vals = results.get(eid)
            if not vals:
                continue
            count = int(vals.get(tc.LAST_STEP_VEHICLE_NUMBER, 0))
            if count <= 0:
                continue
            speed = float(vals.get(tc.LAST_STEP_MEAN_SPEED, 0.0))
            if count >= 3 and speed < CORRIDOR_MIN_SPEED:
                local_jam = True
            total_vehicles += count
            weighted_speed += count * speed
        mean_corridor_speed = (weighted_speed / total_vehicles) if total_vehicles else CORRIDOR_MIN_SPEED
        self._corridor_congested = local_jam or (
            total_vehicles >= CORRIDOR_CONGESTED_VEHICLES and mean_corridor_speed < CORRIDOR_MIN_SPEED
        )

    def _release_paused_pedestrians(self):
        expired = [pid for pid, (restore_at, _) in self._paused_peds.items() if self.sim_time >= restore_at]
        for pid in expired:
            _, base_speed = self._paused_peds.pop(pid)
            if self.connection:
                try:
                    self.connection.person.setSpeed(pid, base_speed)
                except traci.exceptions.TraCIException:
                    pass

    def _resolve_campus_collisions(self, moving_entities, ped_roads, moto_roads):
        self._collision_cooldown = {
            key: exp for key, exp in self._collision_cooldown.items() if self.sim_time < exp
        }
        self._incident_until = {
            eid: exp for eid, exp in self._incident_until.items() if self.sim_time < exp
        }
        campus_motos = [
            e for e in moving_entities
            if e["type"] == "motorcycle" and e["speed"] >= 1.5 and _is_campus_road(moto_roads.get(e["id"], ""))
        ]
        campus_peds = [
            e for e in moving_entities
            if e["type"] == "pedestrian"
            and (_is_campus_road(ped_roads.get(e["id"], "")) or self._ped_subkinds.get(e["id"]) in CAMPUS_PED_SUBKINDS)
        ]
        if not campus_motos or not campus_peds:
            return
        for moto in campus_motos:
            mx, my, mid = moto["x"], moto["y"], moto["id"]
            for ped in campus_peds:
                pid = ped["id"]
                if abs(mx - ped["x"]) > CAMPUS_COLLISION_RADIUS or abs(my - ped["y"]) > CAMPUS_COLLISION_RADIUS:
                    continue
                if math.hypot(mx - ped["x"], my - ped["y"]) > CAMPUS_COLLISION_RADIUS:
                    continue
                if (mid, pid) in self._collision_cooldown or (pid, "*") in self._collision_cooldown:
                    continue
                self.campus_collisions += 1
                cool_until = self.sim_time + CAMPUS_COLLISION_COOLDOWN
                inc_until = self.sim_time + CAMPUS_INCIDENT_DURATION
                self._collision_cooldown[(mid, pid)] = cool_until
                self._collision_cooldown[(pid, "*")] = cool_until
                self._incident_until[mid] = inc_until
                self._incident_until[pid] = inc_until
                if self.connection:
                    try:
                        base_speed = self._ped_base_speeds.get(pid, 1.35)
                        self.connection.person.setSpeed(pid, 0.05)
                        self._paused_peds[pid] = (inc_until, base_speed)
                    except traci.exceptions.TraCIException:
                        pass
                    try:
                        self.connection.vehicle.slowDown(mid, 0.8, 1.0)
                    except traci.exceptions.TraCIException:
                        pass

    def step(self):
        if self.status != "running" or not self.connection:
            return
        c = self.connection
        counts = advance_demand(self.credits, self.demand, STEP)
        for kind, count in counts.items():
            for _ in range(count):
                rng = self.rngs[kind]
                object_id = f"{kind}_{self.issued[kind]:07d}"
                if kind == "pedestrian":
                    route, ped_vtype = self._select_ped_route_and_type(rng)
                    subkind = route.get("subkind", "external")
                    start_pos = route.get("startPos", 0)
                    max_pos = route.get("maxStartPos", start_pos)
                    pos = rng.uniform(start_pos, max_pos) if max_pos > start_pos else start_pos
                    c.person.add(object_id, route["edges"][0], pos, typeID=ped_vtype)
                    c.person.appendWalkingStage(object_id, route["edges"], route.get("endPos", -1))
                    self._ped_subkinds[object_id] = subkind
                    self._ped_base_speeds[object_id] = PED_VTYPE_MAX_SPEEDS.get(ped_vtype, 1.4)
                    if subkind == "campus_midblock_cross":
                        self._tracked_midblock_peds[object_id] = False
                else:
                    pools = self.route_pools[kind]
                    origin = rng.choice(self.origin_choices[kind])
                    route = rng.choice(pools[origin])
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
            c.vehicle.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_TYPE, tc.VAR_ROAD_ID])
        for object_id in c.simulation.getDepartedPersonIDList():
            c.person.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_ROAD_ID])
        self._update_corridor_congestion()
        self._release_paused_pedestrians()
        moving_entities = []
        moto_roads = {}
        ped_roads = {}
        person_results = c.person.getAllSubscriptionResults()
        for pid in list(self._tracked_midblock_peds):
            if pid in person_results:
                self._tracked_midblock_peds[pid] = True
            elif self._tracked_midblock_peds[pid]:
                self._tracked_midblock_peds.pop(pid, None)
        for pid in list(self._ped_subkinds):
            if pid not in person_results and pid not in self._tracked_midblock_peds and int(pid.split("_")[1]) < self.issued["pedestrian"] - 200:
                self._ped_subkinds.pop(pid, None)
                self._ped_base_speeds.pop(pid, None)
                self._paused_peds.pop(pid, None)
        for domain, pedestrian in ((c.vehicle, False), (c.person, True)):
            results = person_results if pedestrian else domain.getAllSubscriptionResults()
            for object_id, values in results.items():
                if not values or tc.VAR_POSITION not in values:
                    continue
                kind = "pedestrian" if pedestrian else values[tc.VAR_TYPE]
                length, width = self.dimensions[kind]
                x, y = values[tc.VAR_POSITION]
                road_id = values.get(tc.VAR_ROAD_ID, "")
                if pedestrian:
                    ped_roads[object_id] = road_id
                elif kind == "motorcycle":
                    moto_roads[object_id] = road_id
                moving_entities.append({
                    "id": object_id,
                    "type": kind,
                    "x": x,
                    "y": y,
                    "angle": values[tc.VAR_ANGLE],
                    "speed": values[tc.VAR_SPEED],
                    "length": length,
                    "width": width,
                })
        self._resolve_campus_collisions(moving_entities, ped_roads, moto_roads)
        for entity in moving_entities:
            if self.sim_time < self._incident_until.get(entity["id"], -1.0):
                entity["incident"] = True
        self.entities = moving_entities + self._dwell_entities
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
                   "collisions": self.collisions, "campusCollisions": self.campus_collisions}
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

