# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-11-25 18:30 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Bật **SUMO Sublane Model (SL2015)** (`lateral-resolution="0.64"`, `lanechange.overtake-right="true"`, thêm `moto_filter`) kết hợp **gap-seeking** cho xe máy và người đi bộ đang đi trong `web/src/chaosTraffic.ts` để xe máy dàn hàng ngang, lách vào khoảng trống cạnh ô tô/vạch dừng và giao thông tự nhiên, lộn xộn hơn (0 collisions, 0 teleports ở mọi kịch bản + quá tải).
- Thay thế toàn bộ điểm ngồi đất bằng **30 chiếc ghế đá dài 3 chỗ (`2.2m`, 90 chỗ ngồi)** — trong đó **12 ghế đá (36 chỗ) tại Quảng trường Thư viện Tạ Quang Bửu đối xứng gương tuyệt đối** qua trục lối chính `x = 304.35`.
- Tạo module `web/src/benches.ts` (`InstancedMesh` ghế đá 3D có tựa lưng) và nâng cấp `web/src/agentModels.ts` với tư thế ngồi ghế gập đầu gối (`seatedLeg`), hông khớp mặt ghế đá (`BENCH_SEAT_TOP_Y`).

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe TĐN, điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), SUMO SL2015 sublane (`lateral-resolution="0.64"`), 30 ghế đá / 90 `dwellPoints` khớp `map.json` & `pilot.manifest.json`.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`, tư thế ngồi ghế đá), ghế đá 3D (`benches.ts`), `chaosTraffic.ts` (gap-seeking xe máy & người đi bộ), cột đèn 3D (`trafficLights.ts`), vạch zebra (`markings.ts`), Thư viện Tạ Quang Bửu (`buildings.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
