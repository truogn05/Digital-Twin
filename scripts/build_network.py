"""Rebuild the OSM-derived pilot, validated route pools and shared 3D geometry."""
from __future__ import annotations

import copy
import hashlib
import heapq
import json
import math
import os
from pathlib import Path
import random
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
import re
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
CAMPUS_PEDESTRIAN_SPINES = {"1217463137"}
CAMPUS_SPINES = {"905363915", "1217463137", "1217463138", "1217463139", "36730545", "179997645", "856290146"}
CAMPUS_VEHICLE_SPINES = CAMPUS_SPINES - CAMPUS_PEDESTRIAN_SPINES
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
SYNTH_D468_PARK = "9990000001"
SYNTH_B1_SPUR = "9990000002"
SYNTH_D8_SOUTH = "9990000003"
SYNTH_D35_TQB = "9990000004"
SYNTH_PARABOL_S_WALK = "9990000005"
SYNTH_TDN_S_WALK = "9990000006"
SYNTH_B1_WALK = "9990000007"
SYNTH_TDN_WRONGWAY_D3 = "9990000008"
C7_PARKING_WAY = "1208525181"
CAMPUS_BLUE_ROADS = {"183423974", "596802417", "1106598502", "1106598504", "1106598528", "1206943184", "1206943185", "1206943186", "1206943187", "1206943188", "1206943189", "1445974101", "1445974102", "1445974103", "1196399806", "708550654", C7_PARKING_WAY}
SYNTHETIC_BLUE_WAYS = {SYNTH_D468_PARK, SYNTH_B1_SPUR, SYNTH_TDN_WRONGWAY_D3}
CAMPUS_BLUE_CORRIDORS = HUST_CORRIDOR | CAMPUS_VEHICLE_SPINES | {"183423974", "37731470"}
CAMPUS_CROSSABLE_CORRIDOR = HUST_CORRIDOR | {"36730545", "183423974", "37731470"}
CAMPUS_YELLOW_WAYS = {
    "1206532588", "824886232", "1207215785", "1206532587", "1196399756",
    "1196399741", "1196399742", "1196399743", "596802451", "1207074263", "1207074264", "1197061361",
    "787639813", "596802413", "596802481", "1445974105", "1207503723",
    "1206423369", "1207215781", "1207215782", "1206423374", "1196399767", "1206423371", "1196399766",
    "1207082387", "1206423373", "1206423372", "1207082388",
    "1106598524", "1206838359", "1206838360", "1106598510", "1106598503", "1106598505", "1272194481",
    "1206943175",
}
CLIPPED_YELLOW_WAYS = {"1106598512": (0, 13), "1106598535": (7, 10), "1206943178": (2, 5), "596802483": (2, 4)}
LIBRARY_PLAZA_FOOTWAYS = {"1207082387", "1206423373", "1206423372", "1207082388", "596802483"}
SYNTHETIC_YELLOW_WAYS = {SYNTH_D8_SOUTH, SYNTH_D35_TQB, SYNTH_PARABOL_S_WALK, SYNTH_TDN_S_WALK, SYNTH_B1_WALK}
ALL_YELLOW_WAYS = CAMPUS_YELLOW_WAYS | CAMPUS_PEDESTRIAN_SPINES | set(CLIPPED_YELLOW_WAYS) | SYNTHETIC_YELLOW_WAYS
CAMPUS_PLAZA_WAYS = {"1196399763", "1206838358", "1219188529", "1219188528", "1207215772", "1207479209"}
CAMPUS_CROSSING_SUPPRESS_WAYS = HUST_CORRIDOR | CAMPUS_SPINES | CAMPUS_BLUE_ROADS | SYNTHETIC_BLUE_WAYS | ALL_YELLOW_WAYS | KTX_PATHS | KTX_SOURCE_WAYS | {"37731470"}
DEMOTE_TLS_NODES = {
    "13818515205", "6657854688", "6657842578", "642960807",
    "444504947", "426927892", "282921280", "104792844", "317969208", "150350260", "6617022182",
}
UPGRADE_TLS_NODES = {}
ACTIVE_TLS_NODES = frozenset({"283127795"})
ACTIVE_TLS_IDS = frozenset({"GS_283127795"})
TDN_CROSSWALK_WIDTH = 2.4
TDN_APPROACH_END_OFFSETS = {
    "37731470#4": "1.8",
    "1231582014#2": "1.5",
    "-37731777#0": "0.9",
}
PARKING_CLUSTERS = {
    "D4_6_8": {"polygons": ("1445974108",), "moto_ways": (SYNTH_D468_PARK,), "approach_ways": ("183423974",), "ped_ways": (SYNTH_D468_PARK, "183423974")},
    "D7_9": {"polygons": ("839899598",), "moto_ways": ("1106598504", "1106598502"), "approach_ways": ("36730545",), "ped_ways": ("1106598503", "1106598505", "1106598502")},
    "D3_5": {"polygons": ("1206671085", "1206671087", "1219188530"), "moto_ways": ("1206943184", "1206943185", "1445974102", "1196399806"), "approach_ways": ("1106598528", SYNTH_TDN_WRONGWAY_D3), "ped_ways": ("1196399806", SYNTH_D35_TQB, "1106598528")},
    "C7": {"polygons": ("1184245749",), "moto_ways": (C7_PARKING_WAY,), "approach_ways": ("856290137",), "ped_ways": (C7_PARKING_WAY, "1206943175", "1217463137")},
    "B1": {"polygons": ("1267322209", "862423886"), "moto_ways": (SYNTH_B1_SPUR, "596802417"), "approach_ways": ("37731470",), "ped_ways": ("596802417", "1106598510")},
    "B6": {"polygons": ("1219506440",), "moto_ways": (KTX_GARAGE_EAST, KTX_GARAGE_WEST), "approach_ways": ("596802431", "1231582014"), "ped_ways": (KTX_GARAGE_EAST, KTX_GARAGE_WEST, "596802431")},
    "B13": {"polygons": ("1219506441",), "moto_ways": ("708550654",), "approach_ways": ("472431976",), "ped_ways": ("708550654", "1106598535")},
}
EXTERNAL_PED_EXCLUDED_WAYS = (
    ALL_YELLOW_WAYS
    | CAMPUS_SPINES
    | HUST_CORRIDOR
    | KTX_PATHS
    | CAMPUS_BLUE_ROADS
    | SYNTHETIC_BLUE_WAYS
)
EXTERNAL_MOTO_EXCLUDED_WAYS = (
    HUST_CORRIDOR
    | KTX_PATHS
    | CAMPUS_SPINES
    | CAMPUS_BLUE_ROADS
    | SYNTHETIC_BLUE_WAYS
    | ALL_YELLOW_WAYS
)
KTX_FOCUS_WAYS = KTX_PATHS | {"708550654", "1106598535", "1272194481"}
CORE_OUTER_EXCLUDED_WAYS = frozenset({
    "704626470", "704626468", "704626467", "709685353",  # Đại Cồ Việt
    "838425491", "838425490", "37370973", "37370971", "962177672", "711379743", "711379742", "708964307", "708964308",  # Giải Phóng
    "946030627", "946030639", "708533143", "704606544", "704606545", "946030659",  # Lê Thanh Nghị & TĐN đoạn xa
    "838419179", "838419180", "838419181", "838419182", "838419183", "838419184", "838419185",  # TQB xa / LTN / Nguyễn Hiền
    "38107924", "36730546", "1460717681", "28924692", "28924715", "28924719",  # Ngõ / nhánh ngoài
    "163843398", "163843399", "953227384", "953227387", "702906185", "813363002", "947077277",  # Ngõ 106 / ĐCV xa
    "179997645", "856290146", SYNTH_PARABOL_S_WALK,  # Nhánh tiếp giáp ĐCV / Giải Phóng
})
CORE_ALLOWED_472431976_EDGES = frozenset({
    "472431976#2", "-472431976#2",
    "472431976#3", "-472431976#3",
    "472431976#4", "-472431976#4",
})
CORE_EXCLUDED_37731777_EDGES = frozenset({
    "37731777#3", "-37731777#3",
    "37731777#4", "-37731777#4",
})


def is_core_focus_route(route_edges, category=None):
    """Return True iff every edge lies strictly inside the TĐN–HUST–KTX core zone."""
    car_ktx_excluded = {"37731470", "472431976", "472431975"} | KTX_FOCUS_WAYS
    for eid in route_edges:
        if eid.startswith(":") or eid.startswith("med_"):
            continue
        base_wid = source_id_str(eid)
        if category == "car" and base_wid in car_ktx_excluded:
            return False
        if base_wid in CORE_OUTER_EXCLUDED_WAYS:
            return False
        if eid in CORE_EXCLUDED_37731777_EDGES:
            return False
        if base_wid == "472431976" and eid not in CORE_ALLOWED_472431976_EDGES:
            return False
    return True


VALID_FLOW_DIRS = frozenset({"inbound", "outbound", "two_way", "external"})
VALID_ROUTE_FOCUSES = frozenset({"campus_core", "ktx", "gate_surrounding", "perimeter"})
HUST_RULES = "https://hust.edu.vn/vi/news/hoat-dong-chung/dai-hoc-bach-khoa-ha-noi-trien-khai-quy-dinh-giao-thong-moi-trong-khuon-vien-dai-hoc-655290.html"


def save_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    tmp_path = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp_path.write_text(payload, encoding="utf-8")
    for attempt in range(5):
        try:
            os.replace(tmp_path, path)
            return
        except OSError:
            if attempt == 4:
                tmp_path.unlink(missing_ok=True)
                raise
            time.sleep(0.15)


def xml_write(path, root):
    ET.indent(root)
    ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)


def _offset_lon_lat(anchor_node, dx_m, dy_m):
    """Return lon/lat offset by (dx_m, dy_m) meters from an OSM node."""
    lat0 = float(anchor_node.attrib["lat"])
    lon0 = float(anchor_node.attrib["lon"])
    dlon = dx_m / (111320.0 * math.cos(math.radians(lat0)))
    dlat = dy_m / 110540.0
    return f"{lon0 + dlon:.10f}", f"{lat0 + dlat:.10f}"


def _append_synthetic_campus_ways(nodes, used, ways, assumptions, provenance):
    """Add short verified parking spurs and campus pedestrian connectors."""
    specs = (
        (SYNTH_D468_PARK, "blue", [("8340918656", None), ("synth_d468_end", ("8340918656", 30.0, -0.5))]),
        (SYNTH_B1_SPUR, "blue", [("5684329915", None), ("synth_b1_end", ("5684329915", 27.0, -12.5))]),
        (SYNTH_D8_SOUTH, "yellow", [("4956604762", None), ("synth_d8_corner", ("4956604762", 0.5, -4.5)), ("11101880533", None)]),
        (SYNTH_D35_TQB, "yellow", [("10126209576", None), ("11101880663", None), ("10126209709", None)]),
        (SYNTH_PARABOL_S_WALK, "yellow", [("11179121093", None), ("10126205561", None)]),
        (SYNTH_TDN_S_WALK, "yellow", [("10126209701", None), ("10126209534", None)]),
        (SYNTH_B1_WALK, "yellow", [("10126209544", None), ("442572167", None)]),
    )
    next_synth_id = -900000
    synth_node_ids = {}
    for wid, kind, pts in specs:
        out = ET.Element("way", id=wid, version="1")
        for key, offset in pts:
            if offset is None:
                nid = key
            else:
                if key not in synth_node_ids:
                    anchor_id, dx_m, dy_m = offset
                    nid = str(next_synth_id)
                    next_synth_id -= 1
                    lon, lat = _offset_lon_lat(nodes[anchor_id], dx_m, dy_m)
                    nodes[nid] = ET.Element("node", id=nid, lon=lon, lat=lat, version="1")
                    synth_node_ids[key] = nid
                nid = synth_node_ids[key]
            used.add(nid)
            ET.SubElement(out, "nd", ref=nid)
        tags = (
            {"highway": "service", "name": "Đường nội bộ Bách khoa", "oneway": "no", "motorcar": "no", "motorcycle": "yes", "foot": "yes", "lanes": "1", "maxspeed": "30", "sidewalk": "both"}
            if kind == "blue"
            else {"highway": "footway", "name": "Lối đi bộ nội khu Bách khoa", "oneway": "no", "foot": "yes", "sidewalk": "no"}
        )
        for k, v in tags.items():
            ET.SubElement(out, "tag", k=k, v=v)
        ways.append(out)
        assumptions.append({"way": wid, "property": "synthetic-campus-link", "value": kind, "reason": "Campus parking spur or pedestrian promenade closure"})
        provenance.append({"id": wid, "version": "1", "editedAt": None, "tags": tags, "derivedId": wid})


def filtered_osm(visual_only=False, output_path=None):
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
        blue_way = (not visual_only) and (way.attrib["id"] in CAMPUS_BLUE_ROADS)
        yellow_way = (not visual_only) and (way.attrib["id"] in (CAMPUS_YELLOW_WAYS | CAMPUS_PEDESTRIAN_SPINES | set(CLIPPED_YELLOW_WAYS)))
        link = way.attrib["id"] in SURFACE_LINKS
        connector = way.attrib["id"] in CONNECTORS
        ktx = way.attrib["id"] in KTX_SOURCE_WAYS
        if not (campus or blue_way or yellow_way or ktx or link or connector or (name in CLIPS and tags.get("highway") in {"primary", "secondary", "tertiary"})):
            continue
        original_refs = [nd.attrib["ref"] for nd in way.findall("nd")]
        if (not visual_only) and way.attrib["id"] in CLIPPED_YELLOW_WAYS:
            lo, hi = CLIPPED_YELLOW_WAYS[way.attrib["id"]]
            original_refs = original_refs[lo:hi]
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
            clipped = LineString(coords) if campus or blue_way or yellow_way or ktx or link or connector else LineString(coords).intersection(box(*CLIPS[name]))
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
                nid = original_refs[point_index] if (campus or blue_way or yellow_way or link or connector or (ktx and not forced_wid)) else original_coord_refs.get(key)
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
            if blue_way:
                adjusted["name"] = "Đường nội bộ Bách khoa"
                adjusted.setdefault("highway", "service")
                adjusted["oneway"] = "no"
                adjusted["motorcar"] = "no"
                adjusted["motorcycle"] = "yes"
                adjusted["foot"] = "yes"
                assumptions.append({"way": wid, "property": "campus-blue-road", "value": "motorcycle/foot shared; motorcar=no", "reason": "Activated HUST campus parking spur / shared service lane"})
            for key, value in (("lanes", "1" if (campus and tags.get("oneway") == "yes") or blue_way else "2"), ("maxspeed", "30" if blue_way else "35" if campus or ktx else "55")):
                if key not in adjusted:
                    adjusted[key] = value
                    assumptions.append({"way": wid, "name": name, "property": key, "value": value, "reason": "missing OSM attribute; demo assumption"})
            # shortcut: separate OSM footpaths are outside this pilot, replace with contiguous sidewalk lanes until surveyed.
            adjusted["sidewalk"] = "no" if adjusted.get("foot") == "no" else "right" if adjusted.get("oneway") == "yes" else "both"
            if yellow_way:
                adjusted["highway"] = "footway"
                adjusted["name"] = "Lối đi bộ nội khu Bách khoa"
                adjusted["oneway"] = "yes" if wid in LIBRARY_PLAZA_FOOTWAYS else "no"
                adjusted["foot"] = "yes"
                adjusted["sidewalk"] = "no"
                for strip_key in ("motorcar", "motorcycle", "access", "lanes", "maxspeed", "crossing", "crossing:markings", "footway"):
                    adjusted.pop(strip_key, None)
                assumptions.append({"way": wid, "property": "campus-yellow-footway", "value": "bidirectional single pedestrian walkway", "reason": "Activated HUST internal walkway for chaotic bidirectional pedestrian flow"})
            adjusted.pop("sidewalk:both", None)
            for key, value in adjusted.items():
                ET.SubElement(out, "tag", k=key, v=value)
            ways.append(out)
            provenance.append({"id": way.attrib["id"], "version": way.attrib.get("version"), "editedAt": way.attrib.get("timestamp"), "tags": tags, "derivedId": wid})
    if not visual_only:
        _append_synthetic_campus_ways(nodes, used, ways, assumptions, provenance)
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
    xml_write(output_path or (ROOT / "sumo/pilot.osm.xml"), result)
    return assumptions, len(ways), provenance


def _edge_arc_pos_at_x(edge, target_x):
    """Return longitudinal arc position along edge at target_x if safely interior, else None."""
    shape_pts = edge.getShape()
    cum = 0.0
    for (x0, y0), (x1, y1) in zip(shape_pts, shape_pts[1:]):
        seg_len = math.hypot(x1 - x0, y1 - y0)
        if abs(x1 - x0) > 1e-6 and (x0 - target_x) * (x1 - target_x) <= 0:
            t = (target_x - x0) / (x1 - x0)
            pos = cum + t * seg_len
            if 9.0 <= pos <= edge.getLength() - 9.0:
                return pos
        cum += seg_len
    return None


def _build_split_definitions(imported):
    """Build ~20m mid-block split definitions and divided-corridor median bridge pairs."""
    split_specs = {}
    median_bridges = []
    divided_pairs = (
        (("856290143",), ("856290142",), 132.0, 233.0),
        (("856290137",), ("856290140",), 362.0, 440.0),
    )
    med_idx = 0
    for north_ids, south_ids, xmin, xmax in divided_pairs:
        n_edges = [e for e in imported.getEdges() if source_id(e) in north_ids and e.allows("motorcycle")]
        s_edges = [e for e in imported.getEdges() if source_id(e) in south_ids and e.allows("motorcycle")]
        existing_xs = [n.getCoord()[0] for e in (n_edges + s_edges) for n in (e.getFromNode(), e.getToNode())]
        x_cur = xmin + 12.0
        while x_cur <= xmax - 10.0:
            if all(abs(x_cur - ex) >= 10.0 for ex in existing_xs):
                n_hit = next(((e, pos) for e in n_edges if (pos := _edge_arc_pos_at_x(e, x_cur)) is not None), None)
                s_hit = next(((e, pos) for e in s_edges if (pos := _edge_arc_pos_at_x(e, x_cur)) is not None), None)
                if n_hit and s_hit:
                    n_node = f"med_n_{med_idx}"
                    s_node = f"med_s_{med_idx}"
                    split_specs.setdefault(n_hit[0].getID(), []).append((n_node, round(n_hit[1], 2)))
                    split_specs.setdefault(s_hit[0].getID(), []).append((s_node, round(s_hit[1], 2)))
                    median_bridges.append((f"med_{med_idx}", s_node, n_node))
                    existing_xs.append(x_cur)
                    med_idx += 1
            x_cur += 20.0

    # Split remaining two-way crossable campus corridors every ~20m with paired split nodes.
    single_ways = CAMPUS_CROSSABLE_CORRIDOR - {"856290142", "856290143", "856290137", "856290140", "1196399802", "1196399803"}
    pairs = {}
    for edge in imported.getEdges():
        sid = source_id(edge)
        if sid not in single_ways or not edge.allows("motorcycle"):
            continue
        u, v = edge.getFromNode().getID(), edge.getToNode().getID()
        key = (sid, min(u, v), max(u, v))
        pairs.setdefault(key, []).append(edge)
    for (sid, _, _), group in sorted(pairs.items()):
        group.sort(key=lambda e: (e.getID().startswith("-"), e.getID()))
        fwd = group[0]
        rev = group[1] if len(group) > 1 and group[1].getFromNode() == fwd.getToNode() and group[1].getToNode() == fwd.getFromNode() else None
        length = fwd.getLength()
        if length < 28.0:
            continue
        k_count = int(length // 20.0)
        while k_count > 1 and length / (k_count + 1) < 12.5:
            k_count -= 1
        if k_count < 1 or length / (k_count + 1) < 12.5:
            continue
        safe = re.sub(r"[^A-Za-z0-9_]", "_", fwd.getID())
        for k in range(1, k_count + 1):
            pos = round(k * length / (k_count + 1), 2)
            node_id = f"cross_{safe}_{k}"
            split_specs.setdefault(fwd.getID(), []).append((node_id, pos))
            if rev and abs(rev.getLength() - length) < 4.0:
                split_specs.setdefault(rev.getID(), []).append((node_id, round(rev.getLength() - pos, 2)))

    split_root = ET.Element("edges")
    split_nodes = set()
    for eid, entries in sorted(split_specs.items()):
        entries.sort(key=lambda item: item[1])
        edge_elem = ET.SubElement(split_root, "edge", id=eid)
        last_pos = -99.0
        for nid, pos in entries:
            if pos - last_pos < 7.0:
                continue
            ET.SubElement(edge_elem, "split", id=nid, pos=f"{pos:.2f}")
            split_nodes.add(nid)
            last_pos = pos
    xml_write(ROOT / "sumo/pilot.split.edg.xml", split_root)
    return split_nodes, median_bridges


def _patch_plain_network(split_nodes, median_bridges, tdn_crosswalk_targets=None):
    """Apply 3-lane HUST layout, shared blue alleys, yellow walkways, median bridges and unmarked crossings."""
    nod_tree = ET.parse(ROOT / "sumo/pilot.plain.nod.xml")
    edg_tree = ET.parse(ROOT / "sumo/pilot.plain.edg.xml")
    con_tree = ET.parse(ROOT / "sumo/pilot.plain.con.xml")
    plain_nodes = {n.attrib["id"]: n for n in nod_tree.getroot().findall("node")}
    for nid, n_elem in plain_nodes.items():
        if nid not in ACTIVE_TLS_NODES and (nid in DEMOTE_TLS_NODES or "traffic_light" in n_elem.attrib.get("type", "")):
            n_elem.set("type", "priority")
            n_elem.attrib.pop("tl", None)
            n_elem.attrib.pop("tlType", None)
        elif nid in UPGRADE_TLS_NODES:
            n_elem.set("type", "traffic_light")
            n_elem.set("tl", UPGRADE_TLS_NODES[nid])
            n_elem.set("tlType", "static")
    edg_root = edg_tree.getroot()
    three_lane_edges = set()
    has_sidewalk_edge = set()
    node_veh_edges = {}
    edge_allows_veh = {}
    edge_endpoints = {}

    def set_lanes(edge_elem, specs):
        for child in list(edge_elem.findall("lane")):
            edge_elem.remove(child)
        edge_elem.set("numLanes", str(len(specs)))
        for idx, spec in enumerate(specs):
            ET.SubElement(edge_elem, "lane", index=str(idx), **{k: str(v) for k, v in spec.items()})

    for edge_elem in list(edg_root.findall("edge")):
        eid = edge_elem.attrib["id"]
        sid = source_id_str(eid)
        if eid in TDN_APPROACH_END_OFFSETS:
            edge_elem.set("endOffset", TDN_APPROACH_END_OFFSETS[eid])
        edge_endpoints[eid] = (edge_elem.attrib["from"], edge_elem.attrib["to"])
        lanes = edge_elem.findall("lane")
        edge_allow = set(edge_elem.attrib.get("allow", "").split())
        lane_allows = [set(l.attrib.get("allow", edge_elem.attrib.get("allow", "")).split()) for l in lanes]
        has_sidewalk = any(a == {"pedestrian"} for a in lane_allows)
        has_veh = any(
            bool(a - {"pedestrian"})
            or (not a and "pedestrian" in set(l.attrib.get("disallow", "").split()) and l.attrib.get("disallow") != "all")
            for l, a in zip(lanes, lane_allows)
        ) or (
            not lanes and (
                bool(edge_allow - {"pedestrian"})
                or ("pedestrian" in set(edge_elem.attrib.get("disallow", "").split()) and edge_elem.attrib.get("disallow") != "all")
            )
        )

        if sid == "1460717681" or (sid == "472431975" and eid.startswith("-")):
            edge_elem.attrib.pop("disallow", None)
            if not lanes:
                lanes = [ET.SubElement(edge_elem, "lane", index=str(i)) for i in range(int(edge_elem.attrib.get("numLanes", "1")))]
            for idx, lane_el in enumerate(lanes):
                perms = set(lane_el.attrib.get("allow", edge_elem.attrib.get("allow", "")).split())
                if not perms:
                    perms = {"pedestrian"} if (len(lanes) > 1 and idx == 0) else {"passenger", "motorcycle", "bicycle", "delivery"}
                perms -= SUMO_VEHICLE_CLASSES_DEPRECATED | {"passenger", "private", "taxi", "bus", "coach", "truck", "trailer", "delivery", "evehicle"}
                if sid == "472431975":
                    perms &= {"pedestrian", "bicycle", "motorcycle", "moped"}
                lane_el.attrib.pop("disallow", None)
                lane_el.set("allow", " ".join(sorted(perms)))
        elif sid in ALL_YELLOW_WAYS:
            if sid in LIBRARY_PLAZA_FOOTWAYS:
                width = "2.4"
                edge_elem.set("spreadType", "center")
            else:
                width = "4.0" if sid in {"1217463137", "1196399741", "1196399742", "1196399743", "596802451", "824886232", "1196399756"} else "3.5"
            edge_elem.set("speed", "5.8")
            edge_elem.attrib.pop("allow", None)
            edge_elem.attrib.pop("disallow", None)
            set_lanes(edge_elem, [{"allow": "pedestrian", "width": width, "speed": "5.8"}])
            has_veh = False
            has_sidewalk = False
        elif sid in KTX_PATHS | (CAMPUS_BLUE_ROADS - {"183423974"}) | SYNTHETIC_BLUE_WAYS:
            edge_elem.set("speed", "7.5")
            edge_elem.attrib.pop("allow", None)
            edge_elem.attrib.pop("disallow", None)
            if has_sidewalk and sid in KTX_PATHS:
                set_lanes(edge_elem, [
                    {"allow": "pedestrian", "width": "2.0", "speed": "5.8"},
                    {"allow": "motorcycle pedestrian", "width": "3.2", "speed": "7.5"},
                ])
            elif has_sidewalk:
                set_lanes(edge_elem, [
                    {"allow": "pedestrian", "width": "1.8", "speed": "5.8"},
                    {"allow": "motorcycle pedestrian", "width": "2.6", "speed": "7.5"},
                ])
            else:
                set_lanes(edge_elem, [{"allow": "motorcycle pedestrian", "width": "3.0", "speed": "7.5"}])
            has_veh = True
            has_sidewalk = False
        elif sid in CAMPUS_BLUE_CORRIDORS and (has_veh or len(lanes) >= 2):
            three_lane_edges.add(eid)
            outer_allow = "motorcycle passenger delivery" if sid == CLOSED_GATE_WAY else "motorcycle"
            inner_w = "1.55" if sid == CLOSED_GATE_WAY else "1.6"
            outer_w = "1.65" if sid == CLOSED_GATE_WAY else "1.6"
            spd = "10.5" if sid == CLOSED_GATE_WAY else "10.0"
            edge_elem.set("speed", spd)
            edge_elem.attrib.pop("allow", None)
            edge_elem.attrib.pop("disallow", None)
            set_lanes(edge_elem, [
                {"allow": "pedestrian", "width": "2.0", "speed": "5.8"},
                {"allow": "motorcycle pedestrian", "width": inner_w, "speed": spd},
                {"allow": outer_allow, "width": outer_w, "speed": spd},
            ])
            has_veh = True
            has_sidewalk = True
            if sid == "856290137":
                # Main HUST northern entrance carriageway has priority over C7 garage ramp (1208525181)
                edge_elem.set("priority", "3")

        # Ensure remaining OSM pedestrian lanes and footways never throttle hurrying pedestrians (~4.75 m/s).
        for lane_el in edge_elem.findall("lane"):
            l_allow = set(lane_el.attrib.get("allow", edge_elem.attrib.get("allow", "")).split())
            if l_allow == {"pedestrian"}:
                try:
                    cur_spd = float(lane_el.attrib.get("speed", edge_elem.attrib.get("speed", "0")))
                except ValueError:
                    cur_spd = 0.0
                if cur_spd < 5.8:
                    lane_el.set("speed", "5.8")
        if not has_veh:
            cur_edge_allow = set(edge_elem.attrib.get("allow", "").split())
            if cur_edge_allow == {"pedestrian"} or edge_elem.attrib.get("type", "").startswith("highway.footway"):
                try:
                    cur_e_spd = float(edge_elem.attrib.get("speed", "0"))
                except ValueError:
                    cur_e_spd = 0.0
                if cur_e_spd < 5.8:
                    edge_elem.set("speed", "5.8")

        edge_allows_veh[eid] = has_veh
        if has_sidewalk:
            has_sidewalk_edge.add(eid)
        if has_veh:
            node_veh_edges.setdefault(edge_elem.attrib["from"], set()).add(eid)
            node_veh_edges.setdefault(edge_elem.attrib["to"], set()).add(eid)

    for bridge_id, med_s, med_n in median_bridges:
        if med_s in plain_nodes and med_n in plain_nodes:
            ET.SubElement(edg_root, "edge", id=bridge_id, **{"from": med_s, "to": med_n, "numLanes": "1", "speed": "5.8", "width": "3.2", "allow": "pedestrian", "priority": "-1"})

    # Short wrong-way motorcycle lane along the south carriageway at Cong TDN straight into D3-D5 parking (1106598528#1).
    if "283127795" in plain_nodes and "cluster_10126209723_6658027063" in plain_nodes:
        ET.SubElement(
            edg_root,
            "edge",
            id=SYNTH_TDN_WRONGWAY_D3,
            **{
                "from": "283127795",
                "to": "cluster_10126209723_6658027063",
                "numLanes": "1",
                "speed": "4.5",
                "width": "1.6",
                "allow": "motorcycle",
                "spreadType": "center",
                "priority": "-1",
                "shape": "459.23,606.87 448.50,601.15 440.50,600.85 437.84,599.01",
            },
        )
        edge_endpoints[SYNTH_TDN_WRONGWAY_D3] = ("283127795", "cluster_10126209723_6658027063")
        edge_allows_veh[SYNTH_TDN_WRONGWAY_D3] = True
        node_veh_edges.setdefault("283127795", set()).add(SYNTH_TDN_WRONGWAY_D3)
        node_veh_edges.setdefault("cluster_10126209723_6658027063", set()).add(SYNTH_TDN_WRONGWAY_D3)

    # Disable keepClear at mid-block / straight-through pedestrian crossing nodes (<= 2 vehicle legs)
    # so queued vehicles stop continuously instead of leaving empty gaps across every crossing segment.
    node_veh_neighbors = {
        nid: {
            (edge_endpoints[eid][0] if edge_endpoints[eid][1] == nid else edge_endpoints[eid][1])
            for eid in eids
            if eid in edge_endpoints
        }
        for nid, eids in node_veh_edges.items()
    }
    midblock_keep_clear_false_nodes = {
        nid for nid, neighbors in node_veh_neighbors.items()
        if len(neighbors) <= 2 and nid not in ACTIVE_TLS_NODES
    }
    for nid in midblock_keep_clear_false_nodes:
        if nid in plain_nodes:
            plain_nodes[nid].set("keepClear", "false")
    if "11198039561" in plain_nodes:
        plain_nodes["11198039561"].set("type", "priority")

    con_root = con_tree.getroot()
    new_con_root = ET.Element("connections")
    existing_crossing_nodes = set()
    outgoing_veh_edges = {}
    for child in list(con_root):
        attrs = dict(child.attrib)
        if child.tag == "crossing":
            nid = attrs.get("node", "")
            if nid == "6657854688":
                continue
            existing_crossing_nodes.add(nid)
            node_edges = node_veh_edges.get(nid, set())
            fixed_edges = []
            for ce in attrs.get("edges", "").split():
                if ce in node_edges:
                    fixed_edges.append(ce)
                else:
                    base = ce.split(".")[0]
                    fixed_edges.extend(sorted(ne for ne in node_edges if ne.split(".")[0] == base))
            fixed_edges = [fe for fe in dict.fromkeys(fixed_edges) if fe in has_sidewalk_edge]
            if not fixed_edges:
                continue
            if fixed_edges != attrs.get("edges", "").split():
                attrs["edges"] = " ".join(fixed_edges)
                attrs.pop("outlineShape", None)
            is_tls = nid in ACTIVE_TLS_NODES and "traffic_light" in plain_nodes.get(nid, ET.Element("node")).attrib.get("type", "")
            suppress_set = CAMPUS_CROSSING_SUPPRESS_WAYS - ({"37731470", "856290137", "856290140"} if nid == "283127795" else set())
            if nid not in ACTIVE_TLS_NODES or nid in DEMOTE_TLS_NODES:
                attrs["priority"] = "false"
                attrs.pop("linkIndex", None)
                attrs.pop("linkIndex2", None)
            elif not is_tls and (nid in split_nodes or all(source_id_str(eid) in suppress_set for eid in fixed_edges)):
                attrs["priority"] = "false"
                attrs.pop("linkIndex", None)
                attrs.pop("linkIndex2", None)
            ET.SubElement(new_con_root, "crossing", **attrs)
            continue
        if child.tag != "connection":
            ET.SubElement(new_con_root, child.tag, **attrs)
            continue
        f_id, t_id = attrs.get("from", ""), attrs.get("to", "")
        if f_id == "1217463138" and not t_id:
            continue
        if attrs.get("allow") == "bicycle" and ("-472431975" in {f_id.split("#")[0], t_id.split("#")[0]}):
            attrs["allow"] = "bicycle motorcycle moped"
        if t_id == "37731470#0" or (t_id and edge_endpoints.get(f_id, ("", ""))[1] in {"283127795", "5684339526", "11198039561"}):
            # Prevent turning vehicles from stopping inside narrow junctions across conflicting straight streams or crosswalks.
            attrs["contPos"] = "0"
        if (
            (f_id == "856290140#0.56" and t_id == "856290140#1")
            or (f_id == "856290140#1" and t_id == "856290140#3")
            or (f_id, t_id) in {("1208525181#0", "1208525181#1"), ("-1208525181#1", "-1208525181#0")}
        ):
            # Allow exiting/entering campus motorcycles to queue smoothly across short corridor/C7 ramp micro-edges.
            attrs["keepClear"] = "false"
        if t_id and attrs.get("fromLane") is not None and attrs.get("toLane") is not None and edge_endpoints.get(f_id, ("", ""))[1] in midblock_keep_clear_false_nodes:
            attrs["keepClear"] = "false"
        f_lane, t_lane = attrs.get("fromLane"), attrs.get("toLane")
        f_3, t_3 = f_id in three_lane_edges, t_id in three_lane_edges
        if f_lane is not None and t_lane is not None and not (f_lane == "0" and t_lane == "0"):
            outgoing_veh_edges.setdefault(f_id, set()).add(t_id)
        if f_lane is not None and t_lane is not None and (f_3 or t_3) and not (f_lane == "0" and t_lane == "0"):
            f_opts = ["1", "2"] if (f_3 and f_lane != "0") else [f_lane]
            t_opts = ["1", "2"] if (t_3 and t_lane != "0") else [t_lane]
            if f_3 and t_3 and f_lane != "0" and t_lane != "0":
                for ln in ("1", "2"):
                    ET.SubElement(new_con_root, "connection", **dict(attrs, fromLane=ln, toLane=ln))
            else:
                for fl in f_opts:
                    for tl in t_opts:
                        ET.SubElement(new_con_root, "connection", **dict(attrs, fromLane=fl, toLane=tl))
        else:
            ET.SubElement(new_con_root, "connection", **attrs)

    # Allow motorcycle turnaround at 8407730152 since 1217463137 is now pedestrian-only.
    if "1217463138" in three_lane_edges and "1217463139" in three_lane_edges and "1217463139" not in outgoing_veh_edges.get("1217463138", set()):
        for ln in ("1", "2"):
            ET.SubElement(new_con_root, "connection", **{"from": "1217463138", "to": "1217463139", "fromLane": ln, "toLane": ln})

    # Wrong-way motorcycle shortcut from Cong TDN approaches straight into D3-D5 parking (1106598528#1).
    if SYNTH_TDN_WRONGWAY_D3 in edge_endpoints:
        for src_edge, src_lane in (("1231582014#2", "1"), ("-37731777#0", "1"), ("37731470#4", "2")):
            if src_edge in edge_endpoints:
                ET.SubElement(
                    new_con_root,
                    "connection",
                    **{"from": src_edge, "to": SYNTH_TDN_WRONGWAY_D3, "fromLane": src_lane, "toLane": "0", "allow": "motorcycle", "contPos": "0"},
                )
        if "1106598528#1" in edge_endpoints:
            ET.SubElement(
                new_con_root,
                "connection",
                **{"from": SYNTH_TDN_WRONGWAY_D3, "to": "1106598528#1", "fromLane": "0", "toLane": "1", "allow": "motorcycle", "keepClear": "false"},
            )

    for nid in sorted(split_nodes):
        edges_at_node = sorted(node_veh_edges.get(nid, set()))
        if edges_at_node and nid not in existing_crossing_nodes:
            def other_end(eid):
                u, v = edge_endpoints[eid]
                return u if v == nid else v
            first_leg = min(other_end(eid) for eid in edges_at_node)
            leg_edges = [eid for eid in edges_at_node if other_end(eid) == first_leg]
            ET.SubElement(new_con_root, "crossing", node=nid, edges=" ".join(leg_edges), priority="false", width="3.5")

    existing_crossing_keys = {
        (c.attrib.get("node", ""), tuple(sorted(c.attrib.get("edges", "").split())))
        for c in new_con_root.findall("crossing")
    }
    extra_crossings = (
        ("442572167", ("37731470#0", "-37731470#0.13")),
        ("442572167", ("472431976#4", "-472431976#4")),
        ("8341744588", ("472431976#3", "-472431976#3")),
        ("8341744588", ("472431976#4", "-472431976#4")),
        ("cluster_10126209815_6658027045", ("472431976#2", "-472431976#2")),
        ("cluster_10126209815_6658027045", ("472431976#3", "-472431976#3")),
        ("cluster_10126209723_6658027063", ("1106598528#1", "-1106598528#1")),
        ("cluster_10126209723_6658027063", ("856290140#0.56",)),
        ("cluster_11179121095_1937942184", ("183423974#1.70", "-183423974#1")),
        ("cluster_11179121095_1937942184", ("856290142#0",)),
        ("7364293050", ("856290142#2.31",)),
        ("8407730152", ("1217463138", "1217463139")),
    )
    for nid, candidate_edges in extra_crossings:
        leg_edges = [eid for eid in candidate_edges if eid in node_veh_edges.get(nid, set()) and eid in has_sidewalk_edge]
        key = (nid, tuple(sorted(leg_edges)))
        if leg_edges and key not in existing_crossing_keys:
            existing_crossing_keys.add(key)
            ET.SubElement(new_con_root, "crossing", node=nid, edges=" ".join(leg_edges), priority="false", width="3.5")
    tdn_gate_edges = sorted(
        eid for eid in node_veh_edges.get("283127795", set())
        if (source_id_str(eid) in {"856290137", "856290140"} and eid in has_sidewalk_edge)
        or eid == SYNTH_TDN_WRONGWAY_D3
    )
    tdn_gate_key = ("283127795", tuple(tdn_gate_edges))
    if tdn_gate_edges and tdn_gate_key not in existing_crossing_keys:
        existing_crossing_keys.add(tdn_gate_key)
        ET.SubElement(new_con_root, "crossing", node="283127795", edges=" ".join(tdn_gate_edges), priority="true", width=f"{TDN_CROSSWALK_WIDTH:.1f}")

    if tdn_crosswalk_targets:
        for c_elem in new_con_root.findall("crossing"):
            if c_elem.attrib.get("node") != "283127795":
                continue
            crossed_sids = frozenset(source_id_str(eid) for eid in c_elem.attrib.get("edges", "").split()) - {SYNTH_TDN_WRONGWAY_D3}
            target = tdn_crosswalk_targets.get(crossed_sids)
            if target is not None:
                shifted_pts, width = target
                c_elem.set("shape", " ".join(f"{x:.2f},{y:.2f}" for x, y in shifted_pts))
                c_elem.set("width", f"{width:.1f}")
                c_elem.attrib.pop("outlineShape", None)

    edge_vecs = {}
    edge_car_lanes = {}
    for edge_elem in edg_root.findall("edge"):
        eid = edge_elem.attrib["id"]
        u, v = edge_elem.attrib["from"], edge_elem.attrib["to"]
        raw_shape = edge_elem.attrib.get("shape", "").strip()
        if raw_shape:
            pts = [tuple(map(float, p.split(","))) for p in raw_shape.split()]
        else:
            nu, nv = plain_nodes[u], plain_nodes[v]
            pts = [(float(nu.attrib["x"]), float(nu.attrib["y"])), (float(nv.attrib["x"]), float(nv.attrib["y"]))]
        if len(pts) >= 2:
            edge_vecs[eid] = (
                (pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]),
                (pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]),
            )
        car_lanes = set()
        for l_elem in edge_elem.findall("lane"):
            allow_s = l_elem.attrib.get("allow", "")
            disallow_s = l_elem.attrib.get("disallow", "")
            if ("passenger" in allow_s.split()) or (not allow_s and "passenger" not in disallow_s.split()):
                car_lanes.add(l_elem.attrib["index"])
        edge_car_lanes[eid] = car_lanes

    def classify_turn(f_id, t_id):
        if f_id not in edge_vecs or t_id not in edge_vecs:
            return ""
        ux, uy = edge_vecs[f_id][1]
        vx, vy = edge_vecs[t_id][0]
        mag2 = (ux * ux + uy * uy) * (vx * vx + vy * vy)
        if mag2 <= 1e-9:
            return ""
        dot = ux * vx + uy * vy
        cross = ux * vy - uy * vx
        if dot > 0 and cross * cross < 0.28 * mag2:
            return "s"
        if dot < 0 and cross * cross < 0.12 * mag2:
            return "t"
        return "l" if cross > 0 else "r"

    cons_all = new_con_root.findall("connection")
    con_pairs_fl1 = {(c.attrib.get("from", ""), c.attrib.get("to", "")) for c in cons_all if c.attrib.get("fromLane") == "1"}
    con_pairs_fl2 = {(c.attrib.get("from", ""), c.attrib.get("to", "")) for c in cons_all if c.attrib.get("fromLane") == "2"}
    edges_with_s = {
        c.attrib.get("from", "") for c in cons_all
        if c.attrib.get("from", "") and c.attrib.get("to", "") and classify_turn(c.attrib["from"], c.attrib["to"]) == "s"
    }
    for c in list(cons_all):
        f_id, t_id = c.attrib.get("from", ""), c.attrib.get("to", "")
        fl, tl_lane = c.attrib.get("fromLane", ""), c.attrib.get("toLane", "")
        if f_id in three_lane_edges and f_id in edges_with_s:
            turn = classify_turn(f_id, t_id)
            if turn in ("l", "t") and fl == "1" and (f_id, t_id) in con_pairs_fl2:
                new_con_root.remove(c)
            elif turn == "r" and fl == "2" and (f_id, t_id) in con_pairs_fl1:
                f_cars = edge_car_lanes.get(f_id, set())
                t_cars = edge_car_lanes.get(t_id, set())
                needs_outer_for_car = ("2" in f_cars and "1" not in f_cars and tl_lane in t_cars)
                if needs_outer_for_car:
                    c.set("allow", "passenger delivery")
                else:
                    new_con_root.remove(c)
        # Separate opposing turns at Cong TDN (283127795) into non-conflicting target lanes to prevent junction collisions.
        elif (f_id, t_id, fl, tl_lane) in {
            ("1231582014#2", "856290137#0", "1", "2"),
            ("-37731777#0", "856290137#0", "1", "1"),
            ("1231582014#2", "-37731470#4", "1", "1"),
        }:
            new_con_root.remove(c)
        elif (f_id, t_id, fl, tl_lane) == ("-37731777#0", "-37731470#4", "1", "2"):
            c.set("allow", "passenger delivery")

    surviving_cons = {
        (c.attrib.get("from", ""), c.attrib.get("to", ""), c.attrib.get("fromLane", ""), c.attrib.get("toLane", ""))
        for c in new_con_root.findall("connection")
    }
    tll_tree = ET.parse(ROOT / "sumo/pilot.plain.tll.xml")
    tll_root = tll_tree.getroot()
    for tl_elem in list(tll_root.findall("tlLogic")):
        if tl_elem.attrib.get("id") not in ACTIVE_TLS_IDS:
            tll_root.remove(tl_elem)
    for tc in list(tll_root.findall("connection")):
        key = (tc.attrib.get("from", ""), tc.attrib.get("to", ""), tc.attrib.get("fromLane", ""), tc.attrib.get("toLane", ""))
        if tc.attrib.get("tl") not in ACTIVE_TLS_IDS or key not in surviving_cons:
            tll_root.remove(tc)
    xml_write(ROOT / "sumo/pilot.plain.tll.xml", tll_root)

    xml_write(ROOT / "sumo/pilot.plain.nod.xml", nod_tree.getroot())
    xml_write(ROOT / "sumo/pilot.plain.edg.xml", edg_root)
    xml_write(ROOT / "sumo/pilot.plain.con.xml", new_con_root)


def _tune_tls_pedestrian_greens(net_path, min_ped_green=6):
    """Preserve SUMO precomputed signal state strings and tune phase durations/offsets for smooth throughput."""
    tree = ET.parse(net_path)
    root = tree.getroot()
    edge_names = {e.attrib["id"]: e.attrib.get("name", "") for e in root.findall("edge")}

    tier1_streets = {"Đường Đại Cồ Việt", "Đường Giải Phóng"}
    tier2_streets = {"Phố Trần Đại Nghĩa", "Phố Tạ Quang Bửu", "Phố Lê Thanh Nghị"}

    def street_tier(name):
        if name in tier1_streets:
            return 3
        if name in tier2_streets:
            return 2
        return 1

    veh_conns_by_tl = {}
    ped_links_by_tl = {}
    links_by_tl_arm = {}
    arm_target_links = {}
    link_dirs_by_tl = {}
    link_targets_by_tl = {}
    for conn in root.findall("connection"):
        tl_id = conn.attrib.get("tl")
        if not tl_id:
            continue
        li = int(conn.attrib["linkIndex"])
        f_id = conn.attrib.get("from", "")
        t_id = conn.attrib.get("to", "")
        if t_id.startswith(":") and "_c" in t_id:
            ped_links_by_tl.setdefault(tl_id, set()).add(li)
        elif not f_id.startswith(":") and not t_id.startswith(":"):
            veh_conns_by_tl.setdefault(tl_id, []).append(
                (li, street_tier(edge_names.get(f_id, "")))
            )
            links_by_tl_arm.setdefault(tl_id, {}).setdefault(f_id, set()).add(li)
            link_dirs_by_tl.setdefault(tl_id, {})[li] = conn.attrib.get("dir", "")
            link_targets_by_tl.setdefault(tl_id, {})[li] = t_id
            to_lane_key = (t_id, conn.attrib.get("toLane", "0"))
            arm_target_links.setdefault((tl_id, f_id, to_lane_key), []).append(li)

    tls_offsets = {
        "444504947": "0",
        "GS_283127795": "9",
        "cluster_10114776474_10114776475_642960803_9967217676": "18",
        "426927892": "16",
        "104792844": "14",
        "cluster_104792185_6601041475_6601072989_6601072990_#3more": "6",
    }

    for tl_elem in root.findall("tlLogic"):
        tl_id = tl_elem.attrib["id"]
        if tl_id in tls_offsets:
            tl_elem.set("offset", tls_offsets[tl_id])
        ped_links = sorted(ped_links_by_tl.get(tl_id, ()))
        if not ped_links:
            continue
        phases = tl_elem.findall("phase")
        if not phases:
            continue
        state_len = len(phases[0].attrib["state"])
        ped_set = set(ped_links)
        veh_links = [i for i in range(state_len) if i not in ped_set]
        veh_conns = veh_conns_by_tl.get(tl_id, [])

        if tl_id == "GS_283127795":
            arm_map = links_by_tl_arm.get(tl_id, {})
            link_dirs = link_dirs_by_tl.get(tl_id, {})
            link_targets = link_targets_by_tl.get(tl_id, {})
            for ph in list(phases):
                tl_elem.remove(ph)
            tl_elem.set("type", "static")

            def _arm_minor_links(arm_edge):
                minor = set()
                for (t_tid, t_f, _), group_lis in arm_target_links.items():
                    if t_tid == tl_id and t_f == arm_edge and len(group_lis) > 1:
                        for extra_li in sorted(group_lis)[:-1]:
                            minor.add(extra_li)
                return minor

            def _apply_arm(chars, arm_edge, ch="G", shared=False):
                minor = _arm_minor_links(arm_edge)
                for idx_g in sorted(arm_map.get(arm_edge, ())):
                    if ch == "y":
                        chars[idx_g] = "y"
                    elif idx_g in minor or link_targets.get(idx_g) == SYNTH_TDN_WRONGWAY_D3:
                        chars[idx_g] = "g"
                    elif link_dirs.get(idx_g) in ("r", "R"):
                        chars[idx_g] = "g"
                    elif shared and link_dirs.get(idx_g) in ("l", "L"):
                        chars[idx_g] = "g"
                    else:
                        chars[idx_g] = ch

            def _apply_right_on_red(chars):
                for li, d in link_dirs.items():
                    if d == "r" and chars[li] in ("r", "y"):
                        chars[li] = "g"

            def _single_arm(arm_edge, dur_s, yellow_s=3):
                c0 = ["r"] * state_len
                _apply_arm(c0, arm_edge, "G", shared=False)
                _apply_right_on_red(c0)
                ET.SubElement(tl_elem, "phase", duration=str(dur_s), state="".join(c0))
                cy = ["r"] * state_len
                _apply_arm(cy, arm_edge, "y")
                _apply_right_on_red(cy)
                ET.SubElement(tl_elem, "phase", duration=str(yellow_s), state="".join(cy))

            def _dual_arm(arm_a, arm_b, dur_s, yellow_s=3):
                c0 = ["r"] * state_len
                _apply_arm(c0, arm_a, "G", shared=True)
                _apply_arm(c0, arm_b, "G", shared=True)
                _apply_right_on_red(c0)
                ET.SubElement(tl_elem, "phase", duration=str(dur_s), state="".join(c0))
                cy = ["r"] * state_len
                _apply_arm(cy, arm_a, "y")
                _apply_arm(cy, arm_b, "y")
                _apply_right_on_red(cy)
                ET.SubElement(tl_elem, "phase", duration=str(yellow_s), state="".join(cy))

            # TDN main axis runs both directions simultaneously (24s green), cutting total cycle
            # and giving Cong DHBK exit high capacity while allowing yield right-turns on red.
            _dual_arm("1231582014#2", "-37731777#0", 24, yellow_s=3)
            _single_arm("856290140#3", 18, yellow_s=3)
            _single_arm("37731470#4", 10, yellow_s=3)

            ped_chars = ["r"] * state_len
            for pidx in ped_links:
                ped_chars[pidx] = "G"
            _apply_right_on_red(ped_chars)
            ET.SubElement(tl_elem, "phase", duration=str(int(min_ped_green)), state="".join(ped_chars))
            clear_chars = ["r"] * state_len
            _apply_right_on_red(clear_chars)
            ET.SubElement(tl_elem, "phase", duration="5", state="".join(clear_chars))
            continue

        main_phases = []
        for ph in phases:
            state = ph.attrib["state"]
            if len(state) != state_len:
                continue
            dur = float(ph.attrib["duration"])
            is_all_red = all(ch in ("r", "R") for ch in state)
            is_yellow = "y" in state.lower()
            is_ped_only = all(state[i] == "r" for i in veh_links) and any(state[i] in ("G", "g") for i in ped_links)
            is_ped_clear = all(state[i] in ("r", "R") for i in ped_links)

            if is_all_red:
                ph.set("duration", "1")
            elif is_ped_only:
                ph.set("duration", str(int(min_ped_green)))
            elif not is_yellow and is_ped_clear and dur == 5.0:
                ph.set("duration", "3")
            elif not is_yellow and dur >= 20.0:
                tiers = [tier for vli, tier in veh_conns if state[vli] in ("G", "g")]
                main_phases.append((max(tiers) if tiers else 1, ph))

        if main_phases:
            max_t = max(t for t, _ in main_phases)
            min_t = min(t for t, _ in main_phases)
            for tier, ph in main_phases:
                if tl_id == "444504947":
                    ph.set("duration", "39" if tier == max_t else "12")
                elif max_t > min_t:
                    ph.set("duration", "32" if tier == max_t else "16")
                else:
                    ph.set("duration", "25")

        def green_totals():
            totals = {li: 0.0 for li in ped_links}
            for ph in tl_elem.findall("phase"):
                st = ph.attrib["state"]
                dur = float(ph.attrib["duration"])
                for li in ped_links:
                    if st[li] in ("G", "g"):
                        totals[li] += dur
            return totals

        totals = green_totals()
        for li in ped_links:
            deficit = min_ped_green - totals[li]
            if deficit > 0.0:
                candidates = [ph for ph in tl_elem.findall("phase") if ph.attrib["state"][li] in ("G", "g")]
                if candidates:
                    best = max(candidates, key=lambda ph: float(ph.attrib["duration"]))
                    best.set("duration", str(int(math.ceil(float(best.attrib["duration"]) + deficit))))
                    totals = green_totals()

        for ph in tl_elem.findall("phase"):
            assert len(ph.attrib["state"]) == state_len, f"Mismatched phase state length on TLS {tl_id}"

    xml_write(net_path, root)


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
    split_nodes, median_bridges = _build_split_definitions(imported)
    split_cmd = [binary, "--sumo-net-file", "pilot.import.net.xml", "--edge-files", "pilot.split.edg.xml",
                 "--plain-output-prefix", "pilot.plain", "--offset.disable-normalization", "true",
                 "--output.street-names", "true", "--output.original-names", "true", "--no-turnarounds", "true"]
    proc = subprocess.run(split_cmd, cwd=ROOT / "sumo", text=True, encoding="utf-8", capture_output=True)
    with (ROOT / "sumo/pilot.build.log").open("a", encoding="utf-8") as log:
        log.write(proc.stdout + proc.stderr)
    if proc.returncode:
        raise RuntimeError(proc.stderr)

    _, visual_net = build_visual_net()
    tdn_crosswalk_targets = _compute_tdn_crosswalk_targets(visual_net)
    _patch_plain_network(split_nodes, median_bridges, tdn_crosswalk_targets=tdn_crosswalk_targets)
    patched = [binary, "--node-files", "pilot.plain.nod.xml", "--edge-files", "pilot.plain.edg.xml",
               "--connection-files", "pilot.plain.con.xml", "--tllogic-files", "pilot.plain.tll.xml",
               "--tls.rebuild", "true",
               "--output-file", "pilot.net.xml", "--offset.disable-normalization", "true",
               "--output.street-names", "true", "--output.original-names", "true", "--no-turnarounds", "true",
               "--junctions.join", "false"]
    proc = subprocess.run(patched, cwd=ROOT / "sumo", text=True, encoding="utf-8", capture_output=True)
    with (ROOT / "sumo/pilot.build.log").open("a", encoding="utf-8") as log:
        log.write(proc.stdout + proc.stderr)
    if proc.returncode:
        raise RuntimeError(proc.stderr)
    _tune_tls_pedestrian_greens(ROOT / "sumo/pilot.net.xml", min_ped_green=10)
    _raise_pedestrian_lane_speeds(ROOT / "sumo/pilot.net.xml", min_speed=5.8)
    return command


def _raise_pedestrian_lane_speeds(net_path: Path, min_speed: float = 5.8) -> None:
    """Raise pedestrian-only lane speeds (including generated walkingareas and crossings)."""
    tree = ET.parse(net_path)
    root = tree.getroot()
    changed = False
    for edge in root.findall("edge"):
        for lane in edge.findall("lane"):
            allow = set(lane.attrib.get("allow", "").split())
            if allow != {"pedestrian"}:
                continue
            try:
                cur_speed = float(lane.attrib.get("speed", "0"))
            except ValueError:
                cur_speed = 0.0
            if cur_speed < min_speed:
                lane.set("speed", f"{min_speed:.2f}")
                changed = True
    if changed:
        xml_write(net_path, root)


def source_id_str(eid):
    return eid.lstrip("-").split("#")[0].split(".")[0]


def source_id(edge):
    return source_id_str(edge.getID())


def write_config():
    types = ET.Element("routes")
    ET.SubElement(
        types, "vType", id="car_slow", vClass="passenger", color="0,160,255",
        length="3.8", width="1.52", minGap="0.75", tau="0.70",
        accel="8.0", decel="10.5", emergencyDecel="18.0", sigma="0.25", maxSpeed="54.0", speedFactor="normc(2.1,0.08,1.8,4.2)",
        latAlignment="center", minGapLat="0.32", maxSpeedLat="1.5",
        lcSpeedGain="1.4", lcCooperative="0.7", lcSublane="0.5", lcPushy="0.0",
        lcStrategic="2.5", jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="car", vClass="passenger", color="0,160,255",
        length="3.8", width="1.52", minGap="0.75", tau="0.65",
        accel="9.5", decel="11.5", emergencyDecel="19.0", sigma="0.25", maxSpeed="64.0", speedFactor="normc(2.5,0.10,2.0,4.2)",
        latAlignment="center", minGapLat="0.32", maxSpeedLat="1.6",
        lcSpeedGain="1.4", lcCooperative="0.7", lcSublane="0.5", lcPushy="0.0",
        lcStrategic="2.5", jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="car_fast", vClass="passenger", color="0,160,255",
        length="3.8", width="1.52", minGap="0.75", tau="0.60",
        accel="11.0", decel="12.5", emergencyDecel="20.0", sigma="0.25", maxSpeed="72.0", speedFactor="normc(2.85,0.10,2.2,4.2)",
        latAlignment="center", minGapLat="0.32", maxSpeedLat="1.7",
        lcSpeedGain="1.4", lcCooperative="0.7", lcSublane="0.5", lcPushy="0.0",
        lcStrategic="2.5", jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="motorcycle", vClass="motorcycle", color="255,185,35",
        length="1.6", width="0.56", minGap="0.40", tau="0.55",
        accel="12.0", decel="14.0", emergencyDecel="22.0", sigma="0.30", maxSpeed="72.0", speedFactor="normc(3.0,0.10,2.2,5.2)",
        latAlignment="nice", minGapLat="0.42", maxSpeedLat="2.2",
        lcSpeedGain="3.0", lcCooperative="1.0", lcKeepRight="0.0",
        lcSublane="1.8", lcPushy="0.0", lcAssertive="1.0",
        lcStrategic="3.0", lcOvertakeRight="1.0",
        jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="moto_fast", vClass="motorcycle", color="255,185,35",
        length="1.6", width="0.56", minGap="0.40", tau="0.50",
        accel="14.0", decel="15.0", emergencyDecel="24.0", sigma="0.28", maxSpeed="82.0", speedFactor="normc(3.4,0.10,2.5,5.2)",
        latAlignment="nice", minGapLat="0.42", maxSpeedLat="2.4",
        lcSpeedGain="3.8", lcCooperative="1.0", lcKeepRight="0.0",
        lcSublane="1.8", lcPushy="0.0", lcAssertive="1.0",
        lcStrategic="3.0", lcOvertakeRight="1.0",
        jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="moto_filter", vClass="motorcycle", color="255,185,35",
        length="1.6", width="0.56", minGap="0.40", tau="0.52",
        accel="13.0", decel="14.5", emergencyDecel="22.0", sigma="0.32", maxSpeed="76.0", speedFactor="normc(3.15,0.10,2.3,5.2)",
        latAlignment="compact", minGapLat="0.42", maxSpeedLat="2.3",
        lcSpeedGain="3.5", lcCooperative="1.0", lcKeepRight="0.0",
        lcSublane="1.8", lcPushy="0.0", lcAssertive="1.0",
        lcStrategic="3.0", lcOvertakeRight="1.0",
        jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(
        types, "vType", id="moto_slow", vClass="motorcycle", color="255,185,35",
        length="1.6", width="0.56", minGap="0.40", tau="0.60",
        accel="10.0", decel="13.0", emergencyDecel="20.0", sigma="0.34", maxSpeed="62.0", speedFactor="normc(2.55,0.10,2.0,5.2)",
        latAlignment="right", minGapLat="0.42", maxSpeedLat="2.0",
        lcSpeedGain="1.6", lcCooperative="1.0", lcKeepRight="0.0",
        lcSublane="1.8", lcPushy="0.0", lcAssertive="1.0",
        lcStrategic="3.0", lcOvertakeRight="1.0",
        jmTimegapMinor="2.2", jmCrossingGap="3.0",
    )
    ET.SubElement(types, "vType", id="pedestrian", vClass="pedestrian", color="70,210,160", maxSpeed="3.40", width="0.44", minGap="0.25")
    ET.SubElement(types, "vType", id="ped_normal", vClass="pedestrian", color="70,210,160", maxSpeed="3.40", speedDev="0.10", width="0.44", minGap="0.25")
    ET.SubElement(types, "vType", id="ped_fast", vClass="pedestrian", color="70,210,160", maxSpeed="4.75", speedDev="0.06", width="0.44", minGap="0.24")
    ET.SubElement(types, "vType", id="ped_slow", vClass="pedestrian", color="70,210,160", maxSpeed="2.75", speedDev="0.08", width="0.44", minGap="0.28")
    ET.SubElement(types, "vType", id="ped_jaywalker", vClass="pedestrian", color="70,210,160", maxSpeed="3.55", speedDev="0.10", width="0.44", minGap="0.24", jmTimegapMinor="1.1")
    ET.SubElement(types, "vType", id="ped_rash", vClass="pedestrian", color="70,210,160", maxSpeed="3.80", speedDev="0.10", width="0.44", minGap="0.24", jmTimegapMinor="0.75")
    xml_write(ROOT / "sumo/pilot.types.rou.xml", types)
    config = ET.Element("configuration")
    for section, values in {
        "input": {"net-file": "pilot.net.xml", "route-files": "pilot.types.rou.xml"},
        "time": {"step-length": "0.2"},
        "processing": {
            "lateral-resolution": "0.64",
            "lanechange.overtake-right": "true",
            "pedestrian.model": "striping",
            "pedestrian.striping.stripe-width": "0.52",
            "pedestrian.striping.dawdling": "0.16",
            "pedestrian.striping.jamtime": "60",
            "collision.action": "warn",
            "collision.check-junctions": "true",
            "collision.mingap-factor": "0",
            "time-to-teleport": "-1",
        },
        "report": {"no-step-log": "true", "duration-log.disable": "true"},
    }.items():
        group = ET.SubElement(config, section)
        for key, value in values.items():
            ET.SubElement(group, key, value=value)
    xml_write(ROOT / "sumo/pilot.sumocfg", config)


def _edge_sort_key(edge, reverse_idx=False):
    body = edge.getID().lstrip("-")
    if "#" in body:
        idx_part, _, off_part = body.partition("#")[2].partition(".")
    else:
        idx_part, _, off_part = "0", *body.partition(".")[1:]
    return (-int(idx_part or 0) if reverse_idx else int(idx_part or 0), float(off_part or 0.0))


def _edge_base_way(edge):
    return edge.getID().split("#")[0].split(".")[0]


def _ped_enter_cost(edge):
    fn = edge.getFunction()
    if fn == "":
        cost = max(0.5, edge.getLength())
        wid = source_id(edge)
        if wid in (ALL_YELLOW_WAYS | KTX_PATHS) or edge.getID().lstrip("-").startswith("med_link_"):
            return cost * 0.85
        return cost
    if fn == "crossing":
        return max(0.5, edge.getLength())
    return 0.2


def _is_excluded_routing_crossing(edge, excluded):
    """Return True when a crossing sits strictly inside excluded campus/KTX areas, preserving perimeter sidewalk gate mouths."""
    if edge.getFunction() != "crossing":
        return False
    nid = _crossing_node_id(edge)
    if nid.startswith(("cross_", "med_")):
        return True
    incident = []
    for node in (edge.getFromNode(), edge.getToNode()):
        for candidate in list(node.getIncoming()) + list(node.getOutgoing()):
            if candidate.getFunction() == "" and (
                candidate.allows("motorcycle") or candidate.allows("passenger") or candidate.allows("pedestrian")
            ):
                incident.append(candidate)
    excluded_all = excluded | CAMPUS_CROSSING_SUPPRESS_WAYS
    return bool(incident) and all(source_id(ve) in excluded_all or ve.getID().startswith("med_") for ve in incident)


def _build_pedestrian_graph(net, excluded_ways=None):
    """Build strict SUMO walkingarea graph connected only by pedestrian edges and crossings."""
    adj = {}
    excluded = excluded_ways or set()
    for edge in net.getEdges(withInternal=True):
        fn = edge.getFunction()
        if fn not in ("", "crossing") or not edge.allows("pedestrian"):
            continue
        if excluded and (
            (fn == "" and (source_id(edge) in excluded or edge.getID().startswith("med_")))
            or (fn == "crossing" and _is_excluded_routing_crossing(edge, excluded))
        ):
            continue
        in_was = [w.getID() for w in edge.getIncoming() if w.getFunction() == "walkingarea"]
        out_was = [w.getID() for w in edge.getOutgoing() if w.getFunction() == "walkingarea"]
        base_cost = _ped_enter_cost(edge)
        if fn == "" and in_was and not out_was:
            for wa_in in in_was:
                adj.setdefault(wa_in, []).append((f"__DEAD__:{edge.getID()}", edge, base_cost))
            continue
        if not in_was or not out_was:
            continue
        rev_mult = 1.0 if fn == "crossing" else 1.02
        for wa_in in in_was:
            for wa_out in out_was:
                if wa_in == wa_out:
                    continue
                adj.setdefault(wa_in, []).append((wa_out, edge, base_cost))
                adj.setdefault(wa_out, []).append((wa_in, edge, base_cost * rev_mult))
    for wa in adj:
        adj[wa].sort(key=lambda item: (item[0], item[1].getID()))
    return adj


def _veh_shortest_path(start, end, vclass, excluded_ways=None):
    """Find shortest SUMO-valid vehicle edge path excluding specified source ways."""
    excluded = excluded_ways or set()
    if source_id(start) in excluded or source_id(end) in excluded:
        return None, float("inf")
    if start == end:
        return [start], max(0.5, start.getLength())
    start_cost = max(0.5, start.getLength())
    pq = [(start_cost, 0, start)]
    best = {start.getID(): start_cost}
    parents = {}
    counter = 0
    while pq:
        cost, _, u = heapq.heappop(pq)
        uid = u.getID()
        if cost > best.get(uid, float("inf")):
            continue
        if u == end:
            path = [u]
            while u.getID() in parents:
                u = parents[u.getID()]
                path.append(u)
            path.reverse()
            return path, cost
        for v, conns in sorted(u.getOutgoing().items(), key=lambda item: item[0].getID()):
            if v.getFunction() != "" or not v.allows(vclass) or source_id(v) in excluded:
                continue
            if not any(c.getFrom().allows(vclass) and c.getTo().allows(vclass) for c in conns):
                continue
            nc = cost + max(0.5, v.getLength())
            vid = v.getID()
            if nc < best.get(vid, float("inf")):
                best[vid] = nc
                parents[vid] = u
                counter += 1
                heapq.heappush(pq, (nc, counter, v))
    return None, float("inf")


def _ped_edge_was(edge):
    """Return sorted (in_walkingareas, out_walkingareas) IDs for a pedestrian edge."""
    in_was = sorted({w.getID() for w in edge.getIncoming() if w.getFunction() == "walkingarea"})
    out_was = sorted({w.getID() for w in edge.getOutgoing() if w.getFunction() == "walkingarea"})
    return in_was, out_was


def _ped_reconstruct(parents, end_state):
    edges = []
    cur = end_state
    while cur in parents:
        prev_state, edge = parents[cur]
        edges.append(edge)
        cur = prev_state
    edges.reverse()
    return edges


def _ped_shortest_path(net, adj, starts, goals):
    """Find a shortest SUMO walkingarea-valid path from boundary starts to boundary goals."""
    goal_entry = {}
    goal_set = set(goals)
    for g in goals:
        in_was, _ = _ped_edge_was(g)
        for wa in in_was:
            goal_entry.setdefault(wa, []).append(g)
    if not goal_entry:
        return None, float("inf")

    pq = []
    best = {}
    parents = {}
    counter = 0
    for s in starts:
        if s in goal_set:
            return [s], _ped_enter_cost(s)
        _, out_was = _ped_edge_was(s)
        s_cost = _ped_enter_cost(s)
        for wa in out_was:
            if wa not in best or s_cost < best[wa]:
                best[wa] = s_cost
                parents[wa] = (("START", s.getID()), s)
                counter += 1
                heapq.heappush(pq, (s_cost, counter, wa))

    while pq:
        cost, _, wa = heapq.heappop(pq)
        if cost > best.get(wa, float("inf")):
            continue
        if wa == "__GOAL__":
            return _ped_reconstruct(parents, "__GOAL__"), cost
        prev_edge = parents[wa][1] if wa in parents else None
        prev_base = prev_edge.getID().lstrip("-") if (prev_edge and prev_edge.getFunction() == "") else ""
        for g in goal_entry.get(wa, ()):
            if g.getID().lstrip("-") == prev_base:
                continue
            nc = cost + _ped_enter_cost(g)
            if nc < best.get("__GOAL__", float("inf")):
                best["__GOAL__"] = nc
                parents["__GOAL__"] = (wa, g)
                counter += 1
                heapq.heappush(pq, (nc, counter, "__GOAL__"))
        for nxt_wa, edge, step_cost in adj.get(wa, ()):
            if edge.getFunction() == "" and edge.getID().lstrip("-") == prev_base:
                continue
            nc = cost + step_cost
            if nc < best.get(nxt_wa, float("inf")):
                best[nxt_wa] = nc
                parents[nxt_wa] = (wa, edge)
                counter += 1
                heapq.heappush(pq, (nc, counter, nxt_wa))
    return None, float("inf")


def _ped_via_path(adj, groups, prefer_rev_start=False):
    """Find a globally connected multi-stage walkingarea path touching all waypoint groups in order."""
    if len(groups) == 1:
        e0 = next((e for e in groups[0] if e.getFunction() == ""), None)
        return [e0] if e0 else None
    group_sets = [set(g) for g in groups]
    num_stages = len(group_sets)
    pq = []
    best = {}
    parents = {}
    counter = 0

    for s in groups[0]:
        if s.getFunction() != "":
            continue
        in_was, out_was = _ped_edge_was(s)
        base_cost = _ped_enter_cost(s)
        fwd_pref = 0.5 if prefer_rev_start else 0.0
        rev_pref = 0.0 if prefer_rev_start else 0.5
        sid = s.getID()
        for wa in out_was:
            st = (wa, 1, sid)
            c = base_cost + fwd_pref
            if c < best.get(st, float("inf")):
                best[st] = c
                parents[st] = (("START", sid), s)
                counter += 1
                heapq.heappush(pq, (c, counter, st))
        for wa in in_was:
            st = (wa, 1, sid)
            c = base_cost * 1.02 + rev_pref
            if c < best.get(st, float("inf")):
                best[st] = c
                parents[st] = (("START", sid), s)
                counter += 1
                heapq.heappush(pq, (c, counter, st))

    while pq:
        cost, _, state = heapq.heappop(pq)
        if cost > best.get(state, float("inf")):
            continue
        wa, stage, last_norm_id = state
        if stage >= num_stages:
            last_edge = parents[state][1]
            if last_edge.getFunction() == "" and last_edge in group_sets[-1]:
                return _ped_reconstruct(parents, state)
        prev_edge = parents[state][1] if state in parents else None
        prev_base = prev_edge.getID().lstrip("-") if (prev_edge and prev_edge.getFunction() == "") else ""
        for nxt_wa, edge, step_cost in adj.get(wa, ()):
            fn = edge.getFunction()
            eid = edge.getID()
            if fn == "" and (eid == last_norm_id or eid.lstrip("-") == prev_base):
                continue
            nxt_stage = stage
            if nxt_stage < num_stages and edge in group_sets[nxt_stage]:
                nxt_stage += 1
            nxt_last = eid if fn == "" else last_norm_id
            nc = cost + step_cost
            nxt_state = (nxt_wa, nxt_stage, nxt_last)
            if nc < best.get(nxt_state, float("inf")):
                best[nxt_state] = nc
                parents[nxt_state] = (state, edge)
                counter += 1
                heapq.heappush(pq, (nc, counter, nxt_state))
    return None


def _safe_positions(norm_edges, subkind=""):
    start_len = norm_edges[0].getLength()
    end_len = norm_edges[-1].getLength()
    if subkind == "from_parking":
        start_pos = min(2.0, start_len * 0.25)
    else:
        start_pos = min(5.0, start_len * 0.45)
    max_start = max(start_pos, start_len - 1.5)
    if subkind == "to_parking":
        end_pos = max(0.5, end_len - 1.0)
    else:
        end_pos = min(max(0.5, end_len * 0.55), max(0.5, end_len - 2.0))
    return (
        round(min(start_pos, max(0.1, start_len - 0.1)), 3),
        round(min(max_start, max(0.1, start_len - 0.1)), 3),
        round(min(max(0.1, end_pos), max(0.1, end_len - 0.1)), 3),
    )


def route_pools(net):
    pools = {}
    ped_adj = _build_pedestrian_graph(net)
    external_ped_adj = _build_pedestrian_graph(net, excluded_ways=EXTERNAL_PED_EXCLUDED_WAYS)
    crossing_by_prefix = {}
    for edge in net.getEdges(withInternal=True):
        if edge.getFunction() == "crossing":
            nid = edge.getFromNode().getID()
            crossing_by_prefix.setdefault(nid, []).append(edge)

    def _focus_for_ways(way_ids, default="campus_core"):
        return "ktx" if (set(way_ids) & KTX_FOCUS_WAYS) else default

    for category, vclass in (("motorcycle", "motorcycle"), ("car", "passenger"), ("pedestrian", "pedestrian")):
        edges = sorted((e for e in net.getEdges() if e.getFunction() == "" and e.allows(vclass)), key=lambda e: e.getID())

        def boundary(node):
            neighbors = {e.getFromNode() for e in node.getIncoming() if e.getFunction() == ""} | {e.getToNode() for e in node.getOutgoing() if e.getFunction() == ""}
            neighbors.discard(node)
            return len(neighbors) == 1

        def way_edges(wid, ignore_sign=False):
            if wid.startswith("="):
                exact_id = wid[1:]
                base_exact = exact_id.lstrip("-")
                group = [
                    e for e in edges
                    if e.getID() == exact_id or (ignore_sign and e.getID().lstrip("-") == base_exact)
                ]
                assert group, f"No {category} exact edge for {wid}"
                return group
            clean = wid.lstrip("~")
            raw = clean.lstrip("-")
            if wid.startswith("@"):
                pref = wid[1:]
                group = [e for nid, cs in crossing_by_prefix.items() if nid.startswith(pref) for e in cs]
                assert group, f"No crossing for {wid}"
                return group
            if ignore_sign or (category == "pedestrian" and not clean.startswith("-")):
                group = [e for e in edges if source_id(e) == raw]
            else:
                group = [e for e in edges if _edge_base_way(e) == clean]
            assert group, f"No {category} edge for {wid}"
            return sorted(group, key=lambda e: _edge_sort_key(e, reverse_idx=clean.startswith("-")))

        def add_via(waypoints, allow_reverse_pairs=False, allow_revisit=False, ped_graph=None, **flags):
            if category == "pedestrian":
                groups = [way_edges(w, ignore_sign=w.startswith("~")) for w in waypoints]
                active_adj = ped_graph if ped_graph is not None else (
                    external_ped_adj if flags.get("subkind") == "external" else ped_adj
                )
                full = _ped_via_path(active_adj, groups, prefer_rev_start=waypoints[0].lstrip("~").startswith("-"))
                if not full:
                    return False
                norm = []
                for e in full:
                    if e.getFunction() == "" and (not norm or norm[-1] != e):
                        norm.append(e)
                if not norm:
                    return False
                if not allow_revisit and len(norm) != len(set(norm)):
                    return False
                crossings = []
                seen_c = set()
                for e in full:
                    if e.getFunction() == "crossing" and e.getID() not in seen_c:
                        seen_c.add(e.getID())
                        crossings.append(e.getID())
                start_pos, max_start, end_pos = _safe_positions(norm, flags.get("subkind", ""))
                routes.append({
                    "id": f"{category}_{len(routes)}",
                    "edges": [e.getID() for e in norm],
                    "crossings": crossings,
                    "startPos": start_pos,
                    "maxStartPos": max_start,
                    "endPos": end_pos,
                    **flags,
                })
                return True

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
            if not allow_revisit and len(norm) != len(set(norm)):
                return False
            signed_ways = {_edge_base_way(e) for e in norm}
            if not allow_reverse_pairs and any(w.lstrip("-") in signed_ways and f"-{w.lstrip('-')}" in signed_ways for w in signed_ways):
                return False
            start_pos, max_start, end_pos = _safe_positions(norm, flags.get("subkind", ""))
            routes.append({
                "id": f"{category}_{len(routes)}",
                "edges": [e.getID() for e in norm],
                "crossings": [e.getID() for e in full if e.getFunction() == "crossing"],
                "startPos": start_pos,
                "maxStartPos": max_start,
                "endPos": end_pos,
                **flags,
            })
            return True

        starts = [e for e in edges if e.getName() in CLIPS and boundary(e.getFromNode())]
        ends = [e for e in edges if e.getName() in CLIPS and boundary(e.getToNode())]
        routes = []
        for start in starts:
            for end in ends:
                if start != end and start.getFromNode() == end.getToNode():
                    continue
                if category == "pedestrian":
                    path, cost = _ped_shortest_path(net, external_ped_adj, [start], [end])
                    if not path:
                        path, cost = _ped_shortest_path(net, ped_adj, [start], [end])
                elif category == "motorcycle":
                    path, cost = _veh_shortest_path(start, end, vclass, excluded_ways=EXTERNAL_MOTO_EXCLUDED_WAYS)
                    if not path:
                        path, cost = net.getShortestPath(start, end, vClass=vclass, withInternal=False)
                else:
                    path, cost = net.getShortestPath(start, end, vClass=vclass, withInternal=False)
                if path and sum(e.getLength() for e in path if e.getFunction() == "") >= 150:
                    norm = []
                    for e in path:
                        if e.getFunction() == "" and (not norm or norm[-1] != e):
                            norm.append(e)
                    if not norm:
                        continue
                    sp, ms, ep = _safe_positions(norm, "external")
                    used_ways = {source_id(e) for e in norm}
                    routes.append({
                        "id": f"{category}_{len(routes)}",
                        "edges": [e.getID() for e in norm],
                        "crossings": [e.getID() for e in path if e.getFunction() == "crossing"],
                        "startPos": sp,
                        "maxStartPos": ms,
                        "endPos": ep,
                        "subkind": "external",
                        "flowDir": "external",
                        "flowRole": "external",
                        "focus": "gate_surrounding" if (used_ways & CONNECTORS) else "perimeter",
                        "weight": 1,
                    })

        # Hotspot routes through Cong Tran Dai Nghia + connectors
        for waypoints in (
            ("946030627", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("28924692", "838419183", "946030639", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("875229047", "708964308", "37370973", "946030659", "704606545", "-708533143", "-37731777", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353"),
            ("838419179", "163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030627"),
            ("838419179", "163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030639", "953227387", "702906185"),
            ("163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030627"),
            ("163843398", "953227384", "1226367640", "1231582014", "37731777", "-946030639", "953227387", "702906185"),
            ("-838419184", "-472431976", "472431975", "1231582014", "37731777", "-946030627"),
            ("1226367640", "1231582014", "37731777", "-946030627"),
            ("946030627", "-37731777", "-1231582014", "-1226367640"),
            ("1231582014", "37731777", "-946030639"),
            ("-37731777", "-1231582014", "-1226367640"),
            ("-472431976", "37731470", "37731777", "-946030627"),
            ("-472431976", "37731470", "-1231582014", "-1226367640"),
            ("1226367640", "1231582014", "-37731470", "472431976"),
            ("946030627", "-37731777", "-37731470", "472431976"),
        ):
            ok = add_via(waypoints, subkind="external", flowDir="external", flowRole="external", focus="gate_surrounding", gateHotspot=True, tdnHotspot=True, weight=4)
            if category != "pedestrian":
                assert ok, f"Failed external hotspot {category} {waypoints}"
        # Symmetric short core external routes focused directly at Cong Tran Dai Nghia (283127795)
        core_tdn_waypoints = [
            ("=1226367640#0", "1231582014", "=37731777#2"),
            ("=-37731777#2", "-1231582014", "=-1226367640#0"),
        ]
        if category != "car":
            core_tdn_waypoints.extend([
                ("=1226367640#0", "1231582014", "-37731470", "=-472431976#4"),
                ("=472431976#4", "37731470", "-1231582014", "=-1226367640#0"),
                ("=-37731777#2", "-37731470", "=-472431976#4"),
                ("=472431976#4", "37731470", "=37731777#2"),
            ])
        for waypoints in core_tdn_waypoints:
            ok = add_via(waypoints, subkind="external", flowDir="external", flowRole="external", focus="gate_surrounding", gateHotspot=True, tdnHotspot=True, weight=5)
            assert ok, f"Failed core external TDN {category} {waypoints}"
        for waypoints in (
            ("946030627", "-946030639", "38107924", "36730546", "-472431976", "709685353"),
            ("838419179", "163843398", "1231582014", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184"),
            ("163843398", "1231582014", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184"),
            ("-838419184", "-472431976", "-36730546", "-38107924", "946030639", "-37731777", "-1231582014", "163843399", "704626468", "709685353"),
            ("28924692", "702906185", "-28924719", "838419184"),
        ):
            ok = add_via(waypoints, subkind="external", flowDir="external", flowRole="external", focus="gate_surrounding", weight=1)
            if category != "pedestrian":
                assert ok, f"Failed external connector {category} {waypoints}"

        if category != "car":
            for waypoints in (
                ("28924692", "838419183", "1460717681", "28924715", "838419184"),
                ("946030627", "-946030639", "1460717681", "28924715", "28924719", "702906185"),
                ("-838419184", "-28924715", "-1460717681", "946030639", "-37731777", "-1231582014", "-472431975", "-472431976", "709685353"),
                ("163843398", "953227384", "1226367640", "-472431975", "472431976", "838419184"),
            ):
                ok = add_via(waypoints, subkind="external", flowDir="external", flowRole="external", focus="gate_surrounding", weight=1)
                if category != "pedestrian":
                    assert ok, f"Failed external street {category} {waypoints}"

        if category == "motorcycle":

            # Main divided corridor + internal blue spines (excluding 1217463137 which is ped-only)
            for start_id, end_id, required in (("856290137", "856290141", {"856290139", "856290143", "1196399803"}), ("856290141", "856290140", {"856290142", "856290139"})):
                starts_for_id = [s for s in edges if source_id(s) == start_id and s.getID().startswith("-") == (start_id == "856290141")]
                starts_for_id = [s for s in starts_for_id if s.getLength() >= 4] or starts_for_id
                ends_for_id = [e for e in edges if source_id(e) == end_id and not e.getID().startswith("-")]
                ends_for_id = [e for e in ends_for_id if e.getLength() >= 4] or ends_for_id
                candidates = []
                for start in starts_for_id:
                    for end in ends_for_id:
                        path, distance = net.getShortestPath(start, end, vClass=vclass)
                        if path and required <= {source_id(e) for e in path}:
                            candidates.append((distance, path))
                assert candidates, f"No motorcycle campus trip {start_id}->{end_id}"
                _, path = max(candidates, key=lambda item: item[0])
                norm = [e for e in path if e.getFunction() == ""]
                sp, ms, ep = _safe_positions(norm, "campus_transit")
                routes.append({
                    "id": f"motorcycle_{len(routes)}",
                    "edges": [e.getID() for e in norm],
                    "crossings": [e.getID() for e in path if e.getFunction() == "crossing"],
                    "startPos": sp,
                    "maxStartPos": ms,
                    "endPos": ep,
                    "subkind": "campus_transit",
                    "flowDir": "two_way",
                    "flowRole": "campus_transit",
                    "focus": "campus_core",
                    "campusOnly": True,
                    "gateHotspot": True,
                    "weight": 5,
                })

            moto_campus_transits = (
                # Outbound (campus -> perimeter)
                ("outbound", "campus_core", ("856290140", "37731777", "-946030627")),
                ("outbound", "campus_core", ("856290140", "37731777", "-946030639", "38107924", "36730546", "-472431976", "709685353")),
                ("outbound", "campus_core", ("856290140", "-1231582014", "-472431975", "-472431976", "709685353")),
                ("outbound", "campus_core", ("-856290139", "856290140", "37731777", "-946030639", "953227387", "702906185")),
                ("outbound", "campus_core", ("856290142", "-856290139", "856290140", "37731777", "-946030627")),
                ("outbound", "campus_core", ("856290142", "-856290139", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("outbound", "campus_core", ("-856290141", "856290142", "-856290139", "856290140", "37731777", "-946030627")),
                ("outbound", "campus_core", ("36730545", "856290140", "37731777", "-946030627")),
                ("outbound", "campus_core", ("36730545", "856290140", "37731777", "-946030639", "38107924", "36730546", "472431976", "838419184")),
                ("outbound", "campus_core", ("36730545", "856290140", "-1231582014", "-472431975", "472431976", "838419184")),
                ("outbound", "campus_core", ("905363915", "179997645", "704626470", "704626468", "709685353")),
                ("outbound", "campus_core", ("905363915", "-856290146", "704626470", "704626468", "709685353")),
                ("outbound", "campus_core", ("856290143", "1196399803", "856290141", "838425491", "962177672", "711379743", "711379742", "37370971", "708964307")),
                # Inbound (perimeter -> campus)
                ("inbound", "campus_core", ("1231582014", "856290137", "856290139", "856290143", "1196399803", "856290141")),
                ("inbound", "campus_core", ("946030627", "-37731777", "856290137", "856290139", "856290143", "1196399803", "856290141")),
                ("inbound", "campus_core", ("1231582014", "856290137", "-36730545")),
                ("inbound", "campus_core", ("838425491", "704626470", "-179997645", "905363915")),
                ("inbound", "campus_core", ("838425491", "704626470", "856290146", "905363915")),
                ("inbound", "campus_core", ("37370973", "838425491", "-856290141", "856290142", "-856290139", "856290140")),
                ("inbound", "campus_core", ("-838419184", "-472431976", "37731470", "856290137", "856290139", "856290143")),
                ("inbound", "campus_core", ("163843398", "953227384", "1226367640", "1231582014", "856290137", "-36730545")),
                ("inbound", "campus_core", ("838419179", "813363002", "704626470", "856290146", "905363915", "-856290141", "856290142")),
                # Internal / Gate-surrounding two-way circulation
                ("two_way", "campus_core", ("856290137", "-36730545")),
                ("two_way", "gate_surrounding", ("-1460717681", "946030639", "-946030627")),
                ("two_way", "gate_surrounding", ("28924715", "838419184")),
                # Short approaches converging at Cong Tran Dai Nghia (283127795)
                ("inbound", "campus_core", ("1231582014", "856290137", "856290139")),
                ("inbound", "campus_core", ("-37731777", "856290137", "856290139")),
                ("inbound", "campus_core", ("37731470", "856290137", "-36730545")),
                ("outbound", "campus_core", ("856290140", "37731777")),
                ("outbound", "campus_core", ("856290140", "-1231582014")),
                ("outbound", "campus_core", ("856290140", "-37731470", "472431976")),
                ("two_way", "campus_core", ("37731470", "856290137", "-36730545")),
                # Symmetric core-zone campus_transit pairs focused strictly on Cổng TĐN & ĐHBK
                ("inbound", "campus_core", ("=1226367640#0", "1231582014", "856290137", "856290139")),
                ("outbound", "campus_core", ("856290140", "-1231582014", "=-1226367640#0")),
                ("inbound", "campus_core", ("=1226367640#0", "1231582014", "856290137", "856290139", "856290143", "1196399803", "856290141")),
                ("outbound", "campus_core", ("-856290141", "856290142", "-856290139", "856290140", "-1231582014", "=-1226367640#0")),
                ("inbound", "campus_core", ("=-37731777#2", "856290137", "856290139")),
                ("outbound", "campus_core", ("856290140", "=37731777#2")),
                ("inbound", "campus_core", ("=-37731777#2", "856290137", "856290139", "856290143", "1196399803", "856290141")),
                ("outbound", "campus_core", ("-856290141", "856290142", "-856290139", "856290140", "=37731777#2")),
                ("inbound", "campus_core", ("=472431976#4", "37731470", "856290137", "856290139")),
                ("outbound", "campus_core", ("856290140", "-37731470", "=-472431976#4")),
                ("inbound", "campus_core", ("=472431976#4", "37731470", "856290137", "-36730545")),
                ("outbound", "campus_core", ("36730545", "856290140", "-37731470", "=-472431976#4")),
                # Short near-gate exit points right inside Cong TDN + Parabol outbound relief to prevent pileups
                ("inbound", "campus_core", ("=1226367640#0", "1231582014", "856290137", "-36730545")),
                ("inbound", "campus_core", ("=-37731777#2", "856290137", "-36730545")),
                ("inbound", "campus_core", ("=1226367640#0", "1231582014", "=856290137#1")),
                ("inbound", "campus_core", ("=-37731777#2", "=856290137#1")),
                ("inbound", "campus_core", ("=472431976#4", "37731470", "=856290137#1")),
                ("outbound", "campus_core", ("36730545", "856290139", "856290143", "1196399803", "=856290141#1")),
                ("outbound", "campus_core", ("856290139", "856290143", "1196399803", "=856290141#1")),
            )
            for flow_dir, focus, waypoints in moto_campus_transits:
                assert add_via(waypoints, subkind="campus_transit", flowDir=flow_dir, flowRole="campus_transit", focus=focus, campusOnly=True, gateHotspot=True, weight=5), f"Failed moto campus transit {waypoints}"

            # North D5 stub loop (1217463138 -> 1217463139) with turnaround
            for waypoints in (
                ("-179997645", "-905363915", "1217463138", "1217463139", "905363915", "856290141"),
                ("838425491", "704626470", "856290146", "-905363915", "1217463138", "1217463139", "905363915", "179997645"),
                ("-905363915", "1217463138", "1217463139", "905363915", "856290141"),
            ):
                assert add_via(waypoints, allow_reverse_pairs=True, subkind="campus_transit", flowDir="two_way", flowRole="campus_transit", focus="campus_core", campusOnly=True, gateHotspot=True, weight=4), f"Failed 1217463138 loop {waypoints}"

            # 6 Parking Clusters: to_parking (despawn, inbound) and from_parking (spawn, outbound)
            parking_moto_routes = (
                # D4_6_8 (9990000001)
                ("D4_6_8", "to_parking", 7, ("37370973", "838425491", "-856290141", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "to_parking", 7, ("838425491", "704626470", "856290146", "905363915", "-856290141", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "to_parking", 7, ("838419179", "813363002", "704626470", "-179997645", "905363915", "-856290141", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "to_parking", 7, ("28924692", "838419183", "946030639", "708533143", "704606544", "838419185", "838425490", "838425491", "-856290141", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "37731777", "-946030627")),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "-37731470", "472431976", "838419184")),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "37731777", "708533143", "704606544", "838419185")),
                # D7_9 (1106598504)
                ("D7_9", "to_parking", 7, ("946030627", "-37731777", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "to_parking", 7, ("163843398", "953227384", "1226367640", "1231582014", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "to_parking", 7, ("-838419184", "-472431976", "37731470", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "to_parking", 7, ("37370973", "838425491", "-856290141", "856290142", "-856290139", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "37731777", "-946030627")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "-1231582014", "-472431975", "472431976", "838419184")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290139", "856290143", "1196399803", "856290141", "838425491", "962177672", "711379743", "711379742", "37370971", "708964307")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                # D3_5 (1196399806, 1445974102, -1206943184, -1206943185 + aisles; full perimeter OD)
                ("D3_5", "to_parking", 6, ("946030627", "-37731777", "856290137", "856290140", "1106598528", "1196399806")),
                ("D3_5", "to_parking", 6, ("163843398", "953227384", "1226367640", "1231582014", "856290137", "856290140", "1106598528", "1445974103", "1445974101", "1445974102")),
                ("D3_5", "to_parking", 6, ("37370973", "838425491", "-856290141", "856290142", "-856290139", "856290140", "1106598528", "-1206943188", "-1206943187", "-1206943184")),
                ("D3_5", "to_parking", 6, ("-838419184", "-472431976", "37731470", "856290137", "856290140", "1106598528", "-1206943189", "-1206943186", "-1206943185")),
                ("D3_5", "to_parking", 6, ("838419179", "813363002", "704626470", "856290146", "905363915", "-856290141", "856290142", "-856290139", "856290140", "1106598528", "1196399806")),
                ("D3_5", "from_parking", 6, ("-1196399806", "-1106598528", "856290140", "37731777", "-946030627")),
                ("D3_5", "from_parking", 6, ("-1445974102", "-1445974101", "-1445974103", "-1196399806", "-1106598528", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("D3_5", "from_parking", 6, ("1206943184", "1206943187", "1206943188", "-1106598528", "856290140", "-37731470", "472431976", "838419184")),
                ("D3_5", "from_parking", 6, ("1206943185", "1206943186", "1206943189", "-1106598528", "856290140", "856290137", "856290139", "856290143", "1196399803", "856290141", "838425491", "962177672", "711379743", "711379742", "37370971", "708964307")),
                ("D3_5", "from_parking", 6, ("-1196399806", "-1106598528", "856290140", "37731777", "708533143", "704606544", "838419185")),
                # B1 (596802417 -> 9990000002)
                ("B1", "to_parking", 7, ("946030627", "-37731777", "-37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "to_parking", 7, ("37370973", "838425491", "-856290141", "856290142", "-856290139", "856290140", "-37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "to_parking", 7, ("163843398", "953227384", "1226367640", "-472431975", "37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "to_parking", 7, ("-838419184", "-472431976", "37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "37731470", "37731777", "-946030627")),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "-37731470", "-472431976", "838419182", "704626467", "709685353")),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "-37731470", "472431976", "838419184")),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "37731470", "856290137", "856290139", "856290143", "1196399803", "856290141", "838425491", "962177672", "711379743", "711379742", "37370971", "708964307")),
                # B13 (708550654)
                ("B13", "to_parking", 7, ("946030627", "-946030639", "38107924", "36730546", "708550654")),
                ("B13", "to_parking", 7, ("163843398", "953227384", "1226367640", "1231582014", "-37731470", "596802431", "897520484", "708550654")),
                ("B13", "to_parking", 7, ("-838419184", "-472431976", "708550654")),
                ("B13", "to_parking", 7, ("838419179", "813363002", "704626470", "947077277", "704626468", "838419181", "472431976", "708550654")),
                ("B13", "from_parking", 7, ("-708550654", "-472431976", "472431975", "1231582014", "37731777", "-946030627")),
                ("B13", "from_parking", 7, ("-708550654", "472431976", "838419184")),
                ("B13", "from_parking", 7, ("-708550654", "-472431976", "838419182", "704626467", "709685353")),
                ("B13", "from_parking", 7, ("-708550654", "-897520484", "-596802431", "37731470", "856290137", "856290139", "856290143", "1196399803", "856290141", "838425491", "962177672", "708964307")),
                # B6 (KTX_GARAGE_EAST / KTX_GARAGE_WEST; balanced weight=4 across 17 routes)
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "37731777", "-946030627")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_EAST}", "-596802431", "-37731470", "838419184")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_EAST}", "-596802431", "897520484", "838419184")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_EAST}", "-596802431", "-1222990805")),
                ("B6", "to_parking", 4, ("946030627", "-37731777", "-37731470", "596802431", KTX_GARAGE_EAST)),
                ("B6", "to_parking", 4, ("163843398", "953227384", "1226367640", "1231582014", "-37731470", "596802431", KTX_GARAGE_EAST)),
                ("B6", "to_parking", 4, ("-838419184", "37731470", "596802431", KTX_GARAGE_EAST)),
                ("B6", "to_parking", 4, ("-838419184", "-897520484", "596802431", KTX_GARAGE_EAST)),
                ("B6", "to_parking", 4, ("1222990805", "596802431", KTX_GARAGE_EAST)),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_WEST}", "1231582014", "37731777", "-946030627")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_WEST}", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_WEST}", "838419184")),
                ("B6", "from_parking", 4, (f"-{KTX_GARAGE_WEST}", "709685353")),
                ("B6", "to_parking", 4, ("-838419184", KTX_GARAGE_WEST)),
                ("B6", "to_parking", 4, ("946030627", "-37731777", "-1231582014", KTX_GARAGE_WEST)),
                ("B6", "to_parking", 4, ("163843398", "953227384", "1226367640", KTX_GARAGE_WEST)),
                # Symmetric core-zone parking OD (strictly inside TĐN–HUST–KTX)
                ("D4_6_8", "to_parking", 7, ("=1226367640#0", "1231582014", "856290137", "856290139", "856290143", "1196399803", "=856290141#0", "-905363915", "1217463138", "1217463139", "905363915", "=-856290141#0", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "-1231582014", "=-1226367640#0")),
                ("D4_6_8", "to_parking", 7, ("=-37731777#2", "856290137", "856290139", "856290143", "1196399803", "=856290141#0", "-905363915", "1217463138", "1217463139", "905363915", "=-856290141#0", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "=37731777#2")),
                ("D4_6_8", "to_parking", 7, ("=472431976#4", "37731470", "856290137", "856290139", "856290143", "1196399803", "=856290141#0", "-905363915", "1217463138", "1217463139", "905363915", "=-856290141#0", "856290142", "-183423974", SYNTH_D468_PARK)),
                ("D4_6_8", "from_parking", 7, (f"-{SYNTH_D468_PARK}", "183423974", "856290142", "-856290139", "856290140", "-37731470", "=-472431976#4")),
                ("D7_9", "to_parking", 7, ("=1226367640#0", "1231582014", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "-1231582014", "=-1226367640#0")),
                ("D7_9", "to_parking", 7, ("=-37731777#2", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "=37731777#2")),
                ("D7_9", "to_parking", 7, ("=472431976#4", "37731470", "856290137", "-36730545", "-1106598502", "1106598504")),
                ("D7_9", "from_parking", 7, ("-1106598504", "1106598502", "36730545", "856290140", "-37731470", "=-472431976#4")),
                ("D3_5", "to_parking", 6, ("=1226367640#0", "1231582014", "856290137", "856290140", "1106598528", "1196399806")),
                ("D3_5", "from_parking", 6, ("-1196399806", "-1106598528", "856290140", "-1231582014", "=-1226367640#0")),
                ("D3_5", "to_parking", 6, ("=-37731777#2", "856290137", "856290140", "1106598528", "1196399806")),
                ("D3_5", "from_parking", 6, ("-1196399806", "-1106598528", "856290140", "=37731777#2")),
                ("D3_5", "to_parking", 6, ("=472431976#4", "37731470", "856290137", "856290140", "1106598528", "1196399806")),
                ("D3_5", "from_parking", 6, ("-1196399806", "-1106598528", "856290140", "-37731470", "=-472431976#4")),
                ("B1", "to_parking", 7, ("=1226367640#0", "1231582014", "-37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "37731470", "-1231582014", "=-1226367640#0")),
                ("B1", "to_parking", 7, ("=-37731777#2", "-37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "37731470", "=37731777#2")),
                ("B1", "to_parking", 7, ("=472431976#4", "37731470", "596802417", SYNTH_B1_SPUR)),
                ("B1", "from_parking", 7, (f"-{SYNTH_B1_SPUR}", "-596802417", "-37731470", "=-472431976#4")),
                ("B13", "to_parking", 7, ("=1226367640#0", "1231582014", "-37731470", "596802431", "897520484", "708550654")),
                ("B13", "from_parking", 7, ("-708550654", "-897520484", "-596802431", "37731470", "-1231582014", "=-1226367640#0")),
                ("B13", "to_parking", 7, ("=-37731777#2", "-37731470", "596802431", "897520484", "708550654")),
                ("B13", "from_parking", 7, ("-708550654", "-897520484", "-596802431", "37731470", "=37731777#2")),
                ("B13", "to_parking", 7, ("=472431976#2", "708550654")),
                ("B13", "from_parking", 7, ("-708550654", "=-472431976#2")),
                ("B6", "to_parking", 5, ("=1226367640#0", "1231582014", "-37731470", "596802431", KTX_GARAGE_EAST)),
                ("B6", "from_parking", 5, (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "-1231582014", "=-1226367640#0")),
                ("B6", "to_parking", 5, ("=-37731777#2", "-37731470", "596802431", KTX_GARAGE_EAST)),
                ("B6", "from_parking", 5, (f"-{KTX_GARAGE_EAST}", "-596802431", "37731470", "=37731777#2")),
                ("B6", "to_parking", 5, ("=472431976#2", "-897520484", "596802431", KTX_GARAGE_EAST)),
                ("B6", "from_parking", 5, (f"-{KTX_GARAGE_EAST}", "-596802431", "897520484", "=-472431976#2")),
                ("B6", "to_parking", 5, ("=1226367640#0", "-472431975", KTX_GARAGE_WEST)),
                ("B6", "from_parking", 5, (f"-{KTX_GARAGE_WEST}", "472431975", "=-1226367640#0")),
                # C7 underground garage (1208525181): perimeter + core-zone OD
                ("C7", "to_parking", 8, ("946030627", "-37731777", "856290137", C7_PARKING_WAY)),
                ("C7", "to_parking", 8, ("163843398", "953227384", "1226367640", "1231582014", "856290137", C7_PARKING_WAY)),
                ("C7", "to_parking", 8, ("-838419184", "-472431976", "37731470", "856290137", C7_PARKING_WAY)),
                ("C7", "to_parking", 8, ("28924692", "838419183", "946030639", "-37731777", "856290137", C7_PARKING_WAY)),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "37731777", "-946030627")),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "-37731470", "472431976", "838419184")),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290139", "856290143", "1196399803", "856290141", "838425491", "962177672", "711379743", "711379742", "37370971", "708964307")),
                ("C7", "to_parking", 8, ("=1226367640#0", "1231582014", "856290137", C7_PARKING_WAY)),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "-1231582014", "=-1226367640#0")),
                ("C7", "to_parking", 8, ("=-37731777#2", "856290137", C7_PARKING_WAY)),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "=37731777#2")),
                ("C7", "to_parking", 8, ("=472431976#4", "37731470", "856290137", C7_PARKING_WAY)),
                ("C7", "from_parking", 8, (f"-{C7_PARKING_WAY}", "856290137", "856290140", "-37731470", "=-472431976#4")),
                # D7_9 core approach from west/Parabol corridor
                ("D7_9", "to_parking", 7, ("=-856290141#0", "856290142", "-856290139", "-36730545", "-1106598502", "1106598504")),
                # D3_5 core wrong-way shortcuts directly from Cong TDN into D3-D5 parking
                ("D3_5", "to_parking", 6, ("=1226367640#0", "1231582014", SYNTH_TDN_WRONGWAY_D3, "1106598528", "1196399806")),
                ("D3_5", "to_parking", 6, ("=-37731777#2", SYNTH_TDN_WRONGWAY_D3, "1106598528", "1445974103", "1445974101", "1445974102")),
                ("D3_5", "to_parking", 6, ("=472431976#4", "37731470", SYNTH_TDN_WRONGWAY_D3, "1106598528", "-1206943188", "-1206943187", "-1206943184")),
                # D3_5 core approach from west/Parabol corridor
                ("D3_5", "to_parking", 6, ("=-856290141#0", "856290142", "-856290139", "856290140", "1106598528", "1196399806")),
            )
            for pid, subkind, weight, waypoints in parking_moto_routes:
                allow_loop = any(w in waypoints for w in ("1206943184", "1206943185", "-1445974102", "1217463138"))
                extra_flags = {"wrongWay": True} if SYNTH_TDN_WRONGWAY_D3 in waypoints else {}
                assert add_via(
                    waypoints,
                    allow_reverse_pairs=allow_loop,
                    allow_revisit=False,
                    subkind=subkind,
                    flowDir="inbound" if subkind == "to_parking" else "outbound",
                    flowRole=subkind,
                    focus="ktx" if pid in {"B6", "B13"} else "campus_core",
                    parkingId=pid,
                    campusOnly=True,
                    gateHotspot=True,
                    weight=weight,
                    **extra_flags,
                ), f"Failed parking {pid} {subkind} route {waypoints}"

            # Through-KTX courtyard (non-parking)
            for flow_dir, waypoints in (
                ("two_way", ("946030627", "-37731777", "-37731470", "596802431", "897520484", "838419184")),
                ("two_way", ("-838419184", "-897520484", "37731470", "37731777", "-946030627")),
                ("inbound", ("946030627", "-37731777", "-37731470", "596802431", "-1222990805")),
                ("outbound", ("1222990805", "37731470", "37731777", "-946030627")),
                ("inbound", ("-838419184", "-897520484", "-1222990805")),
                ("outbound", ("1222990805", "897520484", "838419184")),
                ("inbound", ("163843398", "953227384", "1226367640", "1231582014", "-37731470", "596802431", "-1222990805")),
                ("outbound", ("1222990805", "-596802431", "37731470", "-1231582014", "-1226367640", "-953227384", "163843399", "704626468", "709685353")),
                # Core-zone symmetric KTX <-> Cong TDN & TQB/B13 pairs
                ("inbound", ("=1226367640#0", "1231582014", "-37731470", "596802431", "-1222990805")),
                ("outbound", ("1222990805", "-596802431", "37731470", "-1231582014", "=-1226367640#0")),
                ("inbound", ("=-37731777#2", "-37731470", "596802431", "-1222990805")),
                ("outbound", ("1222990805", "-596802431", "37731470", "=37731777#2")),
                ("inbound", ("=472431976#2", "-897520484", "-1222990805")),
                ("outbound", ("1222990805", "897520484", "=-472431976#2")),
                ("inbound", ("1222990805", "-596802431", "37731470", "856290137", "856290139")),
                ("outbound", ("856290140", "-37731470", "596802431", "-1222990805")),
                ("inbound", ("=472431976#2", "-897520484", "-596802431", "37731470", "856290137", "856290139")),
                ("outbound", ("856290140", "-37731470", "596802431", "897520484", "=-472431976#2")),
                ("two_way", ("=-37731777#2", "-37731470", "596802431", "897520484", "=-472431976#2")),
                ("two_way", ("=472431976#2", "-897520484", "-596802431", "37731470", "=37731777#2")),
            ):
                assert add_via(
                    waypoints,
                    subkind="campus_transit",
                    flowDir=flow_dir,
                    flowRole="campus_transit",
                    focus="ktx",
                    campusOnly=True,
                    gateHotspot=True,
                    weight=4,
                ), f"Failed KTX transit route {waypoints}"

            covered_ways = {source_id_str(e) for r in routes for e in r["edges"]}
            signed_ktx = {e.split("#")[0].split(".")[0] for r in routes for e in r["edges"]}
            missing_ktx_dirs = {f"{sign}{wid}" for wid in KTX_PATHS for sign in ("", "-")} - signed_ktx
            assert not missing_ktx_dirs, f"Missing motorcycle KTX bidirectional coverage: {sorted(missing_ktx_dirs)}"
            expected_moto = CONNECTORS | CAMPUS_VEHICLE_SPINES | KTX_PATHS | (HUST_CORRIDOR - {"1196399802"}) | CAMPUS_BLUE_ROADS | SYNTHETIC_BLUE_WAYS
            missing = expected_moto - covered_ways
            assert not missing, f"Missing motorcycle coverage: {sorted(missing)}"

        elif category == "pedestrian":
            # 1. KTX <-> Lecture Halls (ktx_to_campus inbound vs campus_to_ktx outbound)
            ktx_hall_pairs = (
                ("1222990805", "596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766"),
                ("1222990805", "596802431", "37731470", "856290137", "1217463137"),
                ("1222990805", "596802431", "37731470", "856290137", "1217463137", "1197061361"),
                ("1222990805", "596802431", "37731470", "9990000007", "1106598510", "596802417"),
                ("1222990805", "897520484", "~472431976", "37731470", "9990000007", "1106598510", "1206838360", "1206838359", "1106598524", "1196399766", "1206423371", "1196399767", "1206423374", "596802481", "787639813"),
                ("596802431", "37731470", "856290137", "856290140", "1206423374", "596802481", "787639813"),
                ("596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766", "1206423371", "1196399767", "596802481", "596802413", "1106598503", "1106598505"),
                ("897520484", "~472431976", "37731470", "856290137", "1217463137"),
                ("897520484", "~472431976", "37731470", "9990000007", "1106598510", "596802417"),
                (KTX_GARAGE_EAST, "596802431", "37731470", "856290137", "1217463137", "1197061361"),
                (KTX_GARAGE_EAST, "596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766"),
                (KTX_GARAGE_WEST, "~472431975", "~1231582014", "856290137", "1217463137"),
                (KTX_GARAGE_WEST, "~472431975", "~1231582014", "856290137", "1206423371", "1196399767", "1206423374", "787639813"),
                ("708550654", "897520484", "596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766"),
                ("708550654", "~472431976", "37731470", "856290137", "1217463137", "1197061361"),
                ("708550654", "~472431976", "37731470", "9990000007", "1106598510", "596802417"),
            )
            for seq in ktx_hall_pairs:
                assert add_via(seq, subkind="campus_walk", flowDir="inbound", flowRole="ktx_to_campus", focus="ktx", campusOnly=True, gateHotspot=True, weight=8), f"Failed ktx_to_campus {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_walk", flowDir="outbound", flowRole="campus_to_ktx", focus="ktx", campusOnly=True, gateHotspot=True, weight=8), f"Failed campus_to_ktx {seq}"

            # 2. 6 Parking Clusters <-> Lecture Halls (parking_to_hall inbound vs hall_to_parking outbound)
            parking_hall_pairs = (
                ("D4_6_8", (SYNTH_D468_PARK, "183423974", "1206423369", "1207215781", "1207215782", "787639813")),
                ("D4_6_8", (SYNTH_D468_PARK, "183423974", "1206423369", "1207215781", "856290142", "1206532587", "1196399756", "1196399742", "1207074263", "1207074264", "1197061361")),
                ("D4_6_8", (SYNTH_D468_PARK, "183423974", "1206423369", "1207215781", "1207215782", "1206423374", "1196399767", "1206423371", "1196399766")),
                ("D7_9", ("1106598504", "1106598505", "1106598503", "1445974105", "1207503723", "596802413", "787639813")),
                ("D7_9", ("1106598504", "1106598503", "1445974105", "596802481", "1206423374", "1196399767", "1206423371", "1196399766", "1217463137")),
                ("D7_9", ("1106598504", "1106598502", "36730545", "1217463137", "1197061361")),
                ("D3_5", ("1196399806", "1106598528", "1206838359", "1106598524", "1196399766", "1217463137")),
                ("D3_5", ("1196399806", "9990000004", "1106598524", "1196399766", "1206423371", "1196399767", "1206423374", "596802481", "787639813")),
                ("D3_5", ("1196399806", "9990000004", "1106598512", "9990000006", "1106598510", "596802417")),
                ("B1", (SYNTH_B1_SPUR, "596802417", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766")),
                ("B1", (SYNTH_B1_SPUR, "596802417", "1106598510", "1206838360", "1206838359", "1106598524", "1196399766", "1217463137", "1197061361")),
                ("B1", (SYNTH_B1_SPUR, "596802417", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766", "1206423371", "1196399767", "1206423374", "596802481", "787639813")),
                ("B6", (KTX_GARAGE_EAST, "596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766")),
                ("B6", (KTX_GARAGE_EAST, "596802431", "37731470", "856290137", "1217463137")),
                ("B6", (KTX_GARAGE_WEST, "~472431975", "~1231582014", "856290137", "1217463137", "1197061361")),
                ("B13", ("708550654", "897520484", "596802431", "37731470", "9990000007", "1106598510", "596802417")),
                ("B13", ("708550654", "~472431976", "37731470", "856290137", "1217463137")),
                # C7 garage <-> C7 / D3 / Library TQB / D7-D9
                ("C7", (C7_PARKING_WAY, "856290137", "1217463137", "1206943178", "1206943175")),
                ("C7", (C7_PARKING_WAY, "856290137", "1196399766", "1106598524")),
                ("C7", (C7_PARKING_WAY, "856290137", "1196399766", "1206423371", "1196399767", "1206423374", "596802481", "787639813")),
                ("C7", (C7_PARKING_WAY, "856290137", "36730545", "1106598503", "1106598505")),
                # Direct D3_5 & D7_9 <-> D3, D9, Library TQB, C7
                ("D3_5", ("1196399806", "1106598528", "1206838359", "1106598524")),
                ("D3_5", ("1196399806", "1106598528", "1206838359", "1106598524", "1196399766", "1217463137", "1206943178", "1206943175")),
                ("D3_5", ("1196399806", "9990000004", "1106598524", "1196399766", "1206423371")),
                ("D7_9", ("1106598504", "1106598502", "36730545", "1106598524")),
                ("D7_9", ("1106598504", "1106598502", "36730545", "1217463137", "1206943178", "1206943175")),
                # Direct 3-direction approaches into Thư viện Tạ Quang Bửu main entrance (1207082388)
                ("D3_5", ("1196399806", "9990000004", "1106598524", "1196399766", "1206423371", "1207082387", "1207082388")),
                ("D3_5", ("1196399806", "1106598528", "1206838359", "1106598524", "1196399766", "1206423371", "1206423373", "1207082388")),
                ("D7_9", ("1106598504", "1106598502", "36730545", "1196399766", "1206423371", "1207082387", "1207082388")),
                ("C7", (C7_PARKING_WAY, "856290137", "1196399766", "1206423371", "1207082387", "1207082388")),
                ("C7", (C7_PARKING_WAY, "856290137", "1196399766", "1206423371", "1206423373", "1207082388")),
                ("C7", (C7_PARKING_WAY, "856290137", "856290139", "596802483", "1196399767", "1206423371", "1206423372", "1207082388")),
                ("D4_6_8", (SYNTH_D468_PARK, "183423974", "1206423369", "1207215781", "1206423374", "1196399767", "1206423371", "1206423372", "1207082388")),
            )
            for pid, seq in parking_hall_pairs:
                focus = "ktx" if pid in {"B6", "B13"} else "campus_core"
                assert add_via(seq, subkind="campus_walk", flowDir="inbound", flowRole="parking_to_hall", focus=focus, parkingId=pid, campusOnly=True, weight=7), f"Failed parking_to_hall {pid} {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_walk", flowDir="outbound", flowRole="hall_to_parking", focus=focus, parkingId=pid, campusOnly=True, weight=7), f"Failed hall_to_parking {pid} {seq}"

            # 3. Perimeter Gates / Sidewalks <-> Campus & KTX (gate_to_campus inbound vs campus_to_gate outbound)
            gate_campus_pairs = (
                # Cổng Parabol (Giải Phóng)
                ("~838425491", "856290141", "856290142", "1206532587", "1196399756", "1196399742", "1207074263", "1207074264", "1197061361"),
                ("~838425491", "9990000005", "1206423369", "1207215781", "1207215782", "787639813"),
                ("~37370973", "~838425491", "9990000005", "1206423369", "183423974", "9990000003", "1207503723", "1445974105", "1106598503", "1106598505"),
                # Cổng Trần Đại Nghĩa
                ("~37731777", "856290137", "1217463137"),
                ("~37731777", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766"),
                ("~1231582014", "37731470", "596802431", "1222990805"),
                ("~1231582014", "~472431975", KTX_GARAGE_WEST),
                ("~37731777", "37731470", "596802431"),
                ("~1231582014", "856290137", "1217463137"),
                ("~37731777", "~1231582014", "856290137"),
                # Cổng số 1 & C7-C9 Đại Cồ Việt
                ("~704626470", "179997645", "905363915", "1217463138", "1217463137"),
                ("~704626470", "856290146", "905363915", "1217463138", "1197061361"),
                ("~704626468", "838419181", "~472431976", "897520484", "1222990805"),
                ("~838419180", "~953227384", "~1231582014", "37731470", "596802431", "1222990805"),
                # Phố Tạ Quang Bửu (B1, KTX, B13, TQB South)
                ("~472431976", "37731470", "9990000007", "1106598510", "596802417"),
                ("~472431976", "897520484", "1222990805"),
                ("838419181", "~472431976", "708550654"),
                ("~838419184", "~472431976", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598524", "1196399766"),
                # Core-zone pinned approaches around Cổng Trần Đại Nghĩa & TQB/KTX
                ("=1226367640#0", "1231582014", "856290137", "1217463137"),
                ("=1226367640#0", "1231582014", "37731470", "9990000007", "1106598510", "596802417"),
                ("=-37731777#2", "856290137", "1217463137", "1197061361"),
                ("=-37731777#2", "37731470", "596802431", "1222990805"),
                ("=472431976#4", "37731470", "856290137", "1217463137"),
                ("=472431976#4", "897520484", "1222990805"),
                ("=472431976#2", "708550654"),
                # Short near-gate pedestrian pairs (80-160m) so students despawn promptly after entering/exiting Cong TDN
                ("=1231582014#0", "856290137", "=1217463137#0"),
                ("=-37731777#2", "856290137", "=1217463137#0"),
                ("=37731470#4", "856290137", "=1217463137#0"),
                ("=1231582014#0", "856290137", "1206838359"),
                ("=-37731777#2", "856290137", "1206838359"),
                ("=37731470#4", "856290137", "1206838359"),
                # Direct Cong TDN -> D3, D9, Library TQB, C7 lecture hall morning rush routes
                ("=1231582014#0", "856290137", "1206838359", "1106598524"),
                ("=-37731777#2", "856290137", "1206838359", "1106598524"),
                ("=37731470#4", "856290137", "1206838359", "1106598524"),
                ("=1231582014#0", "856290137", "1217463137", "1206943178", "1206943175"),
                ("=-37731777#2", "856290137", "1217463137", "1206943178", "1206943175"),
                ("=37731470#4", "856290137", "1217463137", "1206943178", "1206943175"),
                ("=1231582014#0", "856290137", "1196399766", "1206423371", "1196399767", "787639813"),
                ("=-37731777#2", "856290137", "1196399766", "1206423371", "1196399767", "787639813"),
                ("=37731470#4", "856290137", "1196399766", "1206423371", "1196399767", "787639813"),
                ("=1231582014#0", "856290137", "36730545", "1106598503", "1106598505"),
                ("=-37731777#2", "856290137", "36730545", "1106598503", "1106598505"),
                ("=37731470#4", "856290137", "36730545", "1106598503", "1106598505"),
                # Direct Cong TDN -> Thư viện Tạ Quang Bửu main entrance (1207082388) from all 3 directions
                ("=1231582014#0", "856290137", "1196399766", "1206423371", "1207082387", "1207082388"),
                ("=-37731777#2", "856290137", "1196399766", "1206423371", "1207082387", "1207082388"),
                ("=37731470#4", "856290137", "1196399766", "1206423371", "1207082387", "1207082388"),
                ("=1231582014#0", "856290137", "1196399766", "1206423371", "1206423373", "1207082388"),
                ("=-37731777#2", "856290137", "1196399766", "1206423371", "1206423373", "1207082388"),
                ("=37731470#4", "856290137", "1196399766", "1206423371", "1206423373", "1207082388"),
                ("=1231582014#0", "856290137", "856290139", "596802483", "1196399767", "1206423371", "1206423372", "1207082388"),
                ("=-37731777#2", "856290137", "856290139", "596802483", "1196399767", "1206423371", "1206423372", "1207082388"),
            )
            for seq in gate_campus_pairs:
                focus = _focus_for_ways((w.lstrip("~-") for w in seq), default="gate_surrounding")
                assert add_via(seq, subkind="campus_walk", flowDir="inbound", flowRole="gate_to_campus", focus=focus, campusOnly=True, gateHotspot=True, weight=7), f"Failed gate_to_campus {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_walk", flowDir="outbound", flowRole="campus_to_gate", focus=focus, campusOnly=True, gateHotspot=True, weight=7), f"Failed campus_to_gate {seq}"

            # 4. Noon circulation & internal yellow walks (two_way)
            campus_walk_vias = (
                # C1 north courtyard <-> D4-6-8 Plaza <-> Đường đôi north
                ("1197061361", "1207074264", "1207074263", "1196399743", "1196399741", "1196399742", "1207215785", "824886232", "1206532588"),
                # C3-C5 <-> C1 north <-> Central Plaza <-> Đường đôi
                ("1217463137", "1197061361", "1207074264", "1207074263", "596802451", "1196399742", "1196399756", "1206532587"),
                # D7-D9 courtyard <-> Library South <-> D3-D5 south
                ("1106598505", "1106598503", "1445974105", "1207503723", "596802413", "596802481", "1206423374", "1196399767", "1206423371", "1196399766"),
                # D3-D5 south <-> TQB East <-> B1 approach
                ("1196399766", "1106598524", "9990000004", "1106598512", "9990000006", "1106598510", "596802417"),
                ("1196399766", "1106598524", "1206838359", "1206838360", "9990000006", "1106598510", "596802417"),
                # D4-D6-D8 Parking <-> Parabol West <-> Library TQB
                ("9990000001", "183423974", "1206423369", "1207215781", "1207215782", "1206423374", "596802481", "787639813"),
                # Parabol West <-> Library South
                ("9990000005", "1206423369", "1207215781", "1207215782", "787639813", "596802413", "9990000003"),
                # South Library -> Central Plaza -> C1 Courtyard
                ("9990000003", "1207503723", "1445974105", "596802481", "1196399756", "1196399742", "596802451"),
                # Central South <-> TQB East <-> KTX B6 <-> KTX B13
                ("1196399767", "1206423371", "1196399766", "1106598524", "9990000004", "1106598512", "9990000006", "1106598510", "9990000007", "37731470", "596802431", "897520484", "1272194481", "1106598535", "708550654"),
                # KTX B6 Garage 1 <-> B1 / TQB East <-> D3-D5
                ("12229908061", "596802431", "37731470", "9990000007", "1106598510", "9990000006", "1106598512", "9990000004", "1106598528"),
                # KTX B6 Garage 2 <-> B13
                ("12229908062", "472431975", "897520484", "1272194481", "1106598535", "708550654"),
                # Internal campus walks directly into/out of Thư viện Tạ Quang Bửu from all 3 directions
                ("1106598524", "1196399766", "1206423371", "1207082387", "1207082388"),
                ("1217463137", "36730545", "1196399766", "1206423371", "1206423373", "1207082388"),
                ("1206532587", "856290139", "596802483", "1196399767", "1206423371", "1206423372", "1207082388"),
                ("1206423374", "1196399767", "1206423371", "1206423372", "1207082388"),
                ("1206423374", "1196399767", "1206423371", "1206423373", "1207082388"),
                ("1106598505", "1106598503", "36730545", "1196399766", "1206423371", "1207082387", "1207082388"),
            )
            for seq in campus_walk_vias:
                focus = _focus_for_ways(seq, default="campus_core")
                assert add_via(seq, subkind="campus_walk", flowDir="two_way", flowRole="noon_circulation", focus=focus, campusOnly=True, gateHotspot=True, weight=6), f"Failed ped campus walk {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_walk", flowDir="two_way", flowRole="noon_circulation", focus=focus, campusOnly=True, gateHotspot=True, weight=6), f"Failed reverse ped campus walk {seq}"

            # Mid-block arbitrary street crossings (throttled by gatekeeper in simulation.py)
            midblock_specs = (
                ("duong_doi", ("1207215781", "@med_s_0", "@med_n_0", "824886232")),
                ("duong_doi", ("1207215782", "@med_s_1", "@med_n_1", "1207215785")),
                ("duong_doi", ("1206423374", "@med_s_2", "@med_n_2", "1196399756")),
                ("duong_doi", ("1196399766", "@med_s_3", "@med_n_3", "1217463137")),
                ("duong_doi", ("1106598524", "@med_s_4", "@med_n_4", "1217463137")),
                ("duong_doi", ("1206838359", "@med_s_5", "@med_n_5", "905363915")),
                ("duong_doi", ("1206423371", "@cross_856290139_1_2", "1217463137")),
                ("duong_doi", ("1196399767", "@cross_856290139_1_4", "1206532587")),
                ("d79_road", ("1106598503", "@cross_36730545_0_1", "1106598524")),
                ("d79_road", ("1206423371", "@cross_36730545_0_3", "1106598512")),
                ("d468_road", ("1207215781", "@cross_183423974_1_2", SYNTH_D468_PARK)),
                ("d468_road", ("9990000003", "@cross_183423974_0_1", "183423974")),
                ("b1_road", (SYNTH_B1_SPUR, "@cross_37731470_2_1", "905363915")),
                ("b1_road", (SYNTH_B1_WALK, "@cross_37731470_0_1", "596802431")),
            )
            for cluster, seq in midblock_specs:
                if any(
                    w.startswith("@") and not any(nid.startswith(w[1:]) for nid in crossing_by_prefix)
                    for w in seq
                ):
                    continue
                focus = _focus_for_ways(seq, default="campus_core")
                assert add_via(seq, subkind="campus_midblock_cross", flowDir="two_way", flowRole="noon_circulation", focus=focus, crossCluster=cluster, campusOnly=True, gateHotspot=True, weight=5), f"Failed midblock {cluster} {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_midblock_cross", flowDir="two_way", flowRole="noon_circulation", focus=focus, crossCluster=cluster, campusOnly=True, gateHotspot=True, weight=5), f"Failed reverse midblock {cluster} {seq}"

            # Curb/shared-lane chaos walks right along blue motorcycle roads, KTX & gate approaches
            for seq in (
                ("856290137", "856290139", "856290143", "1196399803", "856290141", "905363915"),
                ("905363915", "856290140", "37731470", "596802431", "897520484", "708550654"),
                ("183423974", "856290142", "36730545"),
                ("1206943185", "1106598528", "1196399806"),
                ("1206943184", "1106598528", "1196399806", "1445974102"),
                ("1196399803", "1217463139", "1197061361"),
                ("596802431", "897520484", "1222990805"),
                ("856290146", "905363915", "179997645"),
                ("12229908062", "~472431975", "~472431976", "897520484", "1222990805"),
                ("37731470", "9990000007", "1106598510", "596802417"),
            ):
                focus = _focus_for_ways((w.lstrip("~-") for w in seq), default="campus_core")
                assert add_via(seq, subkind="campus_lane_walk", flowDir="two_way", flowRole="noon_circulation", focus=focus, campusOnly=True, gateHotspot=True, weight=4), f"Failed lane walk {seq}"
                assert add_via(tuple(reversed(seq)), subkind="campus_lane_walk", flowDir="two_way", flowRole="noon_circulation", focus=focus, campusOnly=True, gateHotspot=True, weight=4), f"Failed reverse lane walk {seq}"

            covered_ways = {source_id_str(e) for r in routes for e in r["edges"]}
            expected_ped = (
                CONNECTORS | CAMPUS_SPINES | KTX_PATHS | (HUST_CORRIDOR - {"1196399802"})
                | CAMPUS_BLUE_ROADS | (SYNTHETIC_BLUE_WAYS - {SYNTH_TDN_WRONGWAY_D3}) | ALL_YELLOW_WAYS
            )
            missing_ped = expected_ped - covered_ways
            assert not missing_ped, f"Missing pedestrian coverage: {sorted(missing_ped)}"

        if not routes:
            raise RuntimeError(f"No connected {category} routes; starts={len(starts)}, ends={len(ends)}")
        tdn_ways = {"1231582014", "37731777", "856290137", "856290140", "37731470"}
        tdn_edges = {
            "1231582014#2", "-1231582014#2",
            "37731777#0", "-37731777#0",
            "856290137#0", "856290140#3",
            "37731470#4", "-37731470#4",
        }
        for route in routes:
            assert route.get("flowDir") in VALID_FLOW_DIRS, f"Invalid flowDir on {route['id']}: {route.get('flowDir')}"
            assert route.get("focus") in VALID_ROUTE_FOCUSES, f"Invalid focus on {route['id']}: {route.get('focus')}"
            assert route.get("flowRole"), f"Missing flowRole on {route['id']}"
            used = {source_id_str(e) for e in route["edges"]}
            assert not ({KTX_GARAGE_EAST, KTX_GARAGE_WEST} <= used), f"Route bridges split garage: {route['id']}"
            used_edges = set(route["edges"])
            used_crossings = set(route.get("crossings", ()))
            if (
                route.get("tdnHotspot")
                or (used_edges & tdn_edges)
                or any(c.startswith(":283127795_c") for c in used_crossings)
                or len(used & tdn_ways) >= 2
            ):
                route["tdnHotspot"] = True
            route["inCoreFocus"] = is_core_focus_route(route["edges"], category)
        assert any(r["inCoreFocus"] for r in routes), f"No inCoreFocus routes built for {category}"
        pools[category] = routes
    save_json(ROOT / "sumo/pilot.routes.json", pools)
    return {key: len(value) for key, value in pools.items()}


def check_coverage(net):
    normal = [e for e in net.getEdges() if e.getFunction() == ""]
    campus = [e for e in normal if source_id(e) in HUST_CORRIDOR]
    assert HUST_CORRIDOR <= {source_id(e) for e in campus}, "Missing HUST corridor OSM ways"
    assert all(not e.allows("passenger") for e in campus), "Cars must not use HUST divided corridor"
    ped_only_edges = [e for e in normal if source_id(e) == "1217463137"]
    assert ped_only_edges and all(not e.allows("motorcycle") and not e.allows("passenger") and e.allows("pedestrian") for e in ped_only_edges), "1217463137 must be pedestrian-only"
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

    assert connected("856290137", "856290141", "motorcycle", {"856290139", "856290143", "1196399803"}), "Missing TDN->Parabol motorcycle connection"
    assert connected("856290141", "856290140", "motorcycle", {"856290142", "856290139"}), "Missing Parabol->TDN motorcycle connection"
    assert connected("905363915", "704626468", "motorcycle", {"179997645", "704626470"}), "Missing C7-C9 gate exit to Dai Co Viet"
    assert connected("905363915", "704626468", "motorcycle", {"856290146", "704626470"}), "Missing Cong 1 gate exit to Dai Co Viet"
    for pid, spec in PARKING_CLUSTERS.items():
        for wid in spec["moto_ways"]:
            assert any(source_id(e) == wid and e.allows("motorcycle") and not e.allows("passenger") for e in normal), f"Missing parking moto way {wid} in {pid}"
    for wid in ALL_YELLOW_WAYS:
        assert any(source_id(e) == wid and e.allows("pedestrian") for e in normal), f"Missing yellow ped way {wid}"
    internal_crossings = [e for e in net.getEdges(withInternal=True) if is_campus_internal_crossing(e)]
    assert internal_crossings, "Expected suppressed campus internal crossings"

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
    return {
        "hustCorridorWays": sorted(HUST_CORRIDOR),
        "hustGateNodes": sorted(HUST_GATES),
        "ktxPaths": sorted(KTX_PATHS),
        "ktxGateNodes": sorted(KTX_GATES),
        "parkingClusters": sorted(PARKING_CLUSTERS),
        "yellowWalkways": sorted(ALL_YELLOW_WAYS),
        "motorcycleAndFootBothDirections": True,
        "carsExcluded": True,
        "giaiPhongContinuousBothDirections": True,
        "surfaceLinks": sorted(SURFACE_LINKS),
        "selectedConnectors": sorted(CONNECTORS),
        "campusSpines": sorted(CAMPUS_SPINES),
        "unknownGatesClosed": [],
        "gateWayOpened": CLOSED_GATE_WAY,
        "hustTrafficRules": HUST_RULES,
    }


def validate_routes():
    pools = json.loads((ROOT / "sumo/pilot.routes.json").read_text(encoding="utf-8"))
    routes = ET.Element("routes")
    for category in ("motorcycle", "car", "pedestrian"):
        for index, route in enumerate(pools[category]):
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
        if proc.returncode or any(word in proc.stderr.lower() for word in ("teleport", "error:")):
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


def parse_crossing_edges(net_xml_path):
    """Parse crossing edge ID -> list of crossed carriageway edge IDs from a SUMO .net.xml file."""
    root = ET.parse(net_xml_path).getroot()
    return {
        edge.attrib["id"]: edge.attrib.get("crossingEdges", "").split()
        for edge in root.findall("edge")
        if edge.attrib.get("function") == "crossing"
    }


def _crossing_node_id(edge_or_id):
    eid = edge_or_id.getID() if hasattr(edge_or_id, "getID") else str(edge_or_id)
    if eid.startswith(":") and "_c" in eid:
        return eid[1:].rsplit("_c", 1)[0]
    return edge_or_id.getFromNode().getID() if hasattr(edge_or_id, "getFromNode") else ""


def attach_crossing_edges(net, net_xml_path):
    """Attach XML crossingEdges metadata onto net and its crossing Edge objects."""
    ce_map = parse_crossing_edges(net_xml_path)
    net._crossing_edges_map = ce_map
    for eid, targets in ce_map.items():
        if net.hasEdge(eid):
            net.getEdge(eid)._xml_crossing_edges = targets
    return ce_map


def _edge_crossing_targets(edge, crossing_edges_map=None):
    eid = edge.getID()
    if crossing_edges_map and eid in crossing_edges_map:
        return crossing_edges_map[eid]
    attached = getattr(edge, "_xml_crossing_edges", None)
    if attached:
        return attached
    if hasattr(edge, "getCrossingEdges"):
        ce = list(edge.getCrossingEdges())
        if ce:
            return [c.getID() if hasattr(c, "getID") else str(c) for c in ce]
    return []


def is_campus_internal_crossing(edge, crossing_edges_map=None):
    """Return True for HUST/KTX/gate-driveway crossings whose zebra stripes should not render."""
    if edge.getFunction() != "crossing":
        return False
    nid = _crossing_node_id(edge)
    suppress_ways = CAMPUS_CROSSING_SUPPRESS_WAYS - ({"37731470", "856290137", "856290140"} if nid in ACTIVE_TLS_NODES else set())
    crossed_ids = _edge_crossing_targets(edge, crossing_edges_map)
    if crossed_ids:
        return all(source_id_str(cid) in suppress_ways for cid in crossed_ids)
    incident = []
    for node in (edge.getFromNode(), edge.getToNode()):
        for candidate in list(node.getIncoming()) + list(node.getOutgoing()):
            if candidate.getFunction() == "" and (candidate.allows("motorcycle") or candidate.allows("passenger")):
                incident.append(candidate)
    return bool(incident) and all(source_id(ve) in suppress_ways for ve in incident)


def lane_kind(lane, original_sidewalks, suppress_internal_crossings=False, active_crossing_ids=None):
    edge = lane.getEdge()
    if edge.getFunction() == "crossing":
        if active_crossing_ids is not None:
            return "crossing" if edge.getID() in active_crossing_ids else "road"
        return "road" if (suppress_internal_crossings and is_campus_internal_crossing(edge)) else "crossing"
    return "sidewalk" if lane.getID() in original_sidewalks or lane.getPermissions() == {"pedestrian"} else "road"


# Intentional curb-cut opening across the D3-D5 parking lot driveway mouth (South side of Đường đôi Bách khoa),
# paired with curved sidewalk aprons hugging D3's East edge (to NE steps) and Cổng TĐN's South pillar/fence.
D3_PARKING_DRIVEWAY_CUT = box(431.8, 596.2, 447.8, 600.6)


def _build_tdn_gate_corner_geometries():
    """Build smooth rounded NW/SW sidewalk corners and protruding tip cuts at Cổng Trần Đại Nghĩa."""
    n_arc = 15
    nw_arc = [
        (
            451.60 + 3.42 * math.cos(-0.5 * math.pi * i / (n_arc - 1)),
            615.60 + 3.25 * math.sin(-0.5 * math.pi * i / (n_arc - 1)),
        )
        for i in range(n_arc)
    ]
    nw_corner_fill = Polygon([(448.30, 612.35), (448.30, 617.00), (455.02, 617.00), *nw_arc]).buffer(0)
    nw_road_cut = box(448.30, 608.0, 458.5, 615.65).difference(nw_corner_fill)

    sw_arc = [
        (
            451.40 + 3.04 * math.cos(0.5 * math.pi * (1.0 - i / (n_arc - 1))),
            596.86 + 2.94 * math.sin(0.5 * math.pi * (1.0 - i / (n_arc - 1))),
        )
        for i in range(n_arc)
    ]
    sw_corner_fill = Polygon([(448.20, 594.20), (448.20, 599.80), *sw_arc, (454.44, 594.20)]).buffer(0)
    sw_road_cut = box(448.20, 596.86, 456.0, 602.0).difference(sw_corner_fill)

    return unary_union([nw_road_cut, sw_road_cut]).buffer(0), unary_union([nw_corner_fill, sw_corner_fill]).buffer(0)


TDN_GATE_CORNER_CUT, TDN_GATE_CORNER_FILL = _build_tdn_gate_corner_geometries()

# Strip zero-width walkingarea/crossing sidewalk slivers that poke across Phố Trần Đại Nghĩa South
# between the West curb (x≈453.83..454.34) and East curb (x≈462.22..462.76) at suppressed crossing nodes.
TDN_SOUTH_ROAD_CUT = Polygon([
    (453.85, 585.20),
    (462.18, 585.20),
    (462.72, 595.30),
    (454.34, 595.30),
]).buffer(0)


def _shape_tdn_gate_corners(surf_map):
    """Smooth NW/SW sidewalk corners, remove TDN South road slivers, and keep asphalt continuous."""
    sidewalk = surf_map["sidewalk"].difference(TDN_GATE_CORNER_CUT).difference(TDN_SOUTH_ROAD_CUT)
    sidewalk = unary_union([sidewalk, TDN_GATE_CORNER_FILL]).buffer(0)
    road_parts = [surf_map["road"].difference(TDN_GATE_CORNER_FILL), TDN_GATE_CORNER_CUT, TDN_SOUTH_ROAD_CUT]
    crossing = surf_map.get("crossing")
    if crossing is not None and not crossing.is_empty:
        road_parts.append(crossing.difference(sidewalk))
    road = unary_union(road_parts).buffer(0)
    surf_map["sidewalk"] = sidewalk
    surf_map["road"] = road


def _shape_d3_parking_sidewalk(surf_map):
    """Carve out the raised sidewalk across Nhà xe D3-D5 driveway and add curved flank aprons."""
    sidewalk = surf_map["sidewalk"]
    road = surf_map["road"]

    # 1. Remove raised sidewalk across the parking driveway mouth (X in [431.8, 447.8])
    sidewalk_cut = sidewalk.difference(D3_PARKING_DRIVEWAY_CUT)

    # 2. West curved sidewalk apron: rounds smoothly South off Đường đôi Bách khoa (~X=431.5)
    #    past the East side of tree (428.23, 592.47) down to D3's NE corner steps (429.13, 582.6).
    west_curve_line = LineString([
        (428.5, 598.77),
        (430.4, 598.74),
        (431.4, 598.42),
        (431.85, 597.72),
        (431.75, 596.55),
        (431.25, 594.60),
        (430.75, 592.10),
        (430.35, 588.80),
        (430.05, 585.40),
        (429.95, 583.10),
    ])
    west_apron = west_curve_line.buffer(1.0, cap_style=2, join_style=1, quad_segs=10)

    # 3. East curved sidewalk apron: curves cleanly from Cổng TĐN South sidewalk (~X=448.2)
    #    past the South limestone pillar (448.79, 597.57) along the iron fence start (449.99, 594.23).
    east_curve_line = LineString([
        (451.2, 598.77),
        (449.4, 598.68),
        (448.65, 598.10),
        (448.60, 597.10),
        (449.00, 595.60),
        (449.55, 594.25),
    ])
    east_apron = east_curve_line.buffer(1.0, cap_style=2, join_style=1, quad_segs=10)

    # Keep aprons strictly behind the South carriageway curb (do not intrude onto main road lanes)
    new_sidewalk = unary_union([sidewalk_cut, west_apron.difference(road), east_apron.difference(road)]).buffer(0)

    # Fill the removed driveway mouth with flush road asphalt connecting Đường đôi directly to the parking lot
    driveway_asphalt = box(431.2, 597.2, 448.4, 600.4).difference(new_sidewalk)
    new_road = unary_union([road, driveway_asphalt]).buffer(0)

    surf_map["sidewalk"] = new_sidewalk
    surf_map["road"] = new_road


def surface_geometries(net, original_sidewalks, suppress_internal_crossings=False, active_crossing_ids=None):
    parts = {"road": [], "sidewalk": [], "crossing": []}
    active_crossing_asphalt = []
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
                buf = buffer_lane(points, lane.getWidth())
                kind = lane_kind(lane, original_sidewalks, suppress_internal_crossings, active_crossing_ids=active_crossing_ids)
                parts[kind].append(buf)
                if kind == "crossing":
                    active_crossing_asphalt.append(buf)
    for node in net.getNodes():
        if node.getType() != "internal" and len(node.getShape()) >= 3:
            junctions.append(Polygon(node.getShape()).buffer(0))
    sidewalks = unary_union(parts["sidewalk"])
    # Walking areas retain pedestrian islands within junctions; lane buffers retain all physical carriageways.
    parts["road"].append(unary_union(junctions).difference(sidewalks))
    if active_crossing_asphalt:
        parts["road"].append(unary_union(active_crossing_asphalt).difference(sidewalks))
    return {"road": unary_union(parts["road"]), "sidewalk": sidewalks, "crossing": unary_union(parts["crossing"])}


def _unit_vec(dx, dy):
    mag = math.hypot(dx, dy)
    if mag <= 1e-9:
        return (1.0, 0.0)
    return (dx / mag, dy / mag)


def _shape_direction_and_mid(points):
    if len(points) < 2:
        return (1.0, 0.0), (0.0, 0.0)
    p0, p1 = points[0], points[-1]
    u = _unit_vec(p1[0] - p0[0], p1[1] - p0[1])
    mid = ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5)
    return u, mid


def _node_public_veh_legs(node):
    """Count distinct physical public-street vehicular legs incident on node."""
    private_ways = CAMPUS_CROSSING_SUPPRESS_WAYS - {"37731470"}
    legs = set()
    for edge in list(node.getIncoming()) + list(node.getOutgoing()):
        if edge.getFunction() == "" and (edge.allows("motorcycle") or edge.allows("passenger")):
            if source_id(edge) in private_ways:
                continue
            other = edge.getFromNode().getID() if edge.getToNode() == node else edge.getToNode().getID()
            legs.add(other)
    return legs


def _parse_sim_signalized_crossings(net, net_xml_path):
    """Return list of controlled pedestrian crossing records from pilot.net.xml."""
    root = ET.parse(net_xml_path).getroot()
    ce_map = parse_crossing_edges(net_xml_path)
    seen = set()
    records = []
    for conn in root.findall("connection"):
        tl_id = conn.attrib.get("tl")
        to_edge = conn.attrib.get("to", "")
        if not tl_id or not (to_edge.startswith(":") and "_c" in to_edge):
            continue
        link_idx = int(conn.attrib["linkIndex"])
        key = (tl_id, to_edge, link_idx)
        if key in seen:
            continue
        seen.add(key)
        edge = net.getEdge(to_edge) if net.hasEdge(to_edge) else None
        if edge is None:
            continue
        if is_campus_internal_crossing(edge, ce_map):
            continue
        lane = edge.getLanes()[0]
        pts = lane.getShape()
        if len(pts) < 2:
            continue
        u, mid = _shape_direction_and_mid(pts)
        crossed_sids = frozenset(source_id_str(cid) for cid in ce_map.get(to_edge, [])) - {SYNTH_TDN_WRONGWAY_D3}
        records.append({
            "id": to_edge,
            "nodeId": _crossing_node_id(to_edge),
            "tlsId": tl_id,
            "linkIndex": link_idx,
            "shape": pts,
            "width": float(lane.getWidth()),
            "u": u,
            "mid": mid,
            "sids": crossed_sids,
        })
    return records


def _tuck_tdn_crosswalk_shape(cx, cy, pts):
    """Shift a Cong Tran Dai Nghia (283127795) crosswalk outward into its approaching arm."""
    p0, p1 = pts[0], pts[-1]
    ux, uy = _unit_vec(p1[0] - p0[0], p1[1] - p0[1])
    mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
    n1, n2 = (-uy, ux), (uy, -ux)
    nx, ny = n1 if ((mx - cx) * n1[0] + (my - cy) * n1[1] >= 0.0) else n2
    if nx < -0.7:
        # West arm right in front of Cổng ĐHBK runs strictly North–South
        return [(452.0, 612.35), (452.0, 599.80)]
    if ny > 0.7:
        shift = 2.3  # North arm (Trần Đại Nghĩa)
    elif nx > 0.7:
        shift = 2.2  # East arm (hướng Tạ Quang Bửu)
    else:
        shift = 1.8  # South arm (Trần Đại Nghĩa)
    return [(round(float(x) + nx * shift, 2), round(float(y) + ny * shift, 2)) for x, y, *_ in pts]


def _compute_tdn_crosswalk_targets(visual_net):
    """Return {frozenset(crossed_source_ids): (shifted_pts, width)} for 283127795 so SUMO matches web 1:1."""
    if not visual_net.hasNode("283127795"):
        return {}
    cx, cy = visual_net.getNode("283127795").getCoord()
    visual_ce_map = getattr(visual_net, "_crossing_edges_map", {})
    targets = {}
    for edge in sorted(visual_net.getEdges(withInternal=True), key=lambda e: e.getID()):
        if edge.getFunction() != "crossing" or _crossing_node_id(edge) != "283127795":
            continue
        pts = edge.getLanes()[0].getShape()
        if len(pts) < 2:
            continue
        sids = frozenset(source_id_str(cid) for cid in visual_ce_map.get(edge.getID(), []))
        if sids:
            targets[sids] = (_tuck_tdn_crosswalk_shape(cx, cy, pts), TDN_CROSSWALK_WIDTH)
    return targets


def _select_visual_crosswalks(visual_net, sim_net, net_xml_path):
    """Filter, deduplicate, and match visual crosswalks against signalized SUMO crossings."""
    visual_ce_map = getattr(visual_net, "_crossing_edges_map", {})
    sim_crossings = _parse_sim_signalized_crossings(sim_net, net_xml_path)
    candidates = []
    for edge in sorted(visual_net.getEdges(withInternal=True), key=lambda e: e.getID()):
        if edge.getFunction() != "crossing":
            continue
        if is_campus_internal_crossing(edge, visual_ce_map):
            continue
        nid = _crossing_node_id(edge)
        if nid not in ACTIVE_TLS_NODES or nid in DEMOTE_TLS_NODES or not visual_net.hasNode(nid):
            continue
        node = visual_net.getNode(nid)
        pub_legs = len(_node_public_veh_legs(node))
        if pub_legs < 3:
            continue
        lane = edge.getLanes()[0]
        pts = lane.getShape()
        if len(pts) < 2:
            continue
        width = round(float(lane.getWidth()), 2)
        if nid == "283127795":
            cx, cy = node.getCoord()
            pts = _tuck_tdn_crosswalk_shape(cx, cy, pts)
            width = TDN_CROSSWALK_WIDTH
        u, mid = _shape_direction_and_mid(pts)
        sids = frozenset(source_id_str(cid) for cid in visual_ce_map.get(edge.getID(), []))
        candidates.append({
            "id": edge.getID(),
            "nodeId": nid,
            "pubLegs": pub_legs,
            "shape": pts,
            "width": width,
            "u": u,
            "mid": mid,
            "sids": sids,
            "tlsId": None,
            "linkIndex": None,
            "simId": None,
        })

    # Match each visual crosswalk to its signalized SUMO crossing (handles _c0/_c1 renumbering cleanly).
    used_sim = set()
    for cand in candidates:
        best_score = None
        best_sim = None
        for sc in sim_crossings:
            if sc["id"] in used_sim:
                continue
            dist = math.hypot(cand["mid"][0] - sc["mid"][0], cand["mid"][1] - sc["mid"][1])
            dot = abs(cand["u"][0] * sc["u"][0] + cand["u"][1] * sc["u"][1])
            same_node = cand["nodeId"] == sc["nodeId"]
            same_sids = bool(cand["sids"] and sc["sids"] and cand["sids"] == sc["sids"])
            if not ((same_node and same_sids and dist < 6.0) or (dist < 4.0 and dot > 0.8)):
                continue
            score = (0 if same_node else 1, 0 if same_sids else 1, dist)
            if best_score is None or score < best_score:
                best_score = score
                best_sim = sc
        if best_sim is not None:
            used_sim.add(best_sim["id"])
            cand["tlsId"] = best_sim["tlsId"]
            cand["linkIndex"] = best_sim["linkIndex"]
            cand["simId"] = best_sim["id"]

    # Deduplicate stacked crosswalks on the same corridor within < 18m across distinct non-joint nodes.
    candidates.sort(key=lambda c: (0 if c["tlsId"] else 1, -c["pubLegs"], c["id"]))
    kept = []
    for cand in candidates:
        duplicate = False
        for prev in kept:
            if cand["nodeId"] == prev["nodeId"]:
                continue
            if cand["tlsId"] and prev["tlsId"] and cand["tlsId"] == prev["tlsId"]:
                continue
            if not (cand["sids"] & prev["sids"]):
                continue
            dot = abs(cand["u"][0] * prev["u"][0] + cand["u"][1] * prev["u"][1])
            dist = math.hypot(cand["mid"][0] - prev["mid"][0], cand["mid"][1] - prev["mid"][1])
            if dot > 0.85 and dist < 18.0:
                duplicate = True
                break
        if not duplicate:
            kept.append(cand)

    kept.sort(key=lambda c: c["id"])
    active_ids = {c["id"] for c in kept}
    sim_to_visual = {c["simId"]: c for c in kept if c["simId"]}
    crosswalks = [
        {
            "id": c["id"],
            "shape": [[round(float(x), 2), round(float(y), 2)] for x, y, *_ in c["shape"]],
            "width": c["width"],
            "tlsId": c["tlsId"],
            "linkIndex": c["linkIndex"],
        }
        for c in kept
    ]
    return active_ids, crosswalks, sim_to_visual, sim_crossings


def _build_signal_assemblies(net, net_xml_path, sim_to_visual, sim_crossings):
    """Build vehicleHeads and pedHeads geometry/linkIndex mappings for every active TLS in pilot.net.xml."""
    root = ET.parse(net_xml_path).getroot()
    veh_conns_by_tl = {}
    veh_main_conns_by_tl = {}
    nodes_by_tl = {}
    for conn in root.findall("connection"):
        tl_id = conn.attrib.get("tl")
        if not tl_id:
            continue
        f_id = conn.attrib.get("from", "")
        t_id = conn.attrib.get("to", "")
        li = int(conn.attrib["linkIndex"])
        if f_id.startswith(":") or t_id.startswith(":"):
            if t_id.startswith(":") and "_c" in t_id:
                nodes_by_tl.setdefault(tl_id, set()).add(_crossing_node_id(t_id))
        else:
            veh_conns_by_tl.setdefault(tl_id, {}).setdefault(f_id, set()).add(li)
            if conn.attrib.get("dir", "") != "r":
                veh_main_conns_by_tl.setdefault(tl_id, {}).setdefault(f_id, set()).add(li)
            if net.hasEdge(f_id):
                nodes_by_tl.setdefault(tl_id, set()).add(net.getEdge(f_id).getToNode().getID())

    ped_by_tl = {}
    for sc in sim_crossings:
        ped_by_tl.setdefault(sc["tlsId"], []).append(sc)

    assemblies = []
    for tl_elem in sorted(root.findall("tlLogic"), key=lambda el: el.attrib["id"]):
        tl_id = tl_elem.attrib["id"]
        if tl_id not in ACTIVE_TLS_IDS:
            continue
        tl_nodes = sorted(nid for nid in nodes_by_tl.get(tl_id, set()) if net.hasNode(nid))
        if not tl_nodes:
            continue
        primary_node = tl_id if tl_id in tl_nodes else tl_nodes[0]
        coords = [net.getNode(nid).getCoord() for nid in tl_nodes]
        cx = sum(pt[0] for pt in coords) / len(coords)
        cy = sum(pt[1] for pt in coords) / len(coords)
        tl_node_set = set(tl_nodes)

        vehicle_heads = []
        for f_id, indices in sorted(veh_conns_by_tl.get(tl_id, {}).items()):
            if not net.hasEdge(f_id):
                continue
            edge = net.getEdge(f_id)
            # Skip internal short connector segments between two nodes of the same joint TLS (e.g. 37370973#1).
            if edge.getFromNode().getID() in tl_node_set and edge.getToNode().getID() in tl_node_set:
                continue
            veh_lanes = [l for l in edge.getLanes() if l.allows("passenger") or l.allows("motorcycle")]
            if not veh_lanes:
                veh_lanes = list(edge.getLanes())
            road_width = round(sum(float(l.getWidth()) for l in veh_lanes), 2)
            cantilever = True
            outer_lane = veh_lanes[0]
            pts = outer_lane.getShape()
            if len(pts) < 2:
                pts = edge.getShape()
            if len(pts) < 2:
                continue
            p_end = pts[-1]
            p_prev = pts[-2]
            for idx in range(len(pts) - 2, -1, -1):
                if math.hypot(p_end[0] - pts[idx][0], p_end[1] - pts[idx][1]) > 1e-4:
                    p_prev = pts[idx]
                    break
            dx, dy = _unit_vec(p_end[0] - p_prev[0], p_end[1] - p_prev[1])
            right_x, right_y = dy, -dx
            offset_right = 0.5 * float(outer_lane.getWidth()) + 1.1
            back = min(1.8, max(0.4, float(edge.getLength()) * 0.25))
            px = p_end[0] - back * dx + offset_right * right_x
            py = p_end[1] - back * dy + offset_right * right_y
            head_indices = veh_main_conns_by_tl.get(tl_id, {}).get(f_id) or indices
            vehicle_heads.append({
                "x": round(px, 2),
                "y": round(py, 2),
                "dir": [round(dx, 4), round(dy, 4)],
                "roadWidth": road_width,
                "cantilever": cantilever,
                "linkIndices": sorted(head_indices),
            })

        ped_heads = []
        for sc in sorted(ped_by_tl.get(tl_id, []), key=lambda item: (item["linkIndex"], item["id"])):
            vis = sim_to_visual.get(sc["id"])
            shape_pts = vis["shape"] if vis is not None else sc["shape"]
            crossing_id = vis["id"] if vis is not None else sc["id"]
            if len(shape_pts) < 2:
                continue
            p0, p1 = shape_pts[0], shape_pts[-1]
            ux, uy = _unit_vec(p1[0] - p0[0], p1[1] - p0[1])
            mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
            n1 = (-uy, ux)
            n2 = (uy, -ux)
            nx, ny = n1 if ((mx - cx) * n1[0] + (my - cy) * n1[1] >= 0.0) else n2
            ped_heads.append({
                "x": round(p0[0] - 0.7 * ux + 0.5 * nx, 2),
                "y": round(p0[1] - 0.7 * uy + 0.5 * ny, 2),
                "dir": [round(ux, 4), round(uy, 4)],
                "linkIndex": sc["linkIndex"],
                "crossingId": crossing_id,
            })
            ped_heads.append({
                "x": round(p1[0] + 0.7 * ux + 0.5 * nx, 2),
                "y": round(p1[1] + 0.7 * uy + 0.5 * ny, 2),
                "dir": [round(-ux, 4), round(-uy, 4)],
                "linkIndex": sc["linkIndex"],
                "crossingId": crossing_id,
            })

        assemblies.append({
            "id": tl_id,
            "nodeId": primary_node,
            "x": round(cx, 2),
            "y": round(cy, 2),
            "vehicleHeads": vehicle_heads,
            "pedHeads": ped_heads,
        })
    return assemblies


def build_visual_net():
    """Build the unsplit base visual network so 3D road/sidewalk/crossing meshes match the clean pre-split layout."""
    binary = shutil.which("netconvert") or sumolib.checkBinary("netconvert")
    default_types = Path(os.environ.get("SUMO_HOME", Path(binary).resolve().parents[1])) / "data/typemap/osmNetconvert.typ.xml"
    with tempfile.TemporaryDirectory(prefix="bkkx-visual-") as folder:
        temp = Path(folder)
        filtered_osm(visual_only=True, output_path=temp / "visual.osm.xml")
        types = ET.Element("types")
        ET.SubElement(types, "type", id="highway.service", priority="1", numLanes="1", speed="5.56", allow="pedestrian bicycle delivery motorcycle", oneway="0")
        xml_write(temp / "visual.typ.xml", types)
        cmd1 = [
            binary, "--osm-files", "visual.osm.xml", "--output-file", "visual.import.net.xml",
            "--type-files", f"{default_types},visual.typ.xml",
            "--junctions.join", "true", "--tls.guess-signals", "true",
            "--tls.join", "false", "--tls.default-type", "static", "--osm.sidewalks", "true",
            "--osm.crossings", "true", "--osm.oneway-reverse-sidewalk", "true", "--crossings.guess", "true",
            "--crossings.guess.speed-threshold", "20", "--default.lanewidth", "3.2", "--default.sidewalk-width", "2",
            "--output.street-names", "true", "--output.original-names", "true", "--no-turnarounds", "true",
        ]
        proc = subprocess.run(cmd1, cwd=temp, text=True, encoding="utf-8", capture_output=True)
        if proc.returncode:
            raise RuntimeError(proc.stderr)
        visual_imported = sumolib.net.readNet(str(temp / "visual.import.net.xml"), withInternal=True)
        patch = ET.Element("edges")
        for edge in visual_imported.getEdges():
            sid = source_id(edge)
            ename = edge.getName() or ""
            is_tdn = ename == "Phố Trần Đại Nghĩa"
            is_ktx_leg = sid == CLOSED_GATE_WAY
            needs_access = is_ktx_leg or (sid in KTX_PATHS) or (sid == "1460717681") or (sid == "472431975" and edge.getID().startswith("-"))
            if not (needs_access or is_tdn):
                continue
            out = ET.SubElement(patch, "edge", id=edge.getID())
            has_sidewalk = any(set(lane.getPermissions()) == {"pedestrian"} for lane in edge.getLanes())
            for lane in edge.getLanes():
                permissions = set(lane.getPermissions())
                is_ped = permissions == {"pedestrian"}
                lane_attrs = {"index": str(lane.getIndex())}
                # Widen visual Phố Trần Đại Nghĩa (4.2m veh / 3.6m sw) & East KTX leg (3.8m veh / 3.0m sw)
                if is_tdn:
                    lane_attrs["width"] = "3.6" if is_ped else "4.2"
                elif is_ktx_leg:
                    lane_attrs["width"] = "3.0" if is_ped else "3.8"

                if is_ktx_leg:
                    if is_ped:
                        lane_attrs["allow"] = "pedestrian"
                    else:
                        permissions |= {"passenger", "delivery"}
                        lane_attrs["allow"] = " ".join(sorted(permissions))
                elif sid in KTX_PATHS:
                    lane_attrs["allow"] = "pedestrian" if is_ped else ("motorcycle" if has_sidewalk else "motorcycle pedestrian")
                elif sid == "1460717681" or (sid == "472431975" and edge.getID().startswith("-")):
                    perms = lane.getPermissions() - SUMO_VEHICLE_CLASSES_DEPRECATED - {"passenger", "private", "taxi", "bus", "coach", "truck", "trailer", "delivery", "evehicle"}
                    if sid == "472431975":
                        perms &= {"pedestrian", "bicycle", "motorcycle", "moped"}
                    lane_attrs["allow"] = " ".join(sorted(perms))
                ET.SubElement(out, "lane", **lane_attrs)
        xml_write(temp / "visual.access.edg.xml", patch)
        connection_patch = ET.Element("connections")
        for connection in ET.parse(temp / "visual.import.net.xml").getroot().findall("connection"):
            attrs = connection.attrib
            if attrs.get("allow") == "bicycle" and ("-472431975" in {attrs.get("from", "").split("#")[0], attrs.get("to", "").split("#")[0]}):
                ET.SubElement(connection_patch, "connection", **{key: attrs[key] for key in ("from", "to", "fromLane", "toLane")}, allow="bicycle motorcycle moped")
        if visual_imported.hasNode("283127795"):
            v_tdn = visual_imported.getNode("283127795")
            v_gate_edges = sorted(
                {
                    e.getID() for e in list(v_tdn.getIncoming()) + list(v_tdn.getOutgoing())
                    if e.getFunction() == "" and source_id(e) in {"856290137", "856290140"}
                }
            )
            if v_gate_edges:
                ET.SubElement(connection_patch, "crossing", node="283127795", edges=" ".join(v_gate_edges), priority="true", width="3.5")
        xml_write(temp / "visual.access.con.xml", connection_patch)
        cmd2 = [
            binary, "--sumo-net-file", "visual.import.net.xml", "--edge-files", "visual.access.edg.xml",
            "--connection-files", "visual.access.con.xml", "--output-file", "visual.net.xml",
            "--offset.disable-normalization", "true", "--output.street-names", "true", "--output.original-names", "true",
        ]
        proc = subprocess.run(cmd2, cwd=temp, text=True, encoding="utf-8", capture_output=True)
        if proc.returncode:
            raise RuntimeError(proc.stderr)
        visual_net = sumolib.net.readNet(str(temp / "visual.net.xml"), withInternal=True, withPrograms=True)
        attach_crossing_edges(visual_net, temp / "visual.net.xml")
        return visual_imported, visual_net


BENCH_LENGTH = 2.2
BENCH_DEPTH = 0.56
BENCH_SEAT_OFFSETS = (-0.68, 0.0, 0.68)
BENCH_SEAT_FORWARD = 0.04


def _bench_footprint(bx, by, angle_deg, length=BENCH_LENGTH, depth=BENCH_DEPTH, pad=0.16):
    rad = math.radians(angle_deg)
    fx, fy = math.sin(rad), math.cos(rad)
    rx, ry = math.cos(rad), -math.sin(rad)
    hl = length * 0.5 + pad
    hd = depth * 0.5 + pad
    return Polygon([
        (bx - rx * hl - fx * hd, by - ry * hl - fy * hd),
        (bx + rx * hl - fx * hd, by + ry * hl - fy * hd),
        (bx + rx * hl + fx * hd, by + ry * hl + fy * hd),
        (bx - rx * hl + fx * hd, by - ry * hl + fy * hd),
    ])


def _bench_seat_points(bench):
    bx, by = bench["x"], bench["y"]
    ang = bench["angle"]
    rad = math.radians(ang)
    fx, fy = math.sin(rad), math.cos(rad)
    rx, ry = math.cos(rad), -math.sin(rad)
    seats = []
    for seat_idx, offset in enumerate(BENCH_SEAT_OFFSETS):
        sx = bx + rx * offset + fx * BENCH_SEAT_FORWARD
        sy = by + ry * offset + fy * BENCH_SEAT_FORWARD
        seats.append({
            "x": round(sx, 2),
            "y": round(sy, 2),
            "angle": round(ang, 1),
            "zone": bench["zone"],
            "benchId": bench["id"],
            "seatIndex": seat_idx,
        })
    return seats


def _build_plaza_benches_and_dwell_points(plaza_polys, context, blocked_geom):
    """Place symmetric, evenly spaced 3-seat stone benches across campus plazas and derive all sitting points from them."""
    benches = []
    dwell_points = []
    lib_cx = 304.35
    # Symmetric paired specs guarantee mirror balance across the main plaza axes.
    symmetric_pair_specs = {
        # Quang truong Thu vien Ta Quang Buu: 12 benches (36 seats) strictly symmetric about the main entrance axis x=304.35
        "1196399763": [
            # Front promenade row facing South (180 deg) toward central cross walkway & library facade
            ((lib_cx - 7.5, 577.3, 180.0), (lib_cx + 7.5, 577.3, 180.0)),
            ((lib_cx - 14.5, 577.3, 180.0), (lib_cx + 14.5, 577.3, 180.0)),
            ((lib_cx - 21.5, 577.3, 180.0), (lib_cx + 21.5, 577.3, 180.0)),
            # Back lawn row facing South (180 deg), symmetrically staggered
            ((lib_cx - 11.0, 587.4, 180.0), (lib_cx + 11.0, 587.4, 180.0)),
            ((lib_cx - 18.0, 587.4, 180.0), (lib_cx + 18.0, 587.4, 180.0)),
            # Central promenade pair flanking the main north-south walkway facing inward
            ((lib_cx - 4.4, 582.5, 90.0), (lib_cx + 4.4, 582.5, 270.0)),
        ],
        # Quang truong C1: 8 benches (24 seats) in two symmetric rows facing inward
        "1219188529": [
            ((184.0, 718.0, 90.0), (208.0, 718.0, 270.0)),
            ((184.0, 736.0, 90.0), (208.0, 736.0, 270.0)),
            ((184.0, 754.0, 90.0), (208.0, 754.0, 270.0)),
            ((184.0, 772.0, 90.0), (208.0, 772.0, 270.0)),
        ],
        # Quang truong nga 5: 4 benches (12 seats) facing inward symmetrically
        "1219188528": [
            ((190.5, 650.0, 90.0), (202.5, 650.0, 270.0)),
            ((190.5, 658.0, 90.0), (202.5, 658.0, 270.0)),
        ],
    }
    # Evenly spaced linear row specs for narrower strip plazas
    linear_row_specs = {
        "1207215772": [
            (128.0, 573.2, 0.0), (138.0, 573.2, 0.0), (148.0, 573.2, 0.0),
        ],
        "1207479209": [
            (114.0, 679.2, 0.0), (128.0, 679.2, 0.0), (142.0, 679.2, 0.0),
        ],
    }

    def add_bench(wid, zone_idx, bx, by, ang):
        bench = {
            "id": f"bench_{wid}_{zone_idx:02d}",
            "x": round(bx, 2),
            "y": round(by, 2),
            "angle": round(ang % 360.0, 1),
            "length": BENCH_LENGTH,
            "seats": len(BENCH_SEAT_OFFSETS),
            "zone": wid,
        }
        benches.append(bench)
        dwell_points.extend(_bench_seat_points(bench))

    for wid, raw_poly in sorted(plaza_polys):
        safe = raw_poly.intersection(context).difference(blocked_geom)
        if safe.is_empty or safe.area < 8.0:
            continue
        zone_idx = 0
        if wid in symmetric_pair_specs:
            for left_spec, right_spec in symmetric_pair_specs[wid]:
                l_fp = _bench_footprint(*left_spec)
                r_fp = _bench_footprint(*right_spec)
                if safe.covers(l_fp) and safe.covers(r_fp):
                    add_bench(wid, zone_idx, *left_spec)
                    zone_idx += 1
                    add_bench(wid, zone_idx, *right_spec)
                    zone_idx += 1
        elif wid in linear_row_specs:
            for spec in linear_row_specs[wid]:
                if safe.covers(_bench_footprint(*spec)):
                    add_bench(wid, zone_idx, *spec)
                    zone_idx += 1
    return benches, dwell_points


def _sample_dwell_points(plaza_polys, context, blocked_geom):
    _, dwell_points = _build_plaza_benches_and_dwell_points(plaza_polys, context, blocked_geom)
    return dwell_points


def _offset_polyline(pts, offset):
    """Offset a 2D polyline laterally (+offset = left of travel direction, -offset = right)."""
    if len(pts) < 2:
        return []
    out = []
    n = len(pts)
    for i in range(n):
        x, y = pts[i][0], pts[i][1]
        if i == 0:
            dx, dy = pts[1][0] - x, pts[1][1] - y
            seg_len = math.hypot(dx, dy)
            if seg_len < 1e-6:
                continue
            nx, ny = -dy / seg_len, dx / seg_len
            out.append((x + nx * offset, y + ny * offset))
        elif i == n - 1:
            dx, dy = x - pts[i - 1][0], y - pts[i - 1][1]
            seg_len = math.hypot(dx, dy)
            if seg_len < 1e-6:
                continue
            nx, ny = -dy / seg_len, dx / seg_len
            out.append((x + nx * offset, y + ny * offset))
        else:
            dx0, dy0 = x - pts[i - 1][0], y - pts[i - 1][1]
            dx1, dy1 = pts[i + 1][0] - x, pts[i + 1][1] - y
            l0, l1 = math.hypot(dx0, dy0), math.hypot(dx1, dy1)
            if l0 < 1e-6 or l1 < 1e-6:
                continue
            n0x, n0y = -dy0 / l0, dx0 / l0
            n1x, n1y = -dy1 / l1, dx1 / l1
            bx, by = n0x + n1x, n0y + n1y
            bl = math.hypot(bx, by)
            if bl < 1e-6:
                nx, ny = n0x, n0y
                scale = 1.0
            else:
                nx, ny = bx / bl, by / bl
                dot = nx * n0x + ny * n0y
                scale = min(1.6, 1.0 / max(0.45, dot))
            out.append((x + nx * offset * scale, y + ny * offset * scale))
    return out


def _trim_linestring(line, start_trim, end_trim):
    """Return sub-LineString trimmed by start_trim and end_trim metres, or None if too short."""
    total = line.length
    if total <= start_trim + end_trim + 0.6:
        return None
    d0 = max(0.0, start_trim)
    d1 = min(total, total - end_trim)
    if d1 - d0 < 0.6:
        return None
    pts = [line.interpolate(d0).coords[0]]
    cum = 0.0
    coords = list(line.coords)
    for p0, p1 in zip(coords, coords[1:]):
        seg = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        cum += seg
        if d0 < cum < d1:
            pts.append(p1)
    pts.append(line.interpolate(d1).coords[0])
    return LineString(pts) if len(pts) >= 2 else None


def _extract_linestrings(geom, min_len=0.8):
    if geom.is_empty:
        return []
    if geom.geom_type == "LineString":
        return [geom] if geom.length >= min_len else []
    res = []
    for sub in getattr(geom, "geoms", []):
        if sub.geom_type == "LineString" and sub.length >= min_len:
            res.append(sub)
    return res


def _build_road_markings(visual_net, original_sidewalks, crosswalks, campus_interior=None):
    """Generate QCVN 41:2019/BGTVT road markings (centerlines, lane dividers, stop lines, arrows).

    Excludes traffic-light stop lines and directional lane arrows inside university campus grounds.
    """
    lines = []
    arrows = []
    cw_union = unary_union([buffer_lane(cw["shape"], cw["width"] + 0.5) for cw in crosswalks]) if crosswalks else Polygon()
    edge_map = {e.getID(): e for e in visual_net.getEdges() if e.getFunction() == ""}
    major_names = {
        "Đường Đại Cồ Việt",
        "Đường Giải Phóng",
        "Phố Trần Đại Nghĩa",
        "Phố Tạ Quang Bửu",
        "Phố Lê Thanh Nghị",
    }

    def in_campus(geom):
        return campus_interior is not None and not campus_interior.is_empty and campus_interior.intersects(geom)

    def rounded_xy(coords):
        return [[round(float(x), 2), round(float(y), 2)] for x, y, *_ in coords]

    def emit_line(kind, geom, width):
        cleaned = geom.difference(cw_union) if not cw_union.is_empty else geom
        for seg in _extract_linestrings(cleaned, min_len=0.9):
            lines.append({"kind": kind, "shape": rounded_xy(seg.coords), "width": round(width, 2)})

    def veh_lanes_of(edge):
        return [
            l for l in edge.getLanes()
            if l.getID() not in original_sidewalks and (l.allows("passenger") or l.allows("motorcycle"))
        ]

    # 0. Exact stop lines & approach arrows for public street legs of signalized TDN intersection (GS_283127795).
    # Skip West campus leg (_c2) so no stop bar or directional arrow appears inside HUST campus.
    tdn_cws = [cw for cw in crosswalks if cw.get("id", "").startswith(":283127795_")]
    if tdn_cws:
        cx = sum((cw["shape"][0][0] + cw["shape"][-1][0]) * 0.5 for cw in tdn_cws) / len(tdn_cws)
        cy = sum((cw["shape"][0][1] + cw["shape"][-1][1]) * 0.5 for cw in tdn_cws) / len(tdn_cws)
        for cw in tdn_cws:
            if cw["id"].endswith("_c2"):
                continue
            p0, p1 = cw["shape"][0], cw["shape"][-1]
            mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
            cdx, cdy = p1[0] - p0[0], p1[1] - p0[1]
            clen = math.hypot(cdx, cdy)
            if clen < 2.0:
                continue
            tx, ty = cdx / clen, cdy / clen
            # Outward unit normal pointing away from junction center
            nx, ny = -ty, tx
            if nx * (mx - cx) + ny * (my - cy) < 0:
                nx, ny = -nx, -ny
            # Approaching travel vector is (-nx, -ny); right-hand side of approaching travel is (-ny, nx)
            rx, ry = -ny, nx
            # Ensure tx, ty aligns with right-hand side vector (rx, ry)
            if tx * rx + ty * ry < 0:
                tx, ty = -tx, -ty
            stop_dist = float(cw.get("width", 2.4)) * 0.5 + 1.45
            sx = mx + nx * stop_dist
            sy = my + ny * stop_dist
            half_w = clen * 0.5
            # Cover only the approaching half-carriageway (right-hand side of travel into junction)
            bar_start = (sx + tx * 0.15, sy + ty * 0.15)
            bar_end = (sx + tx * max(1.2, half_w - 0.25), sy + ty * max(1.2, half_w - 0.25))
            stop_geom = LineString([bar_start, bar_end])
            if not in_campus(stop_geom):
                lines.append({"kind": "stop_line", "shape": rounded_xy([bar_start, bar_end]), "width": 0.40})

            # Place crisp directional arrow ~4.8m behind the stop bar in the center of the approaching lane
            arr_dist = stop_dist + 4.8
            ax = mx + nx * arr_dist + tx * (half_w * 0.52)
            ay = my + ny * arr_dist + ty * (half_w * 0.52)
            if not in_campus(Point(ax, ay)):
                ang = math.atan2(-ny, -nx)
                arrows.append({
                    "x": round(ax, 2),
                    "y": round(ay, 2),
                    "angle": round(ang, 4),
                    "kind": "straight_left",
                })

    yellow_groups = {}
    for eid, edge in sorted(edge_map.items()):
        vlanes = veh_lanes_of(edge)
        if not vlanes:
            continue
        name = edge.getName() or ""
        opp_id = eid[1:] if eid.startswith("-") else "-" + eid
        opp_vlanes = veh_lanes_of(edge_map[opp_id]) if opp_id in edge_map else []
        has_opp = bool(opp_vlanes)
        to_node = edge.getToNode()
        from_node = edge.getFromNode()
        to_deg = len(_node_public_veh_legs(to_node)) if to_node else 0
        is_tdn_approach = to_node is not None and to_node.getID() == "283127795"

        # 1. Collect yellow centerlines on two-way undivided roads; chain across 2-leg straight-through nodes
        #    so suppressed mid-block crossings never cut gaps or leave tiny stubs in the centerline.
        if has_opp and eid < opp_id:
            inner_lane = vlanes[-1]
            c_pts = _offset_polyline(inner_lane.getShape(), float(inner_lane.getWidth()) * 0.5)
            if len(c_pts) >= 2 and from_node is not None and to_node is not None:
                use_double = len(vlanes) >= 2 and len(opp_vlanes) >= 2
                key = (source_id_str(eid), use_double)
                yellow_groups.setdefault(key, []).append({
                    "from": from_node.getID(),
                    "to": to_node.getID(),
                    "from_deg": len(_node_public_veh_legs(from_node)),
                    "to_deg": to_deg,
                    "pts": [(float(p[0]), float(p[1])) for p in c_pts],
                    "name": name,
                })

        # 2. White same-direction lane dividers on multi-lane carriageways
        if len(vlanes) >= 2:
            for lane_i in vlanes[:-1]:
                d_pts = _offset_polyline(lane_i.getShape(), float(lane_i.getWidth()) * 0.5)
                if len(d_pts) < 2:
                    continue
                d_line = _trim_linestring(LineString(d_pts), 0.8, 0.8)
                if d_line is None:
                    continue
                if d_line.length > 20.0 and (to_deg >= 3 or is_tdn_approach):
                    solid_len = min(14.0, d_line.length * 0.35)
                    dash_part = _trim_linestring(d_line, 0.0, solid_len)
                    solid_part = _trim_linestring(d_line, d_line.length - solid_len, 0.0)
                    if dash_part is not None:
                        emit_line("white_dashed", dash_part, 0.14)
                    if solid_part is not None:
                        emit_line("white_solid", solid_part, 0.14)
                else:
                    emit_line("white_dashed", d_line, 0.14)

        # 3. Stop line (vạch dừng) approaching major junctions outside GS_283127795
        if (not is_tdn_approach) and to_deg >= 3 and name in major_names:
            ref_line = LineString(vlanes[0].getShape())
            if ref_line.length >= 4.0:
                stop_back = 1.6
                r_line = LineString(vlanes[0].getShape())
                l_line = LineString(vlanes[-1].getShape())
                d_r = max(0.3, r_line.length - stop_back)
                d_l = max(0.3, l_line.length - stop_back)
                pr0 = r_line.interpolate(max(0.0, d_r - 0.4)).coords[0]
                pr1 = r_line.interpolate(d_r).coords[0]
                ux, uy = pr1[0] - pr0[0], pr1[1] - pr0[1]
                ul = math.hypot(ux, uy)
                if ul > 1e-5:
                    ux, uy = ux / ul, uy / ul
                    nx, ny = -uy, ux
                    p_right = (pr1[0] - nx * (float(vlanes[0].getWidth()) * 0.5 - 0.18), pr1[1] - ny * (float(vlanes[0].getWidth()) * 0.5 - 0.18))
                    pl1 = l_line.interpolate(d_l).coords[0]
                    p_left = (pl1[0] + nx * (float(vlanes[-1].getWidth()) * 0.5 - 0.18), pl1[1] + ny * (float(vlanes[-1].getWidth()) * 0.5 - 0.18))
                    stop_geom = LineString([p_right, p_left])
                    if (cw_union.is_empty or not stop_geom.intersects(cw_union)) and not in_campus(stop_geom):
                        lines.append({"kind": "stop_line", "shape": rounded_xy([p_right, p_left]), "width": 0.40})

        # 4. Directional lane arrows on multi-lane approaches to major junctions
        if (not is_tdn_approach) and to_deg >= 3 and name in major_names:
            for lane in vlanes:
                l_line = LineString(lane.getShape())
                if l_line.length < 11.0:
                    continue
                dirs = set()
                for conn in lane.getOutgoing():
                    d = conn.getDirection()
                    if d == "s":
                        dirs.add("s")
                    elif d in {"l", "L"}:
                        dirs.add("l")
                    elif d in {"r", "R"}:
                        dirs.add("r")
                if not dirs:
                    dirs.add("s")
                if "s" in dirs and "l" in dirs:
                    akind = "straight_left"
                elif "s" in dirs and "r" in dirs:
                    akind = "straight_right"
                elif dirs == {"l"}:
                    akind = "left"
                elif dirs == {"r"}:
                    akind = "right"
                else:
                    akind = "straight"
                dist_from_end = min(7.5, l_line.length * 0.42)
                d_pos = l_line.length - dist_from_end
                pt = l_line.interpolate(d_pos).coords[0]
                if not cw_union.is_empty and Point(pt).buffer(1.6).intersects(cw_union):
                    continue
                if in_campus(Point(pt)):
                    continue
                p_prev = l_line.interpolate(max(0.0, d_pos - 0.8)).coords[0]
                p_next = l_line.interpolate(min(l_line.length, d_pos + 0.8)).coords[0]
                ang = math.atan2(p_next[1] - p_prev[1], p_next[0] - p_prev[0])
                arrows.append({
                    "x": round(float(pt[0]), 2),
                    "y": round(float(pt[1]), 2),
                    "angle": round(float(ang), 4),
                    "kind": akind,
                })

    # Emit chained yellow centerlines (QCVN 41:2019: single yellow for 2-lane, double only for >=4-lane)
    for (_, use_double), segs in sorted(yellow_groups.items()):
        solid_kind = "yellow_double" if use_double else "yellow_solid"
        remaining = list(segs)
        while remaining:
            cur = remaining.pop(0)
            chain_pts = list(cur["pts"])
            head_node, head_deg = cur["from"], cur["from_deg"]
            tail_node, tail_deg = cur["to"], cur["to_deg"]
            chain_name = cur["name"]
            extended = True
            while extended:
                extended = False
                for idx, cand in enumerate(remaining):
                    # Append cand after tail across a 2-leg straight-through node
                    if tail_deg == 2 and cand["from"] == tail_node:
                        if math.hypot(chain_pts[-1][0] - cand["pts"][0][0], chain_pts[-1][1] - cand["pts"][0][1]) <= 8.0:
                            chain_pts.extend(cand["pts"])
                            tail_node, tail_deg = cand["to"], cand["to_deg"]
                            remaining.pop(idx)
                            extended = True
                            break
                    if tail_deg == 2 and cand["to"] == tail_node:
                        if math.hypot(chain_pts[-1][0] - cand["pts"][-1][0], chain_pts[-1][1] - cand["pts"][-1][1]) <= 8.0:
                            chain_pts.extend(reversed(cand["pts"]))
                            tail_node, tail_deg = cand["from"], cand["from_deg"]
                            remaining.pop(idx)
                            extended = True
                            break
                    # Prepend cand before head across a 2-leg straight-through node
                    if head_deg == 2 and cand["to"] == head_node:
                        if math.hypot(chain_pts[0][0] - cand["pts"][-1][0], chain_pts[0][1] - cand["pts"][-1][1]) <= 8.0:
                            chain_pts = list(cand["pts"]) + chain_pts
                            head_node, head_deg = cand["from"], cand["from_deg"]
                            remaining.pop(idx)
                            extended = True
                            break
                    if head_deg == 2 and cand["from"] == head_node:
                        if math.hypot(chain_pts[0][0] - cand["pts"][0][0], chain_pts[0][1] - cand["pts"][0][1]) <= 8.0:
                            chain_pts = list(reversed(cand["pts"])) + chain_pts
                            head_node, head_deg = cand["to"], cand["to_deg"]
                            remaining.pop(idx)
                            extended = True
                            break
            dedup_pts = [chain_pts[0]]
            for pt in chain_pts[1:]:
                if math.hypot(pt[0] - dedup_pts[-1][0], pt[1] - dedup_pts[-1][1]) > 0.02:
                    dedup_pts.append(pt)
            if len(dedup_pts) < 2:
                continue
            trimmed = _trim_linestring(LineString(dedup_pts), 0.7, 0.7)
            if trimmed is None:
                continue
            if trimmed.length <= 22.0:
                emit_line(solid_kind, trimmed, 0.15)
            else:
                solid_end = 10.0 if chain_name in major_names else 6.0
                s_head = _trim_linestring(trimmed, 0.0, trimmed.length - solid_end)
                s_mid = _trim_linestring(trimmed, solid_end, solid_end)
                s_tail = _trim_linestring(trimmed, trimmed.length - solid_end, 0.0)
                if s_head is not None:
                    emit_line(solid_kind, s_head, 0.15)
                if s_mid is not None:
                    emit_line("yellow_dashed", s_mid, 0.15)
                if s_tail is not None:
                    emit_line(solid_kind, s_tail, 0.15)

    return {"lines": lines, "arrows": arrows}


def _build_university_gates(net, nodes):
    """Build architectural university gates from real OSM gate locations and road orientations."""
    def xy_of(nid):
        return net.convertLonLat2XY(*nodes[nid])

    gates = []
    px, py = net.convertLonLat2XY(*nodes["7966635637"]) if "7966635637" in nodes else net.convertLonLat2XY(105.841615, 21.005099)
    gates.append({
        "id": "gate-hust-parabol",
        "name": "Cổng Parabol — ĐH Bách khoa Hà Nội",
        "university": "hust",
        "style": "parabol",
        "x": round(px, 2),
        "y": round(py, 2),
        "angle": 0.0,
        "span": 21.5,
        "hasMedianBooth": False,
        "hasBarrier": True,
        "signText": "ĐẠI HỌC BÁCH KHOA HÀ NỘI",
    })

    if "11180381340" in nodes and "11180381341" in nodes:
        x0, y0 = xy_of("11180381340")
        x1, y1 = xy_of("11180381341")
        gates.append({
            "id": "gate-hust-tdn",
            "name": "Cổng Trần Đại Nghĩa — ĐH Bách khoa Hà Nội",
            "university": "hust",
            "style": "hust_portal",
            "x": round((x0 + x1) * 0.5 + 4.1, 2),
            "y": round((y0 + y1) * 0.5, 2),
            "angle": 0.0,
            "span": 17.0,
            "hasMedianBooth": True,
            "hasBarrier": True,
            "signText": "ĐẠI HỌC BÁCH KHOA HÀ NỘI",
        })

    # Open-clearance overhead parking entrance gate at D3-D5 (columns strictly outside asphalt spur)
    gates.append({
        "id": "gate-hust-d3-parking",
        "name": "Cổng Nhà xe D3–D5",
        "university": "hust",
        "style": "parking_canopy",
        "x": 438.2,
        "y": 593.2,
        "angle": round(-math.pi * 0.5, 4),
        "span": 6.2,
        "hasMedianBooth": False,
        "hasBarrier": False,
        "signText": "NHÀ XE D3–D5",
    })

    spec_rows = [
        ("gate-hust-dcv-1", "Cổng số 1 Đại Cồ Việt", "7984241345", "hust", "hust_main", -math.pi * 0.5, 11.5, True, "ĐẠI HỌC BÁCH KHOA HÀ NỘI"),
        ("gate-hust-dcv-c7", "Cổng Parabol Đại Cồ Việt (C7–C9)", "7984241342", "hust", "parabol", -math.pi * 0.5, 12.2, True, "ĐẠI HỌC BÁCH KHOA HÀ NỘI"),
        ("gate-huce-gp-55", "Cổng chính ĐH Xây dựng (55 Giải Phóng)", "6854334906", "huce", "huce_main", 0.0, 12.6, True, "TRƯỜNG ĐẠI HỌC XÂY DỰNG HÀ NỘI"),
        ("gate-huce-tdn", "Cổng Trần Đại Nghĩa — ĐH Xây dựng", "6657853494", "huce", "huce_main", 0.0, 9.2, True, "ĐẠI HỌC XÂY DỰNG HÀ NỘI"),
    ]
    for gid, name, nid, univ, style, ang, span, has_bar, sign_text in spec_rows:
        if nid not in nodes:
            continue
        gx, gy = xy_of(nid)
        gates.append({
            "id": gid,
            "name": name,
            "university": univ,
            "style": style,
            "x": round(gx, 2),
            "y": round(gy, 2),
            "angle": round(ang, 4),
            "span": span,
            "hasMedianBooth": False,
            "hasBarrier": has_bar,
            "signText": sign_text,
        })
    return gates


def _build_campus_fences(source, nodes, net, context, road_surface, service_union, all_buildings_union, gates):
    """Build continuous university perimeter fences, opening only at official gates."""
    fences = []
    gate_cutouts = [
        Point(g["x"], g["y"]).buffer(g["span"] * 0.50 + (3.4 if g["id"] == "gate-hust-tdn" else 0.0))
        for g in gates
    ]
    # HUST main campus fence stays completely continuous except at official gates (Parabol, TDN, DCV) and asphalt roads
    hust_main_blocked = unary_union([
        road_surface.buffer(0.25),
        *gate_cutouts,
    ])
    other_campus_blocked = unary_union([
        road_surface.buffer(0.35),
        service_union.buffer(0.35),
        all_buildings_union.buffer(0.15),
        *gate_cutouts,
    ])

    campus_way_styles = {
        "1189683385": "hust_iron",   # HUST main campus only (no KTX fences)
        "217338578": "huce_wall",    # Trường ĐH Xây dựng Hà Nội (barrier=wall in OSM)
    }
    median_barrier_ways = {"1368031447", "1531161134", "1531161138"}

    def rounded_xy(coords):
        return [[round(float(x), 2), round(float(y), 2)] for x, y, *_ in coords]

    idx = 0
    for way in source.findall("way"):
        wid = way.attrib["id"]
        if wid not in campus_way_styles and wid not in median_barrier_ways:
            continue
        pts = [net.convertLonLat2XY(*nodes[nd.attrib["ref"]]) for nd in way.findall("nd") if nd.attrib["ref"] in nodes]
        if len(pts) < 2:
            continue
        if wid in median_barrier_ways:
            line = LineString(pts).intersection(context)
            for seg in _extract_linestrings(line, min_len=2.0):
                idx += 1
                fences.append({"id": f"fence-med-{wid}-{idx}", "style": "median_railing", "shape": rounded_xy(seg.coords)})
            continue
        if len(pts) < 4:
            continue
        poly = Polygon(pts).buffer(0)
        if poly.is_empty:
            continue
        inset = poly.buffer(-0.25)
        target_poly = inset if (not inset.is_empty and inset.geom_type == "Polygon") else poly
        style = campus_way_styles[wid]
        blocker = hust_main_blocked if wid == "1189683385" else other_campus_blocked
        ring = LineString(target_poly.exterior.coords).intersection(context).difference(blocker)
        for seg in _extract_linestrings(ring, min_len=2.0):
            idx += 1
            fences.append({"id": f"fence-{style}-{wid}-{idx}", "style": style, "shape": rounded_xy(seg.coords)})

    return fences


def export_map(net):
    net_xml_path = ROOT / "sumo/pilot.net.xml"
    if not hasattr(net, "_crossing_edges_map"):
        attach_crossing_edges(net, net_xml_path)
    xmin, ymin, xmax, ymax = net.getBoundary()
    context = box(xmin - 120, ymin - 120, xmax + 120, ymax + 120)
    data = {"bounds": list(context.bounds), "origin": [(xmin+xmax)/2, (ymin+ymax)/2],
            "networkId": hashlib.sha256(net_xml_path.read_bytes()).hexdigest(),
            "roads": [], "surfaces": [], "barriers": [], "junctions": [], "buildings": [], "water": [], "land": [], "labels": [], "signals": [],
            "crosswalks": [], "signalAssemblies": [],
            "attribution": "© OpenStreetMap contributors · Overture Maps Foundation", "title": "Vùng thí điểm các trục chính Bách–Kinh–Xây"}
    def rounded(points, precision=2):
        return [[round(float(x), precision), round(float(y), precision)] for x, y, *z in points]
    visual_imported, visual_net = build_visual_net()
    original_sidewalks = {lane.getID() for edge in visual_imported.getEdges(withInternal=True) for lane in edge.getLanes() if lane.getPermissions() == {"pedestrian"} and edge.getFunction() != "crossing"}
    active_crossing_ids, crosswalks, sim_to_visual, sim_crossings = _select_visual_crosswalks(visual_net, net, net_xml_path)
    signal_assemblies = _build_signal_assemblies(net, net_xml_path, sim_to_visual, sim_crossings)
    data["crosswalks"] = crosswalks
    data["signalAssemblies"] = signal_assemblies
    data["signals"] = [{"id": asm["id"], "nodeId": asm["nodeId"], "x": asm["x"], "y": asm["y"]} for asm in signal_assemblies]
    for edge in visual_net.getEdges(withInternal=True):
        function = edge.getFunction()
        if function in {"internal", "walkingarea"}:
            continue
        for lane in edge.getLanes():
            kind = lane_kind(lane, original_sidewalks, suppress_internal_crossings=True, active_crossing_ids=active_crossing_ids)
            data["roads"].append({"id": lane.getID(), "name": edge.getName(), "shape": rounded(lane.getShape()), "width": lane.getWidth(), "kind": kind})
    for node in visual_net.getNodes():
        if node.getType() == "internal":
            continue
        polygon = node.getShape()
        if len(polygon) >= 3:
            data["junctions"].append({"id": node.getID(), "shape": rounded(polygon)})
    def polygons(geometry, minimum_area=1, precision=2):
        if geometry.is_empty:
            return []
        pieces = [geometry] if geometry.geom_type == "Polygon" else list(getattr(geometry, "geoms", []))
        return [[rounded(p.exterior.coords, precision)] + [rounded(r.coords, precision) for r in p.interiors] for p in pieces if p.geom_type == "Polygon" and p.area > minimum_area]
    surf_map = surface_geometries(visual_net, original_sidewalks, suppress_internal_crossings=True, active_crossing_ids=active_crossing_ids)
    if crosswalks:
        surf_map["crossing"] = unary_union([buffer_lane(cw["shape"], cw["width"]) for cw in crosswalks])
        surf_map["road"] = unary_union([surf_map["road"], surf_map["crossing"].difference(surf_map["sidewalk"])])
    # Shorten the median strip behind Cong TDN (x=437.5..453.0) and fill the 10.8m2 gap right in front of the gate
    tdn_crossover = box(437.5, 602.0, 453.2, 610.2).difference(Point(437.5, 606.1).buffer(3.0))
    surf_map["road"] = unary_union([surf_map["road"], tdn_crossover.difference(surf_map["sidewalk"])])
    _shape_d3_parking_sidewalk(surf_map)
    _shape_tdn_gate_corners(surf_map)
    data["raisedMedians"] = []
    road_pieces = [surf_map["road"]] if surf_map["road"].geom_type == "Polygon" else list(getattr(surf_map["road"], "geoms", []))
    for rp in road_pieces:
        if rp.geom_type != "Polygon":
            continue
        for interior in rp.interiors:
            hp = Polygon(interior).buffer(0)
            if hp.is_empty or hp.area < 20.0:
                continue
            hcx, hcy = hp.centroid.x, hp.centroid.y
            if 42.0 <= hcx <= 445.0 and 598.0 <= hcy <= 622.0:
                for rings in polygons(hp, minimum_area=10.0, precision=2):
                    data["raisedMedians"].append({"polygons": rings})
    for kind, geometry in surf_map.items():
        min_area = 0.15 if kind == "sidewalk" else 1e-9
        for rings in polygons(set_precision(geometry, .000001), minimum_area=min_area, precision=6):
            data["surfaces"].append({"kind": kind, "polygons": rings})
    sumo_surfaces = unary_union(list(surf_map.values()))
    sim_imported = sumolib.net.readNet(str(ROOT / "sumo/pilot.import.net.xml"), withInternal=True)
    sim_sidewalks = {lane.getID() for edge in sim_imported.getEdges(withInternal=True) for lane in edge.getLanes() if lane.getPermissions() == {"pedestrian"} and edge.getFunction() != "crossing"}
    sim_surfaces = unary_union(list(surface_geometries(net, sim_sidewalks, suppress_internal_crossings=True).values()))
    source = ET.parse(ROOT / "map/map.osm").getroot()
    nodes = {n.attrib["id"]: (float(n.attrib["lon"]), float(n.attrib["lat"])) for n in source.findall("node")}
    hust_ways = {"1189683385", "1189683386", "1189683387", "1189683388", "1189683389", "1189683390", "1189683391", "1189683392", "1189683393", "1189683394", "210721031", "1237202846"}
    hust_polys = []
    campus_interior_polys = []
    osm_buildings = []
    osm_parts = []
    osm_waters = []
    osm_zones = {"lawn": [], "pitch": [], "parking": [], "plaza": []}
    osm_highways = []
    campus_plaza_polys = []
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
        if wid in CAMPUS_PLAZA_WAYS:
            campus_plaza_polys.append((wid, poly))
        if wid in hust_ways:
            hust_polys.append(poly)
        if wid in {"1189683385", "217338578"}:
            campus_interior_polys.append(poly)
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
    EXCLUDED_BUILDING_IDS = {"2c20e477-af2f-4cb7-81df-3fedda733699"}
    for layer, target in (("building", "buildings"), ("water", "water"), ("land_use", "land")):
        path = next((ROOT / "map").glob(f"*-{layer}-*.geojson"))
        features = json.loads(path.read_text(encoding="utf-8"))["features"]
        for index, feat in enumerate(features):
            if layer == "building" and str(feat.get("id", "")) in EXCLUDED_BUILDING_IDS:
                continue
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
    # 1. Expand raised tiled sidewalk across the entire D3 front plaza (between D3 facade & Đường đôi Bách khoa),
    #    subtracting D3's exact building footprint and roadway while keeping trees/benches intact with planter pits!
    d3_front_apron = (
        box(356.5, 582.4, 431.4, 599.8)
        .difference(all_buildings_union)
        .difference(surf_map["road"])
        .difference(D3_PARKING_DRIVEWAY_CUT)
    )
    # 2. Flush-fill all 4 recessed empty gaps along Phố Trần Đại Nghĩa so sidewalks meet the HUST iron fence (West)
    #    and KTX B8 / Highlands Coffee / ADCBook / KTX B7bis buildings (East) seamlessly with zero sunken gap!
    tdn_west_flush = (
        box(442.0, 530.0, 462.0, 740.0)
        .difference(hust_campus)
        .difference(all_buildings_union)
        .difference(surf_map["road"])
        .difference(D3_PARKING_DRIVEWAY_CUT)
        .difference(TDN_GATE_CORNER_CUT)
    )
    tdn_east_flush = (
        unary_union([
            box(456.0, 612.0, 474.2, 740.0),
            box(456.0, 530.0, 473.8, 602.0),
            box(460.0, 598.0, 473.2, 623.5),
        ])
        .difference(hust_campus)
        .difference(all_buildings_union)
        .difference(surf_map["road"])
    )
    extra_sidewalks = [g for g in (d3_front_apron, tdn_west_flush, tdn_east_flush) if not g.is_empty]
    if extra_sidewalks:
        surf_map["sidewalk"] = unary_union([surf_map["sidewalk"], *extra_sidewalks]).buffer(0)
        _shape_tdn_gate_corners(surf_map)
        data["surfaces"] = []
        for kind, geometry in surf_map.items():
            for rings in polygons(set_precision(geometry, .000001), minimum_area=1e-9, precision=6):
                data["surfaces"].append({"kind": kind, "polygons": rings})
    data["campusZones"] = []
    for zkind, zpolys in osm_zones.items():
        if not zpolys:
            continue
        merged_z = unary_union(zpolys).intersection(context).difference(all_buildings_union).difference(sumo_surfaces)
        for rings in polygons(merged_z, minimum_area=2.0):
            data["campusZones"].append({"kind": zkind, "polygons": rings})
    campus_scope = hust_campus
    service_parts, footway_parts = [], []
    for wid, line, tags in osm_highways:
        if not line.intersects(campus_scope):
            continue
        clipped_line = line.intersection(context).intersection(hust_campus)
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
    for edge in net.getEdges():
        if edge.getFunction() == "" and source_id(edge) in (SYNTHETIC_BLUE_WAYS | CAMPUS_BLUE_ROADS):
            for lane in edge.getLanes():
                if lane.allows("motorcycle"):
                    service_parts.append(buffer_lane(lane.getShape(), max(3.6, float(lane.getWidth()) + 0.8)))
    data["campusPaths"] = []
    service_union = unary_union(service_parts).intersection(context).intersection(hust_campus).difference(all_buildings_union).difference(sumo_surfaces) if service_parts else Polygon()
    footway_union = unary_union(footway_parts).intersection(context).intersection(hust_campus).difference(all_buildings_union).difference(sumo_surfaces).difference(service_union) if footway_parts else Polygon()
    for pkind, pgeom in (("service_road", service_union), ("footway", footway_union)):
        for rings in polygons(pgeom, minimum_area=1.5):
            data["campusPaths"].append({"kind": pkind, "polygons": rings})
    blocked_for_trees = unary_union([all_buildings_union.buffer(1.8), sumo_surfaces.buffer(1.2), service_union.buffer(1.0)])
    tree_pts = []
    d3_front_trees = []
    for n in source.findall("node"):
        if any(t.attrib["k"] == "natural" and t.attrib["v"] == "tree" for t in n.findall("tag")):
            tx, ty = net.convertLonLat2XY(float(n.attrib["lon"]), float(n.attrib["lat"]))
            pt = Point(tx, ty)
            if context.contains(pt) and not blocked_for_trees.contains(pt):
                if 356.0 <= tx <= 431.5 and 587.0 <= ty <= 597.0:
                    d3_front_trees.append([round(tx, 2), round(ty, 2)])
                else:
                    tree_pts.append([round(tx, 2), round(ty, 2)])
    # Thin trees along D3's front raised tiled plaza by half (keep every 2nd tree sorted West -> East)
    d3_front_trees.sort(key=lambda p: p[0])
    tree_pts.extend(d3_front_trees[::2])
    data["trees"] = tree_pts
    parking_union = unary_union(osm_zones["parking"]) if osm_zones["parking"] else Polygon()
    water_union = unary_union([covered_water] + [wp for _, wp, _ in osm_waters]) if (not covered_water.is_empty or osm_waters) else Polygon()
    dwell_blocked = unary_union([
        all_buildings_union.buffer(2.0),
        water_union.buffer(2.0),
        sumo_surfaces.buffer(1.2),
        sim_surfaces.buffer(1.2),
        service_union.buffer(1.2),
        parking_union.buffer(1.5),
        *[Point(tx, ty).buffer(0.9) for tx, ty in tree_pts],
    ])
    data["benches"], data["dwellPoints"] = _build_plaza_benches_and_dwell_points(campus_plaza_polys, context, dwell_blocked)
    campus_interior = unary_union(campus_interior_polys) if campus_interior_polys else Polygon()
    data["roadMarkings"] = _build_road_markings(visual_net, original_sidewalks, crosswalks, campus_interior=campus_interior)
    data["gates"] = _build_university_gates(net, nodes)
    data["fences"] = _build_campus_fences(source, nodes, net, context, surf_map["road"], service_union, all_buildings_union, data["gates"])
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
    if (ROOT / "web/dist").exists():
        save_json(ROOT / "web/dist/map.json", data)
    counts = {key: len(data[key]) for key in ("roads", "surfaces", "barriers", "junctions", "buildings", "water", "land", "signals", "crosswalks", "signalAssemblies", "benches", "dwellPoints", "fences", "gates")}
    counts["roadMarkingLines"] = len(data["roadMarkings"]["lines"])
    counts["roadMarkingArrows"] = len(data["roadMarkings"]["arrows"])
    return counts


def main():
    (ROOT / "sumo").mkdir(exist_ok=True)
    assumptions, way_count, provenance = filtered_osm()
    command = convert()
    write_config()
    net = sumolib.net.readNet(str(ROOT / "sumo/pilot.net.xml"), withInternal=True, withPrograms=True)
    attach_crossing_edges(net, ROOT / "sumo/pilot.net.xml")
    coverage = check_coverage(net)
    route_counts = route_pools(net)
    geometry_counts = export_map(net)
    validation = validate_routes()
    dwell_points = json.loads((ROOT / "web/public/map.json").read_text(encoding="utf-8")).get("dwellPoints", [])
    network_id = hashlib.sha256((ROOT / "sumo/pilot.net.xml").read_bytes()).hexdigest()
    for entry in provenance:
        entry["url"] = f"https://www.openstreetmap.org/way/{entry['id']}"
        if entry["id"] in CONNECTORS | CAMPUS_SPINES:
            entry["auditCheckedAt"] = "2026-11-02"
    report = {"source": "map/map.osm", "scope": CLIPS, "osmWays": way_count, "netBounds": net.getBoundary(), "netOffset": net.getLocationOffset(), "routes": route_counts, "geometry": geometry_counts, "command": command,
              "networkId": network_id, "routesSha256": hashlib.sha256((ROOT / "sumo/pilot.routes.json").read_bytes()).hexdigest(),
              "sourceSha256": hashlib.sha256((ROOT / "map/map.osm").read_bytes()).hexdigest(), "builtAt": datetime.now(timezone(timedelta(hours=7))).isoformat(), "sourceWays": provenance,
              "assumptions": assumptions, "validation": validation, "coverage": coverage, "dwellPoints": dwell_points,
              "limits": ["Synthetic demand; not calibrated Hanoi traffic", "Only the 12 requested connector/spine OSM versions were checked online on 2026-11-02; other source ways retain local snapshot provenance", "Sidewalks are contiguous demo lanes replacing separate OSM footways; exact generated walkingarea polygons are included", "Missing lane widths=3.2m, sidewalks=2m, lanes=2, speed=40km/h (campus default20km/h)", "37731470 gate is open in this build: cars, motorcycles and pedestrians may cross it, while on-site access rights remain unverified; destination-only Nguyen Hien has no public car transit", "Nguyen Hien 28924715 retains car access but has no car OD at its destination-only boundary with1460717681; car route pools do not enter it", "Campus spine36730545 ends at parking_aisle1106598502 outside the selected pilot; no motorcycle OD or invented turnaround is added there", "Signals retain OSM locations but static programs are generated, not surveyed", "Building heights are estimated unless explicitly provided"]}
    save_json(ROOT / "sumo/pilot.manifest.json", report)
    print(json.dumps({"routes":route_counts,"geometry":geometry_counts,"osmWays":way_count},ensure_ascii=False))


if __name__ == "__main__":
    main()
