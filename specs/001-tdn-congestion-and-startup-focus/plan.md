# Implementation Plan: Tăng lưu lượng gây ùn tắc thực tế tại Cổng Trần Đại Nghĩa & Bỏ Auto-Focus khi bắt đầu

**Branch**: `001-tdn-congestion-and-startup-focus` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-tdn-congestion-and-startup-focus/spec.md`

---

## Summary

Cải thiện tính chân thực của mô phỏng giao thông giờ cao điểm tại khu vực **Cổng Trần Đại Nghĩa (`GS_283127795`)** và trải nghiệm điều khiển camera khi khởi động:
1. **Tăng lưu lượng & nới lỏng bộ cắt giảm khi đông (`simulation.py`, `web/src/scenarios.ts`)**: Giữ nguyên kịch bản `normal` thông thoáng; nâng mạnh lưu lượng xe máy, ô tô và người đi bộ ở 3 kịch bản cao điểm (`morning`, `noon`, `afternoon`); tăng trọng số tuyến ô tô qua ngã tư TĐN; nới rộng đáng kể ngưỡng `compute_spawn_throttle` (từ ngưỡng bóp nghẹt sớm sang ngưỡng trần an toàn cao) và bỏ nhánh đẩy 55% người đi bộ khỏi TĐN trong `_select_ped_route_and_type` để hàng chờ ùn tắc thực tế (xe máy + ô tô + đi bộ) dễ dàng hình thành tại Cổng TĐN.
2. **Bỏ tự động tìm & focus tác nhân khi bắt đầu (`web/src/startup.ts`, `web/src/main.ts`)**: Gỡ bỏ cơ chế tự động nhảy camera tới thực thể đầu tiên sau khi bấm **Bắt đầu** hoặc **Đặt lại**, giữ nguyên góc nhìn hiện tại của người dùng trong khi vẫn bảo toàn nút bấm thủ công **Tìm phương tiện**.

---

## Technical Context

**Language/Version**: Python 3.12 (SUMO TraCI backend) + TypeScript 5.x / Three.js / Vite 7 (web frontend)

**Primary Dependencies**: SUMO (`traci`, `sumolib`), Python stdlib (`unittest`), Three.js, Vite, Node built-in test runner (`node --experimental-strip-types --test`)

**Storage**: Tệp cấu hình & mạng tĩnh (`sumo/pilot.*`, `web/public/map.json`), không dùng CSDL

**Testing**: `python -m unittest tests/test_simulation.py -v`, `node --experimental-strip-types --test web/src/startup.test.ts web/src/scenarios.test.ts`, `npm --prefix web run build`, kiểm thử SUMO headless qua `scripts/script.py`

**Target Platform**: Windows desktop (local HTTP/WebSocket server + Chrome/Edge WebGL)

**Project Type**: Local web application (Python SUMO TraCI simulation server + TypeScript/Three.js 3D viewer)

**Performance Goals**: Giữ FPS mượt trên WebGL và bước mô phỏng ổn định `STEP = 0.2s` ngay cả khi mật độ cao điểm đạt `600–1000` thực thể di chuyển (bảo vệ bằng trần cứng `TOTAL_MOVING_HARD = 1050`)

**Constraints**:
- Không dùng `python -c "..."`; mọi script kiểm tra tạm phải ghi vào `scripts/script.py` rồi chạy `python scripts/script.py` (`AGENTS.md`).
- Giữ đồng bộ `SCENARIOS` giữa `simulation.py` và `web/src/scenarios.ts`.
- Không sửa mạng SUMO (`pilot.net.xml`) hay `map.json` trong tác vụ này (chỉ sửa logic mô phỏng, tham số kịch bản và frontend startup).
- Không thay đổi hợp đồng WebSocket hiện tại.

**Scale/Scope**: Thay đổi tập trung, gọn nhẹ trên 4 file mã nguồn chính + 3 file unit test + đồng bộ ngữ cảnh (`.agents/memory/` & `graphify`).

---

## Constitution Check

*GATE: Checked pre-design and post-design against project rules (`AGENTS.md` & `.specify/memory/constitution.md`).*

- [x] **Minimal & Focused Scope**: Chỉ sửa đúng các module định tuyến trong `AGENTS.md` (`simulation.py`, `web/src/scenarios.ts`, `web/src/startup.ts`, `web/src/main.ts`) — không sinh thêm dependency hay lớp trừu tượng dư thừa.
- [x] **Backward Compatibility**: Giữ nguyên chữ ký `compute_spawn_throttle(...)`, schema WebSocket, và nút bấm thủ công `#find-entity`.
- [x] **Verifiable & Deterministic**: Có unit test rõ ràng cho cả Python (`test_simulation.py`) và TypeScript (`startup.test.ts`, `scenarios.test.ts`), kèm kịch bản đo thực tế trên SUMO headless trong `quickstart.md`.
- [x] **Context Sync Compliance**: Cuối giai đoạn triển khai sẽ chạy `context-sync` (cập nhật `changelog.md`, `active-context.md`, `graphify update .`).

*(Không có vi phạm Gate nào cần ngoại lệ trong Complexity Tracking.)*

---

## Project Structure

### Documentation (this feature)

```text
specs/001-tdn-congestion-and-startup-focus/
├── spec.md                                 # Yêu cầu chức năng & tiêu chí nghiệm thu
├── plan.md                                 # File kế hoạch triển khai này
├── research.md                             # Phân tích nguyên nhân gốc & quyết định tham số
├── data-model.md                           # Bảng SCENARIOS, ngưỡng throttle & Startup state machine
├── quickstart.md                           # Hướng dẫn kiểm chứng tự động & trực quan
└── contracts/
    └── simulation-ui-contract.md           # Hợp đồng đồng bộ Backend ↔ Frontend
```

### Source Code (repository root)

```text
simulation.py                               # SCENARIOS, ngưỡng compute_spawn_throttle, trọng số ô tô TĐN, bỏ đẩy 55% đi bộ TĐN
tests/
└── test_simulation.py                      # Cập nhật & bổ sung test cho ngưỡng throttle mới và kịch bản cao điểm

web/src/
├── scenarios.ts                            # Đồng bộ bảng SCENARIOS với simulation.py
├── scenarios.test.ts                       # Cập nhật assertion lưu lượng theo bảng SCENARIOS mới
├── startup.ts                              # Bỏ logic auto-focus (focusArmed / focusRunId / chọn entity)
├── startup.test.ts                         # Cập nhật test xác nhận không auto-focus khi start/reset
└── main.ts                                 # Gọi startup.observe(state) không tự gọi scene.focus(); giữ nguyên #find-entity
```

**Structure Decision**: Sử dụng đúng cấu trúc 2 tầng sẵn có của dự án (Python simulation backend ở thư mục gốc + Vite/TypeScript frontend trong `web/src/`), không tạo thư mục code mới.

---

## Implementation Plan (Step-by-Step)

### Phase A — Backend Simulation: Tăng lưu lượng cao điểm & Nới lỏng throttle (`simulation.py`)
1. **Cập nhật `SCENARIOS` (`simulation.py` L33–54)**:
   - `normal`: `{motorcycle: 1600, car: 180, pedestrian: 1500}`, `dwellRatio: 0.35` *(giữ nguyên)*.
   - `morning`: `{motorcycle: 5600, car: 700, pedestrian: 4600}`, `dwellRatio: 0.55`.
   - `noon`: `{motorcycle: 6400, car: 850, pedestrian: 5200}`, `dwellRatio: 1.00`.
   - `afternoon`: `{motorcycle: 5800, car: 750, pedestrian: 4800}`, `dwellRatio: 0.40`.
2. **Nới rộng ngưỡng `compute_spawn_throttle` (`simulation.py` L120–135)**:
   - `TDN_VEH_SOFT = 115`, `TDN_VEH_HARD = 220`
   - `TDN_PED_SOFT = 120`, `TDN_PED_HARD = 240`
   - `PENDING_VEH_SOFT = 70`, `PENDING_VEH_HARD = 170`
   - `ACTIVE_VEH_SOFT = 360`, `ACTIVE_VEH_HARD = 580`
   - `ACTIVE_PED_SOFT = 360`, `ACTIVE_PED_HARD = 580`
   - `TOTAL_MOVING_SOFT = 680`, `TOTAL_MOVING_HARD = 1050`
3. **Tăng trọng số ô tô qua ngã tư TĐN trong giờ cao điểm (`simulation.py` L630–633)**:
   - Trong `scenario_route_weight`: khi `kind == "car"` và `is_tdn == True`, dùng `base * 5` cho `scenario != "normal"` (giữ `base * 3` cho `normal`).
4. **Bỏ nhánh đẩy 55% người đi bộ khỏi TĐN (`simulation.py` L1361–1369)**:
   - Trong `_select_ped_route_and_type`, gỡ bỏ điều kiện tự chuyển hướng người đi bộ từ TĐN sang `_non_tdn_campus_walk_routes` khi `_near_tdn_peds >= TDN_PED_SOFT`, để dòng người đi bộ qua Cổng TĐN đông đúng theo kịch bản cao điểm.

### Phase B — Frontend: Đồng bộ kịch bản & Bỏ tự động focus khi bắt đầu (`web/src/`)
1. **Đồng bộ `web/src/scenarios.ts`**:
   - Cập nhật `demand` của 4 kịch bản khớp tuyệt đối với `simulation.py`.
2. **Gỡ bỏ logic auto-focus trong `web/src/startup.ts`**:
   - Xóa `focusArmed`, `focusRunId` và đoạn lọc `vehicles[0] || entities[0]` trong `Startup.observe(state)`.
   - `Startup.observe(state)` chỉ còn nhiệm vụ xác nhận `runId` mới (`pending = null`) và bắt lỗi `status === 'error'`.
   - Giữ `cancelFocus()` rỗng (hoặc gỡ lời gọi `startup.cancelFocus()` khỏi `main.ts` nếu không còn cần thiết — ưu tiên gỡ sạch ở cả 2 file cho gọn).
3. **Cập nhật `web/src/main.ts`**:
   - Tại `renderState(state)` (L384–387): đổi `const focus = startup.observe(state); if (focus) scene?.focus(focus);` thành `startup.observe(state);`.
   - Giữ nguyên sự kiện click nút `#find-entity` ("Tìm phương tiện") để người dùng chủ động sử dụng.

### Phase C — Kiểm thử, Cân chỉnh thực tế trên SUMO & Đồng bộ Ngữ cảnh
1. Cập nhật unit tests:
   - `tests/test_simulation.py`: cập nhật các assertion về mức `SCENARIOS` và `compute_spawn_throttle` theo ngưỡng mới.
   - `web/src/startup.test.ts`: thay test auto-focus cũ bằng test xác nhận `observe()` **không** trả về thực thể focus cho cả `start` và `reset`.
   - `web/src/scenarios.test.ts`: đồng bộ kỳ vọng lưu lượng 4 kịch bản.
2. Chạy benchmark SUMO headless 90 giây (bằng `scripts/script.py`) so sánh `normal` vs `morning` / `noon` / `afternoon` (đo `near_tdn_veh`, `near_tdn_ped`, `halting`, `meanSpeed`, `teleports`). Nếu mức tắc quá nhẹ hoặc quá kẹt cứng (gridlock), tinh chỉnh nhẹ hệ số trong Phase A trước khi chốt.
3. Chạy `npm --prefix web run build` và thực hiện `context-sync` (`changelog.md`, `active-context.md`, `graphify update .`).

---

## Complexity Tracking

*Không có vi phạm Constitution Check — không cần ngoại lệ.*
