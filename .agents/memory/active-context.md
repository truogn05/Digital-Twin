# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-09 18:53 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `12cd823` (`2026-12-08`: *feat: hoàn thiện cầu thang đối xứng D3/D5, mở nút nối D3-5 và thêm khối WC*)

## 1. Lần cuối đã làm gì
- Dựng lại nhân vật Street Mode (`web/src/streetPlayerModel.ts`) gọn nhẹ (`~1,50 m`, liền khối bằng `LatheGeometry` + khớp cầu) trong **bộ đồng phục thể dục HUST** (áo đỏ viền trắng hông, chữ `HUST` ngực trái & `TRƯỜNG ĐẠI HỌC BÁCH KHOA HÀ NỘI` sau lưng, logo tay trái, quần xanh than sọc trắng + chữ `HUST` đùi trái); giảm `PLAYER_HEIGHT = 1.52`, `PLAYER_RADIUS = 0.24`, `JUMP_VELOCITY = 5.4` để nhảy không chạm trần (`web/src/streetWorld.ts`); thêm giữ **`Ctrl`** chạy nhanh (`8,6 m/s`, `web/src/streetController.ts`, `web/src/main.ts`); sửa `sampleSupport()` & `updateCamera()` để camera trên cầu thang không bị trần tầng 1 đè thấp nhìn từ dưới lên. Kiểm chứng `16/16 PASS` và `npm --prefix web run build` (`2,03s`).
- Các thay đổi góc ĐN `D3-5`, `C7`, `Thư viện TQB`, cụm `D3/D5/D9`, cụm `C3–C10` và nhân vật Street Mode đang ở working tree (chưa commit).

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
