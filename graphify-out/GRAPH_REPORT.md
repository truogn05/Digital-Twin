# Graph Report - digitalTwin  (2026-12-10)

## Corpus Check
- 49 files · ~203,227 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 23 file(s) not represented in the graph (top: .tex 13, (none) 4, .csv 4)
- WARNING: 23 of 109 files seen (21%) have no supported extractor and are missing from this graph entirely. It may look complete while representing only part of the codebase.

## Summary
- 1053 nodes · 2739 edges · 43 communities (36 shown, 7 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bc8b3b42`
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
- package.json
- .set_scenario
- types.ts
- buildings.ts
- run.py
- build_network.py
- is_campus_internal_crossing
- streetscape.ts
- XY
- test_simulation.py
- ._has_tdn_tls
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
- clamp
- scene.ts
- streetController.test.ts
- types.ts
- desktop
- .update
- route_compiler.py
- export_map
- make_handler
- web_server

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 46 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 30 edges
5. `buildDCorridorBuilding()` - 29 edges
6. `source_id()` - 27 edges
7. `renderAll()` - 25 edges
8. `export_map()` - 24 edges
9. `MapCameraController` - 24 edges
10. `NetworkCoverageTests` - 24 edges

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

## Communities (43 total, 7 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.08
Nodes (44): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+36 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "streetController.ts"
Cohesion: 0.29
Nodes (5): damp(), makeProfileGeometry(), PlayerAnimInput, PlayerAnimState, StreetPlayerAvatar

### Community 4 - "Simulation"
Cohesion: 0.18
Nodes (3): _is_campus_road(), Simulation, SumoIntegrationTests

### Community 5 - "simulation.py"
Cohesion: 0.13
Nodes (13): compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+5 more)

### Community 6 - "build_network.py"
Cohesion: 0.07
Nodes (23): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_tdn_gate_corner_geometries(), _edge_arc_pos_at_x(), _edge_base_way() (+15 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "package.json"
Cohesion: 0.14
Nodes (16): @types/three, typescript, vite, devDependencies, @types/three@^0.180.0, typescript@^5.9.2, vite@^7.1.7, name (+8 more)

### Community 12 - "types.ts"
Cohesion: 0.20
Nodes (16): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+8 more)

### Community 13 - "buildings.ts"
Cohesion: 0.07
Nodes (79): addC7Letters3D(), addC7PunchedWindow(), addC7RecessedCourtyard(), addC7TallBaseBay(), addC7YellowPlanterBed(), addClassroomCoreWindows(), addD5ToD7DiagonalStairLink(), addEnclosedSwitchbackStairwell() (+71 more)

### Community 14 - "run.py"
Cohesion: 0.12
Nodes (7): create_server(), main(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 15 - "build_network.py"
Cohesion: 0.19
Nodes (10): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes() (+2 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.13
Nodes (25): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, hash2(), indexPolygons(), isD3FrontSidewalkTree() (+17 more)

### Community 18 - "XY"
Cohesion: 0.22
Nodes (6): DClusterPlan, RoadSurfaceMask, ZebraStripe, IndexedPolygon, MapData, XY

### Community 19 - "test_simulation.py"
Cohesion: 0.19
Nodes (8): handle_command(), advance_demand(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode(), validate_tls_phase(), DemandTests

### Community 21 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "StreetWorld"
Cohesion: 0.22
Nodes (7): BuildingNavData, CylinderCollider, WallSegment, computeTdnLeftSpawn(), indexPoly(), pointInRingXZ(), StreetWorld

### Community 27 - "streetWorld.ts"
Cohesion: 0.12
Nodes (21): SeatSpot, StairRamp, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, D3_PLANTER_D, D3_PLANTER_GRASS_H, D3_PLANTER_W (+13 more)

### Community 28 - "campusStructures.ts"
Cohesion: 0.15
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 29 - "TrafficScene"
Cohesion: 0.07
Nodes (20): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+12 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "scene.ts"
Cohesion: 0.17
Nodes (18): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose, MOTO_GAP_CANDIDATES (+10 more)

### Community 34 - "streetController.test.ts"
Cohesion: 0.11
Nodes (15): three, dependencies, three@^0.180.0, origin, sampleBuildings, ChaosAgentState, ORIGIN, state (+7 more)

### Community 36 - "types.ts"
Cohesion: 0.16
Nodes (13): BuildingPart, FenceSpec, FenceStyle, GateSpec, GateStyle, RoadArrowKind, RoadArrowSpec, RoadMarkingLine (+5 more)

### Community 37 - "desktop"
Cohesion: 0.30
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 39 - ".update"
Cohesion: 0.28
Nodes (3): AgentPose, formatFloorLabel(), wrapAngleDiff()

### Community 41 - "route_compiler.py"
Cohesion: 0.06
Nodes (24): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), main() (+16 more)

### Community 42 - "export_map"
Cohesion: 0.19
Nodes (9): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), save_json(), _shape_d3_parking_sidewalk() (+1 more)

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "web_server"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StreetController` connect `StreetController` to `clamp`, `scene.ts`, `streetController.test.ts`, `streetController.ts`, `.update`, `StreetWorld`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `streetController.test.ts` to `scene.ts`, `agentModels.ts`, `streetController.ts`, `types.ts`, `trafficLights.ts`, `package.json`, `types.ts`, `buildings.ts`, `streetscape.ts`, `benches.ts`, `streetWorld.ts`, `campusStructures.ts`, `TrafficScene`?**
  _High betweenness centrality (0.034) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07662337662337662 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `desktop`, `simulation.py`, `.set_scenario`, `run.py`, `test_simulation.py`, `._has_tdn_tls`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._