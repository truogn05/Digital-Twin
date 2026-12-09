# Graph Report - digitalTwin  (2026-12-09)

## Corpus Check
- 47 files · ~187,484 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1040 nodes · 2697 edges · 47 communities (39 shown, 8 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4c5e71c0`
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
- json
- test_net_build.py
- types.ts
- buildings.ts
- run.py
- build_network.py
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- RouteEngine
- .set_scenario
- NetBuildCompilerTests
- _build_road_markings
- StreetController
- compilerOptions
- StreetWorld
- streetWorld.ts
- campusStructures.ts
- TrafficScene
- .set_tls
- _tune_tls_pedestrian_greens
- .emitHud
- chaosTraffic.ts
- startup.test.ts
- DemandTests
- scene.ts
- desktop
- RouteEngine
- .update
- benches.ts
- route_compiler.py
- export_map
- make_handler
- RoadSurfaceMask
- NetBuildServerTests
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 46 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 30 edges
5. `source_id()` - 27 edges
6. `renderAll()` - 25 edges
7. `buildDCorridorBuilding()` - 25 edges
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

## Communities (47 total, 8 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.09
Nodes (42): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+34 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "streetController.ts"
Cohesion: 0.33
Nodes (4): damp(), makeProfileGeometry(), PlayerAnimInput, StreetPlayerAvatar

### Community 4 - "Simulation"
Cohesion: 0.17
Nodes (3): _is_campus_road(), Simulation, SumoIntegrationTests

### Community 5 - "simulation.py"
Cohesion: 0.12
Nodes (13): compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+5 more)

### Community 6 - "build_network.py"
Cohesion: 0.07
Nodes (25): _bench_footprint(), _bench_seat_points(), _build_campus_fences(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_tdn_gate_corner_geometries(), _edge_arc_pos_at_x() (+17 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.05
Nodes (54): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+46 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.18
Nodes (4): buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "json"
Cohesion: 0.16
Nodes (4): attach_crossing_edges(), main(), parse_crossing_edges(), save_json()

### Community 12 - "types.ts"
Cohesion: 0.11
Nodes (28): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+20 more)

### Community 13 - "buildings.ts"
Cohesion: 0.08
Nodes (69): addC7Letters3D(), addC7PunchedWindow(), addC7RecessedCourtyard(), addC7TallBaseBay(), addC7YellowPlanterBed(), addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addHustMonumentSign() (+61 more)

### Community 14 - "run.py"
Cohesion: 0.21
Nodes (6): main(), PreviewHandler, web_server(), connection(), encoded_state(), validate_tls_durations()

### Community 15 - "build_network.py"
Cohesion: 0.14
Nodes (11): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), _patch_plain_network(), validate_routes(), write_config() (+3 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.11
Nodes (28): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, D3_PLANTER_D, hash2(), indexPolygons() (+20 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.22
Nodes (6): buildingsLayer, makeController(), mapData, mapPath, streetWorld, SIDEWALK_TOP_Y

### Community 19 - "RouteEngine"
Cohesion: 0.21
Nodes (5): _edge_sort_key(), is_core_focus_route(), RouteEngine, _chain_for_sign(), source_id_str()

### Community 22 - "_build_road_markings"
Cohesion: 0.18
Nodes (6): _build_road_markings(), emit_line(), rounded_xy(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.19
Nodes (9): BuildingNavData, CylinderCollider, StairRamp, WallSegment, computeTdnLeftSpawn(), indexPoly(), pointInRingXZ(), segmentIntersect2D() (+1 more)

### Community 27 - "streetWorld.ts"
Cohesion: 0.16
Nodes (17): SeatSpot, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, D3_PLANTER_GRASS_H, D3_PLANTER_W, DynamicCollisionResult (+9 more)

### Community 28 - "campusStructures.ts"
Cohesion: 0.15
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 29 - "TrafficScene"
Cohesion: 0.06
Nodes (20): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+12 more)

### Community 30 - ".set_tls"
Cohesion: 0.23
Nodes (3): select_adaptive_next_group(), validate_tls_mode(), validate_tls_phase()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.21
Nodes (15): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose, MOTO_GAP_CANDIDATES (+7 more)

### Community 34 - "startup.test.ts"
Cohesion: 0.31
Nodes (4): Startup, state, vehicle, State

### Community 35 - "DemandTests"
Cohesion: 0.24
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 36 - "scene.ts"
Cohesion: 0.23
Nodes (7): AgentPose, ChaosAgentState, ORIGIN, bodyPosition(), interpolateEntity(), car, Entity

### Community 37 - "desktop"
Cohesion: 0.19
Nodes (12): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+4 more)

### Community 38 - "RouteEngine"
Cohesion: 0.18
Nodes (6): atomic_write_json(), atomic_write_text(), atomic_write_xml(), main(), now_iso(), sha256_file()

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 41 - "route_compiler.py"
Cohesion: 0.19
Nodes (10): _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path(), _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir() (+2 more)

### Community 42 - "export_map"
Cohesion: 0.21
Nodes (8): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _shape_d3_parking_sidewalk(), _shape_tdn_gate_corners()

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 44 - "RoadSurfaceMask"
Cohesion: 0.22
Nodes (6): DClusterPlan, RoadSurfaceMask, ZebraStripe, IndexedPolygon, MapData, XY

### Community 47 - "web_server"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StreetController` connect `StreetController` to `.emitHud`, `scene.ts`, `.update`, `streetController.test.ts`, `StreetWorld`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `trafficLights.ts` to `agentModels.ts`, `streetController.ts`, `scene.ts`, `benches.ts`, `types.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `streetWorld.ts`, `campusStructures.ts`, `TrafficScene`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09343200740055504 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `DemandTests`, `desktop`, `simulation.py`, `run.py`, `.set_scenario`, `.set_tls`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._