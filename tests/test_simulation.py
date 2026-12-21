import json
import hashlib
import math
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

from simulation import (
    ACTIVE_PED_HARD,
    ACTIVE_VEH_HARD,
    DEFAULT_SCENARIO,
    DEFAULT_SIM_SPEED,
    KINDS,
    MAX_ACTIVE_MIDBLOCK_CROSSERS,
    PED_VTYPES_CAMPUS,
    PED_VTYPES_JAYWALK,
    PED_VTYPES_SAFE,
    PENDING_VEH_HARD,
    ROOT,
    SCENARIO_IDS,
    SCENARIOS,
    SIM_SPEEDS,
    TDN_CENTER,
    TDN_PED_HARD,
    TDN_PED_SOFT,
    TDN_VEH_HARD,
    TDN_VEH_SOFT,
    TLS_DEFAULT_DURATIONS,
    TLS_GROUPS,
    TLS_ID,
    TLS_MODES,
    TOTAL_MOVING_HARD,
    TRANSITION_DURATION,
    Simulation,
    _is_tdn_intersection_route,
    _transition_blend,
    advance_demand,
    compute_situational_speed_factor,
    compute_spawn_throttle,
    compute_tdn_approach_flows,
    compute_tdn_approach_queues,
    scenario_route_weight,
    select_adaptive_next_group,
    select_dwell_entities,
    validate_demand,
    validate_scenario,
    validate_seed,
    validate_sim_speed,
    validate_tls_durations,
    validate_tls_mode,
    validate_tls_phase,
)
from run import handle_command

HIGH_RATE_DEMAND = {"motorcycle": 24000, "car": 6000, "pedestrian": 12000}


class DemandTests(unittest.TestCase):
    def test_idle_snapshot_identifies_network_but_has_no_run(self):
        state = Simulation().snapshot()
        self.assertEqual(state["networkId"], hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest())
        self.assertIsNone(state["runId"])
        self.assertEqual(state["scenario"], DEFAULT_SCENARIO)
        self.assertEqual(state["simSpeed"], DEFAULT_SIM_SPEED)
        self.assertIsNone(state["transition"])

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
                validate_demand({**SCENARIOS["normal"]["demand"], "car": value})
        with self.assertRaises(ValueError):
            validate_demand({"car": 1})
        for seed in (-1, True, 1.2, 2**31):
            with self.assertRaises(ValueError):
                validate_seed(seed)

    def test_invalid_command_does_not_change_demand(self):
        sim = Simulation()
        default_demand = SCENARIOS[DEFAULT_SCENARIO]["demand"]
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "delete", "demand": SCENARIOS["morning"]["demand"]})
        self.assertEqual(sim.demand, default_demand)
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "reset", "demand": SCENARIOS["morning"]["demand"], "seed": -1})
        self.assertEqual(sim.demand, default_demand)
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "resume", "demand": SCENARIOS["morning"]["demand"]})
        self.assertEqual(sim.demand, default_demand)

    def test_scenario_and_speed_validation(self):
        self.assertEqual(SCENARIO_IDS, ("normal", "morning", "noon", "afternoon"))
        self.assertEqual(SIM_SPEEDS, (1, 2, 4))
        for sid in SCENARIO_IDS:
            self.assertEqual(validate_scenario(sid), sid)
        for bad in ("", "low", "medium", "high", "rush", "MORNING", None, 1, True):
            with self.subTest(bad_scenario=bad), self.assertRaises(ValueError):
                validate_scenario(bad)

        for speed in SIM_SPEEDS:
            self.assertEqual(validate_sim_speed(speed), speed)
        for bad in (0, -1, 3, 8, 1.0, True, False, "2", None):
            with self.subTest(bad_speed=bad), self.assertRaises(ValueError):
                validate_sim_speed(bad)

        sim = Simulation()
        default_demand = SCENARIOS[DEFAULT_SCENARIO]["demand"]
        invalid_commands = (
            {"command": "set_scenario"},
            {"command": "set_scenario", "scenario": "rush"},
            {"command": "set_scenario", "scenario": "morning", "demand": {"car": 1}},
            {"command": "set_scenario", "scenario": "morning", "simSpeed": 3},
            {"command": "set_speed"},
            {"command": "set_speed", "simSpeed": 3},
            {"command": "set_speed", "simSpeed": True},
            {"command": "set_speed", "speed": 0},
            {"command": "start", "scenario": "unknown"},
            {"command": "reset", "simSpeed": 8},
        )
        for payload in invalid_commands:
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                handle_command(sim, payload)
            self.assertEqual(sim.scenario, DEFAULT_SCENARIO)
            self.assertEqual(sim.sim_speed, DEFAULT_SIM_SPEED)
            self.assertEqual(sim.demand, default_demand)

    def test_scenario_route_weight_ratios(self):
        routes = json.loads((ROOT / "sumo/pilot.routes.json").read_text(encoding="utf-8"))
        for sid in SCENARIO_IDS:
            for kind in KINDS:
                for route in routes[kind]:
                    weight = scenario_route_weight(sid, kind, route)
                    self.assertIsInstance(weight, int)
                    self.assertGreaterEqual(weight, 1)

        core_routes = {
            kind: [r for r in routes[kind] if r.get("inCoreFocus")]
            for kind in KINDS
        }

        def moto_weight(scen, predicate):
            return sum(scenario_route_weight(scen, "motorcycle", r) for r in core_routes["motorcycle"] if predicate(r))

        def ped_weight(scen, predicate):
            return sum(scenario_route_weight(scen, "pedestrian", r) for r in core_routes["pedestrian"] if predicate(r))

        self.assertGreater(
            moto_weight("morning", lambda r: r.get("flowDir") == "inbound"),
            6 * moto_weight("morning", lambda r: r.get("flowDir") == "outbound"),
        )
        self.assertGreater(
            moto_weight("morning", lambda r: r.get("subkind") == "to_parking"),
            6 * moto_weight("morning", lambda r: r.get("subkind") == "from_parking"),
        )
        self.assertGreater(
            ped_weight("morning", lambda r: r.get("flowDir") == "inbound"),
            6 * ped_weight("morning", lambda r: r.get("flowDir") == "outbound"),
        )

        self.assertGreater(
            moto_weight("afternoon", lambda r: r.get("flowDir") == "outbound"),
            6 * moto_weight("afternoon", lambda r: r.get("flowDir") == "inbound"),
        )
        self.assertGreater(
            moto_weight("afternoon", lambda r: r.get("subkind") == "from_parking"),
            6 * moto_weight("afternoon", lambda r: r.get("subkind") == "to_parking"),
        )
        self.assertGreater(
            ped_weight("afternoon", lambda r: r.get("flowDir") == "outbound"),
            6 * ped_weight("afternoon", lambda r: r.get("flowDir") == "inbound"),
        )

        noon_moto_in = moto_weight("noon", lambda r: r.get("flowDir") == "inbound")
        noon_moto_out = moto_weight("noon", lambda r: r.get("flowDir") == "outbound")
        self.assertLessEqual(max(noon_moto_in, noon_moto_out), 1.15 * min(noon_moto_in, noon_moto_out))

        noon_to = moto_weight("noon", lambda r: r.get("subkind") == "to_parking")
        noon_from = moto_weight("noon", lambda r: r.get("subkind") == "from_parking")
        self.assertLessEqual(max(noon_to, noon_from), 1.15 * min(noon_to, noon_from))

        noon_ped_in = ped_weight("noon", lambda r: r.get("flowDir") == "inbound")
        noon_ped_out = ped_weight("noon", lambda r: r.get("flowDir") == "outbound")
        self.assertLessEqual(max(noon_ped_in, noon_ped_out), 1.15 * min(noon_ped_in, noon_ped_out))

        ext_moto = moto_weight("normal", lambda r: r.get("subkind") == "external")
        total_moto = moto_weight("normal", lambda _: True)
        self.assertGreaterEqual(ext_moto / total_moto, 0.10)

        morning_in_north = moto_weight("morning", lambda r: r.get("flowDir") == "inbound" and r["edges"][0] == "1226367640#0")
        morning_in_south = moto_weight("morning", lambda r: r.get("flowDir") == "inbound" and r["edges"][0] == "-37731777#2")
        self.assertGreaterEqual(morning_in_north / morning_in_south, 0.75)
        self.assertLessEqual(morning_in_north / morning_in_south, 1.35)
        ktx_in_origins = {"472431976#4", "472431976#2", "1222990805", "-12229908061", "-12229908062", "-708550654#1"}
        morning_in_ktx = moto_weight("morning", lambda r: r.get("flowDir") == "inbound" and r["edges"][0] in ktx_in_origins)
        morning_in_total = moto_weight("morning", lambda r: r.get("flowDir") == "inbound")
        self.assertGreaterEqual(morning_in_ktx / morning_in_total, 0.10)
        self.assertLessEqual(morning_in_ktx / morning_in_total, 0.35)

        sim = Simulation()
        sim._all_routes = routes
        sim._rebuild_active_pools()
        for kind in KINDS:
            seen_ids = set()
            for origin_pool in sim.route_pools[kind].values():
                for r in origin_pool:
                    if r["id"] not in seen_ids:
                        seen_ids.add(r["id"])
                        self.assertTrue(r.get("inCoreFocus"), f"Non-core route {r['id']} entered active {kind} pool")
            self.assertEqual(seen_ids, {r["id"] for r in core_routes[kind]})
        self.assertTrue(all(r.get("inCoreFocus") for r in sim._campus_walk_routes))

        for sid in SCENARIO_IDS:
            for kind in KINDS:
                tdn_weights = [scenario_route_weight(sid, kind, r) for r in routes[kind] if _is_tdn_intersection_route(r)]
                non_tdn_weights = [scenario_route_weight(sid, kind, r) for r in routes[kind] if not _is_tdn_intersection_route(r)]
                self.assertTrue(tdn_weights, f"Missing TDN routes for {kind}")
                self.assertTrue(non_tdn_weights, f"Missing non-TDN routes for {kind}")
                self.assertGreater(
                    sum(tdn_weights) / len(tdn_weights),
                    1.5 * (sum(non_tdn_weights) / len(non_tdn_weights)),
                    f"TDN priority too low in {sid}/{kind}",
                )

    def test_dwell_entities_scale_with_scenario_dwell_ratio(self):
        points = [{"x": float(i), "y": float(i * 2), "angle": 0.0, "zone": "plaza"} for i in range(60)]
        counts = {}
        for sid in SCENARIO_IDS:
            sim = Simulation(seed=42, scenario=sid)
            sim._dwell_points = points
            sim._refresh_dwell_entities()
            counts[sid] = len(sim._dwell_entities)
        self.assertGreater(counts["noon"], counts["morning"])
        self.assertGreater(counts["morning"], counts["afternoon"])
        self.assertGreater(counts["afternoon"], counts["normal"])

        fixed_demand_counts = {
            sid: len(select_dwell_entities(points, 2400, 42, (0.5, 0.5), dwell_ratio=SCENARIOS[sid]["dwellRatio"]))
            for sid in SCENARIO_IDS
        }
        self.assertGreater(fixed_demand_counts["noon"], fixed_demand_counts["morning"])
        self.assertGreater(fixed_demand_counts["morning"], fixed_demand_counts["afternoon"])
        self.assertGreater(fixed_demand_counts["afternoon"], fixed_demand_counts["normal"])

    def test_smooth_transition_phases_and_non_reset(self):
        w0 = _transition_blend(0.0)
        w1 = _transition_blend(0.2)
        w2 = _transition_blend(0.5)
        w3 = _transition_blend(0.85)
        w4 = _transition_blend(1.0)
        for weights in (w0, w1, w2, w3, w4):
            self.assertAlmostEqual(sum(weights), 1.0, places=9)
        self.assertEqual(w0, (1.0, 0.0, 0.0))
        self.assertGreater(w1[0], 0.0)
        self.assertGreater(w1[1], 0.0)
        self.assertEqual(w1[2], 0.0)
        self.assertGreater(w2[0], 0.0)
        self.assertAlmostEqual(w2[1], 0.85, places=9)
        self.assertGreater(w2[2], 0.0)
        self.assertEqual(w3[0], 0.0)
        self.assertGreater(w3[1], 0.0)
        self.assertGreater(w3[2], 0.15)
        self.assertEqual(w4, (0.0, 0.0, 1.0))

        sim = Simulation(scenario="morning")
        conn = MagicMock()
        sim.connection = conn
        sim.status = "running"
        sim.run_dir = Path("runs/mock_run_001")
        sim._demand_log = MagicMock()
        sim._all_routes = {
            "motorcycle": [
                {"id": "m_to", "edges": ["e1"], "subkind": "to_parking", "flowDir": "inbound"},
                {"id": "m_from", "edges": ["e2"], "subkind": "from_parking", "flowDir": "outbound"},
            ],
            "car": [{"id": "c_ext", "edges": ["e3"], "subkind": "external"}],
            "pedestrian": [
                {"id": "p_in", "edges": ["e4"], "subkind": "campus_walk", "flowDir": "inbound"},
                {"id": "p_out", "edges": ["e5"], "subkind": "campus_walk", "flowDir": "outbound"},
            ],
        }
        sim._rebuild_active_pools()
        sim._ped_route_dir = {"ped_in_1": "inbound", "ped_out_1": "outbound"}
        sim._ped_base_speeds = {"ped_in_1": 3.40, "ped_out_1": 3.40}
        sim._moto_route_dir = {"moto_in_1": "inbound", "moto_out_1": "outbound", "moto_ext_1": "external"}
        sim._moto_subkinds = {"moto_in_1": "to_parking", "moto_out_1": "from_parking", "moto_ext_1": "external"}
        sim._dwell_points = [{"x": float(i), "y": float(i), "angle": 0.0} for i in range(40)]
        sim._refresh_dwell_entities()

        sim.sim_time = 10.0
        sim.set_scenario("noon", smooth=True)
        self.assertIs(sim.connection, conn)
        conn.close.assert_not_called()
        self.assertEqual(sim.snapshot()["runId"], "mock_run_001")
        self.assertEqual(sim.scenario, "noon")
        conn.person.setSpeed.assert_called_once_with("ped_in_1", min(5.4, 3.40 * 1.25))
        conn.vehicle.setSpeedFactor.assert_called_once_with("moto_in_1", 3.6)
        self.assertEqual(sim.snapshot()["transition"], {"from": "morning", "to": "noon", "progress": 0.0})

        sim.sim_time = 10.0 + TRANSITION_DURATION * 0.5
        sim._step_transition()
        self.assertEqual(sim.snapshot()["transition"], {"from": "morning", "to": "noon", "progress": 0.5})

        sim.sim_time = 10.0 + TRANSITION_DURATION
        sim._step_transition()
        self.assertIsNone(sim.snapshot()["transition"])
        self.assertAlmostEqual(sim._effective_dwell_ratio, SCENARIOS["noon"]["dwellRatio"])

        # Rapid re-switching preserves continuity without resetting connection.
        sim.set_scenario("morning", smooth=False)
        sim.sim_time = 40.0
        sim.set_scenario("noon", smooth=True)
        sim.sim_time = 46.0
        sim._step_transition()
        mid_demand = sim._current_demand()
        mid_dwell = sim._current_dwell_ratio()

        sim.set_scenario("afternoon", smooth=True)
        self.assertIs(sim.connection, conn)
        conn.close.assert_not_called()
        self.assertEqual(sim.snapshot()["runId"], "mock_run_001")
        self.assertEqual(sim.snapshot()["transition"], {"from": "noon", "to": "afternoon", "progress": 0.0})
        for kind in KINDS:
            self.assertAlmostEqual(sim._current_demand()[kind], mid_demand[kind])
        self.assertAlmostEqual(sim._current_dwell_ratio(), mid_dwell)

        sim.sim_time = 46.0 + TRANSITION_DURATION
        sim._step_transition()
        self.assertIsNone(sim.snapshot()["transition"])
        self.assertEqual(sim._current_demand(), SCENARIOS["afternoon"]["demand"])

    def test_handle_command_scenario_and_speed(self):
        sim = Simulation()
        for speed in SIM_SPEEDS:
            handle_command(sim, {"command": "set_speed", "simSpeed": speed})
            self.assertEqual(sim.sim_speed, speed)
        handle_command(sim, {"command": "set_speed", "speed": 2})
        self.assertEqual(sim.sim_speed, 2)

        handle_command(sim, {"command": "set_scenario", "scenario": "morning"})
        self.assertEqual(sim.scenario, "morning")
        self.assertEqual(sim.demand, SCENARIOS["morning"]["demand"])
        self.assertIsNone(sim._transition)

        with patch.object(Simulation, "start") as mock_start:
            handle_command(sim, {"command": "start", "scenario": "afternoon", "simSpeed": 4, "seed": 77})
            mock_start.assert_called_once()
        self.assertEqual(sim.scenario, "afternoon")
        self.assertEqual(sim.sim_speed, 4)
        self.assertEqual(sim.seed, 77)
        self.assertEqual(sim.demand, SCENARIOS["afternoon"]["demand"])

        with patch.object(Simulation, "reset") as mock_reset:
            handle_command(sim, {"command": "reset", "scenario": "noon", "simSpeed": 2, "seed": 123})
            mock_reset.assert_called_once_with(123)
        self.assertEqual(sim.scenario, "noon")
        self.assertEqual(sim.sim_speed, 2)
        self.assertEqual(sim.demand, SCENARIOS["noon"]["demand"])
        self.assertIsNone(sim._transition)

        conn = MagicMock()
        sim.connection = conn
        sim._demand_log = MagicMock()
        sim.status = "running"
        sim.sim_time = 5.0
        handle_command(sim, {"command": "set_scenario", "scenario": "morning"})
        self.assertIs(sim.connection, conn)
        conn.close.assert_not_called()
        self.assertEqual(sim.scenario, "morning")
        self.assertIsNotNone(sim._transition)
        self.assertEqual(sim._transition["from"], "noon")
        self.assertEqual(sim._transition["to"], "morning")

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

        sim = Simulation(seed=42, scenario="noon", demand=SCENARIOS["noon"]["demand"])
        sim._dwell_points = points
        sim._refresh_dwell_entities()
        snap = sim.snapshot()
        expected = select_dwell_entities(
            points,
            SCENARIOS["noon"]["demand"]["pedestrian"],
            42,
            (0.5, 0.5),
            dwell_ratio=SCENARIOS["noon"]["dwellRatio"],
        )
        self.assertEqual(snap["metrics"]["issued"]["pedestrian"], 0)
        self.assertEqual(snap["metrics"]["active"]["pedestrian"], len(expected))
        self.assertEqual(snap["metrics"]["campusCollisions"], 0)

    def test_adaptive_spawn_throttle_bounds_tdn_and_network_density(self):
        tx, ty = TDN_CENTER
        self.assertEqual(compute_spawn_throttle([], pending=0), {"motorcycle": 1.0, "car": 1.0, "pedestrian": 1.0})

        # Sitting dwell entities near TDN must never throttle moving spawns
        sitting = [{"id": f"dwell_{i}", "type": "pedestrian", "x": tx, "y": ty, "pose": "sit"} for i in range(120)]
        self.assertEqual(compute_spawn_throttle(sitting, pending=0), {"motorcycle": 1.0, "car": 1.0, "pedestrian": 1.0})

        # Mid-range TDN crowd tapers smoothly in (0, 1)
        mid_veh = [{"id": f"m_{i}", "type": "motorcycle", "x": tx + 10.0, "y": ty} for i in range((TDN_VEH_SOFT + TDN_VEH_HARD) // 2)]
        mid_ped = [{"id": f"p_{i}", "type": "pedestrian", "x": tx + 5.0, "y": ty} for i in range((TDN_PED_SOFT + TDN_PED_HARD) // 2)]
        mid_scale = compute_spawn_throttle(mid_veh + mid_ped, pending=0)
        self.assertGreater(mid_scale["motorcycle"], 0.0)
        self.assertLess(mid_scale["motorcycle"], 1.0)
        self.assertAlmostEqual(mid_scale["motorcycle"], mid_scale["car"], places=6)
        self.assertGreater(mid_scale["pedestrian"], 0.0)
        self.assertLess(mid_scale["pedestrian"], 1.0)

        # Hard near-TDN thresholds stop respective spawns completely
        hard_veh = [{"id": f"m_{i}", "type": "motorcycle", "x": tx + 10.0, "y": ty} for i in range(TDN_VEH_HARD)]
        self.assertEqual(compute_spawn_throttle(hard_veh, pending=0)["motorcycle"], 0.0)
        self.assertEqual(compute_spawn_throttle(hard_veh, pending=0)["pedestrian"], 1.0)

        hard_ped = [{"id": f"p_{i}", "type": "pedestrian", "x": tx + 5.0, "y": ty} for i in range(TDN_PED_HARD)]
        self.assertEqual(compute_spawn_throttle(hard_ped, pending=0)["pedestrian"], 0.0)
        self.assertEqual(compute_spawn_throttle(hard_ped, pending=0)["motorcycle"], 1.0)

        # High pending buffer stops vehicle spawns even with empty network
        self.assertEqual(compute_spawn_throttle([], pending=PENDING_VEH_HARD)["motorcycle"], 0.0)

        # Global total moving cap stops all kinds
        far_entities = (
            [{"id": f"m_{i}", "type": "motorcycle", "x": 100.0, "y": 100.0} for i in range(ACTIVE_VEH_HARD - 10)]
            + [{"id": f"p_{i}", "type": "pedestrian", "x": 100.0, "y": 100.0} for i in range(TOTAL_MOVING_HARD - (ACTIVE_VEH_HARD - 10))]
        )
        self.assertEqual(compute_spawn_throttle(far_entities, pending=0), {"motorcycle": 0.0, "car": 0.0, "pedestrian": 0.0})
        self.assertEqual(compute_spawn_throttle([{"id": f"p_{i}", "type": "pedestrian", "x": 100.0, "y": 100.0} for i in range(ACTIVE_PED_HARD)], pending=0)["pedestrian"], 0.0)

    def test_tls_controller_validation_queues_adaptive_and_command(self):
        for mode in TLS_MODES:
            self.assertEqual(validate_tls_mode(mode), mode)
        for bad in ("", "auto", None, 1):
            with self.assertRaises(ValueError):
                validate_tls_mode(bad)

        for ph in (*TLS_GROUPS, "next"):
            self.assertEqual(validate_tls_phase(ph), ph)
        for bad in ("", "north", 0, None):
            with self.assertRaises(ValueError):
                validate_tls_phase(bad)

        durs = validate_tls_durations({"tdn": 30, "ped": 12})
        self.assertEqual(durs, {"tdn": 30, "campus": TLS_DEFAULT_DURATIONS["campus"], "ktx": TLS_DEFAULT_DURATIONS["ktx"], "ped": 12})
        for bad in ({}, {"tdn": 2}, {"ped": 40}, {"unknown": 10}, {"tdn": True}):
            with self.assertRaises(ValueError):
                validate_tls_durations(bad)

        tx, ty = TDN_CENTER
        entities = [
            {"id": "v1", "type": "motorcycle", "x": tx, "y": ty + 15.0, "speed": 0.0},
            {"id": "v2", "type": "car", "x": tx, "y": ty - 20.0, "speed": 1.0},
            {"id": "v3", "type": "motorcycle", "x": tx - 15.0, "y": ty, "speed": 0.5},
            {"id": "v4", "type": "motorcycle", "x": tx + 20.0, "y": ty, "speed": 0.0},
            {"id": "v_fast", "type": "motorcycle", "x": tx, "y": ty + 10.0, "speed": 7.0},
            {"id": "p1", "type": "pedestrian", "x": tx + 5.0, "y": ty + 5.0, "speed": 0.0},
            {"id": "p_sit", "type": "pedestrian", "x": tx + 5.0, "y": ty + 5.0, "speed": 0.0, "pose": "sit"},
        ]
        veh_roads = {
            "v1": "1231582014#0",
            "v2": "-37731777#2",
            "v3": "856290140#0.56",
            "v4": "37731470#2.31",
            "v_fast": "1231582014#0",
        }
        self.assertEqual(compute_tdn_approach_queues(entities, veh_roads), {"tdn": 2, "campus": 1, "ktx": 1, "ped": 1})
        self.assertEqual(compute_tdn_approach_flows(entities, veh_roads), {"tdn": 1, "campus": 0, "ktx": 0, "ped": 0})

        # Adaptive: never switch before min_green
        self.assertIsNone(select_adaptive_next_group("tdn", 5.0, {"tdn": 0, "campus": 20, "ktx": 0, "ped": 0}, {"tdn": 0, "campus": 20, "ktx": 0, "ped": 0}))
        # Adaptive: early gap-out when active queue clears after min_green
        self.assertEqual(select_adaptive_next_group("tdn", 9.0, {"tdn": 0, "campus": 12, "ktx": 3, "ped": 2}, {"tdn": 0, "campus": 15, "ktx": 10, "ped": 5}), "campus")
        # Adaptive: hold green when active queue is 0 but discharging flow is still crossing
        self.assertIsNone(select_adaptive_next_group("tdn", 9.0, {"tdn": 0, "campus": 12, "ktx": 3, "ped": 2}, {"tdn": 0, "campus": 15, "ktx": 10, "ped": 5}, flowing={"tdn": 3, "campus": 0, "ktx": 0, "ped": 0}))
        # Adaptive: hold green when active still busy and below max_green without starvation
        self.assertIsNone(select_adaptive_next_group("tdn", 15.0, {"tdn": 14, "campus": 6, "ktx": 4, "ped": 4}, {"tdn": 0, "campus": 15, "ktx": 10, "ped": 10}))
        # Adaptive: switch at max_green to highest pressure direction
        self.assertEqual(select_adaptive_next_group("tdn", 39.0, {"tdn": 10, "campus": 5, "ktx": 14, "ped": 4}, {"tdn": 0, "campus": 20, "ktx": 30, "ped": 15}), "ktx")
        # Adaptive: saturation mode extends min_green (16s for tdn) when >= 2 arms are queued
        sat_q = {"tdn": 0, "campus": 8, "ktx": 7, "ped": 10}
        sat_w = {"tdn": 0, "campus": 25, "ktx": 25, "ped": 40}
        self.assertIsNone(select_adaptive_next_group("tdn", 12.0, sat_q, sat_w))
        self.assertEqual(select_adaptive_next_group("tdn", 17.0, sat_q, sat_w), "campus")
        # Adaptive: in saturation mode, ped is deferred until q >= 14 or wait >= 55s
        self.assertIsNone(select_adaptive_next_group("tdn", 22.0, {"tdn": 6, "campus": 6, "ktx": 5, "ped": 10}, {"tdn": 0, "campus": 20, "ktx": 20, "ped": 40}))

        # handle_command("set_tls") validates atomically and updates snapshot
        sim = Simulation()
        self.assertEqual(sim.snapshot()["trafficLight"]["id"], TLS_ID)
        self.assertEqual(sim.snapshot()["trafficLight"]["mode"], "fixed")
        handle_command(sim, {"command": "set_tls", "mode": "adaptive"})
        self.assertEqual(sim.snapshot()["trafficLight"]["mode"], "adaptive")
        handle_command(sim, {"command": "set_tls", "phase": "campus"})
        self.assertEqual(sim.snapshot()["trafficLight"]["mode"], "manual")
        self.assertEqual(sim.snapshot()["trafficLight"]["activeGroup"], "campus")
        handle_command(sim, {"command": "set_tls", "mode": "fixed", "durations": {"tdn": 28, "campus": 22, "ktx": 12, "ped": 10}})
        self.assertEqual(sim.snapshot()["trafficLight"]["mode"], "fixed")
        self.assertEqual(sim.snapshot()["trafficLight"]["durations"], {"tdn": 28, "campus": 22, "ktx": 12, "ped": 10})
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "set_tls"})
        with self.assertRaises(ValueError):
            handle_command(sim, {"command": "set_tls", "mode": "adaptive", "durations": {"tdn": 999}})
        self.assertEqual(sim.snapshot()["trafficLight"]["mode"], "fixed")

    def test_signals_populated_on_start_and_refreshed_every_step(self):
        map_data = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8"))
        expected_tls_ids = [asm["id"] for asm in map_data["signalAssemblies"]]
        self.assertTrue(expected_tls_ids)

        phase_timeline = {
            0.0: "GGrr",
            0.2: "yyrr",  # yellow transition at non-integer sub-second step
            0.4: "rrGG",
            0.6: "rryy",
            0.8: "rrrr",
            1.0: "GGrr",  # exact integer second
        }
        sim_clock = {"t": 0.0}
        conn = MagicMock()
        conn._socket = MagicMock()
        conn.getVersion.return_value = (20, "SUMO mock")
        conn.vehicletype.getLength.return_value = 2.0
        conn.vehicletype.getWidth.return_value = 0.8
        conn.vehicletype.getIDList.return_value = ("pedestrian", "ped_normal")
        conn.edge.getIDList.return_value = ()
        conn.edge.getAllSubscriptionResults.return_value = {}
        conn.vehicle.getAllSubscriptionResults.return_value = {}
        conn.person.getAllSubscriptionResults.return_value = {}
        conn.simulation.getDepartedIDList.return_value = ()
        conn.simulation.getDepartedPersonIDList.return_value = ()
        conn.simulation.getArrivedNumber.return_value = 0
        conn.simulation.getArrivedIDList.return_value = ()
        conn.simulation.getStartingTeleportNumber.return_value = 0
        conn.simulation.getCollidingVehiclesNumber.return_value = 0
        conn.simulation.getPendingVehicles.return_value = ()
        conn.simulation.getTime.side_effect = lambda: sim_clock["t"]

        def advance_clock():
            sim_clock["t"] = round(sim_clock["t"] + 0.2, 6)

        conn.simulationStep.side_effect = advance_clock
        conn.trafficlight.getIDList.return_value = tuple(expected_tls_ids)
        conn.trafficlight.getRedYellowGreenState.side_effect = lambda tid: phase_timeline[sim_clock["t"]]

        proc = MagicMock()
        with tempfile.TemporaryDirectory() as directory:
            with patch("simulation.shutil.which", return_value="sumo"), \
                 patch("simulation.subprocess.Popen", return_value=proc), \
                 patch("simulation.traci.connect", return_value=conn):
                sim = Simulation(output_root=directory, demand=dict.fromkeys(KINDS, 0))
                try:
                    sim.start()
                    snap0 = sim.snapshot()
                    self.assertTrue(snap0["signals"])
                    self.assertEqual([s["id"] for s in snap0["signals"]], expected_tls_ids)
                    self.assertTrue(all(s["state"] == "GGrr" for s in snap0["signals"]))

                    for expected_t, expected_state in ((0.2, "yyrr"), (0.4, "rrGG"), (0.6, "rryy"), (0.8, "rrrr"), (1.0, "GGrr")):
                        sim.step()
                        self.assertAlmostEqual(sim.sim_time, expected_t, places=6)
                        snap = sim.snapshot()
                        self.assertEqual([s["id"] for s in snap["signals"]], expected_tls_ids)
                        self.assertTrue(all(s["state"] == expected_state for s in snap["signals"]), f"t={expected_t}")

                    sim.pause()
                    paused_signals = [dict(s) for s in sim.snapshot()["signals"]]
                    self.assertTrue(paused_signals)
                    for _ in range(5):
                        sim.step()
                    self.assertEqual(sim.snapshot()["signals"], paused_signals)
                finally:
                    sim.close()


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
                self.assertEqual(sim.issued, {"motorcycle": 9, "car": 1, "pedestrian": 13})
                paused = sim.sim_time
                sim.pause()
                for _ in range(5):
                    sim.step()
                self.assertEqual(sim.sim_time, paused)
                sim.set_demand(HIGH_RATE_DEMAND)
                sim.start()
                self.assertEqual(sim.message, "Đang chạy")
                for _ in range(300):
                    sim.step()
                self.assertEqual(sim.issued, {"motorcycle": 409, "car": 101, "pedestrian": 213})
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
                sim.set_scenario(DEFAULT_SCENARIO, smooth=False)
                sim.reset()
                self.assertNotEqual(sim.snapshot()["runId"], first_id)
                for _ in range(300):
                    sim.step()
                sim.set_demand(HIGH_RATE_DEMAND)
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
            sim = Simulation(output_root=directory, scenario="noon", demand=SCENARIOS["noon"]["demand"])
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

    def test_all_four_scenarios_and_live_smooth_transition(self):
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory, scenario="morning")
            try:
                sim.start()
                run_id = sim.snapshot()["runId"]
                for _ in range(150):
                    sim.step()
                self.assertAlmostEqual(sim.sim_time, 30.0, places=5)

                sim.set_scenario("noon", smooth=True)
                started_transition = sim.snapshot()
                self.assertEqual(started_transition["runId"], run_id)
                self.assertEqual(started_transition["scenario"], "noon")
                self.assertIsNotNone(started_transition["transition"])
                self.assertEqual(started_transition["transition"]["from"], "morning")
                self.assertEqual(started_transition["transition"]["to"], "noon")

                for _ in range(150):
                    sim.step()
                after_noon = sim.snapshot()
                self.assertEqual(after_noon["runId"], run_id)
                self.assertAlmostEqual(sim.sim_time, 60.0, places=5)
                self.assertIsNone(after_noon["transition"])
                self.assertEqual(after_noon["scenario"], "noon")

                sim.set_scenario("afternoon", smooth=True)
                for _ in range(150):
                    sim.step()
                after_afternoon = sim.snapshot()
                self.assertEqual(after_afternoon["runId"], run_id)
                self.assertAlmostEqual(sim.sim_time, 90.0, places=5)
                self.assertIsNone(after_afternoon["transition"])
                self.assertEqual(after_afternoon["scenario"], "afternoon")
                self.assertEqual(sim.teleports, 0)
                self.assertEqual(sim.collisions, 0)
            finally:
                sim.close()

            normal_sim = Simulation(output_root=directory, scenario="normal")
            try:
                normal_sim.start()
                for _ in range(150):
                    normal_sim.step()
                normal_snap = normal_sim.snapshot()
                self.assertEqual(normal_snap["scenario"], "normal")
                self.assertIsNone(normal_snap["transition"])
                self.assertEqual(normal_sim.teleports, 0)
                self.assertEqual(normal_sim.collisions, 0)
            finally:
                normal_sim.close()

    def test_signals_populated_on_start_and_synced_every_step_with_sumo(self):
        map_data = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8"))
        expected_ids = {asm["id"] for asm in map_data["signalAssemblies"]}
        with tempfile.TemporaryDirectory() as directory:
            sim = Simulation(output_root=directory, demand=dict.fromkeys(KINDS, 0))
            try:
                sim.start()
                snap0 = sim.snapshot()
                self.assertTrue(snap0["signals"])
                self.assertEqual({s["id"] for s in snap0["signals"]}, expected_ids)
                prev_states = {s["id"]: s["state"] for s in snap0["signals"]}
                saw_change = False
                saw_yellow = False

                for _ in range(250):
                    sim.step()
                    snap = sim.snapshot()
                    cur_states = {s["id"]: s["state"] for s in snap["signals"]}
                    self.assertEqual(set(cur_states), expected_ids)
                    for tid in expected_ids:
                        self.assertEqual(cur_states[tid], sim.connection.trafficlight.getRedYellowGreenState(tid))
                        if cur_states[tid] != prev_states[tid]:
                            saw_change = True
                            if "y" in cur_states[tid].lower():
                                saw_yellow = True
                    prev_states = cur_states
                    if saw_change and saw_yellow:
                        break
                self.assertTrue(saw_change, "Expected at least one TLS phase change within 50s")
                self.assertTrue(saw_yellow, "Expected at least one yellow aspect within 50s")

                sim.pause()
                paused_signals = [dict(s) for s in sim.snapshot()["signals"]]
                for _ in range(5):
                    sim.step()
                self.assertEqual(sim.snapshot()["signals"], paused_signals)
            finally:
                sim.close()


class SituationalSpeedTests(unittest.TestCase):
    def test_ped_fast_ratio_is_exactly_ten_percent(self):
        for pool in (PED_VTYPES_SAFE, PED_VTYPES_CAMPUS, PED_VTYPES_JAYWALK):
            self.assertEqual(len(pool), 10)
            self.assertEqual(pool.count("ped_fast"), 1)

    def test_compute_situational_speed_factor_ranges(self):
        # Motorcycle external: clear boosts near 4.65x-5.1x, following stays near 3.0x
        m_ext_clear = compute_situational_speed_factor("motorcycle", "motorcycle", "external", None)
        m_ext_fast = compute_situational_speed_factor("motorcycle", "moto_fast", "external", None)
        m_ext_follow = compute_situational_speed_factor("motorcycle", "motorcycle", "external", 5.0)
        self.assertGreaterEqual(m_ext_clear, 4.5)
        self.assertLessEqual(m_ext_fast, 5.1)
        self.assertAlmostEqual(m_ext_follow, 3.0, places=2)

        # Motorcycle campus corridor: 2.5x - 3.85x
        m_cor_clear = compute_situational_speed_factor("motorcycle", "motorcycle", "corridor", None)
        m_cor_cong = compute_situational_speed_factor("motorcycle", "motorcycle", "corridor", None, congested=True)
        self.assertGreaterEqual(m_cor_clear, 3.4)
        self.assertLessEqual(m_cor_clear, 3.85)
        self.assertAlmostEqual(m_cor_cong, 2.65, places=2)

        # Motorcycle campus narrow / KTX: 2.0x - 3.05x
        m_nar_clear = compute_situational_speed_factor("motorcycle", "motorcycle", "campus_narrow", None)
        m_nar_tdn = compute_situational_speed_factor("motorcycle", "motorcycle", "campus_narrow", None, near_tdn=True)
        self.assertGreaterEqual(m_nar_clear, 2.5)
        self.assertLessEqual(m_nar_clear, 3.05)
        self.assertAlmostEqual(m_nar_tdn, 2.15, places=2)

        # Car external: clear boosts near 3.75x-4.1x, following stays near 2.45x
        c_clear = compute_situational_speed_factor("car", "car", "external", None)
        c_fast = compute_situational_speed_factor("car", "car_fast", "external", None)
        c_follow = compute_situational_speed_factor("car", "car", "external", 8.0)
        self.assertGreaterEqual(c_clear, 3.5)
        self.assertLessEqual(c_fast, 4.1)
        self.assertAlmostEqual(c_follow, 2.45, places=2)

    def test_car_vtype_variants_map_to_car_kind(self):
        from traci import constants as tc

        sim = Simulation()
        conn = MagicMock()
        conn.simulation.getDepartedIDList.return_value = []
        conn.simulation.getArrivedNumber.return_value = 0
        conn.simulation.getArrivedIDList.return_value = []
        conn.simulation.getStartingTeleportNumber.return_value = 0
        conn.simulation.getCollidingVehiclesNumber.return_value = 0
        conn.simulation.getDepartedPersonIDList.return_value = []
        conn.simulation.getPendingVehicles.return_value = []
        conn.simulation.getTime.return_value = 0.2
        conn.edge.getAllSubscriptionResults.return_value = {}
        conn.person.getAllSubscriptionResults.return_value = {}
        conn.vehicle.getAllSubscriptionResults.return_value = {
            "car_0": {tc.VAR_POSITION: (1.0, 2.0), tc.VAR_ANGLE: 0.0, tc.VAR_SPEED: 10.0, tc.VAR_TYPE: "car_fast", tc.VAR_ROAD_ID: "37731470#0"},
            "car_1": {tc.VAR_POSITION: (3.0, 4.0), tc.VAR_ANGLE: 0.0, tc.VAR_SPEED: 8.0, tc.VAR_TYPE: "car_slow", tc.VAR_ROAD_ID: "37731470#0"},
        }
        conn.trafficlight.getIDList.return_value = []
        sim.connection = conn
        sim.status = "running"
        sim.route_pools = {"motorcycle": {}, "car": {}, "pedestrian": {}}
        sim.origin_choices = {"motorcycle": [], "car": [], "pedestrian": []}
        sim._tls_base_logic = None
        sim.demand = dict.fromkeys(KINDS, 0)
        sim._files = []
        sim._stats = MagicMock()
        sim._stats_file = MagicMock()
        sim._departures_log = MagicMock()

        sim.step()
        types = {e["id"]: e["type"] for e in sim.entities}
        self.assertEqual(types.get("car_0"), "car")
        self.assertEqual(types.get("car_1"), "car")


if __name__ == "__main__":
    unittest.main()
