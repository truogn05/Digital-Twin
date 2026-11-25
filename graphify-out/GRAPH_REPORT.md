# Graph Report - digitalTwin  (2026-11-25)

## Corpus Check
- 37 files · ~101,801 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 773 nodes · 1998 edges · 35 communities (27 shown, 8 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 94 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ca890a43`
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
- test_network.py
- run.py
- route_compiler.py
- scene.ts
- buildings.ts
- TrafficScene
- xml_etree_elementtree
- is_campus_internal_crossing
- simulation.py
- chaosTraffic.ts
- test_net_build.py
- route_compiler.py
- .set_scenario
- build_way_id_map.py
- types.ts
- DemandTests
- compilerOptions
- desktop
- time
- NetBuildCompilerTests
- PreviewHandler
- _tune_tls_pedestrian_greens
- RoadSurfaceMask
- make_handler
- NetBuildServerTests
- startup.test.ts

## God Nodes (most connected - your core abstractions)
1. `Simulation` - 62 edges
2. `RouteEngine` - 33 edges
3. `source_id()` - 27 edges
4. `renderAll()` - 25 edges
5. `TrafficScene` - 24 edges
6. `NetworkCoverageTests` - 24 edges
7. `MapCameraController` - 22 edges
8. `DemandTests` - 19 edges
9. `export_map()` - 19 edges
10. `renderWayInspector()` - 17 edges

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

## Communities (35 total, 8 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.09
Nodes (44): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+36 more)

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
Cohesion: 0.09
Nodes (22): _bench_footprint(), _bench_seat_points(), _build_pedestrian_graph(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_base_way(), _edge_crossing_targets(), _edge_sort_key() (+14 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.06
Nodes (42): three, @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0 (+34 more)

### Community 8 - "source_id"
Cohesion: 0.11
Nodes (5): check_coverage(), connected(), _node_public_veh_legs(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.12
Nodes (10): attach_crossing_edges(), buffer_lane(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), lane_kind() (+2 more)

### Community 10 - "run.py"
Cohesion: 0.21
Nodes (10): handle_command(), main(), select_adaptive_next_group(), validate_demand(), validate_scenario(), validate_seed(), validate_sim_speed(), validate_tls_durations() (+2 more)

### Community 11 - "route_compiler.py"
Cohesion: 0.15
Nodes (5): main(), now_iso(), _point_to_polyline_dist_and_dir(), RouteEngine, _safe_positions()

### Community 12 - "scene.ts"
Cohesion: 0.28
Nodes (5): AgentPose, bodyPosition(), interpolateEntity(), car, Entity

### Community 13 - "buildings.ts"
Cohesion: 0.14
Nodes (21): addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildSymbolicLibrary(), createBuildingBadge(), createBuildingSelectionFrame(), extrudeShape(), GeometryBuckets (+13 more)

### Community 14 - "TrafficScene"
Cohesion: 0.13
Nodes (5): BuildingsLayerResult, TrafficScene, resolveVehicleAspect(), TrafficLightLayer, Footprint

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.12
Nodes (15): web_server(), connection(), encoded_state(), _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), _edge_arc_pos_at_x() (+7 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.18
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "simulation.py"
Cohesion: 0.13
Nodes (12): compute_tdn_approach_queues(), _infer_flow_dir(), _infer_focus(), _is_campus_road(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight(), scenario_route_weight() (+4 more)

### Community 18 - "chaosTraffic.ts"
Cohesion: 0.15
Nodes (15): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+7 more)

### Community 20 - "route_compiler.py"
Cohesion: 0.15
Nodes (16): atomic_write_json(), atomic_write_text(), atomic_write_xml(), _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), _ped_edge_was() (+8 more)

### Community 23 - "types.ts"
Cohesion: 0.23
Nodes (12): buildCrosswalksMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y, makeStripe(), ZEBRA_STRIPE_GAP, ZEBRA_STRIPE_WIDTH, ZebraStripe (+4 more)

### Community 24 - "DemandTests"
Cohesion: 0.15
Nodes (4): advance_demand(), compute_spawn_throttle(), _crowd_scale(), DemandTests

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "desktop"
Cohesion: 0.43
Nodes (7): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick()

### Community 27 - "time"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

### Community 36 - "startup.test.ts"
Cohesion: 0.31
Nodes (4): Startup, state, vehicle, State

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `DemandTests`, `simulation.py`, `run.py`, `.set_scenario`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `trafficLights.ts` to `agentModels.ts`, `MapCameraController`, `benches.ts`, `scene.ts`, `buildings.ts`, `types.ts`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0858843537414966 - nodes in this community are weakly interconnected._
- **Why does `RouteEngine` connect `route_compiler.py` to `make_handler`, `NetBuildServerTests`, `test_net_build.py`, `route_compiler.py`, `NetBuildCompilerTests`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._