# Thư mục báo cáo dự án (`baocao/`)

Thư mục này lưu trữ toàn bộ các phiên bản báo cáo kỹ thuật của dự án Digital Twin giao thông khu vực Bách - Kinh - Xây theo mốc thời gian. Mỗi đợt xuất báo cáo được đặt trong một thư mục con riêng theo quy ước `YYYY-MM-DD_ten-bao-cao/` để đối chiếu và xem lại lịch sử mà không ghi đè bản cũ.

## Danh mục các phiên bản báo cáo

| Ngày lập | Thư mục | Phạm vi nội dung | Tệp đầu ra |
| :--- | :--- | :--- | :--- |
| 2026-12-03 | `2026-12-03_bao-cao-tong-hop/` | Báo cáo tổng hợp từ giai đoạn khởi tạo (03/11/2026) đến phiên bản có cụm giảng đường nhà D và Chế độ đường phố góc nhìn thứ 3 | `main.pdf` |
| 2026-12-10 | `2026-12-10_bao-cao-tuan-sumo-canh-quan/` | Báo cáo tuần 03/12–10/12 tập trung vào hệ thống mô phỏng SUMO và cảnh quan / kiến trúc 3D hiện tại (C7 hầm B1, Thư viện TQB, cụm nhà D/C, nhân vật đường phố) | `main.pdf` |

## Quy ước lưu trữ cho các đợt báo cáo sau

1. Tạo thư mục mới theo định dạng `YYYY-MM-DD_mo-ta-ngan/` (ví dụ `2026-12-15_danh-gia-den-adaptive/`).
2. Tổ chức bên trong thống nhất gồm `main.tex`, `chapters/`, `data/`, `figures/` và `build.ps1`.
3. Cập nhật thêm 1 dòng vào bảng danh mục ở đầu tệp này để theo dõi tiến độ theo thời gian.

## Cách biên dịch LaTeX

Mở PowerShell tại thư mục phiên bản báo cáo cần xuất và chạy:

```powershell
.\build.ps1
```

Script gọi `xelatex` hai lượt liên tiếp để cập nhật mục lục, danh mục bảng biểu, hình ảnh và tham chiếu chéo.
