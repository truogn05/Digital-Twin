"""Geographic regressions for the roads reported missing from the pilot."""
import json
import hashlib
import math
import unittest
import xml.etree.ElementTree as ET

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from scripts.build_network import (
    ACTIVE_TLS_IDS,
    ACTIVE_TLS_NODES,
    ALL_YELLOW_WAYS,
    CAMPUS_BLUE_ROADS,
    CAMPUS_CROSSING_SUPPRESS_WAYS,
    CAMPUS_PEDESTRIAN_SPINES,
    CAMPUS_SPINES,
    CAMPUS_VEHICLE_SPINES,
    CLIPS,
    CLOSED_GATE_WAY,
    CONNECTORS,
    CORE_ALLOWED_472431976_EDGES,
    CORE_EXCLUDED_37731777_EDGES,
    CORE_OUTER_EXCLUDED_WAYS,
    DEMOTE_TLS_NODES,
    EXTERNAL_MOTO_EXCLUDED_WAYS,
    EXTERNAL_PED_EXCLUDED_WAYS,
    HUST_CORRIDOR,
    HUST_GATES,
    KTX_GARAGE_EAST,
    KTX_GARAGE_WEST,
    KTX_GATES,
    KTX_PATHS,
    PARKING_CLUSTERS,
    ROOT,
    SYNTHETIC_BLUE_WAYS,
    UPGRADE_TLS_NODES,
    VALID_FLOW_DIRS,
    VALID_ROUTE_FOCUSES,
    _crossing_node_id,
    attach_crossing_edges,
    buffer_lane,
    build_visual_net,
    check_coverage,
    is_campus_internal_crossing,
    source_id,
    source_id_str,
    sumolib,
)


class NetworkCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        net_xml_path = ROOT / "sumo/pilot.net.xml"
        cls.net = sumolib.net.readNet(str(net_xml_path), withInternal=True)
        cls.crossing_edges_map = attach_crossing_edges(cls.net, net_xml_path)
        cls.source = ET.parse(ROOT / "sumo/pilot.osm.xml").getroot()
        cls.pools = json.loads((ROOT / "sumo/pilot.routes.json").read_text(encoding="utf-8"))
        cls.map = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8"))

    def test_giai_phong_and_campus_are_connected(self):
        self.assertTrue(check_coverage(self.net)["giaiPhongContinuousBothDirections"])

    def test_real_gate_nodes_and_access_restrictions_are_retained(self):
        nodes = {n.attrib["id"]: n for n in self.source.findall("node")}
        for gate in HUST_GATES:
            self.assertIn("barrier", {t.attrib["k"] for t in nodes[gate].findall("tag")})
        for way in self.source.findall("way"):
            if way.attrib["id"] in HUST_CORRIDOR:
                tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
                self.assertEqual(tags["motorcar"], "no")

    def test_authorized_campus_trips_exist_both_directions(self):
        for category in ("motorcycle", "pedestrian"):
            campus = [r for r in self.pools[category] if r.get("campusOnly")]
            self.assertGreaterEqual(len(campus), 10)
            for route in campus:
                self.assertTrue(all(self.net.getEdge(edge).allows(category) for edge in route["edges"]))
            used_ways = {source_id(self.net.getEdge(edge)) for route in campus for edge in route["edges"]}
            expected = CAMPUS_VEHICLE_SPINES if category == "motorcycle" else CAMPUS_SPINES
            self.assertTrue(expected <= used_ways)
        excluded_for_cars = (
            HUST_CORRIDOR | CAMPUS_SPINES | CAMPUS_BLUE_ROADS | SYNTHETIC_BLUE_WAYS | ALL_YELLOW_WAYS | KTX_PATHS
        )
        self.assertFalse(
            any(any(edge.lstrip("-").split("#")[0] in excluded_for_cars for edge in route["edges"]) for route in self.pools["car"])
        )

    def test_ktx_paths_split_garage_and_exclude_cars(self):
        ktx_edges = [e for e in self.net.getEdges() if e.getFunction() == "" and source_id(e) in KTX_PATHS]
        self.assertEqual({source_id(e) for e in ktx_edges}, KTX_PATHS)
        for edge in ktx_edges:
            self.assertFalse(edge.allows("passenger"), f"Cars must not use KTX edge {edge.getID()}")
            self.assertTrue(edge.allows("motorcycle"), f"Motorcycles must use KTX edge {edge.getID()}")
            self.assertTrue(edge.allows("pedestrian"), f"Pedestrians must use KTX edge {edge.getID()}")
        nodes = {n.attrib["id"]: n for n in self.source.findall("node")}
        for gate in KTX_GATES:
            self.assertIn("barrier", {t.attrib["k"] for t in nodes[gate].findall("tag")})
        east_nodes = {n for e in ktx_edges if source_id(e) == KTX_GARAGE_EAST for n in (e.getFromNode(), e.getToNode())}
        west_nodes = {n for e in ktx_edges if source_id(e) == KTX_GARAGE_WEST for n in (e.getFromNode(), e.getToNode())}
        self.assertTrue(east_nodes.isdisjoint(west_nodes), "Garage East and West ends must stay split")
        for category in ("motorcycle", "pedestrian"):
            ktx_routes = [r for r in self.pools[category] if any(edge.lstrip("-").split("#")[0] in KTX_PATHS for edge in r["edges"])]
            self.assertGreaterEqual(len(ktx_routes), 20 if category == "motorcycle" else 18)
            signed_used = {edge.split("#")[0] for r in ktx_routes for edge in r["edges"]}
            self.assertTrue({f"{sign}{wid}" for wid in KTX_PATHS for sign in ("", "-")} <= signed_used)
            for route in ktx_routes:
                used = {edge.lstrip("-").split("#")[0] for edge in route["edges"]}
                self.assertFalse({KTX_GARAGE_EAST, KTX_GARAGE_WEST} <= used, f"Route bridges split garage: {route['id']}")
        road_ids = {r["id"].rsplit("_", 1)[0].lstrip("-").split("#")[0] for r in self.map["roads"]}
        self.assertTrue(KTX_PATHS <= road_ids)

    def test_map_contains_corridor_and_named_gates(self):
        road_ids = {r["id"].split("_")[0].lstrip("-").split("#")[0] for r in self.map["roads"] if r["kind"] == "road"}
        self.assertTrue(HUST_CORRIDOR <= road_ids)
        labels = {label["text"] for label in self.map["labels"]}
        self.assertTrue({"Cổng Parabol", "Cổng Trần Đại Nghĩa", "Cổng số 1 Đại Cồ Việt", "Cổng C7–C9 Đại Cồ Việt", "Đường đôi Bách khoa"} <= labels)

    def test_connectors_and_campus_spines_remain_present(self):
        source_ids = {way.attrib["id"] for way in self.source.findall("way")}
        self.assertTrue(CONNECTORS | CAMPUS_SPINES <= source_ids)
        map_ids = {r["id"].rsplit("_", 1)[0].lstrip("-").split("#")[0] for r in self.map["roads"]}
        self.assertTrue(CONNECTORS | CAMPUS_SPINES <= map_ids)

    def test_original_node_ids_are_preserved_without_coordinate_snapping(self):
        original = {way.attrib["id"]: way for way in ET.parse(ROOT / "map/map.osm").getroot().findall("way")}
        filtered = {way.attrib["id"]: way for way in self.source.findall("way")}
        for way_id in CONNECTORS | CAMPUS_SPINES:
            self.assertEqual([nd.attrib["ref"] for nd in original[way_id].findall("nd")], [nd.attrib["ref"] for nd in filtered[way_id].findall("nd")], way_id)

    def test_open_connectors_are_reachable_to_and_from_public_main_roads(self):
        normal = [edge for edge in self.net.getEdges() if edge.getFunction() == ""]
        main = [edge for edge in normal if edge.getName() in CLIPS]
        selected = CONNECTORS | CAMPUS_SPINES
        for edge in normal:
            if source_id(edge) not in selected:
                continue
            for vclass in ("passenger", "motorcycle", "pedestrian"):
                if not edge.allows(vclass):
                    continue
                if (source_id(edge), vclass) in {("28924715", "passenger"), ("36730545", "motorcycle")}:
                    # These terminate at destination/parking boundaries, with no new internal OD or guessed turnaround.
                    continue
                self.assertTrue(any(road.allows(vclass) and self.net.getShortestPath(road, edge, vClass=vclass)[0] for road in main), f"{edge.getID()} unreachable from main roads: {vclass}")
                self.assertTrue(any(road.allows(vclass) and self.net.getShortestPath(edge, road, vClass=vclass)[0] for road in main), f"{edge.getID()} cannot return to main roads: {vclass}")

    def test_ngo_30_motorcycle_exception_and_car_direction(self):
        ngo_30 = [e for e in self.net.getEdges() if source_id(e) == "472431975"]
        self.assertTrue(any(e.getID().startswith("-") for e in ngo_30))
        self.assertTrue(any(not e.getID().startswith("-") for e in ngo_30))
        for edge in ngo_30:
            self.assertTrue(edge.allows("motorcycle"))
            self.assertEqual(edge.allows("passenger"), not edge.getID().startswith("-"))

    def test_gate_way_open_and_destination_access_restricted(self):
        for edge in self.net.getEdges():
            if source_id(edge) == CLOSED_GATE_WAY:
                for vclass in ("passenger", "motorcycle", "pedestrian"):
                    self.assertTrue(edge.allows(vclass), f"Gate way must be open for {vclass}")
            if source_id(edge) == "1460717681":
                self.assertFalse(edge.allows("passenger"))
        for category, routes in self.pools.items():
            for route in routes:
                if not route.get("campusOnly"):
                    self.assertIn(self.net.getEdge(route["edges"][0]).getName(), CLIPS)
                    self.assertIn(self.net.getEdge(route["edges"][-1]).getName(), CLIPS)
                if category == "car":
                    self.assertFalse(any(source_id(self.net.getEdge(edge)) == "28924715" for edge in route["edges"]))
            if category != "car":
                covered = {source_id(self.net.getEdge(edge)) for route in routes for edge in route["edges"]}
                expected_ways = CONNECTORS | (CAMPUS_VEHICLE_SPINES if category == "motorcycle" else CAMPUS_SPINES)
                self.assertTrue(expected_ways <= covered)
        gate_routes = [route for routes in self.pools.values() for route in routes
                       if any(source_id(self.net.getEdge(edge)) == CLOSED_GATE_WAY for edge in route["edges"])]
        self.assertTrue(gate_routes, "Opened gate must appear in at least one route")

    def test_assets_match_final_network_and_original_source_provenance(self):
        manifest = json.loads((ROOT / "sumo/pilot.manifest.json").read_text(encoding="utf-8"))
        network_id = hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest()
        self.assertEqual(self.map["networkId"], network_id)
        self.assertEqual(manifest["networkId"], network_id)
        self.assertEqual(manifest["routesSha256"], hashlib.sha256((ROOT / "sumo/pilot.routes.json").read_bytes()).hexdigest())
        records = {entry["id"]: entry for entry in manifest["sourceWays"]}
        self.assertEqual(records[CLOSED_GATE_WAY]["version"], "23")
        self.assertEqual(records[CLOSED_GATE_WAY]["auditCheckedAt"], "2026-11-02")
        self.assertEqual(records["472431975"]["tags"]["oneway:motorcycle"], "no")
        self.assertIn("283127795", records[CLOSED_GATE_WAY]["requiredNodes"])
        self.assertIn("442572167", records[CLOSED_GATE_WAY]["requiredNodes"])
        self.assertIn("opened", records[CLOSED_GATE_WAY]["retainedReason"])
        self.assertEqual(len(self.map["barriers"]), 0)

    def test_hust_buildings_include_names_levels_archetypes_and_parts(self):
        by_name = {b.get("name"): b for b in self.map["buildings"] if b.get("name")}
        for name in ("D3", "D5", "D3-5", "D7", "Thư viện Tạ Quang Bửu", "C1", "C7", "Nhà B1"):
            self.assertIn(name, by_name)
            self.assertTrue(by_name[name].get("isHust"))
            self.assertGreaterEqual(by_name[name].get("levels", 0), 4)
        self.assertEqual(by_name["D3"]["archetype"], "hust_lecture_hall")
        self.assertEqual(by_name["D5"]["archetype"], "hust_lecture_hall")
        self.assertEqual(by_name["Thư viện Tạ Quang Bửu"]["archetype"], "hust_library")
        self.assertEqual(by_name["Thư viện Tạ Quang Bửu"]["levels"], 10)
        self.assertGreaterEqual(len(by_name["C7"].get("parts", [])), 5)
        self.assertGreaterEqual(len(by_name["Nhà B1"].get("parts", [])), 5)
        self.assertGreaterEqual(len(self.map.get("campusZones", [])), 30)
        self.assertGreaterEqual(len(self.map.get("campusPaths", [])), 15)
        self.assertGreaterEqual(len(self.map.get("trees", [])), 400)
        self.assertIn("parabol", self.map)

    def test_six_parking_clusters_spawn_despawn_only_and_no_pass_through(self):
        all_parking_moto_ways = {w for spec in PARKING_CLUSTERS.values() for w in spec["moto_ways"]}
        for pid, spec in PARKING_CLUSTERS.items():
            to_routes = [r for r in self.pools["motorcycle"] if r.get("parkingId") == pid and r.get("subkind") == "to_parking"]
            from_routes = [r for r in self.pools["motorcycle"] if r.get("parkingId") == pid and r.get("subkind") == "from_parking"]
            self.assertGreaterEqual(len(to_routes), 2, f"Missing to_parking routes for {pid}")
            self.assertGreaterEqual(len(from_routes), 2, f"Missing from_parking routes for {pid}")
            for r in to_routes:
                self.assertIn(source_id(self.net.getEdge(r["edges"][-1])), spec["moto_ways"], r["id"])
            for r in from_routes:
                self.assertIn(source_id(self.net.getEdge(r["edges"][0])), spec["moto_ways"], r["id"])
        for route in self.pools["motorcycle"]:
            if route.get("subkind") not in {"to_parking", "from_parking"}:
                used = {source_id(self.net.getEdge(e)) for e in route["edges"]}
                self.assertTrue(used.isdisjoint(all_parking_moto_ways), f"Shortcut through parking spur: {route['id']}")

    def test_yellow_walkways_and_1217463137_are_pedestrian_only(self):
        c3_c5 = [e for e in self.net.getEdges() if e.getFunction() == "" and source_id(e) in CAMPUS_PEDESTRIAN_SPINES]
        self.assertTrue(c3_c5)
        for edge in c3_c5:
            self.assertTrue(edge.allows("pedestrian"))
            self.assertFalse(edge.allows("motorcycle"))
            self.assertFalse(edge.allows("passenger"))
        ped_edges = {source_id(e) for e in self.net.getEdges() if e.getFunction() == "" and e.allows("pedestrian")}
        for wid in ALL_YELLOW_WAYS:
            edges = [e for e in self.net.getEdges() if e.getFunction() == "" and source_id(e) == wid]
            self.assertTrue(edges, f"Missing yellow walkway {wid}")
            for edge in edges:
                self.assertTrue(edge.allows("pedestrian"))
                self.assertFalse(edge.allows("motorcycle"))
                self.assertFalse(edge.allows("passenger"))
        self.assertTrue(ALL_YELLOW_WAYS <= ped_edges)
        ped_used = {source_id(self.net.getEdge(eid)) for r in self.pools["pedestrian"] for eid in r["edges"]}
        self.assertTrue(ALL_YELLOW_WAYS <= ped_used)

    def test_no_zebra_crosswalks_drawn_inside_hust_ktx_and_midblock_crossings_exist(self):
        crossing_polys = unary_union([Polygon(s["polygons"][0], s["polygons"][1:]) for s in self.map["surfaces"] if s["kind"] == "crossing"])
        self.assertFalse(crossing_polys.is_empty)
        crosswalks = self.map.get("crosswalks", [])
        self.assertTrue(crosswalks)

        _, visual_net = build_visual_net()
        visual_ce_map = getattr(visual_net, "_crossing_edges_map", {})
        self.assertEqual(len(crosswalks), 4, [cw["id"] for cw in crosswalks])
        for cw in crosswalks:
            cid = cw["id"]
            nid = _crossing_node_id(cid)
            self.assertIn(nid, ACTIVE_TLS_NODES, cid)
            self.assertIn(cw["tlsId"], ACTIVE_TLS_IDS, cid)
            self.assertNotIn(nid, DEMOTE_TLS_NODES, cid)
            self.assertFalse(nid.startswith(("cross_", "med_")), cid)
            self.assertTrue(visual_net.hasEdge(cid), cid)
            edge = visual_net.getEdge(cid)
            self.assertFalse(is_campus_internal_crossing(edge, visual_ce_map), cid)
            suppress_ways = CAMPUS_CROSSING_SUPPRESS_WAYS - (
                {"37731470", "856290137", "856290140"} if nid in ACTIVE_TLS_NODES else set()
            )
            crossed = visual_ce_map.get(cid, [])
            self.assertTrue(crossed, f"Missing crossingEdges metadata for {cid}")
            self.assertFalse(
                any(source_id_str(eid) in suppress_ways for eid in crossed),
                f"Crosswalk {cid} crosses suppressed HUST/KTX/driveway way: {crossed}",
            )

        # Ensure surfaces["crossing"] contains no stray polygons outside vetted crosswalks or outside Cong TDN.
        cw_union = unary_union([buffer_lane(cw["shape"], cw["width"]) for cw in crosswalks]).buffer(0.02)
        self.assertLess(crossing_polys.difference(cw_union).area, 1e-6)
        for net_obj, ce_map in ((self.net, self.crossing_edges_map), (visual_net, visual_ce_map)):
            for edge in net_obj.getEdges(withInternal=True):
                if edge.getFunction() != "crossing":
                    continue
                if is_campus_internal_crossing(edge, ce_map) or _crossing_node_id(edge) not in ACTIVE_TLS_NODES:
                    pts = edge.getShape()
                    mid = pts[len(pts) // 2]
                    self.assertFalse(crossing_polys.contains(Point(mid)), f"Unexpected zebra crosswalk surface at {edge.getID()}")

        # Cong TDN (283127795) must have all 4 deduplicated crosswalks within 45m and none elsewhere.
        tdn_x, tdn_y = self.net.getNode("283127795").getCoord()
        near_tdn = [
            cw for cw in crosswalks
            if math.hypot(
                (cw["shape"][0][0] + cw["shape"][-1][0]) * 0.5 - tdn_x,
                (cw["shape"][0][1] + cw["shape"][-1][1]) * 0.5 - tdn_y,
            ) <= 45.0
        ]
        self.assertEqual(len(near_tdn), 4, [cw["id"] for cw in near_tdn])
        for cw in near_tdn:
            self.assertEqual(_crossing_node_id(cw["id"]), "283127795", cw["id"])
            self.assertEqual(cw["tlsId"], "GS_283127795", cw["id"])

        midblock_crossings = [
            e for e in self.net.getEdges(withInternal=True)
            if e.getFunction() == "crossing" and e.getFromNode().getID().startswith(("cross_", "med_"))
        ]
        self.assertTrue(midblock_crossings)
        for edge in midblock_crossings:
            pts = edge.getShape()
            mid = pts[len(pts) // 2]
            self.assertFalse(crossing_polys.contains(Point(mid)), f"Unexpected zebra crosswalk stripe at {edge.getID()}")
        midblock_routes = [r for r in self.pools["pedestrian"] if r.get("subkind") == "campus_midblock_cross"]
        self.assertGreaterEqual(len(midblock_routes), 20)
        self.assertTrue(all(r.get("crossings") for r in midblock_routes))

    def test_midblock_crossings_allow_continuous_queueing_and_tdn_crosswalks_sync_with_sumo(self):
        net_root = ET.parse(ROOT / "sumo/pilot.net.xml").getroot()
        edges = {e.attrib["id"]: e for e in net_root.findall("edge")}
        node_veh_legs = {}
        for eid, e in edges.items():
            if e.attrib.get("function", "") != "":
                continue
            lanes = e.findall("lane")
            allows_veh = any(
                (not l.attrib.get("allow") and "passenger" not in l.attrib.get("disallow", "").split())
                or bool(set(l.attrib.get("allow", "").split()) - {"pedestrian"})
                for l in lanes
            )
            if allows_veh:
                u, v = e.attrib["from"], e.attrib["to"]
                node_veh_legs.setdefault(u, set()).add(v)
                node_veh_legs.setdefault(v, set()).add(u)
        crossing_nodes = {
            _crossing_node_id(eid)
            for eid, e in edges.items()
            if e.attrib.get("function") == "crossing"
        }
        checked = 0
        for conn in net_root.findall("connection"):
            f_id, t_id = conn.attrib.get("from", ""), conn.attrib.get("to", "")
            if f_id.startswith(":") or t_id.startswith(":") or f_id not in edges:
                continue
            nid = edges[f_id].attrib["to"]
            if nid in crossing_nodes and len(node_veh_legs.get(nid, set())) <= 2 and nid not in ACTIVE_TLS_NODES:
                self.assertEqual(conn.attrib.get("keepClear"), "0", f"Midblock crossing {nid} connection {f_id}->{t_id} must allow continuous queueing")
                checked += 1
            elif nid in ACTIVE_TLS_NODES:
                self.assertNotEqual(conn.attrib.get("keepClear"), "0", f"TLS intersection {nid} must keep clear")
        self.assertGreaterEqual(checked, 100)

        # Verify all 4 TDN crosswalks in map.json align tightly with SUMO pilot.net.xml crossings.
        for cw in self.map.get("crosswalks", []):
            cid = cw["id"]
            self.assertTrue(self.net.hasEdge(cid), cid)
            sim_lane = self.net.getEdge(cid).getLanes()[0]
            sim_pts = sim_lane.getShape()
            sim_mid = ((sim_pts[0][0] + sim_pts[-1][0]) * 0.5, (sim_pts[0][1] + sim_pts[-1][1]) * 0.5)
            web_pts = cw["shape"]
            web_mid = ((web_pts[0][0] + web_pts[-1][0]) * 0.5, (web_pts[0][1] + web_pts[-1][1]) * 0.5)
            dist = math.hypot(web_mid[0] - sim_mid[0], web_mid[1] - sim_mid[1])
            self.assertLess(dist, 0.05, f"SUMO crossing {cid} drifted {dist:.2f}m from web crosswalk")
            self.assertAlmostEqual(cw["width"], 2.4, places=2)
            self.assertAlmostEqual(cw["width"], round(float(sim_lane.getWidth()), 2), places=2)

    def test_signal_assemblies_and_major_intersections_match_net(self):
        net_root = ET.parse(ROOT / "sumo/pilot.net.xml").getroot()
        tl_elems = {el.attrib["id"]: el for el in net_root.findall("tlLogic")}
        assemblies = self.map.get("signalAssemblies", [])
        asm_by_id = {asm["id"]: asm for asm in assemblies}

        self.assertEqual(len(assemblies), len(tl_elems))
        self.assertEqual(set(asm_by_id), set(tl_elems))
        self.assertEqual(set(asm_by_id), set(ACTIVE_TLS_IDS))
        self.assertEqual(set(asm_by_id), {"GS_283127795"})
        self.assertEqual(len(self.map.get("signals", [])), 1)
        self.assertEqual(self.map["signals"][0]["id"], "GS_283127795")
        self.assertEqual(UPGRADE_TLS_NODES, {})

        for demoted in DEMOTE_TLS_NODES:
            self.assertNotIn(demoted, tl_elems)
            self.assertNotIn(demoted, asm_by_id)
            self.assertFalse(any(asm["nodeId"] == demoted for asm in assemblies), demoted)
            if self.net.hasNode(demoted):
                self.assertNotEqual(self.net.getNode(demoted).getType(), "traffic_light", demoted)

        tdn_asm = asm_by_id["GS_283127795"]
        self.assertEqual(tdn_asm["nodeId"], "283127795")
        self.assertEqual(len(tdn_asm["vehicleHeads"]), 4)
        self.assertEqual(len(tdn_asm["pedHeads"]), 8)

        for asm in assemblies:
            tl_id = asm["id"]
            phases = tl_elems[tl_id].findall("phase")
            self.assertTrue(phases, tl_id)
            state_len = len(phases[0].attrib["state"])
            self.assertTrue(all(len(ph.attrib["state"]) == state_len for ph in phases), tl_id)
            for vh in asm["vehicleHeads"]:
                self.assertTrue(vh["linkIndices"], tl_id)
                for li in vh["linkIndices"]:
                    self.assertGreaterEqual(li, 0, tl_id)
                    self.assertLess(li, state_len, tl_id)
            for ph in asm["pedHeads"]:
                li = ph["linkIndex"]
                self.assertGreaterEqual(li, 0, tl_id)
                self.assertLess(li, state_len, tl_id)
                ped_green = sum(float(p.attrib["duration"]) for p in phases if p.attrib["state"][li] in ("G", "g"))
                self.assertGreaterEqual(ped_green, 6.0, f"Ped link {li} at TLS {tl_id} green={ped_green}s < 6s")

        # GS_283127795: no crossing lane turns on 856290140#3, free right-turn on red, and 3D heads still cycle R/Y/G.
        tdn_conns = [c.attrib for c in net_root.findall("connection") if c.attrib.get("tl") == "GS_283127795"]
        for c in tdn_conns:
            if c.get("from") == "856290140#3":
                if c.get("fromLane") == "1":
                    self.assertNotIn(c.get("dir"), ("l", "L"), f"Right lane must not turn left: {c}")
                elif c.get("fromLane") == "2":
                    self.assertNotEqual(c.get("dir"), "r", f"Left lane must not turn right: {c}")
        tdn_phases = tl_elems["GS_283127795"].findall("phase")
        right_links = [int(c["linkIndex"]) for c in tdn_conns if not c["from"].startswith(":") and c.get("dir") == "r"]
        self.assertTrue(right_links)
        for li in right_links:
            for ph in tdn_phases:
                self.assertIn(ph.attrib["state"][li], ("G", "g"), f"Right-turn link {li} blocked on phase {ph.attrib['state']}")
        for vh in tdn_asm["vehicleHeads"]:
            aspects = set()
            for ph in tdn_phases:
                chars = [ph.attrib["state"][li] for li in vh["linkIndices"]]
                if any(ch in ("G", "g") for ch in chars):
                    aspects.add("green")
                elif any(ch in ("Y", "y") for ch in chars):
                    aspects.add("yellow")
                else:
                    aspects.add("red")
            self.assertEqual(aspects, {"green", "yellow", "red"}, f"3D head {vh['linkIndices']} missing aspects: {aspects}")

    def test_campus_dwell_points_valid_and_present_in_map_and_manifest(self):
        manifest = json.loads((ROOT / "sumo/pilot.manifest.json").read_text(encoding="utf-8"))
        benches = self.map.get("benches", [])
        dwell = self.map.get("dwellPoints", [])
        self.assertGreaterEqual(len(benches), 25)
        self.assertGreaterEqual(len(dwell), 75)
        self.assertEqual(dwell, manifest.get("dwellPoints", []))
        bench_by_id = {b["id"]: b for b in benches}
        self.assertEqual(len(bench_by_id), len(benches))
        for b in benches:
            self.assertEqual(b.get("seats"), 3)
            self.assertAlmostEqual(b.get("length", 0.0), 2.2, places=2)
        buildings = unary_union([Polygon(b["polygons"][0], b["polygons"][1:]) for b in self.map["buildings"] if b.get("polygons")])
        for pt in dwell:
            self.assertIn("x", pt)
            self.assertIn("y", pt)
            self.assertIn("angle", pt)
            self.assertIn("benchId", pt, f"Ground sitting point without bench: {pt}")
            self.assertIn(pt["benchId"], bench_by_id, f"Unknown benchId: {pt}")
            bench = bench_by_id[pt["benchId"]]
            self.assertLessEqual(math.hypot(pt["x"] - bench["x"], pt["y"] - bench["y"]), bench["length"] * 0.5)
            self.assertFalse(buildings.contains(Point(pt["x"], pt["y"])), f"Dwell point inside building: {pt}")

        lib_benches = [b for b in benches if b.get("zone") == "1196399763"]
        self.assertGreaterEqual(len(lib_benches), 10)
        self.assertEqual(len(lib_benches) % 2, 0, "Library benches must be arranged in symmetric pairs")
        axis_x = sum(b["x"] for b in lib_benches) / len(lib_benches)
        for b in lib_benches:
            mirror_x = 2 * axis_x - b["x"]
            self.assertTrue(
                any(abs(o["x"] - mirror_x) < 0.05 and abs(o["y"] - b["y"]) < 0.05 for o in lib_benches if o["id"] != b["id"]),
                f"Library bench {b} has no mirror counterpart across x={axis_x:.2f}",
            )

    def test_every_route_has_valid_directional_metadata_and_external_isolation(self):
        for category, routes in self.pools.items():
            self.assertTrue(routes, category)
            for route in routes:
                self.assertIn(route.get("flowDir"), VALID_FLOW_DIRS, route["id"])
                self.assertIn(route.get("focus"), VALID_ROUTE_FOCUSES, route["id"])
                self.assertTrue(isinstance(route.get("flowRole"), str) and route["flowRole"], route["id"])
                used_ways = {source_id(self.net.getEdge(eid)) for eid in route["edges"]}
                if route.get("subkind") == "external":
                    self.assertNotIn("campusOnly", route, route["id"])
                    self.assertEqual(route["flowDir"], "external", route["id"])
                    if category == "pedestrian":
                        self.assertTrue(used_ways.isdisjoint(ALL_YELLOW_WAYS | KTX_PATHS), f"External ped entered yellow/KTX: {route['id']}")
                        self.assertTrue(used_ways.isdisjoint(EXTERNAL_PED_EXCLUDED_WAYS), f"External ped entered campus: {route['id']}")
                    elif category == "motorcycle":
                        self.assertTrue(used_ways.isdisjoint(HUST_CORRIDOR | KTX_PATHS), f"External moto entered HUST/KTX: {route['id']}")
                        self.assertTrue(used_ways.isdisjoint(EXTERNAL_MOTO_EXCLUDED_WAYS), f"External moto entered campus: {route['id']}")
                else:
                    self.assertTrue(route.get("campusOnly"), f"Campus/KTX/gate route missing campusOnly: {route['id']}")

    def test_directional_inbound_outbound_and_ktx_coverage(self):
        moto_routes = self.pools["motorcycle"]
        for pid in PARKING_CLUSTERS:
            inbound = [r for r in moto_routes if r.get("parkingId") == pid and r.get("subkind") == "to_parking"]
            outbound = [r for r in moto_routes if r.get("parkingId") == pid and r.get("subkind") == "from_parking"]
            self.assertGreaterEqual(len(inbound), 4, pid)
            self.assertGreaterEqual(len(outbound), 4, pid)
            self.assertTrue(all(r["flowDir"] == "inbound" and r["flowRole"] == "to_parking" for r in inbound), pid)
            self.assertTrue(all(r["flowDir"] == "outbound" and r["flowRole"] == "from_parking" for r in outbound), pid)
            if pid != "B6":
                self.assertTrue(
                    all(
                        self.net.getEdge(r["edges"][0]).getName() in CLIPS or r["edges"][0] == "-856290141#0"
                        for r in inbound
                    ),
                    pid,
                )
                self.assertTrue(all(self.net.getEdge(r["edges"][-1]).getName() in CLIPS for r in outbound), pid)
        self.assertGreaterEqual(sum(1 for r in moto_routes if r.get("focus") == "ktx"), 20)
        self.assertGreaterEqual(sum(1 for r in moto_routes if r.get("subkind") == "campus_transit" and r.get("flowDir") == "inbound"), 6)
        self.assertGreaterEqual(sum(1 for r in moto_routes if r.get("subkind") == "campus_transit" and r.get("flowDir") == "outbound"), 6)

        ped_routes = self.pools["pedestrian"]
        ped_ktx_routes = [r for r in ped_routes if any(source_id(self.net.getEdge(e)) in KTX_PATHS for e in r["edges"])]
        self.assertGreaterEqual(len(ped_ktx_routes), 24)
        for role, expected_dir, minimum in (
            ("ktx_to_campus", "inbound", 12),
            ("campus_to_ktx", "outbound", 12),
            ("parking_to_hall", "inbound", 12),
            ("hall_to_parking", "outbound", 12),
            ("gate_to_campus", "inbound", 10),
            ("campus_to_gate", "outbound", 10),
            ("noon_circulation", "two_way", 40),
        ):
            matched = [r for r in ped_routes if r.get("flowRole") == role]
            self.assertGreaterEqual(len(matched), minimum, role)
            self.assertTrue(all(r["flowDir"] == expected_dir for r in matched), role)
        for pid in PARKING_CLUSTERS:
            self.assertTrue(any(r.get("parkingId") == pid and r.get("flowRole") == "parking_to_hall" for r in ped_routes), pid)
            self.assertTrue(any(r.get("parkingId") == pid and r.get("flowRole") == "hall_to_parking" for r in ped_routes), pid)

    def test_core_focus_routes_cover_tdn_campus_and_ktx(self):
        for category, min_core in (("motorcycle", 60), ("car", 6), ("pedestrian", 120)):
            routes = self.pools[category]
            for route in routes:
                self.assertIsInstance(route.get("inCoreFocus"), bool, route["id"])
            core = [r for r in routes if r.get("inCoreFocus")]
            self.assertGreaterEqual(len(core), min_core, category)
            for route in core:
                for eid in route["edges"]:
                    wid = source_id(self.net.getEdge(eid))
                    self.assertNotIn(wid, CORE_OUTER_EXCLUDED_WAYS, f"{route['id']} leaked onto {wid}")
                    self.assertNotIn(eid, CORE_EXCLUDED_37731777_EDGES, f"{route['id']} leaked onto {eid}")
                    if wid == "472431976":
                        self.assertIn(eid, CORE_ALLOWED_472431976_EDGES, f"{route['id']} leaked onto {eid}")

        core_moto = [r for r in self.pools["motorcycle"] if r.get("inCoreFocus")]
        for pid in PARKING_CLUSTERS:
            self.assertGreaterEqual(
                sum(1 for r in core_moto if r.get("parkingId") == pid and r.get("subkind") == "to_parking"),
                1,
                pid,
            )
            self.assertGreaterEqual(
                sum(1 for r in core_moto if r.get("parkingId") == pid and r.get("subkind") == "from_parking"),
                1,
                pid,
            )
        core_moto_edges = {eid for r in core_moto for eid in r["edges"]}
        for expected_edge in ("1226367640#0", "1231582014#0", "37731777#2", "37731470#4", "596802431#1", "897520484", "1222990805"):
            self.assertIn(expected_edge, core_moto_edges)

        core_car = [r for r in self.pools["car"] if r.get("inCoreFocus")]
        core_car_ways = {source_id(self.net.getEdge(eid)) for r in core_car for eid in r["edges"]}
        self.assertTrue({"1226367640", "1231582014", "37731777", "37731470"} <= core_car_ways)
        self.assertTrue(core_car_ways.isdisjoint(HUST_CORRIDOR | KTX_PATHS))

    def test_library_three_direction_pedestrian_flows_dwell_and_tdn_ped_green(self):
        library_ways = {"1207082387", "1206423373", "1206423372", "1207082388", "596802483"}
        for wid in library_ways:
            edges = [e for e in self.net.getEdges() if e.getFunction() == "" and source_id(e) == wid]
            self.assertTrue(edges, f"Missing library walkway {wid}")
            for edge in edges:
                self.assertTrue(edge.allows("pedestrian"), edge.getID())
                self.assertFalse(edge.allows("motorcycle"), edge.getID())
                self.assertFalse(edge.allows("passenger"), edge.getID())

        core_ped = [r for r in self.pools["pedestrian"] if r.get("inCoreFocus")]
        lib_door_routes = [r for r in core_ped if any(source_id_str(e) == "1207082388" for e in r["edges"])]
        self.assertGreaterEqual(len(lib_door_routes), 18)
        for approach_wid in ("1207082387", "1206423373", "1206423372", "596802483"):
            matched = [r for r in lib_door_routes if any(source_id_str(e) == approach_wid for e in r["edges"])]
            self.assertGreaterEqual(len(matched), 4, f"Missing library door routes via {approach_wid}")

        lib_dwell = [pt for pt in self.map.get("dwellPoints", []) if pt.get("zone") == "1196399763"]
        self.assertGreaterEqual(len(lib_dwell), 24)
        self.assertLessEqual(len(lib_dwell), 36)

        net_root = ET.parse(ROOT / "sumo/pilot.net.xml").getroot()
        tl_tdn = next(el for el in net_root.findall("tlLogic") if el.attrib["id"] == "GS_283127795")
        phases = tl_tdn.findall("phase")
        tdn_asm = next(asm for asm in self.map["signalAssemblies"] if asm["id"] == "GS_283127795")
        for ph in tdn_asm["pedHeads"]:
            li = ph["linkIndex"]
            ped_green = sum(float(p.attrib["duration"]) for p in phases if p.attrib["state"][li] in ("G", "g"))
            self.assertGreaterEqual(ped_green, 10.0, f"TDN ped link {li} green={ped_green}s < 10s")


if __name__ == "__main__":
    unittest.main()
