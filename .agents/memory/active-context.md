# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-03 17:43 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `55d81df` (`2026-12-03`: *feat: tăng 1,5 lần lưu lượng kịch bản và hoàn thiện báo cáo kỹ thuật 2026-12-03*)

## 1. Lần cuối đã làm gì
- Sửa lỗi hồi quy xuất `sumo_surfaces` trong `scripts/build_network.py` để khôi phục đủ `471` cây (5 cây trên vỉa hè trước dãy D3), `30` ghế đá và `90` `dwellPoints`, đồng thời dựng 5 ô trồng cây nổi `3,0m × 2,6m` (bó vỉa bê tông mũ trắng, thảm cỏ xanh, ô đất gốc cây, 4 bụi cây góc) tại `web/src/streetscape.ts` và bề mặt đứng tương thích trong `web/src/streetWorld.ts`; đã tái tạo `map.json`, build sạch `web/dist/` và kiểm chứng `test_surfaces.py` (`11/11 PASS`) cùng `node --test` (`29/29 PASS`).
- Trước đó trong cùng phiên: commit báo cáo & lưu lượng x1,5 (`55d81df`), nắn thẳng vạch qua đường + bo góc vỉa hè cổng TĐN và bổ sung mục `6.2 Một số hình ảnh` (`01.png`–`05.png`) vào báo cáo LaTeX (`main.pdf` 16 trang). Toàn bộ các thay đổi sau `55d81df` đang ở working tree (chưa commit).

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
