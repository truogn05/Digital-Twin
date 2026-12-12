# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-10 13:37 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `bc8b3b4` (`2026-12-10`: *sửa cầu thang D5-D7*)

## 1. Lần cuối đã làm gì
- Bổ sung **khối nối mở D7–D9 nhiều tầng** (`addD7ToD9OpenConnector` trong `web/src/buildings.ts`: tầng 1 trống thông thoáng dưới 4 cột góc, sàn tầng 2–5 nhô mép mái vươn ra & lan can đỏ 2 mặt Bắc/Nam, mở thông 2 đầu Đông/Tây sang D7 & D9) kèm **sảnh chính `D7` & cầu thang 5 tầng D7 SW** (`addD7SwEntranceAndStair`: mái hiên chữ vàng `D7`, bậc thềm, tường hậu hoa gió và thang 2 vế xuyên tầng 1–5). Đặt lại `bumpTimer = 0` khi `teleport()` trong `web/src/streetController.ts`, bổ sung test (`20/20 PASS`) & `npm --prefix web run build` (`2,11s` PASS).
- Gỡ bỏ toàn bộ khoảng thời gian và mốc ngày/tháng cụ thể khỏi báo cáo tuần (`baocao/2026-12-10_bao-cao-tuan-sumo-canh-quan/`: đổi bảng cột mốc sang 2 cột, giữ bảng kiểm thử ở Chương 4) và `GIAI_THICH_HE_THONG.md`; biên dịch lại sạch `main.pdf` (`11` trang, `201,9 KB`, `0` lỗi).
- Các chỉnh sửa trước đó (khối nối D7–D9 & sảnh D7 SW, `C1` & Quảng trường C1, cân bằng tỷ lệ SUMO/avatar, sửa nút C7, xóa ghế đá D3) đang ở working tree (chưa commit).

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: `139` OSM ways, `625` routes (`246` XM / `46` ÔT / `333` ĐB), `11` `vType` SL2015 (`lcCooperative=1.0`), nút trước hầm C7 (`11198039561`) phân cấp ưu tiên chống kẹt, 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh, đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), `26` ghế đá / `78` `dwellPoints`, `284` vạch + `50` mũi tên, `30` hàng rào, `7` cổng trong `map.json` (`1.654` công trình).
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), cảnh quan dải phân cách & vỉa hè 3D (`streetscape.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), tòa Hành chính `C1` & Quảng trường C1, cụm giảng đường D3/D3-5/D5/D7/D9 + cụm C3–C10 + tòa C7 (hầm B1) + Thư viện Tạ Quang Bửu (`buildings.ts`), và **Chế độ đường phố góc nhìn thứ 3** (`streetWorld.ts`, `streetPlayerModel.ts`, `streetController.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
