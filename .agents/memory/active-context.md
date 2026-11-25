# Ngữ Cảnh Hiện Tại (`active-context.md`)

> **Đọc file này đầu tiên ở mọi phiên làm việc** (giữ ngắn < 80 dòng). Cập nhật sau mỗi lần hoàn thành sửa đổi bằng skill `context-sync`.

- **Cập nhật lần cuối**: 2026-11-24 16:40 (+07:00)
- **Nhánh / Commit gần nhất trước phiên này**: `84ccec2` (`2026-11-24`: *sửa logic giao thông trong sumo*)

## 1. Lần cuối đã làm gì
- Thiết lập hệ thống quản trị ngữ cảnh, định tuyến sửa đổi và đồ thị mã nguồn chuẩn cho dự án:
  - Cài đặt CLI `graphifyy` và dựng Knowledge Graph ban đầu (`graphify-out/`).
  - Nâng cấp `AGENTS.md` thành bộ quy tắc gốc + bảng định tuyến nhanh + giao thức đầu/cuối phiên.
  - Tạo Memory Bank chuẩn tại `.agents/memory/` (`workflow.md`, `codebase-map.md`, `active-context.md`, `changelog.md`).
  - Tạo 3 skill chuyên dụng tại `.agents/skills/`: `graphify`, `change-router`, `context-sync`.
  - Bật Git tracking cho `.agents/` và `graphify-out/` trong `.gitignore`.
- Trước phiên này, các commit gần nhất trong ngày `2026-11-24`:
  - `84ccec2`: sửa logic giao thông trong SUMO.
  - `4c014c5`: thêm model 3D (`web/src/agentModels.ts`, `agentsPreview.ts`).
  - `92c8b09`: sửa lại logic giao thông và thêm điều khiển đèn giao thông ngã tư TĐN (`fixed`/`adaptive`/`manual`).
  - `10ea9d4`: sửa kịch bản các thời điểm.

## 2. Trạng thái hiện tại của dự án
- **Backend (`simulation.py`, `run.py`, `scripts/build_network.py`)**: Đã có 4 kịch bản (`normal`, `morning`, `noon`, `afternoon`), chuyển tiếp mượt 24s, điều tiết phát sinh xe theo độ đông TĐN (`compute_spawn_throttle`), điều khiển đèn TĐN 3 chế độ (`fixed`, `adaptive`, `manual`), xử lý va chạm nội khu.
- **Frontend (`web/src/`)**: Three.js + TypeScript + Vite với model 3D thủ tục cho xe máy/ô tô/người đi bộ, hiệu ứng `chaosTraffic`, cột đèn tín hiệu 3D (`trafficLights.ts`), vạch qua đường zebra (`markings.ts`), tòa nhà 3D + Thư viện Tạ Quang Bửu (`buildings.ts`), và bảng điều khiển đèn TĐN.
- **Công cụ phụ trợ**: `net-build/` (trình sửa route SVG trực quan), `way-id-map.html` (tra cứu Way ID).

## 3. Ràng buộc & Lưu ý nóng
- **KHÔNG** dùng `python -c "..."`; luôn ghi script tạm vào `scripts/script.py` rồi chạy `python scripts/script.py`.
- **Tách hình học 3D vs SUMO**: `export_map()` phải lấy hình học mặt đường từ `build_visual_net()` (chưa cắt nhỏ), giữ `networkId` và `dwellPoints` khớp `pilot.net.xml`.
- **Đồng bộ `SCENARIOS`**: Giá trị `SCENARIOS` trong `simulation.py` (`normal` 1200/100/1000, `morning` 3200/280/2600, `noon` 3400/300/2800, `afternoon` 3200/280/2600) mới hơn bảng trong `README.md` — luôn lấy `simulation.py` và `web/src/scenarios.ts` làm nguồn chuẩn.
- **Cấm ô tô vào hành lang nội bộ ĐHBK** (cổng Trần Đại Nghĩa & đường đôi) theo quy định HUST từ 1/4/2025.

## 4. Việc còn mở / Bước tiếp theo
- Chưa có tác vụ code dở dang. Sẵn sàng nhận yêu cầu sửa tính năng mới bằng quy trình Orient → Targeted Edit → Verify → Log & Sync.
