"""Surface coverage is checked in metres against final SUMO geometry."""
import json
import unittest

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from scripts.build_network import (
    D3_PARKING_DRIVEWAY_CUT,
    ROOT,
    TDN_GATE_CORNER_CUT,
    TDN_GATE_CORNER_FILL,
    TDN_SOUTH_ROAD_CUT,
    _select_visual_crosswalks,
    attach_crossing_edges,
    build_visual_net,
    buffer_lane,
    lane_kind,
    sumolib,
)


class SurfaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8"))
        imported, cls.net = build_visual_net()
        net_xml_path = ROOT / "sumo/pilot.net.xml"
        sim_net = sumolib.net.readNet(str(net_xml_path), withInternal=True, withPrograms=True)
        attach_crossing_edges(sim_net, net_xml_path)
        cls.active_crossing_ids, _, _, _ = _select_visual_crosswalks(cls.net, sim_net, net_xml_path)
        cls.original_sidewalks = {lane.getID() for edge in imported.getEdges(withInternal=True) for lane in edge.getLanes() if lane.getPermissions() == {"pedestrian"} and edge.getFunction() != "crossing"}
        cls.parts = {kind: [] for kind in ("road", "sidewalk", "crossing")}
        for surface in cls.data["surfaces"]:
            rings = surface["polygons"]
            cls.parts[surface["kind"]].append(Polygon(rings[0], rings[1:]))
        cls.surfaces = {kind: unary_union(parts) for kind, parts in cls.parts.items()}
        cls.tolerant_surfaces = {kind: geometry.buffer(.02) for kind, geometry in cls.surfaces.items()}

    def test_round_buffer_keeps_width_at_curves(self):
        curved = buffer_lane([(0, 0), (10, 0), (10, 10)], 2)
        self.assertTrue(curved.covers(Point(10.7, -.7)))
        self.assertFalse(curved.covers(Point(-.1, 0)))
        self.assertTrue(curved.is_valid)

    def test_straight_acute_duplicate_points_and_different_widths(self):
        for points, width in (([(0, 0), (10, 0)], 1.2), ([(0, 0), (10, 0), (2, 6)], 3.2), ([(0, 0), (0, 0), (10, 0)], 6.4)):
            with self.subTest(points=points, width=width):
                surface = buffer_lane(points, width)
                self.assertTrue(surface.is_valid)
                self.assertTrue(surface.covers(LineString(points)))
                self.assertTrue(surface.covers(Point(3, width*.49)))
                self.assertFalse(surface.covers(Point(-.1, 0)))
                self.assertFalse(surface.covers(Point(3, -width*.51)))

    def test_unions_preserve_median_holes(self):
        ring = buffer_lane([(0, 0), (20, 0), (20, 20), (0, 20), (0, 0)], 2)
        self.assertEqual(len(ring.interiors), 1)
        self.assertFalse(ring.covers(Point(10, 10)))
        self.assertTrue(any(len(part.interiors) for part in self.parts["road"]))

    def test_serialized_surfaces_are_valid(self):
        for kind, parts in self.parts.items():
            self.assertTrue(parts, kind)
            for polygon in parts:
                self.assertTrue(polygon.is_valid, kind)
                self.assertGreater(polygon.area, 0)

    def test_lane_widths_and_vehicle_connectors_are_covered_with_2cm_tolerance(self):
        for edge in self.net.getEdges(withInternal=True):
            for lane in edge.getLanes():
                if edge.getFunction() == "walkingarea":
                    continue
                if edge.getFunction() == "crossing" and edge.getID() in self.active_crossing_ids:
                    # Active crosswalks use the synced outward-tucked geometry verified in test_active_crosswalks_sit_on_continuous_road_asphalt.
                    continue
                if edge.getFunction() == "internal":
                    if not (lane.allows("passenger") or lane.allows("motorcycle")):
                        continue
                    kind = "road"
                else:
                    kind = lane_kind(
                        lane,
                        self.original_sidewalks,
                        suppress_internal_crossings=True,
                        active_crossing_ids=self.active_crossing_ids,
                    )
                expected = buffer_lane(lane.getShape(), lane.getWidth())
                if kind == "sidewalk":
                    expected = expected.difference(D3_PARKING_DRIVEWAY_CUT).difference(TDN_GATE_CORNER_CUT).difference(TDN_SOUTH_ROAD_CUT)
                elif kind == "road":
                    raw_missing = expected.difference(self.tolerant_surfaces[kind])
                    self.assertLessEqual(raw_missing.area, 0.5, lane.getID())
                    expected = expected.difference(TDN_GATE_CORNER_FILL)
                missing = expected.difference(self.tolerant_surfaces[kind])
                self.assertLess(missing.area, 1e-6, lane.getID())

    def test_d3_parking_driveway_curb_cut_and_curved_sidewalk_aprons(self):
        # Driveway mouth across Nhà xe D3-D5 entrance must be flush road (no raised sidewalk)
        self.assertFalse(self.surfaces["sidewalk"].covers(Point(438.2, 598.8)))
        self.assertTrue(self.surfaces["road"].covers(Point(438.2, 598.8)))
        # West curved sidewalk apron + raised tiled D3 front plaza
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(430.8, 592.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(430.0, 585.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(390.0, 592.0)))
        # East curved sidewalk apron wraps cleanly past Cổng TĐN South pillar toward fence
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(449.0, 596.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(450.29, 599.27)))

    def test_tdn_widened_road_and_flush_sidewalks_to_fence_and_buildings(self):
        # Widened Phố Trần Đại Nghĩa road (~8.4m carriageway at Y=635)
        self.assertTrue(self.surfaces["road"].covers(Point(455.3, 635.0)))
        self.assertTrue(self.surfaces["road"].covers(Point(463.0, 635.0)))
        # Flush sidewalks fill the former empty gaps right up to HUST fence (West) & KTX/Highlands (East)
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(451.0, 635.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(470.5, 635.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(450.5, 588.0)))
        self.assertTrue(self.surfaces["sidewalk"].covers(Point(470.5, 588.0)))

    def test_active_crosswalks_sit_on_continuous_road_asphalt(self):
        crosswalks = self.data.get("crosswalks", [])
        self.assertTrue(crosswalks)
        self.assertEqual({cw["id"] for cw in crosswalks}, self.active_crossing_ids)
        for cw in crosswalks:
            expected = buffer_lane(cw["shape"], cw["width"])
            self.assertLess(expected.difference(self.tolerant_surfaces["crossing"]).area, 1e-6, cw["id"])
            road_portion = expected.difference(self.tolerant_surfaces["sidewalk"])
            self.assertGreater(road_portion.area, 0, cw["id"])
            missing = road_portion.difference(self.tolerant_surfaces["road"])
            self.assertLess(missing.area, 1e-6, cw["id"])

    def test_exact_walkingarea_polygons_are_visible(self):
        for edge in self.net.getEdges(withInternal=True):
            if edge.getFunction() != "walkingarea":
                continue
            for lane in edge.getLanes():
                points = lane.getShape()
                if len(points) >= 3:
                    expected = (
                        Polygon(points)
                        .buffer(0)
                        .difference(D3_PARKING_DRIVEWAY_CUT)
                        .difference(TDN_GATE_CORNER_CUT)
                        .difference(TDN_SOUTH_ROAD_CUT)
                    )
                    self.assertLess(expected.difference(self.tolerant_surfaces["sidewalk"]).area, 1e-6, lane.getID())

    def test_tdn_gate_west_crosswalk_vertical_and_smooth_rounded_corners(self):
        c2 = next((cw for cw in self.data["crosswalks"] if cw.get("id") == ":283127795_c2"), None)
        self.assertIsNotNone(c2)
        self.assertEqual(len(c2["shape"]), 2)
        self.assertEqual(c2["shape"][0], [452.0, 612.35])
        self.assertEqual(c2["shape"][1], [452.0, 599.8])
        self.assertAlmostEqual(c2["width"], 2.4, places=4)

        ped_heads = [
            (head["x"], head["y"])
            for asm in self.data.get("signalAssemblies", [])
            if asm.get("id") == "GS_283127795"
            for head in asm.get("pedHeads", [])
            if head.get("crossingId") == ":283127795_c2"
        ]
        self.assertEqual(sorted(ped_heads), [(451.5, 599.1), (451.5, 613.05)])

        self.assertTrue(self.surfaces["road"].covers(Point(456.5, 609.5)))
        self.assertFalse(self.surfaces["sidewalk"].covers(Point(456.5, 609.5)))
        for sx, sy in ((453.0, 614.2), (450.2, 597.2), (450.29, 599.27)):
            pt = Point(sx, sy)
            self.assertTrue(self.surfaces["sidewalk"].covers(pt), f"sidewalk missing ({sx}, {sy})")
            self.assertFalse(self.surfaces["road"].covers(pt), f"road overlaps sidewalk ({sx}, {sy})")
        # Suppressed crossing nodes on TDN South carriageway must stay flush asphalt (no extruded curb slivers)
        for rx, ry in ((458.0, 589.8), (456.0, 593.9), (458.5, 591.5)):
            pt = Point(rx, ry)
            self.assertTrue(self.surfaces["road"].covers(pt), f"road missing ({rx}, {ry})")
            self.assertFalse(self.surfaces["sidewalk"].covers(pt), f"sidewalk sliver on road ({rx}, {ry})")

    def test_d3_front_sidewalk_trees_and_benches_preserved(self):
        d3_front_trees = [
            (tx, ty)
            for tx, ty in self.data.get("trees", [])
            if 356.5 <= tx <= 431.5 and 587.0 <= ty <= 598.5
        ]
        self.assertEqual(len(d3_front_trees), 5)
        for tx, ty in d3_front_trees:
            self.assertTrue(
                self.surfaces["sidewalk"].covers(Point(tx, ty)),
                f"D3 front tree ({tx}, {ty}) is not covered by sidewalk",
            )
        d3_front_benches = [
            b
            for b in self.data.get("benches", [])
            if 360.0 <= b["x"] <= 420.0 and 585.0 <= b["y"] <= 592.0
        ]
        self.assertEqual(len(d3_front_benches), 0)
        self.assertEqual(len(self.data.get("benches", [])), 26)


if __name__ == "__main__":
    unittest.main()
