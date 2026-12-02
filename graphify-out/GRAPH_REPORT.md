# Graph Report - digitalTwin  (2026-12-02)

## Corpus Check
- 41 files · ~132,783 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 880 nodes · 2250 edges · 34 communities (30 shown, 4 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 95 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c43485fe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- MapCameraController
- Simulation
- desktop
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- markings.ts
- test_simulation.py
- campusStructures.ts
- buildings.ts
- types.ts
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- TrafficScene
- route_compiler.py
- route_compiler.py
- simulation.py
- _build_road_markings
- .set_scenario
- package.json
- compilerOptions
- RoadSurfaceMask
- time
- export_map
- compute_tdn_approach_queues
- benches.ts
- _tune_tls_pedestrian_greens
- DemandTests
- chaosTraffic.ts

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `RouteEngine` - 33 edges
3. `source_id()` - 27 edges
4. `renderAll()` - 25 edges
5. `TrafficScene` - 24 edges
6. `NetworkCoverageTests` - 24 edges
7. `MapCameraController` - 22 edges
8. `export_map()` - 22 edges
9. `XY` - 20 edges
10. `DemandTests` - 19 edges

## Surprising Connections (you probably didn't know these)
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `IndexedPolygon` --references--> `XY`  [EXTRACTED]
  web/src/streetscape.ts → web/src/types.ts

## Import Cycles
- None detected.

## Communities (34 total, 4 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.07
Nodes (48): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+40 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "MapCameraController"
Cohesion: 0.12
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 5 - "desktop"
Cohesion: 0.30
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 6 - "build_network.py"
Cohesion: 0.10
Nodes (20): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_sort_key(), is_core_focus_route() (+12 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (34): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+26 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.14
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "markings.ts"
Cohesion: 0.18
Nodes (18): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+10 more)

### Community 11 - "test_simulation.py"
Cohesion: 0.16
Nodes (9): handle_command(), main(), PreviewHandler, select_adaptive_next_group(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode() (+1 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.16
Nodes (22): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing(), buildParabolGate() (+14 more)

### Community 13 - "buildings.ts"
Cohesion: 0.15
Nodes (26): addDClusterFacadeDetails(), addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding(), buildD3HollowCenterBuilding(), buildSymbolicLibrary(), clipRingByX() (+18 more)

### Community 14 - "types.ts"
Cohesion: 0.18
Nodes (12): three, origin, sampleBuildings, FenceSpec, FenceStyle, GateSpec, GateStyle, RoadArrowKind (+4 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.20
Nodes (10): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes() (+2 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.11
Nodes (29): createBuildingSelectionFrame(), polygonShape(), buildFencesMesh(), buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2() (+21 more)

### Community 18 - "TrafficScene"
Cohesion: 0.16
Nodes (4): BuildingsLayerResult, TrafficScene, TrafficLightLayer, Footprint

### Community 19 - "route_compiler.py"
Cohesion: 0.13
Nodes (12): atomic_write_json(), atomic_write_text(), _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+4 more)

### Community 20 - "route_compiler.py"
Cohesion: 0.05
Nodes (22): atomic_write_xml(), _edge_sort_key(), is_core_focus_route(), main(), now_iso(), RouteEngine, _chain_for_sign(), _safe_positions() (+14 more)

### Community 21 - "simulation.py"
Cohesion: 0.12
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.10
Nodes (13): _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir(), _build_road_markings(), emit_line(), rounded_xy(), _edge_arc_pos_at_x(), _extract_linestrings(), _node_public_veh_legs() (+5 more)

### Community 24 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "time"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 28 - "export_map"
Cohesion: 0.24
Nodes (7): _build_campus_fences(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded()

### Community 30 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - "DemandTests"
Cohesion: 0.22
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.11
Nodes (21): AgentPose, ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId() (+13 more)

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `DemandTests`, `desktop`, `test_simulation.py`, `simulation.py`, `.set_scenario`, `compute_tdn_approach_queues`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `types.ts` to `agentModels.ts`, `MapCameraController`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `package.json`, `benches.ts`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06949152542372881 - nodes in this community are weakly interconnected._
- **Why does `MapCameraController` connect `MapCameraController` to `streetscape.ts`, `TrafficScene`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._