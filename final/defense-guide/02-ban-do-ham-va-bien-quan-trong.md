# 02. Bản đồ Hàm, Class & Biến Quan trọng (Từ điển Tra cứu khi Bảo vệ)

Khi giảng viên mở mã nguồn và hỏi *"Hàm này làm gì?"*, *"Biến này điều khiển cái gì?"* hoặc *"Đoạn logic X nằm ở đâu?"*, bảng tra cứu dưới đây giúp bạn chỉ chính xác trong vài giây.

---

## 1. Backend Python

### 1.1. `scripts/build_network.py` (3.909 dòng — Pipeline tạo mạng & `map.json`)
| Tên ký hiệu (Hàm / Biến) | Loại | Vai trò & Ý nghĩa |
| :--- | :---: | :--- |
| `CLIPS` | Hằng dict | 5 khung kinh–vĩ độ cắt 5 trục đường chính từ `map/map.osm` |
| `HUST_CORRIDOR`, `CAMPUS_SPINES`, `CAMPUS_BLUE_ROADS`, `ALL_YELLOW_WAYS`, `KTX_PATHS` | Hằng set | Phân loại nhóm đường (Đường đôi, trục nội bộ, nhánh bãi xe, lối đi bộ vàng, KTX) |
| `SYNTH_*` (`9990000001..9990000008`) | Hằng str | 8 tuyến đường giả lập chèn thêm cho chỗ OSM bị thiếu |
| `PARKING_CLUSTERS` | Hằng dict | Định nghĩa 7 cụm bãi đỗ xe (`D4_6_8`, `D7_9`, `D3_5`, `C7`, `B1`, `B6`, `B13`) |
| `ACTIVE_TLS_IDS` (`{"GS_283127795"}`), `DEMOTE_TLS_NODES` | Hằng set | Chỉ giữ duy nhất 1 nút đèn Cổng TĐN, hạ cấp 11 nút đèn ngoài biên |
| `filtered_osm()`, `_append_synthetic_campus_ways()` | Hàm | Lọc OSM theo vùng + ghép 8 tuyến synthetic thành `pilot.osm.xml` |
| `_build_split_definitions()`, `_patch_plain_network()` | Hàm | Cắt nút midblock (`cross_*`, `med_*`), cấm ô tô nội khu, sửa ưu tiên nút hầm C7 (`11198039561`) |
| `_tune_tls_pedestrian_greens()` | Hàm | Chuẩn hóa 8 pha chu kỳ gốc cho đèn `GS_283127795` |
| `write_config()` | Hàm | Sinh `pilot.sumocfg` (SL2015 `0,64m`, `teleport=-1`) và `pilot.types.rou.xml` (11 `vType`) |
| `route_pools()`, `check_coverage()`, `validate_routes()` | Hàm | Sinh 625 tuyến đường kèm metadata và chạy SUMO headless kiểm định 100% hợp lệ |
| `build_visual_net()` | Hàm | **Chìa khóa tách mạng đôi**: dựng lưới hiển thị không cắt nút giữa đoạn |
| `surface_geometries()`, `_shape_tdn_gate_corners()`, `_shape_d3_parking_sidewalk()` | Hàm | Dùng Shapely hợp nhất mặt đường có lỗ, bo góc cổng TĐN, tạo khe bãi xe D3–D5 |
| `_build_signal_assemblies()`, `_select_visual_crosswalks()`, `_build_road_markings()` | Hàm | Tính vị trí cột đèn 3D, 4 vạch zebra, 284 vạch kẻ + 50 mũi tên |
| `_build_plaza_benches_and_dwell_points()` | Hàm | Sinh 26 ghế đá & 78 tọa độ ngồi `dwellPoints` |
| `export_map()` | Hàm | Ghép hình học 3D + Overture buildings (`1.654` khối) + `networkId` → `web/public/map.json` |

### 1.2. `simulation.py` (1.688 dòng — Lõi mô phỏng TraCI)
| Tên ký hiệu | Loại | Vai trò & Ý nghĩa |
| :--- | :---: | :--- |
| `SCENARIOS` | Hằng dict | Lưu lượng mặc định & `dwellRatio` của 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`) |
| `STEP = 0.2`, `TRANSITION_DURATION = 24.0`, `MAX_RATE = 100_000` | Hằng | Bước mô phỏng 0,2 s, thời gian chuyển tiếp mượt 24 s, giới hạn lưu lượng |
| `TDN_CENTER = (459.23, 606.87)` | Hằng tuple | Tâm ngã tư Cổng Trần Đại Nghĩa (dùng cho throttle, xếp thứ tự thực thể, tính hàng chờ đèn) |
| `TDN_VEH_SOFT/HARD`, `ACTIVE_VEH_SOFT/HARD`, `TOTAL_MOVING_SOFT/HARD` | Hằng | Các ngưỡng mềm–cứng của thuật toán điều tiết phát sinh |
| `compute_spawn_throttle()`, `_crowd_scale()` | Hàm | Tính hệ số nhân $[0; 1]$ giảm tốc độ sinh xe khi TĐN hoặc toàn mạng đông |
| `TLS_ID = "GS_283127795"`, `TLS_DEFAULT_DURATIONS`, `TLS_ADAPTIVE_MIN_GREEN/MAX_GREEN` | Hằng | Tham số cố định & giới hạn min/max xanh cho 4 nhóm pha (`tdn`, `campus`, `ktx`, `ped`) |
| `compute_tdn_approach_queues()` | Hàm | Đếm số xe chờ (`speed < 2,2 m/s`, bán kính `115 m`) từng nhánh & người đi bộ chờ (`< 0,25 m/s`, `38 m`) |
| `select_adaptive_next_group()` | Hàm | Thuật toán đèn thông minh: Max-Pressure + Early Gap-Out + Anti-Starvation |
| `_moto_route_weight()`, `_ped_route_weight()`, `scenario_route_weight()` | Hàm | Tính trọng số bốc thăm lộ trình theo từng kịch bản thời điểm |
| `_transition_blend(progress)` | Hàm | Nội suy Hermite 3 chặng `(w_from, w_neutral, w_to)` khi đổi kịch bản mượt |
| `advance_demand(credits, demand, dt)` | Hàm | Tích lũy phần lẻ nhu cầu tránh sai số làm tròn theo thời gian |
| `select_dwell_entities()` | Hàm | Chọn xác định danh sách người ngồi ghế đá (`pose="sit"`) theo `seed + 97` và `dwellRatio` |
| `Simulation.start()`, `.step()`, `.snapshot()`, `.close()` | Method | Vòng đời tiến trình SUMO, bước chạy TraCI và xuất gói JSON trạng thái |
| `Simulation._resolve_campus_collisions()`, `TDN_GATE_NO_BRAKE_EDGES` | Method / Hằng | Phát hiện xe máy áp sát người đi bộ nội khu (`< 1,5 m`), gọi `slowDown()` và bật cờ `incident` |

### 1.3. `run.py` (396 dòng — Máy chủ & CLI)
| Tên ký hiệu | Loại | Vai trò & Ý nghĩa |
| :--- | :---: | :--- |
| `SPEED_PACING` | Hằng dict | Map tốc độ `x1/x2/x4` sang `(số_bước_SUMO, chu_kỳ_sleep_giây)` |
| `PreviewHandler` | Class | HTTP handler phục vụ `web/dist/` kèm `Cache-Control: no-store` |
| `handle_command(sim, data)` | Hàm | Validate & điều phối 8 lệnh WebSocket (`start`, `pause`, `resume`, `reset`, `set_demand`, `set_scenario`, `set_speed`, `set_tls`) |
| `web_server(sim, ...)` | Async fn | Tự build web nếu `src` mới hơn, copy `map.json`, chạy HTTP `:5173` + WS `:8765` + vòng broadcast |
| `desktop(sim)` | Hàm | Giao diện điều khiển Tkinter đi kèm `sumo-gui` |

---

## 2. Frontend TypeScript (`web/src/`)

### 2.1. Điều phối, Tọa độ & Camera
| File | Ký hiệu quan trọng | Vai trò |
| :--- | :--- | :--- |
| `main.ts` | `initMap()`, `connect()`, `renderState()`, `renderTrafficLightUi()`, `renderStreetHud()`, `send()` | Tải `map.json`, nối WebSocket, render toàn bộ UI Sidebar & HUD |
| `startup.ts` | `Startup` (`begin`, `acknowledge`, `expire`, `selectFocus`), `networksMatch()` | Chống gửi trùng lệnh Start, khóa chạy nếu lệch `networkId`, chọn xe đầu tiên để focus |
| `spatial.ts` | `bodyPosition(entity, origin)`, `interpolateEntity(prev, curr, fraction)` | Dịch lùi $L/2$ từ cản trước SUMO → tâm 3D; nội suy vị trí & cung góc ngắn nhất |
| `camera.ts` | `MapCameraController`, `computeGroundPanPose()`, `orbitPoseAroundPivot()`, `zoomPoseTowardPoint()` | Kéo bản đồ 1:1 mặt đất, xoay quanh điểm dưới chuột, zoom về điểm con trỏ |
| `scene.ts` | `TrafficScene` (`load`, `update`, `poses`, `drawTraffic`, `selectBuilding`, `setStreetMode`, `home`) | Quản lý cảnh Three.js, xếp lớp cao độ Y, vòng `requestAnimationFrame` 60 FPS |

### 2.2. Đồ họa 3D Tòa nhà & Cảnh quan
| File | Ký hiệu quan trọng | Vai trò |
| :--- | :--- | :--- |
| `buildings.ts` | `BASE_Y = 0.34`, `GeometryBuckets` (17 bucket), `materialConfigs`, `buildBuildingsLayer()`, `pickingMesh`, `faceToBuilding`, `createBuildingSelectionFrame()` | Pipeline tổng dựng 1.654 công trình, gộp lưới tĩnh, raycast chọn nhà & sinh `BuildingNavData` |
| `buildings.ts` | `buildC1AdminBuilding()`, `createC1BreezeLatticeMesh()`, `createC1HustCrestMesh()`, `createC1VietnamFlagMesh()` | Dựng Tòa Hành chính C1 & Quảng trường C1 (đài phun nước, `I ❤️ BK`, hoa gió, phù hiệu, cờ) |
| `buildings.ts` | `buildSymbolicLibrary()`, `createTqbClockMesh()`, `createTqbTitleSignMesh()`, `addHustMonumentSign()` | Dựng Thư viện Tạ Quang Bửu (quay Bắc, sảnh đồng hồ, 8–10 tầng, chữ đỏ `HUST`) |
| `buildings.ts` | `buildC7ModernBuilding()`, `addC7RecessedCourtyard()`, `addC7YellowPlanterBed()`, `createC7HazardStripeMesh()` | Dựng Tổ hợp C7 (5 khối chữ E, 2 sân trong Tây, bồn gạch vàng, hầm gửi xe B1 rỗng `y=-3m`) |
| `buildings.ts` | `computeDClusterPlan()`, `buildDCorridorBuilding()`, `buildD35HollowGroundBuilding()`, `addEnclosedSwitchbackStairwell()`, `addD5ToD7DiagonalStairLink()`, `addD7SwEntranceAndStair()`, `addD7ToD9OpenConnector()` | Dựng cụm D (`D3/D3-5/D5/D7/D9`) & cụm C (`C3–C10`), 6 cầu thang chuẩn hóa ×1,5, căng tin tầng 1, thang chéo D5–D7, cầu nối mở D7–D9 |
| `streetscape.ts` | `SIDEWALK_TOP_Y = 0.38`, `MEDIAN_TOP_Y = 0.32`, `createSidewalkMaterials()`, `buildRaisedMediansGroup()`, `buildSidewalkDetailsGroup()`, `isD3FrontSidewalkTree()` | Vỉa hè gạch terrazzo, 3 đảo dải phân cách Đường đôi, 5 bồn cây nổi trước D3, đèn đường, thùng rác |
| `markings.ts` | `ZEBRA_STRIPE_WIDTH = 0.36`, `ZEBRA_STRIPE_GAP = 0.36`, `CROSSWALK_Y = 0.115`, `computeZebraStripes()`, `buildCrosswalksMesh()`, `buildRoadMarkingsMesh()` | Vẽ 4 vạch zebra & 284 vạch kẻ + 50 mũi tên QCVN 41:2019 |
| `campusStructures.ts` | `buildFencesMesh()`, `buildGatesGroup()`, `buildParabolGate()`, `buildTranDaiNghiaGate()`, `buildParkingCanopyGate()` | Dựng 30 hàng rào & 7 cổng trường (Parabol, Cổng TĐN, KTX, Nhà xe D3–D5) |
| `trafficLights.ts` | `TrafficLightLayer`, `pairCornerVehiclePoles()`, `resolveVehicleAspect()`, `resolvePedAspect()`, `update(signals)` | Gộp 4 nhánh thành 2 cột chữ L + 8 trụ đi bộ; ánh xạ ký tự `G/g/y/r` sang màu bóng sáng/tối |
| `benches.ts` | `PLAZA_GROUND_Y = 0.035`, `BENCH_SEAT_HEIGHT = 0.46`, `buildBenchesMesh()` | Dựng 26 ghế đá 3 chỗ ngồi bằng 1 `InstancedMesh` |

### 2.3. Tác nhân Động & Chế độ Đường phố
| File | Ký hiệu quan trọng | Vai trò |
| :--- | :--- | :--- |
| `chaosTraffic.ts` | `RoadSurfaceMask` (`grid: Uint8Array`, `0,4m/ô`, `isDrivableWorld`, `clampLateral`, `getPedestrianGroundY`), `getRiderTraits()`, `MOTO_GAP_CANDIDATES`, `computeChaoticPoses()` | Tìm khoảng trống ngang 2D, dàn 3–4 hàng xe máy, đẩy tách chống đè hình & cấm leo vỉa hè |
| `agentModels.ts` | `AGENT_COLORS`, `STRIDE_LENGTH = 1.4`, `SIT_HIP_WORLD_Y`, `buildSeamlessTorsoHead()`, `buildPedestrian()`, `buildMotorcycle()`, `buildCar()`, `AgentRenderer.update()` | Vẽ hàng trăm xe/người bằng `InstancedMesh` vertex-color, hoạt ảnh chân/tay/bánh xe & đổi màu đỏ khi `incident` |
| `streetPlayerModel.ts` | `StreetPlayerAvatar`, `bodyRoot` (scale `1,13`), `PlayerAnimState` (11 trạng thái), `makeProfileGeometry()`, `createUniformDecalMat()` | Nhân vật sinh viên mặc đồng phục thể dục HUST liền khối cao `~1,64 m` |
| `streetWorld.ts` | `PLAYER_RADIUS = 0.24`, `PLAYER_HEIGHT = 1.66`, `MAX_STEP_UP = 0.48`, `GRAVITY = -22`, `JUMP_VELOCITY = 5.4`, `computeTdnLeftSpawn()`, `sampleSupport()`, `resolveStaticCollisions()`, `resolveDynamicCollisions()`, `resolveCameraDistance()`, `findNearestSeat()` | Thế giới vật lý lưới ô `16 m`, đi bộ đa tầng, hầm B1, trượt tường & va chạm phương tiện SUMO |
| `streetController.ts` | `WALK_SPEED = 3.4`, `RUN_SPEED = 6.2`, `FAST_RUN_SPEED = 8.6`, `COYOTE_TIME = 0.10`, `JUMP_BUFFER_TIME = 0.12`, `StreetController.update()` | Điều khiển WASD/Chuột/Shift/F/Space/E/R, quản lý trạng thái ngồi/nhảy/va chạm & cập nhật HUD |
