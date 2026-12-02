# Phase 0 Research: Ùn tắc thực tế tại Cổng TĐN & Bỏ Auto-Focus khi khởi động

**Feature**: `001-tdn-congestion-and-startup-focus`  
**Date**: 2026-12-02

---

## 1. Phân tích nguyên nhân kịch bản cao điểm chạy quá mượt

Qua khảo sát mã nguồn tại `simulation.py`, có **4 nút thắt** khiến khu vực Cổng Trần Đại Nghĩa (`GS_283127795`) không kịp hình thành ùn tắc trong 3 kịch bản `morning`, `noon`, `afternoon`:

1. **Ngưỡng `compute_spawn_throttle` quá thấp (`simulation.py` L120–185)**:
   - `TDN_VEH_SOFT = 45`, `TDN_VEH_HARD = 75` (bán kính 70m quanh TĐN): Với 4 nhánh đường vào ngã tư TĐN, chỉ cần ~11–18 xe/nhánh là hệ thống đã cắt lưu lượng về `0`.
   - `PENDING_VEH_SOFT = 18`, `PENDING_VEH_HARD = 45`: Trong SUMO, khi hàng chờ bắt đầu dồn ứ, số xe `pending` nhanh chóng vượt `20–30`, làm `veh_scale` giảm mạnh về `0` → hàng chờ tự tan ngay thay vì tiếp tục dồn tắc.
   - `TDN_PED_SOFT = 50`, `TDN_PED_HARD = 90` (bán kính 50m quanh TĐN): Quá thấp so với mật độ sinh viên qua cổng Bách Khoa giờ cao điểm.
   - `ACTIVE_VEH_SOFT/HARD = 160/230`, `ACTIVE_PED_SOFT/HARD = 190/280`, `TOTAL_MOVING_SOFT/HARD = 330/440`.
2. **Đẩy người đi bộ rời khỏi TĐN (`simulation.py` L1361–1368)**:
   - `_select_ped_route_and_type` chuyển 55% người đi bộ sang tuyến `_non_tdn_campus_walk_routes` ngay khi `self._near_tdn_peds >= TDN_PED_SOFT (50)`.
3. **Lưu lượng kịch bản cao điểm & tỷ lệ ô tô qua TĐN còn khiêm tốn**:
   - `simulation.py` L33–54 hiện có: `morning` (3600/330/3000), `noon` (4200/420/3300), `afternoon` (3600/330/3000).
   - `scenario_route_weight` (`simulation.py` L630–633) cho ô tô chỉ nhân `3x` nếu qua TĐN (không phân biệt cao điểm hay bình thường), trong khi ô tô chiếm diện tích lớn và là tác nhân chính gây tắc cổ chai khi xung đột với xe máy & người đi bộ tại ngã tư TĐN.
4. **Lệch cấu hình giữa Backend và Frontend**:
   - `web/src/scenarios.ts` vẫn giữ số cũ (`normal`: 1200/100/1000, `morning`: 3200/280/2600, `noon`: 3400/300/2800, `afternoon`: 3200/280/2600).

---

## 2. Quyết định kỹ thuật (Decisions & Rationale)

### Decision 1: Bảng lưu lượng `SCENARIOS` mới (đồng bộ `simulation.py` & `web/src/scenarios.ts`)
- **Chosen**:
  - `normal`: `motorcycle: 1600`, `car: 180`, `pedestrian: 1500` (giữ nguyên thông thoáng).
  - `morning`: `motorcycle: 5600`, `car: 700`, `pedestrian: 4600` (cao điểm sáng đổ vào ĐHBK).
  - `noon`: `motorcycle: 6400`, `car: 850`, `pedestrian: 5200` (cao điểm trưa xung đột 2 chiều mạnh nhất).
  - `afternoon`: `motorcycle: 5800`, `car: 750`, `pedestrian: 4800` (cao điểm tan học thoát khỏi trường).
- **Rationale**:
  - Tăng ~1,5–1,6x cho xe máy và người đi bộ, tăng ~2,0–2,1x cho ô tô ở 3 kịch bản cao điểm. Ô tô có kích thước dài (`~4.5m × 1.8m`), chỉ cần tăng lên 700–850 xe/giờ kết hợp xe máy 5600–6400 xe/giờ và 4600–5200 người đi bộ/giờ là sẽ tạo hàng chờ đa chu kỳ đèn rất rõ tại ngã tư Cổng Trần Đại Nghĩa, đồng thời làm nổi bật tác dụng của chế độ đèn **Thông minh (`adaptive`)** so với **Tự động (`fixed`)**.
- **Alternatives considered**:
  - Tăng lưu lượng cực đoan (> 10.000 xe máy/giờ): Dễ gây kẹt cứng (gridlock) toàn mạng ngoài biên bản đồ thay vì ùn tắc cục bộ có kiểm soát tại Cổng TĐN, và giảm FPS WebGL.

### Decision 2: Thiết kế lại `compute_spawn_throttle` thành cơ chế "Cho phép ùn tắc có trần an toàn"
- **Chosen**:
  - Nâng mạnh ngưỡng `soft`/`hard`:
    - `TDN_VEH_SOFT = 115`, `TDN_VEH_HARD = 220`
    - `TDN_PED_SOFT = 120`, `TDN_PED_HARD = 240`
    - `PENDING_VEH_SOFT = 70`, `PENDING_VEH_HARD = 170`
    - `ACTIVE_VEH_SOFT = 360`, `ACTIVE_VEH_HARD = 580`
    - `ACTIVE_PED_SOFT = 360`, `ACTIVE_PED_HARD = 580`
    - `TOTAL_MOVING_SOFT = 680`, `TOTAL_MOVING_HARD = 1050`
  - Gỡ bỏ cơ chế chuyển hướng 55% người đi bộ khỏi TĐN trong `_select_ped_route_and_type` (hoặc chỉ giữ ngưỡng dự phòng ở `TDN_PED_HARD` với tỷ lệ 20% nếu vượt quá tải cục bộ).
  - Tăng trọng số tuyến ô tô đi qua ngã tư TĐN trong `scenario_route_weight`: với `scenario != "normal"`, nhân `5x` (thay vì `3x`) cho tuyến ô tô đi qua TĐN (`is_tdn == True`).
- **Rationale**:
  - `compute_spawn_throttle` vẫn giữ chữ ký hàm `(entities, pending=0, tdn_center=TDN_CENTER) -> dict[str, float]` trả về `[0.0, 1.0]` nên hoàn toàn tương thích ngược với kiến trúc hiện tại, nhưng ngưỡng mới cho phép 115–220 xe và 120–240 người đi bộ tụ tập trực tiếp quanh Cổng TĐN trước khi chạm trần bảo vệ hiệu năng.
- **Alternatives considered**:
  - Xóa hoàn toàn `compute_spawn_throttle`: Rủi ro bùng nổ > 1.500 thực thể trong phiên chạy dài (x4 speed) gây lag trình duyệt hoặc nghẽn `pending` SUMO vô hạn. Giữ cơ chế trần an toàn cao vừa đảm bảo tắc thật tại TĐN vừa bảo vệ ổn định phiên chạy dài.

### Decision 3: Bỏ hoàn toàn logic tự động focus tác nhân khi bắt đầu chạy
- **Chosen**:
  - Trong `web/src/startup.ts`: Bỏ `focusArmed` / `focusRunId` và logic chọn thực thể tự focus trong `Startup.observe(state)` — `observe(state)` chỉ xử lý trạng thái khởi động (`pending`, `error`) và luôn trả về `undefined` (hoặc `void`). Giữ method `cancelFocus()` dạng no-op nếu còn nơi gọi từ `scene.onInteraction` (hoặc dọn sạch gọn gàng ở cả `main.ts` và `startup.ts`).
  - Trong `web/src/main.ts`: Gọi `startup.observe(state)` mà không gọi `scene?.focus(...)`; giữ nguyên hoàn toàn nút `#find-entity` ("Tìm phương tiện") để người dùng chủ động sử dụng.
- **Rationale**:
  - Góc nhìn mặc định của `TrafficScene.home()` đã căn chuẩn vào ngã tư Cổng Trần Đại Nghĩa (`GS_283127795`). Bỏ auto-focus giúp người dùng thấy ngay dòng xe & người bắt đầu đổ vào Cổng TĐN mà không bị giật camera sang chỗ khác.
- **Alternatives considered**:
  - Chỉ bỏ focus người đi bộ nhưng vẫn focus xe máy/ô tô: Không đáp ứng đúng kỳ vọng người dùng (khi bấm Bắt đầu không muốn camera tự di chuyển đi tìm tác nhân vừa xuất hiện).
