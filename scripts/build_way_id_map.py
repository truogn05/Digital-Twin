"""Sinh file HTML tra cuu Way ID cho toan bo khu KTX + xung quanh truong Bach khoa.

Nguon du lieu : sumo/pilot.osm.xml (OSM extract dung de build mang SUMO)
He toa do     : UTM48N + netOffset cua sumo/pilot.net.xml -> trung khung web/public/map.json
Ket qua       : way-id-map.html (1 file duy nhat, khong phu thuoc mang)

Chay lai khi pilot.osm.xml thay doi:
    python scripts/build_way_id_map.py
"""
import json
import math
import xml.etree.ElementTree as ET

SRC = "sumo/pilot.osm.xml"
OUT = "way-id-map.html"
OFF_X, OFF_Y = -587427.63, -2322330.30

# highway -> (nhom ve, do rong m)
STYLE = {
    "motorway": ("major", 8), "trunk": ("major", 8), "primary": ("major", 7),
    "primary_link": ("major", 5), "secondary": ("major", 6), "secondary_link": ("major", 5),
    "tertiary": ("mid", 5.5), "tertiary_link": ("mid", 4.5),
    "residential": ("mid", 4.5), "unclassified": ("mid", 4),
    "living_street": ("mid", 3.5), "service": ("minor", 3.2),
    "footway": ("walk", 1.3), "path": ("walk", 1.2), "pedestrian": ("walk", 2.2),
    "steps": ("walk", 1.6), "cycleway": ("walk", 1.4),
}
ORDER = {"walk": 0, "minor": 1, "mid": 2, "major": 3}


def utm_forward(lon, lat):
    """WGS84 -> UTM zone 48N (m), cong thuc Snyder."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    lon0 = math.radians(6 * 48 - 183)
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    phi, lam = math.radians(lat), math.radians(lon)
    N = a / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    T = math.tan(phi) ** 2
    C = ep2 * math.cos(phi) ** 2
    A = (lam - lon0) * math.cos(phi)
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
             - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi)
             - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))
    x = k0 * N * (A + (1 - T + C) * A ** 3 / 6
                  + (5 - 18 * T + T ** 2 + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000.0
    y = k0 * (M + N * math.tan(phi) * (A ** 2 / 2 + (5 - T + 9 * C + 4 * C ** 2) * A ** 4 / 24
                                       + (61 - 58 * T + T ** 2 + 600 * C - 330 * ep2) * A ** 6 / 720))
    return x, y


def load_ways():
    root = ET.parse(SRC).getroot()
    nodes = {n.get("id"): (float(n.get("lon")), float(n.get("lat"))) for n in root.findall("node")}
    ways = []
    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        hw = tags.get("highway")
        if not hw:
            continue
        pts = []
        for nd in w.findall("nd"):
            ll = nodes.get(nd.get("ref"))
            if ll:
                ex, ny = utm_forward(*ll)
                pts.append((round(ex + OFF_X, 1), round(ny + OFF_Y, 1)))
        if len(pts) < 2:
            continue
        group, width = STYLE.get(hw, ("minor", 3.0))
        length = round(sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1)))
        ways.append({
            "id": w.get("id"),
            "name": tags.get("name", ""),
            "hw": hw,
            "g": group,
            "w": width,
            "len": length,
            "pts": pts,
        })
    ways.sort(key=lambda d: (ORDER[d["g"]], d["name"] or "zzz", d["id"]))
    return ways


HTML = r"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Way ID — KTX Bách khoa &amp; khu vực quanh trường</title>
<style>
  :root {
    --bg: #0a1120;
    --panel: #0f1829;
    --panel-2: #131f33;
    --border: #1e2b41;
    --text: #e3e9f3;
    --muted: #7d8da6;
    --accent: #38bdf8;
    --major: #8b9cb3;
    --mid: #687a92;
    --minor: #4c5c74;
    --walk: #34425c;
  }
  * { box-sizing: border-box; }
  html, body { height: 100%; }
  body {
    margin: 0;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--text);
    overflow: hidden;
  }
  .layout {
    display: grid;
    grid-template-columns: 1fr 360px;
    height: 100vh;
  }
  @media (max-width: 860px) {
    .layout { grid-template-columns: 1fr; grid-template-rows: 62vh 1fr; height: auto; }
    body { overflow: auto; }
  }

  /* ---------- MAP ---------- */
  .map-wrap { position: relative; overflow: hidden; background:
      radial-gradient(1200px 700px at 60% 40%, #101c2f 0%, #0a1120 70%); }
  svg#map { width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
  svg#map.dragging { cursor: grabbing; }

  .way { fill: none; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
  .way.g-major { stroke: var(--major); }
  .way.g-mid   { stroke: var(--mid); }
  .way.g-minor { stroke: var(--minor); }
  .way.g-walk  { stroke: var(--walk); stroke-dasharray: 3 2.5; }
  .way.on { stroke: var(--accent); }

  .hit { fill: none; stroke: transparent; stroke-width: 12; stroke-linecap: round;
         stroke-linejoin: round; cursor: pointer; }

  #highlight { fill: none; stroke: var(--accent); stroke-linecap: round;
               stroke-linejoin: round; pointer-events: none; opacity: 0.18; }
  #highlight-core { fill: none; stroke: var(--accent); stroke-linecap: round;
                    stroke-linejoin: round; pointer-events: none; }

  .hud {
    position: absolute; left: 14px; top: 14px; display: flex; align-items: center;
    gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--muted);
    background: rgba(10, 17, 32, 0.72); border: 1px solid var(--border);
    border-radius: 10px; padding: 7px 12px; backdrop-filter: blur(6px);
  }
  .hud b { color: var(--text); font-weight: 600; }
  .hud .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }

  .zoom {
    position: absolute; right: 14px; bottom: 14px; display: flex; flex-direction: column; gap: 6px;
  }
  .btn {
    border: 1px solid var(--border); background: rgba(19, 31, 51, 0.92); color: var(--text);
    border-radius: 8px; padding: 7px 11px; font-size: 12px; font-weight: 600;
    cursor: pointer; line-height: 1; min-width: 34px;
  }
  .btn:hover { background: #1b2942; border-color: #2c3d59; }

  /* ---------- SIDEBAR ---------- */
  aside {
    background: var(--panel); border-left: 1px solid var(--border);
    display: flex; flex-direction: column; min-height: 0;
  }
  .card { padding: 14px 16px; border-bottom: 1px solid var(--border); background: var(--panel-2); }
  .k {
    font-size: 10px; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--muted); font-weight: 700;
  }
  .wayid {
    font-family: Consolas, "SF Mono", monospace; font-size: 26px; font-weight: 700;
    color: var(--accent); line-height: 1.15; margin-top: 2px; letter-spacing: -0.01em;
    word-break: break-all;
  }
  .wayid.empty { color: var(--muted); font-size: 20px; }
  .wname { font-size: 14px; font-weight: 600; margin-top: 8px; line-height: 1.35; }
  .wname.empty { color: var(--muted); font-weight: 400; font-size: 13px; }
  .osm {
    display: inline-block; margin-top: 10px; font-size: 12px; color: var(--accent);
    text-decoration: none; border-bottom: 1px dashed rgba(56, 189, 248, 0.45);
  }
  .osm.hide { display: none; }

  .list-head { padding: 10px 16px 8px; display: flex; align-items: baseline; justify-content: space-between; }
  .list-head span { font-size: 11px; color: var(--muted); }
  .search-wrap { padding: 0 12px 10px; }
  #search {
    width: 100%; background: #0b1424; border: 1px solid var(--border); color: var(--text);
    border-radius: 8px; padding: 8px 10px; font-size: 13px; outline: none;
  }
  #search:focus { border-color: #2f4a6b; }
  #search::placeholder { color: #55647c; }

  .list { flex: 1; overflow-y: auto; padding: 0 8px 12px; min-height: 0; }
  .row {
    display: flex; align-items: center; gap: 10px; padding: 7px 8px; border-radius: 7px;
    cursor: pointer; border: 1px solid transparent;
  }
  .row:hover { background: #16233a; }
  .row.active { background: rgba(56, 189, 248, 0.12); border-color: rgba(56, 189, 248, 0.45); }
  .row .nm {
    flex: 1; font-size: 12.5px; line-height: 1.3; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap;
  }
  .row .nm.noname { color: var(--muted); font-style: italic; }
  .row .id {
    font-family: Consolas, monospace; font-size: 11.5px; color: var(--muted);
    background: #0b1424; border: 1px solid var(--border); border-radius: 5px;
    padding: 2px 6px; flex-shrink: 0;
  }
  .row.active .id { color: var(--accent); border-color: rgba(56, 189, 248, 0.4); }

  .list::-webkit-scrollbar { width: 10px; }
  .list::-webkit-scrollbar-thumb { background: #1e2b41; border-radius: 6px; }
</style>
</head>
<body>
<div class="layout">
  <div class="map-wrap">
    <svg id="map" xmlns="http://www.w3.org/2000/svg">
      <g id="layer-ways"></g>
      <g id="layer-hi">
        <polyline id="highlight"></polyline>
        <polyline id="highlight-core"></polyline>
      </g>
      <g id="layer-hit"></g>
    </svg>

    <div class="hud">
      <span class="dot"></span>
      <span><b>__COUNT__</b> way · bấm vào đường để xem Way ID</span>
    </div>

    <div class="zoom">
      <button class="btn" id="zin" title="Phóng to">+</button>
      <button class="btn" id="zout" title="Thu nhỏ">−</button>
      <button class="btn" id="zfit" title="Vừa khung">⤢</button>
    </div>
  </div>

  <aside>
    <div class="card">
      <div class="k">Way ID</div>
      <div class="wayid empty" id="dId">—</div>
      <div class="wname empty" id="dName">Bấm vào một đoạn đường trên bản đồ</div>
      <a class="osm hide" id="dOsm" target="_blank" rel="noopener">Mở trên OpenStreetMap ↗</a>
    </div>

    <div class="list-head">
      <div class="k">Danh sách way</div>
      <span id="count">__COUNT__</span>
    </div>
    <div class="search-wrap">
      <input id="search" type="search" placeholder="Tìm tên đường hoặc way ID…" />
    </div>
    <div class="list" id="list"></div>
  </aside>
</div>

<script>
const WAYS = __DATA__;
const W = 954.1, H = 984.9;          // khung toa do SUMO cua vung pilot
const svg = document.getElementById("map");
const layerWays = document.getElementById("layer-ways");
const layerHit = document.getElementById("layer-hit");
const hi = document.getElementById("highlight");
const hiCore = document.getElementById("highlight-core");
const NS = "http://www.w3.org/2000/svg";

const Y = (y) => H - y;              // SUMO Y huong Bac -> SVG Y huong xuong
const pathOf = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + Y(p[1])).join(" ");

function el(tag, attrs) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}

// --- ve toan bo way ---
const fragWays = document.createDocumentFragment();
const fragHits = document.createDocumentFragment();
const byId = new Map();

WAYS.forEach((w) => {
  const d = pathOf(w.pts);
  const line = el("path", { class: "way g-" + w.g, d, "stroke-width": w.w });
  fragWays.appendChild(line);

  const hit = el("path", { class: "hit", d });
  hit.addEventListener("click", (e) => { e.stopPropagation(); select(w.id); });
  fragHits.appendChild(hit);

  byId.set(w.id, { w, line });
});
layerWays.appendChild(fragWays);
layerHit.appendChild(fragHits);

// --- danh sach ben phai ---
const list = document.getElementById("list");
const rows = new Map();
const fragList = document.createDocumentFragment();

WAYS.slice().sort((a, b) => {
  const an = a.name || "\uffff", bn = b.name || "\uffff";
  return an.localeCompare(bn, "vi") || a.id.localeCompare(b.id);
}).forEach((w) => {
  const row = document.createElement("div");
  row.className = "row";
  row.dataset.id = w.id;
  const nm = document.createElement("div");
  nm.className = "nm" + (w.name ? "" : " noname");
  nm.textContent = w.name || "Không tên";
  nm.title = w.name || "Không tên";
  const id = document.createElement("div");
  id.className = "id";
  id.textContent = w.id;
  row.append(nm, id);
  row.addEventListener("click", () => select(w.id, true));
  fragList.appendChild(row);
  rows.set(w.id, row);
});
list.appendChild(fragList);

// --- chon / highlight ---
let current = null;

function select(id, fromList) {
  const item = byId.get(id);
  if (!item) return;
  if (current) {
    byId.get(current).line.classList.remove("on");
    rows.get(current)?.classList.remove("active");
  }
  current = id;
  item.line.classList.add("on");
  const row = rows.get(id);
  row?.classList.add("active");
  row?.scrollIntoView({ block: "nearest" });

  hi.setAttribute("d", item.line.getAttribute("d"));
  hi.setAttribute("stroke-width", item.w.w + 9);
  hiCore.setAttribute("d", item.line.getAttribute("d"));
  hiCore.setAttribute("stroke-width", Math.max(2.6, item.w.w * 0.55));

  const dId = document.getElementById("dId");
  dId.textContent = item.w.id;
  dId.classList.remove("empty");
  const dName = document.getElementById("dName");
  dName.textContent = item.w.name || "Không tên";
  dName.classList.toggle("empty", !item.w.name);
  const a = document.getElementById("dOsm");
  a.href = "https://www.openstreetmap.org/way/" + item.w.id;
  a.classList.remove("hide");

  if (fromList) zoomTo(item.w);
}

function clearSel() {
  if (current) {
    byId.get(current).line.classList.remove("on");
    rows.get(current)?.classList.remove("active");
  }
  current = null;
  hi.setAttribute("d", "");
  hiCore.setAttribute("d", "");
  const dId = document.getElementById("dId");
  dId.textContent = "—";
  dId.classList.add("empty");
  const dName = document.getElementById("dName");
  dName.textContent = "Bấm vào một đoạn đường trên bản đồ";
  dName.classList.add("empty");
  document.getElementById("dOsm").classList.add("hide");
}

// --- zoom / pan ---
const W0 = W, H0 = H;
let view = { x: 0, y: 0, w: W, h: H };
let userMoved = false;
const apply = () => svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);

function fitAll() {
  const r = svg.getBoundingClientRect();
  const ar = r.width && r.height ? r.width / r.height : 1.5;
  let vw = W0 + 30, vh = H0 + 30;
  if (vw / vh < ar) vw = vh * ar; else vh = vw / ar;
  view = { x: W0 / 2 - vw / 2, y: H0 / 2 - vh / 2, w: vw, h: vh };
  apply();
}
fitAll();
window.addEventListener("resize", () => { if (!userMoved) fitAll(); });

function zoomTo(w) {
  const xs = w.pts.map((p) => p[0]), ys = w.pts.map((p) => Y(p[1]));
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const pad = 45;
  let vw = Math.max(maxX - minX + pad * 2, 90);
  let vh = Math.max(maxY - minY + pad * 2, 90);
  const ar = svg.clientWidth / svg.clientHeight || 1.4;
  if (vw / vh < ar) vw = vh * ar; else vh = vw / ar;
  view = { x: (minX + maxX) / 2 - vw / 2, y: (minY + maxY) / 2 - vh / 2, w: vw, h: vh };
  userMoved = true;
  apply();
}

function zoomAt(factor, cx, cy) {
  const nx = cx - (cx - view.x) * factor;
  const ny = cy - (cy - view.y) * factor;
  view = { x: nx, y: ny, w: view.w * factor, h: view.h * factor };
  userMoved = true;
  apply();
}

const clampZoom = (f) => {
  const nw = view.w * f;
  return nw < 60 ? 60 / view.w : nw > 3000 ? 3000 / view.w : f;
};

document.getElementById("zin").onclick = () => zoomAt(clampZoom(0.75), view.x + view.w / 2, view.y + view.h / 2);
document.getElementById("zout").onclick = () => zoomAt(clampZoom(1.33), view.x + view.w / 2, view.y + view.h / 2);
document.getElementById("zfit").onclick = () => { userMoved = false; fitAll(); };

function toSvgPoint(e) {
  const r = svg.getBoundingClientRect();
  return { x: view.x + ((e.clientX - r.left) / r.width) * view.w,
           y: view.y + ((e.clientY - r.top) / r.height) * view.h };
}

svg.addEventListener("wheel", (e) => {
  e.preventDefault();
  const p = toSvgPoint(e);
  zoomAt(clampZoom(e.deltaY < 0 ? 0.85 : 1.18), p.x, p.y);
}, { passive: false });

let drag = null;
let moved = 0;
svg.addEventListener("pointerdown", (e) => {
  if (e.target.classList.contains("hit")) return;
  drag = { cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y };
  moved = 0;
  svg.classList.add("dragging");
  try { svg.setPointerCapture(e.pointerId); } catch (_) {}
});
svg.addEventListener("pointermove", (e) => {
  if (!drag) return;
  const r = svg.getBoundingClientRect();
  moved += Math.abs(e.clientX - drag.cx) + Math.abs(e.clientY - drag.cy);
  view.x = drag.vx - ((e.clientX - drag.cx) / r.width) * view.w;
  view.y = drag.vy - ((e.clientY - drag.cy) / r.height) * view.h;
  userMoved = true;
  apply();
});
const endDrag = () => { drag = null; svg.classList.remove("dragging"); };
svg.addEventListener("pointerup", endDrag);
svg.addEventListener("pointercancel", endDrag);

svg.addEventListener("click", (e) => {
  if (moved > 5) return;                        // vua keo ban do -> khong bo chon
  if (!e.target.classList.contains("hit")) clearSel();
});

// --- tim kiem ---
document.getElementById("search").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  let n = 0;
  rows.forEach((row, id) => {
    const w = byId.get(id).w;
    const hit = !q || (w.name || "").toLowerCase().includes(q) || id.includes(q);
    row.style.display = hit ? "" : "none";
    if (hit) n++;
  });
  document.getElementById("count").textContent = q ? n + " / " + WAYS.length : WAYS.length;
});
</script>
</body>
</html>
"""


if __name__ == "__main__":
    ways = load_ways()
    data = json.dumps(ways, ensure_ascii=False, separators=(",", ":"))
    html = HTML.replace("__DATA__", data).replace("__COUNT__", str(len(ways)))
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"wrote {OUT}: {len(ways)} ways, {len(html) / 1024:.0f} KB")
