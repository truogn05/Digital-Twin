# Graph Report - digitalTwin  (2026-12-08)

## Corpus Check
- 47 files · ~171,064 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1023 nodes · 2641 edges · 47 communities (35 shown, 12 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b558a1d7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- streetWorld.ts
- Simulation
- simulation.py
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- camera.ts
- test_net_build.py
- types.ts
- buildings.ts
- RoadSurfaceMask
- build_network.py
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- .save_workspace
- NetBuildCompilerTests
- _build_road_markings
- .emitHud
- compilerOptions
- StreetWorld
- StreetController
- campusStructures.ts
- TrafficScene
- run.py
- _tune_tls_pedestrian_greens
- desktop
- chaosTraffic.ts
- StreetPlayerAvatar
- .update
- package.json
- PreviewHandler
- RouteEngine
- .set_scenario
- benches.ts
- NetBuildCompilerTests
- export_map
- make_handler
- compute_tdn_approach_queues
- Startup
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 45 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 31 edges
5. `source_id()` - 27 edges
6. `renderAll()` - 25 edges
7. `buildDCorridorBuilding()` - 24 edges
8. `MapCameraController` - 24 edges
9. `NetworkCoverageTests` - 24 edges
10. `export_map()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `NetBuildServerTests` --uses--> `RouteEngine`  [INFERRED]
  net-build/test_net_build.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (47 total, 12 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.09
Nodes (42): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+34 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "streetWorld.ts"
Cohesion: 0.13
Nodes (19): StairRamp, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, D3_PLANTER_D, D3_PLANTER_GRASS_H, D3_PLANTER_W, MEDIAN_TOP_Y (+11 more)

### Community 5 - "simulation.py"
Cohesion: 0.14
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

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
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "camera.ts"
Cohesion: 0.11
Nodes (15): CameraLimits, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint(), intersectRayWithPlaneY() (+7 more)

### Community 12 - "types.ts"
Cohesion: 0.09
Nodes (33): DClusterPlan, buildFencesMesh(), appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry() (+25 more)

### Community 13 - "buildings.ts"
Cohesion: 0.10
Nodes (51): addC7Letters3D(), addC7PunchedWindow(), addC7TallBaseBay(), addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps() (+43 more)

### Community 15 - "build_network.py"
Cohesion: 0.14
Nodes (14): web_server(), connection(), encoded_state(), _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm() (+6 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (29): createBuildingSelectionFrame(), polygonShape(), CameraPose, StreetHudState, buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials() (+21 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.12
Nodes (13): three, AgentPose, origin, sampleBuildings, ChaosAgentState, ORIGIN, state, vehicle (+5 more)

### Community 19 - "route_compiler.py"
Cohesion: 0.16
Nodes (14): _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+6 more)

### Community 20 - ".save_workspace"
Cohesion: 0.26
Nodes (4): atomic_write_json(), atomic_write_text(), atomic_write_xml(), now_iso()

### Community 22 - "_build_road_markings"
Cohesion: 0.09
Nodes (13): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _build_tdn_gate_corner_geometries(), _edge_arc_pos_at_x(), _extract_linestrings(), _node_public_veh_legs() (+5 more)

### Community 23 - ".emitHud"
Cohesion: 0.20
Nodes (3): SeatSpot, isEditableElement(), makeController()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.21
Nodes (8): BuildingNavData, CylinderCollider, WallSegment, isD3FrontSidewalkTree(), computeTdnLeftSpawn(), indexPoly(), pointInRingXZ(), StreetWorld

### Community 28 - "campusStructures.ts"
Cohesion: 0.16
Nodes (22): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing(), buildParabolGate() (+14 more)

### Community 29 - "TrafficScene"
Cohesion: 0.14
Nodes (4): BuildingsLayerResult, TrafficScene, TrafficLightLayer, Footprint

### Community 30 - "run.py"
Cohesion: 0.13
Nodes (10): handle_command(), main(), advance_demand(), select_adaptive_next_group(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode() (+2 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - "desktop"
Cohesion: 0.27
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.16
Nodes (18): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose, MOTO_GAP_CANDIDATES (+10 more)

### Community 34 - "StreetPlayerAvatar"
Cohesion: 0.31
Nodes (4): damp(), PlayerAnimInput, PlayerAnimState, StreetPlayerAvatar

### Community 35 - ".update"
Cohesion: 0.20
Nodes (3): formatFloorLabel(), wrapAngleDiff(), segmentIntersect2D()

### Community 36 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 42 - "export_map"
Cohesion: 0.19
Nodes (8): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _shape_d3_parking_sidewalk(), _shape_tdn_gate_corners()

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "web_server"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `streetController.test.ts` to `agentModels.ts`, `streetWorld.ts`, `package.json`, `StreetPlayerAvatar`, `trafficLights.ts`, `benches.ts`, `camera.ts`, `types.ts`, `buildings.ts`, `streetscape.ts`, `campusStructures.ts`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `desktop`, `simulation.py`, `.set_scenario`, `compute_tdn_approach_queues`, `run.py`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09343200740055504 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `StreetPlayerAvatar`, `streetWorld.ts`, `.update`, `streetscape.ts`, `streetController.test.ts`, `.emitHud`, `StreetWorld`, `TrafficScene`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._