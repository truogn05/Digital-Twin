# 04. Cẩm nang Sửa Code Trực tiếp khi Bảo vệ (Live-Coding Cheat Sheet)

Trong buổi bảo vệ, giảng viên thường yêu cầu sửa nhanh một chi tiết nhỏ ngay trên máy để kiểm tra bạn có thực sự hiểu và làm chủ mã nguồn không. Dưới đây là **15 yêu cầu sửa code phổ biến nhất**, kèm đúng tệp, hàm/biến cần chạm và lệnh kiểm chứng ngay lập tức.

> **Nhớ 2 quy tắc vàng khi sửa trước mặt thầy**:
> 1. Sửa code **Python** (`simulation.py`, `run.py`): phải **tắt (`Ctrl+C`) và chạy lại `python run.py --web`**.
> 2. Sửa code **Frontend TypeScript** (`web/src/*.ts`): chạy `npm --prefix web run build` (hoặc restart `python run.py --web` vì nó tự phát hiện file mới và build lại), rồi bấm **`Ctrl + F5`** trên trình duyệt!
> 3. Sửa **`scripts/build_network.py`** (mạng SUMO / `map.json`): chạy lại `python scripts/build_network.py` → rồi chạy lại `python run.py --web` + `Ctrl + F5`.

---

## Nhóm A — Sửa Thông số Mô phỏng & Giao thông (SUMO / Backend)

### 1. "Đổi lưu lượng mặc định của kịch bản Sáng / Bình thường (hoặc thêm 1 kịch bản mới)"
- **Nơi sửa**:
  - Backend: `simulation.py` → hằng `SCENARIOS` (L33–54) và `SCENARIO_IDS` (L27) nếu thêm kịch bản mới.
  - Frontend: `web/src/scenarios.ts` → `SCENARIOS` (L16–45) và `web/src/types.ts` (`ScenarioId`) nếu thêm kịch bản mới.
- **Ví dụ**: Tăng xe máy buổi sáng lên `6000` → sửa `"motorcycle": 6000` ở `SCENARIOS["morning"]["demand"]`.
- **Kiểm chứng**: Restart `python run.py --web`, chọn kịch bản Sáng, xem ô lưu lượng và chỉ số hoạt động.

### 2. "Đổi thời gian chuyển tiếp mượt từ 24 giây xuống 10 giây"
- **Nơi sửa**: `simulation.py` → hằng `TRANSITION_DURATION = 24.0` (L30) → đổi thành `10.0`.
- **Lưu ý**: Hàm `_transition_blend(progress)` (L644) tính theo tỷ lệ chuẩn hóa `progress ∈ [0, 1]` nên tự động co giãn theo `TRANSITION_DURATION`!

### 3. "Chỉnh chu kỳ mặc định hoặc giới hạn đèn thông minh (adaptive) ở ngã tư TĐN"
- **Nơi sửa**: `simulation.py`:
  - Thời lượng mặc định chế độ `fixed`: `TLS_DEFAULT_DURATIONS` (L201: `{"tdn": 24, "campus": 18, "ktx": 10, "ped": 10}`).
  - Pha vàng chuyển tiếp: `TLS_TRANSITION_DURATIONS` (L200: `3.0 s` xe, `5.0 s` đi bộ).
  - Ngưỡng `min_green` / `max_green` của chế độ `adaptive`: `TLS_ADAPTIVE_MIN_GREEN` (L203) & `TLS_ADAPTIVE_MAX_GREEN` (L204).
  - Công thức áp suất & chống bỏ đói: `select_adaptive_next_group()` (L277–314).

### 4. "Thay đổi tốc độ tối đa / kích thước xe máy hoặc ô tô trong SUMO"
- **Nơi sửa**: `scripts/build_network.py` → hàm `write_config()` (L1119–1195) nơi sinh `sumo/pilot.types.rou.xml`.
  - *(Nếu thầy chỉ muốn thử nhanh tức thì không build lại cả mạng)*: có thể mở xem/giải thích `sumo/pilot.types.rou.xml` (14 dòng, các thẻ `<vType id="motorcycle" maxSpeed="16.0" .../>`), nhưng **nói rõ với thầy**: đúng quy trình phải sửa trong `write_config()` của `build_network.py` để lần build sau không bị ghi đè!

### 5. "Đổi tỷ lệ người ngồi ghế đá (dwell) hoặc bán kính va chạm nội khu"
- **Nơi sửa**: `simulation.py`:
  - Tỷ lệ người ngồi ghế: `"dwellRatio"` trong `SCENARIOS` (L37, L42, L47, L52).
  - Va chạm nội khu: `CAMPUS_COLLISION_RADIUS = 1.5` (L112), `CAMPUS_COLLISION_COOLDOWN = 5.0` (L113), `CAMPUS_INCIDENT_DURATION = 1.2` (L114), `TDN_GATE_NO_BRAKE_RADIUS = 25.0` (L115).

### 6. "Cho phép ô tô đi vào một tuyến đường hoặc cấm thêm 1 tuyến"
- **Nơi sửa**: `scripts/build_network.py`:
  - Tra Way ID bằng `way-id-map.html` (chạy `scripts/build_way_id_map.py` nếu cần).
  - Thêm/bớt Way ID trong các tập hằng ở đầu file (`HUST_CORRIDOR`, `CAMPUS_BLUE_ROADS`, `CAMPUS_SPINES`) và luật cấp quyền `allow`/`disallow` trong `_patch_plain_network()` (L467–865).
  - Chạy lại `python scripts/build_network.py` để tái tạo `pilot.net.xml`, `pilot.routes.json` và `map.json`.

---

## Nhóm B — Sửa Đồ họa 3D & Hành vi Hiển thị (Three.js / Frontend)

### 7. "Đổi màu lan can đỏ cụm nhà D, màu kính hoặc màu tòa nhà HUST"
- **Nơi sửa**: `web/src/buildings.ts` → mảng `materialConfigs` (L6929–6964):
  - Lan can đỏ cụm D/C: `hustRedRailing` (`color: 0xb92b2b`).
  - Tường trắng HUST: `hustWhiteMass` (`0xffffff`).
  - Kính cửa sổ: `hustWindowGlass` (`0xdaf0fc`, `opacity: 0.68`).
  - Phào xanh Thư viện TQB: `hustLibraryBlue` (`0x244c8f`).
  - Chữ nổi vàng đồng C7/D3/D7: `hustBronzeGold` (`0xc29b57`).
  - Bồn gạch vàng C7: `hustWarmBrick` (`0xd4aa6a`).
- **Kiểm chứng**: `npm --prefix web run build` → `Ctrl + F5`.

### 8. "Đổi màu xe máy / ô tô / người đi bộ hoặc màu cảnh báo va chạm"
- **Nơi sửa**: `web/src/agentModels.ts` (L21–29):
  - `AGENT_COLORS = { pedestrian: 0x58cf55, motorcycle: 0xf6c90e, car: 0x3f9fea }`
  - `SITTING_TINT = 0x2b9e86` (người ngồi ghế đá)
  - `INCIDENT_TINT = 0xdc2626` (màu đỏ cảnh báo khi vừa va chạm nội khu).

### 9. "Tắt hoặc chỉnh độ rộng dàn hàng / tìm khe trống của xe máy (chaosTraffic)"
- **Nơi sửa**: `web/src/chaosTraffic.ts`:
  - Danh sách khe ngang ứng viên: `MOTO_GAP_CANDIDATES = [-1.1, -0.74, -0.38, 0, 0.38, 0.74, 1.1]` (L343).
  - Biên độ lạng & 4 dải song song: `getRiderTraits()` (L289–303: `baseSlot`, `weaveAmp`, `weaveFreq`).
  - Độ phân giải lưới bitmask đường/vỉa hè: `new RoadSurfaceMask(map, cellSize = 0.4)` (L45).

### 10. "Đổi ánh sáng, màu nền trời hoặc độ dày sương mù cảnh 3D"
- **Nơi sửa**: `web/src/scene.ts` (L78–97):
  - Nền & sương mù: `this.scene.background = new THREE.Color(0xf2f4f6)`, `this.scene.fog = new THREE.FogExp2(0xf2f4f6, 0.00017)`.
  - Đèn môi trường & mặt trời: `HemisphereLight(..., 1.8)`, `DirectionalLight(..., 2.1)` tại `(-300, 650, 250)`.

### 11. "Đổi độ rộng vạch qua đường zebra hoặc cao độ mặt đường / vỉa hè"
- **Nơi sửa**:
  - Vạch zebra: `web/src/markings.ts` → `ZEBRA_STRIPE_WIDTH = 0.36`, `ZEBRA_STRIPE_GAP = 0.36`, `CROSSWALK_Y = 0.115` (L6–10).
  - Vỉa hè & dải phân cách: `web/src/streetscape.ts` → `SIDEWALK_BASE_Y = 0.08`, `SIDEWALK_DEPTH = 0.30`, `MEDIAN_DEPTH = 0.24` (L8–14).

### 12. "Đổi góc nhìn camera mặc định khi mở web"
- **Nơi sửa**: `web/src/scene.ts` → hàm `home(topDown)` (L188–206): sửa độ lệch `(tdnX + 95, 110, tdnZ + 125)` và điểm nhìn `(tdnX, 0, tdnZ)`.

---

## Nhóm C — Sửa Chế độ Đường phố (Street Mode)

### 13. "Đổi tốc độ đi bộ / chạy nhanh, chiều cao nhảy hoặc khoảng cách camera nhân vật"
- **Nơi sửa**:
  - `web/src/streetController.ts` (L49–64): `WALK_SPEED = 3.4`, `RUN_SPEED = 6.2`, `FAST_RUN_SPEED = 8.6`, `DEFAULT_CAMERA_DIST = 3.4`, `MIN/MAX_CAMERA_DIST = 1.8..6.8`.
  - `web/src/streetWorld.ts` (L21–25): `PLAYER_RADIUS = 0.24`, `PLAYER_HEIGHT = 1.66`, `MAX_STEP_UP = 0.48`, `GRAVITY = -22.0`, `JUMP_VELOCITY = 5.4`.

### 14. "Đổi vị trí xuất phát của nhân vật hoặc đổi chiều cao/màu áo nhân vật HUST"
- **Nơi sửa**:
  - Vị trí xuất phát: `web/src/streetWorld.ts` → `computeTdnLeftSpawn()` (L157–172).
  - Tỷ lệ & trang phục nhân vật: `web/src/streetPlayerModel.ts` → `this.bodyRoot.scale.setScalar(1.13)` (L111), `redJacketMat` (`0xc81e24`, L76), `navyPantsMat` (`0x13223b`, L88), dòng chữ in trên lưng áo `backDecalMat` (L184–192).

### 15. "Thêm một nút hoặc thông số mới lên Sidebar giao diện web"
- **Nơi sửa**:
  - Thêm thẻ HTML vào chuỗi template ở đầu `web/src/main.ts` (L15–140).
  - Thêm style ở `web/src/style.css`.
  - Gắn sự kiện click/submit & cập nhật giá trị trong `renderState()` của `web/src/main.ts` (L358–410).
  - Nếu cần gửi lệnh mới xuống Backend: thêm `command` vào `handle_command()` trong `run.py` (L201–275).
