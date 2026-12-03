# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 08:17 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `948380d` (`2026-12-03`: *fix: chuẩn hóa phòng học hình chữ nhật thông hành lang cụm D, khoét lỗ sàn và xây tường che kín 5 buồng cầu thang*)

## 1. Lần cuối đã làm gì
- Hoàn thiện 4 tinh chỉnh kiến trúc & vật lý Chế độ đường phố theo 3 ảnh chụp thực tế của người dùng:
  - **Nối liền bậc thềm giữa `D3`** (`backOverlap = 0.70m`) xóa hoàn toàn khe hở giữa sảnh nhô ra và nền tầng 1 D3.
  - **Chặn xuyên bục/nền cao (`StreetWorld.isBlockedByRaisedSlab` + `StreetController.update`)**: chặn mọi trường hợp đi xuyên vào bục/nền cao hơn `MAX_STEP_UP` không có bậc thang (trượt mép + `bump_wall`; vẫn nhảy `Space` lên được).
  - **Thông hành lang `D3 ↔ D3-5` toàn bộ tầng 1–5**: mở rộng lối nối `2.8m` (`X ∈ [413.4, 416.2]`), bỏ cột trang trí chắn miệng nối, căn khít thềm Bắc tầng 1 `D3-5` nối liền `D3`.
  - **Tầng 1 `D3-5`**: kéo dài bậc thềm Nam (`6.8m`) chạm hàng 2 cột tròn và thêm **phòng kín tầng 1 phía Đông Nam** (tường trắng + cửa sổ kính khung trắng + collider) che kín góc nhìn xuyên ra phố Trần Đại Nghĩa.
- Kiểm chứng: 28/28 unit test PASS và build sạch `web/dist/`. Đã commit lên nhánh hiện tại theo yêu cầu người dùng.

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
