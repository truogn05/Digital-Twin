# Báo cáo LaTeX Chuẩn HUST (`final/latex/`)

Báo cáo đồ án học phần **Project III** được dựng theo mẫu luận văn/đồ án Đại học Bách khoa Hà Nội (`ledangquangdangquang/GraduationThesisTemplate`) với thông tin cá nhân đã cấu hình sẵn trong `main.tex`:

- **Sinh viên thực hiện**: Nguyễn Hữu Trường — MSSV: `20235447` (`Kĩ thuật Máy tính 01`)
- **Đơn vị**: Trường Công nghệ Thông tin và Truyền thông — Đại học Bách khoa Hà Nội
- **Giảng viên hướng dẫn**: TS. Nguyễn Kim Khánh
- **Học phần**: Project III

## Cấu trúc thư mục

```text
final/latex/
├── main.tex                                 # Tệp gốc (khai báo thông tin, macro ảnh/sơ đồ & gọi 9 chương)
├── main.pdf                                 # Bản PDF đã biên dịch hoàn chỉnh
├── thesis-config.cls                        # Lớp định dạng chuẩn HUST
├── build.ps1                                # Script tự động biên dịch 4 lượt (pdflatex + bibtex + pdflatex x2)
├── outline-bao-cao-cuoi-ky-digital-twin.md  # Dàn ý gốc đối chiếu
├── MoDau/                                   # Bìa, Lời cam đoan, Lời cảm ơn, Tóm tắt VI/EN, Mục lục, Danh mục
├── NoiDung/                                 # Chuong1.tex .. Chuong9.tex (đủ 9 chương theo dàn ý)
├── KetThuc/                                 # TaiLieuThamKhao.bib, TaiLieuThamKhao.tex, PhuLuc.tex (A–H)
├── data/                                    # scenarios_series.csv, tls_compare_series.csv cho biểu đồ pgfplots
├── diagrams/                                # Mã nguồn 13 sơ đồ (/diagram-skills: .d2, .mmd, .puml)
└── Images/
    ├── Logo_Hust.png                        # Quốc huy / Logo ĐHBK Hà Nội
    ├── diagrams/                            # 13 ảnh PNG độ phân giải cao đã render từ diagrams/
    └── screenshots/                         # Thả ảnh chụp màn hình 1920x1080 vào đây để tự động thay khung giữ chỗ
```

## Cách biên dịch lại PDF

Mở PowerShell tại gốc dự án hoặc trong `final/latex/` và chạy:

```powershell
.\final\latex\build.ps1
```

## Thay ảnh chụp màn hình Web 3D thật (không cần sửa `.tex`)

Macro `\screenshotfigure` trong `main.tex` tự động kiểm tra thư mục `final/latex/Images/screenshots/`. Bạn chỉ cần đặt đúng tên tệp PNG (`1920×1080`) liệt kê trong **Phụ lục H** (`fig-1-1-bird-view.png`, `fig-6-1-tdn-intersection.png`, `fig-6-3-c1-plaza.png`, `fig-6-4-library-tqb.png`, `fig-6-5-c7-basement.png`, `fig-6-6-d-cluster.png`, `fig-6-7-chaos-compare.png`, `fig-7-1-street-mode.png`, `fig-7-2-netbuild-editor.png`) rồi chạy lại `.\final\latex\build.ps1`.
