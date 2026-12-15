# Thư mục Hoàn thiện Dự án (`final/`) — Digital Twin Bách–Kinh–Xây

Thư mục này là khu vực tập trung toàn bộ hồ sơ chuẩn bị cho giai đoạn hoàn thiện đồ án, viết báo cáo LaTeX chính thức và ôn tập bảo vệ trước giảng viên.

## Cấu trúc thư mục

```text
final/
├── README.md                                     # Tệp chỉ mục tổng này
├── docs/                                         # Bộ hồ sơ kỹ thuật A–Z (dùng để đưa cho Agent lập dàn ý báo cáo)
│   ├── 00-index-for-outline-agent.md             # Tóm tắt điều hành & hướng dẫn đọc cho Agent lập dàn ý
│   ├── 01-tong-quan-va-lich-su-du-an.md          # Bài toán, mục tiêu, phạm vi, công nghệ & tiến trình xây dựng từ đầu
│   ├── 02-pipeline-du-lieu-va-mang-sumo.md       # OSM/Overture -> build_network.py -> Kiến trúc tách mạng đôi, 625 routes, map.json
│   ├── 03-dong-co-mo-phong-sumo-va-backend.md    # simulation.py & run.py: TraCI, SL2015, 4 kịch bản, đèn TĐN 3 chế độ, WebSocket
│   ├── 04-frontend-web-3d-va-do-hoa.md           # Three.js + TS: hệ tọa độ, xếp lớp Y, cảnh quan, 1.654 công trình thủ tục, chaosTraffic, agentModels
│   ├── 05-che-do-duong-pho-va-cong-cu-phu-tro.md # Chế độ Đường phố góc nhìn thứ 3 (street*), trình biên tập route SVG (net-build/), way-id-map
│   ├── 06-ket-qua-thuc-nghiem-va-kiem-thu.md     # Benchmark SUMO 600s (fixed vs adaptive), kết quả chạy thực tế toàn bộ test suite
│   └── 07-kiem-tra-va-de-xuat-hoan-thien.md      # BÁO CÁO AUDIT: các điểm lệch đồng bộ, lỗi test, thiếu sót & danh sách việc cần làm
├── defense-guide/                                # Bộ tài liệu ôn tập & bảo vệ đồ án với giảng viên
│   ├── 00-lo-trinh-on-tap-bao-ve.md              # Lộ trình học nhanh + bản đồ cây tổng thể toàn dự án
│   ├── 01-cay-kien-truc-va-luong-du-lieu.md      # Cây thư mục, cây module, cây luồng khởi động & vòng lặp dữ liệu
│   ├── 02-ban-do-ham-va-bien-quan-trong.md       # Từ điển tra cứu nhanh file -> class -> hàm -> biến/hằng số quan trọng
│   ├── 03-giai-thich-do-hoa-3d-web.md            # Giải thích chi tiết cách vẽ 3D trên web (tòa nhà, xe, người, đèn, cổng, cảnh quan, avatar)
│   ├── 04-kich-ban-sua-code-truc-tiep.md         # Cẩm nang sửa code tại chỗ theo yêu cầu của thầy (live-coding defense)
│   └── 05-ngan-hang-cau-hoi-bao-ve-qa.md         # Ngân hàng 35+ câu hỏi phản biện từ cơ bản đến chuyên sâu + hướng trả lời
└── latex/                                        # Thư mục riêng dành cho mã nguồn LaTeX báo cáo hoàn thiện
    └── README.md                                 # Quy ước cấu trúc LaTeX & hướng dẫn biên dịch XeLaTeX
```

## Cách sử dụng nhanh

1. **Khi gửi cho Agent khác lập dàn ý báo cáo**: Đưa toàn bộ thư mục `final/docs/` (bắt đầu từ `final/docs/00-index-for-outline-agent.md`).
2. **Khi rà soát các lỗi cần sửa trước khi chốt bản cuối**: Đọc kỹ `final/docs/07-kiem-tra-va-de-xuat-hoan-thien.md`.
3. **Khi ôn tập chuẩn bị bảo vệ trước thầy**: Học tuần tự từ `00` đến `05` trong `final/defense-guide/`.
4. **Khi bắt đầu viết báo cáo LaTeX chính thức**: Đặt mã nguồn `.tex`, ảnh chụp màn hình và dữ liệu biểu đồ vào `final/latex/`.
