# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 00:34 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Hoàn thiện **Chế độ đường phố góc nhìn thứ 3 ("Đường phố")** theo kế hoạch `/plan` đã được duyệt:
  - Nút biểu tượng hình người **`#street-mode` ("Đường phố")** trên `.map-tools` bật/tắt chế độ bất kể SUMO đang dừng hay chạy, kèm HUD hiển thị tầng/vị trí, gợi ý `[Shift]` ngồi/đứng, toast va chạm và phím tắt.
  - Nhân vật đỏ HUST (`web/src/streetPlayerModel.ts`) cố định khởi tạo trên vỉa hè bên trái Cổng Trần Đại Nghĩa hướng Tây (`web/src/streetWorld.ts`), hỗ trợ đủ 11 trạng thái animation (`idle`, `walk`, `run`, `climb`, `jump_up`, `airborne`, `land`, `sit_bench`, `sit_step`, `bump_wall`, `bump_agent`).
  - Hệ thống va chạm & điều hướng 3D đa tầng (`web/src/buildings.ts` `navData` + `web/src/streetWorld.ts` + `web/src/streetController.ts`): leo vỉa hè, bậc thềm 3 phía D3, đi xuyên sảnh tầng 1 rỗng D3 / D3-5, leo 5 tháp cầu thang zic-zac lên hành lang tầng 2–5, trượt tường, va chạm người/xe máy/ô tô SUMO, nhảy `Space`, ngồi/đứng `Shift` trên 30 ghế đá & bậc thềm D3, camera spring-arm tránh xuyên tường.
- Kiểm chứng: 27/27 unit test PASS (`streetController.test.ts` + `buildings`/`camera`/`trafficLights`/`streetscape`/`campusStructures`) và build sạch `web/dist/`.

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe TĐN, điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), SUMO SL2015 sublane (`lateral-resolution="0.64"`), 30 ghế đá / 90 `dwellPoints`, `roadMarkings` (286 lines, 50 arrows — 0 mũi tên & 0 vạch dừng trong trường), `fences` (28), `gates` (7) trong `map.json`.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), cảnh quan dải phân cách & vỉa hè 3D (`streetscape.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), cụm giảng đường D3/D3-5/D5/D7/D9 + Thư viện Tạ Quang Bửu (`buildings.ts`), và **Chế độ đường phố góc nhìn thứ 3** (`streetWorld.ts`, `streetPlayerModel.ts`, `streetController.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
