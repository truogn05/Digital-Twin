# Graph Report - digitalTwin  (2026-12-03)

## Corpus Check
- 45 files · ~153,383 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 1001 nodes · 2590 edges · 34 communities (31 shown, 3 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 129 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `948380d2`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.js
- main.ts
- agentModels.ts
- TrafficScene
- Simulation
- .update
- build_network.py
- trafficLights.ts
- source_id
- test_network.py
- markings.ts
- server.py
- campusStructures.ts
- buildings.ts
- RoadSurfaceMask
- xml_etree_elementtree
- is_campus_internal_crossing
- streetscape.ts
- streetController.test.ts
- route_compiler.py
- RouteEngine
- StreetPlayerAvatar
- _build_road_markings
- .activate
- package.json
- compilerOptions
- StreetController
- MapCameraController
- streetController.ts
- _tune_tls_pedestrian_greens
- chaosTraffic.ts
- StreetWorld
- scene.ts
- AgentRenderer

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
10. `StreetWorld` - 23 edges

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

## Communities (34 total, 3 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.06
Nodes (55): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+47 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.13
Nodes (30): AGENT_COLORS, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle(), buildPedestrian() (+22 more)

### Community 3 - "TrafficScene"
Cohesion: 0.16
Nodes (4): BuildingsLayerResult, TrafficScene, StreetHudState, Footprint

### Community 4 - "Simulation"
Cohesion: 0.05
Nodes (36): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), handle_command() (+28 more)

### Community 5 - ".update"
Cohesion: 0.18
Nodes (3): isEditableElement(), wrapAngleDiff(), pointInRingXZ()

### Community 6 - "build_network.py"
Cohesion: 0.10
Nodes (20): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_sort_key(), is_core_focus_route() (+12 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.09
Nodes (34): appendCantileverArm(), appendCornerVehiclePole(), appendPedHead(), appendVehicleHousing(), ARM2_QUAT, CornerVehiclePole, DIM_GREEN, DIM_RED (+26 more)

### Community 8 - "source_id"
Cohesion: 0.13
Nodes (4): check_coverage(), connected(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.11
Nodes (11): attach_crossing_edges(), buffer_lane(), _build_university_gates(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded() (+3 more)

### Community 10 - "markings.ts"
Cohesion: 0.15
Nodes (21): DClusterPlan, appendArrow(), appendDashedPolyline(), appendRibbonSegment(), buildCrosswalksMesh(), buildRoadMarkingsMesh(), buildStripesGeometry(), computeZebraStripes() (+13 more)

### Community 11 - "server.py"
Cohesion: 0.08
Nodes (18): create_server(), main(), make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json() (+10 more)

### Community 12 - "campusStructures.ts"
Cohesion: 0.14
Nodes (25): buildAccordionGate(), buildArchitecturalGate(), buildBoomBarrier(), buildFencesMesh(), buildGatesGroup(), buildGuardBooth(), buildHustMainGate(), buildOpenGateWing() (+17 more)

### Community 13 - "buildings.ts"
Cohesion: 0.09
Nodes (50): addClassroomCoreWindows(), addEnclosedSwitchbackStairwell(), addOuterFacadeByRole(), addSymbolicFloorSlices(), addWrapAround3SideSteps(), BADGE_NAMES, buildBuildingsLayer(), buildD35HollowGroundBuilding() (+42 more)

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.19
Nodes (10): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes() (+2 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.14
Nodes (12): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks() (+4 more)

### Community 17 - "streetscape.ts"
Cohesion: 0.14
Nodes (24): buildRaisedMediansGroup(), buildSidewalkDetailsGroup(), createMedianGrassMaterial(), createSidewalkMaterials(), hash2(), indexPolygons(), makeBox(), makeTransformedGeom() (+16 more)

### Community 18 - "streetController.test.ts"
Cohesion: 0.29
Nodes (6): buildingsLayer, mapData, mapPath, streetWorld, SIDEWALK_TOP_Y, computeTdnLeftSpawn()

### Community 19 - "route_compiler.py"
Cohesion: 0.15
Nodes (12): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+4 more)

### Community 20 - "RouteEngine"
Cohesion: 0.07
Nodes (12): _edge_sort_key(), is_core_focus_route(), main(), now_iso(), RouteEngine, _chain_for_sign(), _safe_positions(), source_id_str() (+4 more)

### Community 22 - "_build_road_markings"
Cohesion: 0.09
Nodes (13): _point_to_polyline_dist_and_dir(), _build_campus_fences(), _build_road_markings(), emit_line(), rounded_xy(), _edge_arc_pos_at_x(), _extract_linestrings(), _node_public_veh_legs() (+5 more)

### Community 24 - "package.json"
Cohesion: 0.07
Nodes (31): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+23 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 27 - "StreetController"
Cohesion: 0.13
Nodes (3): clamp(), formatFloorLabel(), StreetController

### Community 29 - "MapCameraController"
Cohesion: 0.11
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 30 - "streetController.ts"
Cohesion: 0.18
Nodes (15): SeatSpot, StreetControllerOptions, StreetPlayerSnapshot, PlayerAnimInput, PlayerAnimState, DynamicCollisionResult, GRAVITY, IndexedWorldPoly (+7 more)

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "chaosTraffic.ts"
Cohesion: 0.22
Nodes (14): ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose, MOTO_GAP_CANDIDATES (+6 more)

### Community 36 - "StreetWorld"
Cohesion: 0.24
Nodes (7): BuildingNavData, CylinderCollider, StairRamp, WallSegment, closestPointOnSegment2D(), indexPoly(), StreetWorld

### Community 39 - "scene.ts"
Cohesion: 0.15
Nodes (9): AgentPose, ChaosAgentState, ORIGIN, bodyPosition(), interpolateEntity(), car, SIDEWALK_BASE_Y, SIDEWALK_DEPTH (+1 more)

### Community 41 - "AgentRenderer"
Cohesion: 0.19
Nodes (5): AgentRenderer, clamp(), hashSeed(), TrafficLightLayer, Kind

## Knowledge Gaps
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `StreetController` connect `StreetController` to `TrafficScene`, `StreetWorld`, `.update`, `scene.ts`, `streetscape.ts`, `streetController.test.ts`, `.activate`, `streetController.ts`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `package.json` to `agentModels.ts`, `scene.ts`, `trafficLights.ts`, `markings.ts`, `campusStructures.ts`, `buildings.ts`, `streetscape.ts`, `streetController.test.ts`, `MapCameraController`, `streetController.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06321334503950835 - nodes in this community are weakly interconnected._
- **Why does `Simulation` connect `Simulation` to `server.py`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._