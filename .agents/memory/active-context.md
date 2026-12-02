# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-02 23:02 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Hoàn thiện tiếp cụm giảng đường nhà D (`D3`, `D5`, `D3-5`, `D7`, `D9`) trong `web/src/buildings.ts` theo góp ý 3 ảnh chụp màn hình:
  - Chuyển tường hành lang sang trắng xám sáng (`0xe6ecf2`), kính cửa sổ/cửa ra vào sang kính trong suốt xanh sáng (`0xdaf0fc`, `opacity: 0.68`) với đầy đủ khung & đố chia ô màu trắng tinh.
  - Mở **thông rỗng tầng 1 chính giữa nhà D3 xuyên thẳng ra sân sau** (`buildD3HollowCenterBuilding` + `clipRingByX`): sàn hiên liên tục, phía trước (Bắc) có 5 bậc thang + mái đua bê tông trắng + 2 cột tròn lớn; phía sau (Nam) có 5 bậc thang tương tự nhưng **không có mái bê tông nhô ra**.
  - Bỏ 2 khối tường bịt kín ở đầu Bắc & Nam tầng 1 `D3-5` (`buildD35HollowGroundBuilding`), thay bằng **2 hệ bậc cầu thang hở 5 bậc + chiếu nghỉ & tay vịn đỏ** dẫn thẳng lên nhà D3 và D5.
- Đã pass toàn bộ unit test (14/14 PASS) và build sạch `web/dist/`.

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
