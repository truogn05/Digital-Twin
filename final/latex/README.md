# Báo cáo LaTeX Đồ án Project III (`final/latex/`)

Báo cáo đồ án học phần **Project III** được biên dịch bằng **XeLaTeX** với phông chữ **Times New Roman**, lề một mặt (`oneside`: trái 3,0 cm, phải 2,0 cm, trên 2,5 cm, dưới 2,5 cm) và trang bìa theo bố cục báo cáo `baocao.docx`:

- **Sinh viên thực hiện**: Nguyễn Hữu Trường (MSSV: `20235447`, lớp `Kĩ thuật Máy tính 01`)
- **Đơn vị**: Trường Công nghệ Thông tin và Truyền thông, Đại học Bách khoa Hà Nội
- **Giảng viên hướng dẫn**: TS. Nguyễn Kim Khánh
- **Học phần**: Project III

## Cấu trúc thư mục

```text
final/latex/
├── main.tex                       # Tệp gốc (khai báo thông tin, macro ảnh và 6 chương)
├── main.pdf                       # Bản PDF đã biên dịch hoàn chỉnh
├── thesis-config.cls              # Lớp định dạng XeLaTeX + Times New Roman + oneside
├── build.ps1                      # Tập lệnh biên dịch 4 lượt (xelatex + bibtex + xelatex x2)
├── MoDau/                         # Bìa, Lời cảm ơn, Mở đầu, Cam đoan, Mục lục, Danh mục
├── NoiDung/                       # Chuong1.tex .. Chuong6.tex (6 chương)
├── KetThuc/                       # KetLuan.tex, TaiLieuThamKhao.bib/.tex, PhuLuc.tex (A-C)
├── data/                          # scenarios_series.csv, tls_compare_series.csv
├── diagrams/                      # Mã nguồn 9 sơ đồ hiện hành (8 D2 .d2 + 1 Mermaid .mmd)
└── Images/
    ├── Logo_Hust_Docx.png         # Logo đúng kích thước (2,99 cm x 4,42 cm) từ baocao.docx
    ├── diagrams/                  # 8 ảnh PNG độ phân giải cao đã render từ diagrams/
    └── screenshots/               # Đặt 5 ảnh chụp màn hình vào đây để thay khung giữ chỗ
```

## Cách biên dịch lại PDF

Mở PowerShell tại thư mục gốc dự án và chạy:

```powershell
.\final\latex\build.ps1
```

## Thay ảnh chụp màn hình Web 3D thật

Macro `\screenshotfigure` trong `main.tex` tự động kiểm tra thư mục `final/latex/Images/screenshots/`. Chỉ cần đặt đúng 5 tệp PNG liệt kê ở **Phụ lục C** (`fig-5-1-overview.png`, `fig-5-2-tdn.png`, `fig-5-3-buildings.png`, `fig-5-4-chaos.png`, `fig-5-5-street.png`) rồi chạy lại `.\final\latex\build.ps1`.
