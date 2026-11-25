# Quy tắc Dự án Digital Twin (Bách–Kinh–Xây)

> File này là **bộ quy tắc gốc & bảng định tuyến** cho AI Agent (luôn nạp đầu phiên). Giữ ngắn gọn; chi tiết kiến trúc, bản đồ hàm và lịch sử sửa đổi nằm trong `.agents/memory/`.

## 1. Thực thi lệnh Python tạm thời
- **TUYỆT ĐỐI KHÔNG** chạy lệnh Python inline dạng `python -c "..."` qua terminal.
- Khi cần chạy script kiểm tra, phân tích dữ liệu, tái tạo một phần cấu hình hoặc chạy test bằng Python:
  1. Ghi nội dung code vào file `scripts/script.py` (bằng công cụ `write_file` hoặc `edit_file`).
  2. Chạy lệnh cố định: `python scripts/script.py`.
  3. Đảm bảo `scripts/script.py` luôn nằm trong `.gitignore` để không làm bẩn git status.

## 2. Tách biệt Hình học Hiển thị 3D và Mạng Mô phỏng SUMO
- Mạng mô phỏng SUMO (`sumo/pilot.net.xml`) có thể chứa các nút tách giữa đoạn (`cross_*`, `med_*`), cầu nối dải phân cách và cạnh đi bộ nội khu để phục vụ logic tìm đường / sang đường.
- Khi xuất `web/public/map.json` qua `export_map()` trong `scripts/build_network.py`, phần hình học mặt đường (`roads`, `surfaces`, `junctions`, `campusPaths`) phải được sinh từ mạng hiển thị gốc chưa cắt nhỏ (`build_visual_net()`) để mặt đường 3D không bị răng cưa hoặc biến dạng tại nút giao, đồng thời vẫn giữ nguyên `networkId` và `dwellPoints` khớp với mạng mô phỏng.

## 3. Giao thức Đọc Ngữ cảnh (Chống đọc lại toàn bộ dự án)
- **KHÔNG** đọc toàn bộ file lớn (`scripts/build_network.py` ~3.2k dòng, `simulation.py` ~1.7k dòng, `net-build/editor/app.js` ~2.2k dòng, `web/src/*.ts`) khi chỉ sửa một tính năng hoặc đoạn mã nhỏ.
- **Đầu mỗi tác vụ**, đi đúng thứ tự:
  1. Đọc `.agents/memory/active-context.md` để nắm trạng thái hiện tại, lần cuối làm gì và các lưu ý nóng.
  2. Tra **Bảng Định tuyến Nhanh** bên dưới hoặc `.agents/memory/codebase-map.md` (kết hợp skill `graphify` / `change-router` để truy vết quan hệ hàm & phạm vi ảnh hưởng).
  3. Chỉ đọc đúng file và khoảng dòng (`StartLine`/`EndLine`) cần thiết.
  4. Với thay đổi nhiều file hoặc cần quy trình kiểm thử chuẩn, đọc `.agents/memory/workflow.md`.

## 4. Bảng Định tuyến Nhanh (Sửa gì → Ở đâu)

| Cần sửa / kiểm tra | File chính | Kiểm chứng nhanh |
| :--- | :--- | :--- |
| Mạng SUMO, OSM clip, làn đường, cầu dải phân cách, vạch qua đường, `map.json` | `scripts/build_network.py` | `python scripts/build_network.py` & `python -m unittest tests/test_network.py tests/test_surfaces.py -v` |
| Logic mô phỏng TraCI, `SCENARIOS`, trọng số route, spawn throttle, đèn TĐN (`fixed`/`adaptive`/`manual`), va chạm nội khu | `simulation.py` | `python -m unittest tests/test_simulation.py -v` (thêm `$env:SUMO_INTEGRATION='1'` khi sửa TraCI) |
| CLI (`--web`, `--headless`), HTTP/WebSocket server, Tkinter desktop | `run.py` | `python tests/check_web.py` (khi server đang chạy) |
| Sidebar web, nút điều khiển, kịch bản/lưu lượng UI, đèn TĐN UI, WebSocket client | `web/src/main.ts`, `web/src/style.css` | `npm --prefix web test` & `npm --prefix web run build` |
| Cảnh 3D Three.js, nạp `map.json`, vẽ traffic & chọn tòa nhà | `web/src/scene.ts`, `web/src/startup.ts`, `web/src/spatial.ts` | `npm --prefix web test` & `npm --prefix web run build` |
| Model 3D xe máy/ô tô/người đi bộ & hoạt ảnh | `web/src/agentModels.ts`, `web/src/agentsPreview.ts` | `npm --prefix web run build` |
| Tòa nhà 3D, thư viện Tạ Quang Bửu, nhãn tòa nhà | `web/src/buildings.ts` | `npm --prefix web test` |
| Camera 3D (pan/orbit/zoom/limits) | `web/src/camera.ts` | `npm --prefix web test` |
| Hành vi trực quan xe máy/người đi bộ trên mặt đường | `web/src/chaosTraffic.ts` | `npm --prefix web test` |
| Cột đèn tín hiệu 3D & vạch sang đường zebra | `web/src/trafficLights.ts`, `web/src/markings.ts` | `npm --prefix web test` |
| Kiểu dữ liệu & metadata kịch bản Frontend | `web/src/types.ts`, `web/src/scenarios.ts` | Phải đồng bộ với `simulation.py` (`SCENARIOS`, `snapshot`) |
| Công cụ chỉnh sửa route SVG trực quan (`net-build/`) | `net-build/route_compiler.py`, `net-build/server.py`, `net-build/editor/app.js` | `python -m unittest discover -s net-build -p "test_*.py" -v` |
| Bản đồ tra cứu Way ID (`way-id-map.html`) | `scripts/build_way_id_map.py` | `python scripts/build_way_id_map.py` |

*(Bản đồ chi tiết đến từng hàm và khoảng dòng xem tại `.agents/memory/codebase-map.md`)*

## 5. Quy tắc Bắt buộc Ghi Log & Đồng bộ Sau Khi Sửa (Compound Engineering)
- Sau **mọi lần chỉnh sửa code, dữ liệu mạng hoặc cấu hình**, trước khi kết thúc phản hồi, agent **PHẢI** dùng skill `context-sync`:
  1. Thêm 1 mục mới lên **đầu** `.agents/memory/changelog.md` (Thời gian, Yêu cầu, Files & hàm đã sửa, Tóm tắt, Kết quả kiểm chứng, Lưu ý).
  2. Cập nhật `.agents/memory/active-context.md` (Lần cuối làm gì, trạng thái hiện tại, việc còn mở).
  3. Nếu thêm/xóa file hoặc thay đổi hàm/vùng dòng lớn: cập nhật `.agents/memory/codebase-map.md` và chạy `graphify update .` để đồng bộ `graphify-out/`.
  4. Nếu vừa gặp lỗi do ràng buộc ẩn hoặc bị người dùng nhắc nhở quy ước mới: đề xuất cập nhật thêm vào `AGENTS.md` để phiên sau không lặp lại.
