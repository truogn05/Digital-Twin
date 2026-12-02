# Graph Report - digitalTwin  (2026-12-02)

## Corpus Check
- 41 files · ~118,539 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 860 nodes · 2193 edges · 36 communities (29 shown, 7 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 95 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `e9c06514`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- MapCameraController
- Simulation
- benches.ts
- build_network.py
- trafficLights.ts
- source_id
- export_map
- markings.ts
- run.py
- campusStructures.ts
- buildings.ts
- types.ts
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- chaosTraffic.ts
- test_net_build.py
- route_compiler.py
- simulation.py
- _build_road_markings
- .set_scenario
- package.json
- compilerOptions
- time
- .test_tls_controller_validation_queues_adaptive_and_command
- attach_crossing_edges
- _build_plaza_benches_and_dwell_points
- _tune_tls_pedestrian_greens
- RoadSurfaceMask
- build_way_id_map.py
- PreviewHandler
- TrafficScene

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `RouteEngine` - 33 edges
3. `source_id()` - 27 edges
4. `renderAll()` - 25 edges
5. `TrafficScene` - 24 edges
6. `NetworkCoverageTests` - 24 edges
7. `export_map()` - 22 edges
8. `MapCameraController` - 22 edges
9. `XY` - 20 edges
10. `DemandTests` - 19 edges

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

## Communities (36 total, 7 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.07
Nodes (45): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+37 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "MapCameraController"
Cohesion: 0.12
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 5 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.10
Nodes (26): appendVehicleHead(), appendVehicleHousing(), DIM_GREEN, DIM_RED, DIM_YELLOW, IDENTITY_QUAT, LensRecord, LIT_GREEN (+18 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "export_map"
Cohesion: 0.16
Nodes (10): buffer_lane(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), lane_kind() (+2 more)

### Community 10 - "markings.ts"
Cohesion: 0.15
Nodes (21): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+13 more)

### Community 11 - "run.py"
Cohesion: 0.12
Nodes (16): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+8 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.17
Nodes (20): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+12 more)

### Community 13 - "buildings.ts"
Cohesion: 0.16
Nodes (19): addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildSymbolicLibrary(), createBuildingBadge(), createBuildingSelectionFrame(), extrudeShape(), GeometryBuckets (+11 more)

### Community 14 - "types.ts"
Cohesion: 0.15
Nodes (14): three, origin, sampleBuildings, state, vehicle, FenceSpec, FenceStyle, GateSpec (+6 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.14
Nodes (13): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), _edge_arc_pos_at_x(), filtered_osm(), main(), _offset_lon_lat() (+5 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.11
Nodes (25): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), indexPolygons(), makeBox(), makeTransformedGeom() (+17 more)

### Community 18 - "chaosTraffic.ts"
Cohesion: 0.12
Nodes (23): AgentPose, ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId() (+15 more)

### Community 19 - "test_net_build.py"
Cohesion: 0.13
Nodes (11): create_server(), main(), make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json() (+3 more)

### Community 20 - "route_compiler.py"
Cohesion: 0.06
Nodes (24): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), main() (+16 more)

### Community 21 - "simulation.py"
Cohesion: 0.13
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 24 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "time"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 28 - ".test_tls_controller_validation_queues_adaptive_and_command"
Cohesion: 0.18
Nodes (5): compute_tdn_approach_queues(), select_adaptive_next_group(), _signed_way_id(), validate_tls_mode(), validate_tls_phase()

### Community 30 - "_build_plaza_benches_and_dwell_points"
Cohesion: 0.33
Nodes (5): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _sample_dwell_points()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 39 - "TrafficScene"
Cohesion: 0.16
Nodes (3): BuildingsLayerResult, TrafficScene, Footprint

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `run.py`, `.test_tls_controller_validation_queues_adaptive_and_command`, `simulation.py`, `.set_scenario`?**
  _High betweenness centrality (0.038) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `types.ts` to `agentModels.ts`, `MapCameraController`, `benches.ts`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `chaosTraffic.ts`, `package.json`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07474747474747474 - nodes in this community are weakly interconnected._
- **Why does `MapCameraController` connect `MapCameraController` to `chaosTraffic.ts`, `TrafficScene`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._