# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-02 13:05 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Nâng cấp cảnh quan 3D dải phân cách & vỉa hè qua module mới `web/src/streetscape.ts`: xóa bỏ bồn tròn nâu thô ở đầu dải phân cách Cổng TĐN (`campusStructures.ts`), thêm viền đá bó vỉa nổi, cỏ có vân, hàng cây bóng mát tán đa lớp, bụi cây cảnh & hoa trên cả 3 dải phân cách Đường đôi Bách khoa; bổ sung gạch lát terrazzo 50×50cm, vân bó vỉa, bồn gốc cây viền đá, đèn đường vỉa hè & thùng rác công cộng (`scene.ts`, `streetscape.ts`); xóa bỏ mũi tên chỉ hướng và vạch dừng đèn bên trong khuôn viên trường (`scripts/build_network.py` `_build_road_markings`, xuất lại `map.json` còn `286` lines / `50` arrows). Đã build sạch `web/dist/` và pass toàn bộ test liên quan.
- Trước đó: nâng khối 3D rõ rệt cho vỉa hè (`depth=0,30m`, `Y=0,38m`) và dải phân cách (`depth=0,44m`, `Y=0,52m`), bỏ Highlands Coffee, tăng tốc độ xe, bật SUMO SL2015 sublane và đặt 30 ghế đá.

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe TĐN, điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), SUMO SL2015 sublane (`lateral-resolution="0.64"`), 30 ghế đá / 90 `dwellPoints`, `roadMarkings` (286 lines, 50 arrows — 0 mũi tên & 0 vạch dừng trong trường), `fences` (28), `gates` (7) trong `map.json`.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), cảnh quan dải phân cách & vỉa hè 3D (`streetscape.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), Thư viện Tạ Quang Bửu (`buildings.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
