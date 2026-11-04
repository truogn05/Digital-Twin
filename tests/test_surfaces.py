"""Surface coverage is checked in metres against final SUMO geometry."""
import json
import unittest

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

from scripts.build_network import ROOT, buffer_lane, lane_kind, sumolib


class SurfaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8"))
        cls.net = sumolib.net.readNet(str(ROOT / "sumo/pilot.net.xml"), withInternal=True)
        imported = sumolib.net.readNet(str(ROOT / "sumo/pilot.import.net.xml"), withInternal=True)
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
                if edge.getFunction() == "internal":
                    if not (lane.allows("passenger") or lane.allows("motorcycle")):
                        continue
                    kind = "road"
                else:
                    kind = lane_kind(lane, self.original_sidewalks)
                expected = buffer_lane(lane.getShape(), lane.getWidth())
                missing = expected.difference(self.tolerant_surfaces[kind])
                self.assertLess(missing.area, 1e-6, lane.getID())

    def test_exact_walkingarea_polygons_are_visible(self):
        for edge in self.net.getEdges(withInternal=True):
            if edge.getFunction() != "walkingarea":
                continue
            for lane in edge.getLanes():
                points = lane.getShape()
                if len(points) >= 3:
                    expected = Polygon(points).buffer(0)
                    self.assertLess(expected.difference(self.tolerant_surfaces["sidewalk"]).area, 1e-6, lane.getID())


if __name__ == "__main__":
    unittest.main()
