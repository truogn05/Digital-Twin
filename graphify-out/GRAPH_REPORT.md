# Graph Report - digitalTwin  (2026-12-22)

## Corpus Check
- 52 files · ~236,150 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 66 file(s) not represented in the graph (top: .tex 33, .d2 8, .csv 6)
- WARNING: 66 of 196 files seen (34%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 1075 nodes · 2793 edges · 43 communities (33 shown, 10 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 131 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2ef9bf96`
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
- package.json
- .set_scenario
- buildings.ts
- test_net_build.py
- build_network.py
- test_simulation.py
- streetscape.ts
- XY
- DemandTests
- route_pools
- benches.ts
- _build_road_markings
- StreetController
- compilerOptions
- streetWorld.ts
- compute_situational_speed_factor
- types.ts
- TrafficScene
- _tune_tls_pedestrian_greens
- scene.ts
- streetController.test.ts
- handle_command
- route_compiler.py
- export_map
- make_handler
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
9. `NetworkCoverageTests` - 24 edges
10. `makeBox()` - 24 edges

## Surprising Connections (you probably didn't know these)
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SituationalSpeedTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py

## Import Cycles
- None detected.

## Communities (43 total, 10 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.06
Nodes (56): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+48 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "streetController.ts"
Cohesion: 0.33
Nodes (4): damp(), makeProfileGeometry(), PlayerAnimInput, StreetPlayerAvatar

### Community 5 - "simulation.py"
Cohesion: 0.14
Nodes (13): _classify_road_zone(), compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight() (+5 more)

### Community 6 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (33): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+25 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "campusStructures.ts"
Cohesion: 0.14
Nodes (24): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+16 more)

### Community 11 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 13 - "buildings.ts"
Cohesion: 0.07
Nodes (83): addC7Letters3D(), addC7PunchedWindow(), addC7RecessedCourtyard(), addC7TallBaseBay(), addC7YellowPlanterBed(), addClassroomCoreWindows(), addD5ToD7DiagonalStairLink(), addD7CanopySign() (+75 more)

### Community 14 - "test_net_build.py"
Cohesion: 0.12
Nodes (8): sha256_file(), create_server(), main(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 15 - "build_network.py"
Cohesion: 0.16
Nodes (11): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), _raise_pedestrian_lane_speeds() (+3 more)

### Community 16 - "test_simulation.py"
Cohesion: 0.15
Nodes (7): compute_tdn_approach_flows(), compute_tdn_approach_queues(), select_adaptive_next_group(), _signed_way_id(), validate_tls_durations(), validate_tls_mode(), validate_tls_phase()

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (26): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, hash2(), indexPolygons(), makeBox() (+18 more)

### Community 19 - "DemandTests"
Cohesion: 0.20
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 20 - "route_pools"
Cohesion: 0.09
Nodes (21): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_sort_key(), is_core_focus_route() (+13 more)

### Community 21 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.09
Nodes (13): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _build_tdn_gate_corner_geometries(), _edge_arc_pos_at_x(), _extract_linestrings(), _node_public_veh_legs() (+5 more)

### Community 23 - "StreetController"
Cohesion: 0.07
Nodes (14): CylinderCollider, SeatSpot, StairRamp, WallSegment, clamp(), formatFloorLabel(), isEditableElement(), StreetController (+6 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "streetWorld.ts"
Cohesion: 0.12
Nodes (22): BuildingNavData, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, D3_PLANTER_D, D3_PLANTER_GRASS_H, D3_PLANTER_W (+14 more)

### Community 28 - "types.ts"
Cohesion: 0.17
Nodes (18): three, appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes() (+10 more)

### Community 29 - "TrafficScene"
Cohesion: 0.06
Nodes (20): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+12 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "scene.ts"
Cohesion: 0.16
Nodes (19): AgentPose, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+11 more)

### Community 34 - "streetController.test.ts"
Cohesion: 0.11
Nodes (14): DClusterPlan, origin, sampleBuildings, ChaosAgentState, ORIGIN, ZebraStripe, buildingsLayer, mapData (+6 more)

### Community 37 - "handle_command"
Cohesion: 0.22
Nodes (12): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+4 more)

### Community 41 - "route_compiler.py"
Cohesion: 0.06
Nodes (23): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), main() (+15 more)

### Community 42 - "export_map"
Cohesion: 0.21
Nodes (8): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _shape_d3_parking_sidewalk(), _shape_tdn_gate_corners()

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "web_server"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `types.ts` to `scene.ts`, `agentModels.ts`, `streetController.test.ts`, `streetController.ts`, `trafficLights.ts`, `campusStructures.ts`, `package.json`, `buildings.ts`, `streetscape.ts`, `benches.ts`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SituationalSpeedTests`) actually correct?**
  _`Simulation` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `handle_command`, `simulation.py`, `.set_scenario`, `test_net_build.py`, `test_simulation.py`, `DemandTests`, `compute_situational_speed_factor`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06180733162830349 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `scene.ts`, `streetController.test.ts`, `streetscape.ts`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._