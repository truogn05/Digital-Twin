# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-12-21 15:48 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `6a9e3d6` (`2026-12-12`: *sửa toà C1 và logic đường*)

## 1. Lần cuối đã làm gì
- Nâng cấp thuật toán đèn thích ứng ngã tư TĐN (`simulation.py`: `compute_tdn_approach_flows()`, nhận diện bão hòa đồng thời, `min_green` thích ứng `16/14/8/8 s`, trọng số nhánh, giữ xanh theo dòng thoát & `hysteresis`) — kết quả benchmark 600 s vượt `fixed` ở **cả Sáng** (`45,48` vs `36,05 km/h`, dừng TB `18,79` vs `27,07`) **lẫn Trưa** (`39,61` vs `34,59 km/h`, dừng TB `30,19` vs `35,80`), `teleport=0`.
- Cập nhật test TLS (`tests/test_simulation.py`), sơ đồ `fig-4-3b-tls-adaptive.png`, mục 4.4 (`Chuong4.tex`), toàn bộ số liệu/biểu đồ/phân tích Chương 6 (`Chuong6.tex`, `final/latex/data/*.csv`) và biên dịch lại `final/latex/main.pdf`.

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: `139` OSM ways, `625` routes (`246` XM / `46` ÔT / `333` ĐB), `13` `vType` SL2015 (thêm `car_slow`/`car_fast`, `normc` cho `speedFactor > 2.0`), tốc độ động theo `getLeader()` & vùng đường (`external`, `corridor`, `campus_narrow`), nút trước hầm C7 (`11198039561`) phân cấp ưu tiên chống kẹt, 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh, đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), `26` ghế đá / `78` `dwellPoints`, `284` vạch + `50` mũi tên, `30` hàng rào, `7` cổng trong `map.json` (`1.654` công trình).
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục (`agentModels.ts`), ghế đá 3D (`benches.ts`), hàng rào & cổng trường 3D (`campusStructures.ts`), cảnh quan dải phân cách & vỉa hè 3D (`streetscape.ts`), vạch kẻ đường + zebra (`markings.ts`), `chaosTraffic.ts`, cột đèn 3D (`trafficLights.ts`), tòa Hành chính `C1` & Quảng trường C1, cụm giảng đường D3/D3-5/D5/D7/D9 + cụm C3–C10 + tòa C7 (hầm B1) + Thư viện Tạ Quang Bửu (`buildings.ts`), và **Chế độ đường phố góc nhìn thứ 3** (`streetWorld.ts`, `streetPlayerModel.ts`, `streetController.ts`). Đã build sạch `web/dist/`.
- **Lưu ý test cũ (pre-existing từ commit `84ccec2`)**: Một vài assertion kỳ vọng lưu lượng/hành vi cũ trong `tests/test_simulation.py` (`test_scenario_route_weight_ratios`, `test_gentle_campus_collision_cooldown_and_recovery`), `tests/test_network.py` (`core car >= 6`), `web/src/scenarios.test.ts` và `web/src/markings.test.ts` chưa được cập nhật theo commit `84ccec2`.

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` lấy hình học mặt đường từ `build_visual_net()`, giữ `networkId`, `benches` và `dwellPoints` khớp `pilot.net.xml`.
- **SUMO SL2015**: Không dùng `latAlignment="arbitrary"` (nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal lane) và không dùng `lanechange.duration` cùng `lateral-resolution`. TraCI `vehicle.add()` không nhận `departPosLat`.
- **SUMO `speedFactor > 2.0`**: Bắt buộc dùng `normc(mean,dev,min,max)` vì mặc định `max=2.0` sẽ fail route validation.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Đợi người dùng xác nhận để thực hiện các mục trong `final/docs/07-kiem-tra-va-de-xuat-hoan-thien.md`: đồng bộ `SCENARIOS` + sửa 7 test fail về 100% PASS, sửa `.gitignore` (`/docs/`), xóa dòng trùng `GIAI_THICH_HE_THONG.md:178`, chạy bộ `SUMO_INTEGRATION=1`, (tùy chọn) tối ưu đèn `adaptive` lúc bão hòa Trưa, chụp ảnh 3D và triển khai báo cáo LaTeX trong `final/latex/`.
