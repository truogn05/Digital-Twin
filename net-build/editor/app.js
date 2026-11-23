(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";

  const NOTE_TAGS = {
    gate: { label: "Cổng / Nút giao", color: "#38bdf8" },
    parking: { label: "Bãi đỗ xe", color: "#f59e0b" },
    bottleneck: { label: "Điểm nghẽn", color: "#f43f5e" },
    idea: { label: "Ý tưởng luồng", color: "#a855f7" },
    issue: { label: "Cần sửa mạng", color: "#fb7185" },
    general: { label: "Ghi chú chung", color: "#34d399" },
  };

  const ARROW_COLORS = [
    { hex: "#f43f5e", marker: "arr-sketch-rose", name: "Đỏ hồng" },
    { hex: "#f59e0b", marker: "arr-sketch-amber", name: "Vàng cam" },
    { hex: "#38bdf8", marker: "arr-sketch-sky", name: "Xanh dương" },
    { hex: "#34d399", marker: "arr-sketch-emerald", name: "Xanh lá" },
    { hex: "#c084fc", marker: "arr-sketch-violet", name: "Tím" },
  ];

  const KIND_META = {
    motorcycle: { label: "Xe máy", icon: "🏍️", color: "#f59e0b", marker: "arr-moto" },
    car: { label: "Ô tô", icon: "🚗", color: "#38bdf8", marker: "arr-car" },
    pedestrian: { label: "Đi bộ", icon: "🚶", color: "#34d399", marker: "arr-ped" },
    any: { label: "Chung", icon: "➡️", color: "#f43f5e", marker: "arr-sketch-rose" },
  };

  const state = {
    snapshot: null,
    workspace: null,
    history: [],
    status: null,
    dirty: false,

    edgeById: new Map(),
    wayById: new Map(),

    mode: "select", // select | single | build | arrow | note
    activeKind: "motorcycle",
    activeTab: "routes",

    selectedRouteId: null,
    selectedWayId: null,
    selectedEdgeId: null,
    selectedArrowId: null,
    selectedNoteId: null,
    filterByWayId: null,

    // Mode options
    singleScope: "way", // way | edge
    singleDir: "forward", // forward | reverse | both

    buildWaypoints: [], // edge IDs
    buildPreview: null,
    buildError: "",
    editingRouteId: null,

    arrowPoints: [], // [[x, y], ...] in SUMO coords
    arrowStraight2Pt: true,
    arrowColor: "#f43f5e",
    arrowStyle: "solid",
    arrowLabel: "",
    hoverSumoPt: null,

    // Dragging arrow handle
    dragHandle: null, // { arrowId, ptIndex }

    // Layers
    layers: {
      buildings: true,
      edgeDirs: true,
      motorcycle: true,
      car: true,
      pedestrian: true,
      arrows: true,
      notes: true,
      coreOnly: true,
    },

    undoStack: [],
    redoStack: [],
  };

  // DOM refs
  const svg = document.getElementById("map");
  const layerBuildings = document.getElementById("layer-buildings");
  const layerEdges = document.getElementById("layer-edges");
  const layerEdgeDirs = document.getElementById("layer-edge-dirs");
  const layerRoutes = document.getElementById("layer-routes");
  const layerHighlight = document.getElementById("layer-highlight");
  const layerDraft = document.getElementById("layer-draft");
  const layerArrows = document.getElementById("layer-arrows");
  const layerNotes = document.getElementById("layer-notes");
  const layerLabels = document.getElementById("layer-labels");
  const layerHit = document.getElementById("layer-hit");

  const syncBadge = document.getElementById("syncBadge");
  const modeBar = document.getElementById("modeBar");
  const tooltip = document.getElementById("tooltip");
  const coordsHud = document.getElementById("coordsHud");
  const toastStack = document.getElementById("toastStack");

  // Map view state
  let W0 = 954.1;
  let H0 = 984.9;
  let view = { x: 0, y: 0, w: W0, h: H0 };
  let userMoved = false;

  const toSvgY = (y) => H0 - y;
  const fromSvgY = (sy) => H0 - sy;
  const pathFromSumoPts = (pts) =>
    pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${toSvgY(p[1])}`).join(" ");

  function el(tag, attrs = {}, text = null) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== null && v !== undefined) n.setAttribute(k, String(v));
    }
    if (text !== null) n.textContent = text;
    return n;
  }

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg, kind = "info", duration = 3400) {
    const t = document.createElement("div");
    t.className = `toast ${kind}`;
    t.textContent = msg;
    toastStack.appendChild(t);
    setTimeout(() => {
      t.style.opacity = "0";
      t.style.transition = "opacity 0.25s";
      setTimeout(() => t.remove(), 260);
    }, duration);
  }

  async function api(url, options = {}) {
    const opts = { ...options };
    if (opts.body && typeof opts.body !== "string") {
      opts.headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
      opts.body = JSON.stringify(opts.body);
    }
    const resp = await fetch(url, opts);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    return data;
  }

  function nextId(prefix, existingIds) {
    const set = new Set(existingIds);
    for (let i = 1; i < 99999; i++) {
      const id = `${prefix}_${String(i).padStart(3, "0")}`;
      if (!set.has(id)) return id;
    }
    return `${prefix}_${Date.now()}`;
  }

  function markerForArrowColor(hex) {
    const hit = ARROW_COLORS.find((c) => c.hex.toLowerCase() === String(hex || "").toLowerCase());
    return hit ? hit.marker : "arr-sketch-rose";
  }

  // ---------- UNDO / REDO ----------
  function pushUndo() {
    if (!state.workspace) return;
    state.undoStack.push(JSON.stringify(state.workspace));
    if (state.undoStack.length > 50) state.undoStack.shift();
    state.redoStack = [];
    state.dirty = true;
    updateHeaderStatus();
  }

  function undo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(JSON.stringify(state.workspace));
    state.workspace = JSON.parse(state.undoStack.pop());
    state.dirty = true;
    renderAll();
    toast("Đã hoàn tác", "info", 1500);
  }

  function redo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(JSON.stringify(state.workspace));
    state.workspace = JSON.parse(state.redoStack.pop());
    state.dirty = true;
    renderAll();
    toast("Đã làm lại", "info", 1500);
  }

  function updateHeaderStatus() {
    document.getElementById("btnUndo").disabled = state.undoStack.length === 0;
    document.getElementById("btnRedo").disabled = state.redoStack.length === 0;

    if (!state.status) return;
    if (state.dirty) {
      syncBadge.textContent = "● Có thay đổi chưa Save (chỉ trong trình duyệt)";
      syncBadge.className = "brand-sub dirty";
    } else if (state.status.inSyncWithProject) {
      syncBadge.textContent = "✓ Đã đồng bộ với dự án gốc (sumo/)";
      syncBadge.className = "brand-sub synced";
    } else {
      syncBadge.textContent = "💾 Đã Save trong net-build/ (chưa Apply ra dự án gốc)";
      syncBadge.className = "brand-sub saved";
    }
  }

  // ---------- VIEWBOX / PAN / ZOOM ----------
  function applyView() {
    svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`);
  }

  function fitAll() {
    const r = svg.getBoundingClientRect();
    const ar = r.width && r.height ? r.width / r.height : 1.5;
    let vw = W0 + 40;
    let vh = H0 + 40;
    if (vw / vh < ar) vw = vh * ar;
    else vh = vw / ar;
    view = { x: W0 / 2 - vw / 2, y: H0 / 2 - vh / 2, w: vw, h: vh };
    applyView();
  }

  function zoomToCore() {
    // Focus HUST – Trần Đại Nghĩa – KTX Bách khoa (SUMO x: 100..660, y: 450..830)
    zoomToSumoPoints([[110, 460], [650, 825]], 35);
  }

  function zoomToSumoPoints(pts, pad = 45) {
    if (!pts || !pts.length) return;
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => toSvgY(p[1]));
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    let vw = Math.max(maxX - minX + pad * 2, 110);
    let vh = Math.max(maxY - minY + pad * 2, 110);
    const ar = (svg.clientWidth / svg.clientHeight) || 1.4;
    if (vw / vh < ar) vw = vh * ar;
    else vh = vw / ar;
    view = { x: (minX + maxX) / 2 - vw / 2, y: (minY + maxY) / 2 - vh / 2, w: vw, h: vh };
    userMoved = true;
    applyView();
  }

  function zoomAt(factor, cx, cy) {
    const nw = view.w * factor;
    const clamped = nw < 55 ? 55 / view.w : nw > 2800 ? 2800 / view.w : factor;
    view = {
      x: cx - (cx - view.x) * clamped,
      y: cy - (cy - view.y) * clamped,
      w: view.w * clamped,
      h: view.h * clamped,
    };
    userMoved = true;
    applyView();
  }

  function eventToSvgPt(e) {
    const r = svg.getBoundingClientRect();
    return {
      x: view.x + ((e.clientX - r.left) / r.width) * view.w,
      y: view.y + ((e.clientY - r.top) / r.height) * view.h,
    };
  }

  function eventToSumoPt(e) {
    const sp = eventToSvgPt(e);
    return [Number(sp.x.toFixed(2)), Number(fromSvgY(sp.y).toFixed(2))];
  }

  // ---------- GEOMETRY HELPERS ----------
  function routePoints(route) {
    const pts = [];
    for (const eid of route.edges || []) {
      const edge = state.edgeById.get(eid);
      if (!edge || !edge.pts || !edge.pts.length) continue;
      if (!pts.length) {
        pts.push(...edge.pts);
      } else {
        const last = pts[pts.length - 1];
        const first = edge.pts[0];
        if (Math.hypot(last[0] - first[0], last[1] - first[1]) < 0.8) {
          pts.push(...edge.pts.slice(1));
        } else {
          pts.push(...edge.pts);
        }
      }
    }
    return pts;
  }

  function routeLength(route) {
    let total = 0;
    for (const eid of route.edges || []) {
      const edge = state.edgeById.get(eid);
      if (edge) total += edge.len;
    }
    return Math.round(total);
  }

  function sampleArrowsAlongPolyline(pts, spacing = 75) {
    const marks = [];
    if (pts.length < 2) return marks;
    let distSince = spacing * 0.45;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const seg = Math.hypot(x1 - x0, y1 - y0);
      if (seg < 0.5) continue;
      const ux = (x1 - x0) / seg;
      const uy = (y1 - y0) / seg;
      let pos = 0;
      while (distSince + (seg - pos) >= spacing) {
        const step = spacing - distSince;
        pos += step;
        const mx = x0 + ux * pos;
        const my = y0 + uy * pos;
        marks.push({ x: mx, y: my, ux, uy });
        distSince = 0;
      }
      distSince += seg - pos;
    }
    if (!marks.length && pts.length >= 2) {
      const midIdx = Math.floor((pts.length - 1) / 2);
      const [x0, y0] = pts[midIdx];
      const [x1, y1] = pts[midIdx + 1];
      const seg = Math.hypot(x1 - x0, y1 - y0) || 1;
      marks.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, ux: (x1 - x0) / seg, uy: (y1 - y0) / seg });
    }
    return marks;
  }

  // ---------- STATIC NETWORK RENDERING ----------
  function renderStaticNetwork() {
    const snap = state.snapshot;
    if (!snap) return;

    // Buildings
    layerBuildings.innerHTML = "";
    const fragB = document.createDocumentFragment();
    for (const b of snap.buildings || []) {
      if (!b.pts || b.pts.length < 3) continue;
      const p = el("polygon", {
        class: b.isHust ? "bldg hust" : "bldg",
        points: b.pts.map((pt) => `${pt[0]},${toSvgY(pt[1])}`).join(" "),
      });
      fragB.appendChild(p);
      if (b.isHust && b.name) {
        fragB.appendChild(el("text", { class: "bldg-lbl", x: b.c[0], y: toSvgY(b.c[1]) }, b.name));
      }
    }
    layerBuildings.appendChild(fragB);

    // Labels
    layerLabels.innerHTML = "";
    const fragL = document.createDocumentFragment();
    for (const lb of snap.labels || []) {
      fragL.appendChild(el("text", { class: "map-lbl", x: lb.x, y: toSvgY(lb.y) }, lb.text));
    }
    layerLabels.appendChild(fragL);

    // Edges + directional arrows + hit areas
    layerEdges.innerHTML = "";
    layerEdgeDirs.innerHTML = "";
    layerHit.innerHTML = "";
    const fragE = document.createDocumentFragment();
    const fragD = document.createDocumentFragment();
    const fragH = document.createDocumentFragment();

    for (const edge of snap.edges || []) {
      if (!edge.pts || edge.pts.length < 2) continue;
      const d = pathFromSumoPts(edge.pts);
      const line = el("path", {
        class: `edge-line g-${edge.g}`,
        d,
        "stroke-width": Math.max(1.2, edge.w * 0.52),
        "data-edge-id": edge.id,
        "data-way-id": edge.wayId,
      });
      fragE.appendChild(line);

      // Edge directional arrow tick (only if edge >= 8m)
      if (edge.len >= 8) {
        const [mx, my] = edge.mid;
        const [dx, dy] = edge.udir;
        const len = 4.2;
        const x0 = mx - dx * len * 0.5;
        const y0 = my - dy * len * 0.5;
        const x1 = mx + dx * len * 0.5;
        const y1 = my + dy * len * 0.5;
        fragD.appendChild(el("line", {
          class: "edge-dir",
          x1: x0, y1: toSvgY(y0),
          x2: x1, y2: toSvgY(y1),
          "marker-end": "url(#arr-edge)",
        }));
      }

      const hit = el("path", {
        class: "hit-edge",
        d,
        "data-edge-id": edge.id,
        "data-way-id": edge.wayId,
      });
      hit.addEventListener("pointerenter", (ev) => showEdgeTooltip(ev, edge));
      hit.addEventListener("pointermove", (ev) => moveTooltip(ev));
      hit.addEventListener("pointerleave", hideTooltip);
      hit.addEventListener("click", (ev) => {
        if (moved > 5) return;
        ev.stopPropagation();
        onEdgeClicked(edge, ev);
      });
      fragH.appendChild(hit);
    }

    layerEdges.appendChild(fragE);
    layerEdgeDirs.appendChild(fragD);
    layerHit.appendChild(fragH);

    applyLayerVisibility();
  }

  function applyLayerVisibility() {
    layerBuildings.style.display = state.layers.buildings ? "" : "none";
    layerEdgeDirs.style.display = state.layers.edgeDirs ? "" : "none";
    layerArrows.style.display = state.layers.arrows ? "" : "none";
    layerNotes.style.display = state.layers.notes ? "" : "none";
  }

  // ---------- ROUTE / ARROW / NOTE RENDERING ----------
  function visibleRoutesForMap() {
    if (!state.workspace) return [];
    const routes = state.workspace.routes || [];
    return routes.filter((r) => {
      if (!state.layers[r.kind]) return false;
      if (state.layers.coreOnly && !r.inCoreFocus && r.id !== state.selectedRouteId) return false;
      if (!r.enabled && r.id !== state.selectedRouteId) return false;
      if (state.filterByWayId) {
        const hasWay = (r.edges || []).some((eid) => {
          const e = state.edgeById.get(eid);
          return e && e.wayId === state.filterByWayId;
        });
        if (!hasWay && r.id !== state.selectedRouteId) return false;
      }
      return true;
    });
  }

  function renderRoutesLayer() {
    layerRoutes.innerHTML = "";
    const frag = document.createDocumentFragment();
    const list = visibleRoutesForMap();

    for (const r of list) {
      const pts = routePoints(r);
      if (pts.length < 2) continue;
      const meta = KIND_META[r.kind];
      const cls = `route-path k-${r.kind}${r.enabled ? "" : " disabled"}${r.id === state.selectedRouteId ? " selected" : ""}`;
      const p = el("path", {
        class: cls,
        d: pathFromSumoPts(pts),
        "stroke-width": r.id === state.selectedRouteId ? 3.5 : 2.1,
        "marker-end": `url(#${meta.marker})`,
        "data-route-id": r.id,
      });
      if (state.mode === "select" && state.activeTab !== "ways") {
        p.addEventListener("pointerenter", (ev) => showRouteTooltip(ev, r));
        p.addEventListener("pointermove", moveTooltip);
        p.addEventListener("pointerleave", hideTooltip);
        p.addEventListener("click", (ev) => {
          if (moved > 5) return;
          ev.stopPropagation();
          selectRoute(r.id, false);
        });
      } else {
        p.style.pointerEvents = "none";
      }
      frag.appendChild(p);
    }
    layerRoutes.appendChild(frag);
  }

  function renderHighlightLayer() {
    layerHighlight.innerHTML = "";
    const frag = document.createDocumentFragment();

    // Selected route highlight
    if (state.selectedRouteId && state.workspace) {
      const r = state.workspace.routes.find((x) => x.id === state.selectedRouteId);
      if (r) {
        const pts = routePoints(r);
        if (pts.length >= 2) {
          const color = KIND_META[r.kind]?.color || "#38bdf8";
          const d = pathFromSumoPts(pts);
          frag.appendChild(el("path", { class: "hi-glow", d, stroke: color, "stroke-width": 11 }));
          frag.appendChild(el("path", { class: "hi-core", d, stroke: color, "stroke-width": 3.8 }));

          // Directional arrows along selected route
          for (const m of sampleArrowsAlongPolyline(pts, 65)) {
            const x0 = m.x - m.ux * 2.5;
            const y0 = m.y - m.uy * 2.5;
            const x1 = m.x + m.ux * 3.5;
            const y1 = m.y + m.uy * 3.5;
            frag.appendChild(el("line", {
              class: "hi-arrow",
              x1: x0, y1: toSvgY(y0),
              x2: x1, y2: toSvgY(y1),
              "marker-end": "url(#arr-hi)",
            }));
          }

          // Start marker (green circle) & End marker (red square)
          const s = pts[0];
          const e = pts[pts.length - 1];
          frag.appendChild(el("circle", { cx: s[0], cy: toSvgY(s[1]), r: 5.2, fill: "#10b981", stroke: "#0a1120", "stroke-width": 1.6 }));
          frag.appendChild(el("text", { x: s[0], y: toSvgY(s[1]) + 2.2, fill: "#0a1120", "font-size": 6.5, "font-weight": 800, "text-anchor": "middle" }, "S"));
          frag.appendChild(el("rect", { x: e[0] - 4.6, y: toSvgY(e[1]) - 4.6, width: 9.2, height: 9.2, rx: 1.5, fill: "#f43f5e", stroke: "#0a1120", "stroke-width": 1.6 }));
          frag.appendChild(el("text", { x: e[0], y: toSvgY(e[1]) + 2.2, fill: "#fff", "font-size": 6.5, "font-weight": 800, "text-anchor": "middle" }, "E"));
        }
      }
    }

    // Selected way / edge highlight
    if (state.selectedWayId) {
      const w = state.wayById.get(state.selectedWayId);
      if (w && w.pts && w.pts.length >= 2) {
        const d = pathFromSumoPts(w.pts);
        frag.appendChild(el("path", { class: "hi-glow", d, stroke: "#38bdf8", "stroke-width": w.w + 8 }));
        frag.appendChild(el("path", { class: "hi-core", d, stroke: "#38bdf8", "stroke-width": Math.max(2.4, w.w * 0.5) }));
      }
    }
    if (state.selectedEdgeId) {
      const e = state.edgeById.get(state.selectedEdgeId);
      if (e && e.pts && e.pts.length >= 2) {
        const d = pathFromSumoPts(e.pts);
        frag.appendChild(el("path", {
          class: "hi-core",
          d,
          stroke: "#ffffff",
          "stroke-width": 2.4,
          "stroke-dasharray": "5 3",
          "marker-end": "url(#arr-hi)",
        }));
      }
    }

    layerHighlight.appendChild(frag);
  }

  function renderDraftLayer() {
    layerDraft.innerHTML = "";
    const frag = document.createDocumentFragment();

    // Multi-waypoint route draft
    if (state.mode === "build") {
      if (state.buildPreview && state.buildPreview.edges) {
        const pts = routePoints(state.buildPreview);
        if (pts.length >= 2) {
          const d = pathFromSumoPts(pts);
          frag.appendChild(el("path", { class: "hi-glow", d, stroke: "#e879f9", "stroke-width": 10 }));
          frag.appendChild(el("path", { class: "draft-path", d, "marker-end": "url(#arr-draft)" }));
          for (const m of sampleArrowsAlongPolyline(pts, 65)) {
            frag.appendChild(el("line", {
              class: "hi-arrow",
              x1: m.x - m.ux * 2, y1: toSvgY(m.y - m.uy * 2),
              x2: m.x + m.ux * 3.5, y2: toSvgY(m.y + m.uy * 3.5),
              "marker-end": "url(#arr-draft)",
            }));
          }
        }
      }
      state.buildWaypoints.forEach((eid, idx) => {
        const e = state.edgeById.get(eid);
        if (!e) return;
        const [mx, my] = e.mid;
        frag.appendChild(el("circle", { cx: mx, cy: toSvgY(my), r: 6.2, fill: "#e879f9", stroke: "#0a1120", "stroke-width": 1.6 }));
        frag.appendChild(el("text", { x: mx, y: toSvgY(my) + 2.3, fill: "#0a1120", "font-size": 7.2, "font-weight": 800, "text-anchor": "middle" }, String(idx + 1)));
      });
    }

    // Freehand arrow draft
    if (state.mode === "arrow" && state.arrowPoints.length > 0) {
      const previewPts = state.hoverSumoPt ? [...state.arrowPoints, state.hoverSumoPt] : [...state.arrowPoints];
      if (previewPts.length >= 2) {
        frag.appendChild(el("path", {
          class: "draft-rubber",
          d: pathFromSumoPts(previewPts),
          stroke: state.arrowColor,
          "marker-end": `url(#${markerForArrowColor(state.arrowColor)})`,
        }));
      }
      state.arrowPoints.forEach((pt) => {
        frag.appendChild(el("circle", { cx: pt[0], cy: toSvgY(pt[1]), r: 4, fill: state.arrowColor, stroke: "#fff", "stroke-width": 1.2 }));
      });
    }

    layerDraft.appendChild(frag);
  }

  function renderArrowsLayer() {
    layerArrows.innerHTML = "";
    if (!state.workspace) return;
    const frag = document.createDocumentFragment();

    for (const ar of state.workspace.sketchArrows || []) {
      if (!ar.points || ar.points.length < 2) continue;
      const isSel = ar.id === state.selectedArrowId;
      const d = pathFromSumoPts(ar.points);
      const attrs = {
        class: `sketch-arrow${isSel ? " selected" : ""}`,
        d,
        stroke: ar.color || "#f43f5e",
        "stroke-width": isSel ? 4.2 : 3.1,
        "marker-end": `url(#${markerForArrowColor(ar.color)})`,
      };
      if (ar.style === "dashed") attrs["stroke-dasharray"] = "6 4";
      const p = el("path", attrs);
      p.addEventListener("click", (ev) => {
        if (moved > 5 || state.mode !== "select") return;
        ev.stopPropagation();
        selectArrow(ar.id);
      });
      frag.appendChild(p);

      // Midpoint label
      if (ar.label) {
        const mid = ar.points[Math.floor(ar.points.length / 2)];
        const prev = ar.points[Math.max(0, Math.floor(ar.points.length / 2) - 1)];
        const lx = (mid[0] + prev[0]) / 2;
        const ly = (mid[1] + prev[1]) / 2;
        frag.appendChild(el("text", { class: "sketch-lbl", x: lx, y: toSvgY(ly) - 6 }, ar.label));
      }

      // Draggable handles when selected
      if (isSel && state.mode === "select") {
        ar.points.forEach((pt, ptIndex) => {
          const h = el("circle", {
            class: "arrow-handle",
            cx: pt[0],
            cy: toSvgY(pt[1]),
            r: 4.8,
          });
          h.addEventListener("pointerdown", (ev) => {
            ev.stopPropagation();
            pushUndo();
            state.dragHandle = { arrowId: ar.id, ptIndex };
            try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
          });
          frag.appendChild(h);
        });
      }
    }
    layerArrows.appendChild(frag);
  }

  function renderNotesLayer() {
    layerNotes.innerHTML = "";
    if (!state.workspace) return;
    const frag = document.createDocumentFragment();

    // Point notes
    for (const pn of state.workspace.pointNotes || []) {
      const tagMeta = NOTE_TAGS[pn.tag] || NOTE_TAGS.general;
      const g = el("g", { class: `note-pin${pn.id === state.selectedNoteId ? " selected" : ""}` });
      const sx = pn.x;
      const sy = toSvgY(pn.y);
      g.appendChild(el("circle", { cx: sx, cy: sy, r: 5.8, fill: tagMeta.color }));
      g.appendChild(el("text", { x: sx + 8, y: sy + 2.5 }, pn.title || pn.id));
      g.addEventListener("click", (ev) => {
        if (moved > 5 || state.mode !== "select") return;
        ev.stopPropagation();
        selectNote(pn.id);
      });
      frag.appendChild(g);
    }

    // Way note badges
    for (const wn of state.workspace.wayNotes || []) {
      const w = state.wayById.get(wn.wayId);
      if (!w || !w.pts || !w.pts.length) continue;
      const mid = w.pts[Math.floor(w.pts.length / 2)];
      const tagMeta = NOTE_TAGS[wn.tag] || NOTE_TAGS.general;
      const g = el("g", { class: "note-pin" });
      g.appendChild(el("rect", {
        x: mid[0] - 4.5, y: toSvgY(mid[1]) - 4.5,
        width: 9, height: 9, rx: 2,
        fill: tagMeta.color, stroke: "#0a1120", "stroke-width": 1.4,
      }));
      g.addEventListener("click", (ev) => {
        if (moved > 5 || state.mode !== "select") return;
        ev.stopPropagation();
        selectWay(wn.wayId, null, true);
      });
      frag.appendChild(g);
    }

    layerNotes.appendChild(frag);
  }

  // ---------- TOOLTIP ----------
  function showEdgeTooltip(ev, edge) {
    const allowsIcons = [
      edge.allows.includes("motorcycle") ? "🏍️" : "",
      edge.allows.includes("car") ? "🚗" : "",
      edge.allows.includes("pedestrian") ? "🚶" : "",
    ].filter(Boolean).join(" ");
    const rCount = (state.workspace?.routes || []).filter((r) => r.enabled && (r.edges || []).includes(edge.id)).length;
    tooltip.innerHTML =
      `<b>${escHtml(edge.name || "Không tên")}</b><br>` +
      `Way: <code>${escHtml(edge.wayId)}</code> · Edge: <code>${escHtml(edge.id)}</code><br>` +
      `Dài ${edge.len}m · Cho phép: ${allowsIcons || "—"} · ${rCount} route`;
    tooltip.classList.remove("hidden");
    moveTooltip(ev);
  }

  function showRouteTooltip(ev, route) {
    const km = KIND_META[route.kind] || KIND_META.any;
    tooltip.innerHTML =
      `<b>${km.icon} ${escHtml(route.id)}</b> (${route.flowDir})<br>` +
      `${route.edges.length} cạnh · ${routeLength(route)}m · ${route.inCoreFocus ? "Core" : "Ngoài Core"}` +
      (route.note ? `<br><i>${escHtml(route.note)}</i>` : "");
    tooltip.classList.remove("hidden");
    moveTooltip(ev);
  }

  function moveTooltip(ev) {
    const wrap = svg.parentElement.getBoundingClientRect();
    const x = Math.min(wrap.width - 290, Math.max(12, ev.clientX - wrap.left + 14));
    const y = Math.min(wrap.height - 90, Math.max(12, ev.clientY - wrap.top + 14));
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  function hideTooltip() {
    tooltip.classList.add("hidden");
  }

  // ---------- SIDEBAR TABS & COUNTS ----------
  function switchTab(tabName) {
    const changed = state.activeTab !== tabName;
    state.activeTab = tabName;
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabName));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${tabName}`));
    if (changed && state.workspace) {
      renderRoutesLayer();
    }
  }

  function updateTabCounts() {
    const ws = state.workspace || { routes: [], pointNotes: [], wayNotes: [], sketchArrows: [] };
    document.getElementById("tabCountRoutes").textContent = ws.routes.length;
    document.getElementById("tabCountWays").textContent = state.snapshot?.ways?.length || 0;
    document.getElementById("tabCountArrows").textContent = ws.sketchArrows.length;
    document.getElementById("tabCountNotes").textContent = ws.pointNotes.length + ws.wayNotes.length;
  }

  // ---------- ROUTE LIST & INSPECTOR ----------
  function renderRouteList() {
    const listEl = document.getElementById("routeList");
    const q = document.getElementById("routeSearch").value.trim().toLowerCase();
    const kindF = document.getElementById("filterKind").value;
    const scopeF = document.getElementById("filterScope").value;
    const dirF = document.getElementById("filterDir").value;

    const wayChip = document.getElementById("wayFilterChip");
    if (state.filterByWayId) {
      wayChip.textContent = `Way ${state.filterByWayId} ✕`;
      wayChip.classList.remove("hidden");
    } else {
      wayChip.classList.add("hidden");
    }

    const routes = (state.workspace?.routes || []).filter((r) => {
      if (kindF !== "all" && r.kind !== kindF) return false;
      if (scopeF === "core" && !r.inCoreFocus) return false;
      if (scopeF === "custom" && r.source === "builtin") return false;
      if (scopeF === "disabled" && r.enabled) return false;
      if (dirF !== "all" && r.flowDir !== dirF) return false;
      if (state.filterByWayId) {
        const matchWay = (r.edges || []).some((eid) => state.edgeById.get(eid)?.wayId === state.filterByWayId);
        if (!matchWay) return false;
      }
      if (q) {
        const hay = `${r.id} ${r.note || ""} ${r.subkind} ${r.flowRole} ${(r.edges || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("routeListCount").textContent = `${routes.length} / ${(state.workspace?.routes || []).length} route`;

    listEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const r of routes) {
      const row = document.createElement("div");
      row.className = `row${r.id === state.selectedRouteId ? " active" : ""}${r.enabled ? "" : " dim"}`;
      const badges = [
        r.flowDir,
        r.inCoreFocus ? "Core" : "Ngoài",
        r.source !== "builtin" ? r.source : "",
        !r.enabled ? "TẮT" : "",
      ].filter(Boolean).join(" · ");
      row.innerHTML = `
        <span class="dot-k ${r.kind}"></span>
        <div class="row-main">
          <div class="row-title">${escHtml(r.id)}${r.note ? " — " + escHtml(r.note) : ""}</div>
          <div class="row-sub">${escHtml(badges)} · ${r.edges.length} cạnh · ${routeLength(r)}m</div>
        </div>
        <span class="row-id">w=${r.weight}</span>
      `;
      row.addEventListener("click", () => selectRoute(r.id, true));
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function renderRouteInspector() {
    const box = document.getElementById("routeInspector");
    const r = (state.workspace?.routes || []).find((x) => x.id === state.selectedRouteId);
    if (!r) {
      box.innerHTML = `<div class="empty-hint">Bấm vào một route trên bản đồ hoặc danh sách bên dưới để xem, đổi chiều, bật/tắt hoặc ghi chú.</div>`;
      return;
    }
    const km = KIND_META[r.kind];
    const kindTag = r.kind === "motorcycle" ? "tag-moto" : r.kind === "car" ? "tag-car" : "tag-ped";

    box.innerHTML = `
      <div class="ins-head">
        <div>
          <div class="ins-id">${escHtml(r.id)}</div>
          <div style="margin-top:4px;display:flex;gap:5px;flex-wrap:wrap;">
            <span class="tag-pill ${kindTag}">${km.icon} ${km.label}</span>
            <span class="tag-pill ${r.source !== "builtin" ? "tag-custom" : ""}">${escHtml(r.source)}</span>
            ${r.enabled ? "" : `<span class="tag-pill tag-off">Đang tắt</span>`}
            <span class="tag-pill">${r.edges.length} cạnh · ${routeLength(r)}m</span>
          </div>
        </div>
      </div>

      <div class="ins-actions">
        <button class="btn-sm" id="rActToggle">${r.enabled ? "⏸ Tắt route" : "▶ Bật route"}</button>
        <button class="btn-sm" id="rActReverse" title="Đổi chiều route hiện tại">⇄ Đảo chiều</button>
        <button class="btn-sm" id="rActAddRev" title="Giữ nguyên route này và tạo thêm 1 route chiều ngược lại">⇄+ Thêm chiều ngược</button>
        <button class="btn-sm" id="rActEditMap" title="Sửa đường đi trực tiếp bằng bấm chọn trên map">✎ Sửa chặng</button>
        <button class="btn-sm" id="rActDup">⧉ Nhân bản</button>
        <button class="btn-sm btn-danger" id="rActDel">🗑 Xóa</button>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Hướng (flowDir)</label>
          <select id="rFlowDir">
            ${["inbound", "outbound", "two_way", "external"].map((v) => `<option value="${v}" ${r.flowDir === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Phân loại (subkind)</label>
          <select id="rSubkind">
            ${["campus_transit", "to_parking", "from_parking", "campus_walk", "campus_midblock_cross", "campus_lane_walk", "external"].map((v) => `<option value="${v}" ${r.subkind === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Khu vực (focus)</label>
          <select id="rFocus">
            ${["campus_core", "ktx", "gate_surrounding", "perimeter"].map((v) => `<option value="${v}" ${r.focus === v ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Trọng số (weight)</label>
          <input id="rWeight" type="number" min="1" max="100" value="${r.weight}" />
        </div>
        <div class="field">
          <label>startPos (m)</label>
          <input id="rStartPos" type="number" step="0.5" min="0" value="${r.startPos}" />
        </div>
        <div class="field">
          <label>endPos (m)</label>
          <input id="rEndPos" type="number" step="0.5" min="0.1" value="${r.endPos}" />
        </div>
        <div class="field full" style="flex-direction:row;align-items:center;gap:14px;margin-top:2px;">
          <label class="chip"><input type="checkbox" id="rCore" ${r.inCoreFocus ? "checked" : ""}/> Chạy trong vùng Core</label>
          <label class="chip"><input type="checkbox" id="rTdn" ${r.tdnHotspot ? "checked" : ""}/> Hotspot Cổng TĐN</label>
        </div>
        <div class="field full">
          <label>Ghi chú (Note) cho route này</label>
          <textarea id="rNote" placeholder="VD: Luồng xe máy sáng đi vào bãi xe D7-9…">${escHtml(r.note || "")}</textarea>
        </div>
      </div>

      <div class="k" style="margin-top:8px;">Chuỗi cạnh SUMO (${r.edges.length})</div>
      <div class="edge-chips" id="rEdgeChips">
        ${r.edges.map((eid) => `<span class="echip" data-eid="${escHtml(eid)}">${escHtml(eid)}</span>`).join("")}
      </div>
    `;

    const markEdited = () => {
      if (r.source === "builtin") r.source = "edited";
    };

    document.getElementById("rActToggle").onclick = () => {
      pushUndo();
      r.enabled = !r.enabled;
      markEdited();
      renderAll();
    };
    document.getElementById("rActReverse").onclick = () => reverseSelectedRoute(r, false);
    document.getElementById("rActAddRev").onclick = () => reverseSelectedRoute(r, true);
    document.getElementById("rActEditMap").onclick = () => {
      state.activeKind = r.kind;
      syncActorButtons();
      setMode("build");
      state.editingRouteId = r.id;
      state.buildWaypoints = r.edges.length > 1 ? [r.edges[0], r.edges[r.edges.length - 1]] : [...r.edges];
      solveBuildDraft();
      toast(`Đang sửa chặng cho ${r.id}: bấm thêm điểm hoặc lùi chặng rồi nhấn Enter`, "info", 4000);
    };
    document.getElementById("rActDup").onclick = () => {
      pushUndo();
      const copy = JSON.parse(JSON.stringify(r));
      copy.id = nextId(`custom_${r.kind}`, state.workspace.routes.map((x) => x.id));
      copy.source = "custom";
      state.workspace.routes.unshift(copy);
      selectRoute(copy.id, false);
      toast(`Đã nhân bản thành ${copy.id}`, "ok");
    };
    document.getElementById("rActDel").onclick = () => {
      pushUndo();
      state.workspace.routes = state.workspace.routes.filter((x) => x.id !== r.id);
      state.selectedRouteId = null;
      renderAll();
      toast(`Đã xóa ${r.id}`, "warn");
    };

    const bindField = (id, fn) => {
      const inp = document.getElementById(id);
      inp.addEventListener("change", () => {
        pushUndo();
        fn(inp);
        markEdited();
        renderRoutesLayer();
        renderHighlightLayer();
        renderRouteList();
      });
    };
    bindField("rFlowDir", (el) => { r.flowDir = el.value; });
    bindField("rSubkind", (el) => { r.subkind = el.value; r.flowRole = el.value; });
    bindField("rFocus", (el) => { r.focus = el.value; });
    bindField("rWeight", (el) => { r.weight = Math.max(1, parseInt(el.value, 10) || 1); });
    bindField("rStartPos", (el) => { r.startPos = Math.max(0, parseFloat(el.value) || 0); r.maxStartPos = Math.max(r.startPos, r.maxStartPos); });
    bindField("rEndPos", (el) => { r.endPos = Math.max(0.1, parseFloat(el.value) || 0.5); });
    bindField("rCore", (el) => { r.inCoreFocus = el.checked; });
    bindField("rTdn", (el) => { r.tdnHotspot = el.checked; r.gateHotspot = el.checked; });
    bindField("rNote", (el) => { r.note = el.value; });

    document.querySelectorAll("#rEdgeChips .echip").forEach((ch) => {
      ch.addEventListener("click", () => {
        const eid = ch.dataset.eid;
        const e = state.edgeById.get(eid);
        if (e) {
          state.selectedEdgeId = eid;
          renderHighlightLayer();
          zoomToSumoPoints(e.pts, 35);
        }
      });
    });
  }

  async function reverseSelectedRoute(r, createNew) {
    try {
      const res = await api("/api/reverse-route", {
        method: "POST",
        body: { kind: r.kind, edges: r.edges, subkind: r.subkind },
      });
      if (!res.valid) {
        toast(res.error || "Không thể đảo chiều route này.", "err", 5000);
        return;
      }
      pushUndo();
      const solved = res.route;
      const flipDir = r.flowDir === "inbound" ? "outbound" : r.flowDir === "outbound" ? "inbound" : r.flowDir;
      if (createNew) {
        const nr = {
          ...JSON.parse(JSON.stringify(r)),
          id: nextId(`custom_${r.kind}`, state.workspace.routes.map((x) => x.id)),
          source: "custom",
          edges: solved.edges,
          crossings: solved.crossings || [],
          startPos: solved.startPos,
          maxStartPos: solved.maxStartPos,
          endPos: solved.endPos,
          inCoreFocus: solved.inCoreFocus,
          flowDir: flipDir,
          note: r.note ? `${r.note} (chiều ngược)` : `Chiều ngược của ${r.id}`,
        };
        state.workspace.routes.unshift(nr);
        selectRoute(nr.id, false);
        toast(`Đã tạo chiều ngược: ${nr.id}`, "ok");
      } else {
        r.edges = solved.edges;
        r.crossings = solved.crossings || [];
        r.startPos = solved.startPos;
        r.maxStartPos = solved.maxStartPos;
        r.endPos = solved.endPos;
        r.inCoreFocus = solved.inCoreFocus;
        r.flowDir = flipDir;
        if (r.source === "builtin") r.source = "edited";
        renderAll();
        toast(res.note ? `Đã đảo chiều (${res.note})` : `Đã đảo chiều ${r.id}`, "ok");
      }
    } catch (err) {
      toast(`Lỗi đảo chiều: ${err.message}`, "err");
    }
  }

  function selectRoute(id, shouldZoom) {
    state.selectedRouteId = id;
    state.selectedArrowId = null;
    state.selectedNoteId = null;
    switchTab("routes");
    renderRouteInspector();
    renderRouteList();
    renderRoutesLayer();
    renderHighlightLayer();
    renderArrowsLayer();
    renderNotesLayer();
    if (shouldZoom) {
      const r = state.workspace.routes.find((x) => x.id === id);
      if (r) zoomToSumoPoints(routePoints(r), 45);
    }
  }

  // ---------- WAY LIST & INSPECTOR ----------
  function renderWayList() {
    const listEl = document.getElementById("wayList");
    const q = document.getElementById("waySearch").value.trim().toLowerCase();
    const ways = (state.snapshot?.ways || []).filter((w) => {
      if (!q) return true;
      return (
        (w.name || "").toLowerCase().includes(q) ||
        w.id.includes(q) ||
        w.fwdEdges.some((e) => e.toLowerCase().includes(q)) ||
        w.revEdges.some((e) => e.toLowerCase().includes(q))
      );
    });
    document.getElementById("wayListCount").textContent = `${ways.length} / ${state.snapshot?.ways?.length || 0} way`;

    listEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (const w of ways) {
      const hasNote = (state.workspace?.wayNotes || []).some((n) => n.wayId === w.id && n.text.trim());
      const row = document.createElement("div");
      row.className = `row${w.id === state.selectedWayId ? " active" : ""}`;
      row.innerHTML = `
        <div class="row-main">
          <div class="row-title">${escHtml(w.name || "Không tên")}${hasNote ? " 📌" : ""}</div>
          <div class="row-sub">${w.oneway ? "1 chiều" : "2 chiều"} · ${w.len}m · ${w.allows.join(", ")}</div>
        </div>
        <span class="row-id">${escHtml(w.id)}</span>
      `;
      row.addEventListener("click", () => selectWay(w.id, null, true));
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function renderWayInspector() {
    const box = document.getElementById("wayInspector");
    const w = state.wayById.get(state.selectedWayId);
    if (!w) {
      box.innerHTML = `<div class="empty-hint">Bấm vào một đoạn đường trên bản đồ hoặc chọn trong danh sách để xem Way ID, chiều edge, ghi chú đường và các route đi qua.</div>`;
      return;
    }
    const existingNote = (state.workspace?.wayNotes || []).find((n) => n.wayId === w.id);
    const passingRoutes = (state.workspace?.routes || []).filter((r) =>
      (r.edges || []).some((eid) => state.edgeById.get(eid)?.wayId === w.id)
    );
    const activeEdge = state.selectedEdgeId ? state.edgeById.get(state.selectedEdgeId) : null;

    box.innerHTML = `
      <div class="ins-head">
        <div>
          <div class="k">Way ID</div>
          <div class="ins-id">${escHtml(w.id)}</div>
          <div style="font-size:13px;font-weight:600;margin-top:2px;">${escHtml(w.name || "Không tên")}</div>
        </div>
        <a class="btn-sec btn-sm" href="https://www.openstreetmap.org/way/${encodeURIComponent(w.id)}" target="_blank" rel="noopener">OSM ↗</a>
      </div>

      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
        <span class="tag-pill">${w.oneway ? "1 chiều" : "2 chiều"}</span>
        <span class="tag-pill">${w.len}m</span>
        <span class="tag-pill">${escHtml(w.allows.join(" · "))}</span>
        ${activeEdge ? `<span class="tag-pill tag-custom">Edge: ${escHtml(activeEdge.id)}</span>` : ""}
      </div>

      <div class="ins-actions">
        <button class="btn-sm" id="wAdd1">+ Route 1 chiều (${KIND_META[state.activeKind].icon})</button>
        <button class="btn-sm" id="wAdd2">+ Route 2 chiều (${KIND_META[state.activeKind].icon})</button>
        <button class="btn-sm" id="wFilterRoutes">🔍 Lọc ${passingRoutes.length} route qua đây</button>
      </div>

      <div class="form-grid">
        <div class="field full">
          <label>Ghi chú (Way Note) cho đoạn đường này</label>
          <textarea id="wNoteText" placeholder="VD: Đường đôi Bách khoa chỉ cho xe máy đi chiều ra…">${escHtml(existingNote?.text || "")}</textarea>
        </div>
      </div>

      <div class="k" style="margin-top:8px;">Edges chiều xuôi (+): ${w.fwdEdges.length} · chiều ngược (-): ${w.revEdges.length}</div>
      <div class="edge-chips" id="wEdgeChips">
        ${[...w.fwdEdges, ...w.revEdges].map((eid) => `<span class="echip" data-eid="${escHtml(eid)}">${escHtml(eid)}</span>`).join("")}
      </div>
    `;

    document.getElementById("wAdd1").onclick = () => createSingleRoadRoute(w.id, state.selectedEdgeId, "way", "forward");
    document.getElementById("wAdd2").onclick = () => createSingleRoadRoute(w.id, state.selectedEdgeId, "way", "both");
    document.getElementById("wFilterRoutes").onclick = () => {
      state.filterByWayId = w.id;
      switchTab("routes");
      renderRouteList();
      renderRoutesLayer();
      toast(`Đang lọc các route đi qua Way ${w.id}`, "info");
    };
    document.getElementById("wNoteText").addEventListener("change", (ev) => {
      const txt = ev.target.value.trim();
      pushUndo();
      const idx = state.workspace.wayNotes.findIndex((n) => n.wayId === w.id);
      if (!txt) {
        if (idx >= 0) state.workspace.wayNotes.splice(idx, 1);
      } else if (idx >= 0) {
        state.workspace.wayNotes[idx].text = txt;
        state.workspace.wayNotes[idx].updatedAt = new Date().toISOString();
      } else {
        state.workspace.wayNotes.push({ wayId: w.id, tag: "general", text: txt, updatedAt: new Date().toISOString() });
      }
      renderNotesLayer();
      renderWayList();
      renderNoteList();
      updateTabCounts();
    });

    document.querySelectorAll("#wEdgeChips .echip").forEach((ch) => {
      ch.addEventListener("click", () => {
        state.selectedEdgeId = ch.dataset.eid;
        renderWayInspector();
        renderHighlightLayer();
      });
    });
  }

  function selectWay(wayId, edgeId, shouldZoom) {
    state.selectedWayId = wayId;
    state.selectedEdgeId = edgeId || null;
    switchTab("ways");
    renderWayInspector();
    renderWayList();
    renderHighlightLayer();
    if (shouldZoom) {
      const w = state.wayById.get(wayId);
      if (w) zoomToSumoPoints(w.pts, 45);
    }
  }

  // ---------- ARROWS LIST & INSPECTOR ----------
  function renderArrowList() {
    const listEl = document.getElementById("arrowList");
    const arrows = state.workspace?.sketchArrows || [];
    listEl.innerHTML = "";
    if (!arrows.length) {
      listEl.innerHTML = `<div class="empty-hint" style="padding:12px;">Chưa có mũi tên vẽ tay nào. Chọn nút <b>➡️ Vẽ Mũi tên</b> trên thanh công cụ để vẽ trực tiếp lên bản đồ.</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    for (const ar of arrows) {
      const row = document.createElement("div");
      row.className = `row${ar.id === state.selectedArrowId ? " active" : ""}`;
      row.innerHTML = `
        <span class="dot-k ${ar.kind || "any"}" style="background:${escHtml(ar.color || "#f43f5e")}"></span>
        <div class="row-main">
          <div class="row-title">${escHtml(ar.label || ar.id)}</div>
          <div class="row-sub">${KIND_META[ar.kind || "any"].label} · ${ar.points.length} điểm${ar.linkedRouteId ? ` · → ${ar.linkedRouteId}` : ""}</div>
        </div>
        <span class="row-id">${escHtml(ar.id)}</span>
      `;
      row.addEventListener("click", () => {
        selectArrow(ar.id);
        zoomToSumoPoints(ar.points, 50);
      });
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function renderArrowInspector() {
    const box = document.getElementById("arrowInspector");
    const ar = (state.workspace?.sketchArrows || []).find((x) => x.id === state.selectedArrowId);
    if (!ar) {
      box.innerHTML = `<div class="empty-hint">Chọn chế độ <b>➡️ Vẽ Mũi tên</b> để vẽ hướng tùy ý bằng đường thẳng/gấp khúc. Bấm vào mũi tên đã vẽ để kéo chỉnh đỉnh hoặc chuyển thành Route SUMO.</div>`;
      return;
    }
    box.innerHTML = `
      <div class="ins-head">
        <div class="ins-id">${escHtml(ar.id)}</div>
        <button class="btn-sm btn-danger" id="aActDel">🗑 Xóa</button>
      </div>
      <div class="ins-actions">
        <button class="btn-sm btn-apply" id="aActSnap">✨ Chuyển thành Route SUMO</button>
        ${ar.linkedRouteId ? `<button class="btn-sm" id="aActOpenRoute">↗ Xem ${escHtml(ar.linkedRouteId)}</button>` : ""}
      </div>
      <div class="form-grid">
        <div class="field full">
          <label>Nhãn mũi tên</label>
          <input id="aLabel" type="text" value="${escHtml(ar.label || "")}" placeholder="VD: Luồng xe máy rẽ vào D3-5" />
        </div>
        <div class="field">
          <label>Đối tượng</label>
          <select id="aKind">
            ${["motorcycle", "car", "pedestrian", "any"].map((k) => `<option value="${k}" ${ar.kind === k ? "selected" : ""}>${KIND_META[k].icon} ${KIND_META[k].label}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Màu &amp; Kiểu nét</label>
          <div style="display:flex;gap:4px;">
            <select id="aColor">
              ${ARROW_COLORS.map((c) => `<option value="${c.hex}" ${ar.color === c.hex ? "selected" : ""}>${c.name}</option>`).join("")}
            </select>
            <select id="aStyle">
              <option value="solid" ${ar.style !== "dashed" ? "selected" : ""}>Liền</option>
              <option value="dashed" ${ar.style === "dashed" ? "selected" : ""}>Đứt</option>
            </select>
          </div>
        </div>
        <div class="field full">
          <label>Ghi chú</label>
          <textarea id="aNote" placeholder="Ghi chú chi tiết về hướng vẽ tay này…">${escHtml(ar.note || "")}</textarea>
        </div>
      </div>
      <div class="muted-sm">Mẹo: khi đang ở chế độ <b>Chọn</b>, kéo các chấm trắng trên bản đồ để đổi hướng mũi tên.</div>
    `;

    document.getElementById("aActDel").onclick = () => {
      pushUndo();
      state.workspace.sketchArrows = state.workspace.sketchArrows.filter((x) => x.id !== ar.id);
      state.selectedArrowId = null;
      renderAll();
      toast(`Đã xóa mũi tên ${ar.id}`, "warn");
    };
    const openLinked = document.getElementById("aActOpenRoute");
    if (openLinked) {
      openLinked.onclick = () => selectRoute(ar.linkedRouteId, true);
    }
    document.getElementById("aActSnap").onclick = async () => {
      const targetKind = ar.kind && ar.kind !== "any" ? ar.kind : state.activeKind;
      try {
        const res = await api("/api/snap-arrow", {
          method: "POST",
          body: { kind: targetKind, points: ar.points },
        });
        if (!res.valid) {
          toast(res.error || "Không chuyển được mũi tên thành route SUMO.", "err", 5000);
          return;
        }
        pushUndo();
        const solved = res.route;
        const newId = nextId(`custom_${targetKind}`, state.workspace.routes.map((x) => x.id));
        const nr = makeNewRouteObject(newId, targetKind, solved, ar.label || ar.note || `Từ mũi tên ${ar.id}`);
        state.workspace.routes.unshift(nr);
        ar.linkedRouteId = newId;
        selectRoute(newId, false);
        toast(`Đã chuyển mũi tên → Route SUMO ${newId} (${solved.edges.length} cạnh, ${solved.length}m)`, "ok", 4200);
      } catch (err) {
        toast(`Lỗi snap mũi tên: ${err.message}`, "err");
      }
    };

    const bind = (id, fn) => {
      document.getElementById(id).addEventListener("change", (ev) => {
        pushUndo();
        fn(ev.target);
        renderArrowsLayer();
        renderArrowList();
      });
    };
    bind("aLabel", (e) => { ar.label = e.value; });
    bind("aKind", (e) => { ar.kind = e.value; });
    bind("aColor", (e) => { ar.color = e.value; });
    bind("aStyle", (e) => { ar.style = e.value; });
    bind("aNote", (e) => { ar.note = e.value; });
  }

  function selectArrow(id) {
    state.selectedArrowId = id;
    state.selectedRouteId = null;
    state.selectedNoteId = null;
    switchTab("arrows");
    renderArrowInspector();
    renderArrowList();
    renderArrowsLayer();
    renderHighlightLayer();
  }

  // ---------- NOTES LIST & INSPECTOR ----------
  function renderNoteList() {
    const listEl = document.getElementById("noteList");
    const tagF = document.getElementById("filterNoteTag").value;
    const pNotes = (state.workspace?.pointNotes || []).filter((n) => tagF === "all" || n.tag === tagF);
    const wNotes = (state.workspace?.wayNotes || []).filter((n) => tagF === "all" || n.tag === tagF);

    listEl.innerHTML = "";
    if (!pNotes.length && !wNotes.length) {
      listEl.innerHTML = `<div class="empty-hint" style="padding:12px;">Chưa có ghi chú nào. Chọn <b>📌 Gắn Note</b> rồi bấm vào bản đồ để ghim ghi chú tại điểm bất kỳ.</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    for (const pn of pNotes) {
      const tm = NOTE_TAGS[pn.tag] || NOTE_TAGS.general;
      const row = document.createElement("div");
      row.className = `row${pn.id === state.selectedNoteId ? " active" : ""}`;
      row.innerHTML = `
        <span class="dot-k" style="background:${tm.color}"></span>
        <div class="row-main">
          <div class="row-title">${escHtml(pn.title || pn.id)}</div>
          <div class="row-sub">${escHtml(tm.label)} · (${pn.x}, ${pn.y})${pn.text ? " — " + escHtml(pn.text) : ""}</div>
        </div>
        <span class="row-id">Điểm</span>
      `;
      row.addEventListener("click", () => {
        selectNote(pn.id);
        zoomToSumoPoints([[pn.x, pn.y]], 55);
      });
      frag.appendChild(row);
    }
    for (const wn of wNotes) {
      const w = state.wayById.get(wn.wayId);
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `
        <span class="dot-k" style="background:#38bdf8"></span>
        <div class="row-main">
          <div class="row-title">Way ${escHtml(wn.wayId)} · ${escHtml(w?.name || "")}</div>
          <div class="row-sub">${escHtml(wn.text)}</div>
        </div>
        <span class="row-id">Way</span>
      `;
      row.addEventListener("click", () => selectWay(wn.wayId, null, true));
      frag.appendChild(row);
    }
    listEl.appendChild(frag);
  }

  function renderNoteInspector() {
    const box = document.getElementById("noteInspector");
    const pn = (state.workspace?.pointNotes || []).find((x) => x.id === state.selectedNoteId);
    if (!pn) {
      box.innerHTML = `<div class="empty-hint">Chọn chế độ <b>📌 Gắn Note</b> rồi bấm lên bản đồ để lưu ghi chú tại tọa độ SUMO, hoặc gắn ghi chú trực tiếp trên Way / Route.</div>`;
      return;
    }
    box.innerHTML = `
      <div class="ins-head">
        <div>
          <div class="ins-id">${escHtml(pn.id)}</div>
          <div class="muted-sm" style="margin-top:2px;">Tọa độ SUMO: <code>${pn.x}, ${pn.y}</code></div>
        </div>
        <button class="btn-sm btn-danger" id="nActDel">🗑 Xóa</button>
      </div>
      <div class="form-grid">
        <div class="field full">
          <label>Tiêu đề điểm ghi chú</label>
          <input id="nTitle" type="text" value="${escHtml(pn.title || "")}" placeholder="VD: Cổng phụ KTX B6" />
        </div>
        <div class="field full">
          <label>Phân loại thẻ</label>
          <select id="nTag">
            ${Object.entries(NOTE_TAGS).map(([k, v]) => `<option value="${k}" ${pn.tag === k ? "selected" : ""}>${v.label}</option>`).join("")}
          </select>
        </div>
        <div class="field full">
          <label>Nội dung ghi chú</label>
          <textarea id="nText" placeholder="Nhập thông tin chi tiết tại điểm này…">${escHtml(pn.text || "")}</textarea>
        </div>
      </div>
    `;
    document.getElementById("nActDel").onclick = () => {
      pushUndo();
      state.workspace.pointNotes = state.workspace.pointNotes.filter((x) => x.id !== pn.id);
      state.selectedNoteId = null;
      renderAll();
      toast(`Đã xóa ghi chú ${pn.id}`, "warn");
    };
    const bind = (id, fn) => {
      document.getElementById(id).addEventListener("change", (ev) => {
        pushUndo();
        fn(ev.target);
        renderNotesLayer();
        renderNoteList();
      });
    };
    bind("nTitle", (e) => { pn.title = e.value; });
    bind("nTag", (e) => { pn.tag = e.value; });
    bind("nText", (e) => { pn.text = e.value; });
  }

  function selectNote(id) {
    state.selectedNoteId = id;
    state.selectedRouteId = null;
    state.selectedArrowId = null;
    switchTab("notes");
    renderNoteInspector();
    renderNoteList();
    renderNotesLayer();
    renderHighlightLayer();
  }

  // ---------- ROUTE CREATION LOGIC ----------
  function makeNewRouteObject(id, kind, solved, note = "") {
    const defaultSubkind = kind === "pedestrian" ? "campus_walk" : (kind === "car" ? "external" : "campus_transit");
    const defaultFlowDir = kind === "car" ? "external" : "two_way";
    return {
      id,
      kind,
      source: "custom",
      enabled: true,
      inCoreFocus: Boolean(solved.inCoreFocus),
      edges: solved.edges,
      crossings: solved.crossings || [],
      waypoints: state.buildWaypoints.slice(),
      startPos: solved.startPos,
      maxStartPos: solved.maxStartPos,
      endPos: solved.endPos,
      subkind: defaultSubkind,
      flowDir: defaultFlowDir,
      flowRole: defaultSubkind,
      focus: solved.focus || "campus_core",
      parkingId: "",
      crossCluster: "",
      campusOnly: kind !== "car",
      gateHotspot: Boolean(solved.gateHotspot),
      tdnHotspot: Boolean(solved.tdnHotspot),
      weight: 5,
      note,
    };
  }

  async function createSingleRoadRoute(wayId, edgeId, scope, direction) {
    try {
      const res = await api("/api/solve-single-road", {
        method: "POST",
        body: {
          kind: state.activeKind,
          wayId,
          edgeId,
          scope,
          direction,
        },
      });
      if (!res.valid || !res.routes?.length) {
        toast(res.error || "Không tạo được route 1 đường cho đoạn này.", "err", 4500);
        return;
      }
      pushUndo();
      let lastId = null;
      for (const solved of res.routes) {
        const nid = nextId(`custom_${state.activeKind}`, state.workspace.routes.map((x) => x.id));
        const w = state.wayById.get(wayId);
        const note = `Tuyến 1 đường ${w?.name || wayId} (${solved.dir})`;
        const obj = makeNewRouteObject(nid, state.activeKind, solved, note);
        state.workspace.routes.unshift(obj);
        lastId = nid;
      }
      if (lastId) selectRoute(lastId, false);
      const warnMsg = res.warnings?.length ? ` (${res.warnings[0]})` : "";
      toast(`Đã thêm ${res.routes.length} route ${KIND_META[state.activeKind].label} trên Way ${wayId}${warnMsg}`, "ok", 3800);
    } catch (err) {
      toast(`Lỗi tạo route 1 đường: ${err.message}`, "err");
    }
  }

  async function solveBuildDraft() {
    if (!state.buildWaypoints.length) {
      state.buildPreview = null;
      state.buildError = "";
      renderDraftLayer();
      renderModeBar();
      return;
    }
    try {
      const res = await api("/api/solve-waypoints", {
        method: "POST",
        body: { kind: state.activeKind, waypoints: state.buildWaypoints },
      });
      if (res.valid) {
        state.buildPreview = res.route;
        state.buildError = "";
      } else {
        state.buildPreview = null;
        state.buildError = res.error || "Không tìm thấy đường nối hợp lệ.";
      }
    } catch (err) {
      state.buildPreview = null;
      state.buildError = err.message;
    }
    renderDraftLayer();
    renderModeBar();
  }

  function commitBuildDraft() {
    if (!state.buildPreview || !state.buildPreview.edges?.length) {
      toast(state.buildError || "Chưa có tuyến hợp lệ để lưu.", "err");
      return;
    }
    pushUndo();
    const solved = state.buildPreview;
    if (state.editingRouteId) {
      const existing = state.workspace.routes.find((x) => x.id === state.editingRouteId);
      if (existing) {
        existing.edges = solved.edges;
        existing.crossings = solved.crossings || [];
        existing.waypoints = state.buildWaypoints.slice();
        existing.startPos = solved.startPos;
        existing.maxStartPos = solved.maxStartPos;
        existing.endPos = solved.endPos;
        existing.inCoreFocus = solved.inCoreFocus;
        if (existing.source === "builtin") existing.source = "edited";
        const eid = existing.id;
        cancelDraft();
        setMode("select");
        selectRoute(eid, false);
        toast(`Đã cập nhật đường đi cho ${eid}`, "ok");
        return;
      }
    }
    const newId = nextId(`custom_${state.activeKind}`, state.workspace.routes.map((x) => x.id));
    const nr = makeNewRouteObject(newId, state.activeKind, solved, "");
    state.workspace.routes.unshift(nr);
    cancelDraft();
    setMode("select");
    selectRoute(newId, false);
    toast(`Đã tạo route mới ${newId} (${solved.edges.length} cạnh · ${solved.length}m)`, "ok");
  }

  function commitArrowDraft() {
    if (state.arrowPoints.length < 2) {
      toast("Cần ít nhất 2 điểm để tạo mũi tên.", "warn");
      return;
    }
    pushUndo();
    const newId = nextId("arrow", (state.workspace.sketchArrows || []).map((x) => x.id));
    const ar = {
      id: newId,
      kind: state.activeKind,
      color: state.arrowColor,
      style: state.arrowStyle,
      points: state.arrowPoints.map((p) => [p[0], p[1]]),
      label: state.arrowLabel.trim(),
      note: "",
      linkedRouteId: "",
    };
    state.workspace.sketchArrows.push(ar);
    state.arrowPoints = [];
    state.hoverSumoPt = null;
    renderAll();
    selectArrow(newId);
    toast(`Đã vẽ mũi tên ${newId}`, "ok");
  }

  function cancelDraft() {
    state.buildWaypoints = [];
    state.buildPreview = null;
    state.buildError = "";
    state.editingRouteId = null;
    state.arrowPoints = [];
    state.hoverSumoPt = null;
    renderDraftLayer();
    renderModeBar();
  }

  // ---------- MAP CLICK HANDLERS ----------
  function onEdgeClicked(edge) {
    if (state.mode === "select") {
      selectWay(edge.wayId, edge.id, false);
      return;
    }
    if (state.mode === "single") {
      createSingleRoadRoute(edge.wayId, edge.id, state.singleScope, state.singleDir);
      return;
    }
    if (state.mode === "build") {
      if (state.buildWaypoints[state.buildWaypoints.length - 1] !== edge.id) {
        state.buildWaypoints.push(edge.id);
        solveBuildDraft();
      }
      return;
    }
    if (state.mode === "arrow" || state.mode === "note") {
      // Forward to canvas click behavior using last pointer position? Better handled directly on svg click!
      return;
    }
  }

  function onMapPointClicked(sumoPt) {
    if (state.mode === "note") {
      pushUndo();
      const nid = nextId("note", (state.workspace.pointNotes || []).map((x) => x.id));
      const pn = {
        id: nid,
        x: sumoPt[0],
        y: sumoPt[1],
        tag: "general",
        title: `Điểm ${nid}`,
        text: "",
        createdAt: new Date().toISOString(),
      };
      state.workspace.pointNotes.unshift(pn);
      renderAll();
      selectNote(nid);
      setTimeout(() => document.getElementById("nTitle")?.select(), 40);
      toast(`Đã cắm ghim ghi chú tại (${sumoPt[0]}, ${sumoPt[1]})`, "ok");
      return;
    }
    if (state.mode === "arrow") {
      state.arrowPoints.push(sumoPt);
      if (state.arrowStraight2Pt && state.arrowPoints.length >= 2) {
        commitArrowDraft();
      } else {
        renderDraftLayer();
        renderModeBar();
      }
    }
  }

  // ---------- MODE BAR ----------
  function setMode(mode) {
    if (state.mode !== mode) {
      cancelDraft();
    }
    state.mode = mode;
    document.querySelectorAll(".tbtn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    svg.classList.toggle("mode-crosshair", mode !== "select");
    // In arrow/note mode, let clicks go straight to svg background (not blocked by hit-edge)
    layerHit.style.pointerEvents = (mode === "arrow" || mode === "note") ? "none" : "";
    renderRoutesLayer();
    renderArrowsLayer();
    renderModeBar();
  }

  function syncActorButtons() {
    document.querySelectorAll(".abtn").forEach((b) => b.classList.toggle("active", b.dataset.kind === state.activeKind));
  }

  function renderModeBar() {
    if (state.mode === "select") {
      modeBar.classList.add("hidden");
      return;
    }
    modeBar.classList.remove("hidden");

    if (state.mode === "single") {
      modeBar.innerHTML = `
        <span class="m-title">🛤️ Thêm Route 1 đường (${KIND_META[state.activeKind].icon})</span>
        <select id="mbSingleScope">
          <option value="way" ${state.singleScope === "way" ? "selected" : ""}>Toàn tuyến Way</option>
          <option value="edge" ${state.singleScope === "edge" ? "selected" : ""}>Chỉ 1 Edge đang bấm</option>
        </select>
        <select id="mbSingleDir">
          <option value="forward" ${state.singleDir === "forward" ? "selected" : ""}>Chiều xuôi (+)</option>
          <option value="reverse" ${state.singleDir === "reverse" ? "selected" : ""}>Chiều ngược (-)</option>
          <option value="both" ${state.singleDir === "both" ? "selected" : ""}>Cả 2 chiều (+/-)</option>
        </select>
        <span class="m-info">Bấm vào bất kỳ đoạn đường nào trên bản đồ để tạo ngay.</span>
      `;
      document.getElementById("mbSingleScope").onchange = (e) => { state.singleScope = e.target.value; };
      document.getElementById("mbSingleDir").onchange = (e) => { state.singleDir = e.target.value; };
      return;
    }

    if (state.mode === "build") {
      const title = state.editingRouteId ? `✎ Sửa chặng ${state.editingRouteId}` : `📍 Vẽ Route ${KIND_META[state.activeKind].label}`;
      const statusHtml = state.buildError
        ? `<span class="m-err">⚠ ${escHtml(state.buildError)}</span>`
        : state.buildPreview
          ? `<span class="m-ok">✓ Hợp lệ · ${state.buildPreview.edges.length} cạnh · ${state.buildPreview.length}m</span>`
          : `<span class="m-info">Bấm lần lượt cạnh đầu → cạnh trung gian → cạnh cuối</span>`;
      modeBar.innerHTML = `
        <span class="m-title">${escHtml(title)}</span>
        <span class="m-info">Chặng (${state.buildWaypoints.length}): <code>${escHtml(state.buildWaypoints.join(" → ") || "—")}</code></span>
        ${statusHtml}
        <button class="btn-sm" id="mbBuildPop" ${state.buildWaypoints.length ? "" : "disabled"}>⌫ Lùi 1 chặng</button>
        <button class="btn-sm btn-apply" id="mbBuildOk" ${state.buildPreview ? "" : "disabled"}>✓ Lưu Route (Enter)</button>
        <button class="btn-sm" id="mbBuildCancel">Hủy (Esc)</button>
      `;
      document.getElementById("mbBuildPop").onclick = () => { state.buildWaypoints.pop(); solveBuildDraft(); };
      document.getElementById("mbBuildOk").onclick = commitBuildDraft;
      document.getElementById("mbBuildCancel").onclick = () => { cancelDraft(); setMode("select"); };
      return;
    }

    if (state.mode === "arrow") {
      modeBar.innerHTML = `
        <span class="m-title">➡️ Vẽ Mũi tên tự do</span>
        <label class="chip"><input type="checkbox" id="mbArrow2pt" ${state.arrowStraight2Pt ? "checked" : ""}/> Đường thẳng 2 điểm</label>
        <select id="mbArrowColor">
          ${ARROW_COLORS.map((c) => `<option value="${c.hex}" ${state.arrowColor === c.hex ? "selected" : ""}>${c.name}</option>`).join("")}
        </select>
        <select id="mbArrowStyle">
          <option value="solid" ${state.arrowStyle === "solid" ? "selected" : ""}>Nét liền</option>
          <option value="dashed" ${state.arrowStyle === "dashed" ? "selected" : ""}>Nét đứt</option>
        </select>
        <input id="mbArrowLabel" type="text" placeholder="Nhãn mũi tên (tùy chọn)…" value="${escHtml(state.arrowLabel)}" style="width:165px;" />
        ${state.arrowPoints.length >= 2 ? `<button class="btn-sm btn-apply" id="mbArrowDone">✓ Xong (Enter)</button>` : ""}
        ${state.arrowPoints.length > 0 ? `<button class="btn-sm" id="mbArrowCancel">Hủy</button>` : `<span class="m-info">Bấm điểm đầu → điểm cuối</span>`}
      `;
      document.getElementById("mbArrow2pt").onchange = (e) => { state.arrowStraight2Pt = e.target.checked; };
      document.getElementById("mbArrowColor").onchange = (e) => { state.arrowColor = e.target.value; renderDraftLayer(); };
      document.getElementById("mbArrowStyle").onchange = (e) => { state.arrowStyle = e.target.value; };
      document.getElementById("mbArrowLabel").oninput = (e) => { state.arrowLabel = e.target.value; };
      const btnDone = document.getElementById("mbArrowDone");
      if (btnDone) btnDone.onclick = commitArrowDraft;
      const btnCan = document.getElementById("mbArrowCancel");
      if (btnCan) btnCan.onclick = cancelDraft;
      return;
    }

    if (state.mode === "note") {
      modeBar.innerHTML = `
        <span class="m-title">📌 Gắn ghi chú điểm trên bản đồ</span>
        <span class="m-info">Bấm vào vị trí bất kỳ trên bản đồ để tạo ghim ghi chú (lưu tọa độ SUMO XY).</span>
        <button class="btn-sm" id="mbNoteExit">Xong (Esc)</button>
      `;
      document.getElementById("mbNoteExit").onclick = () => setMode("select");
    }
  }

  // ---------- SAVE / VALIDATE / APPLY / TOOLS ----------
  async function doSave() {
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    const btn = document.getElementById("btnSave");
    btn.disabled = true;
    try {
      const res = await api("/api/save", { method: "POST", body: { workspace: state.workspace } });
      state.dirty = false;
      state.status = res.status;
      state.history = res.history || state.history;
      updateHeaderStatus();
      toast(`💾 Đã Save vào ${res.xmlPath} (KHÔNG ảnh hưởng dự án gốc)`, "ok", 4200);
    } catch (err) {
      toast(`Lỗi Save: ${err.message}`, "err", 5000);
    } finally {
      btn.disabled = false;
    }
  }

  async function doValidate(runSumo = false) {
    const btn = document.getElementById("btnValidate");
    btn.disabled = true;
    try {
      const res = await api("/api/validate", {
        method: "POST",
        body: { workspace: state.workspace, runSumo },
      });
      if (res.ok) {
        const c = res.counts;
        const cc = res.coreCounts;
        const warn = res.warnings.length ? ` · ${res.warnings.length} cảnh báo` : "";
        toast(
          `✓ Hợp lệ! Xe máy: ${c.motorcycle} (Core ${cc.motorcycle}) · Ô tô: ${c.car} (Core ${cc.car}) · Đi bộ: ${c.pedestrian} (Core ${cc.pedestrian})${warn}`,
          "ok",
          5000
        );
      } else {
        const first = res.errors[0];
        toast(`⚠ Có ${res.errors.length} lỗi: [${first.routeId}] ${first.reason}`, "err", 6500);
        if (first.routeId && first.routeId !== "*") {
          selectRoute(first.routeId, true);
        }
      }
      return res;
    } catch (err) {
      toast(`Lỗi kiểm tra: ${err.message}`, "err", 5000);
      return null;
    } finally {
      btn.disabled = false;
    }
  }

  function openApplyModal() {
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    const enabled = (state.workspace?.routes || []).filter((r) => r.enabled);
    const countOf = (k) => enabled.filter((r) => r.kind === k).length;
    const coreOf = (k) => enabled.filter((r) => r.kind === k && r.inCoreFocus).length;
    document.getElementById("applySummary").innerHTML = `
      <div class="sum-card"><div class="k">🏍️ Xe máy</div><div class="sum-val" style="color:var(--moto)">${countOf("motorcycle")}</div><div class="muted-sm">Core: ${coreOf("motorcycle")}</div></div>
      <div class="sum-card"><div class="k">🚗 Ô tô</div><div class="sum-val" style="color:var(--car)">${countOf("car")}</div><div class="muted-sm">Core: ${coreOf("car")}</div></div>
      <div class="sum-card"><div class="k">🚶 Người đi bộ</div><div class="sum-val" style="color:var(--ped)">${countOf("pedestrian")}</div><div class="muted-sm">Core: ${coreOf("pedestrian")}</div></div>
    `;
    const errBox = document.getElementById("applyErrors");
    errBox.classList.add("hidden");
    errBox.innerHTML = "";
    document.getElementById("applyModal").classList.remove("hidden");
  }

  async function confirmApply() {
    const btn = document.getElementById("confirmApplyBtn");
    const errBox = document.getElementById("applyErrors");
    const runSumo = document.getElementById("applyRunSumo").checked;
    btn.disabled = true;
    btn.textContent = runSumo ? "Đang kiểm định SUMO & Apply…" : "Đang Apply…";
    errBox.classList.add("hidden");
    try {
      const res = await api("/api/apply", {
        method: "POST",
        body: { workspace: state.workspace, runSumo },
      });
      if (!res.applied) {
        const errs = res.validation?.errors || [];
        errBox.innerHTML = `<b>Không thể Apply do có ${errs.length} lỗi:</b><ul>` +
          errs.slice(0, 12).map((e) => `<li><code>${escHtml(e.routeId)}</code>: ${escHtml(e.reason)}</li>`).join("") +
          `</ul>`;
        errBox.classList.remove("hidden");
        return;
      }
      state.dirty = false;
      state.status = res.status;
      state.history = res.history || state.history;
      updateHeaderStatus();
      document.getElementById("applyModal").classList.add("hidden");
      toast(`🚀 Đã Apply thành công vào sumo/pilot.routes.json (sha256: ${res.routesSha256.slice(0, 10)})!`, "ok", 5500);
    } catch (err) {
      errBox.textContent = `Lỗi Apply: ${err.message}`;
      errBox.classList.remove("hidden");
    } finally {
      btn.disabled = false;
      btn.textContent = "Xác nhận Apply vào dự án gốc";
    }
  }

  function openToolsModal() {
    const btnRestore = document.getElementById("btnRestoreOriginal");
    const hasBackup = Boolean(state.status?.hasOriginalBackup);
    btnRestore.disabled = !hasBackup;
    document.getElementById("backupStatusText").textContent = hasBackup
      ? "Đã có bản sao lưu gốc tại net-build/backup_original/. Bạn có thể khôi phục sumo/ về trạng thái ban đầu bất kỳ lúc nào."
      : "Dự án gốc (sumo/) chưa từng bị Apply đè nên chưa cần bản sao lưu.";

    const histEl = document.getElementById("historyList");
    if (!state.history.length) {
      histEl.innerHTML = `<div class="empty-hint" style="padding:10px;">Chưa có bản lịch sử nào (bấm Save để tự động tạo snapshot).</div>`;
    } else {
      histEl.innerHTML = "";
      for (const h of state.history) {
        const row = document.createElement("div");
        row.className = "hist-row";
        row.innerHTML = `
          <div><b>${escHtml(h.name)}</b> <span class="muted-sm">· ${escHtml(h.mtime)} · ${(h.size / 1024).toFixed(1)} KB</span></div>
          <button class="btn-sm">Nạp vào editor</button>
        `;
        row.querySelector("button").onclick = async () => {
          try {
            const res = await api(`/api/history/${encodeURIComponent(h.name)}`);
            pushUndo();
            state.workspace = res.workspace;
            state.selectedRouteId = null;
            document.getElementById("toolsModal").classList.add("hidden");
            renderAll();
            toast(`Đã nạp phiên bản ${h.name} (bấm Save hoặc Apply nếu muốn giữ)`, "ok");
          } catch (err) {
            toast(`Lỗi nạp lịch sử: ${err.message}`, "err");
          }
        };
        histEl.appendChild(row);
      }
    }
    document.getElementById("toolsModal").classList.remove("hidden");
  }

  // ---------- RENDER ALL ----------
  function renderAll() {
    updateHeaderStatus();
    updateTabCounts();
    applyLayerVisibility();
    renderRoutesLayer();
    renderHighlightLayer();
    renderDraftLayer();
    renderArrowsLayer();
    renderNotesLayer();
    renderRouteInspector();
    renderRouteList();
    renderWayInspector();
    renderWayList();
    renderArrowInspector();
    renderArrowList();
    renderNoteInspector();
    renderNoteList();
    renderModeBar();
  }

  // ---------- POINTER / PAN / ZOOM EVENTS ----------
  let drag = null;
  let moved = 0;

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const p = eventToSvgPt(e);
    zoomAt(e.deltaY < 0 ? 0.84 : 1.19, p.x, p.y);
  }, { passive: false });

  svg.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (state.dragHandle) return;
    if (state.mode === "select" && (e.target.classList.contains("hit-edge") || e.target.classList.contains("route-path") || e.target.classList.contains("sketch-arrow"))) {
      // Allow drag-pan even if starting on a road
    }
    drag = { cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y };
    moved = 0;
    svg.classList.add("dragging");
  });

  svg.addEventListener("pointermove", (e) => {
    const sumoPt = eventToSumoPt(e);
    coordsHud.textContent = `SUMO XY: ${sumoPt[0].toFixed(1)}, ${sumoPt[1].toFixed(1)}`;

    if (state.dragHandle) {
      moved = 10;
      const ar = (state.workspace?.sketchArrows || []).find((x) => x.id === state.dragHandle.arrowId);
      if (ar && ar.points[state.dragHandle.ptIndex]) {
        ar.points[state.dragHandle.ptIndex] = sumoPt;
        renderArrowsLayer();
      }
      return;
    }

    if (state.mode === "arrow" && state.arrowPoints.length > 0) {
      state.hoverSumoPt = sumoPt;
      renderDraftLayer();
    }

    if (!drag) return;
    const r = svg.getBoundingClientRect();
    const dx = e.clientX - drag.cx;
    const dy = e.clientY - drag.cy;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (moved > 3) {
      view.x = drag.vx - (dx / r.width) * view.w;
      view.y = drag.vy - (dy / r.height) * view.h;
      userMoved = true;
      applyView();
    }
  });

  const endDrag = () => {
    drag = null;
    if (state.dragHandle) {
      state.dragHandle = null;
      renderArrowList();
    }
    svg.classList.remove("dragging");
  };
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);

  svg.addEventListener("click", (e) => {
    if (moved > 5) return;
    if (state.mode === "note" || state.mode === "arrow") {
      onMapPointClicked(eventToSumoPt(e));
      return;
    }
    if (state.mode === "select" && e.target === svg) {
      state.selectedRouteId = null;
      state.selectedWayId = null;
      state.selectedEdgeId = null;
      state.selectedArrowId = null;
      state.selectedNoteId = null;
      renderAll();
    }
  });

  svg.addEventListener("dblclick", (e) => {
    if (state.mode === "arrow" && !state.arrowStraight2Pt && state.arrowPoints.length >= 2) {
      e.preventDefault();
      commitArrowDraft();
    }
  });

  // ---------- BIND UI CONTROLS ----------
  document.querySelectorAll(".tbtn").forEach((b) => {
    b.addEventListener("click", () => setMode(b.dataset.mode));
  });
  document.querySelectorAll(".abtn").forEach((b) => {
    b.addEventListener("click", () => {
      state.activeKind = b.dataset.kind;
      syncActorButtons();
      if (state.mode === "build") solveBuildDraft();
      renderModeBar();
      renderWayInspector();
    });
  });
  document.querySelectorAll(".tab").forEach((b) => {
    b.addEventListener("click", () => switchTab(b.dataset.tab));
  });

  // Layers
  const bindLayer = (id, key) => {
    document.getElementById(id).addEventListener("change", (e) => {
      state.layers[key] = e.target.checked;
      applyLayerVisibility();
      renderRoutesLayer();
    });
  };
  bindLayer("lyBuildings", "buildings");
  bindLayer("lyEdgeDirs", "edgeDirs");
  bindLayer("lyMoto", "motorcycle");
  bindLayer("lyCar", "car");
  bindLayer("lyPed", "pedestrian");
  bindLayer("lyArrows", "arrows");
  bindLayer("lyNotes", "notes");
  bindLayer("lyCoreOnly", "coreOnly");

  // Zoom controls
  document.getElementById("zin").onclick = () => zoomAt(0.75, view.x + view.w / 2, view.y + view.h / 2);
  document.getElementById("zout").onclick = () => zoomAt(1.33, view.x + view.w / 2, view.y + view.h / 2);
  document.getElementById("zfit").onclick = () => { userMoved = false; fitAll(); };
  document.getElementById("zcore").onclick = zoomToCore;

  // Filters
  ["routeSearch", "filterKind", "filterScope", "filterDir"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderRouteList);
    document.getElementById(id).addEventListener("change", renderRouteList);
  });
  document.getElementById("wayFilterChip").onclick = () => {
    state.filterByWayId = null;
    renderRouteList();
    renderRoutesLayer();
  };
  document.getElementById("waySearch").addEventListener("input", renderWayList);
  document.getElementById("filterNoteTag").addEventListener("change", renderNoteList);

  // Header actions
  document.getElementById("btnUndo").onclick = undo;
  document.getElementById("btnRedo").onclick = redo;
  document.getElementById("btnValidate").onclick = () => doValidate(false);
  document.getElementById("btnSave").onclick = doSave;
  document.getElementById("btnApply").onclick = openApplyModal;
  document.getElementById("btnTools").onclick = openToolsModal;
  document.getElementById("confirmApplyBtn").onclick = confirmApply;

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.close).classList.add("hidden"));
  });

  // Import XML
  document.getElementById("importXmlInput").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const xmlText = await file.text();
      const res = await api("/api/import-xml", { method: "POST", body: { xmlText } });
      pushUndo();
      state.workspace = res.workspace;
      state.selectedRouteId = null;
      document.getElementById("toolsModal").classList.add("hidden");
      renderAll();
      toast(`Đã nhập ${file.name} (${res.workspace.routes.length} route)`, "ok");
    } catch (err) {
      toast(`Lỗi nhập XML: ${err.message}`, "err", 5000);
    }
  });

  // Reload from project
  document.getElementById("btnReloadProject").onclick = async () => {
    try {
      const res = await api("/api/reset-from-project", { method: "POST", body: { keepAnnotations: true } });
      pushUndo();
      state.workspace = res.workspace;
      state.selectedRouteId = null;
      document.getElementById("toolsModal").classList.add("hidden");
      renderAll();
      toast("Đã nạp lại toàn bộ route từ sumo/pilot.routes.json (giữ nguyên Notes & Mũi tên)", "ok");
    } catch (err) {
      toast(`Lỗi nạp lại: ${err.message}`, "err");
    }
  };

  // Restore original backup
  document.getElementById("btnRestoreOriginal").onclick = async () => {
    if (!confirm("Khôi phục sumo/pilot.routes.json và sumo/pilot.manifest.json về bản gốc ban đầu?")) return;
    try {
      const res = await api("/api/restore-original", { method: "POST", body: {} });
      if (res.restored) {
        state.status = res.status;
        updateHeaderStatus();
        document.getElementById("toolsModal").classList.add("hidden");
        toast("⏪ Đã khôi phục bản gốc sumo/ thành công!", "ok", 4500);
      } else {
        toast(res.error || "Không thể khôi phục.", "err");
      }
    } catch (err) {
      toast(`Lỗi khôi phục: ${err.message}`, "err");
    }
  };

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const tag = (e.target?.tagName || "").toLowerCase();
    const inField = tag === "input" || tag === "textarea" || tag === "select";

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      doSave();
      return;
    }
    if (!inField && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo();
      return;
    }
    if (!inField && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redo();
      return;
    }
    if (inField) return;

    if (e.key === "1") setMode("select");
    else if (e.key === "2") setMode("single");
    else if (e.key === "3") setMode("build");
    else if (e.key === "4") setMode("arrow");
    else if (e.key === "5") setMode("note");
    else if (e.key === "Escape") {
      cancelDraft();
      setMode("select");
    } else if (e.key === "Enter") {
      if (state.mode === "build") commitBuildDraft();
      else if (state.mode === "arrow" && state.arrowPoints.length >= 2) commitArrowDraft();
    } else if (e.key === "Backspace" && state.mode === "build" && state.buildWaypoints.length) {
      e.preventDefault();
      state.buildWaypoints.pop();
      solveBuildDraft();
    }
  });

  window.addEventListener("resize", () => {
    if (!userMoved) fitAll();
  });

  // ---------- BOOTSTRAP ----------
  async function init() {
    try {
      const data = await api("/api/state");
      state.snapshot = data.snapshot;
      state.workspace = data.workspace;
      state.history = data.history || [];
      state.status = data.status;

      const [, , xmax, ymax] = state.snapshot.bounds;
      W0 = xmax;
      H0 = ymax;

      state.edgeById.clear();
      for (const e of state.snapshot.edges || []) state.edgeById.set(e.id, e);
      state.wayById.clear();
      for (const w of state.snapshot.ways || []) state.wayById.set(w.id, w);

      renderStaticNetwork();
      fitAll();
      renderAll();
      toast(`Đã đồng bộ ${state.snapshot.ways.length} way & ${state.workspace.routes.length} route SUMO`, "ok", 3000);
    } catch (err) {
      syncBadge.textContent = "Lỗi kết nối server net-build";
      toast(`Không tải được dữ liệu: ${err.message}`, "err", 8000);
    }
  }

  init();
})();
