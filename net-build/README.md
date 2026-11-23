# `net-build/` — Trình Chỉnh sửa Route SUMO Trực quan

Công cụ web cục bộ nâng cấp từ `way-id-map.html`, đồng bộ toàn bộ mạng `sumo/pilot.net.xml` và các route SUMO (`motorcycle`, `car`, `pedestrian`) để chỉnh sửa trực tiếp trên bản đồ SVG và xuất file XML.

> Toàn bộ mã nguồn, dữ liệu lưu nháp, lịch sử và bản sao lưu nằm hoàn toàn trong thư mục `net-build/`, không tự ý chỉnh sửa các file trong dự án gốc.

## Khởi chạy nhanh

Mở PowerShell tại thư mục gốc dự án:

```powershell
python net-build/server.py
```

Trình duyệt sẽ tự mở tại <http://127.0.0.1:8787> (có thể đổi cổng bằng `--port 8790` hoặc tắt tự mở trình duyệt bằng `--no-browser`).

## Sự khác biệt giữa 2 nút `Save` và `Apply`

| Nút | Tác động | File được ghi |
|---|---|---|
| **💾 Save** (`Ctrl+S`) | **Chỉ lưu trong `net-build/`**, **KHÔNG** ảnh hưởng dự án gốc | `net-build/custom_routes.xml`, `net-build/history/custom_routes_*.xml`, `net-build/preview.rou.xml`, `net-build/pilot.routes.preview.json` |
| **🚀 Apply** | **Sửa trực tiếp dự án gốc** để `python run.py --web` dùng ngay (có hộp thoại xác nhận & tự sao lưu bản gốc vào `net-build/backup_original/`) | Ghi `sumo/pilot.routes.json` (chỉ các route đang bật) + cập nhật `routesSha256` trong `sumo/pilot.manifest.json` |

Nếu đã lỡ bấm **Apply** và muốn quay lại đúng trạng thái ban đầu của dự án gốc, mở **☰ File → ⏪ Khôi phục bản gốc sumo/ từ backup** (hoặc chạy `python net-build/route_compiler.py --restore`).

## Các chế độ chỉnh sửa trên bản đồ

- **Phím `1` — 🖱️ Chọn**: Bấm vào route để bật/tắt, đảo chiều, thêm chiều ngược, chỉnh `inCoreFocus` / `flowDir` / `subkind` / trọng số / ghi chú; bấm vào đường để xem Way ID, chiều edge, gắn Way Note hoặc lọc toàn bộ route đi qua đường đó; kéo chấm trắng để chỉnh đỉnh mũi tên vẽ tay.
- **Phím `2` — 🛤️ + 1 Đường**: Chọn loại đối tượng (`🏍️`/`🚗`/`🚶`), phạm vi (`Toàn tuyến Way` hoặc `Chỉ 1 Edge`) và chiều (`Xuôi`, `Ngược`, `Cả 2 chiều`), bấm vào đường để tạo ngay route SUMO hợp lệ.
- **Phím `3` — 📍 Vẽ Route**: Bấm lần lượt các cạnh đầu → trung gian → cuối; server gọi `sumolib` tìm đường ngắn nhất hợp lệ theo `vClass` và hiển thị preview có mũi tên. Nhấn `Enter` để lưu, `Backspace` lùi chặng, `Esc` hủy.
- **Phím `4` — ➡️ Vẽ Mũi tên**: Vẽ hướng tùy ý bằng đường thẳng 2 điểm hoặc gấp khúc nhiều điểm có đầu mũi tên + nhãn + màu sắc. Có thể giữ làm lớp phác thảo lưu trong XML hoặc bấm **✨ Chuyển thành Route SUMO** để tự snap vào các cạnh hợp lệ gần nhất.
- **Phím `5` — 📌 Gắn Note**: Bấm vị trí bất kỳ trên bản đồ để cắm ghim ghi chú theo tọa độ SUMO `(x, y)` kèm thẻ phân loại (`cổng`, `bãi xe`, `điểm nghẽn`, `ý tưởng`, `cần sửa mạng`).

## Lệnh CLI tiện ích

```powershell
# Khởi tạo / cập nhật snapshot mạng & custom_routes.xml trong net-build/
python net-build/route_compiler.py --init

# Kiểm tra cấu trúc toàn bộ route đang bật
python net-build/route_compiler.py --validate

# Kiểm định thật bằng SUMO headless (3600s)
python net-build/route_compiler.py --validate-sumo

# Áp dụng net-build/custom_routes.xml vào dự án gốc (giống nút Apply)
python net-build/route_compiler.py --apply

# Khôi phục dự án gốc từ backup_original/
python net-build/route_compiler.py --restore

# Mở preview.rou.xml trực tiếp trong SUMO GUI để xem thử mà không cần Apply
sumo-gui -n sumo/pilot.net.xml -r sumo/pilot.types.rou.xml,net-build/preview.rou.xml

# Chạy bộ kiểm thử tự động của net-build (an toàn, chạy trong thư mục tạm)
python -m unittest discover -s net-build -p "test_*.py" -v
```
