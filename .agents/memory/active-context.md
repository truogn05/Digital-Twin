# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-08 10:26 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `55d81df` (`2026-12-03`: *feat: tăng 1,5 lần lưu lượng kịch bản và hoàn thiện báo cáo kỹ thuật 2026-12-03*)

## 1. Lần cuối đã làm gì
- Cắt lan can & cột hành lang Bắc `D5` tại `X = 413,42` để hết chắn ngang nút giao `D3-5 ↔ D5`; xoay lại cầu thang ĐB bên trái `D5` (`neCornerStair`) chạy thẳng dọc Bắc–Nam nối liền hành lang `D3-5` (`ty: -1`, mở miệng Bắc, vế phải đi lên về phía Nam, giữ đủ vách ngoài Đông nhờ `keepOuterWallFull: true`, lan can chéo & chắn tầng 5), giữ nguyên `nwStair` bên phải của `D5`; nới rộng hành lang Tây `D3-5` (và hành lang nối `D3`) lên `~3,53 m` (`X ∈ [413,47, 417,00]`) và bổ sung khối `WC` nhỏ ở góc ĐN `D3-5` mở cửa + ô kính hướng ra hành lang (`X = 417,00, Y = 537,50`). Đã kiểm chứng `29/29 PASS` và build sạch `web/dist/` (`1,87s`).
- Các thay đổi khác từ sau commit `55d81df` đang ở working tree (chưa commit): cầu thang Tây Bắc đối xứng trên `D3`/`D5`, lan can chéo cầu thang, 5 ô trồng cây nổi trước `D3`, nắn thẳng vạch qua đường cổng TĐN và mục `6.2 Một số hình ảnh` trong `baocao/`.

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
