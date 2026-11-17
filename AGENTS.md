# Quy tắc Dự án Digital Twin (Bách–Kinh–Xây)

## 1. Thực thi lệnh Python tạm thời
- **TUYỆT ĐỐI KHÔNG** chạy lệnh Python inline dạng `python -c "..."` qua terminal.
- Khi cần chạy script kiểm tra, phân tích dữ liệu, tái tạo một phần cấu hình hoặc chạy test bằng Python:
  1. Ghi nội dung code vào file `scripts/script.py` (bằng công cụ `write_file` hoặc `edit_file`).
  2. Chạy lệnh cố định: `python scripts/script.py`.
  3. Đảm bảo `scripts/script.py` luôn nằm trong `.gitignore` để không làm bẩn git status.

## 2. Tách biệt Hình học Hiển thị 3D và Mạng Mô phỏng SUMO
- Mạng mô phỏng SUMO (`sumo/pilot.net.xml`) có thể chứa các nút tách giữa đoạn (`cross_*`, `med_*`), cầu nối dải phân cách và cạnh đi bộ nội khu để phục vụ logic tìm đường / sang đường.
- Khi xuất `web/public/map.json` qua `export_map()` trong `scripts/build_network.py`, phần hình học mặt đường (`roads`, `surfaces`, `junctions`, `campusPaths`) phải được sinh từ mạng hiển thị gốc chưa cắt nhỏ (`build_visual_net()`) để mặt đường 3D không bị răng cưa hoặc biến dạng tại nút giao, đồng thời vẫn giữ nguyên `networkId` và `dwellPoints` khớp với mạng mô phỏng.
