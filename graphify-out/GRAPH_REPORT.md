# Graph Report - digitalTwin  (2026-12-03)

## Corpus Check
- 45 files · ~148,663 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 994 nodes · 2571 edges · 46 communities (40 shown, 6 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 128 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `f028e37a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- camera.ts
- Simulation
- desktop
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- markings.ts
- server.py
- campusStructures.ts
- buildings.ts
- types.ts
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- simulation.py
- route_compiler.py
- RouteEngine
- simulation.py
- _build_road_markings
- export_map
- package.json
- compilerOptions
- RoadSurfaceMask
- StreetController
- benches.ts
- TrafficScene
- streetWorld.ts
- _tune_tls_pedestrian_greens
- MapCameraController
- chaosTraffic.ts
- .update
- agentsPreview.ts
- StreetWorld
- DemandTests
- .set_scenario
- streetController.test.ts
- StreetPlayerAvatar
- AgentRenderer
- Startup
- scripts
- PreviewHandler

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `StreetController` - 45 edges
3. `RouteEngine` - 33 edges
4. `TrafficScene` - 31 edges
5. `source_id()` - 27 edges
6. `renderAll()` - 25 edges
7. `MapCameraController` - 24 edges
8. `NetworkCoverageTests` - 24 edges
9. `buildDCorridorBuilding()` - 22 edges
10. `StreetWorld` - 22 edges

## Surprising Connections (you probably didn't know these)
- `DemandTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `IndexedPolygon` --references--> `XY`  [EXTRACTED]
  web/src/streetscape.ts → web/src/types.ts

## Import Cycles
- None detected.

## Communities (46 total, 6 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.09
Nodes (42): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+34 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.24
Nodes (20): AGENT_COLORS, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle(), buildPedestrian() (+12 more)

### Community 3 - "camera.ts"
Cohesion: 0.19
Nodes (12): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, MapCameraOptions (+4 more)

### Community 4 - "Simulation"
Cohesion: 0.19
Nodes (3): main(), Simulation, SumoIntegrationTests

### Community 5 - "desktop"
Cohesion: 0.30
Nodes (9): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand() (+1 more)

### Community 6 - "build_network.py"
Cohesion: 0.09
Nodes (21): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_sort_key(), is_core_focus_route() (+13 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (35): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+27 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.14
Nodes (5): attach_crossing_edges(), buffer_lane(), lane_kind(), surface_geometries(), SurfaceTests

### Community 10 - "markings.ts"
Cohesion: 0.18
Nodes (18): appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y (+10 more)

### Community 11 - "server.py"
Cohesion: 0.09
Nodes (16): create_server(), main(), make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json() (+8 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.15
Nodes (23): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+15 more)

### Community 13 - "buildings.ts"
Cohesion: 0.10
Nodes (44): addClassroomCoreWindows(), addMultiFloorSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+36 more)

### Community 14 - "types.ts"
Cohesion: 0.13
Nodes (15): state, vehicle, BuildingPart, FenceSpec, FenceStyle, GateStyle, RoadArrowKind, RoadArrowSpec (+7 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.16
Nodes (10): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes() (+2 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.12
Nodes (27): WorldBounds, buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), IndexedPolygon, indexPolygons() (+19 more)

### Community 18 - "simulation.py"
Cohesion: 0.13
Nodes (12): compute_spawn_throttle(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+4 more)

### Community 19 - "route_compiler.py"
Cohesion: 0.22
Nodes (6): _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path()

### Community 20 - "RouteEngine"
Cohesion: 0.07
Nodes (16): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _edge_sort_key(), is_core_focus_route(), main(), now_iso(), RouteEngine (+8 more)

### Community 21 - "simulation.py"
Cohesion: 0.14
Nodes (9): handle_command(), compute_tdn_approach_queues(), select_adaptive_next_group(), _signed_way_id(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode() (+1 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.10
Nodes (13): _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir(), _build_road_markings(), emit_line(), rounded_xy(), _edge_arc_pos_at_x(), _extract_linestrings(), _node_public_veh_legs() (+5 more)

### Community 23 - "export_map"
Cohesion: 0.24
Nodes (7): _build_campus_fences(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded()

### Community 24 - "package.json"
Cohesion: 0.17
Nodes (14): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+6 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "StreetController"
Cohesion: 0.11
Nodes (3): clamp(), formatFloorLabel(), StreetController

### Community 28 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 29 - "TrafficScene"
Cohesion: 0.16
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 30 - "streetWorld.ts"
Cohesion: 0.15
Nodes (18): SeatSpot, WalkablePoly, StreetControllerOptions, StreetPlayerSnapshot, wrapAngleDiff(), MEDIAN_TOP_Y, closestPointOnSegment2D(), DynamicCollisionResult (+10 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 32 - "MapCameraController"
Cohesion: 0.26
Nodes (3): intersectPanGroundPoint(), intersectRayWithPlaneY(), MapCameraController

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.11
Nodes (20): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+12 more)

### Community 35 - "agentsPreview.ts"
Cohesion: 0.14
Nodes (12): agents, camera, controls, incident, lanes, last, positions, renderer (+4 more)

### Community 36 - "StreetWorld"
Cohesion: 0.22
Nodes (8): BuildingNavData, CylinderCollider, StairRamp, WallSegment, computeTdnLeftSpawn(), indexPoly(), segmentIntersect2D(), StreetWorld

### Community 37 - "DemandTests"
Cohesion: 0.20
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 39 - "streetController.test.ts"
Cohesion: 0.22
Nodes (7): AgentPose, buildingsLayer, makeController(), mapData, mapPath, streetWorld, SIDEWALK_TOP_Y

### Community 40 - "StreetPlayerAvatar"
Cohesion: 0.31
Nodes (4): damp(), PlayerAnimInput, PlayerAnimState, StreetPlayerAvatar

### Community 41 - "AgentRenderer"
Cohesion: 0.39
Nodes (4): AgentRenderer, clamp(), hashSeed(), Kind

### Community 43 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, preview, test

## Knowledge Gaps
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `three` connect `package.json` to `agentModels.ts`, `agentsPreview.ts`, `camera.ts`, `streetController.test.ts`, `StreetPlayerAvatar`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `types.ts`, `streetscape.ts`, `benches.ts`, `streetWorld.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `StreetController` connect `StreetController` to `.update`, `StreetWorld`, `streetController.test.ts`, `StreetPlayerAvatar`, `streetscape.ts`, `TrafficScene`, `streetWorld.ts`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09343200740055504 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `DemandTests`, `desktop`, `.set_scenario`, `simulation.py`, `simulation.py`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._