"""Rebuild the OSM-derived pilot, validated route pools and shared 3D geometry."""
from __future__ import annotations

import copy
import hashlib
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

ROOT = Path(__file__).resolve().parents[1]
if os.environ.get("SUMO_HOME"):
    sys.path.append(str(Path(os.environ["SUMO_HOME"]) / "tools"))
import sumolib
from sumolib.net.lane import SUMO_VEHICLE_CLASSES_DEPRECATED
from shapely import set_precision
from shapely.geometry import GeometryCollection, LineString, Point, Polygon, box, shape
from shapely.ops import transform, unary_union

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
CONNECTORS = {"37731470", "472431975", "36730546", "38107924", "1460717681", "28924715", "28924719"}
CAMPUS_SPINES = {"905363915", "1217463137", "1217463138", "1217463139", "36730545", "179997645", "856290146"}
CLOSED_GATE_WAY = "37731470"
CLOSED_GATES = {"6657913066", "6657842569"}
HUST_GATES = {"11180381340", "11180381341", "7966635637", "11101880656", "7984241342", "7984241345"}
KTX_GARAGE_WAY = "1222990806"
KTX_GARAGE_EAST = "12229908061"
KTX_GARAGE_WEST = "12229908062"
KTX_SOURCE_WAYS = {"596802431", "1222990805", "897520484", KTX_GARAGE_WAY}
KTX_PATHS = {"596802431", "1222990805", "897520484", KTX_GARAGE_EAST, KTX_GARAGE_WEST}
KTX_NAMES = {
    "596802431": "Đường trục chính KTX Bách khoa",
    "897520484": "Nhánh ngang KTX – Tạ Quang Bửu",
    "1222990805": "Nhánh sân KTX Bách khoa",
    KTX_GARAGE_EAST: "Nhà gửi xe KTX (Đầu Đông)",
    KTX_GARAGE_WEST: "Nhà gửi xe KTX (Đầu Tây)",
}
KTX_GATES = {"8016235114", "11299745418", "13818515208", "11343840516"}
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
    clipped_node_ids = {}
    result = ET.Element("osm", version="0.6", generator="digitalTwin pilot builder")
    used, ways, assumptions, provenance = set(), [], [], []
    next_id = -1
    for way in source.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
        name = tags.get("name")
        campus = way.attrib["id"] in HUST_CORRIDOR | CAMPUS_SPINES
        link = way.attrib["id"] in SURFACE_LINKS
        connector = way.attrib["id"] in CONNECTORS
        ktx = way.attrib["id"] in KTX_SOURCE_WAYS
        if not (campus or ktx or link or connector or (name in CLIPS and tags.get("highway") in {"primary", "secondary", "tertiary"})):
            continue
        original_refs = [nd.attrib["ref"] for nd in way.findall("nd")]
        coords = [(float(nodes[ref].attrib["lon"]), float(nodes[ref].attrib["lat"])) for ref in original_refs]
        original_coord_refs = {(round(lon, 10), round(lat, 10)): ref for (lon, lat), ref in zip(coords, original_refs)}
        if way.attrib["id"] == KTX_GARAGE_WAY:
            full_line = LineString(coords)
            east_door = full_line.interpolate(0.22, normalized=True).coords[0]
            west_door = full_line.interpolate(0.76, normalized=True).coords[0]
            pieces = [
                (KTX_GARAGE_EAST, LineString([coords[0], coords[1], east_door])),
                (KTX_GARAGE_WEST, LineString([coords[-1], coords[-2], west_door])),
            ]
        else:
            clipped = LineString(coords) if campus or ktx or link or connector else LineString(coords).intersection(box(*CLIPS[name]))
            raw_pieces = [clipped] if clipped.geom_type == "LineString" else list(getattr(clipped, "geoms", []))
            pieces = [(None, p) for p in raw_pieces]

        for index, (forced_wid, line) in enumerate(pieces):
            if line.is_empty or line.geom_type != "LineString" or line.length < 0.00001:
                continue
            wid = forced_wid or (way.attrib["id"] if index == 0 else str(next_id))
            if not forced_wid and index:
                next_id -= 1
            out = ET.Element("way", id=wid, version="1")
            for point_index, (lon, lat) in enumerate(line.coords):
                key = (round(lon, 10), round(lat, 10))
                nid = original_refs[point_index] if (campus or link or connector or (ktx and not forced_wid)) else original_coord_refs.get(key)
                if nid is None and (wid, key) not in clipped_node_ids:
                    nid = str(next_id)
                    next_id -= 1
                    clipped_node_ids[(wid, key)] = nid
                    nodes[nid] = ET.Element("node", id=nid, lon=f"{lon:.10f}", lat=f"{lat:.10f}", version="1")
                nid = nid or clipped_node_ids[(wid, key)]
                used.add(nid)
                ET.SubElement(out, "nd", ref=nid)
            adjusted = dict(tags)
            if ktx:
                adjusted["name"] = KTX_NAMES[wid]
                adjusted["oneway"] = "no"
                adjusted["motorcar"] = "no"
                adjusted["motorcycle"] = "yes"
                adjusted["foot"] = "yes"
                assumptions.append({"way": wid, "property": "ktx-access", "value": "motorcycle/foot two-way; motorcar=no", "reason": "KTX internal paths allow motorcycles and pedestrians only"})
            if campus:
                adjusted["name"] = "Đường nội bộ Bách khoa"
                # Campus customers only; the divided road and TDN gate exclude cars under the 2025 HUST rule.
                adjusted["motorcar"] = "no"
                adjusted["motorcycle"] = "yes"
                adjusted["foot"] = "yes"
                assumptions.append({"way": wid, "property": "campus-access", "value": "motorcycle/foot for authorized campus users; motorcar=no", "reason": HUST_RULES if wid in HUST_CORRIDOR else "pilot campus spine has no public car origin/destination"})
            if wid == "472431975":
                # Generate both real directions, then restrict the reverse lane to OSM's two-wheeler exceptions.
                adjusted["oneway"] = "no"
                assumptions.append({"way": wid, "property": "oneway", "value": "two directions generated; reverse restricted by class", "reason": "source oneway:motorcycle/moped/bicycle=no"})
            if wid == CLOSED_GATE_WAY:
                adjusted["name"] = "Đường nối cổng Trần Đại Nghĩa – Tạ Quang Bửu"
                assumptions.append({"way": wid, "property": "gate-state", "value": "open for routing; geometry and barrier nodes retained",
                                    "reason": "gate opened in this build; access rights still unverified on site"})
            for key, value in (("lanes", "1" if campus and tags.get("oneway") == "yes" else "2"), ("maxspeed", "20" if campus or ktx else "40")):
                if key not in adjusted:
                    adjusted[key] = value
                    assumptions.append({"way": wid, "name": name, "property": key, "value": value, "reason": "missing OSM attribute; demo assumption"})
            # shortcut: separate OSM footpaths are outside this pilot, replace with contiguous sidewalk lanes until surveyed.
            adjusted["sidewalk"] = "no" if adjusted.get("foot") == "no" else "right" if adjusted.get("oneway") == "yes" else "both"
            adjusted.pop("sidewalk:both", None)
            for key, value in adjusted.items():
                ET.SubElement(out, "tag", k=key, v=value)
            ways.append(out)
            provenance.append({"id": way.attrib["id"], "version": way.attrib.get("version"), "editedAt": way.attrib.get("timestamp"), "tags": tags, "derivedId": wid})
    for nid in sorted(used, key=int):
        node = copy.deepcopy(nodes[nid])
        if nid in HUST_GATES | KTX_GATES:
            ET.SubElement(node, "tag", k="motorcycle", v="yes")
            ET.SubElement(node, "tag", k="foot", v="yes")
        result.append(node)
    result.extend(ways)
    way_ids = {w.attrib["id"] for w in ways}
    selected_usage = {}
    for way in ways:
        for nd in way.findall("nd"):
            selected_usage.setdefault(nd.attrib["ref"], set()).add(way.attrib["id"])
    for entry in provenance:
        if entry["id"] not in CONNECTORS | CAMPUS_SPINES:
            continue
        original = next(w for w in source.findall("way") if w.attrib["id"] == entry["id"])
        refs = [nd.attrib["ref"] for nd in original.findall("nd")]
        barriers = [ref for ref in refs if any(t.attrib["k"] == "barrier" for t in nodes[ref].findall("tag"))]
        entry["requiredNodes"] = list(dict.fromkeys([refs[0], refs[-1]] + [ref for ref in refs if len(selected_usage.get(ref, ())) > 1] + barriers))
        entry["barrierNodes"] = barriers
        entry["retainedReason"] = ("Visible TDN gate–TQB connector; gates opened in this build" if entry["id"] == CLOSED_GATE_WAY else "Ngo 30 connects TQB–TDN; preserve car direction and two-wheeler exception" if entry["id"] == "472431975" else "HUST internal spine connected to the restored gate corridor" if entry["id"] in CAMPUS_SPINES else f"Immediate neighborhood connector: {entry['tags'].get('name', entry['id'])}")
    for rel in source.findall("relation"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in rel.findall("tag")}
        if tags.get("type") == "restriction" and all(m.attrib["ref"] in (used if m.attrib["type"] == "node" else way_ids) for m in rel.findall("member")):
            result.append(copy.deepcopy(rel))
    xml_write(ROOT / "sumo/pilot.osm.xml", result)
    return assumptions, len(ways), provenance


def convert():
    binary = shutil.which("netconvert") or sumolib.checkBinary("netconvert")
    types = ET.Element("types")
    ET.SubElement(types, "type", id="highway.service", priority="1", numLanes="1", speed="5.56", allow="pedestrian bicycle delivery motorcycle", oneway="0")
    xml_write(ROOT / "sumo/pilot.typ.xml", types)
    default_types = Path(os.environ.get("SUMO_HOME", Path(binary).resolve().parents[1])) / "data/typemap/osmNetconvert.typ.xml"
    command = [binary, "--osm-files", "pilot.osm.xml", "--output-file", "pilot.import.net.xml",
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
    imported = sumolib.net.readNet(str(ROOT / "sumo/pilot.import.net.xml"), withInternal=True)
    patch = ET.Element("edges")
    for edge in imported.getEdges():
        sid = source_id(edge)
        # Gate way is open: its highway=service type excludes cars, so grant passenger on the carriageway lane
        # only. The pedestrian lane keeps its own permission set.
        if sid == CLOSED_GATE_WAY:
            out = ET.SubElement(patch, "edge", id=edge.getID())
            for lane in edge.getLanes():
                permissions = set(lane.getPermissions())
                if permissions == {"pedestrian"}:
                    ET.SubElement(out, "lane", index=str(lane.getIndex()), allow="pedestrian")
                else:
                    permissions |= {"passenger", "delivery"}
                    ET.SubElement(out, "lane", index=str(lane.getIndex()), allow=" ".join(sorted(permissions)))
        if sid in KTX_PATHS:
            out = ET.SubElement(patch, "edge", id=edge.getID())
            has_sidewalk = any(set(lane.getPermissions()) == {"pedestrian"} for lane in edge.getLanes())
            for lane in edge.getLanes():
                permissions = set(lane.getPermissions())
                if permissions == {"pedestrian"}:
                    ET.SubElement(out, "lane", index=str(lane.getIndex()), allow="pedestrian")
                else:
                    ET.SubElement(out, "lane", index=str(lane.getIndex()), allow="motorcycle" if has_sidewalk else "motorcycle pedestrian")
        if sid == "1460717681" or (sid == "472431975" and edge.getID().startswith("-")):
            out = ET.SubElement(patch, "edge", id=edge.getID())
            for lane in edge.getLanes():
                permissions = lane.getPermissions() - SUMO_VEHICLE_CLASSES_DEPRECATED - {"passenger", "private", "taxi", "bus", "coach", "truck", "trailer", "delivery", "evehicle"}
                if sid == "472431975":
                    permissions &= {"pedestrian", "bicycle", "motorcycle", "moped"}
                ET.SubElement(out, "lane", index=str(lane.getIndex()), allow=" ".join(sorted(permissions)))
    xml_write(ROOT / "sumo/pilot.access.edg.xml", patch)
    connection_patch = ET.Element("connections")
    for connection in ET.parse(ROOT / "sumo/pilot.import.net.xml").getroot().findall("connection"):
        attrs = connection.attrib
        if attrs.get("allow") == "bicycle" and ("-472431975" in {attrs.get("from", "").split("#")[0], attrs.get("to", "").split("#")[0]}):
            ET.SubElement(connection_patch, "connection", **{key: attrs[key] for key in ("from", "to", "fromLane", "toLane")}, allow="bicycle motorcycle moped")
    xml_write(ROOT / "sumo/pilot.access.con.xml", connection_patch)
    patched = [binary, "--sumo-net-file", "pilot.import.net.xml", "--edge-files", "pilot.access.edg.xml", "--connection-files", "pilot.access.con.xml", "--output-file", "pilot.net.xml", "--offset.disable-normalization", "true", "--output.street-names", "true", "--output.original-names", "true"]
    proc = subprocess.run(patched, cwd=ROOT / "sumo", text=True, encoding="utf-8", capture_output=True)
    with (ROOT / "sumo/pilot.build.log").open("a", encoding="utf-8") as log:
        log.write(proc.stdout + proc.stderr)
    if proc.returncode:
        raise RuntimeError(proc.stderr)
    return command


def source_id(edge):
    return edge.getID().lstrip("-").split("#")[0]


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
        def way_edges(wid):
            group = [e for e in edges if e.getID().split("#")[0] == wid]
            assert group, f"No {category} edge for {wid}"
            return sorted(group, key=lambda e: int(e.getID().split("#")[1]) if "#" in e.getID() else 0, reverse=wid.startswith("-"))
        def add_via(waypoints, **flags):
            groups = [way_edges(w) for w in waypoints]
            start_candidates = [s for s in groups[0] if s.getLength() >= 4] or groups[0]
            end_candidates = [t for t in reversed(groups[-1]) if t.getLength() >= 4] or list(reversed(groups[-1]))
            start_edge = next((s for s in start_candidates if any(net.getShortestPath(s, t, vClass=vclass)[0] for t in end_candidates)), None)
            if not start_edge:
                return False
            full = [start_edge]
            for group in groups[1:-1]:
                options = []
                for e in group:
                    seg, cost = net.getShortestPath(full[-1], e, vClass=vclass)
                    if seg and any(net.getShortestPath(e, t, vClass=vclass)[0] for t in end_candidates):
                        options.append((cost, seg))
                if not options:
                    return False
                _, seg = min(options, key=lambda item: item[0])
                full.extend(seg[1:])
            end_edge = next((t for t in end_candidates if net.getShortestPath(full[-1], t, vClass=vclass)[0]), None)
            if not end_edge:
                return False
            seg, _ = net.getShortestPath(full[-1], end_edge, vClass=vclass)
            full.extend(seg[1:])
            norm = [e for e in full if e.getFunction() == ""]
            if len(norm) != len(set(norm)):
                return False
            signed_ways = {e.getID().split("#")[0] for e in norm}
            if any(w.lstrip("-") in signed_ways and f"-{w.lstrip('-')}" in signed_ways for w in signed_ways):
                return False
            start_pos = min(5.0, norm[0].getLength() / 2)
            routes.append({"id": f"{category}_{len(routes)}", "edges": [e.getID() for e in norm], "crossings": [e.getID() for e in full if e.getFunction() == "crossing"], "startPos": round(start_pos, 3), "maxStartPos": round(max(start_pos, norm[0].getLength() - 2.0), 3), "endPos": round(max(1.0, norm[-1].getLength() - 5.0), 3), **flags})
            return True
        starts = [e for e in edges if e.getName() in CLIPS and boundary(e.getFromNode())]
        ends = [e for e in edges if e.getName() in CLIPS and boundary(e.getToNode())]
        routes = []
        for start in starts:
            for end in ends:
                if start != end and start.getFromNode() == end.getToNode():
                    continue
                path, cost = net.getShortestPath(start, end, vClass=vclass, withInternal=False)
                if path and sum(e.getLength() for e in path) >= 150:
                    norm = [e for e in path if e.getFunction() == ""]
                    routes.append({"id": f"{category}_{len(routes)}", "edges": [e.getID() for e in norm], "crossings": [e.getID() for e in path if e.getFunction() == "crossing"], "startPos": 5, "maxStartPos": round(max(5.0, norm[0].getLength() - 2.0), 3), "endPos": max(1, end.getLength() - 5)})
        # Hotspot routes through Cổng Trần Đại Nghĩa (Phố Trần Đại Nghĩa both directions + connectors)
        for waypoints in (
            ("946030627", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("28924692", "838419183", "946030639", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("875229047", "708964308", "37370973", "946030659", "704606545", "-708533143", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("838419179", "163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030627"),
            ("838419179", "163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030639", "953227387", "702906185"),
            ("163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030627"),
            ("163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030639", "953227387", "702906185"),
            ("-838419184", "-472431976", "472431975", "1231582014", "37731777", "-946030627"),
        ):
            add_via(waypoints, gateHotspot=True, weight=5)
        # Connector coverage: Ngõ 106 Lê Thanh Nghị (38107924), Ngõ 40 Tạ Quang Bửu (36730546), Ngõ 27 Tạ Quang Bửu (28924719)
        for waypoints in (
            ("946030627", "-946030639", "38107924", "36730546", "-472431976", "709685353"),
            ("838419179", "163843398", "1231582014", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184"),
            ("163843398", "1231582014", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184"),
            ("-838419184", "-472431976", "-36730546", "-38107924", "946030639", "-37731777", "-1231582014", "163843399", "704626468", "709685353"),
            ("28924692", "702906185", "-28924719", "838419184"),
        ):
            add_via(waypoints, weight=2)
        if category != "car":
            # Phố Nguyễn Hiền (1460717681 + 28924715) and reverse Ngõ 30 Tạ Quang Bửu (-472431975)
            for waypoints in (
                ("28924692", "838419183", "1460717681", "28924715", "838419184"),
                ("946030627", "-946030639", "1460717681", "28924715", "28924719", "702906185"),
                ("-838419184", "-28924715", "-1460717681", "946030639", "-37731777", "-1231582014", "-472431975", "-472431976", "709685353"),
                ("163843398", "953227384", "1226367640", "-472431975", "472431976", "838419184"),
            ):
                add_via(waypoints, weight=2)
            # These trips represent campus customers; public boundary trips alone rarely choose the campus sidewalks.
            for start_id, end_id, required in (("856290137", "856290141", {"856290139", "856290143", "1196399803"}), ("856290141", "856290140", {"856290142", "856290139"})):
                candidates = []
                for start in edges:
                    if start.getID().lstrip("-").split("#")[0] != start_id or start.getLength() < 4 or start.getID().startswith("-") != (start_id == "856290141"):
                        continue
                    for end in edges:
                        if end.getID().lstrip("-").split("#")[0] != end_id or end.getLength() < 4 or end.getID().startswith("-"):
                            continue
                        path, distance = net.getShortestPath(start, end, vClass=vclass)
                        if path and required <= {e.getID().lstrip("-").split("#")[0] for e in path}:
                            candidates.append((distance, path))
                assert candidates, f"No {category} campus trip {start_id}→{end_id}"
                _, path = max(candidates, key=lambda item: item[0])
                assert all(e.getID().lstrip("-").split("#")[0] in HUST_CORRIDOR for e in path if e.getFunction() == ""), "Campus trip leaves the corridor"
                norm = [e for e in path if e.getFunction() == ""]
                start_pos = min(5.0, norm[0].getLength() / 2)
                routes.append({"id": f"{category}_{len(routes)}", "edges": [e.getID() for e in norm], "crossings": [e.getID() for e in path if e.getFunction() == "crossing"], "startPos": start_pos, "maxStartPos": round(max(start_pos, norm[0].getLength() - 2.0), 3), "endPos": max(1, norm[-1].getLength() - 5), "campusOnly": True, "gateHotspot": True, "weight": 6})
            # Campus internal branches (3 red dots) spawning & queueing at Cổng Trần Đại Nghĩa
            for waypoints in (
                # Branch 1 (North/East internal road: 905363915, 1217463138, 1217463139, 1217463137)
                ("-1217463137", "856290140", "37731777", "-946030627"),
                ("1217463138", "-1217463137", "856290140", "37731777", "-946030639", "953227387", "702906185"),
                ("1217463138", "-1217463137", "856290140", "-1231582014", "-472431975", "472431976", "702906185"),
                ("-905363915", "1217463138", "-1217463137", "856290140", "37731777", "-946030627"),
                ("856290137", "1217463137", "1217463139", "905363915", "856290141"),
                ("1231582014", "856290137", "1217463137", "1217463139", "905363915"),
                # Branch 2 (Main divided avenue before Cổng Trần Đại Nghĩa: 856290140, -856290139, 856290142)
                ("856290140", "37731777", "-946030627"),
                ("856290140", "37731777", "-946030639", "38107924", "36730546", "-472431976", "709685353"),
                ("856290140", "-1231582014", "-472431975", "-472431976", "709685353"),
                ("-856290139", "856290140", "37731777", "-946030639", "953227387", "702906185"),
                ("856290142", "-856290139", "856290140", "37731777", "-946030627"),
                ("856290142", "-856290139", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
                ("-856290141", "856290142", "-856290139", "856290140", "37731777", "-946030627"),
                ("1231582014", "856290137", "856290139", "856290143", "1196399803", "856290141"),
                ("946030627", "-37731777", "856290137", "856290139", "856290143", "1196399803", "856290141"),
                # Branch 3 (South internal road: 36730545)
                ("36730545", "856290140", "37731777", "-946030627"),
                ("36730545", "856290140", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184"),
                ("36730545", "856290140", "-1231582014", "-472431975", "472431976", "838419184"),
                ("36730545", "1217463137", "1217463139", "905363915"),
                ("856290137", "-36730545"),
                ("1231582014", "856290137", "-36730545"),
                ("-1460717681", "946030639", "-946030627"),
                ("28924715", "838419184"),
                # Branch 4 (Dai Co Viet gate connections: 179997645 & 856290146)
                ("905363915", "179997645", "704626470", "704626468", "709685353"),
                ("905363915", "-856290146", "704626470", "704626468", "709685353"),
                ("838425491", "704626470", "-179997645", "905363915"),
                ("838425491", "704626470", "856290146", "905363915"),
            ):
                add_via(waypoints, campusOnly=True, gateHotspot=True, weight=6)
            covered_ways = {e.lstrip("-").split("#")[0] for r in routes for e in r["edges"]}
            for waypoints in (
                # KTX Parking Garage East (12229908061): spawn out (-12229908061) -> KTX spine -> TDN / TQB / courtyard
                (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "37731777", "-946030627"),
                (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
                (f"-{KTX_GARAGE_EAST}", "-596802431", "-37731470", "838419184"),
                (f"-{KTX_GARAGE_EAST}", "-596802431", "897520484", "838419184"),
                (f"-{KTX_GARAGE_EAST}", "-596802431", "897520484", "709685353"),
                (f"-{KTX_GARAGE_EAST}", "-596802431", "-1222990805"),
                # KTX Parking Garage East (12229908061): enter & despawn (+12229908061) <- KTX spine <- TDN / TQB / courtyard
                ("946030627", "-37731777", "-37731470", "596802431", KTX_GARAGE_EAST),
                ("163843398", "953227384", "1226367640", "1231582014", "-37731470", "596802431", KTX_GARAGE_EAST),
                ("-838419184", "37731470", "596802431", KTX_GARAGE_EAST),
                ("-838419184", "-897520484", "596802431", KTX_GARAGE_EAST),
                ("472431976", "-897520484", "596802431", KTX_GARAGE_EAST),
                ("1222990805", "596802431", KTX_GARAGE_EAST),
                # KTX Parking Garage West (12229908062): spawn out (-12229908062) <-> Ngo 30 TQB / TDN / TQB
                (f"-{KTX_GARAGE_WEST}", "1231582014", "37731777", "-946030627"),
                (f"-{KTX_GARAGE_WEST}", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
                (f"-{KTX_GARAGE_WEST}", "838419184"),
                (f"-{KTX_GARAGE_WEST}", "709685353"),
                # KTX Parking Garage West (12229908062): enter & despawn (+12229908062) <- Ngo 30 TQB / TDN / TQB
                ("-838419184", KTX_GARAGE_WEST),
                ("946030627", "-37731777", "-1231582014", KTX_GARAGE_WEST),
                ("163843398", "953227384", "1226367640", KTX_GARAGE_WEST),
                # Through-KTX & courtyard (1222990805) both directions
                ("946030627", "-37731777", "-37731470", "596802431", "897520484", "838419184"),
                ("-838419184", "-897520484", "37731470", "37731777", "-946030627"),
                ("946030627", "-37731777", "-37731470", "596802431", "-1222990805"),
                ("1222990805", "37731470", "37731777", "-946030627"),
                ("-838419184", "-897520484", "-1222990805"),
                ("1222990805", "897520484", "838419184"),
            ):
                assert add_via(waypoints, campusOnly=True, gateHotspot=True, weight=4), f"Failed KTX {category} route {waypoints}"
            covered_ways = {e.lstrip("-").split("#")[0] for r in routes for e in r["edges"]}
            signed_ktx = {e.split("#")[0] for r in routes for e in r["edges"]}
            missing_ktx_dirs = {f"{sign}{wid}" for wid in KTX_PATHS for sign in ("", "-")} - signed_ktx
            assert not missing_ktx_dirs, f"Missing {category} KTX bidirectional coverage: {sorted(missing_ktx_dirs)}"
            missing = (CONNECTORS | CAMPUS_SPINES | KTX_PATHS | (HUST_CORRIDOR - {"1196399802"})) - covered_ways
            assert not missing, f"Missing {category} coverage: {sorted(missing)}"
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
    ktx_edges = [e for e in normal if source_id(e) in KTX_PATHS]
    assert KTX_PATHS <= {source_id(e) for e in ktx_edges}, "Missing KTX OSM ways"
    assert all(not e.allows("passenger") for e in ktx_edges), "Cars must not enter KTX internal paths"
    assert all(e.allows("motorcycle") and e.allows("pedestrian") for e in ktx_edges), "KTX paths must allow motorcycles and pedestrians"
    east_nodes = {n for e in ktx_edges if source_id(e) == KTX_GARAGE_EAST for n in (e.getFromNode(), e.getToNode())}
    west_nodes = {n for e in ktx_edges if source_id(e) == KTX_GARAGE_WEST for n in (e.getFromNode(), e.getToNode())}
    assert east_nodes.isdisjoint(west_nodes), "Garage East and West ends must remain separated"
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
        assert connected("905363915", "704626468", vclass, {"179997645", "704626470"}), f"Missing C7-C9 gate exit to Dai Co Viet for {vclass}"
        assert connected("905363915", "704626468", vclass, {"856290146", "704626470"}), f"Missing Cong 1 gate exit to Dai Co Viet for {vclass}"
    source_ways = {w.attrib["id"] for w in ET.parse(ROOT / "sumo/pilot.osm.xml").getroot().findall("way")}
    assert {"601455488", "601455489", "702919609", "962177672"} <= source_ways, "Missing north end of Giai Phong"
    assert connected("37370973", "704626470", "passenger", {"838425491"}), "Giai Phong northbound does not reach Dai Co Viet"
    assert connected("962177672", "708964307", "passenger", {"711379743", "37370971"}), "Giai Phong southbound is cut off"
    assert CONNECTORS | CAMPUS_SPINES <= source_ways, "Missing selected real connector geometry"
    for edge in normal:
        sid = source_id(edge)
        if sid == CLOSED_GATE_WAY:
            assert all(edge.allows(vclass) for vclass in ("passenger", "motorcycle", "pedestrian")), "Gate way must stay open in this build"
        if sid == "1460717681":
            assert not edge.allows("passenger"), "Destination-only Nguyen Hien must not be a car shortcut"
        if sid == "472431975":
            assert edge.allows("motorcycle"), "Ngo 30 must allow motorcycles both directions"
            assert edge.allows("passenger") != edge.getID().startswith("-"), "Ngo 30 car direction was lost"
    return {"hustCorridorWays": sorted(HUST_CORRIDOR), "hustGateNodes": sorted(HUST_GATES), "ktxPaths": sorted(KTX_PATHS), "ktxGateNodes": sorted(KTX_GATES), "motorcycleAndFootBothDirections": True, "carsExcluded": True, "giaiPhongContinuousBothDirections": True, "surfaceLinks": sorted(SURFACE_LINKS), "selectedConnectors": sorted(CONNECTORS), "campusSpines": sorted(CAMPUS_SPINES), "unknownGatesClosed": [], "gateWayOpened": CLOSED_GATE_WAY, "hustTrafficRules": HUST_RULES}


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
        unfinished_veh = [t.attrib["id"] for t in trips.findall("tripinfo") if float(t.attrib["arrival"]) < 0]
        unfinished_ped = [p.attrib["id"] for p in trips.findall("personinfo") for w in p if float(w.attrib["arrival"]) < 0]
        assert not unfinished_veh, f"Unfinished vehicle test routes: {unfinished_veh}"
        assert not unfinished_ped, f"Unfinished pedestrian test routes: {unfinished_ped}"
        assert any(r["crossings"] for r in pools["pedestrian"]), "Missing pedestrian crossing test routes"
        return {"simulatedSeconds": 3600, "wallSeconds": round(time.monotonic()-started, 2), "completedVehicles": len(trips.findall("tripinfo")), "completedPersons": len(trips.findall("personinfo")), "warnings": proc.stderr.strip()}


def buffer_lane(points, width):
    if len(points) < 2:
        return GeometryCollection()
    return LineString(points).buffer(width/2, cap_style="flat", join_style="round")


def lane_kind(lane, original_sidewalks):
    if lane.getEdge().getFunction() == "crossing":
        return "crossing"
    return "sidewalk" if lane.getID() in original_sidewalks or lane.getPermissions() == {"pedestrian"} else "road"


def surface_geometries(net, original_sidewalks):
    parts = {"road": [], "sidewalk": [], "crossing": []}
    junctions = []
    for edge in net.getEdges(withInternal=True):
        for lane in edge.getLanes():
            points = lane.getShape()
            if edge.getFunction() == "walkingarea":
                if len(points) >= 3:
                    parts["sidewalk"].append(Polygon(points).buffer(0))
            elif edge.getFunction() == "internal":
                if lane.allows("passenger") or lane.allows("motorcycle"):
                    parts["road"].append(buffer_lane(points, lane.getWidth()))
            else:
                parts[lane_kind(lane, original_sidewalks)].append(buffer_lane(points, lane.getWidth()))
    for node in net.getNodes():
        if node.getType() != "internal" and len(node.getShape()) >= 3:
            junctions.append(Polygon(node.getShape()).buffer(0))
    sidewalks = unary_union(parts["sidewalk"])
    # Walking areas retain pedestrian islands within junctions; lane buffers retain all physical carriageways.
    parts["road"].append(unary_union(junctions).difference(sidewalks))
    return {"road": unary_union(parts["road"]), "sidewalk": sidewalks, "crossing": unary_union(parts["crossing"])}


def export_map(net):
    xmin, ymin, xmax, ymax = net.getBoundary()
    context = box(xmin - 120, ymin - 120, xmax + 120, ymax + 120)
    data = {"bounds": list(context.bounds), "origin": [(xmin+xmax)/2, (ymin+ymax)/2],
            "networkId": hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest(),
            "roads": [], "surfaces": [], "barriers": [], "junctions": [], "buildings": [], "water": [], "land": [], "labels": [], "signals": [],
            "attribution": "© OpenStreetMap contributors · Overture Maps Foundation", "title": "Vùng thí điểm các trục chính Bách–Kinh–Xây"}
    def rounded(points, precision=2):
        return [[round(float(x), precision), round(float(y), precision)] for x, y, *z in points]
    imported = sumolib.net.readNet(str(ROOT / "sumo/pilot.import.net.xml"), withInternal=True)
    original_sidewalks = {lane.getID() for edge in imported.getEdges(withInternal=True) for lane in edge.getLanes() if lane.getPermissions() == {"pedestrian"} and edge.getFunction() != "crossing"}
    for edge in net.getEdges(withInternal=True):
        function = edge.getFunction()
        if function in {"internal", "walkingarea"}:
            continue
        for lane in edge.getLanes():
            kind = lane_kind(lane, original_sidewalks)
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
    def polygons(geometry, minimum_area=1, precision=2):
        if geometry.is_empty:
            return []
        pieces = [geometry] if geometry.geom_type == "Polygon" else list(getattr(geometry, "geoms", []))
        return [[rounded(p.exterior.coords, precision)] + [rounded(r.coords, precision) for r in p.interiors] for p in pieces if p.geom_type == "Polygon" and p.area > minimum_area]
    surf_map = surface_geometries(net, original_sidewalks)
    for kind, geometry in surf_map.items():
        for rings in polygons(set_precision(geometry, .000001), minimum_area=1e-9, precision=6):
            data["surfaces"].append({"kind": kind, "polygons": rings})
    sumo_surfaces = unary_union(list(surf_map.values()))
    source = ET.parse(ROOT / "map/map.osm").getroot()
    nodes = {n.attrib["id"]: (float(n.attrib["lon"]), float(n.attrib["lat"])) for n in source.findall("node")}
    hust_ways = {"1189683385", "1189683386", "1189683387", "1189683388", "1189683389", "1189683390", "1189683391", "1189683392", "1189683393", "1189683394", "210721031", "1237202846"}
    hust_polys = []
    osm_buildings = []
    osm_parts = []
    osm_waters = []
    osm_zones = {"lawn": [], "pitch": [], "parking": [], "plaza": []}
    osm_highways = []
    for way in source.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
        pts = [nodes[n.attrib["ref"]] for n in way.findall("nd") if n.attrib["ref"] in nodes]
        if len(pts) < 2:
            continue
        wid = way.attrib["id"]
        if "highway" in tags and wid not in (HUST_CORRIDOR | CAMPUS_SPINES | CONNECTORS | SURFACE_LINKS | KTX_SOURCE_WAYS) and tags.get("name") not in CLIPS:
            if len(pts) >= 4 and pts[0] == pts[-1] and tags.get("area") == "yes":
                poly = transform(net.convertLonLat2XY, Polygon(pts)).buffer(0)
                if not poly.is_empty:
                    osm_zones["plaza"].append(poly)
            else:
                line = transform(net.convertLonLat2XY, LineString(pts))
                if not line.is_empty:
                    osm_highways.append((wid, line, tags))
        if len(pts) < 4:
            continue
        poly = transform(net.convertLonLat2XY, Polygon(pts)).buffer(0)
        if poly.is_empty:
            continue
        if wid in hust_ways:
            hust_polys.append(poly)
        if "building" in tags:
            osm_buildings.append((wid, poly, tags))
        if "building:part" in tags:
            try:
                p_levels = int(float(tags.get("building:levels", "3")))
            except ValueError:
                p_levels = 3
            osm_parts.append((wid, poly, p_levels))
        if tags.get("natural") == "water" or tags.get("leisure") == "swimming_pool":
            osm_waters.append((wid, poly, tags))
        elif tags.get("leisure") in {"pitch", "track", "fitness_station"}:
            osm_zones["pitch"].append(poly)
        elif tags.get("amenity") in {"parking", "motorcycle_parking", "bicycle_parking"}:
            osm_zones["parking"].append(poly)
        elif (tags.get("landuse") in {"grass", "forest", "meadow"} or tags.get("leisure") in {"garden", "park"}) and wid not in hust_ways:
            osm_zones["lawn"].append(poly)
    hust_campus = unary_union(hust_polys)
    known_hust_levels = {"C1": 4, "C7": 9, "Nhà B1": 10, "C6": 4, "C15": 4, "C3b": 3, "C4b": 3, "Ký túc xá B3": 4, "Ký túc xá B6": 4, "Ký túc xá B5b": 4, "Ký túc xá B10": 5, "B13": 4, "B13b": 4, "Nhà thi đấu Bách Khoa": 4}
    def classify_hust_archetype(name, levels):
        if name == "Thư viện Tạ Quang Bửu":
            return "hust_library"
        if name in {"C1", "C2"}:
            return "hust_c1_admin"
        if name in {"C7", "Nhà B1", "D8", "HiTech", "Trung tâm Việt Đức", "ITIMS"}:
            return "hust_modern_complex"
        if name in {"Nhà thi đấu Bách Khoa", "Nhà TC", "Hội trường B6"}:
            return "hust_sports"
        if name and ("Ký túc xá" in name or name in {"B9", "B10", "B13", "B13b"}):
            return "hust_dorm"
        if name in {"D3", "D5", "D3-5", "D7", "D4", "D6", "D9", "D2A", "D2B", "C3", "C3b", "C4", "C4b", "C5", "C6", "C9", "C10", "C10b", "C15"}:
            return "hust_lecture_hall"
        return "hust_lecture_hall" if levels >= 3 else "hust_pavilion"
    def enrich_building(obj, poly, ov_props=None, osm_tags=None):
        ov_props = ov_props or {}
        if osm_tags is None:
            best_tags, best_ratio = {}, 0.0
            for _, o_poly, o_tags in osm_buildings:
                if poly.intersects(o_poly):
                    ratio = poly.intersection(o_poly).area / max(1e-6, min(poly.area, o_poly.area))
                    if ratio > best_ratio:
                        best_ratio, best_tags = ratio, o_tags
            osm_tags = best_tags if best_ratio > 0.35 else {}
        ov_names = ov_props.get("names")
        ov_name = ov_names.get("primary") if isinstance(ov_names, dict) else None
        name = osm_tags.get("name") or ov_name
        is_hust = bool(not hust_campus.is_empty and (poly.centroid.within(hust_campus) or (poly.intersects(hust_campus) and poly.intersection(hust_campus).area > poly.area * 0.4)))
        b_parts = []
        for pid, p_poly, p_levels in osm_parts:
            if poly.intersects(p_poly) and poly.intersection(p_poly).area > p_poly.area * 0.5:
                for p_rings in polygons(p_poly.intersection(context)):
                    b_parts.append({"id": f"part-{pid}", "polygons": p_rings, "levels": p_levels, "height": round(p_levels * (3.6 if is_hust else 3.0), 2)})
        levels = None
        if "building:levels" in osm_tags:
            try:
                levels = int(float(osm_tags["building:levels"]))
            except ValueError:
                levels = None
        if levels is None and ov_props.get("num_floors"):
            levels = int(ov_props["num_floors"])
        if levels is None and name in known_hust_levels:
            levels = known_hust_levels[name]
        if levels is None and b_parts:
            levels = max(p["levels"] for p in b_parts)
        if is_hust:
            levels = levels or 3
            floor_h = 3.6
            height = max([round(levels * floor_h, 2)] + [p["height"] for p in b_parts])
            obj.update(height=height, levels=levels, isHust=True, archetype=classify_hust_archetype(name, levels))
        elif levels:
            obj["levels"] = levels
        if name:
            obj["name"] = name
        if b_parts:
            obj["parts"] = b_parts
    coverage = []
    water_coverage = []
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
            elif layer == "water":
                if not geometry.is_valid:
                    geometry = geometry.buffer(0)
                water_coverage.append(geometry)
            for part, rings in enumerate(polygons(geometry)):
                obj = {"id": str(feat.get("id", f"{layer}-{index}")) + f"-{part}", "polygons": rings}
                if layer == "building":
                    height = props.get("height")
                    floors = props.get("num_floors")
                    obj.update(height=float(height) if height else float(floors)*3 if floors else 9, estimated=not bool(height), heightSource="height" if height else "num_floors" if floors else "default9m")
                    enrich_building(obj, Polygon(rings[0], rings[1:]).buffer(0), ov_props=props)
                data[target].append(obj)
    # OSM footprints fill the north/south margins outside the existing Overture download.
    covered = unary_union(coverage)
    covered_water = unary_union(water_coverage) if water_coverage else Polygon()
    for wid, w_poly, w_tags in osm_waters:
        if not w_poly.intersects(context) or (not covered_water.is_empty and w_poly.intersection(covered_water).area > w_poly.area * 0.2):
            continue
        for part, rings in enumerate(polygons(w_poly.intersection(context))):
            data["water"].append({"id": f"osm-water-{wid}-{part}", "polygons": rings})
    # Gate way 37731470 is open in this build, so its two barrier nodes are no longer drawn as closed bars.
    for wid, geometry, tags in osm_buildings:
        if not geometry.intersects(context) or geometry.intersection(covered).area > geometry.area*0.2:
            continue
        for part, rings in enumerate(polygons(geometry.intersection(context))):
            try:
                height = float(tags["height"].removesuffix(" m")) if "height" in tags else float(tags.get("building:levels", "3"))*3
            except ValueError:
                height = 9
            obj = {"id": f"osm-{wid}-{part}", "polygons": rings, "height": height, "estimated": "height" not in tags, "heightSource": "osm"}
            enrich_building(obj, Polygon(rings[0], rings[1:]).buffer(0), osm_tags=tags)
            data["buildings"].append(obj)
            coverage.append(geometry)
    all_buildings_union = unary_union(coverage)
    data["campusZones"] = []
    for zkind, zpolys in osm_zones.items():
        if not zpolys:
            continue
        merged_z = unary_union(zpolys).intersection(context).difference(all_buildings_union).difference(sumo_surfaces)
        for rings in polygons(merged_z, minimum_area=2.0):
            data["campusZones"].append({"kind": zkind, "polygons": rings})
    campus_scope = hust_campus.buffer(25)
    service_parts, footway_parts = [], []
    for wid, line, tags in osm_highways:
        if not line.intersects(campus_scope):
            continue
        clipped_line = line.intersection(context)
        if clipped_line.is_empty:
            continue
        hw = tags.get("highway", "")
        lines = [clipped_line] if clipped_line.geom_type == "LineString" else [g for g in getattr(clipped_line, "geoms", []) if g.geom_type == "LineString"]
        for seg in lines:
            if len(seg.coords) < 2:
                continue
            if hw in {"service", "unclassified", "residential", "living_street"}:
                w = 3.6 if tags.get("service") in {"alley", "driveway", "parking_aisle"} else 4.6
                service_parts.append(buffer_lane(list(seg.coords), w))
            elif hw == "pedestrian":
                footway_parts.append(buffer_lane(list(seg.coords), 4.0))
            elif hw in {"footway", "path", "steps", "cycleway"}:
                footway_parts.append(buffer_lane(list(seg.coords), 2.0))
    data["campusPaths"] = []
    service_union = unary_union(service_parts).intersection(context).difference(all_buildings_union).difference(sumo_surfaces) if service_parts else Polygon()
    footway_union = unary_union(footway_parts).intersection(context).difference(all_buildings_union).difference(sumo_surfaces).difference(service_union) if footway_parts else Polygon()
    for pkind, pgeom in (("service_road", service_union), ("footway", footway_union)):
        for rings in polygons(pgeom, minimum_area=1.5):
            data["campusPaths"].append({"kind": pkind, "polygons": rings})
    blocked_for_trees = unary_union([all_buildings_union.buffer(1.8), sumo_surfaces.buffer(1.2), service_union.buffer(1.0)])
    tree_pts = []
    for n in source.findall("node"):
        if any(t.attrib["k"] == "natural" and t.attrib["v"] == "tree" for t in n.findall("tag")):
            tx, ty = net.convertLonLat2XY(float(n.attrib["lon"]), float(n.attrib["lat"]))
            pt = Point(tx, ty)
            if context.contains(pt) and not blocked_for_trees.contains(pt):
                tree_pts.append([round(tx, 2), round(ty, 2)])
    data["trees"] = tree_pts
    px, py = net.convertLonLat2XY(105.841615, 21.005055)
    data["parabol"] = {"x": round(px, 2), "y": round(py, 2), "span": 21.5, "angle": 0}
    for text, lon, lat in [("Đại học Bách khoa Hà Nội",105.8431,21.0055), ("Đại học Xây dựng Hà Nội",105.8436,21.0028), ("Trần Đại Nghĩa",105.84565,21.0058), ("Tạ Quang Bửu",105.8473,21.006), ("Lê Thanh Nghị",105.8442,21.00181), ("Đại Cồ Việt",105.8459,21.00805), ("Giải Phóng",105.8414,21.0033)]:
        x, y = net.convertLonLat2XY(lon,lat)
        data["labels"].append({"text":text,"x":x,"y":y})
    for text, node_id in (
        ("Cổng Parabol", "7966635637"),
        ("Cổng Trần Đại Nghĩa", "11180381340"),
        ("Cổng số 1 Đại Cồ Việt", "7984241345"),
        ("Cổng C7–C9 Đại Cồ Việt", "7984241342"),
        ("Đường đôi Bách khoa", "7984241339"),
    ):
        x, y = net.convertLonLat2XY(*nodes[node_id])
        data["labels"].append({"text": text, "x": x, "y": y})
    save_json(ROOT / "web/public/map.json", data)
    return {key: len(data[key]) for key in ("roads", "surfaces", "barriers", "junctions", "buildings", "water", "land", "signals")}


def main():
    (ROOT / "sumo").mkdir(exist_ok=True)
    assumptions, way_count, provenance = filtered_osm()
    command = convert()
    write_config()
    net = sumolib.net.readNet(str(ROOT / "sumo/pilot.net.xml"), withInternal=True, withPrograms=True)
    coverage = check_coverage(net)
    route_counts = route_pools(net)
    geometry_counts = export_map(net)
    validation = validate_routes()
    network_id = hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest()
    for entry in provenance:
        entry["url"] = f"https://www.openstreetmap.org/way/{entry['id']}"
        if entry["id"] in CONNECTORS | CAMPUS_SPINES:
            entry["auditCheckedAt"] = "2026-11-02"
    report = {"source": "map/map.osm", "scope": CLIPS, "osmWays": way_count, "netBounds": net.getBoundary(), "netOffset": net.getLocationOffset(), "routes": route_counts, "geometry": geometry_counts, "command": command,
              "networkId": network_id, "routesSha256": hashlib.sha256((ROOT / "sumo/pilot.routes.json").read_bytes()).hexdigest(),
              "sourceSha256": hashlib.sha256((ROOT / "map/map.osm").read_bytes()).hexdigest(), "builtAt": datetime.now(timezone(timedelta(hours=7))).isoformat(), "sourceWays": provenance,
              "assumptions": assumptions, "validation": validation, "coverage": coverage,
              "limits": ["Synthetic demand; not calibrated Hanoi traffic", "Only the 12 requested connector/spine OSM versions were checked online on 2026-11-02; other source ways retain local snapshot provenance", "Sidewalks are contiguous demo lanes replacing separate OSM footways; exact generated walkingarea polygons are included", "Missing lane widths=3.2m, sidewalks=2m, lanes=2, speed=40km/h (campus default20km/h)", "37731470 gate is open in this build: cars, motorcycles and pedestrians may cross it, while on-site access rights remain unverified; destination-only Nguyen Hien has no public car transit", "Nguyen Hien 28924715 retains car access but has no car OD at its destination-only boundary with1460717681; car route pools do not enter it", "Campus spine36730545 ends at parking_aisle1106598502 outside the selected pilot; no motorcycle OD or invented turnaround is added there", "Signals retain OSM locations but static programs are generated, not surveyed", "Building heights are estimated unless explicitly provided"]}
    save_json(ROOT / "sumo/pilot.manifest.json", report)
    print(json.dumps({"routes":route_counts,"geometry":geometry_counts,"osmWays":way_count},ensure_ascii=False))


if __name__ == "__main__":
    main()
