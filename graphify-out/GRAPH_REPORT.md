# Graph Report - digitalTwin  (2026-12-03)

## Corpus Check
- 45 files · ~155,243 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 1004 nodes · 2597 edges · 41 communities (34 shown, 7 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `90f4a434`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- TrafficScene
- Simulation
- markings.ts
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- simulation.py
- test_net_build.py
- campusStructures.ts
- buildings.ts
- RoadSurfaceMask
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- RouteEngine
- _build_road_markings
- compilerOptions
- run.py
- StreetController
- MapCameraController
- _tune_tls_pedestrian_greens
- .build_network_snapshot
- chaosTraffic.ts
- .set_scenario
- DemandTests
- desktop
- NetBuildCompilerTests
- XY
- benches.ts
- export_map
- make_handler
- ._has_tdn_tls
- math
- NetBuildServerTests
- check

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
10. `export_map()` - 23 edges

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

## Communities (41 total, 7 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.06
Nodes (56): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+48 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.08
Nodes (38): AGENT_COLORS, AgentPose, AgentRenderer, Anim, AnimState, ball(), box(), buildCar() (+30 more)

### Community 3 - "TrafficScene"
Cohesion: 0.12
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 4 - "Simulation"
Cohesion: 0.19
Nodes (3): main(), Simulation, SumoIntegrationTests

### Community 5 - "markings.ts"
Cohesion: 0.17
Nodes (18): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+10 more)

### Community 6 - "build_network.py"
Cohesion: 0.08
Nodes (22): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_arc_pos_at_x(), _edge_base_way(), _edge_sort_key() (+14 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.12
Nodes (6): attach_crossing_edges(), buffer_lane(), lane_kind(), parse_crossing_edges(), surface_geometries(), SurfaceTests

### Community 10 - "simulation.py"
Cohesion: 0.11
Nodes (14): compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight() (+6 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.07
Nodes (44): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+36 more)

### Community 13 - "buildings.ts"
Cohesion: 0.10
Nodes (48): addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+40 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.15
Nodes (13): web_server(), connection(), encoded_state(), _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm() (+5 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.13
Nodes (24): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), indexPolygons(), makeBox(), makeTransformedGeom() (+16 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.15
Nodes (8): ChaosAgentState, ORIGIN, buildingsLayer, mapData, mapPath, streetWorld, SIDEWALK_TOP_Y, MapData

### Community 19 - "route_compiler.py"
Cohesion: 0.18
Nodes (11): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+3 more)

### Community 20 - "RouteEngine"
Cohesion: 0.19
Nodes (4): is_core_focus_route(), main(), now_iso(), RouteEngine

### Community 22 - "_build_road_markings"
Cohesion: 0.13
Nodes (8): _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _extract_linestrings(), _node_public_veh_legs(), _offset_polyline(), _trim_linestring()

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "run.py"
Cohesion: 0.19
Nodes (7): handle_command(), PreviewHandler, validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode(), validate_tls_phase()

### Community 27 - "StreetController"
Cohesion: 0.05
Nodes (33): BuildingNavData, CylinderCollider, SeatSpot, StairRamp, WallSegment, clamp(), formatFloorLabel(), isEditableElement() (+25 more)

### Community 29 - "MapCameraController"
Cohesion: 0.11
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - ".build_network_snapshot"
Cohesion: 0.19
Nodes (7): _edge_sort_key(), _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir(), _chain_for_sign(), _safe_positions(), source_id_str(), _way_group()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.24
Nodes (13): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), MOTO_GAP_CANDIDATES, moveToward() (+5 more)

### Community 35 - "DemandTests"
Cohesion: 0.20
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 37 - "desktop"
Cohesion: 0.30
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 39 - "XY"
Cohesion: 0.17
Nodes (9): DClusterPlan, origin, sampleBuildings, ZebraStripe, bodyPosition(), interpolateEntity(), car, IndexedPolygon (+1 more)

### Community 40 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 42 - "export_map"
Cohesion: 0.27
Nodes (7): _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), _shape_d3_parking_sidewalk()

### Community 43 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 47 - "check"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

## Knowledge Gaps
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StreetController` connect `StreetController` to `streetscape.ts`, `streetController.test.ts`, `TrafficScene`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `campusStructures.ts` to `agentModels.ts`, `markings.ts`, `XY`, `benches.ts`, `trafficLights.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `StreetController`, `MapCameraController`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06308610400682012 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `.set_scenario`, `DemandTests`, `desktop`, `simulation.py`, `._has_tdn_tls`, `run.py`?**
  _High betweenness centrality (0.030) - this node is a cross-community bridge._