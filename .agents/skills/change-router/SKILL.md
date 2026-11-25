---
name: change-router
description: >-
  Use this skill at the start of any coding, bug-fix, or feature-modification task in the
  Digital Twin (Bách–Kinh–Xây) repository to locate the exact target files, functions,
  line ranges, cross-layer dependencies, and verification commands without reading the
  entire codebase.
---

# Change Router — Định Vị Nhanh Tác Vụ Sửa Đổi

Skill này giúp agent **tránh đọc lại toàn bộ dự án** khi sửa một tính năng hoặc đoạn mã nhỏ.

## Quy trình định vị (3 bước)

1. **Đọc trạng thái mới nhất (luôn làm trước)**
   - Đọc `.agents/memory/active-context.md` để biết lần cuối đã làm gì và có ràng buộc nóng nào không.
   - Nếu cần kiểm tra chi tiết lần sửa gần đây, chỉ đọc 5–10 mục đầu của `.agents/memory/changelog.md`.

2. **Ánh xạ yêu cầu → đúng file & khoảng dòng**
   - Mở `.agents/memory/codebase-map.md` để tìm dòng tương ứng với yêu cầu của người dùng.
   - Nếu yêu cầu liên quan tới các file lớn (`scripts/build_network.py`, `simulation.py`, `net-build/editor/app.js`, `web/src/main.ts`, `web/src/scene.ts`) hoặc cần truy vết hàm gọi chéo / phạm vi ảnh hưởng: kích hoạt skill `graphify` để truy vấn `graphify-out/` trước khi mở file.
   - Mở file mục tiêu bằng `read_file` **có giới hạn `StartLine` / `EndLine`** quanh hàm cần sửa.

3. **Kiểm tra điểm đồng bộ chéo trước khi sửa**
   - **Đổi kịch bản / lưu lượng mặc định**: kiểm tra đồng bộ giữa `simulation.py` (`SCENARIOS`) ↔ `web/src/scenarios.ts` ↔ `tests/test_simulation.py` ↔ `web/src/scenarios.test.ts`.
   - **Đổi lệnh WebSocket hoặc payload `snapshot`**: kiểm tra đồng bộ giữa `simulation.py` (`snapshot`, `set_*`) ↔ `run.py` (`handle_command`) ↔ `web/src/types.ts` ↔ `web/src/main.ts`.
   - **Đổi hình học mạng / làn / vạch qua đường / đèn 3D**: giữ nguyên Quy tắc 2 (`build_visual_net()` cho hình học 3D, khớp `networkId` và `dwellPoints` với `pilot.net.xml`) trong `scripts/build_network.py`, kiểm tra tương thích với `web/src/scene.ts`, `web/src/markings.ts`, `web/src/trafficLights.ts`.
   - **Đổi model 3D / hành vi trực quan**: chỉ đọc đúng module trong `web/src/` (`agentModels.ts`, `buildings.ts`, `camera.ts`, `chaosTraffic.ts`) và test `.test.ts` tương ứng.
   - **Đổi route trong `net-build/`**: chỉ thao tác trong `net-build/` trừ khi người dùng yêu cầu Apply vào `sumo/`.

## Ma trận lệnh kiểm chứng nhanh

| Phạm vi vừa sửa | Lệnh chạy kiểm chứng |
| :--- | :--- |
| `scripts/build_network.py` | `python -m unittest tests/test_network.py tests/test_surfaces.py -v` |
| `simulation.py` (logic thuần) | `python -m unittest tests/test_simulation.py -v` |
| `simulation.py` (TraCI / SUMO thật) | `$env:SUMO_INTEGRATION='1'; python -m unittest tests/test_simulation.py -v` |
| `run.py` | `python -m unittest discover -s tests -v` |
| `web/src/*` | `npm --prefix web test` và `npm --prefix web run build` |
| `net-build/*` | `python -m unittest discover -s net-build -p "test_*.py" -v` |

> Sau khi sửa và kiểm chứng xong, **bắt buộc** chuyển sang skill `context-sync` để ghi log và cập nhật ngữ cảnh.
