"""SUMO simulation shared by the desktop controller and the local web viewer."""
from __future__ import annotations

import csv
import hashlib
import json
import math
import os
from pathlib import Path
import random
import shutil
import socket
import subprocess
import sys
import time
from collections import defaultdict, deque
from datetime import datetime

ROOT = Path(__file__).resolve().parent
if os.environ.get("SUMO_HOME"):
    sys.path.append(str(Path(os.environ["SUMO_HOME"]) / "tools"))
import traci
from traci import constants as tc

KINDS = ("motorcycle", "car", "pedestrian")
DEFAULT_SCENARIO = "normal"
SCENARIO_IDS = ("normal", "morning", "noon", "afternoon")
SIM_SPEEDS = (1, 2, 4)
DEFAULT_SIM_SPEED = 1
TRANSITION_DURATION = 24.0
FOCUS_CORE_ONLY = True

SCENARIOS = {
    "normal": {
        "label": "Bình thường",
        "demand": {"motorcycle": 2400, "car": 270, "pedestrian": 2250},
        "dwellRatio": 0.35,
    },
    "morning": {
        "label": "Sáng",
        "demand": {"motorcycle": 5400, "car": 495, "pedestrian": 4500},
        "dwellRatio": 0.55,
    },
    "noon": {
        "label": "Trưa",
        "demand": {"motorcycle": 6300, "car": 630, "pedestrian": 4950},
        "dwellRatio": 1.00,
    },
    "afternoon": {
        "label": "Chiều",
        "demand": {"motorcycle": 5400, "car": 495, "pedestrian": 4500},
        "dwellRatio": 0.40,
    },
}
STEP = 0.2
MAX_RATE = 100_000
KTX_WAYS = frozenset({"596802431", "1222990805", "897520484", "12229908061", "12229908062"})
KTX_PARKING_IDS = frozenset({"B6", "B13"})
FLOW_DIRS = frozenset({"inbound", "outbound", "two_way", "external"})
INBOUND_FLOW_ROLES = frozenset({"ktx_to_campus", "parking_to_hall", "gate_to_campus"})
OUTBOUND_FLOW_ROLES = frozenset({"campus_to_ktx", "hall_to_parking", "campus_to_gate"})

HUST_CORRIDOR_WAYS = frozenset({"856290137", "856290140", "856290142", "856290143"})
TDN_CENTER = (459.23, 606.87)
TDN_INTERSECTION_WAYS = frozenset({"1231582014", "37731777", "856290137", "856290140", "37731470", "9990000008"})
TDN_INTERSECTION_EDGES = frozenset({
    "1231582014#2", "-1231582014#2",
    "37731777#0", "-37731777#0",
    "856290137#0", "856290140#3",
    "37731470#4", "-37731470#4",
    "9990000008",
})
MORNING_TARGET_PARKINGS = frozenset({"D3_5", "D7_9", "C7"})
LIBRARY_ENTRANCE_WAY = "1207082388"
LIBRARY_APPROACH_WAYS = frozenset({"1207082387", "1206423373", "1206423372", LIBRARY_ENTRANCE_WAY, "596802483"})
MORNING_TARGET_HALL_WAYS = frozenset({
    "1106598524", "1206838359",  # D3 / D5
    "1106598503", "1106598505", "9990000004", "1445974105",  # D7 / D9
    "1206423371", "1196399767", "1206423374", "596802481", "787639813",  # Thư viện Tạ Quang Bửu
    "1207082387", "1206423373", "1206423372", LIBRARY_ENTRANCE_WAY, "596802483",
    "1217463137", "1206943175", "1206943178", "1208525185", "1208525186",  # C7
})
CAMPUS_INTERNAL_WAYS = HUST_CORRIDOR_WAYS | LIBRARY_APPROACH_WAYS | frozenset({
    "905363915", "1217463137", "1217463138", "1217463139", "36730545", "179997645", "856290146",
    "183423974", "596802417", "708550654", "1106598502", "1106598504", "1196399806", "1208525181",
    "1206943184", "1206943185", "1445974102", "9990000001", "9990000002", "9990000008",
    "596802413", "596802451", "596802481", "787639813", "824886232",
    "1106598510", "1106598512", "1106598524", "1106598535",
    "1196399741", "1196399742", "1196399743", "1196399756",
    "1206423369", "1206423371", "1206423374", "1206532587", "1206532588",
    "1206838360", "1207074263", "1207074264", "1207215781", "1207215785", "1207503723",
    "1206943175", "1206943178", "1208525185", "1208525186",
    "9990000003", "9990000004", "9990000005", "9990000006", "9990000007",
    "596802431", "1222990805", "897520484", "12229908061", "12229908062",
})
CAMPUS_PED_SUBKINDS = frozenset({"campus_walk", "campus_midblock_cross", "campus_lane_walk"})
PED_VTYPE_MAX_SPEEDS = {
    "pedestrian": 3.40,
    "ped_normal": 3.40,
    "ped_fast": 4.75,
    "ped_slow": 2.75,
    "ped_jaywalker": 3.55,
    "ped_rash": 3.80,
}
PED_VTYPES_SAFE = ("ped_normal",) * 6 + ("ped_slow",) * 3 + ("ped_fast",)
PED_VTYPES_CAMPUS = ("ped_normal",) * 4 + ("ped_slow",) * 2 + ("ped_jaywalker",) * 3 + ("ped_fast",)
PED_VTYPES_JAYWALK = ("ped_normal",) * 2 + ("ped_slow",) * 2 + ("ped_jaywalker",) * 3 + ("ped_rash",) * 2 + ("ped_fast",)

MAX_ACTIVE_MIDBLOCK_CROSSERS = 8
CORRIDOR_CONGESTED_VEHICLES = 6
CORRIDOR_MIN_SPEED = 6.0
CAMPUS_COLLISION_RADIUS = 1.5
CAMPUS_COLLISION_COOLDOWN = 5.0
CAMPUS_INCIDENT_DURATION = 1.2
TDN_GATE_NO_BRAKE_RADIUS = 25.0
TDN_GATE_NO_BRAKE_EDGES = frozenset({
    "856290137#0", "856290140#0.56", "856290140#1", "856290140#3", "37731470#4", "-37731470#4", "9990000008",
})

# Adaptive intersection-crowd spawn throttling thresholds
TDN_CROWD_VEH_RADIUS = 70.0
TDN_CROWD_PED_RADIUS = 50.0
TDN_VEH_SOFT = 45
TDN_VEH_HARD = 75
TDN_PED_SOFT = 50
TDN_PED_HARD = 90
PENDING_VEH_SOFT = 18
PENDING_VEH_HARD = 45
ACTIVE_VEH_SOFT = 160
ACTIVE_VEH_HARD = 230
ACTIVE_PED_SOFT = 190
ACTIVE_PED_HARD = 280
TOTAL_MOVING_SOFT = 330
TOTAL_MOVING_HARD = 440


def _crowd_scale(count: float, soft: float, hard: float) -> float:
    if count <= soft:
        return 1.0
    if count >= hard:
        return 0.0
    return (hard - count) / (hard - soft)


def compute_spawn_throttle(entities, pending: int = 0, tdn_center=TDN_CENTER) -> dict[str, float]:
    """Return smooth deterministic [0.0, 1.0] spawn multipliers based on TĐN crowd and network load."""
    tx, ty = tdn_center
    veh_r2 = TDN_CROWD_VEH_RADIUS * TDN_CROWD_VEH_RADIUS
    ped_r2 = TDN_CROWD_PED_RADIUS * TDN_CROWD_PED_RADIUS
    active_veh = 0
    active_ped = 0
    near_tdn_veh = 0
    near_tdn_ped = 0
    for entity in entities:
        if entity.get("pose") == "sit":
            continue
        dx = entity["x"] - tx
        dy = entity["y"] - ty
        d2 = dx * dx + dy * dy
        if entity["type"] == "pedestrian":
            active_ped += 1
            if d2 <= ped_r2:
                near_tdn_ped += 1
        else:
            active_veh += 1
            if d2 <= veh_r2:
                near_tdn_veh += 1
    total_moving = active_veh + active_ped
    total_scale = _crowd_scale(total_moving, TOTAL_MOVING_SOFT, TOTAL_MOVING_HARD)
    veh_scale = min(
        _crowd_scale(near_tdn_veh, TDN_VEH_SOFT, TDN_VEH_HARD),
        _crowd_scale(pending, PENDING_VEH_SOFT, PENDING_VEH_HARD),
        _crowd_scale(active_veh, ACTIVE_VEH_SOFT, ACTIVE_VEH_HARD),
        total_scale,
    )
    ped_scale = min(
        _crowd_scale(near_tdn_ped, TDN_PED_SOFT, TDN_PED_HARD),
        _crowd_scale(active_ped, ACTIVE_PED_SOFT, ACTIVE_PED_HARD),
        total_scale,
    )
    return {
        "motorcycle": veh_scale,
        "car": veh_scale,
        "pedestrian": ped_scale,
    }


# Traffic light controller for Cong Tran Dai Nghia (GS_283127795)
TLS_ID = "GS_283127795"
TLS_MODES = ("fixed", "adaptive", "manual")
TLS_GROUPS = ("tdn", "campus", "ktx", "ped")
TLS_GROUP_LABELS = {
    "tdn": "Trục TĐN ",
    "campus": "Cổng TĐN",
    "ktx": "Nhánh KTX vào",
    "ped": "Đi bộ",
}
TLS_GROUP_TO_PHASE = {"tdn": 0, "campus": 2, "ktx": 4, "ped": 6}
TLS_PHASE_TO_GROUP = {0: "tdn", 1: "tdn", 2: "campus", 3: "campus", 4: "ktx", 5: "ktx", 6: "ped", 7: "ped"}
TLS_TRANSITION_DURATIONS = {1: 3.0, 3: 3.0, 5: 3.0, 7: 5.0}
TLS_DEFAULT_DURATIONS = {"tdn": 24, "campus": 18, "ktx": 10, "ped": 10}
TLS_DURATION_BOUNDS = {"tdn": (6, 60), "campus": (6, 60), "ktx": (6, 60), "ped": (6, 30)}
TLS_ADAPTIVE_MIN_GREEN = {"tdn": 8.0, "campus": 8.0, "ktx": 6.0, "ped": 7.0}
TLS_ADAPTIVE_MAX_GREEN = {"tdn": 36.0, "campus": 32.0, "ktx": 20.0, "ped": 12.0}
TLS_ADAPTIVE_SAT_MIN_GREEN = {"tdn": 16.0, "campus": 14.0, "ktx": 8.0, "ped": 8.0}
TLS_ADAPTIVE_SAT_MAX_GREEN = {"tdn": 36.0, "campus": 32.0, "ktx": 18.0, "ped": 10.0}
TLS_ARM_WEIGHTS = {"tdn": 1.15, "campus": 1.10, "ktx": 0.95}
TLS_APPROACH_QUEUE_RADIUS = 115.0
TLS_APPROACH_FLOW_RADIUS = 65.0
TLS_PED_QUEUE_RADIUS = 38.0
TLS_APPROACH_SIGNED_WAYS = {
    "tdn": frozenset({"1231582014", "1226367640", "-37731777"}),
    "campus": frozenset({"856290140", "-1106598528", "-856290139"}),
    "ktx": frozenset({"37731470"}),
}


def _signed_way_id(edge_id: str) -> str:
    return edge_id.split("#")[0].split(".")[0]


def validate_tls_mode(mode):
    if not isinstance(mode, str) or mode not in TLS_MODES:
        raise ValueError("Chế độ đèn phải là fixed, adaptive hoặc manual.")
    return mode


def validate_tls_phase(phase):
    if not isinstance(phase, str) or (phase not in TLS_GROUPS and phase != "next"):
        raise ValueError("Pha đèn phải là tdn, campus, ktx, ped hoặc next.")
    return phase


def validate_tls_durations(durations, base=None):
    if not isinstance(durations, dict) or not durations:
        raise ValueError("Thời lượng đèn phải là object gồm các pha tdn, campus, ktx, ped.")
    unknown = set(durations) - set(TLS_GROUPS)
    if unknown:
        raise ValueError(f"Tên pha đèn không hợp lệ: {', '.join(sorted(unknown))}.")
    result = dict(base if base is not None else TLS_DEFAULT_DURATIONS)
    for group, raw in durations.items():
        if isinstance(raw, bool) or not isinstance(raw, (int, float)) or not math.isfinite(raw):
            raise ValueError(f"Thời lượng pha {group} phải là số giây hợp lệ.")
        lo, hi = TLS_DURATION_BOUNDS[group]
        val = int(round(raw))
        if not lo <= val <= hi:
            raise ValueError(f"Thời lượng pha {group} phải từ {lo} đến {hi} giây.")
        result[group] = val
    return result


def compute_tdn_approach_queues(entities, veh_roads, tdn_center=TDN_CENTER) -> dict[str, int]:
    """Count slow/waiting vehicles on each TDN approach and waiting pedestrians near corners."""
    tx, ty = tdn_center
    veh_r2 = TLS_APPROACH_QUEUE_RADIUS * TLS_APPROACH_QUEUE_RADIUS
    ped_r2 = TLS_PED_QUEUE_RADIUS * TLS_PED_QUEUE_RADIUS
    queues = {g: 0 for g in TLS_GROUPS}
    for entity in entities:
        if entity.get("pose") == "sit":
            continue
        dx = entity["x"] - tx
        dy = entity["y"] - ty
        d2 = dx * dx + dy * dy
        if entity["type"] == "pedestrian":
            if d2 <= ped_r2 and entity["speed"] < 0.25:
                queues["ped"] += 1
            continue
        if d2 > veh_r2 or entity["speed"] >= 2.2:
            continue
        road_id = veh_roads.get(entity["id"], "")
        if not road_id or road_id.startswith(":"):
            continue
        swid = _signed_way_id(road_id)
        for group, ways in TLS_APPROACH_SIGNED_WAYS.items():
            if swid in ways:
                queues[group] += 1
                break
    return queues


def compute_tdn_approach_flows(entities, veh_roads, tdn_center=TDN_CENTER) -> dict[str, int]:
    """Count moving vehicles discharging toward the TDN intersection on each vehicle arm."""
    tx, ty = tdn_center
    flow_r2 = TLS_APPROACH_FLOW_RADIUS * TLS_APPROACH_FLOW_RADIUS
    flows = {"tdn": 0, "campus": 0, "ktx": 0, "ped": 0}
    for entity in entities:
        if entity["type"] == "pedestrian":
            continue
        dx = entity["x"] - tx
        dy = entity["y"] - ty
        if dx * dx + dy * dy > flow_r2 or entity["speed"] < 2.2:
            continue
        road_id = veh_roads.get(entity["id"], "")
        if not road_id or road_id.startswith(":"):
            continue
        swid = _signed_way_id(road_id)
        for group, ways in TLS_APPROACH_SIGNED_WAYS.items():
            if swid in ways:
                flows[group] += 1
                break
    return flows


def select_adaptive_next_group(
    active_group,
    elapsed,
    queues,
    wait_times,
    *,
    min_green=None,
    max_green=None,
    flowing=None,
):
    """Choose next TDN green group using saturation-aware weighted max-pressure + flow continuity."""
    sat_arms = sum(1 for g in ("tdn", "campus", "ktx") if queues.get(g, 0) >= 5)
    total_veh_q = sum(queues.get(g, 0) for g in ("tdn", "campus", "ktx"))
    saturated = (sat_arms >= 2 and total_veh_q >= 14) or sat_arms >= 3

    min_g = min_green or (TLS_ADAPTIVE_SAT_MIN_GREEN if saturated else TLS_ADAPTIVE_MIN_GREEN)
    max_g = max_green or (TLS_ADAPTIVE_SAT_MAX_GREEN if saturated else TLS_ADAPTIVE_MAX_GREEN)
    if elapsed < min_g[active_group]:
        return None

    flow_map = flowing or {}
    pressures = {}
    for g in TLS_GROUPS:
        q = float(queues.get(g, 0))
        w = max(0.0, float(wait_times.get(g, 0.0)))
        if g == "ped":
            min_ped_q = 14 if saturated else 8
            min_ped_w = 55.0 if saturated else 35.0
            if q < min_ped_q and w < min_ped_w:
                pressures[g] = 0.0
            else:
                eff_q = q * (0.22 if saturated else 0.28)
                pressures[g] = eff_q * (1.0 + w / 40.0) + (w * 0.08 if q > 0 else 0.0)
        else:
            f = float(flow_map.get(g, 0)) if g == active_group else 0.0
            arm_w = TLS_ARM_WEIGHTS.get(g, 1.0)
            pressures[g] = (q + 0.5 * f) * arm_w * (1.0 + w / 30.0) + (w * 0.14 if q > 0 else 0.0)

    others = [g for g in TLS_GROUPS if g != active_group]
    best_other = max(others, key=lambda g: (pressures[g], wait_times.get(g, 0.0), -TLS_GROUPS.index(g)))
    active_q = queues.get(active_group, 0)
    active_flow = flow_map.get(active_group, 0)
    best_wait = wait_times.get(best_other, 0.0)

    # 1. Active-flow-aware gap-out: switch only when queue AND discharging flow are empty
    if active_q == 0 and active_flow == 0 and pressures[best_other] > 0:
        return best_other
    # 2. Max green reached: yield to waiting approach (or long-waiting group)
    if elapsed >= max_g[active_group] and (pressures[best_other] > 0 or best_wait >= 35.0):
        return best_other
    # 3. Anti-starvation or strong queue imbalance (with hysteresis) after min_green + 4s
    if elapsed >= min_g[active_group] + 4.0:
        starve_wait = 55.0 if saturated else 48.0
        if best_wait >= starve_wait and pressures[best_other] > 0:
            return best_other
        if saturated:
            if active_q <= 3 and active_flow <= 1 and pressures[best_other] >= max(10.0, pressures[active_group] * 1.85):
                return best_other
        elif active_q <= 2 and active_flow == 0 and pressures[best_other] >= max(6.0, pressures[active_group] * 2.5):
            return best_other
    return None


def _way_id(edge_id: str) -> str:
    return edge_id.lstrip("-").split("#")[0].split(".")[0]


def _is_campus_road(road_id: str) -> bool:
    if not road_id:
        return False
    if road_id.lstrip(":-").startswith(("cross_", "med_")):
        return True
    return _way_id(road_id) in CAMPUS_INTERNAL_WAYS


_VTYPE_SPEED_BIAS = {
    "moto_slow": 0.86,
    "car_slow": 0.86,
    "motorcycle": 1.00,
    "car": 1.00,
    "moto_filter": 1.05,
    "moto_fast": 1.12,
    "car_fast": 1.12,
}

_ZONE_LOOKAHEAD = {
    ("motorcycle", "external"): 42.0,
    ("motorcycle", "corridor"): 26.0,
    ("motorcycle", "campus_narrow"): 18.0,
    ("car", "external"): 46.0,
    ("car", "corridor"): 26.0,
    ("car", "campus_narrow"): 18.0,
}


def _classify_road_zone(road_id: str) -> str:
    if not road_id:
        return "external"
    if _way_id(road_id) in HUST_CORRIDOR_WAYS:
        return "corridor"
    if _is_campus_road(road_id):
        return "campus_narrow"
    return "external"


def compute_situational_speed_factor(
    kind: str,
    vtype: str,
    road_zone: str,
    leader_gap: float | None,
    *,
    congested: bool = False,
    near_tdn: bool = False,
) -> float:
    """Compute target SUMO speedFactor based on vehicle class, vType, road zone, and headway."""
    bias = _VTYPE_SPEED_BIAS.get(vtype, 1.0)
    lookahead = _ZONE_LOOKAHEAD.get((kind, road_zone), 42.0)
    if kind == "motorcycle":
        if road_zone == "corridor":
            cruise = 2.65 * bias
            boost = min(3.85, max(3.0, 3.55 * bias))
        elif road_zone == "campus_narrow":
            cruise = 2.15 * bias
            boost = min(3.05, max(2.4, 2.75 * bias))
        else:
            cruise = 3.0 * bias
            boost = min(5.1, max(4.0, 4.65 * bias))
    else:
        cruise = 2.45 * bias
        boost = min(4.1, max(3.2, 3.75 * bias))

    if congested or near_tdn:
        clear_ratio = 0.0
    elif leader_gap is None:
        clear_ratio = 1.0
    else:
        clear_ratio = max(0.0, min(1.0, (leader_gap - 10.0) / max(1.0, lookahead - 10.0)))
    return round(cruise + (boost - cruise) * clear_ratio, 2)


def select_dwell_entities(dwell_points, pedestrian_demand, seed, ped_dimensions, dwell_ratio=1.0):
    """Deterministically populate stationary sitting students inside campus plazas."""
    if not dwell_points or pedestrian_demand <= 0 or dwell_ratio <= 0:
        return []
    ordered = list(dwell_points)
    random.Random(seed + 97).shuffle(ordered)
    factor = max(0.0, min(1.0, float(dwell_ratio))) * min(1.0, pedestrian_demand / 1800.0)
    if factor <= 0:
        return []
    target = min(len(ordered), max(1, round(len(ordered) * factor)))
    ped_len, ped_wid = ped_dimensions
    return [
        {
            "id": f"dwell_{idx:03d}",
            "type": "pedestrian",
            "x": float(pt["x"]),
            "y": float(pt["y"]),
            "angle": float(pt.get("angle", 0.0)),
            "speed": 0.0,
            "length": ped_len,
            "width": ped_wid,
            "pose": "sit",
        }
        for idx, pt in enumerate(ordered[:target])
    ]


def validate_scenario(scenario):
    if not isinstance(scenario, str) or scenario not in SCENARIO_IDS:
        raise ValueError("Kịch bản phải là normal, morning, noon hoặc afternoon.")
    return scenario


def validate_sim_speed(speed):
    if isinstance(speed, bool) or not isinstance(speed, int) or speed not in SIM_SPEEDS:
        raise ValueError("Tốc độ mô phỏng chỉ hỗ trợ x1, x2 hoặc x4.")
    return speed


def validate_demand(demand):
    if not isinstance(demand, dict) or set(demand) != set(KINDS):
        raise ValueError("Cần đủ ba lưu lượng: motorcycle, car, pedestrian.")
    result = {}
    for kind in KINDS:
        value = demand[kind]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{kind}: lưu lượng phải là số.")
        if not 0 <= value <= MAX_RATE or not math.isfinite(value):
            raise ValueError(f"{kind}: nhập giá trị từ 0 đến {MAX_RATE}/giờ.")
        result[kind] = float(value)
    return result


def validate_seed(seed):
    if isinstance(seed, bool) or not isinstance(seed, int) or not 0 <= seed <= 2**31 - 1:
        raise ValueError("Seed phải là số nguyên từ 0 đến 2147483647.")
    return seed


def _infer_flow_dir(kind, route):
    flow_dir = route.get("flowDir")
    if flow_dir in FLOW_DIRS:
        return flow_dir
    subkind = route.get("subkind", "external")
    if kind == "motorcycle":
        if subkind == "to_parking":
            return "inbound"
        if subkind == "from_parking":
            return "outbound"
        return "external" if subkind == "external" else "two_way"
    if kind == "pedestrian":
        if subkind == "external":
            return "external"
        role = route.get("flowRole")
        if role in INBOUND_FLOW_ROLES:
            return "inbound"
        if role in OUTBOUND_FLOW_ROLES:
            return "outbound"
        return "two_way"
    return "external"


def _infer_focus(route):
    focus = route.get("focus")
    if focus in ("campus_core", "ktx", "gate_surrounding", "perimeter"):
        return focus
    if route.get("parkingId") in KTX_PARKING_IDS:
        return "ktx"
    if route.get("subkind", "external") == "external":
        return "gate_surrounding" if route.get("gateHotspot") else "perimeter"
    return "campus_core"


def _moto_route_weight(scenario, route, flow_dir, focus):
    subkind = route.get("subkind", "external")
    edges = route.get("edges", ())
    start_edge = edges[0] if edges else ""
    end_edge = edges[-1] if edges else ""
    enters_cong_tdn = any(e.startswith("856290137") for e in edges)
    exits_cong_tdn = any(e.startswith("856290140") for e in edges)
    tdn_north_South_in = start_edge in ("1226367640#0", "-37731777#2")
    tdn_north_South_out = end_edge in ("-1226367640#0", "37731777#2")
    midblock_in = start_edge in ("1231582014#0", "37731470#0", "856290137#1", "-856290141#1")
    midblock_out = end_edge in ("-1231582014#0", "-37731470#0")
    is_gate = bool(route.get("gateHotspot")) or (focus == "gate_surrounding")
    if scenario == "normal":
        if flow_dir == "inbound":
            if midblock_in:
                return 1
            return 14 if enters_cong_tdn else 2
        if flow_dir == "outbound":
            if midblock_out:
                return 1
            return 12 if exits_cong_tdn else 2
        if subkind == "external":
            return 3 if tdn_north_South_in else (2 if is_gate else 1)
        return 3
    if scenario == "morning":
        parking_id = route.get("parkingId")
        if flow_dir == "inbound":
            if midblock_in:
                return 1
            if subkind == "to_parking" and parking_id in MORNING_TARGET_PARKINGS:
                # Đôi khi xe đi ngược chiều đoạn ngắn ngay cổng TĐN vào thẳng bãi xe D3-D5 (~20% lưu lượng D3_5)
                if route.get("wrongWay"):
                    return 24 if tdn_north_South_in else 16
                if tdn_north_South_in:
                    return 95
                if enters_cong_tdn:
                    return 55
                # Luồng từ phía Tây / Parabol rẽ vào bãi xe D7-D9 và D3-D5
                return 55
            if subkind == "to_parking":
                return 10 if (tdn_north_South_in and enters_cong_tdn) else (6 if enters_cong_tdn else 3)
            # Giảm tỷ lệ xe chỉ chạy xuyên qua không gửi xe vào buổi sáng
            if tdn_north_South_in:
                return 8 if enters_cong_tdn else 2
            return 5 if enters_cong_tdn else 2
        if flow_dir == "outbound":
            return 2 if (exits_cong_tdn and not midblock_out) else 1
        if subkind == "external":
            return 6 if tdn_north_South_in else 2
        return 1
    if scenario == "noon":
        parking_id = route.get("parkingId")
        if (flow_dir == "inbound" and midblock_in) or (flow_dir == "outbound" and midblock_out):
            return 1
        if flow_dir == "inbound":
            if subkind == "to_parking" and parking_id in MORNING_TARGET_PARKINGS:
                if route.get("wrongWay"):
                    return 14 if tdn_north_South_in else 10
                if tdn_north_South_in:
                    return 52
                return 34
            if subkind == "to_parking":
                return 8 if (tdn_north_South_in and enters_cong_tdn) else (5 if enters_cong_tdn else 3)
            if tdn_north_South_in:
                return 6 if enters_cong_tdn else 2
            return 4 if enters_cong_tdn else 2
        if flow_dir == "outbound":
            if subkind == "from_parking" and parking_id in MORNING_TARGET_PARKINGS:
                if tdn_north_South_out:
                    return 64
                return 42 if exits_cong_tdn else 28
            if subkind == "from_parking":
                return 8 if (tdn_north_South_out and exits_cong_tdn) else (5 if exits_cong_tdn else 3)
            if tdn_north_South_out:
                return 6 if exits_cong_tdn else 2
            return 4 if exits_cong_tdn else 2
        if subkind == "external":
            return 6 if tdn_north_South_in else 2
        return 2
    # afternoon: ngược lại buổi sáng — xe chủ yếu đổ ra từ 3 bãi đỗ D3-D5, D7-D9, C7 qua Cổng TĐN
    parking_id = route.get("parkingId")
    if flow_dir == "outbound":
        if midblock_out:
            return 1
        if subkind == "from_parking" and parking_id in MORNING_TARGET_PARKINGS:
            if tdn_north_South_out:
                return 105
            return 65 if exits_cong_tdn else 45
        if subkind == "from_parking":
            return 12 if (tdn_north_South_out and exits_cong_tdn) else (8 if exits_cong_tdn else 4)
        if tdn_north_South_out:
            return 8 if exits_cong_tdn else 2
        return 5 if exits_cong_tdn else 2
    if flow_dir == "inbound":
        return 2 if (enters_cong_tdn and not midblock_in) else 1
    if subkind == "external":
        return 6 if tdn_north_South_in else 2
    return 1


def _ped_route_weight(scenario, route, flow_dir, focus):
    subkind = route.get("subkind", "external")
    flow_role = route.get("flowRole", "")
    edges = route.get("edges", ())
    via_cong_tdn = any(e.lstrip("-").startswith(("856290137", "856290140")) for e in edges)
    is_gate = bool(route.get("gateHotspot")) or (focus == "gate_surrounding")
    is_focus_boost = focus in ("ktx", "gate_surrounding")
    is_external = (flow_dir == "external") or (subkind == "external")
    ways = {_way_id(e) for e in edges}
    hits_library_door = LIBRARY_ENTRANCE_WAY in ways
    if scenario == "normal":
        if is_external:
            return 2 if is_gate else 1
        if subkind == "campus_midblock_cross":
            return 1
        if hits_library_door:
            return 14 if via_cong_tdn else 10
        if flow_dir in ("inbound", "outbound"):
            return 10 if via_cong_tdn else 3
        return 5 if subkind == "campus_walk" else 3
    if scenario == "morning":
        if flow_dir == "inbound":
            hits_target_hall = bool(ways & MORNING_TARGET_HALL_WAYS)
            from_target_parking = route.get("parkingId") in MORNING_TARGET_PARKINGS
            if hits_library_door:
                return 85 if via_cong_tdn else 75
            if flow_role == "parking_to_hall" and from_target_parking and hits_target_hall:
                return 65
            if via_cong_tdn and hits_target_hall:
                return 75
            if flow_role == "ktx_to_campus" and hits_target_hall:
                return 45
            if via_cong_tdn:
                return 36
            if flow_role == "ktx_to_campus":
                return 16
            return 14 if is_focus_boost else 10
        if flow_dir == "outbound":
            return 1
        if is_external:
            return 2 if is_gate else 1
        return 12 if hits_library_door else 2
    if scenario == "noon":
        if flow_dir in ("inbound", "outbound"):
            hits_target_hall = bool(ways & MORNING_TARGET_HALL_WAYS)
            uses_target_parking = route.get("parkingId") in MORNING_TARGET_PARKINGS
            if hits_library_door:
                return 70 if via_cong_tdn else 62
            if flow_role in ("parking_to_hall", "hall_to_parking") and uses_target_parking and hits_target_hall:
                return 55
            if via_cong_tdn and hits_target_hall:
                return 60
            if flow_role in ("ktx_to_campus", "campus_to_ktx") and hits_target_hall:
                return 38
            if via_cong_tdn:
                return 30
            if flow_role in ("ktx_to_campus", "campus_to_ktx"):
                return 14
            return 12 if is_focus_boost else 8
        if subkind == "campus_midblock_cross":
            return 2
        if is_external:
            return 2 if is_gate else 1
        return 24 if hits_library_door else 10
    # afternoon: ngược lại buổi sáng — sinh viên từ D3, D9, Thư viện, C7 ùa ra bãi xe, KTX và cổng TĐN
    if flow_dir == "outbound":
        hits_target_hall = bool(ways & MORNING_TARGET_HALL_WAYS)
        to_target_parking = route.get("parkingId") in MORNING_TARGET_PARKINGS
        if hits_library_door:
            return 85 if via_cong_tdn else 75
        if flow_role == "hall_to_parking" and to_target_parking and hits_target_hall:
            return 65
        if via_cong_tdn and hits_target_hall:
            return 75
        if flow_role == "campus_to_ktx" and hits_target_hall:
            return 45
        if via_cong_tdn:
            return 36
        if flow_role == "campus_to_ktx":
            return 16
        return 14 if is_focus_boost else 10
    if flow_dir == "inbound":
        return 1
    if is_external:
        return 2 if is_gate else 1
    return 12 if hits_library_door else 2


def _is_tdn_intersection_route(route) -> bool:
    if route.get("tdnHotspot"):
        return True
    edges = route.get("edges", ())
    if any(e in TDN_INTERSECTION_EDGES for e in edges):
        return True
    if any(c.startswith(":283127795_c") for c in route.get("crossings", ())):
        return True
    ways = {_way_id(e) for e in edges}
    return len(ways & TDN_INTERSECTION_WAYS) >= 2


def scenario_route_weight(scenario, kind, route) -> int:
    """Return a positive integer sampling weight for a route under a given scenario."""
    scenario = validate_scenario(scenario)
    if kind not in KINDS:
        raise ValueError(f"Loại tác nhân không hợp lệ: {kind}")
    flow_dir = _infer_flow_dir(kind, route)
    focus = _infer_focus(route)
    is_tdn = _is_tdn_intersection_route(route)
    if kind == "car":
        is_gate = bool(route.get("gateHotspot")) or (focus == "gate_surrounding")
        base = 2 if is_gate else 1
        return base * 3 if is_tdn else base
    if kind == "motorcycle":
        base = max(1, _moto_route_weight(scenario, route, flow_dir, focus))
        return base * 2 if is_tdn else base
    base = max(1, _ped_route_weight(scenario, route, flow_dir, focus))
    return base * 2 if is_tdn else base


_scenario_route_weight = scenario_route_weight


def _transition_blend(progress: float):
    """Return smooth 3-phase (from_weight, neutral_weight, to_weight) summing to 1.0."""
    p = min(1.0, max(0.0, float(progress)))
    if p <= 0.0:
        return (1.0, 0.0, 0.0)
    if p >= 1.0:
        return (0.0, 0.0, 1.0)
    if p < 0.35:
        t = p / 0.35
        s = t * t * (3.0 - 2.0 * t)
        return (1.0 - 0.85 * s, 0.85 * s, 0.0)
    if p < 0.65:
        t = (p - 0.35) / 0.30
        return (0.15 * (1.0 - t), 0.85, 0.15 * t)
    t = (p - 0.65) / 0.35
    s = t * t * (3.0 - 2.0 * t)
    return (0.0, 0.85 * (1.0 - s), 0.15 + 0.85 * s)


def advance_demand(credits, demand, dt):
    counts = {}
    for kind in KINDS:
        credits[kind] += demand[kind] * dt / 3600
        counts[kind] = math.floor(credits[kind] + 1e-10)
        credits[kind] -= counts[kind]
    return counts


class Simulation:
    def __init__(self, *, gui=False, seed=42, scenario=DEFAULT_SCENARIO, demand=None, sim_speed=DEFAULT_SIM_SPEED, output_root=None):
        self.gui = gui
        self.seed = validate_seed(seed)
        self.scenario = validate_scenario(scenario)
        self.sim_speed = validate_sim_speed(sim_speed)
        self.demand = validate_demand(demand if demand is not None else SCENARIOS[self.scenario]["demand"])
        self.output_root = Path(output_root) if output_root else ROOT / "runs"
        self.connection = None
        self.process = None
        self.status = "idle"
        self.message = "Sẵn sàng — lưu lượng là kịch bản giả định."
        self.run_dir = None
        self._files = []
        network = ROOT / "sumo" / "pilot.net.xml"
        self.network_id = hashlib.sha256(network.read_bytes()).hexdigest() if network.exists() else ""
        self.dimensions = {"motorcycle": (1.6, 0.56), "car": (3.8, 1.52), "pedestrian": (0.5, 0.5)}
        self.tls_mode = "fixed"
        self.tls_durations = dict(TLS_DEFAULT_DURATIONS)
        self._tls_manual_target = None
        self._reset_counters()

    def _reset_counters(self):
        self.sim_time = 0.0
        self.credits = dict.fromkeys(KINDS, 0.0)
        self.issued = dict.fromkeys(KINDS, 0)
        self.inserted = deque()
        self.inserted_total = 0
        self.arrived_total = 0
        self.teleports = 0
        self.collisions = 0
        self.campus_collisions = 0
        self.throttled_crossings = 0
        self.entities = []
        self.signals = []
        self.pending = 0
        self._next_stat = 1.0
        self._started_wall = None
        self._dwell_points = []
        self._dwell_entities = []
        self._all_routes = None
        self.route_pools = {}
        self.origin_choices = {}
        self._campus_walk_routes = []
        self._non_tdn_campus_walk_routes = []
        self._spawn_scale = dict.fromkeys(KINDS, 1.0)
        self._near_tdn_peds = 0
        self._campus_corridor_edges = []
        self._corridor_congested = False
        self._available_ped_vtypes = set()
        self._tracked_midblock_peds = {}
        self._ped_subkinds = {}
        self._ped_route_dir = {}
        self._ped_base_speeds = {}
        self._seen_peds = set()
        self._paused_peds = {}
        self._moto_route_dir = {}
        self._moto_subkinds = {}
        self._veh_vtypes = {}
        self._veh_speed_factors = {}
        self._speed_ctrl_tick = 0
        self._collision_cooldown = {}
        self._incident_until = {}
        self._transition = None
        self._effective_dwell_ratio = SCENARIOS[self.scenario]["dwellRatio"]
        self._tls_phase = 0
        self._tls_phase_entered_at = 0.0
        self._tls_pending_group = None
        self._tls_wait_since = {g: 0.0 for g in TLS_GROUPS}
        self._tls_queues = {g: 0 for g in TLS_GROUPS}
        self._tls_remaining = float(self.tls_durations["tdn"])
        self._tls_base_logic = None
        self.rngs = {kind: random.Random(self.seed + i) for i, kind in enumerate(KINDS)}

    def _rebuild_active_pools(self, weights_override=None):
        if not self._all_routes:
            return
        route_pools = {}
        origin_choices = {}
        active_by_kind = {}
        for kind in KINDS:
            raw_routes = sorted(self._all_routes[kind], key=lambda r: r["id"])
            if FOCUS_CORE_ONLY and any(r.get("inCoreFocus") is True for r in raw_routes):
                active_routes = [r for r in raw_routes if r.get("inCoreFocus") is True]
            else:
                active_routes = raw_routes
            active_by_kind[kind] = active_routes
            kind_override = weights_override.get(kind, {}) if weights_override else {}
            origins = defaultdict(list)
            for route in active_routes:
                if not route.get("edges"):
                    raise ValueError(f"Route rỗng: {route['id']}")
                weight = kind_override.get(route["id"], scenario_route_weight(self.scenario, kind, route))
                for _ in range(max(1, int(weight))):
                    origins[route["edges"][0]].append(route)
            if not origins:
                raise ValueError(f"Không có route cho {kind}.")
            route_pools[kind] = dict(sorted(origins.items()))
            origin_choices[kind] = [
                edge for edge, pool in route_pools[kind].items()
                for _ in range(len(pool))
            ]
        ped_override = weights_override.get("pedestrian", {}) if weights_override else {}
        campus_walks = [
            route
            for route in active_by_kind["pedestrian"]
            if route.get("subkind") == "campus_walk"
            for _ in range(max(1, int(ped_override.get(route["id"], scenario_route_weight(self.scenario, "pedestrian", route)))))
        ]
        non_tdn_campus_walks = [
            route
            for route in active_by_kind["pedestrian"]
            if route.get("subkind") == "campus_walk" and not _is_tdn_intersection_route(route)
            for _ in range(max(1, int(ped_override.get(route["id"], scenario_route_weight(self.scenario, "pedestrian", route)))))
        ]
        self.route_pools = route_pools
        self.origin_choices = origin_choices
        self._campus_walk_routes = campus_walks
        self._non_tdn_campus_walk_routes = non_tdn_campus_walks

    def start(self):
        if self.connection:
            self.status = "running"
            self.message = "Đang chạy"
            return
        config = ROOT / "sumo" / "pilot.sumocfg"
        if not config.exists():
            raise RuntimeError("Chưa có mạng thí điểm. Chạy python scripts/build_network.py trước.")
        self._reset_counters()
        self.output_root.mkdir(parents=True, exist_ok=True)
        for old_dir in sorted((d for d in self.output_root.glob("20*-*") if d.is_dir()), key=lambda d: d.name)[:-20]:
            shutil.rmtree(old_dir, ignore_errors=True)
        self.run_dir = self.output_root / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        self.run_dir.mkdir()
        for name in ("pilot.sumocfg", "pilot.net.xml", "pilot.types.rou.xml", "pilot.routes.json", "pilot.manifest.json"):
            shutil.copy2(ROOT / "sumo" / name, self.run_dir / name)
        network_id = hashlib.sha256((self.run_dir / "pilot.net.xml").read_bytes()).hexdigest()
        route_bytes = (self.run_dir / "pilot.routes.json").read_bytes()
        build = json.loads((self.run_dir / "pilot.manifest.json").read_text(encoding="utf-8"))
        if build.get("networkId") != network_id or build.get("routesSha256") != hashlib.sha256(route_bytes).hexdigest():
            raise RuntimeError("Mạng và route không cùng phiên bản. Dừng phiên, dựng lại mạng rồi khởi động lại máy chủ.")
        self.network_id = network_id
        self._dwell_points = list(build.get("dwellPoints") or [])
        self._all_routes = json.loads(route_bytes)
        self._rebuild_active_pools()
        self._log = (self.run_dir / "sumo.log").open("w", encoding="utf-8")
        self._demand_log = (self.run_dir / "demand.jsonl").open("w", encoding="utf-8")
        self._departures_log = (self.run_dir / "departures.jsonl").open("w", encoding="utf-8")
        self._stats_file = (self.run_dir / "statistics.csv").open("w", encoding="utf-8", newline="")
        self._files = [self._log, self._demand_log, self._departures_log, self._stats_file]
        self._stats = csv.writer(self._stats_file)
        self._stats.writerow(["simTime", "motorcycle", "car", "pedestrian", "pending", "insertedLast60", "halting", "meanSpeed", "issuedMotorcycle", "issuedCar", "issuedPedestrian"])
        binary = shutil.which("sumo-gui" if self.gui else "sumo")
        if not binary:
            self.close()
            raise RuntimeError("Không tìm thấy SUMO. Thêm SUMO/bin vào PATH.")
        with socket.socket() as port_socket:
            port_socket.bind(("127.0.0.1", 0))
            port = port_socket.getsockname()[1]
        command = [binary, "-c", str(self.run_dir / "pilot.sumocfg"), "--remote-port", str(port),
                   "--seed", str(self.seed), "--no-step-log", "true", "--duration-log.disable", "true",
                   "--tripinfo-output", str(self.run_dir / "tripinfo.xml"),
                   "--tripinfo-output.write-unfinished", "true"]
        if self.gui:
            command += ["--start", "--quit-on-end"]
        self.process = subprocess.Popen(command, stdout=self._log, stderr=self._log)
        try:
            self.connection = traci.connect(port=port, host="127.0.0.1", numRetries=20,
                                             waitBetweenRetries=0.1, proc=self.process)
            self.connection._socket.settimeout(10)
            for kind in ("motorcycle", "car"):
                for route in sorted(self._all_routes[kind], key=lambda r: r["id"]):
                    self.connection.route.add(route["id"], route["edges"])
            self.dimensions = {kind: (self.connection.vehicletype.getLength(kind),
                                      self.connection.vehicletype.getWidth(kind)) for kind in KINDS}
            self._available_ped_vtypes = set(self.connection.vehicletype.getIDList())
            self._campus_corridor_edges = [
                eid for eid in sorted(self.connection.edge.getIDList())
                if not eid.startswith(":") and _way_id(eid) in HUST_CORRIDOR_WAYS
            ]
            for eid in self._campus_corridor_edges:
                self.connection.edge.subscribe(eid, [tc.LAST_STEP_VEHICLE_NUMBER, tc.LAST_STEP_MEAN_SPEED])
            self._init_tls_controller()
            self._refresh_dwell_entities()
            self.signals = self._read_signals(self.connection)
            version = self.connection.getVersion()
            manifest = {"seed": self.seed, "scenario": self.scenario, "initialDemand": self.demand,
                        "stepLength": STEP, "sumoVersion": version, "syntheticDemand": True,
                        "networkSha256": self.network_id}
            self._write_json(self.run_dir / "manifest.json", manifest)
            self._record_demand()
            self._started_wall = time.perf_counter()
            self.status = "running"
            self.message = "Đang chạy"
        except Exception:
            self.close()
            raise

    @staticmethod
    def _write_json(path, data):
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

    def _read_signals(self, c):
        return [
            {"id": light, "state": c.trafficlight.getRedYellowGreenState(light)}
            for light in c.trafficlight.getIDList()
        ]

    def _transition_progress(self):
        if not self._transition:
            return 1.0
        duration = self._transition["duration"]
        if duration <= 0:
            return 1.0
        return min(1.0, max(0.0, (self.sim_time - self._transition["startTime"]) / duration))

    def _current_demand(self):
        if not self._transition:
            return self.demand
        w_from, w_neutral, w_to = _transition_blend(self._transition_progress())
        from_d = self._transition["fromDemand"]
        to_d = self._transition["toDemand"]
        return {
            kind: w_from * from_d[kind] + w_neutral * 0.5 * (from_d[kind] + to_d[kind]) + w_to * to_d[kind]
            for kind in KINDS
        }

    def _current_dwell_ratio(self):
        if not self._transition:
            return self._effective_dwell_ratio
        w_from, w_neutral, w_to = _transition_blend(self._transition_progress())
        from_r = self._transition["fromDwellRatio"]
        to_r = self._transition["toDwellRatio"]
        return w_from * from_r + w_neutral * 0.5 * (from_r + to_r) + w_to * to_r

    def _blended_weights(self, progress):
        if not self._all_routes:
            return {}
        w_from, w_neutral, w_to = _transition_blend(progress)
        from_weights = self._transition["fromWeights"] if self._transition else {}
        from_scen = self._transition["from"] if self._transition else self.scenario
        to_scen = self._transition["to"] if self._transition else self.scenario
        weights = {}
        for kind in KINDS:
            kind_from = from_weights.get(kind, {})
            kind_weights = {}
            for route in self._all_routes[kind]:
                rid = route["id"]
                wf = kind_from.get(rid, scenario_route_weight(from_scen, kind, route))
                wn = scenario_route_weight("normal", kind, route)
                wt = scenario_route_weight(to_scen, kind, route)
                kind_weights[rid] = max(1, round(w_from * wf + w_neutral * wn + w_to * wt))
            weights[kind] = kind_weights
        return weights

    def _current_route_weights(self):
        if not self._all_routes:
            return {}
        if self._transition:
            return self._blended_weights(self._transition_progress())
        return {
            kind: {route["id"]: scenario_route_weight(self.scenario, kind, route) for route in self._all_routes[kind]}
            for kind in KINDS
        }

    def _refresh_dwell_entities(self):
        self._dwell_entities = select_dwell_entities(
            self._dwell_points,
            self._current_demand()["pedestrian"],
            self.seed,
            self.dimensions["pedestrian"],
            dwell_ratio=self._current_dwell_ratio(),
        )
        moving = [e for e in self.entities if e.get("pose") != "sit"]
        self.entities = moving + self._dwell_entities

    def _record_demand(self):
        self._demand_log.write(json.dumps({"simTime": self.sim_time, "scenario": self.scenario, "demand": self.demand}) + "\n")
        self._demand_log.flush()

    def _accelerate_trailing_actors(self, prev_scenario):
        if not self.connection:
            return
        if prev_scenario == "morning":
            has_inbound_ped = any(d == "inbound" for d in self._ped_route_dir.values())
            ped_dirs = {"inbound"} if has_inbound_ped else {"inbound", "two_way"}
            moto_dirs = {"inbound", "to_parking"}
        elif prev_scenario == "afternoon":
            has_outbound_ped = any(d == "outbound" for d in self._ped_route_dir.values())
            ped_dirs = {"outbound"} if has_outbound_ped else {"outbound", "two_way"}
            moto_dirs = {"outbound", "from_parking"}
        else:
            ped_dirs = {"inbound", "outbound", "two_way"}
            moto_dirs = {"inbound", "outbound", "two_way", "to_parking", "from_parking", "campus_transit"}

        for pid, pdir in list(self._ped_route_dir.items()):
            if pid in self._paused_peds or pdir not in ped_dirs:
                continue
            base_speed = self._ped_base_speeds.get(pid, 3.40)
            boosted = min(5.4, base_speed * 1.25)
            try:
                self.connection.person.setSpeed(pid, boosted)
                self._ped_base_speeds[pid] = boosted
            except traci.exceptions.TraCIException:
                pass

        for mid, mdir in list(self._moto_route_dir.items()):
            subkind = self._moto_subkinds.get(mid, "")
            if (mdir not in moto_dirs and subkind not in moto_dirs) or (mdir == "external" and subkind in ("", "external")):
                continue
            try:
                self.connection.vehicle.setSpeedFactor(mid, 3.6)
            except traci.exceptions.TraCIException:
                pass

    def _step_transition(self):
        if not self._transition:
            return
        progress = self._transition_progress()
        if progress + 1e-8 >= 1.0:
            self._transition = None
            self._effective_dwell_ratio = SCENARIOS[self.scenario]["dwellRatio"]
            if self._all_routes:
                self._rebuild_active_pools()
            self._refresh_dwell_entities()
            return
        self._effective_dwell_ratio = self._current_dwell_ratio()
        if self.sim_time + 1e-8 >= self._transition["nextPoolSync"]:
            if self._all_routes:
                self._rebuild_active_pools(weights_override=self._blended_weights(progress))
            self._refresh_dwell_entities()
            self._transition["nextPoolSync"] = self.sim_time + 1.0

    def set_scenario(self, scenario, *, demand=None, smooth=True):
        scenario = validate_scenario(scenario)
        target_demand = (
            validate_demand(demand)
            if demand is not None
            else validate_demand(SCENARIOS[scenario]["demand"])
        )
        target_dwell_ratio = SCENARIOS[scenario]["dwellRatio"]
        if not self.connection or not smooth:
            self.scenario = scenario
            self.demand = target_demand
            self._transition = None
            self._effective_dwell_ratio = target_dwell_ratio
            if self._all_routes:
                self._rebuild_active_pools()
            if self.connection:
                self._refresh_dwell_entities()
                self._record_demand()
            self.message = f"Kịch bản: {SCENARIOS[scenario]['label']}"
            return
        if scenario == self.scenario and self.demand == target_demand and not self._transition:
            return
        prev_scenario = self.scenario
        cur_demand = self._current_demand()
        cur_dwell_ratio = self._current_dwell_ratio()
        cur_weights = self._current_route_weights()
        self._transition = {
            "from": prev_scenario,
            "to": scenario,
            "startTime": self.sim_time,
            "duration": TRANSITION_DURATION,
            "fromDemand": cur_demand,
            "toDemand": target_demand,
            "fromDwellRatio": cur_dwell_ratio,
            "toDwellRatio": target_dwell_ratio,
            "fromWeights": cur_weights,
            "nextPoolSync": self.sim_time,
        }
        self.scenario = scenario
        self.demand = target_demand
        self._effective_dwell_ratio = cur_dwell_ratio
        self._accelerate_trailing_actors(prev_scenario)
        self._record_demand()
        self.message = f"Đang chuyển sang kịch bản {SCENARIOS[scenario]['label']}."

    def set_demand(self, demand):
        self.demand = validate_demand(demand)
        had_transition = self._transition is not None
        self._transition = None
        self._effective_dwell_ratio = SCENARIOS[self.scenario]["dwellRatio"]
        if had_transition and self._all_routes:
            self._rebuild_active_pools()
        if self.connection:
            self._refresh_dwell_entities()
            self._record_demand()
        self.message = "Đã cập nhật nhu cầu cho bước tiếp theo."

    def set_sim_speed(self, speed):
        self.sim_speed = validate_sim_speed(speed)

    def _has_tdn_tls(self) -> bool:
        if not self.connection:
            return False
        try:
            return TLS_ID in set(self.connection.trafficlight.getIDList())
        except Exception:
            return False

    def _init_tls_controller(self):
        if not self._has_tdn_tls():
            return
        c = self.connection
        try:
            logics = c.trafficlight.getAllProgramLogics(TLS_ID)
            if isinstance(logics, (list, tuple)) and logics:
                base = logics[0]
                if hasattr(base, "phases") and len(base.phases) == 8:
                    self._tls_base_logic = base
            self._apply_fixed_tls_logic(preserve_phase=False)
            cur = c.trafficlight.getPhase(TLS_ID)
            if isinstance(cur, int) and 0 <= cur <= 7:
                self._tls_phase = cur
            self._tls_phase_entered_at = self.sim_time
            if self.tls_mode == "manual":
                target = self._tls_manual_target or TLS_PHASE_TO_GROUP.get(self._tls_phase, "tdn")
                self._tls_manual_target = target
                target_phase = TLS_GROUP_TO_PHASE[target]
                c.trafficlight.setPhase(TLS_ID, target_phase)
                c.trafficlight.setPhaseDuration(TLS_ID, 999.0)
                self._tls_phase = target_phase
                self._tls_remaining = 999.0
            elif self.tls_mode == "adaptive":
                c.trafficlight.setPhaseDuration(TLS_ID, 60.0)
                self._tls_remaining = 60.0
            else:
                self._tls_remaining = float(self.tls_durations[TLS_PHASE_TO_GROUP.get(self._tls_phase, "tdn")])
        except Exception:
            self._tls_base_logic = None

    def _apply_fixed_tls_logic(self, *, preserve_phase=True):
        if not self._has_tdn_tls() or self._tls_base_logic is None:
            return
        c = self.connection
        cur_phase = self._tls_phase
        if preserve_phase:
            try:
                raw_phase = c.trafficlight.getPhase(TLS_ID)
                if isinstance(raw_phase, int) and 0 <= raw_phase <= 7:
                    cur_phase = raw_phase
            except Exception:
                pass
        phase_to_dur = {
            0: float(self.tls_durations["tdn"]),
            1: TLS_TRANSITION_DURATIONS[1],
            2: float(self.tls_durations["campus"]),
            3: TLS_TRANSITION_DURATIONS[3],
            4: float(self.tls_durations["ktx"]),
            5: TLS_TRANSITION_DURATIONS[5],
            6: float(self.tls_durations["ped"]),
            7: TLS_TRANSITION_DURATIONS[7],
        }
        new_phases = [
            traci.trafficlight.Phase(
                phase_to_dur[idx],
                ph.state,
                phase_to_dur[idx],
                phase_to_dur[idx],
            )
            for idx, ph in enumerate(self._tls_base_logic.phases)
        ]
        updated = traci.trafficlight.Logic(
            self._tls_base_logic.programID,
            self._tls_base_logic.type,
            cur_phase if preserve_phase else 0,
            new_phases,
            self._tls_base_logic.subParameter,
        )
        c.trafficlight.setProgramLogic(TLS_ID, updated)
        if preserve_phase:
            c.trafficlight.setPhase(TLS_ID, cur_phase)
            if self.tls_mode == "fixed":
                elapsed = max(0.0, self.sim_time - self._tls_phase_entered_at)
                rem = max(2.0, phase_to_dur[cur_phase] - elapsed) if cur_phase in (0, 2, 4, 6) else phase_to_dur[cur_phase]
                c.trafficlight.setPhaseDuration(TLS_ID, rem)
                self._tls_remaining = rem
        else:
            c.trafficlight.setPhase(TLS_ID, 0)
            c.trafficlight.setPhaseDuration(TLS_ID, phase_to_dur[0])
            self._tls_phase = 0
            self._tls_remaining = phase_to_dur[0]

    def _start_tls_transition(self, target_group: str):
        """Safely transition to target_group via the active phase's yellow/clear interval."""
        if not self._has_tdn_tls():
            self._tls_phase = TLS_GROUP_TO_PHASE[target_group]
            self._tls_pending_group = None
            return
        c = self.connection
        try:
            raw_phase = c.trafficlight.getPhase(TLS_ID)
            if isinstance(raw_phase, int) and 0 <= raw_phase <= 7:
                self._tls_phase = raw_phase
        except Exception:
            pass
        cur = self._tls_phase
        target_phase = TLS_GROUP_TO_PHASE[target_group]
        if cur == target_phase:
            self._tls_pending_group = None
            if self.tls_mode == "manual":
                c.trafficlight.setPhaseDuration(TLS_ID, 999.0)
                self._tls_remaining = 999.0
            return
        self._tls_pending_group = target_group
        if cur in (0, 2, 4, 6):
            trans_phase = cur + 1
            trans_dur = TLS_TRANSITION_DURATIONS[trans_phase]
            c.trafficlight.setPhase(TLS_ID, trans_phase)
            c.trafficlight.setPhaseDuration(TLS_ID, trans_dur)
            self._tls_phase = trans_phase
            self._tls_phase_entered_at = self.sim_time
            self._tls_remaining = trans_dur
            self.signals = self._read_signals(c)

    def set_tls(self, *, mode=None, phase=None, durations=None):
        """Configure TDN intersection traffic light mode, phase hold/switch, or green durations."""
        validated_mode = validate_tls_mode(mode) if mode is not None else None
        validated_phase = validate_tls_phase(phase) if phase is not None else None
        validated_durations = validate_tls_durations(durations, base=self.tls_durations) if durations is not None else None

        if validated_durations is not None:
            self.tls_durations = validated_durations
            if self._has_tdn_tls() and self._tls_base_logic is not None:
                self._apply_fixed_tls_logic(preserve_phase=True)

        if validated_mode is not None:
            self.tls_mode = validated_mode
        elif validated_phase in TLS_GROUPS:
            self.tls_mode = "manual"

        active_group = TLS_PHASE_TO_GROUP.get(self._tls_phase, "tdn")
        if validated_phase == "next":
            ref_group = self._tls_pending_group or active_group
            next_group = TLS_GROUPS[(TLS_GROUPS.index(ref_group) + 1) % len(TLS_GROUPS)]
            if self.tls_mode == "manual":
                self._tls_manual_target = next_group
            self._start_tls_transition(next_group)
            self.message = f"Đèn TĐN chuyển sang pha {TLS_GROUP_LABELS[next_group]}."
            return

        if validated_phase in TLS_GROUPS:
            self._tls_manual_target = validated_phase
            self._start_tls_transition(validated_phase)
            self.message = f"Đèn TĐN (Thủ công): ưu tiên {TLS_GROUP_LABELS[validated_phase]}."
            return

        if validated_mode == "manual":
            target = self._tls_pending_group or active_group
            self._tls_manual_target = target
            if self._has_tdn_tls() and self._tls_phase in (0, 2, 4, 6):
                self.connection.trafficlight.setPhaseDuration(TLS_ID, 999.0)
                self._tls_remaining = 999.0
            self.message = f"Đèn TĐN chuyển sang Thủ công — giữ xanh {TLS_GROUP_LABELS[target]}."
        elif validated_mode == "adaptive":
            self._tls_manual_target = None
            if self._has_tdn_tls() and self._tls_phase in (0, 2, 4, 6):
                self.connection.trafficlight.setPhaseDuration(TLS_ID, 60.0)
                self._tls_remaining = 60.0
            self.message = "Đèn TĐN bật chế độ Thông minh — tự phân luồng chống tắc theo hàng chờ."
        elif validated_mode == "fixed":
            self._tls_manual_target = None
            self._tls_pending_group = None
            if self._has_tdn_tls():
                if self._tls_base_logic is not None:
                    self._apply_fixed_tls_logic(preserve_phase=True)
                elif self._tls_phase in (0, 2, 4, 6):
                    dur = float(self.tls_durations[active_group])
                    self.connection.trafficlight.setPhaseDuration(TLS_ID, dur)
                    self._tls_remaining = dur
            self.message = "Đèn TĐN chạy chu kỳ Tự động cố định."
        elif validated_durations is not None:
            self.message = "Đã cập nhật thời lượng pha xanh đèn TĐN."

    def _step_tls_control(self, moving_entities, veh_roads):
        self._tls_queues = compute_tdn_approach_queues(moving_entities, veh_roads)
        if not self._has_tdn_tls():
            return
        c = self.connection
        try:
            raw_phase = c.trafficlight.getPhase(TLS_ID)
            raw_next = c.trafficlight.getNextSwitch(TLS_ID)
        except Exception:
            return
        if not isinstance(raw_phase, int) or not (0 <= raw_phase <= 7):
            return
        if raw_phase != self._tls_phase:
            self._tls_phase = raw_phase
            self._tls_phase_entered_at = self.sim_time
        remaining = max(0.0, float(raw_next) - self.sim_time) if isinstance(raw_next, (int, float)) else 0.0
        self._tls_remaining = remaining

        cur = self._tls_phase
        active_group = TLS_PHASE_TO_GROUP[cur]
        if cur in (0, 2, 4, 6):
            self._tls_wait_since[active_group] = self.sim_time
        elapsed = max(0.0, self.sim_time - self._tls_phase_entered_at)

        # Complete pending safe yellow/clear transition into target green phase
        if self._tls_pending_group is not None:
            target_phase = TLS_GROUP_TO_PHASE[self._tls_pending_group]
            if cur == target_phase:
                self._tls_pending_group = None
            elif cur in (1, 3, 5, 7):
                if remaining <= STEP + 1e-6:
                    c.trafficlight.setPhase(TLS_ID, target_phase)
                    if self.tls_mode == "manual":
                        dur = 999.0
                    elif self.tls_mode == "adaptive":
                        dur = 60.0
                    else:
                        dur = float(self.tls_durations[self._tls_pending_group])
                    c.trafficlight.setPhaseDuration(TLS_ID, dur)
                    self._tls_phase = target_phase
                    self._tls_phase_entered_at = self.sim_time
                    self._tls_wait_since[self._tls_pending_group] = self.sim_time
                    self._tls_remaining = dur
                    self._tls_pending_group = None
                return
            else:
                self._start_tls_transition(self._tls_pending_group)
                return

        if self.tls_mode == "manual":
            if cur in (0, 2, 4, 6) and remaining < 60.0:
                c.trafficlight.setPhaseDuration(TLS_ID, 999.0)
                self._tls_remaining = 999.0
            return

        if self.tls_mode == "adaptive" and cur in (0, 2, 4, 6):
            wait_times = {g: max(0.0, self.sim_time - self._tls_wait_since[g]) for g in TLS_GROUPS}
            flows = compute_tdn_approach_flows(moving_entities, veh_roads)
            next_group = select_adaptive_next_group(
                active_group,
                elapsed,
                self._tls_queues,
                wait_times,
                flowing=flows,
            )
            if next_group is not None:
                self._start_tls_transition(next_group)
            elif remaining < 5.0:
                c.trafficlight.setPhaseDuration(TLS_ID, 30.0)
                self._tls_remaining = 30.0

    def _tls_snapshot(self):
        cur = self._tls_phase if 0 <= self._tls_phase <= 7 else 0
        is_trans = cur in (1, 3, 5, 7)
        elapsed = max(0.0, self.sim_time - self._tls_phase_entered_at) if self.connection else 0.0
        rem = round(self._tls_remaining, 1) if (self.connection and (self.tls_mode == "fixed" or is_trans)) else None
        return {
            "id": TLS_ID,
            "mode": self.tls_mode,
            "phase": cur,
            "activeGroup": TLS_PHASE_TO_GROUP[cur],
            "isTransition": is_trans,
            "pendingGroup": self._tls_pending_group,
            "remaining": rem,
            "elapsed": round(elapsed, 1),
            "durations": dict(self.tls_durations),
            "queues": dict(self._tls_queues),
        }

    def pause(self):
        if self.connection:
            self.status = "paused"
            self.message = "Tạm dừng"

    def reset(self, seed=None):
        if seed is not None:
            self.seed = validate_seed(seed)
        self.close()
        self.start()

    def _should_throttle_midblock(self):
        return len(self._tracked_midblock_peds) >= MAX_ACTIVE_MIDBLOCK_CROSSERS or self._corridor_congested

    def _choose_ped_vtype(self, subkind, rng):
        if subkind in {"campus_midblock_cross", "campus_lane_walk"}:
            pool = PED_VTYPES_JAYWALK
        elif subkind == "campus_walk":
            pool = PED_VTYPES_CAMPUS
        else:
            pool = PED_VTYPES_SAFE
        if self._available_ped_vtypes:
            candidates = [vt for vt in pool if vt in self._available_ped_vtypes]
            if candidates:
                return rng.choice(candidates)
        return "pedestrian"

    def _select_ped_route_and_type(self, rng):
        origin = rng.choice(self.origin_choices["pedestrian"])
        route = rng.choice(self.route_pools["pedestrian"][origin])
        subkind = route.get("subkind", "external")
        if subkind == "campus_midblock_cross" and self._should_throttle_midblock() and self._campus_walk_routes:
            route = rng.choice(self._campus_walk_routes)
            subkind = route.get("subkind", "campus_walk")
            self.throttled_crossings += 1
        if (
            self._near_tdn_peds >= TDN_PED_SOFT
            and _is_tdn_intersection_route(route)
            and self._non_tdn_campus_walk_routes
            and rng.random() < 0.55
        ):
            route = rng.choice(self._non_tdn_campus_walk_routes)
            subkind = route.get("subkind", "campus_walk")
        return route, self._choose_ped_vtype(subkind, rng)

    def _update_corridor_congestion(self):
        if not self.connection or not self._campus_corridor_edges:
            self._corridor_congested = False
            return
        results = self.connection.edge.getAllSubscriptionResults()
        total_vehicles = 0
        weighted_speed = 0.0
        local_jam = False
        for eid in self._campus_corridor_edges:
            vals = results.get(eid)
            if not vals:
                continue
            count = int(vals.get(tc.LAST_STEP_VEHICLE_NUMBER, 0))
            if count <= 0:
                continue
            speed = float(vals.get(tc.LAST_STEP_MEAN_SPEED, 0.0))
            if count >= 3 and speed < CORRIDOR_MIN_SPEED:
                local_jam = True
            total_vehicles += count
            weighted_speed += count * speed
        mean_corridor_speed = (weighted_speed / total_vehicles) if total_vehicles else CORRIDOR_MIN_SPEED
        self._corridor_congested = local_jam or (
            total_vehicles >= CORRIDOR_CONGESTED_VEHICLES and mean_corridor_speed < CORRIDOR_MIN_SPEED
        )

    def _update_situational_speeds(self, moving_entities, veh_roads):
        if not self.connection:
            return
        self._speed_ctrl_tick += 1
        if self._speed_ctrl_tick % 2 != 0:
            return
        c = self.connection
        for entity in moving_entities:
            kind = entity["type"]
            if kind not in ("motorcycle", "car"):
                continue
            vid = entity["id"]
            road_id = veh_roads.get(vid, "")
            if not road_id or road_id.startswith(":"):
                continue
            zone = _classify_road_zone(road_id)
            lookahead = _ZONE_LOOKAHEAD.get((kind, zone), 42.0)
            try:
                leader = c.vehicle.getLeader(vid, lookahead)
            except traci.exceptions.TraCIException:
                continue
            leader_gap = leader[1] if leader else None
            vtype = self._veh_vtypes.get(vid, kind)
            target = compute_situational_speed_factor(
                kind,
                vtype,
                zone,
                leader_gap,
                congested=(zone == "corridor" and self._corridor_congested),
                near_tdn=(road_id in TDN_INTERSECTION_EDGES),
            )
            cur = self._veh_speed_factors.get(vid)
            nxt = target if cur is None else round(cur + (target - cur) * 0.45, 2)
            if cur is None or abs(nxt - cur) >= 0.08:
                try:
                    c.vehicle.setSpeedFactor(vid, nxt)
                    self._veh_speed_factors[vid] = nxt
                except traci.exceptions.TraCIException:
                    pass

    def _release_paused_pedestrians(self):
        expired = [pid for pid, (restore_at, _) in self._paused_peds.items() if self.sim_time >= restore_at]
        for pid in expired:
            _, base_speed = self._paused_peds.pop(pid)
            if self.connection:
                try:
                    self.connection.person.setSpeed(pid, base_speed)
                except traci.exceptions.TraCIException:
                    pass

    def _resolve_campus_collisions(self, moving_entities, ped_roads, moto_roads):
        self._collision_cooldown = {
            key: exp for key, exp in self._collision_cooldown.items() if self.sim_time < exp
        }
        self._incident_until = {
            eid: exp for eid, exp in self._incident_until.items() if self.sim_time < exp
        }
        tx, ty = TDN_CENTER
        campus_motos = [
            e for e in moving_entities
            if e["type"] == "motorcycle"
            and e["speed"] >= 1.5
            and _is_campus_road(moto_roads.get(e["id"], ""))
            and moto_roads.get(e["id"], "") not in TDN_GATE_NO_BRAKE_EDGES
            and math.hypot(e["x"] - tx, e["y"] - ty) > TDN_GATE_NO_BRAKE_RADIUS
        ]
        campus_peds = [
            e for e in moving_entities
            if e["type"] == "pedestrian"
            and (_is_campus_road(ped_roads.get(e["id"], "")) or self._ped_subkinds.get(e["id"]) in CAMPUS_PED_SUBKINDS)
            and ped_roads.get(e["id"], "") not in TDN_GATE_NO_BRAKE_EDGES
            and math.hypot(e["x"] - tx, e["y"] - ty) > TDN_GATE_NO_BRAKE_RADIUS
        ]
        if not campus_motos or not campus_peds:
            return
        for moto in campus_motos:
            mx, my, mid = moto["x"], moto["y"], moto["id"]
            for ped in campus_peds:
                pid = ped["id"]
                if abs(mx - ped["x"]) > CAMPUS_COLLISION_RADIUS or abs(my - ped["y"]) > CAMPUS_COLLISION_RADIUS:
                    continue
                if math.hypot(mx - ped["x"], my - ped["y"]) > CAMPUS_COLLISION_RADIUS:
                    continue
                if (mid, pid) in self._collision_cooldown or (pid, "*") in self._collision_cooldown:
                    continue
                self.campus_collisions += 1
                cool_until = self.sim_time + CAMPUS_COLLISION_COOLDOWN
                inc_until = self.sim_time + CAMPUS_INCIDENT_DURATION
                self._collision_cooldown[(mid, pid)] = cool_until
                self._collision_cooldown[(pid, "*")] = cool_until
                self._incident_until[mid] = inc_until
                self._incident_until[pid] = inc_until
                if self.connection:
                    try:
                        base_speed = self._ped_base_speeds.get(pid, 3.40)
                        ped_road = ped_roads.get(pid, "")
                        react_speed = min(5.4, base_speed * 1.25) if ped_road.startswith(":") else 0.05
                        self.connection.person.setSpeed(pid, react_speed)
                        self._paused_peds[pid] = (inc_until, base_speed)
                    except traci.exceptions.TraCIException:
                        pass
                    try:
                        self.connection.vehicle.slowDown(mid, 3.5, 0.8)
                    except traci.exceptions.TraCIException:
                        pass

    def step(self):
        if self.status != "running" or not self.connection:
            return
        c = self.connection
        self._step_transition()
        tx, ty = TDN_CENTER
        ped_r2 = TDN_CROWD_PED_RADIUS * TDN_CROWD_PED_RADIUS
        self._near_tdn_peds = sum(
            1 for e in self.entities
            if e["type"] == "pedestrian"
            and e.get("pose") != "sit"
            and (e["x"] - tx) * (e["x"] - tx) + (e["y"] - ty) * (e["y"] - ty) <= ped_r2
        )
        self._spawn_scale = compute_spawn_throttle(self.entities, self.pending)
        cur_demand = self._current_demand()
        effective_demand = {kind: cur_demand[kind] * self._spawn_scale[kind] for kind in KINDS}
        counts = advance_demand(self.credits, effective_demand, STEP)
        for kind, count in counts.items():
            for _ in range(count):
                rng = self.rngs[kind]
                object_id = f"{kind}_{self.issued[kind]:07d}"
                if kind == "pedestrian":
                    route, ped_vtype = self._select_ped_route_and_type(rng)
                    subkind = route.get("subkind", "external")
                    start_pos = route.get("startPos", 0)
                    max_pos = route.get("maxStartPos", start_pos)
                    pos = rng.uniform(start_pos, max_pos) if max_pos > start_pos else start_pos
                    c.person.add(object_id, route["edges"][0], pos, typeID=ped_vtype)
                    c.person.appendWalkingStage(object_id, route["edges"], route.get("endPos", -1))
                    self._ped_subkinds[object_id] = subkind
                    self._ped_route_dir[object_id] = _infer_flow_dir("pedestrian", route)
                    self._ped_base_speeds[object_id] = PED_VTYPE_MAX_SPEEDS.get(ped_vtype, 1.4)
                    if subkind == "campus_midblock_cross":
                        self._tracked_midblock_peds[object_id] = False
                else:
                    pools = self.route_pools[kind]
                    origin = rng.choice(self.origin_choices[kind])
                    route = rng.choice(pools[origin])
                    if kind == "motorcycle":
                        moto_idx = self.issued["motorcycle"]
                        if "moto_fast" in self._available_ped_vtypes and "moto_slow" in self._available_ped_vtypes:
                            if "moto_filter" in self._available_ped_vtypes:
                                vtype = ("moto_fast", "motorcycle", "moto_filter", "moto_slow", "motorcycle")[moto_idx % 5]
                            else:
                                vtype = ("moto_fast", "motorcycle", "moto_fast", "moto_slow", "motorcycle")[moto_idx % 5]
                        else:
                            vtype = "motorcycle"
                    else:
                        car_idx = self.issued["car"]
                        if "car_fast" in self._available_ped_vtypes and "car_slow" in self._available_ped_vtypes:
                            vtype = ("car_fast", "car", "car", "car_slow", "car")[car_idx % 5]
                        else:
                            vtype = "car"
                    c.vehicle.add(
                        object_id,
                        route["id"],
                        typeID=vtype,
                        departLane="best",
                        departPos="free",
                        departSpeed="max",
                    )
                    self._veh_vtypes[object_id] = vtype
                    if kind == "motorcycle":
                        self._moto_route_dir[object_id] = _infer_flow_dir("motorcycle", route)
                        self._moto_subkinds[object_id] = route.get("subkind", "external")
                self.issued[kind] += 1
                self._departures_log.write(json.dumps({"simTime": round(self.sim_time, 6), "id": object_id,
                                                       "route": route["id"]}) + "\n")
        c.simulationStep()
        self.sim_time = c.simulation.getTime()
        if self._transition and self._transition_progress() + 1e-8 >= 1.0:
            self._step_transition()
        departed = c.simulation.getDepartedIDList()
        self.inserted_total += len(departed)
        if departed:
            self.inserted.append((self.sim_time, len(departed)))
        while self.inserted and self.inserted[0][0] <= self.sim_time - 60:
            self.inserted.popleft()
        self.arrived_total += c.simulation.getArrivedNumber()
        for vid in c.simulation.getArrivedIDList():
            self._moto_route_dir.pop(vid, None)
            self._moto_subkinds.pop(vid, None)
            self._veh_vtypes.pop(vid, None)
            self._veh_speed_factors.pop(vid, None)
        self.teleports += c.simulation.getStartingTeleportNumber()
        self.collisions += c.simulation.getCollidingVehiclesNumber()
        for object_id in departed:
            c.vehicle.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_TYPE, tc.VAR_ROAD_ID])
        for object_id in c.simulation.getDepartedPersonIDList():
            c.person.subscribe(object_id, [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_ROAD_ID])
            self._seen_peds.add(object_id)
        self._update_corridor_congestion()
        self._release_paused_pedestrians()
        moving_entities = []
        moto_roads = {}
        veh_roads = {}
        ped_roads = {}
        person_results = c.person.getAllSubscriptionResults()
        for pid in list(self._tracked_midblock_peds):
            if pid in person_results:
                self._tracked_midblock_peds[pid] = True
            elif self._tracked_midblock_peds[pid]:
                self._tracked_midblock_peds.pop(pid, None)
        for pid in list(self._ped_subkinds):
            if pid not in person_results and (
                pid in self._seen_peds
                or (pid not in self._tracked_midblock_peds and int(pid.split("_")[1]) < self.issued["pedestrian"] - 200)
            ):
                self._ped_subkinds.pop(pid, None)
                self._ped_route_dir.pop(pid, None)
                self._ped_base_speeds.pop(pid, None)
                self._paused_peds.pop(pid, None)
                self._seen_peds.discard(pid)
        for domain, pedestrian in ((c.vehicle, False), (c.person, True)):
            results = person_results if pedestrian else domain.getAllSubscriptionResults()
            for object_id, values in results.items():
                if not values or tc.VAR_POSITION not in values:
                    continue
                raw_type = "" if pedestrian else values[tc.VAR_TYPE]
                kind = "pedestrian" if pedestrian else ("motorcycle" if raw_type.startswith("moto") else ("car" if raw_type.startswith("car") else raw_type))
                length, width = self.dimensions[kind]
                x, y = values[tc.VAR_POSITION]
                road_id = values.get(tc.VAR_ROAD_ID, "")
                if pedestrian:
                    ped_roads[object_id] = road_id
                else:
                    veh_roads[object_id] = road_id
                    if kind == "motorcycle":
                        moto_roads[object_id] = road_id
                moving_entities.append({
                    "id": object_id,
                    "type": kind,
                    "x": x,
                    "y": y,
                    "angle": values[tc.VAR_ANGLE],
                    "speed": values[tc.VAR_SPEED],
                    "length": length,
                    "width": width,
                })
        self._update_situational_speeds(moving_entities, veh_roads)
        self._resolve_campus_collisions(moving_entities, ped_roads, moto_roads)
        self._step_tls_control(moving_entities, veh_roads)
        for entity in moving_entities:
            if self.sim_time < self._incident_until.get(entity["id"], -1.0):
                entity["incident"] = True
        tdn_x, tdn_y = TDN_CENTER
        moving_entities.sort(
            key=lambda e: (
                (e["x"] - tdn_x) * (e["x"] - tdn_x) + (e["y"] - tdn_y) * (e["y"] - tdn_y),
                e["id"],
            )
        )
        self.entities = moving_entities + self._dwell_entities
        self.pending = len(c.simulation.getPendingVehicles())
        self.signals = self._read_signals(c)
        if self.sim_time + 1e-8 >= self._next_stat:
            state = self.snapshot()
            m = state["metrics"]
            self._stats.writerow([self.sim_time, *(m["active"][k] for k in KINDS), self.pending,
                                  m["insertedLast60"], m["halting"], m["meanSpeed"],
                                  *(self.issued[k] for k in KINDS)])
            self._stats_file.flush()
            self._departures_log.flush()
            self._next_stat += 1

    def snapshot(self):
        active = dict.fromkeys(KINDS, 0)
        vehicles = []
        for entity in self.entities:
            active[entity["type"]] += 1
            if entity["type"] != "pedestrian":
                vehicles.append(entity)
        metrics = {"active": active, "pending": self.pending,
                   "insertedLast60": sum(count for _, count in self.inserted),
                   "halting": sum(e["speed"] < 0.1 for e in vehicles),
                   "meanSpeed": sum(e["speed"] for e in vehicles) / len(vehicles) if vehicles else 0,
                   "issued": self.issued.copy(), "insertedTotal": self.inserted_total,
                   "arrivedTotal": self.arrived_total, "teleports": self.teleports,
                   "collisions": self.collisions, "campusCollisions": self.campus_collisions,
                   "spawnScale": {k: round(v, 3) for k, v in self._spawn_scale.items()}}
        transition = None
        if self._transition:
            transition = {
                "from": self._transition["from"],
                "to": self._transition["to"],
                "progress": round(self._transition_progress(), 3),
            }
        return {"type": "state", "status": self.status, "simTime": self.sim_time,
                "networkId": self.network_id, "runId": self.run_dir.name if self.connection else None,
                "scenario": self.scenario, "simSpeed": self.sim_speed, "transition": transition,
                "demand": self.demand.copy(), "seed": self.seed, "entities": self.entities,
                "metrics": metrics, "signals": self.signals, "trafficLight": self._tls_snapshot(),
                "message": self.message}

    def close(self):
        if self.connection:
            try:
                self.connection.close(wait=False)
            except (OSError, traci.exceptions.TraCIException, traci.exceptions.FatalTraCIError):
                pass
            finally:
                # TraCI can fail sending CMD_CLOSE before closing its socket after SUMO exits.
                if self.connection._socket is not None:
                    self.connection._socket.close()
                    self.connection._socket = None
            self.connection = None
        if self.process:
            try:
                self.process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.process.terminate()
                try:
                    self.process.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
            self.process = None
        if self.run_dir and self._files:
            elapsed = time.perf_counter() - self._started_wall if self._started_wall else 0
            summary = {"simTime": self.sim_time, "wallSeconds": elapsed,
                       "realtimeFactor": self.sim_time / elapsed if elapsed else 0,
                       "metrics": self.snapshot()["metrics"], "status": self.status,
                       "message": self.message}
            self._write_json(self.run_dir / "summary.json", summary)
        for file in self._files:
            file.close()
        self._files = []
        self._veh_vtypes.clear()
        self._veh_speed_factors.clear()
        self._speed_ctrl_tick = 0
        self.status = "idle"

    def fail(self, error):
        self.message = f"{error} — xem sumo.log trong thư mục lần chạy."
        self.status = "error"
        self.close()
        self.status = "error"

