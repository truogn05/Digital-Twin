# Outline báo cáo cuối kỳ

Đề tài: Hệ thống bản sao số (Digital Twin) mô phỏng giao thông vi mô và cảnh quan 3D khu vực Bách-Kinh-Xây, trọng tâm là Cổng Trần Đại Nghĩa, Đường đôi Bách khoa và KTX của ĐHBK Hà Nội.

Mỗi chương bên dưới ghi nội dung cần viết, hình/bảng gợi ý, số liệu cần trích và slide tương ứng. Cuối file có khung slide, danh sách hình và bảng cần chuẩn bị, câu hỏi phản biện dự kiến và checklist trước khi nộp. Giải thích các thuật ngữ viết tắt và tiếng Anh nằm ở file `giai-thich-thuat-ngu.md`.

## 0. Phần đầu báo cáo

| Mục | Ghi chú |
| :--- | :--- |
| Trang bìa | Tên đề tài, nhóm, GVHD, lớp, học phần, thời gian |
| Lời cảm ơn | Vài dòng |
| Tóm tắt (VI và EN) | 200 đến 250 từ. Nêu bài toán, phương pháp (tách mạng đôi, SUMO SL2015, Three.js dựng thủ tục), kết quả chính (chạy nhanh gấp 9,9 đến 17,1 lần thời gian thực, 0 teleport, đèn adaptive tăng 37,1% vận tốc ở kịch bản Sáng) và hạn chế |
| Mục lục, danh mục hình, danh mục bảng | LaTeX tự sinh |
| Danh mục từ viết tắt | SUMO, TraCI, TLS, OSM, TĐN, HUST, SL2015, QCVN, vType, FPS, WS |

## Chương 1. Mở đầu

### 1.1. Bối cảnh và động lực
- Khu Bách-Kinh-Xây là một trong những điểm nóng giao thông của nội đô Hà Nội. Xe máy chiếm phần lớn dòng xe.
- Lưu lượng đổi theo ca học: sáng xe đổ vào các bãi gửi, trưa vào ra đan xen, chiều chiều di chuyển đảo ngược.
- Từ 1/4/2025, ĐHBK cấm ô tô đi qua Đường đôi Bách khoa và ra vào Cổng TĐN.
- `sumo-gui` chỉ cho góc nhìn 2D, khó quan sát kiến trúc và khó trình diễn cho người không chuyên.

### 1.2. Phát biểu bài toán
Xây dựng một Digital Twin cục bộ gồm bốn phần: mạng SUMO dựng từ dữ liệu mở, mô phỏng vi mô điều khiển được theo thời gian thực, trực quan 3D trên Web và chế độ nhập vai đi bộ trong cảnh 3D.

### 1.3. Mục tiêu
1. Dựng mạng giao thông từ OSM và Overture, giữ định danh gốc, áp quy định cấm ô tô nội khu và kiểm định toàn bộ lộ trình.
2. Mô phỏng vi mô tái lập được và điều khiển được khi đang chạy: đổi kịch bản không cần reset, đổi tốc độ x1/x2/x4, chỉnh lưu lượng từng loại tác nhân, đèn tín hiệu ba chế độ.
3. Web 3D đủ chi tiết nhưng nhẹ, không dùng file `.glb`, chạy khoảng 60 FPS.
4. Street Mode góc nhìn thứ ba.
5. Công cụ hỗ trợ và bộ kiểm thử tự động.

### 1.4. Phạm vi và giới hạn
- Vùng thí điểm `954,11 m × 984,90 m`, gồm 5 trục chính và nội khu ĐHBK, KTX.
- Lưu lượng và chu kỳ đèn là giả định theo khung giờ, chưa hiệu chuẩn bằng camera hay cảm biến. Cần nói rõ điều này ngay từ phần mở đầu.
- Chỉ điều khiển một nút đèn: `GS_283127795` (ngã tư Cổng TĐN).

### 1.5. Đóng góp chính
1. Kiến trúc tách mạng đôi (dual-network): một mạng cho SUMO, một mạng cho hiển thị, dùng chung `networkId`.
2. Bộ điều khiển đèn adaptive (Max-Pressure, Anti-Starvation, Gap-Out), có đánh giá cả khi nó thắng đèn cố định (kịch bản Sáng) lẫn khi thua (kịch bản Trưa).
3. Đồ họa 3D dựng hoàn toàn bằng thủ tục: 17 bucket `mergeGeometries`, `InstancedMesh`, kèm dữ liệu điều hướng đa tầng `BuildingNavData`.
4. Lớp trực quan hóa vi mô phía trình duyệt (`RoadSurfaceMask` và `chaosTraffic`) để xe máy dàn hàng tự nhiên mà không leo vỉa hè.
5. Street Mode, bộ công cụ (`net-build/`, `way-id-map`) và 121 test tự động.

### 1.6. Bố cục báo cáo
Mỗi chương một đoạn tóm tắt.

Hình/bảng: Hình 1.1 ảnh toàn cảnh (Bird View); Hình 1.2 bản đồ phạm vi 5 trục; Bảng 1.1 đối chiếu mục tiêu với chương đáp ứng.
Slide: 1 (bìa), 2 (bối cảnh và bài toán), 3 (mục tiêu và đóng góp).

## Chương 2. Cơ sở lý thuyết và công nghệ

### 2.1. Digital Twin trong giao thông đô thị
Khái niệm và các mức độ (mô hình, bóng, bản sao). Nói rõ đề tài đang ở mức nào.

### 2.2. Mô phỏng giao thông vi mô với SUMO
- Mô hình bám xe (car-following) và chuyển làn (lane-changing).
- SL2015 sublane (tham số `lateral-resolution`) cho phép nhiều xe máy chạy song song trong một làn.
- Mô hình người đi bộ `striping`.
- TraCI (điều khiển và subscription), `netconvert`, `sumolib`.

### 2.3. Điều khiển tín hiệu giao thông
- Đèn cố định (fixed-time) so với đèn thích ứng (actuated/adaptive).
- Max-Pressure, gap-out, anti-starvation, min/max green.

### 2.4. Dữ liệu bản đồ mở
OpenStreetMap (way, node, tag), Overture Maps (building, building_part, land, water), hệ chiếu UTM.

### 2.5. Đồ họa 3D thời gian thực trên Web
WebGL và Three.js, `InstancedMesh`, `mergeGeometries`, `CanvasTexture`, raycast picking, z-fighting.

### 2.6. Ngăn xếp công nghệ

| Tầng | Công nghệ | Vai trò |
| :--- | :--- | :--- |
| Mô phỏng | SUMO 1.28.0 | Dựng mạng, mô phỏng vi mô |
| Backend | Python 3.12, shapely, pyproj, websockets, Tkinter | Xử lý không gian, vòng lặp TraCI, WebSocket và HTTP |
| Frontend | TypeScript 5.9, Three.js 0.180, Vite 7.1 | Dựng 3D, giao diện |
| Công cụ | Vanilla JS, SVG, `http.server` | Biên tập lộ trình |
| Kiểm thử | `unittest`, Node test runner | Test các tầng |

Slide: 4 (công nghệ).

## Chương 3. Phân tích và thiết kế hệ thống

### 3.1. Yêu cầu hệ thống
- Chức năng: nạp mạng, sinh lưu lượng ba loại tác nhân, đổi kịch bản, điều khiển đèn, hiển thị 3D, Street Mode, biên tập lộ trình.
- Phi chức năng: chạy nhanh hơn thời gian thực ít nhất x4, tái lập được nhờ seed, nhẹ (không `.glb`), 60 FPS, kiểm tra được sự khớp dữ liệu giữa backend và frontend (`networkId`).

### 3.2. Kiến trúc tổng thể: 3 tầng và 2 công cụ phụ trợ
1. Tiền xử lý ngoại tuyến (`build_network.py`).
2. Mô phỏng và điều phối (`simulation.py`, `run.py`).
3. Hiển thị và tương tác (`web/src/`, 14 module).
4. Công cụ phụ trợ: `net-build/` và `build_way_id_map.py`.

Hình 3.1: sơ đồ khối (dữ liệu, SUMO, TraCI, server, WebSocket, Three.js).
Hình 3.2: sơ đồ triển khai (HTTP cổng `5173`, WebSocket cổng `8765`).

### 3.3. Luồng dữ liệu và giao thức
- Snapshot JSON gồm `status`, `networkId`, `runId`, `simTime`, `scenario`, `simSpeed`, `transition`, `demand`, `seed`, `entities`, `metrics`, `signals`, `trafficLight`.
- 8 lệnh WebSocket: `start`, `pause`, `resume`, `reset`, `set_demand`, `set_scenario`, `set_speed`, `set_tls`. Mọi tham số được kiểm tra trước khi áp dụng, nên lệnh sai không làm đổi trạng thái.
- Nhịp cập nhật: x1 là 5 Hz, x2 và x4 là 10 Hz.

Hình 3.3: sequence diagram của vòng lệnh và snapshot.
Bảng 3.1: danh sách lệnh WebSocket.

### 3.4. Đảm bảo dữ liệu khớp phiên bản
`networkId` là SHA-256 của `pilot.net.xml`, còn `routesSha256` là mã băm của `pilot.routes.json`. Backend và frontend đối chiếu hai giá trị này trước khi chạy để không dùng nhầm bản đồ cũ.

### 3.5. Tổ chức mã nguồn
Bảng số dòng theo module. Cần đo lại và dùng một con số tổng duy nhất cho frontend (xem checklist).

Slide: 5 (kiến trúc 3 tầng), 6 (giao thức và `networkId`).

## Chương 4. Xây dựng mạng giao thông và pipeline dữ liệu

### 4.1. Vì sao SUMO và 3D cần hình học khác nhau
SUMO cần các nút cắt giữa đoạn (`cross_*`, `med_*`) và micro-edge để người đi bộ băng đường và xe rẽ vào hầm. Nếu vẽ nguyên các nút đó lên 3D thì mặt đường bị méo và răng cưa tại mỗi điểm cắt. Three.js cần mặt đường liền khối.

### 4.2. Kiến trúc tách mạng đôi
Một nhánh cho mô phỏng (`pilot.net.xml`) và một nhánh cho hiển thị (`build_visual_net()` sinh ra `map.json`). Hai nhánh dùng chung `networkId`, `benches` và `dwellPoints`.

Hình 4.1: flowchart pipeline (có sẵn sơ đồ mermaid trong tệp 02).

### 4.3. Sáu bước của pipeline

| Bước | Nội dung | Điểm cần nêu |
| :--- | :--- | :--- |
| 1 | Lọc OSM và thêm 8 synthetic ways | 5 khung `CLIPS`, các nhóm way bắt buộc giữ, tổng 139 ways |
| 2 | `netconvert` và chỉnh plain XML | Cấm ô tô nội khu, chia đoạn midblock, xử lý nút C7, chỉ giữ 1 nút đèn |
| 3 | Cấu hình SL2015 và 11 `vType` | `step 0,2 s`, `lateral-resolution 0,64`, `time-to-teleport = -1` |
| 4 | Sinh và kiểm định 625 route | 246 xe máy, 46 ô tô, 333 người đi bộ; metadata `subkind`, `flowDir`, `flowRole` |
| 5 | Sinh hình học và xuất `map.json` | `unary_union` giữ lỗ dải phân cách, bo góc TĐN, 4 vạch zebra |
| 6 | Niêm phong manifest | SHA-256 |

### 4.4. Quy định giao thông đặc thù
Cấm lớp `passenger` trên `HUST_CORRIDOR`, `CAMPUS_SPINES`, `CAMPUS_BLUE_ROADS` và `KTX_PATHS`. Riêng Ngõ 30 Tạ Quang Bửu cho ô tô đi một chiều.

### 4.5. Mô hình tác nhân (11 vType)
Bảng 4.1 gồm 1 ô tô, 4 xe máy (`motorcycle`, `moto_fast`, `moto_filter`, `moto_slow`) và 6 người đi bộ, kèm `maxSpeed`, `length`, `width` và tính cách lái. Giải thích vì sao không dùng `latAlignment="arbitrary"`: xe bị kẹt ở các nhánh nội bộ rộng 1,6 m.

### 4.6. Xử lý điểm nghẽn trước hầm C7 (nút `11198039561`)
Đặt `priority="3"` cho trục `856290137`, `contPos="0"`, `keepClear="false"` trên micro-edge hầm và `lcCooperative="1.0"`. Kết quả ở kịch bản Sáng 600 s: chờ tối đa 2,6 s, không xe nào kẹt quá 45 s, không va chạm. Nên có ảnh hoặc số liệu trước và sau khi sửa.

### 4.7. Thống kê dữ liệu đầu ra
Bảng 4.2: 1.654 công trình (171 thuộc ĐHBK), 640 tim làn, 180 mặt đường và vỉa hè, 106 nút, 4 zebra, 284 vạch kẻ và 50 mũi tên, 30 hàng rào, 7 cổng, 26 ghế đá, 78 `dwellPoints`, 472 cây xanh, 3 đảo dải phân cách. `map.json` nặng 876 KB.

Slide: 7 (tách mạng đôi), 8 (pipeline và số liệu mạng), 9 (tác nhân và quy định cấm ô tô).

## Chương 5. Động cơ mô phỏng và điều khiển (backend)

### 5.1. Khởi chạy và các chế độ vận hành
Ba chế độ: `--web`, giao diện Tkinter (mặc định) và `--headless`. Chế độ headless xuất `summary.json`, `statistics.csv`, `tripinfo.xml` và `departures.jsonl` vào thư mục `runs/`.

### 5.2. Vòng lặp mô phỏng gồm 9 công đoạn
Cập nhật chuyển tiếp kịch bản, tính hệ số điều tiết phát sinh, phát sinh tác nhân, tiến một bước SUMO, đọc trạng thái và thống kê, xử lý xung đột nội khu, điều khiển đèn, ghép người ngồi ghế đá, xuất snapshot.

Cần nêu: nhu cầu được cộng dồn theo `credits[kind] += demand × scale × dt / 3600` nên không mất phần lẻ; TraCI subscription giúp đọc toàn bộ dữ liệu trong một lời gọi IPC; seed cố định cho kết quả tái lập.

Hình 5.1: flowchart của `Simulation.step()`.

### 5.3. Bốn kịch bản thời điểm

| Kịch bản | Xe máy/giờ | Ô tô/giờ | Người/giờ | dwellRatio |
| :--- | ---: | ---: | ---: | ---: |
| normal | 2.400 | 270 | 2.250 | 0,35 |
| morning | 5.400 | 495 | 4.500 | 0,55 |
| noon | 6.300 | 630 | 4.950 | 1,00 |
| afternoon | 5.400 | 495 | 4.500 | 0,40 |

Trọng số route thay đổi theo kịch bản: buổi sáng ưu tiên chiều vào ba bãi `D3_5`, `D7_9`, `C7` (trọng số tới 95), buổi chiều ưu tiên chiều ra Cổng TĐN (tới 105).

### 5.4. Chuyển tiếp mượt trong 24 giây
Công thức Hermite $s(t)=t^2(3-2t)$, chia ba chặng: 0 đến 35% rút kịch bản cũ về nền `normal` (85%), 35 đến 65% giữ nền để xả hết xe cũ trong nút giao, 65 đến 100% tăng dần lên kịch bản đích.

Hình 5.2: đồ thị ba trọng số `(w_from, w_neutral, w_to)` theo tiến độ.

### 5.5. Điều tiết phát sinh (`compute_spawn_throttle`)
Hàm `_crowd_scale(count, soft, hard)` giảm tuyến tính từ 1 về 0 trên 6 ngưỡng: xe và người quanh ngã tư TĐN, số xe đang chờ phát sinh, tổng xe, tổng người và tổng tác nhân đang chạy. Hệ số cuối cùng là giá trị nhỏ nhất trong các ngưỡng đó, nên mạng không bị tràn dù đặt lưu lượng rất lớn.

### 5.6. Xung đột nội khu và người ngồi ghế đá
- Xe máy chạy từ 1,5 m/s trở lên mà lại gần người đi bộ trong 1,5 m thì bị giảm tốc, người đi bộ dừng tạm, cooldown 5 s. Vùng bán kính 25 m quanh Cổng TĐN được miễn phanh để xe không khựng ở miệng cổng.
- Người băng đường giữa đoạn bị giới hạn tối đa 8 người cùng lúc. Khi Đường đôi đông (6 xe, tốc độ dưới 3,0 m/s), họ được chuyển sang tuyến đi bộ dọc vỉa hè.
- Người ngồi ghế đá được chọn theo `seed + 97` và `dwellRatio`, không dùng tài nguyên SUMO.

### 5.7. Đèn tín hiệu `GS_283127795`
Tám pha: bốn pha xanh (`tdn`, `campus`, `ktx`, `ped`) xen kẽ bốn pha chuyển (vàng 3 s, riêng pha 7 dài 5 s).

- Chế độ fixed: chu kỳ 24/18/10/10 s, tổng xanh 62 s cộng 14 s chuyển tiếp là 76 s. Có thể chỉnh từng pha trong khoảng 6 đến 60 s qua `setProgramLogic` mà không cần reset.
- Chế độ adaptive: đo hàng chờ (xe chạy dưới 2,2 m/s trong bán kính 115 m, người dưới 0,25 m/s trong bán kính 38 m), rồi tính áp suất từng nhánh.
  - Nhánh xe: $P_g = q_g(1+\frac{w_g}{30}) + 0{,}14\,w_g\,\mathbb{I}(q_g>0)$
  - Nhánh đi bộ: $P_{ped} = 0{,}28\,q_{ped}(1+\frac{w_{ped}}{40}) + 0{,}08\,w_{ped}\,\mathbb{I}(q_{ped}>0)$
  - `min_green` là 8/8/6/7 s, `max_green` là 36/32/20/12 s.
  - Chuyển pha khi nhánh đang xanh hết xe (gap-out), khi chạm `max_green`, hoặc khi một nhánh đã chờ từ 48 s hay hàng chờ mất cân bằng nặng.
- Chế độ manual: giữ xanh 999 s, mọi lệnh ép chuyển pha đều đi qua pha vàng.

Thuật toán 5.1: pseudocode `select_adaptive_next_group()`.
Hình 5.3: sơ đồ 8 pha và máy trạng thái chuyển pha.

Slide: 10 (vòng lặp và kịch bản), 11 (chuyển tiếp mượt và điều tiết), 12 (đèn ba chế độ).

## Chương 6. Trực quan hóa 3D trên Web (frontend)

### 6.1. Kiến trúc frontend
Bảng 6.1 liệt kê 14 module với số dòng và vai trò (`scene.ts`, `buildings.ts`, `chaosTraffic.ts`, `agentModels.ts`, `trafficLights.ts`...). Frontend không dùng framework UI và không nạp mô hình `.glb`. Bản build gồm khoảng 785 KB JS, 15,6 KB CSS và 876 KB `map.json`.

### 6.2. Hệ tọa độ và xếp lớp cao độ
- Công thức: $wx = x - x_0$, $wz = -(y - y_0)$, $yaw = -\theta\pi/180$. SUMO trả vị trí ở cản trước nên `bodyPosition()` lùi vào $L/2$ theo hướng đi để đặt khối 3D tại tâm.
- Các lớp theo trục Y từ thấp lên cao: nền đất `-0,15 m`, mặt đường `0,08 m`, vạch kẻ `0,112 đến 0,115 m`, vỉa hè lên tới `0,38 m`. Cách xếp này tránh nhấp nháy z-fighting.

Hình 6.1: mặt cắt ngang các lớp Y.
Bảng 6.2: cao độ từng lớp.

### 6.3. Cảnh quan đô thị
Vỉa hè đùn khối với gạch terrazzo (`CanvasTexture`), 3 đảo dải phân cách trồng cây, 5 bồn cây trước D3, vạch kẻ theo QCVN 41:2019 (zebra rộng 0,36 m), 30 dải hàng rào, 7 cổng trường, 26 ghế đá, 472 cây xanh. Đèn 3D đổi màu theo chuỗi pha `G/g/y/r` của SUMO.

### 6.4. Dựng thủ tục 1.654 công trình
- Gộp hình học vào 17 bucket vật liệu, mỗi bucket thành một mesh nhờ `mergeGeometries`.
- `pickingMesh` và mảng `faceToBuilding` ánh xạ từng mặt về đúng tòa khi bấm chọn. Khung chọn dùng `EdgesGeometry` ôm sát khối thật.
- `BuildingNavData` gồm `walkablePolys`, `stairRamps`, `wallSegments`, `cylinders`, `stepSeats`, `basementCutouts`, dùng cho Street Mode.
- Sáu nhóm công trình: Tòa C1 và Quảng trường C1, Thư viện Tạ Quang Bửu, tổ hợp C7 với hầm B1, cụm giảng đường D, cụm nhà C, và các công trình còn lại.

Hình 6.2 đến 6.6: ảnh từng công trình chính.
Bảng 6.3: số draw call khi dùng mesh riêng lẻ so với 17 mesh gộp. Chỉ đưa vào nếu có đo thật.

### 6.5. Hành vi xe máy phía hiển thị (`chaosTraffic.ts`)
- `RoadSurfaceMask` raster hóa đường, vỉa hè và dải phân cách thành lưới 0,4 m mỗi ô với 5 bit cờ.
- `computeChaoticPoses()` gán cho mỗi xe một bộ đặc trưng từ băm FNV-1a của `entity.id`, thử 7 độ lệch ngang từ `-1,1` đến `1,1 m` để tránh xe phía trước, dùng tìm kiếm nhị phân `clampLateral()` để không lấn vỉa hè, rồi đẩy tách các xe chồng nhau. Xe đã dừng thì đứng yên.
- `getPedestrianGroundY` nâng người đi bộ theo bề mặt: lòng đường `0,085 m`, vỉa hè `0,38 m`, dải phân cách `0,53 m`.
- Lớp này chỉ ảnh hưởng hiển thị, không ảnh hưởng số liệu SUMO.

Hình 6.7: so sánh xe máy xếp một hàng và dàn 3 đến 4 hàng.
Thuật toán 6.1: pseudocode `computeChaoticPoses`.

### 6.6. Hiển thị tác nhân
Người đi bộ cao khoảng 1,644 m, xe máy có người lái cao khoảng 1,54 m, ô tô sedan. Tất cả dùng `InstancedMesh` với vertex color. Màu xanh ngọc cho người ngồi ghế, màu đỏ khi có sự cố.

### 6.7. Camera và giao diện điều khiển
`MapCameraController` kéo bản đồ 1:1 theo mặt đất, xoay quanh điểm bấm và phóng to về con trỏ. Sidebar có điều khiển mô phỏng, kịch bản, tốc độ, đèn TĐN và thẻ thông tin tòa nhà.

Slide: 13 (tọa độ và xếp lớp), 14 (dựng thủ tục), 15 (chaosTraffic), 16 (ảnh 3D).

## Chương 7. Street Mode và công cụ phụ trợ

### 7.1. Street Mode góc nhìn thứ ba
- Chuyển từ Bird Mode (FOV 42°) sang góc nhìn sau vai (FOV 54°, `near = 0,15 m`) trong cùng cảnh đang chạy SUMO.
- Nhân vật (`streetPlayerModel.ts`): cao khoảng 1,64 m, khớp với người đi bộ SUMO, mặc đồng phục thể dục HUST, có 11 trạng thái hoạt ảnh.
- Vật lý và va chạm (`streetWorld.ts`): lưới băm ô 16 m để truy vấn va chạm nhanh, `sampleSupport` xác định mặt đứng nhiều tầng, bước lên tối đa 0,48 m, trượt dọc tường, va chạm với tác nhân SUMO, thu ngắn cần camera khi sát tường, đường xuống hầm B1 sâu `-3,0 m`.
- Điều khiển (`streetController.ts`): đi 3,4 m/s, chạy 6,2 m/s, chạy nhanh 8,6 m/s; trọng lực `-22 m/s²`, vận tốc nhảy `5,4 m/s`; coyote time 0,10 s và jump buffer 0,12 s. Phím WASD, Shift, F, Space, E, R, Esc.

Hình 7.1: ảnh Street Mode (leo tầng nhà D, hầm C7, ngồi ghế đá).
Bảng 7.1: phím điều khiển. Bảng 7.2: tham số vật lý.

### 7.2. Công cụ biên tập lộ trình `net-build/`
- `route_compiler.py` trích ảnh chụp mạng, chuyển đổi hai chiều giữa XML biên tập và `pilot.routes.json`, tìm đường ngắn nhất qua các waypoint, đảo chiều tuyến và tự bám mũi tên vào cạnh gần nhất.
- Bốn thao tác: `save` (lưu nháp), `validate` (chạy thử SUMO headless), `apply` (sao lưu rồi ghi đè, cập nhật `routesSha256`), `restore` (khôi phục).
- `server.py` cung cấp REST API, `editor/app.js` là bản đồ SVG tương tác.

Hình 7.2: giao diện editor.

### 7.3. Bản đồ tra cứu Way ID
`build_way_id_map.py` đọc `sumo/pilot.osm.xml` và xuất `way-id-map.html`, một trang tĩnh mở trực tiếp bằng trình duyệt. Dùng để tra OSM Way ID, chiều đường và nhóm màu khi cần sửa quyền cấm ô tô hay thêm nút cắt.

Slide: 17 (Street Mode), 18 (công cụ phụ trợ).

## Chương 8. Thực nghiệm, kiểm thử và đánh giá

### 8.1. Thiết kế thực nghiệm
- Sáu phiên headless, mỗi phiên 600 s (3.000 bước 0,2 s), `time-to-teleport = -1`, seed cố định.
- Biến thay đổi: kịch bản và chế độ đèn (`fixed` hoặc `adaptive`).
- Chỉ số: hệ số tốc độ so với thời gian thực, vận tốc trung bình, số xe dừng (trung bình và đỉnh), lượt phát sinh, sự cố nội khu, teleport.
- Mỗi cấu hình mới chạy một seed một lần, nên cần thận trọng khi suy diễn thống kê.

### 8.2. Kết quả (Bảng 8.1)

| Trường hợp | Tốc độ thực | Vận tốc TB (km/h) | Xe dừng TB | Xe dừng đỉnh | Phát sinh XM/ÔT/ĐB | Sự cố | Teleport |
| :--- | ---: | ---: | ---: | ---: | :---: | ---: | ---: |
| Bình thường, fixed | 17,09x | 27,80 | 11,31 | 21 | 400/45/363 | 702 | 0 |
| Sáng, fixed | 11,93x | 16,55 | 34,19 | 62 | 499/45/532 | 1.173 | 0 |
| Trưa, fixed | 9,91x | 17,39 | 39,96 | 57 | 556/55/556 | 1.178 | 0 |
| Chiều, fixed | 10,19x | 9,73 | 89,58 | 153 | 515/47/488 | 1.056 | 0 |
| Sáng, adaptive | 11,43x | 22,69 | 20,64 | 46 | 691/63/536 | 1.780 | 0 |
| Trưa, adaptive | 11,41x | 5,91 | 69,59 | 82 | 250/25/542 | 316 | 0 |

Hình 8.1: chuỗi thời gian vận tốc và số xe dừng (từ `scenarios_series.csv`, `tls_compare_series.csv`).
Hình 8.2: biểu đồ cột so sánh fixed và adaptive ở Sáng và Trưa.

### 8.3. Phân tích
1. Hiệu năng: chạy nhanh gấp 9,91 đến 17,09 lần thời gian thực, 0 teleport ở cả sáu phiên dù đã tắt cơ chế teleport, nên mạng không có điểm bế tắc.
2. Kịch bản Sáng: dòng xe lệch về một hướng nên adaptive cắt xanh sớm ở nhánh ít xe. Vận tốc tăng 37,1% (16,55 lên 22,69 km/h), số xe dừng giảm 39,6% (34,19 xuống 20,64) và lượng xe máy qua nút tăng 38,5% (499 lên 691).
3. Kịch bản Trưa: cả bốn nhánh cùng quá tải. `min_green` ngắn khiến đèn đổi pha liên tục theo áp suất tức thời, và các pha vàng 3 đến 5 s ăn mất nhiều thời gian xanh. Vận tốc chỉ còn 5,91 km/h so với 17,39 km/h của đèn cố định. Đây là kết quả đáng thảo luận trong báo cáo.
4. Nút C7: `departed = 549`, `arrived = 469`, `c7_entered = 99`, `max_wait = 2,6 s`, không xe nào kẹt quá 45 s, không va chạm.
5. Cột "Sự cố nội khu" không so sánh trực tiếp giữa các phiên được. Adaptive Sáng có 1.780 sự cố vì nhiều xe qua hơn, còn adaptive Trưa chỉ có 316 vì số xe phát sinh thấp. Nên chuẩn hóa theo số tác nhân hoặc giải thích rõ khi trình bày.

### 8.4. Kiểm thử phần mềm
Bảng 8.2 gồm Python (`test_network`, `test_simulation`, `test_surfaces`), `net-build`, TypeScript (12 suite) và bản build (`tsc --noEmit`, Vite).

Trước khi nộp cần sửa 7 test đang fail để ghi được "toàn bộ PASS". Nếu chưa kịp thì ghi đúng hiện trạng (Python 41/50 PASS, 3 FAIL, 6 SKIP; TypeScript 60/64) kèm nguyên nhân: ngưỡng trong test đã cũ sau khi đổi quy định hoặc hằng số.

### 8.5. Đánh giá chung
Bảng đối chiếu từng mục tiêu ở mục 1.3 với mức đạt và bằng chứng.

Slide: 19 (thiết lập và bảng kết quả), 20 (phân tích adaptive thắng ở Sáng, thua ở Trưa), 21 (kiểm thử và hiệu năng).

## Chương 9. Hạn chế, hướng phát triển và kết luận

### 9.1. Hạn chế
1. Lưu lượng, tỷ trọng rẽ và chu kỳ đèn là giả định, chưa hiệu chuẩn.
2. Chỉ điều khiển một nút đèn, trong một vùng thí điểm.
3. Adaptive kém hơn fixed khi bão hòa nhiều hướng.
4. Nhà B1, KTX (B6, B7, B13) và Nhà thi đấu mới ở mức khối giật cấp.
5. Chưa chạy nhiều seed nên chưa có khoảng tin cậy.
6. Các test tích hợp SUMO và `check_web.py` cần chạy ngoài sandbox, chưa nằm trong quy trình tự động.

### 9.2. Hướng phát triển
1. Hiệu chuẩn lưu lượng bằng đếm xe từ video (YOLO và ByteTrack) tại ngã tư TĐN.
2. Cải tiến adaptive: khi từ 3 nhánh trở lên cùng có hàng chờ cao thì nâng `min_green` lên 14 đến 18 s hoặc thêm ngưỡng chênh lệch áp suất (hysteresis), rồi chạy lại benchmark.
3. Mở rộng sang nhiều nút đèn và phối hợp tín hiệu (green wave).
4. Chạy nhiều seed, thêm chỉ số độ trễ và phát thải.
5. Dựng chi tiết các công trình còn lại, thử trên VR hoặc di động.
6. Nối với dữ liệu cảm biến thời gian thực để đồng bộ hai chiều giữa mô hình và thực tế.

### 9.3. Kết luận
Tóm tắt mức đạt của 5 mục tiêu và các đóng góp chính. Nêu bài học: tách mạng đôi giải quyết xung đột giữa mô phỏng và hiển thị, và đèn adaptive có điều kiện áp dụng rõ ràng.

Slide: 22 (hạn chế và hướng phát triển), 23 (kết luận), 24 (demo và hỏi đáp).

## Tài liệu tham khảo (gợi ý nhóm nguồn)
1. Lopez et al., Microscopic Traffic Simulation using SUMO, ITSC 2018, và tài liệu SUMO (SL2015 sublane, pedestrian striping, TraCI).
2. Varaiya, Max Pressure Control of a Network of Signalized Intersections, Transportation Research Part C, 2013.
3. Webster, Traffic Signal Settings, 1958 (đèn cố định).
4. OpenStreetMap; Overture Maps Foundation (schema `building`, `building_part`).
5. Tài liệu Three.js (`InstancedMesh`, `BufferGeometryUtils.mergeGeometries`).
6. QCVN 41:2019/BGTVT, Quy chuẩn kỹ thuật quốc gia về báo hiệu đường bộ.
7. Tài liệu shapely, pyproj, websockets.
8. Một đến hai bài tổng quan về Digital Twin đô thị.
9. Quy định giao thông nội khu ĐHBK Hà Nội áp dụng từ 1/4/2025.

Mục này mới là gợi ý nhóm nguồn. Cần kiểm tra lại từng trích dẫn trước khi đưa vào bản chính thức.

## Phụ lục
- A. Hướng dẫn cài đặt và chạy (`python run.py --web`, `--headless`, `npm --prefix web run build`).
- B. Cấu trúc thư mục dự án (`scripts/`, `sumo/`, `web/`, `net-build/`, `tests/`, `runs/`).
- C. Tham số đầy đủ của `pilot.sumocfg` và 11 `vType`.
- D. Bảng trọng số route theo kịch bản.
- E. Tám pha đèn, ba chế độ và các tham số `min/max green`.
- F. Danh sách 17 bucket vật liệu của `buildings.ts`.
- G. Biên bản kiểm thử đầy đủ (lệnh và kết quả).
- H. Bộ ảnh chụp màn hình độ phân giải cao.

# Khung slide đề xuất

Khoảng 24 slide, 15 đến 20 phút nói, thêm phần demo.

| # | Tiêu đề | Nội dung chính | Hình |
| :-: | :--- | :--- | :--- |
| 1 | Bìa | Tên đề tài, nhóm, GVHD | Ảnh Bird View |
| 2 | Bối cảnh và bài toán | Giao thông hỗn hợp, ca học, cấm ô tô từ 1/4/2025 | Ảnh khu vực |
| 3 | Mục tiêu và đóng góp | 5 mục tiêu, 5 đóng góp | Icon |
| 4 | Công nghệ | 4 tầng công nghệ | Bảng ngắn |
| 5 | Kiến trúc tổng thể | 3 tầng và 2 công cụ | Hình 3.1 |
| 6 | Giao thức và toàn vẹn dữ liệu | 8 lệnh WebSocket, `networkId` | Sequence diagram |
| 7 | Tách mạng đôi | Vì sao cần hai mạng | Flowchart |
| 8 | Pipeline và số liệu mạng | 6 bước, 625 route, 139 ways | Bảng |
| 9 | Tác nhân và quy định | 11 vType, cấm ô tô | Bảng |
| 10 | Vòng lặp mô phỏng và kịch bản | 9 công đoạn, 4 kịch bản | Bảng |
| 11 | Chuyển tiếp mượt và điều tiết | 24 s, Hermite, các ngưỡng | Đồ thị |
| 12 | Đèn tín hiệu ba chế độ | Max-Pressure, công thức | Sơ đồ pha |
| 13 | Tọa độ và xếp lớp Y | Chống z-fighting | Mặt cắt |
| 14 | Dựng thủ tục 1.654 công trình | 17 bucket, picking, NavData | Ảnh và sơ đồ |
| 15 | Hành vi xe máy (chaosTraffic) | Lưới 0,4 m, 7 độ lệch ngang | Trước và sau |
| 16 | Ảnh 3D | C1, TQB, C7, cụm D | 4 đến 6 ảnh |
| 17 | Street Mode | Vật lý nhiều tầng, hầm B1 | Ảnh |
| 18 | Công cụ phụ trợ | `net-build`, way-id-map | Ảnh editor |
| 19 | Thực nghiệm | Thiết kế và bảng 6 phiên | Bảng 8.1 |
| 20 | Phân tích adaptive | Thắng ở Sáng, thua ở Trưa | Biểu đồ cột |
| 21 | Kiểm thử và hiệu năng | 121 test, build, 60 FPS | Bảng |
| 22 | Hạn chế và hướng phát triển | Hiệu chuẩn, cải tiến adaptive | Danh sách |
| 23 | Kết luận | Tóm tắt kết quả | Không cần |
| 24 | Demo và hỏi đáp | Bird View, ngã tư TĐN, Street Mode, đổi kịch bản và đèn | Chạy trực tiếp |

Kịch bản demo (3 đến 4 phút): chạy `--web` và chọn Sáng; đổi đèn từ fixed sang adaptive để xem hàng chờ; chuyển sang Chiều để thấy chuyển tiếp mượt; vào Street Mode, đi tới ghế đá, xuống hầm C7 và để một xe máy va vào nhân vật để thấy cảnh báo trên HUD.

# Hình, bảng và thuật toán cần chuẩn bị

Sơ đồ cần vẽ: kiến trúc 3 tầng, pipeline tách mạng đôi, sequence WebSocket, flowchart `step()`, đồ thị chuyển tiếp mượt, sơ đồ 8 pha đèn, mặt cắt xếp lớp Y.

Ảnh chụp màn hình (1920×1080, lưu vào `final/latex/figures/`): Bird View toàn cảnh; ngã tư TĐN với đèn 3D, zebra và xe máy dàn hàng; mặt tiền Thư viện TQB; Tòa C1 và Quảng trường C1; C7 và hầm B1; cụm D với nhân vật HUST đang leo tầng; editor `net-build`; so sánh chaosTraffic trước và sau.

Biểu đồ số liệu: vận tốc trung bình và số xe dừng theo thời gian (fixed so với adaptive); biểu đồ cột cho 6 phiên.

Thuật toán: `select_adaptive_next_group`, `_transition_blend`, `compute_spawn_throttle`, `computeChaoticPoses`, và `sampleSupport` nếu còn chỗ.

# Câu hỏi phản biện dự kiến

1. Số liệu lưu lượng lấy từ đâu? Giả định theo khung giờ học, đã ghi là hạn chế. Hướng hiệu chuẩn là đếm xe từ video.
2. Vì sao tách đôi mạng? Nút cắt giữa đoạn của SUMO làm méo mặt đường 3D. Hai mạng dùng chung `networkId` để đảm bảo khớp nhau.
3. Vì sao adaptive thua fixed ở Trưa? `min_green` ngắn làm đèn đổi pha liên tục và mất thời gian ở pha vàng. Hướng sửa là phát hiện bão hòa và thêm hysteresis.
4. Kết quả có tái lập không? Có, nhờ seed cố định, nhưng mỗi cấu hình mới chạy một seed, cần chạy thêm nhiều seed.
5. Vì sao đặt `time-to-teleport = -1`? Để mọi điểm nghẽn lộ ra thay vì bị SUMO tự xóa. Kết quả là 0 teleport.
6. SL2015 có mô phỏng đúng xe máy Việt Nam không? Dùng SL2015, 4 kiểu lái và thêm lớp `chaosTraffic` phía hiển thị. Lớp này chỉ ảnh hưởng hình ảnh, không ảnh hưởng số liệu SUMO.
7. Vì sao không dùng `.glb`? Nhẹ, tải nhanh, điều khiển được hình học và sinh được dữ liệu điều hướng cho Street Mode.
8. Hiệu năng 3D thế nào? 17 mesh tĩnh cộng `InstancedMesh`, khoảng 60 FPS, bundle khoảng 785 KB.
9. Đây có phải Digital Twin thật không? Hiện là bản sao mô phỏng chạy gần thời gian thực, chưa nối cảm biến. Nối dữ liệu thực nằm trong hướng phát triển.
10. Test còn fail không? Cần sửa trước buổi bảo vệ (xem checklist).

# Checklist trước khi nộp

Bắt buộc:
- [ ] Đồng bộ `SCENARIOS`: lấy `simulation.py` làm chuẩn, sửa `web/src/scenarios.ts`, `scenarios.test.ts` và `README.md`.
- [ ] Sửa 7 test đang fail. Python: `test_core_focus_routes_cover_tdn_campus_and_ktx`, `test_gentle_campus_collision_cooldown_and_recovery`, `test_scenario_route_weight_ratios`. TypeScript: 2 test ở `markings.test.ts` và 2 test ở `scenarios.test.ts`.
- [ ] Chạy 6 test tích hợp SUMO (`SUMO_INTEGRATION=1`), `tests/check_web.py` và `net-build/test_net_build.py` ngoài sandbox để có biên bản đầy đủ.
- [ ] Thống nhất số dòng frontend: tệp 00 ghi khoảng 14.500, tệp 06 ghi khoảng 15.700. Đo lại bằng `wc -l` rồi dùng một con số. Tương tự với số giai đoạn phát triển (tệp 01 liệt kê 7 giai đoạn) và con số 121 test.

Nên làm:
- [ ] Sửa `.gitignore` (`docs/` thành `/docs/`), xóa đoạn lặp trong `GIAI_THICH_HE_THONG.md`, sửa nhãn `'Vỉa hè · Cổng TĐN'`, bỏ khoảng trắng thừa trong `"Trục TĐN "`.
- [ ] Cập nhật `README.md` (sublane `0,64 m`, đèn ba chế độ, Street Mode, công trình mới).
- [ ] Chụp bộ ảnh mới độ phân giải cao.
- [ ] Tùy chọn: cải tiến adaptive để không đảo pha khi bão hòa, chạy lại benchmark, cập nhật CSV và Bảng 8.1.

Lưu ý khi viết:
- Không đưa mốc ngày tháng không cần thiết vào nội dung chính, trừ 1/4/2025 và tên phiên bản dữ liệu khi cần trích dẫn.
- Luôn nói rõ đây là vùng thí điểm với nhu cầu giả định.
- Dành nhiều chỗ nhất cho bốn phần: tách mạng đôi, đèn adaptive (cả trường hợp thắng và thua), 3D dựng thủ tục không `.glb`, và `chaosTraffic`.

# Số trang gợi ý (báo cáo khoảng 60 đến 80 trang)

| Chương | Số trang |
| :--- | :-: |
| Mở đầu | 4 đến 5 |
| Cơ sở lý thuyết và công nghệ | 6 đến 8 |
| Phân tích và thiết kế | 6 đến 8 |
| Mạng giao thông và pipeline | 10 đến 12 |
| Backend mô phỏng và đèn | 10 đến 12 |
| Frontend 3D | 12 đến 15 |
| Street Mode và công cụ | 6 đến 8 |
| Thực nghiệm và kiểm thử | 8 đến 10 |
| Hạn chế và kết luận | 3 đến 4 |
| Tài liệu tham khảo và phụ lục | 5 đến 8 |
