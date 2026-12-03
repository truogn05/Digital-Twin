# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 09:15 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `f9a8717` (`2026-12-03`: *fix: lát vỉa hè sân trước D3 và tỉa thưa cây, bỏ khối thừa D3-5, dời cầu thang D35-D5, tường thang kín không kính và thêm bậc thềm giữa D5*)

## 1. Lần cuối đã làm gì
- Mở rộng mặt đường hiển thị & đưa 4 cánh vỉa hè ngã tư Trần Đại Nghĩa sát khít vào hàng rào ĐHBK (phía Tây) và mặt tiền dãy nhà KTX B8 / Highlands Coffee / ADCBook / KTX B7bis (phía Đông):
  - `scripts/build_network.py` (`build_visual_net`): mở rộng làn hiển thị Phố Trần Đại Nghĩa lên `4.2m/làn` (lòng đường `8.4m`) + vỉa hè `3.6m`, nhánh Đông KTX lên `3.8m/làn` (`7.6m`) + vỉa hè `3.0m` (tự động đồng bộ zebra, vạch dừng và cột đèn TĐN; giữ nguyên `pilot.net.xml` & `networkId`).
  - `scripts/build_network.py` (`export_map`): bổ sung `tdn_west_flush` & `tdn_east_flush` xóa hoàn toàn 4 dải thụt rỗng giữa vỉa hè với hàng rào/nhà; `web/src/streetscape.ts` giữ đèn đường đúng mép bó vỉa sát lòng đường.
- Kiểm chứng: `test_surfaces.py` (9/9 PASS), frontend unit tests (28/28 PASS), `npm --prefix web run build` PASS. Đã commit theo yêu cầu người dùng.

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
