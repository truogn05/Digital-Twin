"""Core compiler, SUMO route solver, validator, and XML store for net-build/."""
from __future__ import annotations

import argparse
from datetime import datetime, timedelta, timezone
import hashlib
import heapq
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

NET_BUILD_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = NET_BUILD_DIR.parent
SUMO_DIR = PROJECT_ROOT / "sumo"
WEB_MAP_JSON = PROJECT_ROOT / "web" / "public" / "map.json"
DATA_DIR = NET_BUILD_DIR / "data"
HISTORY_DIR = NET_BUILD_DIR / "history"
BACKUP_DIR = NET_BUILD_DIR / "backup_original"

SNAPSHOT_PATH = DATA_DIR / "network_snapshot.json"
CUSTOM_XML_PATH = NET_BUILD_DIR / "custom_routes.xml"
PREVIEW_ROU_PATH = NET_BUILD_DIR / "preview.rou.xml"
PREVIEW_JSON_PATH = NET_BUILD_DIR / "pilot.routes.preview.json"

KINDS = ("motorcycle", "car", "pedestrian")
KIND_TO_VCLASS = {
    "motorcycle": "motorcycle",
    "car": "passenger",
    "pedestrian": "pedestrian",
}
VALID_FLOW_DIRS = ("inbound", "outbound", "two_way", "external")
VALID_FOCUSES = ("campus_core", "ktx", "gate_surrounding", "perimeter")

# Mirrors build_network.py core zone rules so new/edited routes get accurate inCoreFocus defaults.
KTX_FOCUS_WAYS = frozenset({
    "596802431", "1222990805", "897520484", "12229908061", "12229908062",
    "708550654", "1106598535", "1272194481",
})
CORE_OUTER_EXCLUDED_WAYS = frozenset({
    "704626470", "704626468", "704626467", "709685353",
    "838425491", "838425490", "37370973", "37370971", "962177672", "711379743", "711379742", "708964307", "708964308",
    "946030627", "946030639", "708533143", "704606544", "704606545", "946030659",
    "838419179", "838419180", "838419181", "838419182", "838419183", "838419184", "838419185",
    "38107924", "36730546", "1460717681", "28924692", "28924715", "28924719",
    "163843398", "163843399", "953227384", "953227387", "702906185", "813363002", "947077277",
    "179997645", "856290146", "9990000005",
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
TDN_WAYS = frozenset({"1231582014", "37731777", "856290137", "856290140", "37731470"})
TDN_EDGES = frozenset({
    "1231582014#2", "-1231582014#2",
    "37731777#0", "-37731777#0",
    "856290137#0", "856290140#3",
    "37731470#4", "-37731470#4",
})


def _ensure_sumo_tools() -> None:
    candidates = []
    if os.environ.get("SUMO_HOME"):
        candidates.append(Path(os.environ["SUMO_HOME"]) / "tools")
    for binary in ("sumo", "netconvert"):
        found = shutil.which(binary)
        if found:
            candidates.append(Path(found).resolve().parents[1] / "tools")
    candidates.extend([
        Path(r"C:\Program Files (x86)\SUMO\tools"),
        Path(r"C:\Program Files\Eclipse\Sumo\tools"),
        Path(r"C:\Program Files\SUMO\tools"),
    ])
    for path in candidates:
        if path.is_dir() and str(path) not in sys.path:
            sys.path.append(str(path))
            break


_ensure_sumo_tools()
import sumolib  # noqa: E402


def now_iso() -> str:
    return datetime.now(timezone(timedelta(hours=7))).isoformat(timespec="seconds")


def source_id_str(eid: str) -> str:
    return eid.lstrip("-").split("#")[0].split(".")[0]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def atomic_write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp_path.write_text(text, encoding="utf-8")
    for attempt in range(5):
        try:
            os.replace(tmp_path, path)
            return
        except OSError:
            if attempt == 4:
                tmp_path.unlink(missing_ok=True)
                raise
            time.sleep(0.12)


def atomic_write_json(path: Path, value, *, indent: int | None = None) -> None:
    if indent is None:
        payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    else:
        payload = json.dumps(value, ensure_ascii=False, indent=indent)
    atomic_write_text(path, payload)


def atomic_write_xml(path: Path, root: ET.Element) -> None:
    ET.indent(root, space="  ")
    xml_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    atomic_write_text(path, xml_bytes.decode("utf-8") + "\n")


def is_core_focus_route(route_edges: list[str], category: str | None = None) -> bool:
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


def _edge_sort_key(edge_id: str, reverse_idx: bool = False):
    body = edge_id.lstrip("-")
    if "#" in body:
        idx_part, _, off_part = body.partition("#")[2].partition(".")
    else:
        idx_part, _, off_part = "0", *body.partition(".")[1:]
    try:
        idx_val = int(idx_part or 0)
    except ValueError:
        idx_val = 0
    try:
        off_val = float(off_part or 0.0)
    except ValueError:
        off_val = 0.0
    return (-idx_val if reverse_idx else idx_val, off_val)


def _polyline_mid_and_dir(pts: list[list[float]]):
    if len(pts) < 2:
        p = pts[0] if pts else [0.0, 0.0]
        return [round(p[0], 1), round(p[1], 1)], [1.0, 0.0]
    seg_lens = []
    total = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0)
        seg_lens.append(d)
        total += d
    if total <= 1e-6:
        return [round(pts[0][0], 1), round(pts[0][1], 1)], [1.0, 0.0]
    half = total * 0.5
    acc = 0.0
    for idx, d in enumerate(seg_lens):
        if acc + d >= half or idx == len(seg_lens) - 1:
            t = (half - acc) / d if d > 1e-6 else 0.5
            x0, y0 = pts[idx]
            x1, y1 = pts[idx + 1]
            mx = x0 + t * (x1 - x0)
            my = y0 + t * (y1 - y0)
            dx = (x1 - x0) / d if d > 1e-6 else 1.0
            dy = (y1 - y0) / d if d > 1e-6 else 0.0
            return [round(mx, 1), round(my, 1)], [round(dx, 3), round(dy, 3)]
        acc += d
    return [round(pts[0][0], 1), round(pts[0][1], 1)], [1.0, 0.0]


def _point_to_polyline_dist_and_dir(px: float, py: float, pts: list[list[float]]):
    best_dist = float("inf")
    best_dir = (1.0, 0.0)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        vx, vy = x1 - x0, y1 - y0
        len2 = vx * vx + vy * vy
        if len2 <= 1e-9:
            d = math.hypot(px - x0, py - y0)
            if d < best_dist:
                best_dist = d
            continue
        t = max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / len2))
        cx, cy = x0 + t * vx, y0 + t * vy
        d = math.hypot(px - cx, py - cy)
        if d < best_dist:
            best_dist = d
            mag = math.sqrt(len2)
            best_dir = (vx / mag, vy / mag)
    return best_dist, best_dir


def _way_group(hw: str, allows: list[str]) -> tuple[str, float]:
    if hw in ("primary", "primary_link", "secondary"):
        return "major", 6.2
    if hw in ("tertiary", "residential"):
        return "mid", 4.8
    if hw == "footway" or allows == ["pedestrian"]:
        return "walk", 1.8
    return "minor", 3.2


def _safe_positions(norm_edges, subkind: str = "") -> tuple[float, float, float]:
    start_len = max(0.2, float(norm_edges[0].getLength()))
    end_len = max(0.2, float(norm_edges[-1].getLength()))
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


def _ped_enter_cost(edge) -> float:
    fn = edge.getFunction()
    if fn == "":
        return max(0.5, float(edge.getLength()))
    if fn == "crossing":
        return max(0.5, float(edge.getLength()))
    return 0.2


def _ped_edge_was(edge):
    in_was = sorted({w.getID() for w in edge.getIncoming() if w.getFunction() == "walkingarea"})
    out_was = sorted({w.getID() for w in edge.getOutgoing() if w.getFunction() == "walkingarea"})
    return in_was, out_was


def _build_pedestrian_graph(net):
    adj = {}
    for edge in net.getEdges(withInternal=True):
        fn = edge.getFunction()
        if fn not in ("", "crossing") or not edge.allows("pedestrian"):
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


def _ped_reconstruct(parents, end_state):
    edges = []
    cur = end_state
    while cur in parents:
        prev_state, edge = parents[cur]
        edges.append(edge)
        cur = prev_state
    edges.reverse()
    return edges


def _ped_via_path(adj, groups, prefer_rev_start: bool = False):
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


class RouteEngine:
    """Loaded SUMO network, snapshot builder, solver, XML store, and Save/Apply controller."""

    def __init__(self, project_root: Path | None = None, net_build_dir: Path | None = None):
        self.project_root = Path(project_root) if project_root else PROJECT_ROOT
        self.sumo_dir = self.project_root / "sumo"
        self.web_map_json = self.project_root / "web" / "public" / "map.json"
        self.net_build_dir = Path(net_build_dir) if net_build_dir else NET_BUILD_DIR
        self.data_dir = self.net_build_dir / "data"
        self.history_dir = self.net_build_dir / "history"
        self.backup_dir = self.net_build_dir / "backup_original"
        self.snapshot_path = self.data_dir / "network_snapshot.json"
        self.custom_xml_path = self.net_build_dir / "custom_routes.xml"
        self.preview_rou_path = self.net_build_dir / "preview.rou.xml"
        self.preview_json_path = self.net_build_dir / "pilot.routes.preview.json"

        self.net_xml_path = self.sumo_dir / "pilot.net.xml"
        self.routes_json_path = self.sumo_dir / "pilot.routes.json"
        self.manifest_json_path = self.sumo_dir / "pilot.manifest.json"
        self.sumocfg_path = self.sumo_dir / "pilot.sumocfg"
        self.types_rou_path = self.sumo_dir / "pilot.types.rou.xml"

        if not self.net_xml_path.exists():
            raise FileNotFoundError(f"Không tìm thấy mạng SUMO: {self.net_xml_path}")

        self.network_id = sha256_file(self.net_xml_path)
        self.net = sumolib.net.readNet(str(self.net_xml_path), withInternal=True)
        self.ped_adj = _build_pedestrian_graph(self.net)
        self._edge_shapes: dict[str, list[list[float]]] = {}
        self._normal_edges: dict[str, object] = {}
        self._edges_by_way: dict[str, list[str]] = {}
        for edge in self.net.getEdges():
            if edge.getFunction() != "":
                continue
            eid = edge.getID()
            self._normal_edges[eid] = edge
            pts = [[round(float(x), 2), round(float(y), 2)] for x, y, *_ in edge.getShape()]
            self._edge_shapes[eid] = pts
            wid = source_id_str(eid)
            self._edges_by_way.setdefault(wid, []).append(eid)

        self._snapshot_cache = None

    # ------------------------------------------------------------------
    # Network snapshot for HTML SVG editor
    # ------------------------------------------------------------------
    def build_network_snapshot(self, force: bool = False) -> dict:
        if self._snapshot_cache is not None and not force:
            return self._snapshot_cache
        if not force and self.snapshot_path.exists():
            try:
                cached = json.loads(self.snapshot_path.read_text(encoding="utf-8"))
                if cached.get("networkId") == self.network_id and cached.get("version") == 1:
                    self._snapshot_cache = cached
                    return cached
            except (OSError, ValueError):
                pass

        manifest = {}
        if self.manifest_json_path.exists():
            manifest = json.loads(self.manifest_json_path.read_text(encoding="utf-8"))
        way_meta = {}
        for entry in manifest.get("sourceWays", []):
            wid = str(entry.get("derivedId") or entry.get("id") or "")
            if wid:
                way_meta[wid] = entry.get("tags", {})

        xmin, ymin, xmax, ymax = [round(float(v), 2) for v in self.net.getBoundary()]
        edges_out = []
        ways_map: dict[str, dict] = {}

        for eid in sorted(self._normal_edges):
            edge = self._normal_edges[eid]
            wid = source_id_str(eid)
            tags = way_meta.get(wid, {})
            hw = tags.get("highway", "")
            allows = []
            if edge.allows("passenger"):
                allows.append("car")
            if edge.allows("motorcycle"):
                allows.append("motorcycle")
            if edge.allows("pedestrian"):
                allows.append("pedestrian")
            pts = [[round(p[0], 1), round(p[1], 1)] for p in self._edge_shapes[eid]]
            mid, udir = _polyline_mid_and_dir(pts)
            group, width = _way_group(hw, allows)
            direction = "-" if eid.startswith("-") else "+"
            name = edge.getName() or tags.get("name", "")
            e_rec = {
                "id": eid,
                "wayId": wid,
                "dir": direction,
                "name": name,
                "fromNode": edge.getFromNode().getID(),
                "toNode": edge.getToNode().getID(),
                "len": round(float(edge.getLength()), 1),
                "speed": round(float(edge.getSpeed()), 1),
                "lanes": edge.getLaneNumber(),
                "allows": allows,
                "g": group,
                "w": width,
                "pts": pts,
                "mid": mid,
                "udir": udir,
            }
            edges_out.append(e_rec)

            w_rec = ways_map.setdefault(wid, {
                "id": wid,
                "name": name,
                "hw": hw or ("footway" if group == "walk" else "service"),
                "g": group,
                "w": width,
                "allows": set(),
                "fwdEdges": [],
                "revEdges": [],
                "len": 0.0,
            })
            if not w_rec["name"] and name:
                w_rec["name"] = name
            w_rec["allows"].update(allows)
            if direction == "+":
                w_rec["fwdEdges"].append(eid)
                w_rec["len"] += float(edge.getLength())
            else:
                w_rec["revEdges"].append(eid)

        ways_out = []
        for wid, w_rec in sorted(ways_map.items(), key=lambda kv: (kv[1]["name"] or "\uffff", kv[0])):
            fwd = sorted(w_rec["fwdEdges"], key=lambda x: _edge_sort_key(x, reverse_idx=False))
            rev = sorted(w_rec["revEdges"], key=lambda x: _edge_sort_key(x, reverse_idx=True))
            rep_edges = fwd or rev
            if not w_rec["fwdEdges"]:
                w_rec["len"] = sum(float(self._normal_edges[e].getLength()) for e in rev)
            pts = []
            for eid in rep_edges:
                e_pts = self._edge_shapes[eid]
                if not pts:
                    pts.extend([[round(p[0], 1), round(p[1], 1)] for p in e_pts])
                else:
                    pts.extend([[round(p[0], 1), round(p[1], 1)] for p in e_pts[1:]])
            ways_out.append({
                "id": wid,
                "name": w_rec["name"],
                "hw": w_rec["hw"],
                "g": w_rec["g"],
                "w": w_rec["w"],
                "allows": sorted(w_rec["allows"]),
                "oneway": not (bool(fwd) and bool(rev)),
                "fwdEdges": fwd,
                "revEdges": rev,
                "len": round(w_rec["len"], 1),
                "pts": pts,
            })

        buildings_out = []
        labels_out = []
        if self.web_map_json.exists():
            try:
                map_data = json.loads(self.web_map_json.read_text(encoding="utf-8"))
                labels_out = [
                    {"text": lb["text"], "x": round(float(lb["x"]), 1), "y": round(float(lb["y"]), 1)}
                    for lb in map_data.get("labels", [])
                    if lb.get("text")
                ]
                pad = 35.0
                for b in map_data.get("buildings", []):
                    polys = b.get("polygons") or []
                    if not polys or not polys[0]:
                        continue
                    ring = polys[0]
                    xs = [p[0] for p in ring]
                    ys = [p[1] for p in ring]
                    if max(xs) < xmin - pad or min(xs) > xmax + pad or max(ys) < ymin - pad or min(ys) > ymax + pad:
                        continue
                    # Downsample overly dense rings lightly for snappy SVG rendering
                    step = 2 if len(ring) > 30 else 1
                    pts = [[round(float(p[0]), 1), round(float(p[1]), 1)] for p in ring[::step]]
                    cx = round(sum(xs) / len(xs), 1)
                    cy = round(sum(ys) / len(ys), 1)
                    buildings_out.append({
                        "name": b.get("name", ""),
                        "isHust": bool(b.get("isHust")),
                        "pts": pts,
                        "c": [cx, cy],
                    })
            except (OSError, ValueError):
                pass

        snapshot = {
            "version": 1,
            "networkId": self.network_id,
            "bounds": [xmin, ymin, xmax, ymax],
            "edges": edges_out,
            "ways": ways_out,
            "buildings": buildings_out,
            "labels": labels_out,
        }
        atomic_write_json(self.snapshot_path, snapshot)
        self._snapshot_cache = snapshot
        return snapshot

    # ------------------------------------------------------------------
    # XML <-> Workspace serialization
    # ------------------------------------------------------------------
    def _route_dict_from_pilot_json(self, kind: str, route: dict) -> dict:
        edges = list(route.get("edges") or [])
        return {
            "id": str(route["id"]),
            "kind": kind,
            "source": "builtin",
            "enabled": True,
            "inCoreFocus": bool(route.get("inCoreFocus", is_core_focus_route(edges, kind))),
            "edges": edges,
            "crossings": list(route.get("crossings") or []),
            "waypoints": [],
            "startPos": float(route.get("startPos", 0.0)),
            "maxStartPos": float(route.get("maxStartPos", route.get("startPos", 0.0))),
            "endPos": float(route.get("endPos", 0.0)),
            "subkind": str(route.get("subkind", "external")),
            "flowDir": str(route.get("flowDir", "external")),
            "flowRole": str(route.get("flowRole", route.get("subkind", "external"))),
            "focus": str(route.get("focus", "campus_core")),
            "parkingId": str(route.get("parkingId", "")) if route.get("parkingId") else "",
            "crossCluster": str(route.get("crossCluster", "")) if route.get("crossCluster") else "",
            "campusOnly": bool(route.get("campusOnly", False)),
            "gateHotspot": bool(route.get("gateHotspot", False)),
            "tdnHotspot": bool(route.get("tdnHotspot", False)),
            "weight": int(route.get("weight", 1)),
            "note": str(route.get("note", "")),
        }

    def workspace_from_project_routes(self) -> dict:
        raw = json.loads(self.routes_json_path.read_text(encoding="utf-8"))
        routes = []
        for kind in KINDS:
            for r in raw.get(kind, []):
                routes.append(self._route_dict_from_pilot_json(kind, r))
        return {
            "version": 1,
            "networkId": self.network_id,
            "updatedAt": now_iso(),
            "routes": routes,
            "pointNotes": [],
            "wayNotes": [],
            "sketchArrows": [],
        }

    def workspace_to_xml_element(self, workspace: dict) -> ET.Element:
        root = ET.Element(
            "netBuild",
            version="1",
            networkId=str(workspace.get("networkId") or self.network_id),
            updatedAt=str(workspace.get("updatedAt") or now_iso()),
        )
        routes_el = ET.SubElement(root, "routes")
        for r in workspace.get("routes", []):
            attrs = {
                "id": str(r["id"]),
                "kind": str(r["kind"]),
                "source": str(r.get("source", "custom")),
                "enabled": "true" if r.get("enabled", True) else "false",
                "inCoreFocus": "true" if r.get("inCoreFocus", True) else "false",
                "edges": " ".join(r.get("edges") or []),
                "startPos": str(round(float(r.get("startPos", 0.0)), 3)),
                "maxStartPos": str(round(float(r.get("maxStartPos", r.get("startPos", 0.0))), 3)),
                "endPos": str(round(float(r.get("endPos", 0.0)), 3)),
                "subkind": str(r.get("subkind", "campus_transit")),
                "flowDir": str(r.get("flowDir", "two_way")),
                "flowRole": str(r.get("flowRole", r.get("subkind", "campus_transit"))),
                "focus": str(r.get("focus", "campus_core")),
                "weight": str(max(1, int(r.get("weight", 1)))),
            }
            if r.get("crossings"):
                attrs["crossings"] = " ".join(r["crossings"])
            if r.get("waypoints"):
                attrs["waypoints"] = " ".join(r["waypoints"])
            if r.get("parkingId"):
                attrs["parkingId"] = str(r["parkingId"])
            if r.get("crossCluster"):
                attrs["crossCluster"] = str(r["crossCluster"])
            if r.get("campusOnly"):
                attrs["campusOnly"] = "true"
            if r.get("gateHotspot"):
                attrs["gateHotspot"] = "true"
            if r.get("tdnHotspot"):
                attrs["tdnHotspot"] = "true"
            if r.get("note"):
                attrs["note"] = str(r["note"])
            ET.SubElement(routes_el, "route", **attrs)

        ann_el = ET.SubElement(root, "annotations")
        for pn in workspace.get("pointNotes", []):
            attrs = {
                "id": str(pn["id"]),
                "x": str(round(float(pn["x"]), 2)),
                "y": str(round(float(pn["y"]), 2)),
                "tag": str(pn.get("tag", "general")),
                "title": str(pn.get("title", "")),
                "text": str(pn.get("text", "")),
            }
            if pn.get("createdAt"):
                attrs["createdAt"] = str(pn["createdAt"])
            ET.SubElement(ann_el, "pointNote", **attrs)

        for wn in workspace.get("wayNotes", []):
            attrs = {
                "wayId": str(wn["wayId"]),
                "tag": str(wn.get("tag", "general")),
                "text": str(wn.get("text", "")),
            }
            if wn.get("updatedAt"):
                attrs["updatedAt"] = str(wn["updatedAt"])
            ET.SubElement(ann_el, "wayNote", **attrs)

        arrows_el = ET.SubElement(root, "sketchArrows")
        for ar in workspace.get("sketchArrows", []):
            pts_str = " ".join(f"{round(float(p[0]), 2)},{round(float(p[1]), 2)}" for p in (ar.get("points") or []))
            attrs = {
                "id": str(ar["id"]),
                "kind": str(ar.get("kind", "any")),
                "color": str(ar.get("color", "#f43f5e")),
                "style": str(ar.get("style", "solid")),
                "points": pts_str,
                "label": str(ar.get("label", "")),
                "note": str(ar.get("note", "")),
            }
            if ar.get("linkedRouteId"):
                attrs["linkedRouteId"] = str(ar["linkedRouteId"])
            ET.SubElement(arrows_el, "arrow", **attrs)

        return root

    def xml_text_to_workspace(self, xml_text: str) -> dict:
        root = ET.fromstring(xml_text)
        if root.tag != "netBuild":
            raise ValueError("File XML không hợp lệ: thẻ gốc phải là <netBuild>.")

        def _as_bool(val, default=False):
            if val is None:
                return default
            return str(val).strip().lower() in ("true", "1", "yes")

        routes = []
        routes_el = root.find("routes")
        if routes_el is not None:
            for r in routes_el.findall("route"):
                a = r.attrib
                kind = a.get("kind", "")
                if kind not in KINDS:
                    raise ValueError(f"Loại đối tượng không hợp lệ trên route {a.get('id')}: {kind}")
                edges = [tok for tok in a.get("edges", "").split() if tok]
                routes.append({
                    "id": str(a["id"]),
                    "kind": kind,
                    "source": a.get("source", "custom"),
                    "enabled": _as_bool(a.get("enabled"), True),
                    "inCoreFocus": _as_bool(a.get("inCoreFocus"), is_core_focus_route(edges, kind)),
                    "edges": edges,
                    "crossings": [tok for tok in a.get("crossings", "").split() if tok],
                    "waypoints": [tok for tok in a.get("waypoints", "").split() if tok],
                    "startPos": float(a.get("startPos", "0")),
                    "maxStartPos": float(a.get("maxStartPos", a.get("startPos", "0"))),
                    "endPos": float(a.get("endPos", "0")),
                    "subkind": a.get("subkind", "campus_transit"),
                    "flowDir": a.get("flowDir", "two_way"),
                    "flowRole": a.get("flowRole", a.get("subkind", "campus_transit")),
                    "focus": a.get("focus", "campus_core"),
                    "parkingId": a.get("parkingId", ""),
                    "crossCluster": a.get("crossCluster", ""),
                    "campusOnly": _as_bool(a.get("campusOnly"), False),
                    "gateHotspot": _as_bool(a.get("gateHotspot"), False),
                    "tdnHotspot": _as_bool(a.get("tdnHotspot"), False),
                    "weight": max(1, int(float(a.get("weight", "1")))),
                    "note": a.get("note", ""),
                })

        point_notes = []
        way_notes = []
        ann_el = root.find("annotations")
        if ann_el is not None:
            for pn in ann_el.findall("pointNote"):
                a = pn.attrib
                point_notes.append({
                    "id": str(a["id"]),
                    "x": float(a["x"]),
                    "y": float(a["y"]),
                    "tag": a.get("tag", "general"),
                    "title": a.get("title", ""),
                    "text": a.get("text", ""),
                    "createdAt": a.get("createdAt", ""),
                })
            for wn in ann_el.findall("wayNote"):
                a = wn.attrib
                way_notes.append({
                    "wayId": str(a["wayId"]),
                    "tag": a.get("tag", "general"),
                    "text": a.get("text", ""),
                    "updatedAt": a.get("updatedAt", ""),
                })

        arrows = []
        arrows_el = root.find("sketchArrows")
        if arrows_el is not None:
            for ar in arrows_el.findall("arrow"):
                a = ar.attrib
                pts = []
                for pair in a.get("points", "").split():
                    if "," in pair:
                        xs, ys = pair.split(",", 1)
                        pts.append([float(xs), float(ys)])
                arrows.append({
                    "id": str(a["id"]),
                    "kind": a.get("kind", "any"),
                    "color": a.get("color", "#f43f5e"),
                    "style": a.get("style", "solid"),
                    "points": pts,
                    "label": a.get("label", ""),
                    "note": a.get("note", ""),
                    "linkedRouteId": a.get("linkedRouteId", ""),
                })

        return {
            "version": int(root.attrib.get("version", "1")),
            "networkId": root.attrib.get("networkId", self.network_id),
            "updatedAt": root.attrib.get("updatedAt", now_iso()),
            "routes": routes,
            "pointNotes": point_notes,
            "wayNotes": way_notes,
            "sketchArrows": arrows,
        }

    def load_or_init_workspace(self) -> dict:
        if self.custom_xml_path.exists():
            return self.xml_text_to_workspace(self.custom_xml_path.read_text(encoding="utf-8"))
        ws = self.workspace_from_project_routes()
        self.save_workspace(ws, create_history=False)
        return ws

    def workspace_to_pilot_pools(self, workspace: dict) -> dict:
        pools = {k: [] for k in KINDS}
        for r in workspace.get("routes", []):
            if not r.get("enabled", True):
                continue
            kind = r["kind"]
            if kind not in pools:
                continue
            entry = {
                "id": str(r["id"]),
                "edges": list(r["edges"]),
                "crossings": list(r.get("crossings") or []),
                "startPos": round(float(r.get("startPos", 0.0)), 3),
                "maxStartPos": round(float(r.get("maxStartPos", r.get("startPos", 0.0))), 3),
                "endPos": round(float(r.get("endPos", 0.0)), 3),
                "subkind": str(r.get("subkind", "campus_transit")),
                "flowDir": str(r.get("flowDir", "two_way")),
                "flowRole": str(r.get("flowRole", r.get("subkind", "campus_transit"))),
                "focus": str(r.get("focus", "campus_core")),
                "weight": max(1, int(r.get("weight", 1))),
                "inCoreFocus": bool(r.get("inCoreFocus", True)),
            }
            if r.get("parkingId"):
                entry["parkingId"] = str(r["parkingId"])
            if r.get("crossCluster"):
                entry["crossCluster"] = str(r["crossCluster"])
            if r.get("campusOnly"):
                entry["campusOnly"] = True
            if r.get("gateHotspot"):
                entry["gateHotspot"] = True
            if r.get("tdnHotspot"):
                entry["tdnHotspot"] = True
            pools[kind].append(entry)
        return pools

    def build_sumo_preview_rou_xml(self, pools: dict) -> ET.Element:
        root = ET.Element("routes")
        items = []
        for kind in KINDS:
            for idx, r in enumerate(pools.get(kind, [])):
                depart = idx * 2
                if kind == "pedestrian":
                    el = ET.Element(
                        "person",
                        id=f"prev_{r['id']}",
                        type="pedestrian",
                        depart=str(depart),
                        departPos=str(r["startPos"]),
                    )
                    ET.SubElement(el, "walk", edges=" ".join(r["edges"]), arrivalPos=str(r["endPos"]))
                else:
                    el = ET.Element(
                        "vehicle",
                        id=f"prev_{r['id']}",
                        type=kind,
                        depart=str(depart),
                        departLane="best",
                    )
                    ET.SubElement(el, "route", edges=" ".join(r["edges"]))
                items.append((depart, el))
        items.sort(key=lambda kv: kv[0])
        for _, el in items:
            root.append(el)
        return root

    # ------------------------------------------------------------------
    # Route solving (single road, multi-waypoint, reverse, snap arrow)
    # ------------------------------------------------------------------
    def _route_metrics(self, kind: str, norm_edges: list, crossings: list[str], subkind: str = "") -> dict:
        edge_ids = [e.getID() for e in norm_edges]
        sp, ms, ep = _safe_positions(norm_edges, subkind)
        used_ways = {source_id_str(eid) for eid in edge_ids}
        used_edges = set(edge_ids)
        is_tdn = bool(
            (used_edges & TDN_EDGES)
            or any(c.startswith(":283127795_c") for c in crossings)
            or len(used_ways & TDN_WAYS) >= 2
        )
        focus = "ktx" if (used_ways & KTX_FOCUS_WAYS) else "campus_core"
        total_len = round(sum(float(e.getLength()) for e in norm_edges), 1)
        return {
            "edges": edge_ids,
            "crossings": crossings,
            "startPos": sp,
            "maxStartPos": ms,
            "endPos": ep,
            "inCoreFocus": is_core_focus_route(edge_ids, kind),
            "tdnHotspot": is_tdn,
            "gateHotspot": is_tdn,
            "focus": focus,
            "length": total_len,
        }

    def solve_waypoints(self, kind: str, waypoint_edge_ids: list[str], *, subkind: str = "") -> dict:
        if kind not in KINDS:
            return {"valid": False, "error": f"Loại đối tượng không hợp lệ: {kind}"}
        if not waypoint_edge_ids:
            return {"valid": False, "error": "Cần chọn ít nhất 1 cạnh đường trên bản đồ."}
        vclass = KIND_TO_VCLASS[kind]

        if kind == "pedestrian":
            groups = []
            for raw_eid in waypoint_edge_ids:
                if raw_eid not in self._normal_edges:
                    return {"valid": False, "error": f"Không tìm thấy cạnh {raw_eid} trong mạng SUMO."}
                base = raw_eid.lstrip("-")
                cands = []
                for cand_id in (raw_eid, base, f"-{base}"):
                    if cand_id in self._normal_edges and self._normal_edges[cand_id].allows("pedestrian"):
                        e_obj = self._normal_edges[cand_id]
                        if e_obj not in cands:
                            cands.append(e_obj)
                if not cands:
                    return {"valid": False, "error": f"Cạnh {raw_eid} không cho phép người đi bộ."}
                groups.append(cands)
            full = _ped_via_path(self.ped_adj, groups, prefer_rev_start=waypoint_edge_ids[0].startswith("-"))
            if not full:
                return {"valid": False, "error": "Không tìm được đường đi bộ liên tục giữa các điểm đã chọn (kiểm tra vỉa hè/crossing)."}
            norm = []
            crossings = []
            seen_c = set()
            for e in full:
                if e.getFunction() == "" and (not norm or norm[-1] != e):
                    norm.append(e)
                elif e.getFunction() == "crossing" and e.getID() not in seen_c:
                    seen_c.add(e.getID())
                    crossings.append(e.getID())
            if not norm:
                return {"valid": False, "error": "Tuyến đi bộ rỗng."}
            return {"valid": True, "route": self._route_metrics(kind, norm, crossings, subkind)}

        # Vehicle (motorcycle / car)
        resolved_edges = []
        for raw_eid in waypoint_edge_ids:
            if raw_eid not in self._normal_edges:
                return {"valid": False, "error": f"Không tìm thấy cạnh {raw_eid} trong mạng SUMO."}
            edge = self._normal_edges[raw_eid]
            if not edge.allows(vclass):
                label = "ô tô" if kind == "car" else "xe máy"
                return {"valid": False, "error": f"Cạnh {raw_eid} cấm {label} theo luật mạng hiện tại."}
            resolved_edges.append(edge)

        full = [resolved_edges[0]]
        for nxt in resolved_edges[1:]:
            if nxt == full[-1]:
                continue
            seg, _ = self.net.getShortestPath(full[-1], nxt, vClass=vclass)
            if not seg:
                return {
                    "valid": False,
                    "error": f"Không nối được từ {full[-1].getID()} đến {nxt.getID()} cho {kind} (có thể ngược chiều một chiều hoặc bị cấm rẽ).",
                }
            full.extend(seg[1:])
        norm = [e for e in full if e.getFunction() == ""]
        if not norm:
            return {"valid": False, "error": "Tuyến phương tiện rỗng."}
        return {"valid": True, "route": self._route_metrics(kind, norm, [], subkind)}

    def solve_single_road(
        self,
        kind: str,
        *,
        edge_id: str | None = None,
        way_id: str | None = None,
        scope: str = "way",  # "edge" | "way"
        direction: str = "forward",  # "forward" | "reverse" | "both"
        subkind: str = "",
    ) -> dict:
        if kind not in KINDS:
            return {"valid": False, "error": f"Loại đối tượng không hợp lệ: {kind}"}
        vclass = KIND_TO_VCLASS[kind]

        if not way_id and edge_id:
            way_id = source_id_str(edge_id)
        if not way_id or way_id not in self._edges_by_way:
            return {"valid": False, "error": f"Không tìm thấy Way ID {way_id}."}

        def _chain_for_sign(sign: str):
            if scope == "edge" and edge_id:
                base = edge_id.lstrip("-")
                target_id = f"-{base}" if sign == "-" else base
                if target_id not in self._normal_edges:
                    return None, f"Không tồn tại cạnh chiều {sign} ({target_id}) trên đường này."
                e = self._normal_edges[target_id]
                if not e.allows(vclass):
                    return None, f"Cạnh {target_id} không cho phép {kind}."
                return self.solve_waypoints(kind, [target_id], subkind=subkind), None

            raw_list = [
                eid for eid in self._edges_by_way[way_id]
                if (eid.startswith("-") == (sign == "-")) and self._normal_edges[eid].allows(vclass)
            ]
            if not raw_list:
                return None, f"Way {way_id} không có chiều ({sign}) hợp lệ cho {kind}."
            ordered = sorted(raw_list, key=lambda x: _edge_sort_key(x, reverse_idx=(sign == "-")))
            # Route from first edge to last edge along this way so connectivity is guaranteed
            if len(ordered) == 1:
                return self.solve_waypoints(kind, [ordered[0]], subkind=subkind), None
            res = self.solve_waypoints(kind, [ordered[0], ordered[-1]], subkind=subkind)
            if not res.get("valid"):
                # Fallback to the single clicked edge or longest edge
                fallback = edge_id if (edge_id in ordered) else max(ordered, key=lambda x: self._normal_edges[x].getLength())
                return self.solve_waypoints(kind, [fallback], subkind=subkind), None
            return res, None

        signs = []
        if direction == "both":
            signs = ["+", "-"]
        elif direction == "reverse":
            signs = ["-"]
        else:
            signs = ["+"]
            if edge_id and edge_id.startswith("-") and direction == "forward":
                signs = ["-"]

        built = []
        warnings = []
        for s in signs:
            res, err = _chain_for_sign(s)
            if err:
                warnings.append(err)
            elif res and res.get("valid"):
                built.append({"dir": s, **res["route"]})
            elif res:
                warnings.append(res.get("error", "Không tạo được tuyến."))

        if not built:
            return {"valid": False, "error": "; ".join(warnings) or "Không tạo được tuyến cho đoạn đường này."}
        return {"valid": True, "routes": built, "warnings": warnings}

    def reverse_route(self, kind: str, edge_ids: list[str], *, subkind: str = "") -> dict:
        if not edge_ids:
            return {"valid": False, "error": "Route không có cạnh nào để đảo chiều."}
        vclass = KIND_TO_VCLASS[kind]

        if kind == "pedestrian":
            return self.solve_waypoints(kind, list(reversed(edge_ids)), subkind=subkind)

        # Try direct opposite edges first
        opp_candidates = []
        for eid in reversed(edge_ids):
            opp = eid[1:] if eid.startswith("-") else f"-{eid}"
            if opp in self._normal_edges and self._normal_edges[opp].allows(vclass):
                opp_candidates.append(opp)
        if len(opp_candidates) == len(edge_ids):
            res = self.solve_waypoints(kind, [opp_candidates[0], opp_candidates[-1]], subkind=subkind)
            if res.get("valid"):
                return res
        # Fallback: try routing between opposite endpoints (handles divided corridors where return is a parallel way)
        first_opp = edge_ids[-1][1:] if edge_ids[-1].startswith("-") else f"-{edge_ids[-1]}"
        last_opp = edge_ids[0][1:] if edge_ids[0].startswith("-") else f"-{edge_ids[0]}"
        if first_opp in self._normal_edges and last_opp in self._normal_edges:
            res = self.solve_waypoints(kind, [first_opp, last_opp], subkind=subkind)
            if res.get("valid"):
                return res
        # Nearest parallel opposite-direction edge at start/end points
        end_pts = self._edge_shapes.get(edge_ids[-1], [])
        start_pts = self._edge_shapes.get(edge_ids[0], [])
        if end_pts and start_pts:
            rev_points = [end_pts[-1], start_pts[0]]
            snapped = self.snap_arrow_to_route(kind, rev_points)
            if snapped.get("valid"):
                return {"valid": True, "route": snapped["route"], "note": "Đã tìm chiều ngược qua tuyến song song gần nhất."}
        return {
            "valid": False,
            "error": f"Không thể đảo chiều tuyến này cho {kind}: đường có thể là 1 chiều hoặc không có lối quay lại hợp lệ.",
        }

    def snap_arrow_to_route(self, kind: str, points: list[list[float]], *, max_dist: float = 42.0) -> dict:
        if kind not in KINDS:
            return {"valid": False, "error": f"Chọn loại đối tượng cụ thể (motorcycle/car/pedestrian) để chuyển mũi tên thành route."}
        if not points or len(points) < 2:
            return {"valid": False, "error": "Mũi tên cần ít nhất 2 điểm."}
        vclass = KIND_TO_VCLASS[kind]

        # Build sample points along polyline with local tangent direction
        samples = []
        for idx in range(len(points) - 1):
            x0, y0 = float(points[idx][0]), float(points[idx][1])
            x1, y1 = float(points[idx + 1][0]), float(points[idx + 1][1])
            seg_len = math.hypot(x1 - x0, y1 - y0)
            if seg_len <= 1e-6:
                continue
            ux, uy = (x1 - x0) / seg_len, (y1 - y0) / seg_len
            steps = max(1, int(seg_len // 40.0))
            for k in range(steps):
                t = k / steps
                samples.append((x0 + t * (x1 - x0), y0 + t * (y1 - y0), ux, uy))
            if idx == len(points) - 2:
                samples.append((x1, y1, ux, uy))
        if not samples:
            return {"valid": False, "error": "Mũi tên quá ngắn để khớp vào mạng đường."}

        allowed_edges = [eid for eid, e in self._normal_edges.items() if e.allows(vclass)]
        matched = []
        warnings = []
        for sx, sy, ux, uy in samples:
            best_eid = None
            best_score = float("inf")
            best_dist = float("inf")
            for eid in allowed_edges:
                pts = self._edge_shapes[eid]
                dist, (edx, edy) = _point_to_polyline_dist_and_dir(sx, sy, pts)
                if dist > max_dist:
                    continue
                dot = ux * edx + uy * edy
                # Strongly favor edges going in the same direction as the drawn arrow
                dir_penalty = 0.0 if kind == "pedestrian" else (1.0 - dot) * 14.0
                score = dist + dir_penalty
                if score < best_score:
                    best_score = score
                    best_eid = eid
                    best_dist = dist
            if best_eid is None:
                warnings.append(f"Điểm ({sx:.1f}, {sy:.1f}) không nằm gần đường hợp lệ nào trong bán kính {int(max_dist)}m.")
            elif not matched or matched[-1] != best_eid:
                matched.append(best_eid)

        if not matched:
            return {"valid": False, "error": "Không tìm thấy đoạn đường hợp lệ nào gần mũi tên đã vẽ.", "warnings": warnings}

        # Try full matched chain first; if over-constrained, try start->end
        res = self.solve_waypoints(kind, matched)
        if not res.get("valid") and len(matched) >= 2:
            res = self.solve_waypoints(kind, [matched[0], matched[-1]])
            if res.get("valid"):
                warnings.append("Đã rút gọn điểm trung gian để tìm được tuyến liên tục hợp lệ.")
        if not res.get("valid"):
            return {"valid": False, "error": res.get("error", "Không ghép được route từ mũi tên."), "matchedEdges": matched, "warnings": warnings}
        return {"valid": True, "route": res["route"], "matchedEdges": matched, "warnings": warnings}

    # ------------------------------------------------------------------
    # Validation (fast structural + optional full SUMO headless check)
    # ------------------------------------------------------------------
    def validate_workspace(self, workspace: dict, *, run_sumo: bool = False) -> dict:
        errors = []
        warnings = []
        pools = self.workspace_to_pilot_pools(workspace)
        seen_ids = set()

        for kind in KINDS:
            vclass = KIND_TO_VCLASS[kind]
            kind_routes = pools[kind]
            if not kind_routes:
                errors.append({"routeId": "*", "kind": kind, "reason": f"Cần ít nhất 1 route đang bật cho {kind}."})
                continue
            if not any(r.get("inCoreFocus") for r in kind_routes):
                warnings.append(f"Không có route {kind} nào bật inCoreFocus=true (simulation.py đang mặc định lọc vùng Core).")

            for r in kind_routes:
                rid = r["id"]
                if rid in seen_ids:
                    errors.append({"routeId": rid, "kind": kind, "reason": f"Trùng ID route: {rid}"})
                seen_ids.add(rid)
                edges = r["edges"]
                if not edges:
                    errors.append({"routeId": rid, "kind": kind, "reason": "Danh sách edges rỗng."})
                    continue
                missing = [eid for eid in edges if eid not in self._normal_edges]
                if missing:
                    errors.append({"routeId": rid, "kind": kind, "reason": f"Edge không tồn tại trong pilot.net.xml: {', '.join(missing[:5])}"})
                    continue
                bad_allow = [eid for eid in edges if not self._normal_edges[eid].allows(vclass)]
                if bad_allow:
                    errors.append({"routeId": rid, "kind": kind, "reason": f"Edge cấm {kind}: {', '.join(bad_allow[:5])}"})
                    continue

                if kind != "pedestrian":
                    for u_id, v_id in zip(edges, edges[1:]):
                        u_edge = self._normal_edges[u_id]
                        v_edge = self._normal_edges[v_id]
                        conns = u_edge.getOutgoing().get(v_edge)
                        if not conns or not any(c.getFrom().allows(vclass) and c.getTo().allows(vclass) for c in conns):
                            errors.append({
                                "routeId": rid,
                                "kind": kind,
                                "reason": f"Đứt kết nối từ {u_id} → {v_id} cho {kind}.",
                            })
                            break

                first_len = float(self._normal_edges[edges[0]].getLength())
                last_len = float(self._normal_edges[edges[-1]].getLength())
                if r["startPos"] < 0 or r["startPos"] >= first_len:
                    warnings.append(f"{rid}: startPos={r['startPos']} ngoài chiều dài cạnh đầu ({first_len:.1f}m), sẽ tự kẹp an toàn.")
                if r["endPos"] <= 0 or r["endPos"] > last_len:
                    warnings.append(f"{rid}: endPos={r['endPos']} ngoài chiều dài cạnh cuối ({last_len:.1f}m), sẽ tự kẹp an toàn.")

        sumo_report = None
        if run_sumo and not errors:
            sumo_bin = shutil.which("sumo")
            if not sumo_bin:
                try:
                    sumo_bin = sumolib.checkBinary("sumo")
                except Exception:
                    sumo_bin = None
            if not sumo_bin:
                errors.append({"routeId": "*", "kind": "sumo", "reason": "Không tìm thấy lệnh sumo trong PATH/SUMO_HOME."})
            else:
                rou_root = self.build_sumo_preview_rou_xml(pools)
                with tempfile.TemporaryDirectory(prefix="netbuild-val-") as folder:
                    temp = Path(folder)
                    rou_file = temp / "routes.xml"
                    trip_file = temp / "tripinfo.xml"
                    atomic_write_xml(rou_file, rou_root)
                    cmd = [
                        sumo_bin,
                        "-c", str(self.sumocfg_path),
                        "--route-files", f"{self.types_rou_path},{rou_file}",
                        "--end", "3600",
                        "--tripinfo-output", str(trip_file),
                        "--tripinfo-output.write-unfinished", "true",
                    ]
                    started = time.monotonic()
                    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", timeout=120)
                    wall = round(time.monotonic() - started, 2)
                    stderr_low = (proc.stderr or "").lower()
                    if proc.returncode or "error:" in stderr_low or "teleport" in stderr_low:
                        errors.append({
                            "routeId": "*",
                            "kind": "sumo",
                            "reason": f"SUMO báo lỗi/teleport: {(proc.stderr or proc.stdout).strip()[:800]}",
                        })
                    else:
                        trips = ET.parse(trip_file).getroot()
                        unfin_v = [t.attrib["id"] for t in trips.findall("tripinfo") if float(t.attrib.get("arrival", "-1")) < 0]
                        unfin_p = [p.attrib["id"] for p in trips.findall("personinfo") for w in p if float(w.attrib.get("arrival", "-1")) < 0]
                        if unfin_v:
                            errors.append({"routeId": unfin_v[0], "kind": "vehicle", "reason": f"Chuyến xe chưa về đích trong 3600s: {', '.join(unfin_v[:5])}"})
                        if unfin_p:
                            errors.append({"routeId": unfin_p[0], "kind": "pedestrian", "reason": f"Chuyến đi bộ chưa về đích trong 3600s: {', '.join(unfin_p[:5])}"})
                        sumo_report = {
                            "wallSeconds": wall,
                            "completedVehicles": len(trips.findall("tripinfo")) - len(unfin_v),
                            "completedPersons": len(trips.findall("personinfo")) - len(unfin_p),
                            "warnings": (proc.stderr or "").strip(),
                        }

        return {
            "ok": len(errors) == 0,
            "counts": {k: len(pools[k]) for k in KINDS},
            "coreCounts": {k: sum(1 for r in pools[k] if r.get("inCoreFocus")) for k in KINDS},
            "errors": errors,
            "warnings": warnings,
            "sumo": sumo_report,
        }

    # ------------------------------------------------------------------
    # Save (ONLY inside net-build/) vs Apply (updates project sumo/)
    # ------------------------------------------------------------------
    def _normalize_positions(self, workspace: dict) -> None:
        for r in workspace.get("routes", []):
            edges = r.get("edges") or []
            if not edges or edges[0] not in self._normal_edges or edges[-1] not in self._normal_edges:
                continue
            first_len = max(0.2, float(self._normal_edges[edges[0]].getLength()))
            last_len = max(0.2, float(self._normal_edges[edges[-1]].getLength()))
            sp = max(0.0, min(float(r.get("startPos", 0.0)), max(0.05, first_len - 0.1)))
            ms = max(sp, min(float(r.get("maxStartPos", sp)), max(0.05, first_len - 0.1)))
            ep = max(0.1, min(float(r.get("endPos", last_len * 0.5)), last_len))
            r["startPos"] = round(sp, 3)
            r["maxStartPos"] = round(ms, 3)
            r["endPos"] = round(ep, 3)

    def save_workspace(self, workspace: dict, *, create_history: bool = True) -> dict:
        """Save XML, history snapshot, and preview files STRICTLY inside net-build/."""
        ws = dict(workspace)
        ws["version"] = 1
        ws["networkId"] = self.network_id
        ws["updatedAt"] = now_iso()
        self._normalize_positions(ws)

        xml_root = self.workspace_to_xml_element(ws)
        atomic_write_xml(self.custom_xml_path, xml_root)

        history_file = None
        if create_history:
            self.history_dir.mkdir(parents=True, exist_ok=True)
            stamp = datetime.now(timezone(timedelta(hours=7))).strftime("%Y%m%d-%H%M%S")
            history_path = self.history_dir / f"custom_routes_{stamp}.xml"
            if history_path.exists():
                history_path = self.history_dir / f"custom_routes_{stamp}_{int(time.time() * 1000) % 1000:03d}.xml"
            atomic_write_xml(history_path, xml_root)
            history_file = history_path.name

        pools = self.workspace_to_pilot_pools(ws)
        atomic_write_json(self.preview_json_path, pools)
        atomic_write_xml(self.preview_rou_path, self.build_sumo_preview_rou_xml(pools))

        return {
            "savedAt": ws["updatedAt"],
            "xmlPath": str(self.custom_xml_path.relative_to(self.project_root)).replace("\\", "/"),
            "previewRouPath": str(self.preview_rou_path.relative_to(self.project_root)).replace("\\", "/"),
            "historyFile": history_file,
            "counts": {k: len(pools[k]) for k in KINDS},
            "status": self.sync_status(),
        }

    def apply_to_project(self, workspace: dict, *, run_sumo_validate: bool = False) -> dict:
        """Validate, save inside net-build/, back up originals once, and write directly to sumo/."""
        ws = dict(workspace)
        self._normalize_positions(ws)
        validation = self.validate_workspace(ws, run_sumo=run_sumo_validate)
        if not validation["ok"]:
            return {"applied": False, "validation": validation}

        save_info = self.save_workspace(ws, create_history=True)

        # Back up original project files once inside net-build/backup_original/
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        orig_routes_bak = self.backup_dir / "pilot.routes.json"
        orig_manifest_bak = self.backup_dir / "pilot.manifest.json"
        if not orig_routes_bak.exists() and self.routes_json_path.exists():
            shutil.copy2(self.routes_json_path, orig_routes_bak)
        if not orig_manifest_bak.exists() and self.manifest_json_path.exists():
            shutil.copy2(self.manifest_json_path, orig_manifest_bak)

        pools = self.workspace_to_pilot_pools(ws)
        atomic_write_json(self.routes_json_path, pools)
        new_sha = sha256_file(self.routes_json_path)

        manifest = json.loads(self.manifest_json_path.read_text(encoding="utf-8"))
        manifest["routes"] = {k: len(pools[k]) for k in KINDS}
        manifest["routesSha256"] = new_sha
        manifest["routesAppliedFrom"] = "net-build/custom_routes.xml"
        manifest["routesAppliedAt"] = now_iso()
        atomic_write_json(self.manifest_json_path, manifest)

        return {
            "applied": True,
            "routesSha256": new_sha,
            "counts": {k: len(pools[k]) for k in KINDS},
            "save": save_info,
            "validation": validation,
            "status": self.sync_status(),
        }

    def restore_original_project(self) -> dict:
        orig_routes_bak = self.backup_dir / "pilot.routes.json"
        orig_manifest_bak = self.backup_dir / "pilot.manifest.json"
        if not (orig_routes_bak.exists() and orig_manifest_bak.exists()):
            return {"restored": False, "error": "Chưa có bản sao lưu gốc (dự án gốc chưa từng bị Apply đè)."}
        shutil.copy2(orig_routes_bak, self.routes_json_path)
        shutil.copy2(orig_manifest_bak, self.manifest_json_path)
        return {"restored": True, "status": self.sync_status()}

    def list_history(self) -> list[dict]:
        if not self.history_dir.exists():
            return []
        files = sorted(self.history_dir.glob("*.xml"), key=lambda p: p.stat().st_mtime, reverse=True)
        out = []
        for f in files[:40]:
            st = f.stat()
            out.append({
                "name": f.name,
                "size": st.st_size,
                "mtime": datetime.fromtimestamp(st.st_mtime, timezone(timedelta(hours=7))).strftime("%Y-%m-%d %H:%M:%S"),
            })
        return out

    @staticmethod
    def _canonical_routes_sha(path: Path) -> str:
        if not path.exists():
            return ""
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            canon = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
            return hashlib.sha256(canon).hexdigest()
        except (OSError, ValueError):
            return ""

    def sync_status(self) -> dict:
        project_sha = sha256_file(self.routes_json_path) if self.routes_json_path.exists() else ""
        preview_sha = sha256_file(self.preview_json_path) if self.preview_json_path.exists() else ""
        project_canon = self._canonical_routes_sha(self.routes_json_path)
        preview_canon = self._canonical_routes_sha(self.preview_json_path)
        has_backup = (self.backup_dir / "pilot.routes.json").exists() and (self.backup_dir / "pilot.manifest.json").exists()
        return {
            "networkId": self.network_id,
            "xmlExists": self.custom_xml_path.exists(),
            "inSyncWithProject": bool(project_canon and preview_canon and project_canon == preview_canon),
            "hasOriginalBackup": has_backup,
            "projectRoutesSha256": project_sha[:12],
            "savedPreviewSha256": preview_sha[:12],
        }


def main():
    parser = argparse.ArgumentParser(description="net-build XML <-> SUMO route compiler")
    parser.add_argument("--init", action="store_true", help="Khởi tạo snapshot mạng & custom_routes.xml trong net-build/")
    parser.add_argument("--validate", action="store_true", help="Kiểm tra tính hợp lệ cấu trúc route trong custom_routes.xml")
    parser.add_argument("--validate-sumo", action="store_true", help="Kiểm tra toàn diện bằng SUMO headless")
    parser.add_argument("--apply", action="store_true", help="Áp dụng net-build/custom_routes.xml vào dự án gốc sumo/")
    parser.add_argument("--restore", action="store_true", help="Khôi phục bản gốc sumo/pilot.routes.json từ backup")
    args = parser.parse_args()

    engine = RouteEngine()
    engine.build_network_snapshot(force=args.init)
    ws = engine.load_or_init_workspace()

    if args.restore:
        print(json.dumps(engine.restore_original_project(), ensure_ascii=False, indent=2))
        return
    if args.apply:
        res = engine.apply_to_project(ws, run_sumo_validate=args.validate_sumo)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        if not res.get("applied"):
            sys.exit(1)
        return
    if args.validate or args.validate_sumo:
        res = engine.validate_workspace(ws, run_sumo=args.validate_sumo)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        if not res.get("ok"):
            sys.exit(1)
        return

    print(json.dumps({
        "status": engine.sync_status(),
        "routesTotal": len(ws.get("routes", [])),
        "historyCount": len(engine.list_history()),
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
