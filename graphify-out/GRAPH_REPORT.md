# Graph Report - digitalTwin  (2026-11-24)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 748 nodes · 1936 edges · 38 communities (30 shown, 8 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 94 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `84ccec29`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 35
- Community 36
- Community 37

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

## Communities (38 total, 8 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.12
Nodes (64): api(), applyLayerVisibility(), applyView(), cancelDraft(), commitArrowDraft(), commitBuildDraft(), confirmApply(), createSingleRoadRoute() (+56 more)

### Community 1 - "Community 1"
Cohesion: 0.09
Nodes (44): ARCHETYPE_LABELS, connect(), currentEntity(), el(), format, initMap(), isSocketCompatible(), kinds (+36 more)

### Community 2 - "Community 2"
Cohesion: 0.09
Nodes (32): AGENT_COLORS, AgentRenderer, Anim, AnimState, ball(), box(), buildCar(), buildMotorcycle() (+24 more)

### Community 3 - "Community 3"
Cohesion: 0.12
Nodes (16): CameraLimits, CameraPose, clamp(), computeGroundPanPose(), computePolarAngle(), DEFAULT_CAMERA_LIMITS, DragMode, intersectPanGroundPoint() (+8 more)

### Community 4 - "Community 4"
Cohesion: 0.17
Nodes (4): main(), _is_campus_road(), Simulation, SumoIntegrationTests

### Community 5 - "Community 5"
Cohesion: 0.14
Nodes (12): handle_command(), compute_spawn_throttle(), compute_tdn_approach_queues(), _crowd_scale(), select_adaptive_next_group(), _signed_way_id(), validate_scenario(), validate_seed() (+4 more)

### Community 6 - "Community 6"
Cohesion: 0.11
Nodes (15): _build_pedestrian_graph(), _edge_base_way(), _edge_sort_key(), is_core_focus_route(), _is_excluded_routing_crossing(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct() (+7 more)

### Community 7 - "Community 7"
Cohesion: 0.10
Nodes (25): appendVehicleHead(), appendVehicleHousing(), DIM_GREEN, DIM_RED, DIM_YELLOW, IDENTITY_QUAT, LensRecord, LIT_GREEN (+17 more)

### Community 8 - "Community 8"
Cohesion: 0.12
Nodes (5): check_coverage(), connected(), _node_public_veh_legs(), source_id(), NetworkCoverageTests

### Community 9 - "Community 9"
Cohesion: 0.13
Nodes (6): attach_crossing_edges(), buffer_lane(), lane_kind(), parse_crossing_edges(), surface_geometries(), SurfaceTests

### Community 10 - "Community 10"
Cohesion: 0.14
Nodes (12): atomic_write_json(), atomic_write_text(), _build_pedestrian_graph(), _ensure_sumo_tools(), _ped_edge_was(), _ped_enter_cost(), _ped_reconstruct(), _ped_via_path() (+4 more)

### Community 11 - "Community 11"
Cohesion: 0.21
Nodes (4): atomic_write_xml(), main(), now_iso(), RouteEngine

### Community 12 - "Community 12"
Cohesion: 0.17
Nodes (13): AgentPose, InternalPose, bodyPosition(), interpolateEntity(), car, state, vehicle, BuildingPart (+5 more)

### Community 13 - "Community 13"
Cohesion: 0.15
Nodes (21): three, addSymbolicFloorSlices(), BADGE_NAMES, buildBuildingsLayer(), buildSymbolicLibrary(), createBuildingBadge(), createBuildingSelectionFrame(), extrudeShape() (+13 more)

### Community 14 - "Community 14"
Cohesion: 0.16
Nodes (3): BuildingsLayerResult, TrafficScene, Footprint

### Community 15 - "Community 15"
Cohesion: 0.19
Nodes (9): _append_synthetic_campus_ways(), _build_split_definitions(), build_visual_net(), convert(), filtered_osm(), _patch_plain_network(), validate_routes(), write_config() (+1 more)

### Community 16 - "Community 16"
Cohesion: 0.16
Nodes (11): _build_signal_assemblies(), _compute_tdn_crosswalk_targets(), _crossing_node_id(), _edge_crossing_targets(), is_campus_internal_crossing(), _parse_sim_signalized_crossings(), _select_visual_crosswalks(), _shape_direction_and_mid() (+3 more)

### Community 17 - "Community 17"
Cohesion: 0.12
Nodes (18): @types/three, typescript, vite, dependencies, three@^0.180.0, devDependencies, @types/three@^0.180.0, typescript@^5.9.2 (+10 more)

### Community 18 - "Community 18"
Cohesion: 0.20
Nodes (11): ChaosAgentState, ChaosOptions, ChaoticPose, clamp(), computeChaoticPoses(), getRiderTraits(), hashId(), moveToward() (+3 more)

### Community 20 - "Community 20"
Cohesion: 0.19
Nodes (8): _edge_sort_key(), is_core_focus_route(), _point_to_polyline_dist_and_dir(), _polyline_mid_and_dir(), _chain_for_sign(), _safe_positions(), source_id_str(), _way_group()

### Community 22 - "Community 22"
Cohesion: 0.19
Nodes (5): _edge_arc_pos_at_x(), _offset_lon_lat(), _sample_dwell_points(), load_ways(), utm_forward()

### Community 23 - "Community 23"
Cohesion: 0.29
Nodes (10): buildCrosswalksMesh(), buildStripesGeometry(), computeZebraStripes(), CROSSWALK_Y, makeStripe(), ZEBRA_STRIPE_GAP, ZEBRA_STRIPE_WIDTH, ZebraStripe (+2 more)

### Community 24 - "Community 24"
Cohesion: 0.20
Nodes (3): advance_demand(), select_dwell_entities(), DemandTests

### Community 25 - "Community 25"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, lib, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 26 - "Community 26"
Cohesion: 0.25
Nodes (9): _infer_flow_dir(), _infer_focus(), _is_tdn_intersection_route(), _moto_route_weight(), _ped_route_weight(), scenario_route_weight(), _way_id(), moto_weight() (+1 more)

### Community 27 - "Community 27"
Cohesion: 0.24
Nodes (5): check(), observe_departures(), receive(), send(), until()

### Community 29 - "Community 29"
Cohesion: 0.33
Nodes (8): desktop(), action(), choose_scenario(), choose_speed(), demand(), refresh(), tick(), validate_demand()

### Community 30 - "Community 30"
Cohesion: 0.42
Nodes (7): export_map(), classify_hust_archetype(), enrich_building(), polygons(), rounded(), main(), save_json()

### Community 31 - "Community 31"
Cohesion: 0.36
Nodes (6): _tune_tls_pedestrian_greens(), _apply_arm(), _apply_right_on_red(), _arm_minor_links(), _dual_arm(), _single_arm()

### Community 33 - "Community 33"
Cohesion: 0.43
Nodes (6): make_handler(), do_GET(), do_POST(), _read_json(), _send_bytes(), _send_json()

## Knowledge Gaps
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Simulation` connect `Community 4` to `Community 34`, `Community 5`, `Community 21`, `Community 24`, `Community 26`?**
  _High betweenness centrality (0.048) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Simulation` (e.g. with `DemandTests` and `SumoIntegrationTests`) actually correct?**
  _`Simulation` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.12074592074592075 - nodes in this community are weakly interconnected._
- **Why does `three` connect `Community 13` to `Community 2`, `Community 3`, `Community 7`, `Community 12`, `Community 17`, `Community 23`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `RouteEngine` (e.g. with `make_handler()` and `NetBuildCompilerTests`) actually correct?**
  _`RouteEngine` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.0858843537414966 - nodes in this community are weakly interconnected._
- **Why does `RouteEngine` connect `Community 11` to `Community 33`, `Community 35`, `Community 10`, `Community 19`, `Community 20`, `Community 28`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._