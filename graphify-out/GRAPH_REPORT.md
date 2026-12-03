# Graph Report - digitalTwin  (2026-12-03)

## Corpus Check
- 45 files · ~155,715 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 1005 nodes · 2598 edges · 40 communities (35 shown, 5 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f9a87174`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- TrafficScene
- Simulation
- markings.ts
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- simulation.py
- test_net_build.py
- campusStructures.ts
- buildings.ts
- RoadSurfaceMask
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- RouteEngine
- package.json
- math
- types.ts
- compilerOptions
- run.py
- StreetController
- MapCameraController
- _tune_tls_pedestrian_greens
- chaosTraffic.ts
- .set_scenario
- DemandTests
- desktop
- NetBuildCompilerTests
- benches.ts
- export_map
- make_handler
- ._has_tdn_tls
- NetBuildServerTests
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 45 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 31 edges
5. `source_id()` - 27 edges
6. `renderAll()` - 25 edges
7. `MapCameraController` - 24 edges
8. `NetworkCoverageTests` - 24 edges
9. `buildDCorridorBuilding()` - 24 edges
10. `export_map()` - 23 edges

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

## Communities (40 total, 5 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.08
Nodes (45): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+37 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "TrafficScene"
Cohesion: 0.16
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 4 - "Simulation"
Cohesion: 0.19
Nodes (3): main(), Simulation, SumoIntegrationTests

### Community 5 - "markings.ts"
Cohesion: 0.14
Nodes (22): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+14 more)

### Community 6 - "build_network.py"
Cohesion: 0.12
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.08
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.13
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "simulation.py"
Cohesion: 0.12
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.14
Nodes (25): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+17 more)

### Community 13 - "buildings.ts"
Cohesion: 0.09
Nodes (49): addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+41 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.15
Nodes (11): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), save_json() (+3 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (24): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), indexPolygons(), makeBox(), makeTransformedGeom() (+16 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.14
Nodes (11): three, createBuildingSelectionFrame(), origin, sampleBuildings, ChaosAgentState, ORIGIN, buildingsLayer, mapData (+3 more)

### Community 19 - "route_compiler.py"
Cohesion: 0.14
Nodes (16): atomic_write_json(), atomic_write_text(), _build_pedestrian_graph(), _edge_sort_key(), is_core_focus_route(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+8 more)

### Community 20 - "RouteEngine"
Cohesion: 0.16
Nodes (4): atomic_write_xml(), main(), now_iso(), RouteEngine

### Community 21 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 22 - "math"
Cohesion: 0.09
Nodes (15): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_road_markings(), emit_line(), rounded_xy(), _edge_arc_pos_at_x() (+7 more)

### Community 23 - "types.ts"
Cohesion: 0.18
Nodes (8): Startup, state, vehicle, FenceStyle, GateStyle, RoadArrowKind, RoadMarkingLineKind, State

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "run.py"
Cohesion: 0.17
Nodes (8): handle_command(), PreviewHandler, select_adaptive_next_group(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode(), validate_tls_phase()

### Community 27 - "StreetController"
Cohesion: 0.05
Nodes (33): BuildingNavData, CylinderCollider, SeatSpot, StairRamp, WallSegment, clamp(), formatFloorLabel(), isEditableElement() (+25 more)

### Community 29 - "MapCameraController"
Cohesion: 0.11
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.16
Nodes (20): AgentPose, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+12 more)

### Community 35 - "DemandTests"
Cohesion: 0.22
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 37 - "desktop"
Cohesion: 0.30
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 38 - "NetBuildCompilerTests"
Cohesion: 0.17
Nodes (3): _ensure_sumo_tools(), _make_isolated_project(), NetBuildCompilerTests

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 42 - "export_map"
Cohesion: 0.16
Nodes (9): _build_campus_fences(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _extract_linestrings() (+1 more)

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "web_server"
Cohesion: 0.18
Nodes (8): web_server(), connection(), encoded_state(), check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `streetController.test.ts` to `chaosTraffic.ts`, `agentModels.ts`, `markings.ts`, `trafficLights.ts`, `benches.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `package.json`, `StreetController`, `MapCameraController`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `.set_scenario`, `DemandTests`, `desktop`, `simulation.py`, `._has_tdn_tls`, `run.py`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08489795918367347 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `chaosTraffic.ts`, `streetController.test.ts`, `TrafficScene`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._