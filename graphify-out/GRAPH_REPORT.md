# Graph Report - digitalTwin  (2026-12-01)

## Corpus Check
- 39 files · ~114,706 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 831 nodes · 2121 edges · 35 communities (33 shown, 2 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 95 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f5df01a3`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- MapCameraController
- Simulation
- benches.ts
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- markings.ts
- route_compiler.py
- campusStructures.ts
- buildings.ts
- agentsPreview.ts
- xml_etree_elementtree
- is_campus_internal_crossing
- MapCameraController
- chaosTraffic.ts
- test_net_build.py
- route_compiler.py
- AgentRenderer
- math
- scene.ts
- package.json
- compilerOptions
- time
- NetBuildCompilerTests
- scripts
- _tune_tls_pedestrian_greens
- RoadSurfaceMask
- make_handler
- export_map
- TrafficScene

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `RouteEngine` - 33 edges
3. `source_id()` - 27 edges
4. `renderAll()` - 25 edges
5. `TrafficScene` - 24 edges
6. `NetworkCoverageTests` - 24 edges
7. `MapCameraController` - 22 edges
8. `export_map()` - 22 edges
9. `DemandTests` - 19 edges
10. `XY` - 17 edges

## Surprising Connections (you probably didn't know these)
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `make_handler()` --uses--> `RouteEngine`  [INFERRED]
  net-build/server.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (35 total, 2 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.07
Nodes (54): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+46 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.24
Nodes (20): AGENT_COLORS, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle(), buildPedestrian() (+12 more)

### Community 3 - "MapCameraController"
Cohesion: 0.19
Nodes (12): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, MapCameraOptions (+4 more)

### Community 4 - "Simulation"
Cohesion: 0.05
Nodes (37): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+29 more)

### Community 5 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (26): appendVehicleHead(), appendVehicleHousing(), DIM_GREEN, DIM_RED, DIM_YELLOW, IDENTITY_QUAT, LensRecord, LIT_GREEN (+18 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.13
Nodes (6): attach_crossing_edges(), buffer_lane(), lane_kind(), parse_crossing_edges(), surface_geometries(), SurfaceTests

### Community 10 - "markings.ts"
Cohesion: 0.16
Nodes (20): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+12 more)

### Community 11 - "route_compiler.py"
Cohesion: 0.20
Nodes (3): main(), now_iso(), RouteEngine

### Community 12 - "campusStructures.ts"
Cohesion: 0.13
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 13 - "buildings.ts"
Cohesion: 0.14
Nodes (21): addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildSymbolicLibrary(), createBuildingBadge(), createBuildingSelectionFrame(), extrudeShape(), GeometryBuckets (+13 more)

### Community 14 - "agentsPreview.ts"
Cohesion: 0.12
Nodes (13): AgentPose, agents, camera, controls, incident, lanes, last, positions (+5 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.19
Nodes (9): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), _patch_plain_network(), validate_routes(), write_config() (+1 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "MapCameraController"
Cohesion: 0.26
Nodes (3): intersectPanGroundPoint(), intersectRayWithPlaneY(), MapCameraController

### Community 18 - "chaosTraffic.ts"
Cohesion: 0.15
Nodes (15): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), MOTO_GAP_CANDIDATES (+7 more)

### Community 19 - "test_net_build.py"
Cohesion: 0.14
Nodes (6): create_server(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 20 - "route_compiler.py"
Cohesion: 0.13
Nodes (18): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), _ped_edge_was() (+10 more)

### Community 21 - "AgentRenderer"
Cohesion: 0.33
Nodes (5): AgentRenderer, clamp(), hashSeed(), InternalPose, Kind

### Community 22 - "math"
Cohesion: 0.09
Nodes (15): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_road_markings(), emit_line(), rounded_xy(), _edge_arc_pos_at_x() (+7 more)

### Community 23 - "scene.ts"
Cohesion: 0.39
Nodes (4): WorldBounds, bodyPosition(), interpolateEntity(), car

### Community 24 - "package.json"
Cohesion: 0.17
Nodes (14): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+6 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "time"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 28 - "NetBuildCompilerTests"
Cohesion: 0.12
Nodes (3): _make_isolated_project(), NetBuildCompilerTests, NetBuildServerTests

### Community 29 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, preview, test

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 34 - "export_map"
Cohesion: 0.18
Nodes (10): _build_campus_fences(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _extract_linestrings() (+2 more)

### Community 39 - "TrafficScene"
Cohesion: 0.15
Nodes (3): BuildingsLayerResult, TrafficScene, Footprint

## Knowledge Gaps
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `test_net_build.py`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `package.json` to `agentModels.ts`, `MapCameraController`, `benches.ts`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `agentsPreview.ts`, `scene.ts`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06512890094979647 - nodes in this community are weakly interconnected._
- **Why does `RouteEngine` connect `route_compiler.py` to `make_handler`, `test_net_build.py`, `route_compiler.py`, `NetBuildCompilerTests`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._