# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-01 10:35 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Dịch **Cổng Trần Đại Nghĩa** ra sát mặt ngoài (`x=448.79`, thẳng hàng với hàng rào sắt HUST), chỉ giữ 2 trụ đá chẻ hai bên (`span=17.0m`) và mở 2 **cổng phụ người đi bộ** rộng ~3m ở hai bên ngoài 2 trụ đá (`y=594.2..597.1` & `y=615.0..617.9`) kèm cánh cổng sắt đi bộ mở gập gọn. Đã xuất lại `web/public/map.json`, `web/dist/map.json` và build `web/dist/`.
- Trước đó: tăng tốc độ hành trình và gia tốc ô tô/xe máy (`scripts/build_network.py`), sửa chồng hình 3D ô tô–xe máy (`chaosTraffic.ts` Pass 6), dựng model người liền khối (`agentModels.ts`), bật SUMO SL2015 sublane và đặt 30 ghế đá 3 chỗ (`benches.ts`).

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe TĐN, điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), SUMO SL2015 sublane (`lateral-resolution="0.64"`), 30 ghế đá / 90 `dwellPoints`, `roadMarkings` (466 lines, 48 arrows), `fences` (67), `gates` (9) trong `map.json`.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), Thư viện Tạ Quang Bửu (`buildings.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
