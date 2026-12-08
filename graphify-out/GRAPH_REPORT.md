# Graph Report - digitalTwin  (2026-12-08)

## Corpus Check
- 47 files · ~174,276 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1026 nodes · 2654 edges · 49 communities (40 shown, 9 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f4a2ecf5`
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
- .set_scenario
- NetBuildCompilerTests
- _build_road_markings
- StreetController
- compilerOptions
- StreetWorld
- camera.ts
- campusStructures.ts
- TrafficScene
- .test_tls_controller_validation_queues_adaptive_and_command
- _tune_tls_pedestrian_greens
- scene.ts
- chaosTraffic.ts
- startup.test.ts
- scenarios.ts
- types.ts
- run.py
- RouteEngine
- ref_node_assert
- benches.ts
- sha256_file
- export_map
- make_handler
- NetBuildServerTests
- _build_plaza_benches_and_dwell_points
- build_way_id_map.py
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 45 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 30 edges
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
- `NetBuildCompilerTests` --uses--> `RouteEngine`  [INFERRED]
  net-build/test_net_build.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (49 total, 9 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.13
Nodes (29): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), kinds, readDemand() (+21 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "streetController.ts"
Cohesion: 0.13
Nodes (12): StreetControllerOptions, StreetPlayerSnapshot, damp(), PlayerAnimInput, PlayerAnimState, StreetPlayerAvatar, GRAVITY, JUMP_VELOCITY (+4 more)

### Community 5 - "simulation.py"
Cohesion: 0.12
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.05
Nodes (54): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+46 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 12 - "types.ts"
Cohesion: 0.20
Nodes (16): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+8 more)

### Community 13 - "buildings.ts"
Cohesion: 0.09
Nodes (57): addC7Letters3D(), addC7PunchedWindow(), addC7TallBaseBay(), addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addHustMonumentSign(), addOuterFacadeByRole(), addRibbonWindowStrip() (+49 more)

### Community 14 - "RoadSurfaceMask"
Cohesion: 0.22
Nodes (6): DClusterPlan, RoadSurfaceMask, ZebraStripe, IndexedPolygon, MapData, XY

### Community 15 - "build_network.py"
Cohesion: 0.12
Nodes (13): _append_synthetic_campus_ways(), _build_split_definitions(), _build_tdn_gate_corner_geometries(), build_visual_net(), convert(), _edge_arc_pos_at_x(), filtered_osm(), _offset_lon_lat() (+5 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (27): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, D3_PLANTER_D, hash2(), indexPolygons() (+19 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.22
Nodes (7): AgentPose, buildingsLayer, makeController(), mapData, mapPath, streetWorld, SIDEWALK_TOP_Y

### Community 19 - "route_compiler.py"
Cohesion: 0.16
Nodes (14): _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+6 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 23 - "StreetController"
Cohesion: 0.11
Nodes (6): SeatSpot, clamp(), formatFloorLabel(), isEditableElement(), StreetController, wrapAngleDiff()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.13
Nodes (18): BuildingNavData, CylinderCollider, StairRamp, WalkablePoly, WallSegment, D3_PLANTER_GRASS_H, D3_PLANTER_W, MEDIAN_TOP_Y (+10 more)

### Community 27 - "camera.ts"
Cohesion: 0.20
Nodes (12): CameraLimits, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectRayWithPlaneY(), MapCameraOptions (+4 more)

### Community 28 - "campusStructures.ts"
Cohesion: 0.14
Nodes (24): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+16 more)

### Community 29 - "TrafficScene"
Cohesion: 0.20
Nodes (3): BuildingsLayerResult, TrafficScene, Footprint

### Community 30 - ".test_tls_controller_validation_queues_adaptive_and_command"
Cohesion: 0.18
Nodes (5): compute_tdn_approach_queues(), select_adaptive_next_group(), _signed_way_id(), validate_tls_mode(), validate_tls_phase()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - "scene.ts"
Cohesion: 0.24
Nodes (9): CameraPose, WorldBounds, InternalPose, bodyPosition(), interpolateEntity(), car, StreetHudState, Entity (+1 more)

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.16
Nodes (15): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), MOTO_GAP_CANDIDATES (+7 more)

### Community 34 - "startup.test.ts"
Cohesion: 0.26
Nodes (6): isSocketCompatible(), networksMatch(), Startup, state, vehicle, State

### Community 35 - "scenarios.ts"
Cohesion: 0.29
Nodes (10): DEFAULT_SCENARIO, DEFAULT_SIM_SPEED, formatTransitionText(), SCENARIO_ORDER, ScenarioMetadata, SCENARIOS, SIM_SPEEDS, Demand (+2 more)

### Community 36 - "types.ts"
Cohesion: 0.17
Nodes (11): BuildingPart, FenceStyle, GateStyle, RoadArrowKind, RoadArrowSpec, RoadMarkingLine, RoadMarkingLineKind, TlsGroup (+3 more)

### Community 37 - "run.py"
Cohesion: 0.10
Nodes (20): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+12 more)

### Community 38 - "RouteEngine"
Cohesion: 0.20
Nodes (3): main(), now_iso(), RouteEngine

### Community 39 - "ref_node_assert"
Cohesion: 0.32
Nodes (3): origin, sampleBuildings, RoadMarkingsData

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 41 - "sha256_file"
Cohesion: 0.43
Nodes (4): atomic_write_json(), atomic_write_text(), atomic_write_xml(), sha256_file()

### Community 42 - "export_map"
Cohesion: 0.17
Nodes (10): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), main(), save_json() (+2 more)

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 45 - "_build_plaza_benches_and_dwell_points"
Cohesion: 0.33
Nodes (5): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _sample_dwell_points()

### Community 47 - "web_server"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `trafficLights.ts` to `scene.ts`, `agentModels.ts`, `streetController.ts`, `ref_node_assert`, `benches.ts`, `types.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `camera.ts`, `campusStructures.ts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `scene.ts`, `streetController.ts`, `streetController.test.ts`, `StreetWorld`, `TrafficScene`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.12701612903225806 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `simulation.py`, `.set_scenario`, `run.py`, `.test_tls_controller_validation_queues_adaptive_and_command`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._