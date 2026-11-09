import json
import hashlib
import math
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from simulation import KINDS, PRESETS, ROOT, Simulation, advance_demand, validate_demand, validate_seed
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


if __name__ == "__main__":
    unittest.main()
