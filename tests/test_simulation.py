import json
import hashlib
import math
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from simulation import (
    KINDS,
    MAX_ACTIVE_MIDBLOCK_CROSSERS,
    PED_VTYPES_CAMPUS,
    PED_VTYPES_JAYWALK,
    PRESETS,
    ROOT,
    Simulation,
    advance_demand,
    select_dwell_entities,
    validate_demand,
    validate_seed,
)
from run import handle_command


class DemandTests(unittest.TestCase):
    def test_idle_snapshot_identifies_network_but_has_no_run(self):
        state = Simulation().snapshot()
        self.assertEqual(state["networkId"], hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest())
        self.assertIsNone(state["runId"])

    def test_mixed_network_or_routes_rejected_before_launch(self):
        for broken in ("networkId", "routesSha256"):
            with self.subTest(broken=broken), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                (root / "sumo").mkdir()
                network = b"<net/>"
                routes = b"{}"
                for name, data in (("pilot.net.xml", network), ("pilot.routes.json", routes),
                                   ("pilot.sumocfg", b"<configuration/>"), ("pilot.types.rou.xml", b"<routes/>")):
                    (root / "sumo" / name).write_bytes(data)
                manifest = {"networkId": hashlib.sha256(network).hexdigest(), "routesSha256": hashlib.sha256(routes).hexdigest()}
                manifest[broken] = "invalid"
                (root / "sumo/pilot.manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
                with patch("simulation.ROOT", root):
                    sim = Simulation()
                    with self.assertRaisesRegex(RuntimeError, "phiên bản"):
                        sim.start()
                    self.assertIsNone(sim.connection)
                    self.assertIsNone(sim.process)

    def test_fractional_rates_do_not_drift(self):
        rates = dict(zip(KINDS, (1234.5, 27, 0.1)))
        credits = dict.fromkeys(KINDS, 0.0)
        counts = dict.fromkeys(KINDS, 0)
        for _ in range(18000):
            for kind, n in advance_demand(credits, rates, 0.2).items():
                counts[kind] += n
        for kind in KINDS:
            self.assertLess(abs(counts[kind] - rates[kind]), 1.000001)

    def test_rate_changes_and_zero(self):
        credits = dict.fromkeys(KINDS, 0.0)
        total = dict.fromkeys(KINDS, 0)
        for rate in (3600, 7200, 0):
            before = total.copy()
            for _ in range(50):
                for kind, n in advance_demand(credits, dict.fromkeys(KINDS, rate), .2).items():
                    total[kind] += n
            self.assertEqual(total["car"] - before["car"], rate // 360)

    def test_validation_at_control_boundary(self):
        for value in (-1, math.inf, math.nan, True, "600", 100001, 10**400):
            with self.subTest(value=value), self.assertRaises(ValueError):
                validate_demand({**PRESETS["low"], "car": value})
        with self.assertRaises(ValueError):
            validate_demand({"car": 1})
        for seed in (-1, True, 1.2, 2**31):
            with self.assertRaises(ValueError):
                validate_seed(seed)

    def test_invalid_command_does_not_change_demand(self):
        sim = Simulation()
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "delete", "demand": PRESETS["low"]})
        self.assertEqual(sim.demand, PRESETS["medium"])
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "reset", "demand": PRESETS["low"], "seed": -1})
        self.assertEqual(sim.demand, PRESETS["medium"])
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "resume", "demand": PRESETS["low"]})
        self.assertEqual(sim.demand, PRESETS["medium"])

    def test_crossing_gatekeeper_throttles_when_capped_or_congested(self):
        sim = Simulation()
        sim._available_ped_vtypes = {"pedestrian", "ped_normal", "ped_fast", "ped_slow", "ped_jaywalker", "ped_rash"}
        mid_route = {"id": "ped_mid", "edges": ["856290137#0"], "subkind": "campus_midblock_cross"}
        walk_route = {"id": "ped_walk", "edges": ["1206532587"], "subkind": "campus_walk"}
        sim.route_pools = {"pedestrian": {"856290137#0": [mid_route]}}
        sim.origin_choices = {"pedestrian": ["856290137#0"]}
        sim._campus_walk_routes = [walk_route]

        route_open, vt_open = sim._select_ped_route_and_type(sim.rngs["pedestrian"])
        self.assertEqual(route_open["id"], "ped_mid")
        self.assertIn(vt_open, PED_VTYPES_JAYWALK)
        self.assertEqual(sim.throttled_crossings, 0)

        sim._tracked_midblock_peds = {f"p_{i}": True for i in range(MAX_ACTIVE_MIDBLOCK_CROSSERS)}
        route_capped, vt_capped = sim._select_ped_route_and_type(sim.rngs["pedestrian"])
        self.assertEqual(route_capped["id"], "ped_walk")
        self.assertIn(vt_capped, PED_VTYPES_CAMPUS)
        self.assertEqual(sim.throttled_crossings, 1)

        sim._tracked_midblock_peds = {}
        sim._campus_corridor_edges = ["856290137#0", "856290140#0"]
        sim.connection = MagicMock()
        sim.connection.edge.getAllSubscriptionResults.return_value = {
            "856290137#0": {0x10: 4, 0x11: 2.1},
            "856290140#0": {0x10: 3, 0x11: 2.4},
        }
        sim._update_corridor_congestion()
        self.assertTrue(sim._corridor_congested)
        route_jam, _ = sim._select_ped_route_and_type(sim.rngs["pedestrian"])
        self.assertEqual(route_jam["id"], "ped_walk")
        self.assertEqual(sim.throttled_crossings, 2)

    def test_gentle_campus_collision_cooldown_and_recovery(self):
        sim = Simulation()
        sim.connection = MagicMock()
        sim._ped_subkinds = {"ped_1": "campus_midblock_cross", "ped_ext": "external"}
        sim._ped_base_speeds = {"ped_1": 1.45, "ped_ext": 1.35}

        moving = [
            {"id": "moto_1", "type": "motorcycle", "x": 100.0, "y": 100.0, "angle": 90.0, "speed": 4.2, "length": 2.0, "width": 0.8},
            {"id": "ped_1", "type": "pedestrian", "x": 100.8, "y": 100.4, "angle": 0.0, "speed": 1.4, "length": 0.5, "width": 0.5},
            {"id": "moto_ext", "type": "motorcycle", "x": 10.0, "y": 10.0, "angle": 90.0, "speed": 6.0, "length": 2.0, "width": 0.8},
            {"id": "ped_ext", "type": "pedestrian", "x": 10.5, "y": 10.2, "angle": 0.0, "speed": 1.3, "length": 0.5, "width": 0.5},
        ]
        ped_roads = {"ped_1": "856290137#0", "ped_ext": "37370971#0"}
        moto_roads = {"moto_1": "856290137#0", "moto_ext": "37370971#0"}

        sim.sim_time = 10.0
        sim._resolve_campus_collisions(moving, ped_roads, moto_roads)
        self.assertEqual(sim.campus_collisions, 1)
        self.assertEqual(sim.collisions, 0)
        sim.connection.person.setSpeed.assert_called_once_with("ped_1", 0.05)
        sim.connection.vehicle.slowDown.assert_called_once_with("moto_1", 0.8, 1.0)
        self.assertGreater(sim._incident_until["ped_1"], sim.sim_time)
        self.assertGreater(sim._incident_until["moto_1"], sim.sim_time)

        sim.sim_time = 10.4
        sim._resolve_campus_collisions(moving, ped_roads, moto_roads)
        self.assertEqual(sim.campus_collisions, 1)

        sim.sim_time = 12.0
        sim._release_paused_pedestrians()
        sim.connection.person.setSpeed.assert_called_with("ped_1", 1.45)
        self.assertEqual(sim._paused_peds, {})

        sim.sim_time = 15.5
        sim._resolve_campus_collisions(moving, ped_roads, moto_roads)
        self.assertEqual(sim.campus_collisions, 2)

    def test_dwell_entities_deterministic_and_do_not_change_issued(self):
        points = [{"x": float(i), "y": float(i * 2), "angle": float(i * 15 % 360), "zone": "1196399763"} for i in range(30)]
        first = select_dwell_entities(points, 1200, 42, (0.5, 0.5))
        second = select_dwell_entities(points, 1200, 42, (0.5, 0.5))
        self.assertEqual(first, second)
        self.assertTrue(first)
        self.assertTrue(all(e["pose"] == "sit" and e["speed"] == 0.0 and e["type"] == "pedestrian" for e in first))
        self.assertEqual(select_dwell_entities(points, 0, 42, (0.5, 0.5)), [])
        low = select_dwell_entities(points, 600, 42, (0.5, 0.5))
        self.assertLess(len(low), len(first))

        sim = Simulation(seed=42, demand=PRESETS["medium"])
        sim._dwell_points = points
        sim._refresh_dwell_entities()
        snap = sim.snapshot()
        self.assertEqual(snap["metrics"]["issued"]["pedestrian"], 0)
        self.assertEqual(snap["metrics"]["active"]["pedestrian"], len(first))
        self.assertEqual(snap["metrics"]["campusCollisions"], 0)


@unittest.skipUnless(os.environ.get("SUMO_INTEGRATION") == "1", "Set SUMO_INTEGRATION=1 for real SUMO tests")
class SumoIntegrationTests(unittest.TestCase):
    def test_control_determinism_and_unfinished_output(self):
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory)
            try:
                sim.start()
                first_id = sim.snapshot()["runId"]
                self.assertEqual(first_id, sim.run_dir.name)
                self.assertEqual(sim.snapshot()["networkId"], hashlib.sha256((sim.run_dir / "pilot.net.xml").read_bytes()).hexdigest())
                for _ in range(300):
                    sim.step()
                self.assertEqual(sim.issued, {"motorcycle": 40, "car": 10, "pedestrian": 20})
                paused = sim.sim_time
                sim.pause()
                for _ in range(5):
                    sim.step()
                self.assertEqual(sim.sim_time, paused)
                sim.set_demand(PRESETS["high"])
                sim.start()
                self.assertEqual(sim.message, "Đang chạy")
                for _ in range(300):
                    sim.step()
                self.assertEqual(sim.issued, {"motorcycle": 440, "car": 110, "pedestrian": 220})
                sim.set_demand(dict.fromkeys(KINDS, 0))
                issued = sim.issued.copy()
                for _ in range(50):
                    sim.step()
                self.assertEqual(sim.issued, issued)
                first_run = sim.run_dir
                sim.close()
                first_events = (first_run / "departures.jsonl").read_bytes()
                self.assertTrue((first_run / "tripinfo.xml").exists())
                summary = json.loads((first_run / "summary.json").read_text(encoding="utf-8"))
                self.assertEqual(summary["metrics"]["teleports"], 0)
                self.assertEqual(summary["metrics"]["collisions"], 0)
                self.assertTrue((first_run / "pilot.manifest.json").exists())
                sim.set_demand(PRESETS["medium"])
                sim.reset()
                self.assertNotEqual(sim.snapshot()["runId"], first_id)
                for _ in range(300):
                    sim.step()
                sim.set_demand(PRESETS["high"])
                for _ in range(300):
                    sim.step()
                sim.set_demand(dict.fromkeys(KINDS, 0))
                for _ in range(50):
                    sim.step()
                sim.close()
                self.assertEqual(first_events, (sim.run_dir / "departures.jsonl").read_bytes())
            finally:
                sim.close()

    def test_overload_is_pending_and_zero_only_stops_new_demand(self):
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory, demand={"motorcycle": 20000, "car": 20000, "pedestrian": 0})
            try:
                sim.start()
                for _ in range(300):
                    sim.step()
                self.assertGreater(sim.pending, 0)
                issued = sim.issued.copy()
                sim.set_demand(dict.fromkeys(KINDS, 0))
                for _ in range(10):
                    sim.step()
                self.assertEqual(sim.issued, issued)
                self.assertEqual(sim.teleports, 0)
                self.assertEqual(sim.collisions, 0)
            finally:
                sim.close()

    def test_process_failure_closes_cleanly(self):
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory)
            try:
                sim.start()
                traci_socket = sim.connection._socket
                sim.process.terminate()
                sim.process.wait(timeout=5)
                with self.assertRaises(Exception):
                    sim.step()
                sim.fail("SUMO closed")
                self.assertEqual(sim.status, "error")
                self.assertIsNone(sim.connection)
                self.assertIsNone(sim.process)
                self.assertEqual(traci_socket.fileno(), -1)
            finally:
                sim.close()

    def test_campus_plaza_sitting_and_zero_sumo_faults(self):
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory, demand=PRESETS["high"])
            try:
                sim.start()
                for _ in range(250):
                    sim.step()
                snap = sim.snapshot()
                self.assertEqual(snap["metrics"]["teleports"], 0)
                self.assertEqual(snap["metrics"]["collisions"], 0)
                self.assertIn("campusCollisions", snap["metrics"])
                sitting = [e for e in snap["entities"] if e.get("pose") == "sit"]
                self.assertGreaterEqual(len(sitting), 50)
                for kind in KINDS:
                    self.assertGreater(snap["metrics"]["active"][kind], 0)
            finally:
                sim.close()


if __name__ == "__main__":
    unittest.main()
