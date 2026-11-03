"""Geographic regressions for the roads reported missing from the pilot."""
import json
import unittest
import xml.etree.ElementTree as ET

from scripts.build_network import ROOT, HUST_CORRIDOR, HUST_GATES, check_coverage, sumolib


class NetworkCoverageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.net = sumolib.net.readNet(str(ROOT / "sumo/pilot.net.xml"), withInternal=True)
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
            self.assertEqual(len(campus), 2)
            for route in campus:
                self.assertTrue(all(self.net.getEdge(edge).allows(category) for edge in route["edges"]))
        self.assertFalse(any(any(edge.lstrip("-").split("#")[0] in HUST_CORRIDOR for edge in route["edges"]) for route in self.pools["car"]))

    def test_map_contains_corridor_and_named_gates(self):
        road_ids = {r["id"].split("_")[0].lstrip("-").split("#")[0] for r in self.map["roads"] if r["kind"] == "road"}
        self.assertTrue(HUST_CORRIDOR <= road_ids)
        labels = {label["text"] for label in self.map["labels"]}
        self.assertTrue({"Cổng Parabol", "Cổng Trần Đại Nghĩa", "Đường đôi Bách khoa"} <= labels)


if __name__ == "__main__":
    unittest.main()
