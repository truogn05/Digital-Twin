# Graph Report - digitalTwin  (2026-11-26)

## Corpus Check
- 37 files · ~104,257 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 3, .css 2)

## Summary
- 775 nodes · 2002 edges · 35 communities (29 shown, 6 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 94 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6be94bb5`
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
- three
- buildings.ts
- TrafficScene
- xml_etree_elementtree
- is_campus_internal_crossing
- simulation.py
- chaosTraffic.ts
- test_net_build.py
- route_compiler.py
- .set_scenario
- math
- types.ts
- package.json
- compilerOptions
- run.py
- time
- NetBuildCompilerTests
- sha256_file
- _tune_tls_pedestrian_greens
- RoadSurfaceMask
- make_handler
- NetBuildServerTests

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
- `moto_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `ped_weight()` --calls--> `scenario_route_weight()`  [EXTRACTED]
  tests/test_simulation.py → simulation.py
- `SumoIntegrationTests` --uses--> `Simulation`  [INFERRED]
  tests/test_simulation.py → simulation.py
- `make_handler()` --uses--> `RouteEngine`  [INFERRED]
  net-build/server.py → net-build/route_compiler.py

## Import Cycles
- None detected.

## Communities (35 total, 6 thin omitted)

### Community 0 - "app.js"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "main.ts"
Cohesion: 0.07
Nodes (48): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+40 more)

### Community 2 - "agentModels.ts"
Cohesion: 0.09
Nodes (35): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+27 more)

### Community 3 - "MapCameraController"
Cohesion: 0.11
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 4 - "Simulation"
Cohesion: 0.18
Nodes (3): _is_campus_road(), Simulation, SumoIntegrationTests

### Community 5 - "benches.ts"
Cohesion: 0.24
Nodes (10): BENCH_NOMINAL_LENGTH, BENCH_SEAT_HEIGHT, BENCH_SEAT_TOP_Y, buildBenchesMesh(), buildBenchGeometry(), paint(), PLAZA_GROUND_Y, roundBox() (+2 more)

### Community 6 - "build_network.py"
Cohesion: 0.11
Nodes (16): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+8 more)

### Community 7 - "trafficLights.ts"
Cohesion: 0.10
Nodes (26): appendVehicleHead(), appendVehicleHousing(), DIM_GREEN, DIM_RED, DIM_YELLOW, IDENTITY_QUAT, LensRecord, LIT_GREEN (+18 more)

### Community 8 - "source_id"
Cohesion: 0.12
Nodes (5): check_coverage(), connected(), _node_public_veh_legs(), source_id(), NetworkCoverageTests

### Community 9 - "test_network.py"
Cohesion: 0.14
Nodes (9): buffer_lane(), export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), lane_kind(), surface_geometries() (+1 more)

### Community 10 - "run.py"
Cohesion: 0.19
Nodes (9): handle_command(), advance_demand(), select_adaptive_next_group(), validate_scenario(), validate_sim_speed(), validate_tls_durations(), validate_tls_mode(), validate_tls_phase() (+1 more)

### Community 11 - "route_compiler.py"
Cohesion: 0.19
Nodes (3): main(), now_iso(), RouteEngine

### Community 12 - "three"
Cohesion: 0.19
Nodes (5): three, origin, sampleBuildings, ChaosAgentState, ORIGIN

### Community 13 - "buildings.ts"
Cohesion: 0.16
Nodes (19): addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildSymbolicLibrary(), createBuildingBadge(), createBuildingSelectionFrame(), extrudeShape(), GeometryBuckets (+11 more)

### Community 14 - "TrafficScene"
Cohesion: 0.17
Nodes (3): BuildingsLayerResult, TrafficScene, Footprint

### Community 15 - "xml_etree_elementtree"
Cohesion: 0.19
Nodes (10): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), main(), _patch_plain_network(), validate_routes() (+2 more)

### Community 16 - "is_campus_internal_crossing"
Cohesion: 0.12
Nodes (13): attach_crossing_edges(), _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), parse_crossing_edges(), _parse_sim_signalized_crossings() (+5 more)

### Community 17 - "simulation.py"
Cohesion: 0.12
Nodes (13): compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), _infer_flow_dir(), _infer_focus(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight() (+5 more)

### Community 18 - "chaosTraffic.ts"
Cohesion: 0.15
Nodes (20): AgentPose, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), InternalPose (+12 more)

### Community 20 - "route_compiler.py"
Cohesion: 0.15
Nodes (14): _build_pedestrian_graph(), _edge_sort_key(), _ensure_sumo_tools(), is_core_focus_route(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+6 more)

### Community 22 - "math"
Cohesion: 0.16
Nodes (9): _bench_footprint(), _bench_seat_points(), _build_plaza_benches_and_dwell_points(), add_bench(), _edge_arc_pos_at_x(), _offset_lon_lat(), _sample_dwell_points(), load_ways() (+1 more)

### Community 23 - "types.ts"
Cohesion: 0.27
Nodes (11): buildCrosswalksMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y, makeStripe(), ZEBRA_STRIPE_GAP, ZEBRA_STRIPE_WIDTH, ZebraStripe (+3 more)

### Community 24 - "package.json"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 25 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "run.py"
Cohesion: 0.13
Nodes (14): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), main() (+6 more)

### Community 27 - "time"
Cohesion: 0.53
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 30 - "sha256_file"
Cohesion: 0.43
Nodes (4): atomic_write_json(), atomic_write_text(), atomic_write_xml(), sha256_file()

### Community 31 - "_tune_tls_pedestrian_greens"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "make_handler"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

## Knowledge Gaps
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Simulation` to `run.py`, `simulation.py`, `.set_scenario`, `run.py`, `.set_tls`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `three` to `agentModels.ts`, `MapCameraController`, `benches.ts`, `trafficLights.ts`, `buildings.ts`, `chaosTraffic.ts`, `types.ts`, `package.json`?**
  _High betweenness centrality (0.028) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `main.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06949152542372881 - nodes in this community are weakly interconnected._
- **Why does `RouteEngine` connect `route_compiler.py` to `make_handler`, `NetBuildServerTests`, `test_net_build.py`, `route_compiler.py`, `NetBuildCompilerTests`, `sha256_file`?**
  _High betweenness centrality (0.018) - this node is a cross-community bridge._