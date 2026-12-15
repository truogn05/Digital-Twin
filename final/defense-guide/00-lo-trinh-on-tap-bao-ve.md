# 00. Lộ trình Ôn tập Bảo vệ Đồ án & Bản đồ Cây Tổng thể

> **Mục tiêu của thư mục `final/defense-guide/`**: Giúp bạn làm chủ hoàn toàn kiến trúc, luồng chạy, mã nguồn (hàm/biến quan trọng), cách vẽ đồ họa 3D trên web và tự tin trả lời hoặc sửa code trực tiếp khi giảng viên hỏi trong buổi bảo vệ.

---

## 1. Bản đồ Cây Tư duy Tổng thể Dự án (Nhìn 1 lần nhớ cả hệ thống)

```text
DIGITAL TWIN BÁCH – KINH – XÂY
│
├── [1] TẦNG DỮ LIỆU NGOẠI TUYẾN (Chạy trước khi mở app)
│   ├── Đầu vào: map/map.osm (đường sá) + map/overture-*.geojson (nhà, đất, nước)
│   ├── Bộ biên dịch: scripts/build_network.py (3.909 dòng)
│   └── TÁCH MẠNG ĐÔI (điểm ăn điểm kiến trúc số 1!)
│       ├── Nhánh SUMO (cắt nút cross_/med_, cấm ô tô nội khu, 1 nút đèn TĐN)
│       │   └── Xuất: sumo/pilot.net.xml + pilot.routes.json (625 tuyến) + pilot.sumocfg + pilot.types.rou.xml (11 vType)
│       └── Nhánh Hiển thị 3D (build_visual_net: KHÔNG cắt nút, bo góc mượt, Shapely union giữ lỗ)
│           └── Xuất: web/public/map.json (876 KB, 1.654 công trình, 26 ghế đá, 78 dwellPoints, 7 cổng, 30 hàng rào, 472 cây)
│
├── [2] TẦNG BACKEND & MÔ PHỎNG VI MÔ (Python + SUMO)
│   ├── run.py (396 dòng): CLI (--web / --headless / Tkinter)
│   │   ├── HTTP Server (:5173) -> phát web/dist/ (không cache map.json)
│   │   └── WebSocket Server (:8765) -> nhận 8 lệnh JSON, phát snapshot 5–10 Hz
│   └── simulation.py (1.688 dòng): Lớp Simulation điều khiển SUMO qua TraCI
│       ├── Cấu hình SL2015 sublane (0,64 m) + striping (0,52 m) + time-to-teleport = -1
│       ├── 4 Kịch bản (normal / morning / noon / afternoon) + chuyển tiếp mượt 24s
│       ├── Điều tiết phát sinh (compute_spawn_throttle) tránh tràn mạng
│       ├── Va chạm nhẹ nội khu (_resolve_campus_collisions) + miễn phanh sát cổng TĐN
│       ├── Đèn ngã tư TĐN GS_283127795: 3 chế độ (fixed / adaptive Max-Pressure / manual)
│       └── Ghép 78 người ngồi ghế đá (select_dwell_entities, không tốn tài nguyên SUMO)
│
├── [3] TẦNG FRONTEND WEB 3D (Three.js + TypeScript + Vite)
│   ├── Điều phối UI & Kết nối: main.ts (Sidebar, đèn TĐN, HUD), startup.ts (khớp networkId, focus)
│   ├── Nhạc trưởng 3D: scene.ts (TrafficScene — vòng lặp 60 FPS, xếp lớp cao độ Y, raycast)
│   ├── Lớp Cảnh quan & Hạ tầng Tĩnh (dựng 1 lần khi tải map.json)
│   │   ├── buildings.ts (7.083 dòng): 1.654 công trình -> gộp vào 17 bucket vật liệu tĩnh + pickingMesh + BuildingNavData
│   │   │   ├── Dựng chi tiết cao: C1 + Quảng trường C1, Thư viện TQB, C7 + Hầm B1, Cụm D (D3/D3-5/D5/D7/D9), Cụm C3–C10
│   │   │   └── Còn lại: khối trắng cắt tầng (HUST) / khối xám (ngoài trường)
│   │   ├── streetscape.ts: Vỉa hè đùn khối 0,30m (terrazzo), 3 đảo dải phân cách, 5 bồn cây D3, đèn đường, thùng rác
│   │   ├── markings.ts: 284 vạch kẻ + 50 mũi tên QCVN 41:2019 + 4 vạch zebra
│   │   ├── campusStructures.ts: 30 hàng rào + 7 cổng trường (Parabol, Cổng TĐN, KTX, Nhà xe D3-D5)
│   │   ├── trafficLights.ts: 2 cột chữ L (4 tay vươn) + 8 trụ đi bộ đổi màu thực thời theo SUMO
│   │   └── benches.ts: 26 ghế đá 3 chỗ ngồi (InstancedMesh)
│   ├── Lớp Giao thông Động (cập nhật 60 FPS)
│   │   ├── spatial.ts: đổi tọa độ cản trước -> tâm hình học + nội suy cung góc ngắn nhất
│   │   ├── chaosTraffic.ts: RoadSurfaceMask (0,4 m/ô) -> xe máy dàn 3–4 hàng, tìm khe trống, không leo vỉa hè
│   │   └── agentModels.ts: InstancedMesh vertex-color (người 1,644m, ngồi ghế, xe máy 1,54m, ô tô)
│   └── Điều khiển & Nhập vai
│       ├── Bird Mode: camera.ts (pan 1:1 mặt đất, orbit quanh điểm bấm, zoom về con trỏ)
│       └── Street Mode: streetPlayerModel.ts (avatar thể dục HUST 1,64m) + streetWorld.ts (va chạm đa tầng, hầm B1) + streetController.ts (WASD/Shift/Space/E/R)
│
└── [4] CÔNG CỤ PHỤ TRỢ & KIỂM THỬ
    ├── net-build/: Công cụ web chỉnh sửa route bằng SVG + compiler + validate SUMO
    ├── scripts/build_way_id_map.py -> way-id-map.html (tra cứu OSM Way ID)
    └── 121 test tự động: tests/ (Python) + net-build/test_net_build.py + web/src/*.test.ts (TypeScript)
```

---

## 2. Thứ tự Đọc 5 Tài liệu Ôn tập (Nên học trong 2–3 tiếng)

1. **`01-cay-kien-truc-va-luong-du-lieu.md`** *(25 phút)*: Học thuộc cây thư mục, cây phụ thuộc giữa các file, chuyện gì xảy ra từng mili-giây từ lúc gõ `python run.py --web` cho đến khi xe chạy mượt 60 FPS trên màn hình.
2. **`02-ban-do-ham-va-bien-quan-trong.md`** *(30 phút)*: Mở song song với IDE khi ôn. Nắm tên file → tên hàm → tên biến/hằng số chính để thầy hỏi bất kỳ hàm nào là bật ra ngay.
3. **`03-giai-thich-do-hoa-3d-web.md`** *(45 phút — CỰC QUAN TRỌNG)*: Hiểu cặn kẽ cách vẽ 3D trên web (không dùng file `.glb`, quy đổi tọa độ, chống z-fighting, `GeometryBuckets`, `mergeGeometries`, `InstancedMesh`, `CanvasTexture`, `LatheGeometry`, cách dựng từng tòa C1/C7/TQB/D3-D9 và nhân vật/xe).
4. **`04-kich-ban-sua-code-truc-tiep.md`** *(30 phút)*: Thực hành trước 15 kịch bản live-coding hay bị thầy yêu cầu sửa ngay tại buổi bảo vệ (đổi lưu lượng, đổi màu tòa nhà, đổi tốc độ xe, đổi thời lượng đèn, chỉnh tốc độ chạy/nhảy Street Mode...).
5. **`05-ngan-hang-cau-hoi-bao-ve-qa.md`** *(40 phút)*: Tự đọc câu hỏi, che đáp án, tập trả lời thành lời 35+ câu hỏi phản biện từ dễ đến hóc búa.

---

## 3. Chiến thuật Trình diễn Demo 5 Phút trước Giảng viên

1. **Phút 1 — Tổng quan Bird View & Ngã tư Cổng TĐN**: Bấm `Bắt đầu` ở kịch bản `Sáng`, chỉ cho thầy thấy xe máy dàn 3–4 hàng qua cổng TĐN, ô tô không vào Đường đôi (theo quy định HUST), đèn 3D ngã tư đổi màu đồng bộ theo SUMO.
2. **Phút 2 — Điều khiển trực tiếp Đèn TĐN & Chuyển kịch bản mượt**:
   - Đổi đèn sang chế độ **Thông minh (`adaptive`)** hoặc **Thủ công (`manual`)** ép chuyển pha → chỉ pha vàng an toàn `3 s` và hàng chờ cập nhật theo thời gian thực.
   - Đổi kịch bản `Sáng → Chiều` → chỉ thanh tiến độ **Chuyển tiếp mượt 24s** không reset đồng hồ.
3. **Phút 3 — Tham quan Kiến trúc 3D & Picking**: Bấm vào Thư viện Tạ Quang Bửu, C1, C7, D3 để hiện khung chọn ôm sát khối thật và thẻ thông tin tòa nhà.
4. **Phút 4 — Chuyển sang Chế độ Đường phố (Street Mode)**:
   - Xuất phát bên trái Cổng TĐN với nhân vật đồng phục thể dục HUST (so sánh chiều cao ngang bằng người đi bộ SUMO).
   - Đi bộ qua Quảng trường Thư viện (ngồi thử ghế đá bằng `E`), leo cầu thang `D3`/`D5` lên tầng 2 đi qua **thang chéo `D5–D7`** và **cầu nối mở `D7–D9`**, hoặc đi thẳng xuống **Hầm gửi xe B1 tòa `C7`**.
5. **Phút 5 — Mở nhanh công cụ `net-build/` hoặc chỉ kết quả thực nghiệm**: Chốt bằng bảng so sánh `fixed` vs `adaptive` (Sáng tăng `+37,1%` vận tốc, giảm `-39,6%` xe dừng; phân tích trung thực lý do Trưa suy giảm và hướng cải tiến).
