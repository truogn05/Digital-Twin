# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 08:10 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Nâng cấp kiến trúc cụm nhà `D3`, `D3-5`, `D5`, `D9` trong `web/src/buildings.ts` & `web/src/streetWorld.ts` theo phản hồi thực tế từ ảnh chụp Chế độ đường phố:
  - **Khối phòng học hình chữ nhật thẳng đều (`computeDClusterPlan`)**: xóa hoàn toàn các góc phòng nhô ra ăn mất hành lang; mở thẳng hành lang Bắc D3 ngay sau tháp thang ĐB (chỗ gạch đỏ) kèm hành lang nối Bắc–Nam `2.5m` thông liền `D3 ↔ D3-5 ↔ D5`.
  - **Khoét lỗ bản sàn cầu thang (`polygonShapeWithHoles` + `WalkablePoly.holes`)**: đục lỗ mở trên các bản sàn tầng 2–5 tại cả 5 buồng thang (cả mesh 3D lẫn vật lý `StreetWorld.sampleSupport`), giữ chiếu tới đặc ngay trước cửa ra vào.
  - **Xây tường che kín 5 buồng thang (`addEnclosedSwitchbackStairwell`)**: 3 mặt tường trắng kín có cửa sổ kính buồng thang + vách ngăn dọc khoang lỗ mở phía hành lang + cửa mở rộng `2.1–2.35m` ra hành lang trên từng tầng.
- Kiểm chứng: 28/28 unit test PASS (`streetController.test.ts` + 5 test 3D liên quan) và build sạch `web/dist/`.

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
