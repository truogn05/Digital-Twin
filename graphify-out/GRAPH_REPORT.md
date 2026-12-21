# Graph Report - digitalTwin  (2026-12-21)

## Corpus Check
- 52 files · ~231,174 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 65 file(s) not represented in the graph (top: .tex 33, .mmd 11, .csv 6)
- WARNING: 65 of 181 files seen (36%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 1073 nodes · 2792 edges · 47 communities (36 shown, 11 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 131 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `22ccdf9d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- streetController.ts
- Simulation
- simulation.py
- is_campus_internal_crossing
- trafficLights.ts
- source_id
- test_network.py
- campusStructures.ts
- test_network.py
- .resetToSpawn
- buildings.ts
- test_net_build.py
- build_network.py
- route_compiler.py
- streetscape.ts
- XY
- math
- route_pools
- benches.ts
- _build_road_markings
- StreetController
- compilerOptions
- StreetWorld
- streetController.ts
- types.ts
- TrafficScene
- NetBuildCompilerTests
- _tune_tls_pedestrian_greens
- .update
- scene.ts
- streetController.test.ts
- startup.test.ts
- desktop
- PreviewHandler
- RouteEngine
- export_map
- make_handler
- NetBuildServerTests
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 65 edges
2. `StreetController` - 46 edges
3. `RouteEngine` - 33 edges
4. `buildDCorridorBuilding()` - 31 edges
5. `TrafficScene` - 30 edges
6. `source_id()` - 27 edges
7. `renderAll()` - 25 edges
8. `export_map()` - 24 edges
9. `MapCameraController` - 24 edges
10. `NetworkCoverageTests` - 24 edges

## Surprising Connections (you probably didn't know these)
- `SituationalSpeedTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py

## Import Cycles
- None detected.

## Communities (47 total, 11 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.08
Nodes (45): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+37 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "streetController.ts"
Cohesion: 0.33
Nodes (4): damp(), makeProfileGeometry(), PlayerAnimInput, StreetPlayerAvatar

### Community 4 - "Simulation"
Cohesion: 0.07
Nodes (20): _classify_road_zone(), compute_tdn_approach_flows(), compute_tdn_approach_queues(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight() (+12 more)

### Community 5 - "simulation.py"
Cohesion: 0.12
Nodes (12): handle_command(), compute_situational_speed_factor(), compute_spawn_throttle(), _crowd_scale(), validate_demand(), validate_scenario(), validate_seed(), validate_sim_speed() (+4 more)

### Community 6 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.05
Nodes (53): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+45 more)

### Community 8 - "source_id"
Cohesion: 0.12
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.18
Nodes (4): buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "campusStructures.ts"
Cohesion: 0.15
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 11 - "test_network.py"
Cohesion: 0.22
Nodes (3): attach_crossing_edges(), build_visual_net(), parse_crossing_edges()

### Community 13 - "buildings.ts"
Cohesion: 0.07
Nodes (83): addC7Letters3D(), addC7PunchedWindow(), addC7RecessedCourtyard(), addC7TallBaseBay(), addC7YellowPlanterBed(), addClassroomCoreWindows(), addD5ToD7DiagonalStairLink(), addD7CanopySign() (+75 more)

### Community 14 - "test_net_build.py"
Cohesion: 0.12
Nodes (6): create_server(), main(), main(), web_server(), connection(), encoded_state()

### Community 15 - "build_network.py"
Cohesion: 0.12
Nodes (13): _append_synthetic_campus_ways(), _build_split_definitions(), convert(), _edge_arc_pos_at_x(), filtered_osm(), main(), _offset_lon_lat(), _patch_plain_network() (+5 more)

### Community 16 - "route_compiler.py"
Cohesion: 0.18
Nodes (10): atomic_write_text(), _build_pedestrian_graph(), _edge_sort_key(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path(), _point_to_polyline_dist_and_dir() (+2 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.10
Nodes (29): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, D3_PLANTER_D, D3_PLANTER_GRASS_H, D3_PLANTER_W (+21 more)

### Community 19 - "math"
Cohesion: 0.24
Nodes (4): _build_tdn_gate_corner_geometries(), load_ways(), utm_forward(), advance_demand()

### Community 20 - "route_pools"
Cohesion: 0.10
Nodes (20): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_sort_key(), is_core_focus_route() (+12 more)

### Community 21 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 23 - "StreetController"
Cohesion: 0.12
Nodes (4): clamp(), isEditableElement(), StreetController, makeController()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.14
Nodes (15): BuildingNavData, CylinderCollider, StairRamp, WalkablePoly, WallSegment, isD3FrontSidewalkTree(), computeTdnLeftSpawn(), DynamicCollisionResult (+7 more)

### Community 27 - "streetController.ts"
Cohesion: 0.24
Nodes (9): StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, GRAVITY, JUMP_VELOCITY, MAX_STEP_UP, PLAYER_HEIGHT, PLAYER_RADIUS (+1 more)

### Community 28 - "types.ts"
Cohesion: 0.11
Nodes (29): DClusterPlan, appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes() (+21 more)

### Community 29 - "TrafficScene"
Cohesion: 0.06
Nodes (21): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+13 more)

### Community 30 - "NetBuildCompilerTests"
Cohesion: 0.13
Nodes (4): _ensure_sumo_tools(), sha256_file(), _make_isolated_project(), NetBuildCompilerTests

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "scene.ts"
Cohesion: 0.16
Nodes (20): AgentPose, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+12 more)

### Community 34 - "streetController.test.ts"
Cohesion: 0.13
Nodes (11): origin, sampleBuildings, ChaosAgentState, ORIGIN, state, vehicle, buildingsLayer, mapData (+3 more)

### Community 37 - "desktop"
Cohesion: 0.43
Nodes (7): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick()

### Community 41 - "RouteEngine"
Cohesion: 0.13
Nodes (9): atomic_write_json(), atomic_write_xml(), is_core_focus_route(), main(), now_iso(), _polyline_mid_and_dir(), RouteEngine, source_id_str() (+1 more)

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
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `trafficLights.ts` to `scene.ts`, `agentModels.ts`, `streetController.test.ts`, `streetController.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `benches.ts`, `streetController.ts`, `types.ts`, `TrafficScene`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SituationalSpeedTests`) actually correct?**
  _`Simulation` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `.update`, `scene.ts`, `streetController.test.ts`, `.resetToSpawn`, `StreetWorld`, `streetController.ts`, `TrafficScene`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08489795918367347 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `simulation.py`, `test_net_build.py`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._