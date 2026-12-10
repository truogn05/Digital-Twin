# Graph Report - digitalTwin  (2026-12-10)

## Corpus Check
- 47 files · ~192,654 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1048 nodes · 2721 edges · 42 communities (38 shown, 4 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `57e1bde4`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- streetController.ts
- Simulation
- simulation.py
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- scenario_route_weight
- .set_scenario
- types.ts
- buildings.ts
- run.py
- build_network.py
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- DemandTests
- route_pools
- benches.ts
- _build_road_markings
- StreetController
- compilerOptions
- StreetWorld
- streetWorld.ts
- campusStructures.ts
- TrafficScene
- build_way_id_map.py
- _tune_tls_pedestrian_greens
- scene.ts
- startup.test.ts
- scenarios.ts
- desktop
- .update
- route_compiler.py
- export_map
- make_handler
- NetBuildServerTests
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 46 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 30 edges
5. `buildDCorridorBuilding()` - 29 edges
6. `source_id()` - 27 edges
7. `renderAll()` - 25 edges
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
- `make_handler()` --uses--> `RouteEngine`  [INFERRED]
  net-build/server.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (42 total, 4 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.12
Nodes (31): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+23 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (37): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+29 more)

### Community 3 - "streetController.ts"
Cohesion: 0.33
Nodes (4): damp(), makeProfileGeometry(), PlayerAnimInput, StreetPlayerAvatar

### Community 5 - "simulation.py"
Cohesion: 0.12
Nodes (13): handle_command(), compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), select_adaptive_next_group(), _signed_way_id(), validate_demand(), validate_scenario() (+5 more)

### Community 6 - "build_network.py"
Cohesion: 0.09
Nodes (17): _bench_footprint(), _bench_seat_points(), _build_campus_fences(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_arc_pos_at_x(), _edge_crossing_targets() (+9 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.08
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.12
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.10
Nodes (6): attach_crossing_edges(), buffer_lane(), lane_kind(), parse_crossing_edges(), surface_geometries(), SurfaceTests

### Community 10 - "scenario_route_weight"
Cohesion: 0.17
Nodes (10): _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight(), scenario_route_weight(), _way_id() (+2 more)

### Community 12 - "types.ts"
Cohesion: 0.13
Nodes (23): DClusterPlan, appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes() (+15 more)

### Community 13 - "buildings.ts"
Cohesion: 0.07
Nodes (75): addC7Letters3D(), addC7PunchedWindow(), addC7RecessedCourtyard(), addC7TallBaseBay(), addC7YellowPlanterBed(), addClassroomCoreWindows(), addD5ToD7DiagonalStairLink(), addEnclosedSwitchbackStairwell() (+67 more)

### Community 14 - "run.py"
Cohesion: 0.09
Nodes (8): create_server(), main(), _make_isolated_project(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 15 - "build_network.py"
Cohesion: 0.17
Nodes (11): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), save_json() (+3 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.21
Nodes (10): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid(), source_id_str() (+2 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (26): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, D3_PLANTER_D, hash2(), indexPolygons() (+18 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.22
Nodes (6): buildingsLayer, mapData, mapPath, streetWorld, SIDEWALK_TOP_Y, MapData

### Community 19 - "DemandTests"
Cohesion: 0.20
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 20 - "route_pools"
Cohesion: 0.21
Nodes (8): _edge_base_way(), _edge_sort_key(), is_core_focus_route(), route_pools(), add_via(), way_edges(), _safe_positions(), _veh_shortest_path()

### Community 21 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.18
Nodes (6): _build_road_markings(), emit_line(), rounded_xy(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 23 - "StreetController"
Cohesion: 0.13
Nodes (3): SeatSpot, StreetController, makeController()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.13
Nodes (18): BuildingNavData, CylinderCollider, StairRamp, WalkablePoly, WallSegment, D3_PLANTER_GRASS_H, D3_PLANTER_W, MEDIAN_TOP_Y (+10 more)

### Community 27 - "streetWorld.ts"
Cohesion: 0.22
Nodes (10): isEditableElement(), StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, GRAVITY, JUMP_VELOCITY, MAX_STEP_UP, PLAYER_HEIGHT (+2 more)

### Community 28 - "campusStructures.ts"
Cohesion: 0.07
Nodes (44): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+36 more)

### Community 29 - "TrafficScene"
Cohesion: 0.06
Nodes (21): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+13 more)

### Community 30 - "build_way_id_map.py"
Cohesion: 0.36
Nodes (3): _build_tdn_gate_corner_geometries(), load_ways(), utm_forward()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "scene.ts"
Cohesion: 0.13
Nodes (19): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), MOTO_GAP_CANDIDATES (+11 more)

### Community 34 - "startup.test.ts"
Cohesion: 0.18
Nodes (6): origin, sampleBuildings, Startup, state, vehicle, State

### Community 36 - "scenarios.ts"
Cohesion: 0.14
Nodes (19): DEFAULT_SCENARIO, DEFAULT_SIM_SPEED, formatTransitionText(), SCENARIO_ORDER, ScenarioMetadata, SCENARIOS, SIM_SPEEDS, BuildingPart (+11 more)

### Community 37 - "desktop"
Cohesion: 0.43
Nodes (7): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick()

### Community 39 - ".update"
Cohesion: 0.16
Nodes (4): AgentPose, clamp(), formatFloorLabel(), wrapAngleDiff()

### Community 41 - "route_compiler.py"
Cohesion: 0.08
Nodes (22): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), main() (+14 more)

### Community 42 - "export_map"
Cohesion: 0.21
Nodes (8): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _shape_d3_parking_sidewalk(), _shape_tdn_gate_corners()

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "web_server"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **4 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StreetController` connect `StreetController` to `scene.ts`, `.update`, `streetController.test.ts`, `StreetWorld`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `campusStructures.ts` to `scene.ts`, `agentModels.ts`, `startup.test.ts`, `streetController.ts`, `trafficLights.ts`, `types.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `benches.ts`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12299465240641712 - nodes in this community are weakly interconnected._
- **Why does `TrafficScene` connect `TrafficScene` to `main.ts`, `scene.ts`, `trafficLights.ts`, `.update`, `streetController.test.ts`, `StreetController`, `StreetWorld`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._