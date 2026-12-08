# Graph Report - digitalTwin  (2026-12-08)

## Corpus Check
- 47 files · ~165,206 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1018 nodes · 2622 edges · 42 communities (38 shown, 4 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b5359b96`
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
- run.py
- campusStructures.ts
- buildings.ts
- RoadSurfaceMask
- build_network.py
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- RouteEngine
- NetBuildCompilerTests
- _build_road_markings
- .emitHud
- compilerOptions
- StreetWorld
- StreetController
- scene.ts
- TrafficScene
- json
- _tune_tls_pedestrian_greens
- desktop
- chaosTraffic.ts
- StreetPlayerAvatar
- .update
- _build_plaza_benches_and_dwell_points
- PreviewHandler
- benches.ts
- export_map
- make_handler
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
- `make_handler()` --uses--> `RouteEngine`  [INFERRED]
  net-build/server.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (42 total, 4 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.06
Nodes (55): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+47 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (37): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+29 more)

### Community 3 - "streetWorld.ts"
Cohesion: 0.18
Nodes (16): SeatSpot, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, D3_PLANTER_W, DynamicCollisionResult, GRAVITY (+8 more)

### Community 4 - "Simulation"
Cohesion: 0.07
Nodes (17): advance_demand(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight(), scenario_route_weight() (+9 more)

### Community 5 - "simulation.py"
Cohesion: 0.14
Nodes (12): handle_command(), compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), _signed_way_id(), validate_demand(), validate_scenario(), validate_seed() (+4 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.08
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.12
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "camera.ts"
Cohesion: 0.12
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 11 - "run.py"
Cohesion: 0.14
Nodes (6): create_server(), main(), main(), web_server(), connection(), encoded_state()

### Community 12 - "campusStructures.ts"
Cohesion: 0.05
Nodes (61): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+53 more)

### Community 13 - "buildings.ts"
Cohesion: 0.09
Nodes (50): addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+42 more)

### Community 14 - "RoadSurfaceMask"
Cohesion: 0.22
Nodes (6): DClusterPlan, RoadSurfaceMask, ZebraStripe, IndexedPolygon, MapData, XY

### Community 15 - "build_network.py"
Cohesion: 0.11
Nodes (13): _append_synthetic_campus_ways(), _build_signal_assemblies(), _build_split_definitions(), _build_tdn_gate_corner_geometries(), build_visual_net(), convert(), _edge_arc_pos_at_x(), filtered_osm() (+5 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.22
Nodes (10): _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid(), source_id_str() (+2 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (27): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, D3_PLANTER_D, D3_PLANTER_GRASS_H, hash2() (+19 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.33
Nodes (5): buildingsLayer, mapData, mapPath, streetWorld, SIDEWALK_TOP_Y

### Community 19 - "route_compiler.py"
Cohesion: 0.13
Nodes (14): _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path(), _point_to_polyline_dist_and_dir() (+6 more)

### Community 20 - "RouteEngine"
Cohesion: 0.14
Nodes (9): atomic_write_json(), atomic_write_text(), atomic_write_xml(), is_core_focus_route(), main(), now_iso(), RouteEngine, sha256_file() (+1 more)

### Community 21 - "NetBuildCompilerTests"
Cohesion: 0.12
Nodes (3): _make_isolated_project(), NetBuildCompilerTests, NetBuildServerTests

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.19
Nodes (9): BuildingNavData, CylinderCollider, StairRamp, WallSegment, closestPointOnSegment2D(), computeTdnLeftSpawn(), indexPoly(), pointInRingXZ() (+1 more)

### Community 27 - "StreetController"
Cohesion: 0.13
Nodes (3): clamp(), formatFloorLabel(), StreetController

### Community 28 - "scene.ts"
Cohesion: 0.21
Nodes (6): AgentPose, interpolateEntity(), car, SIDEWALK_BASE_Y, SIDEWALK_DEPTH, Entity

### Community 29 - "TrafficScene"
Cohesion: 0.13
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 30 - "json"
Cohesion: 0.25
Nodes (3): main(), save_json(), validate_routes()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - "desktop"
Cohesion: 0.43
Nodes (7): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.15
Nodes (16): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), MOTO_GAP_CANDIDATES (+8 more)

### Community 34 - "StreetPlayerAvatar"
Cohesion: 0.36
Nodes (3): damp(), PlayerAnimInput, StreetPlayerAvatar

### Community 36 - "_build_plaza_benches_and_dwell_points"
Cohesion: 0.33
Nodes (5): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _sample_dwell_points()

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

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

- **Why does `three` connect `campusStructures.ts` to `agentModels.ts`, `streetWorld.ts`, `StreetPlayerAvatar`, `trafficLights.ts`, `benches.ts`, `camera.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `scene.ts`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `run.py`, `simulation.py`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06223358908780904 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `.update`, `streetWorld.ts`, `streetController.test.ts`, `.emitHud`, `StreetWorld`, `scene.ts`, `TrafficScene`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._