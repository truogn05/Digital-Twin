# Graph Report - digitalTwin  (2026-12-02)

## Corpus Check
- 41 files · ~136,249 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 892 nodes · 2283 edges · 32 communities (31 shown, 1 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 95 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `18f0d522`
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
- run.py
- campusStructures.ts
- buildings.ts
- types.ts
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- NetBuildCompilerTests
- route_compiler.py
- RouteEngine
- simulation.py
- _build_road_markings
- export_map
- package.json
- compilerOptions
- RoadSurfaceMask
- time
- benches.ts
- make_handler
- _tune_tls_pedestrian_greens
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
9. `buildDCorridorBuilding()` - 20 edges
10. `XY` - 20 edges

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

## Communities (32 total, 1 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.07
Nodes (46): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+38 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "MapCameraController"
Cohesion: 0.07
Nodes (19): BuildingsLayerResult, CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode (+11 more)

### Community 4 - "Simulation"
Cohesion: 0.07
Nodes (16): advance_demand(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight(), scenario_route_weight() (+8 more)

### Community 5 - "desktop"
Cohesion: 0.33
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (34): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+26 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.13
Nodes (6): attach_crossing_edges(), buffer_lane(), lane_kind(), parse_crossing_edges(), surface_geometries(), SurfaceTests

### Community 10 - "markings.ts"
Cohesion: 0.17
Nodes (19): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+11 more)

### Community 11 - "run.py"
Cohesion: 0.13
Nodes (7): create_server(), main(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 12 - "campusStructures.ts"
Cohesion: 0.15
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 13 - "buildings.ts"
Cohesion: 0.11
Nodes (38): addClassroomCoreWindows(), addMultiFloorSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+30 more)

### Community 14 - "types.ts"
Cohesion: 0.13
Nodes (15): three, AgentPose, origin, sampleBuildings, state, vehicle, FenceSpec, FenceStyle (+7 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.11
Nodes (17): _append_synthetic_campus_ways(), _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_split_definitions(), build_visual_net(), convert() (+9 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (29): createBuildingSelectionFrame(), polygonShape(), buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), indexPolygons() (+21 more)

### Community 18 - "NetBuildCompilerTests"
Cohesion: 0.13
Nodes (3): _make_isolated_project(), NetBuildCompilerTests, NetBuildServerTests

### Community 19 - "route_compiler.py"
Cohesion: 0.16
Nodes (12): _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path(), _polyline_mid_and_dir() (+4 more)

### Community 20 - "RouteEngine"
Cohesion: 0.13
Nodes (9): atomic_write_json(), atomic_write_text(), atomic_write_xml(), is_core_focus_route(), main(), now_iso(), _point_to_polyline_dist_and_dir(), RouteEngine (+1 more)

### Community 21 - "simulation.py"
Cohesion: 0.13
Nodes (11): handle_command(), compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), select_adaptive_next_group(), _signed_way_id(), validate_scenario(), validate_sim_speed() (+3 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 23 - "export_map"
Cohesion: 0.18
Nodes (9): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), save_json(), load_ways() (+1 more)

### Community 24 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "time"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 28 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 29 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.12
Nodes (20): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+12 more)

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `run.py`, `simulation.py`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `types.ts` to `agentModels.ts`, `MapCameraController`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `package.json`, `benches.ts`?**
  _High betweenness centrality (0.035) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07330827067669173 - nodes in this community are weakly interconnected._
- **Why does `MapCameraController` connect `MapCameraController` to `streetscape.ts`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._