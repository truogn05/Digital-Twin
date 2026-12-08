# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-08 14:31 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `12cd823` (`2026-12-08`: *feat: hoàn thiện cầu thang đối xứng D3/D5, mở nút nối D3-5 và thêm khối WC*)

## 1. Lần cuối đã làm gì
- Dựng lại toàn bộ kiến trúc 3D **Thư viện Tạ Quang Bửu** (`buildSymbolicLibrary()` trong `web/src/buildings.ts`) theo 6 ảnh thực tế: xoay mặt tiền đồng hồ về đúng **hướng Bắc (`-Z`)**, nâng 2 cánh lên **8 tầng (`28,8 m`) có mái văng phẳng**, thêm phào xanh dương, hành lang 7 cột tầng 9–10, 2 mảng lam 10 thanh, đồng hồ tròn `CanvasTexture` + chữ `"THƯ VIỆN TẠ QUANG BỬU"`, 4 trụ sảnh tròn, bậc đá granite đen, vách kính đứng thông 10 tầng hai bên hông, sảnh hậu 4 cột trắng và cụm chữ đỏ 3D `HUST` phía trước bên trái. Đã bỏ nút ẩn/hiện Địa danh & Khối nhà trên giao diện `main.ts`. Kiểm chứng `31/31 PASS` và `npm --prefix web run build` sạch (`1,94s`).
- Các thay đổi góc ĐN `D3-5`, tòa `C7`, bỏ nút UI và `Thư viện TQB` đang ở working tree (chưa commit).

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
