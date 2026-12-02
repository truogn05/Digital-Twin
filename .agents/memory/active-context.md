# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-02 22:38 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Nâng cấp 3 cụm hạng mục 3D theo ảnh thực tế người dùng cung cấp:
  1. **Đèn giao thông ngã tư TĐN (`web/src/trafficLights.ts`)**: Chuyển 2 cột góc đối diện (ĐN & TB) sang dạng cột liền chữ L có **2 cần vươn vuông góc 90°**, mỗi cần gắn 1 bộ đèn ngang 3 màu đồng bộ riêng từng pha SUMO cho cả 4 hướng xe + giữ nguyên 8 cột đèn người đi bộ.
  2. **Dải phân cách giữa Đường đôi Bách khoa (`web/src/streetscape.ts`, `web/src/campusStructures.ts`)**: Hạ chiều cao bó vỉa về `0.24m` (`Y=0.32m`) sơn trắng tinh, giữ thoáng mũi Đông với biển tròn đỏ Cấm đi ngược chiều + biển chỉ dẫn xanh 2 chân, cắt tỉa bụi thấp gọn, giãn cây bóng mát & thêm cột đèn 2 cầu dọc trục giữa.
  3. **Nhà để xe D3–D5 & mái tôn chắn (`web/src/campusStructures.ts`)**: Dựng lại sảnh soát vé biển đỏ `ĐIỂM TRÔNG GIỮ XE D3 - D5 (P)`, 3 cột tròn, mái & diềm tôn sóng xanh đậm, bốt bảo vệ xanh ngọc, đảo thẻ từ + bổ sung 4 dãy mái tôn sóng mạ kẽm (`Bay A–D`, nằm gọn 100% trong `parking[87]`) có khung kèo thép và hàng xe máy đỗ bên dưới.
- Đã pass toàn bộ unit test liên quan (12/12 PASS) và build sạch `web/dist/`.

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe TĐN, điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), SUMO SL2015 sublane (`lateral-resolution="0.64"`), 30 ghế đá / 90 `dwellPoints`, `roadMarkings` (286 lines, 50 arrows — 0 mũi tên & 0 vạch dừng trong trường), `fences` (28), `gates` (7) trong `map.json`.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), cảnh quan dải phân cách & vỉa hè 3D (`streetscape.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), Thư viện Tạ Quang Bửu (`buildings.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng cũ trong `tests/test_simulation.py` (3 case), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. (Tùy chọn sau: đồng bộ lại các unit test cũ bị lệch sau commit `84ccec2` nếu người dùng yêu cầu).
