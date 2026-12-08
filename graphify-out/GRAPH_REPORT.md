# Graph Report - digitalTwin  (2026-12-03)

## Corpus Check
- 47 files · ~162,800 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 15 file(s) not represented in the graph (top: .tex 7, (none) 4, .csv 2)

## Summary
- 1017 nodes · 2618 edges · 34 communities (32 shown, 2 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `55d81dfe`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- streetWorld.ts
- Simulation
- markings.ts
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- camera.ts
- run.py
- campusStructures.ts
- buildings.ts
- RoadSurfaceMask
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- RouteEngine
- package.json
- math
- MapCameraController
- compilerOptions
- StreetController
- TrafficScene
- _tune_tls_pedestrian_greens
- chaosTraffic.ts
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
7. `export_map()` - 24 edges
8. `MapCameraController` - 24 edges
9. `NetworkCoverageTests` - 24 edges
10. `buildDCorridorBuilding()` - 24 edges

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

## Communities (34 total, 2 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.06
Nodes (56): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+48 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (36): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+28 more)

### Community 3 - "streetWorld.ts"
Cohesion: 0.12
Nodes (23): BuildingNavData, SeatSpot, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimState, D3_PLANTER_D, D3_PLANTER_GRASS_H (+15 more)

### Community 4 - "Simulation"
Cohesion: 0.05
Nodes (36): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+28 more)

### Community 5 - "markings.ts"
Cohesion: 0.17
Nodes (18): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+10 more)

### Community 6 - "build_network.py"
Cohesion: 0.10
Nodes (17): _append_synthetic_campus_ways(), _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _offset_lon_lat(), _ped_edge_was() (+9 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (34): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+26 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "camera.ts"
Cohesion: 0.18
Nodes (13): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, MapCameraOptions (+5 more)

### Community 11 - "run.py"
Cohesion: 0.11
Nodes (7): create_server(), main(), main(), PreviewHandler, web_server(), connection(), encoded_state()

### Community 12 - "campusStructures.ts"
Cohesion: 0.14
Nodes (25): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+17 more)

### Community 13 - "buildings.ts"
Cohesion: 0.10
Nodes (47): addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+39 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.21
Nodes (9): _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes(), write_config() (+1 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (29): DClusterPlan, ZebraStripe, buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), D3_PLANTER_CURB_H, hash2() (+21 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.13
Nodes (12): three, AgentPose, origin, sampleBuildings, ChaosAgentState, ORIGIN, buildingsLayer, mapData (+4 more)

### Community 19 - "route_compiler.py"
Cohesion: 0.20
Nodes (10): atomic_write_json(), atomic_write_text(), _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+2 more)

### Community 20 - "RouteEngine"
Cohesion: 0.07
Nodes (13): atomic_write_xml(), _edge_sort_key(), is_core_focus_route(), main(), now_iso(), RouteEngine, _chain_for_sign(), _safe_positions() (+5 more)

### Community 21 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 22 - "math"
Cohesion: 0.07
Nodes (19): _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir(), _bench_footprint(), _bench_seat_points(), _build_campus_fences(), _build_plaza_benches_and_dwell_points(), add_bench(), _build_road_markings() (+11 more)

### Community 23 - "MapCameraController"
Cohesion: 0.24
Nodes (3): intersectPanGroundPoint(), intersectRayWithPlaneY(), MapCameraController

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "StreetController"
Cohesion: 0.06
Nodes (15): CylinderCollider, StairRamp, WallSegment, clamp(), formatFloorLabel(), isEditableElement(), StreetController, makeController() (+7 more)

### Community 29 - "TrafficScene"
Cohesion: 0.13
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.14
Nodes (18): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose, MOTO_GAP_CANDIDATES (+10 more)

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
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `streetController.test.ts` to `agentModels.ts`, `streetWorld.ts`, `markings.ts`, `trafficLights.ts`, `benches.ts`, `camera.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `package.json`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `streetscape.ts`, `streetController.test.ts`, `streetWorld.ts`, `TrafficScene`?**
  _High betweenness centrality (0.026) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.060455486542443065 - nodes in this community are weakly interconnected._
- **Why does `TrafficScene` connect `TrafficScene` to `main.ts`, `chaosTraffic.ts`, `trafficLights.ts`, `camera.ts`, `RoadSurfaceMask`, `streetscape.ts`, `streetController.test.ts`, `MapCameraController`, `StreetController`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._