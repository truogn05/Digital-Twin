"""Rebuild the OSM-derived pilot, validated route pools and shared 3D geometry."""
from __future__ import annotations

import copy
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
if os.environ.get("SUMO_HOME"):
    sys.path.append(str(Path(os.environ["SUMO_HOME"]) / "tools"))
import sumolib
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import transform

# Geographic clips retain real centerlines and about 250 m of approach at the boundary.
CLIPS = {
    "Phố Trần Đại Nghĩa": (105.8420, 20.99955, 105.8499, 21.0087),
    "Phố Tạ Quang Bửu": (105.8420, 21.00120, 105.8499, 21.0087),
    "Phố Lê Thanh Nghị": (105.8408, 21.0000, 105.85040, 21.0040),
    "Đường Đại Cồ Việt": (105.8407, 21.0070, 105.84990, 21.0090),
    "Đường Giải Phóng": (105.8408, 20.99955, 105.8420, 21.0084),
}
HUST_CORRIDOR = {"856290137", "856290139", "856290140", "856290141", "856290142", "856290143", "1196399802", "1196399803"}
SURFACE_LINKS = {"1396499075", "1333362367", "1333362368", "156006453", "1547484719"}
HUST_GATES = {"11180381340", "11180381341", "7966635637", "11101880656"}
HUST_RULES = "https://hust.edu.vn/vi/news/hoat-dong-chung/dai-hoc-bach-khoa-ha-noi-trien-khai-quy-dinh-giao-thong-moi-trong-khuon-vien-dai-hoc-655290.html"


def save_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def xml_write(path, root):
    ET.indent(root)
    ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)


def filtered_osm():
    source = ET.parse(ROOT / "map/map.osm").getroot()
    nodes = {n.attrib["id"]: n for n in source.findall("node")}
    coord_ids = {(round(float(n.attrib["lon"]), 10), round(float(n.attrib["lat"]), 10)): key for key, n in nodes.items()}
    result = ET.Element("osm", version="0.6", generator="digitalTwin pilot builder")
    used, ways, assumptions = set(), [], []
    next_id = -1
    for way in source.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
        name = tags.get("name")
        campus = way.attrib["id"] in HUST_CORRIDOR
        link = way.attrib["id"] in SURFACE_LINKS
        if not (campus or link or (name in CLIPS and tags.get("highway") in {"primary", "secondary", "tertiary"})):
            continue
        coords = [(float(nodes[n.attrib["ref"]].attrib["lon"]), float(nodes[n.attrib["ref"]].attrib["lat"])) for n in way.findall("nd")]
        clipped = LineString(coords) if campus or link else LineString(coords).intersection(box(*CLIPS[name]))
        pieces = [clipped] if clipped.geom_type == "LineString" else list(getattr(clipped, "geoms", []))
        for index, line in enumerate(pieces):
            if line.is_empty or line.geom_type != "LineString" or line.length < 0.00001:
                continue
            wid = way.attrib["id"] if index == 0 else str(next_id)
            if index:
                next_id -= 1
            out = ET.Element("way", id=wid, version="1")
            for lon, lat in line.coords:
                key = (round(lon, 10), round(lat, 10))
                if key not in coord_ids:
                    nid = str(next_id)
                    next_id -= 1
                    coord_ids[key] = nid
                    nodes[nid] = ET.Element("node", id=nid, lon=f"{lon:.10f}", lat=f"{lat:.10f}", version="1")
                nid = coord_ids[key]
                used.add(nid)
                ET.SubElement(out, "nd", ref=nid)
            adjusted = dict(tags)
            if campus:
                adjusted["name"] = "Đường nội bộ Bách khoa"
                # Campus customers only; the divided road and TDN gate exclude cars under the 2025 HUST rule.
                adjusted["motorcar"] = "no"
                adjusted["motorcycle"] = "yes"
                adjusted["foot"] = "yes"
                assumptions.append({"way": wid, "property": "campus-access", "value": "motorcycle/foot for authorized campus users; motorcar=no", "reason": HUST_RULES})
            for key, value in (("lanes", "1" if campus and tags.get("oneway") == "yes" else "2"), ("maxspeed", "20" if campus else "40")):
                if key not in adjusted:
                    adjusted[key] = value
                    assumptions.append({"way": wid, "name": name, "property": key, "value": value, "reason": "missing OSM attribute; demo assumption"})
            # shortcut: separate OSM footpaths are outside this pilot, replace with contiguous sidewalk lanes until surveyed.
            adjusted["sidewalk"] = "no" if adjusted.get("foot") == "no" else "right" if adjusted.get("oneway") == "yes" else "both"
            adjusted.pop("sidewalk:both", None)
            for key, value in adjusted.items():
                ET.SubElement(out, "tag", k=key, v=value)
            ways.append(out)
    for nid in sorted(used, key=int):
        node = copy.deepcopy(nodes[nid])
        if nid in HUST_GATES:
            ET.SubElement(node, "tag", k="motorcycle", v="yes")
            ET.SubElement(node, "tag", k="foot", v="yes")
        result.append(node)
    result.extend(ways)
    way_ids = {w.attrib["id"] for w in ways}
    for rel in source.findall("relation"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in rel.findall("tag")}
        if tags.get("type") == "restriction" and all(m.attrib["ref"] in (used if m.attrib["type"] == "node" else way_ids) for m in rel.findall("member")):
            result.append(copy.deepcopy(rel))
    xml_write(ROOT / "sumo/pilot.osm.xml", result)
    return assumptions, len(ways)


def convert():
    binary = shutil.which("netconvert") or sumolib.checkBinary("netconvert")
    types = ET.Element("types")
    ET.SubElement(types, "type", id="highway.service", priority="1", numLanes="1", speed="5.56", allow="pedestrian bicycle delivery motorcycle", oneway="0")
    xml_write(ROOT / "sumo/pilot.typ.xml", types)
    default_types = Path(os.environ.get("SUMO_HOME", Path(binary).resolve().parents[1])) / "data/typemap/osmNetconvert.typ.xml"
    command = [binary, "--osm-files", "pilot.osm.xml", "--output-file", "pilot.net.xml",
               "--type-files", f"{default_types},pilot.typ.xml",
               "--junctions.join", "true", "--tls.guess-signals", "true",
               "--tls.join", "false", "--tls.default-type", "static", "--osm.sidewalks", "true",
               "--osm.crossings", "true", "--osm.oneway-reverse-sidewalk", "true", "--crossings.guess", "true",
               "--crossings.guess.speed-threshold", "20", "--default.lanewidth", "3.2", "--default.sidewalk-width", "2",
               "--output.street-names", "true", "--output.original-names", "true", "--no-turnarounds", "true"]
    proc = subprocess.run(command, cwd=ROOT / "sumo", text=True, encoding="utf-8", capture_output=True)
    (ROOT / "sumo/pilot.build.log").write_text(proc.stdout + proc.stderr, encoding="utf-8")
    if proc.returncode:
        raise RuntimeError(proc.stderr)
    return command


def write_config():
    types = ET.Element("routes")
    ET.SubElement(types, "vType", id="car", vClass="passenger", color="0,160,255", length="4.5", width="1.8", maxSpeed="16.67")
    ET.SubElement(types, "vType", id="motorcycle", vClass="motorcycle", color="255,185,35", length="2", width="0.8", latAlignment="arbitrary", minGapLat="0.2", maxSpeed="14")
    ET.SubElement(types, "vType", id="pedestrian", vClass="pedestrian", color="70,210,160", maxSpeed="1.4")
    xml_write(ROOT / "sumo/pilot.types.rou.xml", types)
    config = ET.Element("configuration")
    for section, values in {
        "input": {"net-file": "pilot.net.xml", "route-files": "pilot.types.rou.xml"},
        "time": {"step-length": "0.2"},
        "processing": {"lateral-resolution": "0.4", "pedestrian.model": "striping", "time-to-teleport": "-1"},
        "report": {"no-step-log": "true", "duration-log.disable": "true"},
    }.items():
        group = ET.SubElement(config, section)
        for key, value in values.items():
            ET.SubElement(group, key, value=value)
    xml_write(ROOT / "sumo/pilot.sumocfg", config)


def route_pools(net):
    pools = {}
    for category, vclass in (("motorcycle", "motorcycle"), ("car", "passenger"), ("pedestrian", "pedestrian")):
        edges = sorted((e for e in net.getEdges() if e.getFunction() == "" and e.allows(vclass)), key=lambda e: e.getID())
        def boundary(node):
            neighbors = {e.getFromNode() for e in node.getIncoming() if e.getFunction() == ""} | {e.getToNode() for e in node.getOutgoing() if e.getFunction() == ""}
            neighbors.discard(node)
            return len(neighbors) == 1
        starts = [e for e in edges if boundary(e.getFromNode())]
        ends = [e for e in edges if boundary(e.getToNode())]
        routes = []
        for start in starts:
            for end in ends:
                if start != end and start.getFromNode() == end.getToNode():
                    continue
                path, cost = net.getShortestPath(start, end, vClass=vclass, withInternal=False)
                if path and sum(e.getLength() for e in path) >= 150:
                    routes.append({"id": f"{category}_{len(routes)}", "edges": [e.getID() for e in path if e.getFunction() == ""], "crossings": [e.getID() for e in path if e.getFunction() == "crossing"], "startPos": 5, "endPos": max(1, end.getLength() - 5)})
        if category != "car":
            # These trips represent campus customers; public boundary trips alone rarely choose the campus sidewalks.
            for start_id, end_id, required in (("856290137", "856290141", {"856290139", "856290143", "1196399803"}), ("856290141", "856290140", {"856290142", "856290139"})):
                candidates = []
                for start in edges:
                    if start.getID().lstrip("-").split("#")[0] != start_id or start.getLength() < 10 or start.getID().startswith("-") != (start_id == "856290141"):
                        continue
                    for end in edges:
                        if end.getID().lstrip("-").split("#")[0] != end_id or end.getLength() < 10 or end.getID().startswith("-"):
                            continue
                        path, distance = net.getShortestPath(start, end, vClass=vclass)
                        if path and required <= {e.getID().lstrip("-").split("#")[0] for e in path}:
                            candidates.append((distance, path))
                assert candidates, f"No {category} campus trip {start_id}→{end_id}"
                _, path = max(candidates, key=lambda item: item[0])
                assert all(e.getID().lstrip("-").split("#")[0] in HUST_CORRIDOR for e in path if e.getFunction() == ""), "Campus trip leaves the corridor"
                routes.append({"id": f"{category}_{len(routes)}", "edges": [e.getID() for e in path if e.getFunction() == ""], "crossings": [e.getID() for e in path if e.getFunction() == "crossing"], "startPos": 5, "endPos": max(1, path[-1].getLength() - 5), "campusOnly": True})
        if not routes:
            raise RuntimeError(f"No connected {category} routes; starts={len(starts)}, ends={len(ends)}")
        pools[category] = routes
    save_json(ROOT / "sumo/pilot.routes.json", pools)
    return {key: len(value) for key, value in pools.items()}


def check_coverage(net):
    normal = [e for e in net.getEdges() if e.getFunction() == ""]
    def source_id(edge):
        return edge.getID().lstrip("-").split("#")[0]
    campus = [e for e in normal if source_id(e) in HUST_CORRIDOR]
    assert HUST_CORRIDOR <= {source_id(e) for e in campus}, "Missing HUST corridor OSM ways"
    assert all(not e.allows("passenger") for e in campus), "Cars must not use HUST divided corridor"
    def connected(start_id, end_id, vclass, required):
        for start in normal:
            if source_id(start) != start_id or not start.allows(vclass):
                continue
            for end in normal:
                if source_id(end) != end_id or not end.allows(vclass):
                    continue
                path, _ = net.getShortestPath(start, end, vClass=vclass)
                if path and required <= {source_id(e) for e in path}:
                    return True
        return False
    for vclass in ("motorcycle", "pedestrian"):
        assert connected("856290137", "856290141", vclass, {"856290139", "856290143", "1196399803"}), f"Missing TDN→Parabol {vclass} connection"
        assert connected("856290141", "856290140", vclass, {"856290142", "856290139"}), f"Missing Parabol→TDN {vclass} connection"
    source_ways = {w.attrib["id"] for w in ET.parse(ROOT / "sumo/pilot.osm.xml").getroot().findall("way")}
    assert {"601455488", "601455489", "702919609", "962177672"} <= source_ways, "Missing north end of Giai Phong"
    assert connected("37370973", "704626470", "passenger", {"838425491"}), "Giai Phong northbound does not reach Dai Co Viet"
    assert connected("962177672", "708964307", "passenger", {"711379743", "37370971"}), "Giai Phong southbound is cut off"
    return {"hustCorridorWays": sorted(HUST_CORRIDOR), "hustGateNodes": sorted(HUST_GATES), "motorcycleAndFootBothDirections": True, "carsExcluded": True, "giaiPhongContinuousBothDirections": True, "surfaceLinks": sorted(SURFACE_LINKS), "hustTrafficRules": HUST_RULES}


def validate_routes():
    pools = json.loads((ROOT / "sumo/pilot.routes.json").read_text(encoding="utf-8"))
    routes = ET.Element("routes")
    for category, items in pools.items():
        for index, route in enumerate(items):
            if category == "pedestrian":
                obj = ET.SubElement(routes, "person", id=f"ped_{index}", type=category, depart=str(index*2), departPos=str(route["startPos"]))
                ET.SubElement(obj, "walk", edges=" ".join(route["edges"]), arrivalPos=str(route["endPos"]))
            else:
                obj = ET.SubElement(routes, "vehicle", id=f"{category}_{index}", type=category, depart=str(index*2), departLane="best")
                ET.SubElement(obj, "route", edges=" ".join(route["edges"]))
    routes[:] = sorted(routes, key=lambda obj: float(obj.attrib["depart"]))
    with tempfile.TemporaryDirectory(prefix="bkkx-routes-") as folder:
        temp = Path(folder)
        xml_write(temp / "routes.xml", routes)
        command = [shutil.which("sumo") or sumolib.checkBinary("sumo"), "-c", str(ROOT / "sumo/pilot.sumocfg"),
                   "--route-files", f"{ROOT / 'sumo/pilot.types.rou.xml'},{temp / 'routes.xml'}", "--end", "3600",
                   "--tripinfo-output", str(temp / "tripinfo.xml"), "--tripinfo-output.write-unfinished", "true"]
        started = time.monotonic()
        proc = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=120)
        if proc.returncode or any(word in proc.stderr.lower() for word in ("collision", "teleport", "error:")):
            raise RuntimeError(f"Route validation failed: {proc.stderr}")
        trips = ET.parse(temp / "tripinfo.xml").getroot()
        assert len(trips.findall("tripinfo")) == len(pools["car"]) + len(pools["motorcycle"])
        assert len(trips.findall("personinfo")) == len(pools["pedestrian"])
        assert all(float(t.attrib["arrival"]) >= 0 for t in trips.findall("tripinfo")), "Unfinished vehicle test routes"
        assert all(float(w.attrib["arrival"]) >= 0 for p in trips.findall("personinfo") for w in p), "Unfinished pedestrian test routes"
        assert any(r["crossings"] for r in pools["pedestrian"]), "Missing pedestrian crossing test routes"
        return {"simulatedSeconds": 3600, "wallSeconds": round(time.monotonic()-started, 2), "completedVehicles": len(trips.findall("tripinfo")), "completedPersons": len(trips.findall("personinfo")), "warnings": proc.stderr.strip()}


def export_map(net):
    xmin, ymin, xmax, ymax = net.getBoundary()
    context = box(xmin - 120, ymin - 120, xmax + 120, ymax + 120)
    data = {"bounds": list(context.bounds), "origin": [(xmin+xmax)/2, (ymin+ymax)/2],
            "roads": [], "junctions": [], "buildings": [], "water": [], "land": [], "labels": [], "signals": [],
            "attribution": "© OpenStreetMap contributors · Overture Maps Foundation", "title": "Vùng thí điểm các trục chính Bách–Kinh–Xây"}
    def rounded(points):
        return [[round(float(x), 2), round(float(y), 2)] for x, y, *z in points]
    for edge in net.getEdges(withInternal=True):
        function = edge.getFunction()
        if function in {"internal", "walkingarea"}:
            continue
        for lane in edge.getLanes():
            kind = "crossing" if function == "crossing" else ("sidewalk" if lane.allows("pedestrian") and not lane.allows("passenger") else "road")
            data["roads"].append({"id": lane.getID(), "name": edge.getName(), "shape": rounded(lane.getShape()), "width": lane.getWidth(), "kind": kind})
    for node in net.getNodes():
        if node.getType() == "internal":
            continue
        polygon = node.getShape()
        if len(polygon) >= 3:
            data["junctions"].append({"id": node.getID(), "shape": rounded(polygon)})
        if node.getType() == "traffic_light":
            x, y = node.getCoord()
            tls_ids = sorted({c.getTLSID() for edge in node.getIncoming() for cc in edge.getOutgoing().values() for c in cc if c.getTLSID()})
            data["signals"].append({"id": tls_ids[0] if tls_ids else node.getID(), "nodeId": node.getID(), "x": x, "y": y})
    def polygons(geometry):
        if geometry.is_empty:
            return []
        pieces = [geometry] if geometry.geom_type == "Polygon" else list(getattr(geometry, "geoms", []))
        return [[rounded(p.exterior.coords)] + [rounded(r.coords) for r in p.interiors] for p in pieces if p.geom_type == "Polygon" and p.area > 1]
    coverage = []
    for layer, target in (("building", "buildings"), ("water", "water"), ("land_use", "land")):
        path = next((ROOT / "map").glob(f"*-{layer}-*.geojson"))
        features = json.loads(path.read_text(encoding="utf-8"))["features"]
        for index, feat in enumerate(features):
            props = feat.get("properties", {})
            if layer == "land_use" and props.get("class") not in {"education", "college", "university", "park", "grass", "recreation_ground"} and props.get("subtype") not in {"education", "park", "recreation"}:
                continue
            geometry = transform(net.convertLonLat2XY, shape(feat["geometry"]))
            if not geometry.intersects(context):
                continue
            geometry = geometry.intersection(context)
            if layer == "building":
                if not geometry.is_valid:
                    geometry = geometry.buffer(0)
                coverage.append(geometry)
            for part, rings in enumerate(polygons(geometry)):
                obj = {"id": str(feat.get("id", f"{layer}-{index}")) + f"-{part}", "polygons": rings}
                if layer == "building":
                    height = props.get("height")
                    floors = props.get("num_floors")
                    obj.update(height=float(height) if height else float(floors)*3 if floors else 9, estimated=not bool(height), heightSource="height" if height else "num_floors" if floors else "default9m")
                data[target].append(obj)
    # OSM footprints fill the north/south margins outside the existing Overture download.
    from shapely.ops import unary_union
    covered = unary_union(coverage)
    source = ET.parse(ROOT / "map/map.osm").getroot()
    nodes = {n.attrib["id"]: (float(n.attrib["lon"]), float(n.attrib["lat"])) for n in source.findall("node")}
    for way in source.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
        if "building" not in tags:
            continue
        pts = [nodes[n.attrib["ref"]] for n in way.findall("nd")]
        if len(pts) < 4:
            continue
        geometry = transform(net.convertLonLat2XY, Polygon(pts)).buffer(0)
        if not geometry.intersects(context) or geometry.intersection(covered).area > geometry.area*0.2:
            continue
        for part, rings in enumerate(polygons(geometry.intersection(context))):
            try:
                height = float(tags["height"].removesuffix(" m")) if "height" in tags else float(tags.get("building:levels", "3"))*3
            except ValueError:
                height = 9
            data["buildings"].append({"id": f"osm-{way.attrib['id']}-{part}", "polygons": rings, "height": height, "estimated": "height" not in tags, "heightSource": "osm"})
    for text, lon, lat in [("Đại học Bách khoa Hà Nội",105.8431,21.0055), ("Đại học Xây dựng Hà Nội",105.8436,21.0028), ("Trần Đại Nghĩa",105.84565,21.0058), ("Tạ Quang Bửu",105.8473,21.006), ("Lê Thanh Nghị",105.8442,21.00181), ("Đại Cồ Việt",105.8459,21.00805), ("Giải Phóng",105.8414,21.0033)]:
        x, y = net.convertLonLat2XY(lon,lat)
        data["labels"].append({"text":text,"x":x,"y":y})
    for text, node_id in (("Cổng Parabol", "7966635637"), ("Cổng Trần Đại Nghĩa", "11180381340"), ("Đường đôi Bách khoa", "7984241339")):
        x, y = net.convertLonLat2XY(*nodes[node_id])
        data["labels"].append({"text": text, "x": x, "y": y})
    save_json(ROOT / "web/public/map.json", data)
    return {key: len(data[key]) for key in ("roads", "junctions", "buildings", "water", "land", "signals")}


def main():
    (ROOT / "sumo").mkdir(exist_ok=True)
    assumptions, way_count = filtered_osm()
    command = convert()
    write_config()
    net = sumolib.net.readNet(str(ROOT / "sumo/pilot.net.xml"), withInternal=True, withPrograms=True)
    coverage = check_coverage(net)
    route_counts = route_pools(net)
    geometry_counts = export_map(net)
    validation = validate_routes()
    report = {"source": "map/map.osm", "scope": CLIPS, "osmWays": way_count, "netBounds": net.getBoundary(), "netOffset": net.getLocationOffset(), "routes": route_counts, "geometry": geometry_counts, "command": command,
              "assumptions": assumptions, "validation": validation, "coverage": coverage,
              "limits": ["Synthetic demand; not calibrated Hanoi traffic", "Sidewalks are contiguous demo lanes replacing separate OSM footways", "Missing lane widths=3.2m, sidewalks=2m, lanes=2, speed=40km/h", "Signals retain OSM locations but static programs are generated, not surveyed", "Building heights are estimated unless explicitly provided"]}
    save_json(ROOT / "sumo/pilot.manifest.json", report)
    print(json.dumps({"routes":route_counts,"geometry":geometry_counts,"osmWays":way_count},ensure_ascii=False))


if __name__ == "__main__":
    main()
