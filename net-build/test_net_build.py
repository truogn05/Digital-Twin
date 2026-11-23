"""Automated tests for net-build/route_compiler.py and net-build/server.py.

All mutating Save/Apply/Restore tests run inside isolated TemporaryDirectory copies
so the real project's sumo/ files are NEVER modified by tests.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import shutil
import sys
import tempfile
import threading
import unittest
from urllib.request import Request, urlopen

NET_BUILD_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = NET_BUILD_DIR.parent
if str(NET_BUILD_DIR) not in sys.path:
    sys.path.insert(0, str(NET_BUILD_DIR))

from route_compiler import RouteEngine, sha256_file  # noqa: E402
from server import create_server  # noqa: E402


def _make_isolated_project(temp_root: Path) -> tuple[Path, Path]:
    """Copy minimal real SUMO files into a temp project root so Apply/Restore tests are 100% isolated."""
    sumo_dst = temp_root / "sumo"
    sumo_dst.mkdir(parents=True, exist_ok=True)
    for fname in ("pilot.net.xml", "pilot.routes.json", "pilot.manifest.json", "pilot.sumocfg", "pilot.types.rou.xml"):
        shutil.copy2(PROJECT_ROOT / "sumo" / fname, sumo_dst / fname)
    web_pub = temp_root / "web" / "public"
    web_pub.mkdir(parents=True, exist_ok=True)
    if (PROJECT_ROOT / "web" / "public" / "map.json").exists():
        shutil.copy2(PROJECT_ROOT / "web" / "public" / "map.json", web_pub / "map.json")
    nb_dst = temp_root / "net-build"
    nb_dst.mkdir(parents=True, exist_ok=True)
    return temp_root, nb_dst


class NetBuildCompilerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory(prefix="netbuild-test-")
        cls.proj_root, cls.nb_dir = _make_isolated_project(Path(cls._tmp.name))
        cls.engine = RouteEngine(project_root=cls.proj_root, net_build_dir=cls.nb_dir)

    @classmethod
    def tearDownClass(cls):
        cls._tmp.cleanup()

    def test_01_snapshot_has_ways_edges_and_context(self):
        snap = self.engine.build_network_snapshot(force=True)
        self.assertEqual(snap["networkId"], self.engine.network_id)
        self.assertGreaterEqual(len(snap["ways"]), 125)
        self.assertGreater(len(snap["edges"]), 200)
        self.assertGreater(len(snap["labels"]), 5)
        self.assertGreater(len(snap["buildings"]), 100)
        self.assertTrue((self.nb_dir / "data" / "network_snapshot.json").exists())

    def test_02_xml_roundtrip_routes_notes_and_arrows(self):
        ws = self.engine.workspace_from_project_routes()
        orig_count = len(ws["routes"])
        self.assertGreater(orig_count, 400)

        ws["routes"][0]["note"] = "Ghi chú tuyến thử nghiệm"
        ws["routes"][0]["enabled"] = False
        ws["pointNotes"] = [
            {"id": "note_001", "x": 459.23, "y": 606.87, "tag": "gate", "title": "Cổng TĐN", "text": "Đông buổi sáng", "createdAt": "2026-11-20T12:00:00Z"}
        ]
        ws["wayNotes"] = [
            {"wayId": "37731470", "tag": "issue", "text": "Đường nối TĐN - TQB", "updatedAt": "2026-11-20T12:00:00Z"}
        ]
        ws["sketchArrows"] = [
            {"id": "arrow_001", "kind": "motorcycle", "color": "#f59e0b", "style": "dashed", "points": [[457.6, 700.0], [457.6, 616.0]], "label": "Luồng mẫu", "note": "Thử nghiệm", "linkedRouteId": ""}
        ]

        xml_el = self.engine.workspace_to_xml_element(ws)
        import xml.etree.ElementTree as ET
        xml_text = ET.tostring(xml_el, encoding="unicode")
        parsed = self.engine.xml_text_to_workspace(xml_text)

        self.assertEqual(len(parsed["routes"]), orig_count)
        self.assertEqual(parsed["routes"][0]["note"], "Ghi chú tuyến thử nghiệm")
        self.assertFalse(parsed["routes"][0]["enabled"])
        self.assertEqual(len(parsed["pointNotes"]), 1)
        self.assertAlmostEqual(parsed["pointNotes"][0]["x"], 459.23, places=2)
        self.assertEqual(len(parsed["wayNotes"]), 1)
        self.assertEqual(parsed["wayNotes"][0]["wayId"], "37731470")
        self.assertEqual(len(parsed["sketchArrows"]), 1)
        self.assertEqual(parsed["sketchArrows"][0]["points"], [[457.6, 700.0], [457.6, 616.0]])

    def test_03_solve_single_road_and_waypoints(self):
        # Single road both directions on Tran Dai Nghia (1231582014) for motorcycle
        res_single = self.engine.solve_single_road("motorcycle", way_id="1231582014", scope="way", direction="both")
        self.assertTrue(res_single["valid"], res_single)
        self.assertEqual(len(res_single["routes"]), 2)

        # Multi-waypoint motorcycle into HUST campus
        res_wp = self.engine.solve_waypoints("motorcycle", ["1231582014#0", "856290137#0", "856290139#1"])
        self.assertTrue(res_wp["valid"], res_wp)
        self.assertGreaterEqual(len(res_wp["route"]["edges"]), 4)

        # Car must be rejected on HUST internal corridor 856290137#0
        res_car_bad = self.engine.solve_waypoints("car", ["1231582014#0", "856290137#0"])
        self.assertFalse(res_car_bad["valid"])

        # Pedestrian multi-waypoint route
        res_ped = self.engine.solve_waypoints("pedestrian", ["1231582014#0", "856290137#0", "1217463137#0"])
        self.assertTrue(res_ped["valid"], res_ped)
        self.assertGreaterEqual(len(res_ped["route"]["edges"]), 3)

    def test_04_reverse_route_and_snap_arrow(self):
        # Reverse a two-way Tran Dai Nghia route
        rev = self.engine.reverse_route("motorcycle", ["1231582014#0", "1231582014#1", "1231582014#2"])
        self.assertTrue(rev["valid"], rev)
        self.assertTrue(rev["route"]["edges"][0].startswith("-1231582014"))

        # Snap a freehand arrow drawn North -> South along Tran Dai Nghia into a valid SUMO route
        snap = self.engine.snap_arrow_to_route("motorcycle", [[457.5, 710.0], [458.0, 616.0], [459.0, 560.0]])
        self.assertTrue(snap["valid"], snap)
        self.assertGreaterEqual(len(snap["route"]["edges"]), 2)

    def test_05_save_does_not_touch_project_while_apply_updates_and_restore_reverts(self):
        orig_routes_sha = sha256_file(self.proj_root / "sumo" / "pilot.routes.json")
        orig_manifest_sha = sha256_file(self.proj_root / "sumo" / "pilot.manifest.json")

        ws = self.engine.workspace_from_project_routes()
        # Disable 1 route and add 1 custom route
        ws["routes"][0]["enabled"] = False
        solved = self.engine.solve_single_road("motorcycle", way_id="1231582014", scope="way", direction="forward")["routes"][0]
        ws["routes"].append({
            "id": "custom_test_moto_001",
            "kind": "motorcycle",
            "source": "custom",
            "enabled": True,
            "inCoreFocus": True,
            "edges": solved["edges"],
            "crossings": [],
            "waypoints": [],
            "startPos": solved["startPos"],
            "maxStartPos": solved["maxStartPos"],
            "endPos": solved["endPos"],
            "subkind": "campus_transit",
            "flowDir": "two_way",
            "flowRole": "campus_transit",
            "focus": "campus_core",
            "weight": 5,
            "note": "Custom test route",
        })

        # 1) SAVE must NOT touch sumo/
        save_res = self.engine.save_workspace(ws, create_history=True)
        self.assertTrue((self.nb_dir / "custom_routes.xml").exists())
        self.assertTrue((self.nb_dir / "preview.rou.xml").exists())
        self.assertTrue((self.nb_dir / "pilot.routes.preview.json").exists())
        self.assertIsNotNone(save_res["historyFile"])
        self.assertEqual(sha256_file(self.proj_root / "sumo" / "pilot.routes.json"), orig_routes_sha)
        self.assertEqual(sha256_file(self.proj_root / "sumo" / "pilot.manifest.json"), orig_manifest_sha)
        self.assertFalse(save_res["status"]["inSyncWithProject"])

        # 2) APPLY updates sumo/pilot.routes.json & pilot.manifest.json and creates backup_original/
        apply_res = self.engine.apply_to_project(ws, run_sumo_validate=False)
        self.assertTrue(apply_res["applied"], apply_res)
        self.assertNotEqual(sha256_file(self.proj_root / "sumo" / "pilot.routes.json"), orig_routes_sha)
        new_manifest = json.loads((self.proj_root / "sumo" / "pilot.manifest.json").read_text(encoding="utf-8"))
        self.assertEqual(new_manifest["routesSha256"], sha256_file(self.proj_root / "sumo" / "pilot.routes.json"))
        self.assertTrue(apply_res["status"]["inSyncWithProject"])
        self.assertTrue(apply_res["status"]["hasOriginalBackup"])

        # Disabled route must not be in applied pilot.routes.json; custom route must be present
        applied_pools = json.loads((self.proj_root / "sumo" / "pilot.routes.json").read_text(encoding="utf-8"))
        moto_ids = {r["id"] for r in applied_pools["motorcycle"]}
        self.assertNotIn(ws["routes"][0]["id"], moto_ids)
        self.assertIn("custom_test_moto_001", moto_ids)

        # 3) RESTORE reverts sumo/ byte-for-byte back to original
        restore_res = self.engine.restore_original_project()
        self.assertTrue(restore_res["restored"], restore_res)
        self.assertEqual(sha256_file(self.proj_root / "sumo" / "pilot.routes.json"), orig_routes_sha)
        self.assertEqual(sha256_file(self.proj_root / "sumo" / "pilot.manifest.json"), orig_manifest_sha)


class NetBuildServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmp = tempfile.TemporaryDirectory(prefix="netbuild-srv-")
        cls.proj_root, cls.nb_dir = _make_isolated_project(Path(cls._tmp.name))
        cls.engine = RouteEngine(project_root=cls.proj_root, net_build_dir=cls.nb_dir)
        cls.server, _ = create_server("127.0.0.1", 0, engine=cls.engine)
        cls.port = cls.server.server_address[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls._tmp.cleanup()

    def _get(self, path: str):
        with urlopen(self.base + path, timeout=10) as resp:
            return resp.status, resp.headers.get("Content-Type", ""), resp.read()

    def _post_json(self, path: str, body: dict):
        req = Request(
            self.base + path,
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))

    def test_static_and_api_endpoints(self):
        st, ctype, html = self._get("/")
        self.assertEqual(st, 200)
        self.assertIn("text/html", ctype)
        self.assertIn(b"SUMO Route Studio", html)

        st, _, css = self._get("/style.css")
        self.assertEqual(st, 200)
        self.assertIn(b"--accent", css)

        st, _, js = self._get("/app.js")
        self.assertEqual(st, 200)
        self.assertIn(b"/api/save", js)

        st, _, state_raw = self._get("/api/state")
        self.assertEqual(st, 200)
        state_data = json.loads(state_raw.decode("utf-8"))
        self.assertIn("snapshot", state_data)
        self.assertIn("workspace", state_data)
        self.assertGreater(len(state_data["workspace"]["routes"]), 400)

        st, single = self._post_json("/api/solve-single-road", {
            "kind": "motorcycle",
            "wayId": "1231582014",
            "scope": "way",
            "direction": "forward",
        })
        self.assertEqual(st, 200)
        self.assertTrue(single["valid"])

        st, val = self._post_json("/api/validate", {"workspace": state_data["workspace"], "runSumo": False})
        self.assertEqual(st, 200)
        self.assertTrue(val["ok"], val)

        st, saved = self._post_json("/api/save", {"workspace": state_data["workspace"]})
        self.assertEqual(st, 200)
        self.assertIsNotNone(saved["historyFile"])

        st, _, xml_bytes = self._get("/api/export-xml")
        self.assertEqual(st, 200)
        self.assertIn(b"<netBuild", xml_bytes)

        st, _, rou_bytes = self._get("/api/export-preview-rou")
        self.assertEqual(st, 200)
        self.assertIn(b"<routes>", rou_bytes)

        # Test waypoints, reverse, snap-arrow, history, import, apply & restore via HTTP API
        st, wp = self._post_json("/api/solve-waypoints", {
            "kind": "motorcycle",
            "waypoints": ["1231582014#0", "856290137#0", "856290139#1"],
        })
        self.assertEqual(st, 200)
        self.assertTrue(wp["valid"], wp)

        st, rev = self._post_json("/api/reverse-route", {
            "kind": "motorcycle",
            "edges": ["1231582014#0", "1231582014#1", "1231582014#2"],
        })
        self.assertEqual(st, 200)
        self.assertTrue(rev["valid"], rev)

        st, snapped = self._post_json("/api/snap-arrow", {
            "kind": "motorcycle",
            "points": [[457.5, 710.0], [458.0, 616.0], [459.0, 560.0]],
        })
        self.assertEqual(st, 200)
        self.assertTrue(snapped["valid"], snapped)

        st, _, hist_data = self._get(f"/api/history/{saved['historyFile']}")
        self.assertEqual(st, 200)
        hist_json = json.loads(hist_data.decode("utf-8"))
        self.assertEqual(hist_json["name"], saved["historyFile"])

        st, imported = self._post_json("/api/import-xml", {"xmlText": xml_bytes.decode("utf-8")})
        self.assertEqual(st, 200)
        self.assertEqual(len(imported["workspace"]["routes"]), len(state_data["workspace"]["routes"]))

        # Apply & Restore via HTTP API (inside isolated temp copy)
        ws_mod = state_data["workspace"]
        ws_mod["routes"][0]["enabled"] = False
        st, applied = self._post_json("/api/apply", {"workspace": ws_mod, "runSumo": False})
        self.assertEqual(st, 200)
        self.assertTrue(applied["applied"], applied)
        self.assertTrue(applied["status"]["hasOriginalBackup"])

        st, restored = self._post_json("/api/restore-original", {})
        self.assertEqual(st, 200)
        self.assertTrue(restored["restored"], restored)

    def test_06_sumo_headless_validation_passes(self):
        ws = self.engine.workspace_from_project_routes()
        # Add a custom route created by solve_single_road and validate all routes in real SUMO
        solved = self.engine.solve_single_road("motorcycle", way_id="1231582014", scope="way", direction="forward")["routes"][0]
        ws["routes"].append({
            "id": "custom_sumo_check_001",
            "kind": "motorcycle",
            "source": "custom",
            "enabled": True,
            "inCoreFocus": True,
            "edges": solved["edges"],
            "crossings": [],
            "waypoints": [],
            "startPos": solved["startPos"],
            "maxStartPos": solved["maxStartPos"],
            "endPos": solved["endPos"],
            "subkind": "campus_transit",
            "flowDir": "two_way",
            "flowRole": "campus_transit",
            "focus": "campus_core",
            "weight": 5,
            "note": "SUMO real check",
        })
        res = self.engine.validate_workspace(ws, run_sumo=True)
        self.assertTrue(res["ok"], res)
        self.assertIsNotNone(res["sumo"])
        self.assertGreater(res["sumo"]["completedVehicles"], 200)
        self.assertGreater(res["sumo"]["completedPersons"], 200)


if __name__ == "__main__":
    unittest.main()
