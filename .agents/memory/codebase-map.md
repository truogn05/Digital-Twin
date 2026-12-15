# Bản Đồ Mã Nguồn & Định Tuyến Sửa Đổi (`codebase-map.md`)

> Tài liệu tham chiếu chi tiết giúp AI Agent **nhảy thẳng đến đúng file, đúng hàm và đúng khoảng dòng** thay vì đọc toàn bộ dự án.
> Cập nhật khi thêm/xóa file hoặc di chuyển hàm lớn. Khi cần truy vết quan hệ caller/callee sâu hơn, dùng skill `graphify`.

---

## 1. Bảng Định Tuyến Theo Tính Năng / Yêu Cầu

| Bạn cần sửa gì? | File chính | Hàm / Class / Vùng dòng mục tiêu | File phụ thuộc cần kiểm tra |
| :--- | :--- | :--- | :--- |
| **Thêm/sửa đường OSM, giới hạn vùng cắt, đường giả lập nội khu** | `scripts/build_network.py` | Hằng số `CLIPS`..`CAMPUS_YELLOW_WAYS` (L31-L145), `_append_synthetic_campus_ways` (L200-L238), `filtered_osm` (L241-L375) | `sumo/pilot.*`, `web/public/map.json`, `scripts/build_way_id_map.py` |
| **Sửa số làn, quyền cấm ô tô vào trường, chia đoạn midblock, cầu dải phân cách** | `scripts/build_network.py` | `_build_split_definitions` (L393-L464), `_patch_plain_network` (L467-L865), `convert` (L1064-L1108) | `tests/test_network.py` |
| **Chỉnh chu kỳ đèn gốc trong mạng SUMO** | `scripts/build_network.py` | `_tune_tls_pedestrian_greens` (L868-L1061) | `simulation.py` (`_init_tls_controller`, `_apply_fixed_tls_logic`) |
| **Tạo / lọc / kiểm định bộ route xe máy, ô tô, người đi bộ** | `scripts/build_network.py` | `_build_pedestrian_graph`..`_ped_via_path` (L1219-L1430), `route_pools` (L1452-L2217), `check_coverage` (L2220-L2289), `validate_routes` (L2292-L2322) | `sumo/pilot.routes.json`, `simulation.py`, `net-build/` |
| **Cấu hình SUMO Sublane SL2015, `vType` xe máy/ô tô/người đi bộ, `pilot.sumocfg`** | `scripts/build_network.py` | `write_config` (L1119-1195) | `sumo/pilot.sumocfg`, `sumo/pilot.types.rou.xml`, `simulation.py` |
| **Mặt đường 3D, vỉa hè, bo góc cổng TĐN, vạch qua đường, cột đèn 3D, ghế đá `benches` & `dwellPoints`, xuất `map.json`** | `scripts/build_network.py` | `_build_tdn_gate_corner_geometries` / `_shape_tdn_gate_corners` (L2428-2467), `_shape_d3_parking_sidewalk` (L2470-2514), `surface_geometries` (L2517-2544), `_tuck_tdn_crosswalk_shape` (L2618-2633), `_select_visual_crosswalks` (L2636-2735), `_build_signal_assemblies` (L2738-2856), `build_visual_net` (L2859-2937), `export_map` (L3525-3875) | `tests/test_surfaces.py`, `web/src/scene.ts`, `web/src/benches.ts`, `web/src/markings.ts`, `web/src/trafficLights.ts` |
| **Kịch bản thời điểm (`normal`/`morning`/`noon`/`afternoon`) & tỉ lệ phân bổ route** | `simulation.py` | `SCENARIOS` (L33-L54), `_moto_route_weight` (L422-L519), `_ped_route_weight` (L522-L607), `scenario_route_weight` (L622-L638), `_transition_blend` (L644-L660) | `web/src/scenarios.ts`, `tests/test_simulation.py`, `web/src/scenarios.test.ts` |
| **Điều tiết phát sinh xe khi đông (spawn throttle) & xử lý va chạm/tắc nội khu** | `simulation.py` | `_crowd_scale` (L137-L142), `compute_spawn_throttle` (L145-L185), `_update_corridor_congestion` (L1371-L1394), `_release_paused_pedestrians` (L1396-L1404), `_resolve_campus_collisions` (L1406-L1460) | `tests/test_simulation.py` |
| **Điều khiển đèn giao thông ngã tư TĐN (tự động / thông minh / thủ công)** | `simulation.py` | `validate_tls_*` (L218-L245), `compute_tdn_approach_queues` (L248-L274), `select_adaptive_next_group` (L277-L314), `Simulation._init_tls_controller`..`_tls_snapshot` (L1062-L1324) | `run.py` (`handle_command`), `web/src/main.ts` (`renderTrafficLightUi`), `web/src/types.ts` |
| **Vòng lặp bước mô phỏng TraCI, người ngồi tĩnh `dwell`, snapshot WebSocket** | `simulation.py` | `select_dwell_entities` (L329-L353), `Simulation.start` (L789-L865), `Simulation.step` (L1462-L1607), `Simulation.snapshot` (L1609-L1636), `Simulation.close` (L1638-L1671) | `run.py`, `web/src/types.ts` |
| **Lệnh CLI, HTTP server phục vụ `web/dist`, WebSocket command handler, Tkinter GUI** | `run.py` | `PreviewHandler` (L41-L45), `desktop` (L48-L198), `handle_command` (L201-L275), `web_server` (L278-L354), `main` (L357-L392) | `tests/check_web.py`, `web/src/main.ts` |
| **Giao diện web (Sidebar, nút bấm, form lưu lượng, bảng điều khiển đèn TĐN, WS client)** | `web/src/main.ts`, `web/src/style.css` | Template HTML (L14-L138), `renderTrafficLightUi` (L180-L232), `refreshControls` (L266-L311), `renderState` (L337-L390), `connect` (L391-L526), `initMap` (L597-L665) | `web/src/types.ts`, `web/src/scenarios.ts`, `web/src/startup.ts` |
| **Cảnh 3D Three.js, vẽ mặt đường/nền, gọi renderer traffic & chọn tòa nhà** | `web/src/scene.ts` | `TrafficScene`: `load` (L170-L346), `focus` (L347-L355), `update` (L373-L395), `poses` (L402-L412), `drawTraffic` (L413-L437) | `web/src/spatial.ts`, `web/src/agentModels.ts`, `web/src/chaosTraffic.ts` |
| **Model 3D xe máy / ô tô / người liền khối & tư thế ngồi ghế đá** | `web/src/agentModels.ts`, `web/src/benches.ts` | `buildSeamlessTorsoHead` (L131-172), `buildPedestrian` (L189-243), `buildMotorcycle` (L245-296), `buildCar` (L298-329), `AgentRenderer` (L341-512); `buildBenchesMesh` (`benches.ts`) | `web/src/agentModels.test.ts`, `web/src/agentsPreview.ts`, `web/src/scene.ts` |
| **Tòa nhà 3D, C1 & Quảng trường C1, Thư viện Tạ Quang Bửu, cụm nhà D (D3/D3-5/D5/D7/D9, cầu thang chéo D5–D7, cầu nối mở & sảnh thang D7–D9) & cụm C gần C1 (C3–C10 + trục nối), tòa C7, nhãn & khung chọn** | `web/src/buildings.ts` | `buildC1AdminBuilding`, `createC1BreezeLatticeMesh`, `createC1HustCrestMesh`, `createC1VietnamFlagMesh`, `buildSymbolicLibrary`, `expandDClusterStairBays`, `createCanteenSignMesh`, `addEnclosedSwitchbackStairwell`, `addD5ToD7DiagonalStairLink`, `addD7SwEntranceAndStair`, `addD7ToD9OpenConnector`, `notchD5UpperSlab`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`, `isCClusterSpineConnector`, `addC7YellowPlanterBed`, `addC7RecessedCourtyard`, `buildC7ModernBuilding`, `buildBuildingsLayer` | `web/src/buildings.test.ts`, `web/src/scene.ts`, `web/src/streetWorld.ts` |
| **Điều khiển Camera 3D (pan, orbit, zoom, giới hạn biên, bật/tắt cho Street Mode)** | `web/src/camera.ts` | `computeGroundPanPose` (L91-L112), `orbitPoseAroundPivot` (L191-L201), `zoomPoseTowardPoint` (L202-L242), `MapCameraController` (`setEnabled`, `getPose`, L257-L625) | `web/src/camera.test.ts`, `web/src/scene.ts` |
| **Chế độ đường phố góc nhìn thứ 3 (nhân vật đồng phục thể dục HUST liền khối ~1,64m khớp SUMO, WASD+Chuột, Shift/F chạy nhanh, E ngồi ghế đá/bậc thềm, leo tầng, nhảy, va chạm tường & SUMO)** | `web/src/streetController.ts`, `web/src/streetWorld.ts`, `web/src/streetPlayerModel.ts` | `StreetController` (`update`, `pressJump`, `pressSit`, `resetToSpawn`, `updateCamera`), `StreetWorld` (`PLAYER_HEIGHT=1.66`, `computeTdnLeftSpawn`, `sampleSupport`, `resolveStaticCollisions`, `resolveDynamicCollisions`, `findNearestSeat`, `resolveCameraDistance`), `StreetPlayerAvatar` (`bodyRoot`, `update`) | `web/src/streetController.test.ts`, `web/src/buildings.ts` (`navData`), `web/src/scene.ts`, `web/src/main.ts` |
| **Tư duy đi vào chỗ trống (gap-seeking), chống chồng hình 2D & chuyển động tự nhiên 3D** | `web/src/chaosTraffic.ts` | `RoadSurfaceMask` (L34-L216), `computeChaoticPoses` (L330-L1085) | `web/src/chaosTraffic.test.ts`, `web/src/scene.ts` |
| **Cột đèn giao thông 3D & trạng thái màu đèn** | `web/src/trafficLights.ts` | `pairCornerVehiclePoles` (L34-L74), `resolveVehicleAspect` (L104-L117), `resolvePedAspect` (L122-L128), `appendCantileverArm` (L255-L300), `appendCornerVehiclePole` (L302-L369), `appendPedHead` (L371-L465), `TrafficLightLayer` (L472-L622) | `web/src/trafficLights.test.ts`, `scripts/build_network.py` (`_build_signal_assemblies`) |
| **Vạch kẻ đường & qua đường (QCVN 41:2019 + Zebra 3D)** | `web/src/markings.ts` | `computeZebraStripes` (L50-L98), `buildCrosswalksMesh` (L137-L163), `buildRoadMarkingsMesh` (L312-L380) | `web/src/markings.test.ts`, `web/src/campusStructures.test.ts`, `scripts/build_network.py` (`_build_road_markings`) |
| **Hàng rào khuôn viên, dải phân cách, Cổng trường & Nhà xe D3–D5 3D** | `web/src/campusStructures.ts` | `buildFencesMesh` (L32-L137), `buildParkingCanopyGate` (L414-L607), `buildTranDaiNghiaGate` (L930-L1063), `buildGatesGroup` (L1068-L1090) | `web/src/campusStructures.test.ts`, `scripts/build_network.py` (`_build_campus_fences`, `_build_university_gates`), `web/src/scene.ts` |
| **Cảnh quan dải phân cách trồng cây, gạch lát & chi tiết vỉa hè 3D** | `web/src/streetscape.ts` | `createSidewalkMaterials`, `buildRaisedMediansGroup`, `buildSidewalkDetailsGroup` | `web/src/streetscape.test.ts`, `web/src/scene.ts` |
| **Trình chỉnh sửa route SVG trực quan (`net-build/`)** | `net-build/` | `route_compiler.py` (1430 lines), `server.py` (287 lines), `editor/app.js` (2189 lines) | `net-build/test_net_build.py`, `sumo/pilot.routes.json` |
| **Bản đồ tra cứu Way ID độc lập** | `scripts/build_way_id_map.py` | Sinh `way-id-map.html` từ `sumo/pilot.osm.xml` | `way-id-map.html` |

---

## 2. Cấu Trúc Thư Mục Tóm Tắt

- **Root**: `run.py`, `simulation.py`, `AGENTS.md`, `README.md`, `GIAI_THICH_HE_THONG.md`, `requirements.txt`, `way-id-map.html`.
- **`scripts/`**:
  - `build_network.py` (3.902 dòng) — Pipeline OSM → SUMO `pilot.*` + `web/public/map.json`.
  - `build_way_id_map.py` (490 dòng) — Sinh `way-id-map.html`.
  - `script.py` *(gitignored)* — File chạy script Python tạm duy nhất được phép dùng.
- **`web/`**: Frontend Three.js + TypeScript + Vite (`src/*.ts`, `src/*.test.ts`, `public/map.json`, `dist/`).
- **`sumo/`**: Mạng & cấu hình SUMO sinh ra (`pilot.net.xml`, `pilot.routes.json`, `pilot.manifest.json`, `pilot.sumocfg`, `pilot.osm.xml`, ...). Không sửa tay mà không đưa vào `build_network.py` (hoặc qua `net-build/` Apply).
- **`map/`**: Dữ liệu nguồn gốc (`map.osm`, Overture GeoJSON). Chỉ đọc, không sửa.
- **`net-build/`**: Công cụ web cục bộ chỉnh sửa route SVG + compiler + test riêng.
- **`tests/`**:
  - `test_network.py` (574 dòng) — Kiểm tra mạng, quyền truy cập, route, manifest.
  - `test_simulation.py` (880 dòng) — Kiểm tra trọng số kịch bản, TLS, throttle, tích hợp SUMO.
  - `test_surfaces.py` (112 dòng) — Kiểm tra hình học mặt đường 3D & crosswalk.
  - `check_web.py` (147 dòng) — Kiểm tra end-to-end HTTP → WebSocket → SUMO.
- **`.agents/`**:
  - `memory/` — `workflow.md`, `codebase-map.md`, `active-context.md`, `changelog.md`.
  - `skills/` — `graphify`, `change-router`, `context-sync`, cùng bộ `speckit-*`.
- **`graphify-out/`**: Đồ thị tri thức mã nguồn sinh tự động bởi Graphify (`graph.json`, `GRAPH_REPORT.md`, `graph.html`).
- **`baocao/`**: Lưu trữ các phiên bản báo cáo kỹ thuật LaTeX theo mốc thời gian (`YYYY-MM-DD_ten-bao-cao/`), chỉ mục tại `baocao/README.md`.
- **`final/`**: Khu vực hoàn thiện đồ án gồm `final/docs/` (hồ sơ kỹ thuật A–Z & kiểm toán cho agent lập dàn ý báo cáo), `final/defense-guide/` (cây kiến trúc, bản đồ hàm/biến, giải thích đồ họa 3D, live-coding & Q&A bảo vệ) và `final/latex/` (mã nguồn báo cáo LaTeX chính thức).

---

## 3. Lưu Ý Quan Trọng Khi Tra Cứu

- `docs/` nằm trong `.gitignore` (chứa báo cáo tiến độ, ảnh nghiệm thu, hướng dẫn tham số cục bộ — chỉ đọc khi cần thông tin lịch sử).
- `runs/` chứa log từng phiên chạy mô phỏng (gitignored, không đọc khi tìm code).
- Nếu sửa hàm trong `scripts/build_network.py` hoặc `simulation.py`, sau khi sửa xong hãy chạy `graphify update .` và cập nhật lại số dòng trong bảng mục 1 nếu dịch chuyển lớn (> 30 dòng).
