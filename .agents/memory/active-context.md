# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 09:06 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `90f4a43` (`2026-12-03`: *fix: cắt bỏ vỉa hè chắn lối vào nhà xe D3-D5 và uốn cong vỉa hè về bậc góc D3 và trụ cổng TĐN*)

## 1. Lần cuối đã làm gì
- Hoàn thành 5 chỉnh sửa lớn theo 5 ảnh chụp 3D của người dùng:
  1. **Sân trước `D3` (`scripts/build_network.py`, `web/public/map.json`, `benches.ts`, `streetscape.ts`, `streetWorld.ts`)**: nâng và lát gạch toàn bộ khu sân trước `D3` thành vỉa hè liền khối, tỉa thưa 1/2 hàng cây (còn lại các ô bồn cây đá vuông quanh gốc), nâng ghế đá trên vùng vỉa hè mới lên `0.38m`.
  2. **Bỏ khối thừa góc ĐN `D3-5`**: cắt gọn phòng tầng 1 phía Đông `D3-5` khít trong biên giật cấp của tòa nhà (không nhô ra ngoài).
  3. **Buồng cầu thang kín không kính + lan can đỏ + collider chống rơi**: toàn bộ tường ngoài 5 buồng thang là tường trắng đặc kín, phía hành lang lắp lan can đỏ an toàn kèm collider, và thêm collider cho tay vịn giữa 2 vế thang.
  4. **Dời cầu thang góc `D35–D5`**: thay chỗ cầu thang cũ (góc ĐN `D3-5`) thành phòng học chữ nhật và đặt cầu thang mới ở góc ĐB `D5` mở hướng Bắc ra hành lang (nhìn thẳng từ `D3` sang thấy rõ).
  5. **Bậc thềm nhô ra giữa `D5`**: thêm sảnh 5 bậc 3 phía + mái đua + 2 cột tròn mặt Bắc `D5` (không thông ra mặt sau).
- Kiểm chứng: `test_surfaces.py` (8/8 PASS), frontend unit tests (28/28 PASS), `npm --prefix web run build` PASS. Đã commit theo yêu cầu người dùng.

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
