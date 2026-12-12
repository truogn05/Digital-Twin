# Giải thích Chi tiết Kiến trúc & Cơ chế Hoạt động Hệ thống Digital Twin Bách–Kinh–Xây

> **Phạm vi tài liệu**: Mô tả đầy đủ vòng đời vận hành hiện hành của toàn bộ hệ thống, từ khâu tiền xử lý dữ liệu bản đồ nguồn, khởi động máy chủ và động cơ mô phỏng giao thông **SUMO / TraCI**, giao thức WebSocket, cho đến việc dựng cảnh quan, công trình kiến trúc 3D, điều khiển phương tiện và chế độ nhân vật đường phố trên **Three.js**.

---

## 1. Kiến trúc Tổng thể Hệ thống

Hệ thống được tách thành **3 tầng độc lập** giao tiếp qua các hợp đồng dữ liệu chuẩn hóa (`sumo/pilot.*`, `web/public/map.json` và giao thức JSON qua WebSocket):

```mermaid
flowchart LR
    subgraph Offline["1. Pipeline Tiền xử lý Ngoại tuyến (Python)"]
        OSM["map/map.osm & GeoJSON\n(139 tuyến đường + 1.654 khối nhà)"]
        BN["scripts/build_network.py"]
        SUMO_FILES["sumo/pilot.*\n(pilot.net.xml, pilot.routes.json,\npilot.sumocfg, pilot.types.rou.xml)"]
        MAP_JSON["web/public/map.json\n(Mặt đường, cảnh quan, 78 dwellPoints)"]
        OSM --> BN
        BN -->|"Nhánh mô phỏng (cắt nút cross_/med_)"| SUMO_FILES
        BN -->|"Nhánh hiển thị (build_visual_net)"| MAP_JSON
    end

    subgraph Backend["2. Máy chủ Điều phối & Mô phỏng (Python + SUMO)"]
        RUN["run.py\n(HTTP :5173 + WebSocket :8765)"]
        SIM["simulation.py\n(Vòng lặp TraCI 0,2 s/bước)"]
        SUMO_PROC["Tiến trình sumo / sumo-gui\n(SL2015 sublane + striping)"]
        RUN <-->|"handle_command() & sim.step()"| SIM
        SIM <-->|"TraCI API (TCP socket)"| SUMO_PROC
    end

    subgraph Frontend["3. Trình duyệt Web 3D (Three.js + TypeScript)"]
        MAIN["web/src/main.ts\n(Sidebar, WS client, Startup)"]
        SCENE["web/src/scene.ts\n(TrafficScene & vòng lặp 60 FPS)"]
        STATIC["Lớp Tĩnh & Cảnh quan\n(streetscape, markings, gates,\nfences, benches, buildings, trafficLights)"]
        TRAFFIC["Lớp Tác nhân Động\n(spatial -> chaosTraffic -> agentModels)"]
        CAM_STREET["Camera Toàn cảnh (camera.ts)\n& Chế độ Đường phố (street*)"]
        MAIN -->|"JSON state / lệnh"| SCENE
        SCENE --> STATIC
        SCENE --> TRAFFIC
        SCENE --> CAM_STREET
    end

    SUMO_FILES --> SUMO_PROC
    MAP_JSON -->|"fetch('/map.json')"| MAIN
    RUN <-->|"WebSocket JSON (5–10 Hz)"| MAIN
```

---

## 2. Pipeline Dữ liệu Bản đồ & Tách Mạng Đôi (`scripts/build_network.py`)

Thay vì dùng chung một tệp hình học duy nhất, `scripts/build_network.py` biên dịch dữ liệu OpenStreetMap (`map/map.osm`) và Overture GeoJSON thành **hai nhánh độc lập** nhằm dung hòa giữa logic định tuyến SUMO và độ mượt hình học 3D:

1. **Lọc OSM & Bổ sung đường giả lập (`filtered_osm`, `_append_synthetic_campus_ways`)**:
   - Cắt phạm vi `954,11 m × 984,90 m` bao quanh 5 trục chính: Trần Đại Nghĩa, Tạ Quang Bửu, Lê Thanh Nghị, Đại Cồ Việt, Giải Phóng (gốc cục bộ `origin = (477,055; 492,45)`).
   - Chèn thêm các cạnh giả lập (`synthetic`) phục vụ nhánh rẽ xe máy vào bãi gửi xe `D3–D5`, trục nội khu tòa `C7` và lối đi bộ nối sang sân KTX.
2. **Biên dịch bằng `netconvert`**:
   - Quy chiếu sang tọa độ phẳng UTM, tự sinh vỉa hè liên tục rộng `2,0 m`, chiều rộng làn mặc định `3,2 m`, và tắt thao tác quay đầu tự động tại nút (`--no-turnarounds`).
3. **Nhánh 1 — Mạng mô phỏng SUMO (`_patch_plain_network`, `write_config`, `route_pools`)**:
   - Chèn nút cắt giữa đoạn (`cross_*`, `med_*`) để tạo cầu nối qua dải phân cách và điểm băng qua đường nội bộ cho người đi bộ; đặt `priority="3"` cho trục `856290137` và chuyển nút `11198039561` trước hầm C7 sang phân cấp `priority` (`contPos="0"`, `keepClear="false"` tại micro-edge hầm) nhằm tránh kẹt xe máy rẽ vào hầm.
   - Chặn quyền `passenger` (ô tô) tiến vào các trục nội bộ ĐHBK và đường KTX (cấm ô tô nội khu từ cổng TĐN & đường đôi).
   - Giữ duy nhất cụm đèn tín hiệu điều khiển tại ngã tư Cổng Trần Đại Nghĩa (`GS_283127795`) với chu kỳ 8 pha chuẩn hóa trong `_tune_tls_pedestrian_greens()`.
   - Sinh và kiểm định thông suốt bằng công cụ SUMO thành **625 tuyến hợp lệ** (`sumo/pilot.routes.json`): **246 tuyến xe máy**, **46 tuyến ô tô** và **333 tuyến người đi bộ** (trên đồ thị kết nối vỉa hè, lối nội bộ, zebra, bãi xe, giảng đường và cửa Thư viện TQB).
   - Xuất `sumo/pilot.sumocfg`, `sumo/pilot.types.rou.xml` (11 `vType`), và `sumo/pilot.manifest.json` (chứa mã băm SHA-256 `networkId`).
4. **Nhánh 2 — Mạng hiển thị 3D (`build_visual_net()` → `export_map()` → `web/public/map.json`)**:
   - Lấy hình học từ lưới chưa băm nhỏ nút giữa đoạn để tránh răng cưa hoặc méo mặt đường tại chỗ nối.
   - Nới rộng mặt đường & vỉa hè phố Trần Đại Nghĩa, nhánh Đông KTX, bo góc mềm tại 2 góc Cổng TĐN (`_shape_tdn_gate_corners`), tạo khe vỉa hè lối xe máy vào bãi `D3–D5` (`_shape_d3_parking_sidewalk`), loại bỏ mũi tên và vạch dừng bên trong khuôn viên ĐHBK, xóa 4 ghế đá trước mặt tòa D3 (`zone = 1206838358`), và lọc bỏ công trình thừa `2c20e477-af2f-4cb7-81df-3fedda733699` giữa sân `D3–D5` (`1.654` khối nhà, trong đó `171` công trình ĐHBK).
   - Xuất kèm `benches` (26 ghế đá), `dwellPoints` (78 tọa độ ngồi cho SUMO), `fences` (30), `gates` (7), `trees` (472), `raisedMedians` (3), `signalAssemblies` (1), `crosswalks` (4) và `roadMarkings` (284 vạch + 50 mũi tên).

---

## 3. Khởi động Hệ thống & Giao tiếp Máy chủ (`run.py`)

Người dùng khởi chạy hệ thống bằng lệnh `python run.py` với 3 chế độ CLI trong `main()`:

| Chế độ | Lệnh | Cơ chế hoạt động |
| :--- | :--- | :--- |
| **Web 3D (chủ lực)** | `python run.py --web` | Khởi động máy chủ HTTP + WebSocket cục bộ và tự mở trình duyệt tới `http://127.0.0.1:5173`. |
| **Desktop GUI** | `python run.py` | Mở giao diện Tkinter điều khiển trực tiếp cửa sổ `sumo-gui`. |
| **Headless Benchmark** | `python run.py --headless --duration 600` | Chạy thuần tốc độ cao không giao diện và xuất `summary.json`, `stats.csv`, `departures.jsonl` vào `runs/`. |

### Chuỗi khởi động chế độ Web (`web_server()` trong `run.py`)
1. **Kiểm tra mạng & build Frontend tự động**:
   - Nếu thiếu `sumo/pilot.sumocfg`, tự chạy `scripts/build_network.py`.
   - Kiểm tra thời gian sửa đổi (`mtime`) của các file trong `web/src/` so với `web/dist/index.html`; nếu mã TypeScript mới hơn, tự động chạy `npm --prefix web run build`.
   - Luôn sao chép mới `web/public/map.json` sang `web/dist/map.json` để bản đồ mới không bị phụ thuộc build Vite.
2. **Mở 2 kênh mạng cục bộ**:
   - **HTTP Server (`ThreadingHTTPServer` trên cổng `5173`)**: phục vụ thư mục `web/dist/` qua `PreviewHandler` với header `Cache-Control: no-store` cho `/`, `/index.html` và `/map.json`.
   - **WebSocket Server (`websockets` trên cổng `8765`, `max_size=4096`)**: ngay khi trình duyệt kết nối, gửi gói trạng thái hiện tại (`sim.snapshot()`).
3. **Vòng lặp nhịp thời gian (`SPEED_PACING`)**:
   - `x1` → `(1 bước / 0,20 s)`, `x2` → `(1 bước / 0,10 s)`, `x4` → `(2 bước / 0,10 s)`.
   - Khi `sim.status == "running"`, máy chủ giữ `asyncio.Lock()`, gọi `await asyncio.to_thread(sim.step)` đủ số bước theo `sim_speed`, sau đó `broadcast` gói JSON trạng thái tới mọi client đang mở.
4. **8 lệnh điều khiển qua WebSocket (`handle_command()`)**:
   `start`, `pause`, `resume`, `reset`, `set_demand`, `set_scenario`, `set_speed`, `set_tls` (cho phép chỉnh chế độ `mode`, ép chuyển `phase` hoặc cập nhật thời lượng `durations`). Toàn bộ tham số được kiểm tra hợp lệ (`validate_*`) trước khi áp dụng.

---

## 4. Cơ chế Mô phỏng SUMO & Lõi TraCI (`simulation.py`)

```mermaid
flowchart TD
    S["sim.step() — Mỗi bước 0,2 giây"] --> T["1. Cập nhật chuyển tiếp kịch bản 24 s (_step_transition)"]
    T --> TH["2. Tính hệ số điều tiết phát sinh (compute_spawn_throttle)"]
    TH --> IN["3. Tích lũy demand -> gọi TraCI vehicle.add() / person.add()\n(Xoay vòng 5 xe máy theo 4 tính cách + gắn ped subkind)"]
    IN --> STEP["4. Gọi c.simulationStep() (Động cơ SUMO chạy 0,2 s)\nĐăng ký TraCI Subscription cho xe/người mới vào mạng"]
    STEP --> SUB["5. Đọc Position, Angle, Speed, Type, RoadID qua Subscription"]
    SUB --> COL["6. Phát hiện & hãm phanh va chạm nội khu (_resolve_campus_collisions)"]
    COL --> TLS["7. Đọc hàng chờ TĐN & cập nhật pha đèn (_step_tls_control)"]
    TLS --> MERGE["8. Sắp xếp thực thể quanh tâm TĐN + ghép dwell_entities"]
    MERGE --> SNAP["9. Xuất sim.snapshot() qua WebSocket"]
```

### Các cơ chế cốt lõi bên trong `Simulation`
1. **Cấu hình động học SL2015 & 11 `vType` (`sumo/pilot.sumocfg`, `pilot.types.rou.xml`)**:
   - `step-length = 0.2`, `lateral-resolution = 0.64`, `lanechange.overtake-right = true`, `time-to-teleport = -1` (không bao giờ tự dịch chuyển xóa kẹt); nâng `lcCooperative="1.0"` cho 4 biến thể xe máy để chủ động nhường khe trước nút hầm C7.
   - 1 loại ô tô (`car`), 4 biến thể xe máy (`moto_fast`, `motorcycle`, `moto_filter`, `moto_slow`) và 6 biến thể người đi bộ (`pedestrian`, `ped_normal`, `ped_fast`, `ped_slow`, `ped_jaywalker`, `ped_rash`).
   - Sử dụng **TraCI Subscription** (`c.vehicle.subscribe`, `c.person.subscribe`, `c.edge.subscribe`) để đọc hàng loạt dữ liệu trong 1 lần gọi mỗi bước, giảm tối đa trễ giao tiếp IPC với SUMO.
2. **4 Kịch bản thời điểm & chuyển tiếp mượt 24 giây**:
   - Cấu hình `SCENARIOS` gồm: `normal` (2.400 / 270 / 2.250; `dwellRatio = 0,35`), `morning` (5.400 / 495 / 4.500; `0,55`), `noon` (6.300 / 630 / 4.950; `1,00`) và `afternoon` (5.400 / 495 / 4.500; `0,40`).
   - Hàm `_moto_route_weight()` và `_ped_route_weight()` tính xác suất chọn tuyến theo vai trò thực tế: buổi sáng ưu tiên dồn xe từ phố Trần Đại Nghĩa và cổng Parabol vào 3 bãi `D3_5`, `D7_9`, `C7` (có tỷ lệ nhỏ xe rẽ ngược đoạn ngắn vào `D3_5` như thực tế), người đi bộ hướng về `Thư viện TQB` và giảng đường; buổi chiều đảo chiều thoát ra cổng.
   - Khi chuyển kịch bản giữa lúc chạy (`set_scenario(..., smooth=True)`), hệ thống phối trộn mượt trong `24,0 s` qua 3 chặng (rút kịch bản cũ về nền trung tính $\rightarrow$ giữ nền trung tính xả nút $\rightarrow$ dâng kịch bản đích) và tăng nhẹ tốc độ giải tỏa dòng ngược pha cũ.
3. **Điều tiết phát sinh (`compute_spawn_throttle`)**:
   - Giảm dần tỷ lệ sinh xe/người về $[0,0;\, 1,0]$ khi mật độ xe quanh TĐN, hàng đợi `pending` hoặc tổng số tác nhân hoạt động tiến tới ngưỡng bão hòa, giúp mạng không sập khi nhu cầu đặt rất cao.
4. **Xử lý xung đột nội khu (`_resolve_campus_collisions`) & Người ngồi tĩnh (`select_dwell_entities`)**:
   - Nếu phát hiện xe máy đang chạy ($\ge 1,5\,\text{m/s}$) áp sát người đi bộ bên trong khuôn viên (ngoài vùng bán kính `TDN_GATE_NO_BRAKE_RADIUS` quanh cổng), SUMO lập tức lệnh `vehicle.slowDown()` cho xe máy, chỉnh tốc độ người đi bộ tránh/dừng tạm thời, tăng bộ đếm `campusCollisions` và đánh dấu `incident = true` trong vài giây.
   - Người ngồi trên ghế đá (`dwell_000..dwell_077`, `pose: "sit"`) được chọn ngẫu nhiên xác định theo `seed + 97` và `dwellRatio`, không cần chạy bước SUMO nhưng đồng bộ ngay trong `entities`.
5. **Điều khiển đèn giao thông ngã tư TĐN (`GS_283127795`)**:
   - Quản lý 4 pha xanh chính: `0: tdn`, `2: campus`, `4: ktx`, `6: ped`, xen kẽ pha chuyển tiếp vàng an toàn (`1, 3, 5` dài `3,0 s`; pha đi bộ `7` dài `5,0 s`).
   - **Chế độ `fixed`**: chu kỳ mặc định `24 / 18 / 10 / 10 s` (tùy chỉnh `6..60 s` qua `setProgramLogic`).
   - **Chế độ `adaptive`**: dùng `compute_tdn_approach_queues()` đếm xe chạy chậm ($< 2,2\,\text{m/s}$) trong bán kính `115 m` trên 3 nhánh đường và người chờ sang đường trong bán kính `38 m`; sau đó `select_adaptive_next_group()` tính áp suất hàng đợi kết hợp thời gian chờ để chọn nhánh cần xả, cắt xanh sớm khi hết xe (*gap-out*) và chống bỏ đói pha (*anti-starvation*). Riêng pha đi bộ chỉ cạnh tranh áp suất khi có $\ge 8$ người chờ hoặc chờ $\ge 35\,\text{s}$.
   - **Chế độ `manual`**: đặt thời lượng pha hiện tại hoặc pha chọn sẵn thành `999 s`, chuyển pha luôn đi qua pha vàng an toàn (`_start_tls_transition`).

---

## 5. Khởi tạo Frontend, Hệ Tọa Độ & Cảnh Quan 3D

### 5.1. Quy đổi Tọa độ & Giao tiếp Frontend (`main.ts`, `startup.ts`, `spatial.ts`)
- Khi mở trang, `initMap()` tải `web/public/map.json`, khởi tạo `TrafficScene.load(data)`, đồng thời thiết lập `WebSocket` tới `ws://127.0.0.1:8765`.
- Lớp `Startup` (`startup.ts`) giám sát trạng thái `pending` (`start` / `reset`) với timeout 15 giây, tự kiểm tra khớp `networkId` giữa `map.json` và backend (`networksMatch`), và tự focus camera tới phương tiện đầu tiên xuất hiện.
- **Quy đổi hệ tọa độ (`SUMO` $\rightarrow$ `Three.js`)**:
  - Trục phẳng SUMO `(x, y)` ứng với `(wx, wz) = (x - origin[0], -(y - origin[1]))`; chiều cao dựng đứng là trục `+Y`.
  - Do SUMO xuất tọa độ tại **cản trước** phương tiện, hàm `bodyPosition()` (`spatial.ts`) dịch lùi `length / 2` theo hướng `entity.angle` để đặt khối xe 3D khớp đúng tâm hình học:
    - $wx_{\text{tâm}} = x - x_0 - \sin(\theta)\cdot \frac{L}{2}$
    - $wz_{\text{tâm}} = -\left(y - y_0 - \cos(\theta)\cdot \frac{L}{2}\right)$

### 5.2. Thứ tự Xếp lớp Địa hình & Cảnh quan (`scene.ts`, `streetscape.ts`, `markings.ts`)
Toàn bộ mặt phẳng được phân tầng cao độ `Y` chặt chẽ (tránh *z-fighting*) theo thứ tự từ dưới lên:
- **Nền đất (`y = -0,15 m`)** và **lớp `land` (`y = -0,03 m`)**: tự động nhận danh sách lỗ khoét `basementCutouts` từ `buildingsLayer.navData` để mở hở khu vực đường dốc hầm B1 tòa `C7` (xuống tới `y = -3,0 m`).
- **Phân khu khuôn viên**: cỏ (`-0,01 m`), sân thể thao (`0,015 m`), mặt nước (`0,02 m`), bãi gửi xe (`0,025 m`), quảng trường (`0,035 m`), đường đi bộ nội khu (`0,045 m`) và đường nội bộ (`0,06 m`).
- **Mặt đường nhựa (`y = 0,08 m`)** và **vạch kẻ QCVN 41:2019 (`markings.ts`)**: vạch vàng (`0,112 m`), mũi tên & vạch trắng (`0,114 m`), 4 vạch zebra (`0,115 m`, thanh rộng `0,36 m`, khoảng hở `0,36 m`).
- **Dải phân cách Đường đôi (`0,08..0,32 m`, `streetscape.ts`)**: `3` đảo dải phân cách gồm bó vỉa trắng, thảm cỏ xanh và cây bụi/cây bóng mát.
- **Vỉa hè 3D (`0,08..0,38 m`)**: đùn khối dày `0,30 m` phủ vật liệu gạch lát terrazzo Hà Nội (`CanvasTexture` thủ tục) + thành bó vỉa tối màu; gắn chi tiết bồn cây đá, **5 bồn cây xây gờ nổi trước tòa D3**, đèn đường cần vươn, thùng rác và `472` cây xanh dựng bằng 2 `InstancedMesh` (thân + tán).

### 5.3. Hạ tầng Đặc thù (`campusStructures.ts`, `trafficLights.ts`, `benches.ts`)
- **Hàng rào & Cổng trường (`campusStructures.ts`)**: gộp `30` dải hàng rào ĐHBK, KTX và ĐH Xây dựng thành tối đa 5 lưới tĩnh; dựng chi tiết `7` cổng trường (Cổng Parabol vòm kép, Cổng Trần Đại Nghĩa, Cổng KTX và tổ hợp mái tôn sóng nhà xe `D3–D5`).
- **Đèn tín hiệu 3D (`trafficLights.ts`)**: `pairCornerVehiclePoles()` gộp 4 hướng tiếp cận ngã tư TĐN lên 2 cột thép chữ L đặt ở hai góc chéo (Đông–Nam và Tây–Bắc), mỗi cột mang 2 tay vươn vuông góc gắn hộp đèn 3 màu nằm ngang, đi kèm 8 trụ đèn đi bộ hai đầu 4 vạch zebra. Hàm `update(signals)` đọc trực tiếp chuỗi trạng thái (`G/g/y/r`) từ SUMO để bật/tắt màu từng bóng.
- **Ghế đá (`benches.ts`)**: `26` ghế đá ba chỗ ngồi cao `0,46 m` bố trí đối xứng quanh quảng trường Thư viện TQB và khuôn viên nhà D.

---

## 6. Kiến trúc Công trình 3D Thủ tục & Hệ thống Picking (`buildings.ts`)

Thay vì nạp hàng trăm file `.glb` nặng, `buildBuildingsLayer()` trong `web/src/buildings.ts` phân loại và dựng toàn bộ **1.654 công trình** vào các **bucket vật liệu tĩnh (`GeometryBuckets`)** rồi hợp nhất bằng `mergeGeometries()` để tối ưu số lượng draw call, đồng thời tạo ra:
- **`pickingMesh` + mảng `faceToBuilding`**: ánh xạ tức thì từ tia bấm chuột (`Raycaster`) về đúng `Footprint` tòa nhà và cung cấp `createSelectionFrame()` ôm sát từng khối hộp thật của công trình.
- **`navData` (`BuildingNavData`)**: xuất đồng thời danh sách `walkablePolys` (mặt sàn các tầng có khoét lỗ cầu thang), `stairRamps`, `wallSegments`, `cylinders`, `stepSeats` và `basementCutouts` cho Chế độ đường phố.

Các nhóm kiến trúc trọng điểm hiện nay gồm:
1. **Cụm giảng đường D (`D3`, `D3-5`, `D5`, `D7`, `D9`) & Cụm nhà C (`C3`, `C4`, `C4b`, `C5`, `C10`, `C10b` + 4 dãy nối)**:
   - Dùng `computeDClusterPlan()` và `insetPolygonSelectiveXY()` tách mặt hành lang hở (`corridor` thụt vào kèm cột trắng + kính + **lan can đỏ** `#b92b2b`), buồng cầu thang (`stair`) và mặt tường lớp học phẳng (`wall`).
   - Toàn bộ 6 cầu thang cụm D chuẩn hóa kích thước $5,70 \times 10,60\,\text{m}$ (rộng gấp 1,5 lần), đi lên từ vế bên phải, hai mặt đầu hồi mở với lan can xi măng viền đỏ; tầng 1 dưới gầm cầu thang mở thành **căng tin trống treo biển `CĂNG TIN`** (`createCanteenSignMesh`).
   - Tòa `D3-5` để trống tầng 1 làm sân gửi xe có 2 phòng nối hai đầu, bọc kín góc giật cấp Đông–Nam kèm khối WC; bổ sung **cầu thang chéo `D5 NE → D7`** (`addD5ToD7DiagonalStairLink`) rộng `4,50 m` (chỉ giữ 1 lan can đỏ phía ngoài Đông–Nam) nối thông sàn tầng 2–5 đã cắt khuyết (`notchD5UpperSlab`, `notchD35UpperSlab`).
2. **Tổ hợp C7 (`buildC7ModernBuilding`)**:
   - Dựng 5 khối chữ E (8–9 tầng), hệ cửa sổ vuông mặt Nam (15 cột × 6 tầng), khoang kính đứng 2 tầng, mái sảnh nhô `2,4 m` với bộ chữ nổi đồng vàng `C7`, 2 sân trong thụt hướng Tây, dải bồn gạch vàng trồng cây quanh chu vi (`addC7YellowPlanterBed`) và **hầm gửi xe B1 rỗng đi xuống được** (`y = -3,0 m`) có vạch phản quang, barie, đèn hầm và biển chỉ dẫn.
3. **Thư viện Tạ Quang Bửu (`buildSymbolicLibrary`)**:
   - Mặt tiền quay đúng **hướng Bắc (`-Z`)** đối diện Đường đôi: tháp giữa 10 tầng (`36 m`), 2 cánh Đông–Tây 8 tầng (`28,8 m`) có mái văng, phào xanh dương, hành lang 7 cột tầng 9–10, khối sảnh đồng hồ nhô ra (4 trụ tròn ghi bạc, 2 mảng lam 10 thanh, đồng hồ tròn & bảng chữ đồng `"THƯ VIỆN TẠ QUANG BỬU"` bằng `CanvasTexture`), vách kính thông 10 tầng hai mặt hông, sảnh hậu 4 trụ hướng bãi xe, chân đế đá granite đen và cụm chữ 3D đỏ **`HUST`** ở quảng trường phía trước bên trái.
4. **Tòa Hành chính C1 & Quảng trường C1 (`buildC1AdminBuilding`)**:
   - Tái tạo khối trung tâm với **bức hoa gió 3 nhịp** (`createC1BreezeLatticeMesh`), **phù hiệu HUST ĐH Bách Khoa** (`createC1HustCrestMesh`), mái che sảnh rộng kèm 5 bậc tam cấp đá granite tối, hàng vòm cong trên mái, cột cờ Tổ quốc (`createC1VietnamFlagMesh`), hai cánh hành lang 4 tầng gắn lan can đỏ nâu và khuôn viên Quảng trường C1 (đài phun nước tròn đá tối kèm vòi phun, tiểu cảnh `I ❤️ BK` và dãy đèn cầu đôi).
   - Mặt tiền quay đúng **hướng Bắc (`-Z`)** đối diện Đường đôi: tháp giữa 10 tầng (`36 m`), 2 cánh Đông–Tây 8 tầng (`28,8 m`) có mái văng, phào xanh dương, hành lang 7 cột tầng 9–10, khối sảnh đồng hồ nhô ra (4 trụ tròn ghi bạc, 2 mảng lam 10 thanh, đồng hồ tròn & bảng chữ đồng `"THƯ VIỆN TẠ QUANG BỬU"` bằng `CanvasTexture`), vách kính thông 10 tầng hai mặt hông, sảnh hậu 4 trụ hướng bãi xe, chân đế đá granite đen và cụm chữ 3D đỏ **`HUST`** ở quảng trường phía trước bên trái.

---

## 7. Vận động Tác nhân Trực quan & Chế độ Đường phố

### 7.1. Chống chồng hình & Vẽ hàng loạt Tác nhân SUMO (`chaosTraffic.ts`, `agentModels.ts`)
- **Nội suy khung hình (`TrafficScene.poses()`)**: giữa 2 gói trạng thái SUMO gửi mỗi `200 ms` (hoặc `100 ms` ở tốc độ `x2/x4`), `interpolateEntity()` nội suy mượt tọa độ, góc quay (bỏ qua bước nhảy $> 22\,\text{m}$ khi sinh/hủy xe).
- **Tìm khoảng trống 2D (`chaosTraffic.ts`)**: `RoadSurfaceMask` raster hóa toàn bộ bề mặt đường, vỉa hè, đường nội bộ, dải phân cách với độ phân giải `0,4 m/ô` thành lưới bitmask. Trên mỗi khung hình, `computeChaoticPoses()` điều chỉnh độ lệch ngang hợp lý cho xe máy/người đi bộ đang di chuyển (tìm khoảng trống vượt nhẹ, tránh va chạm nhau và bám chặt vào đúng vùng đường/vỉa hè hợp lệ).
- **Hiển thị siêu nhẹ (`agentModels.ts`)**: dựng người đi bộ thân đầu liền khối (đã chuẩn hóa cao `~1,644 m` khớp 1:1 nhân vật Street Mode), người ngồi ghế đá (`SIT_HIP_WORLD_Y`), xe máy có người lái (thu tỷ lệ tổng cao `~1,54 m`) và ô tô bằng `InstancedMesh` với màu đỉnh (*vertex colors*); mỗi chi tiết chuyển động (tay, chân, bánh xe) cập nhật ma trận biến đổi theo vận tốc thực tế (`STRIDE_LENGTH = 1,4 m`) và đổi sắc đỏ khi đang có cờ `incident`.

### 7.2. Chế độ Đường phố Góc nhìn Thứ 3 (`streetController.ts`, `streetWorld.ts`, `streetPlayerModel.ts`)
- **Nhân vật sinh viên HUST (`streetPlayerModel.ts`)**: dựng liền khối (`bodyRoot` scale `1,13` → cao đứng `~1,64 m`, `PLAYER_HEIGHT = 1,66 m`) bằng `LatheGeometry` kết hợp bóng tròn dưới chân, mặc áo thể dục đỏ có viền hông trắng, chữ `HUST` trước ngực và dòng chữ `HUST / TRƯỜNG ĐẠI HỌC BÁCH KHOA HÀ NỘI` sau lưng, huy hiệu tay áo và quần xanh than sọc trắng; chuyển mượt giữa 11 trạng thái hoạt ảnh (`idle`, `walk`, `run`, `climb`, `jump_up`, `airborne`, `land`, `sit_bench`, `sit_step`, `bump_wall`, `bump_agent`).
- **Vật lý & Va chạm nhiều tầng (`streetWorld.ts`)**:
  - Người chơi khởi tạo tại vỉa hè bên trái Cổng Trần Đại Nghĩa (`computeTdnLeftSpawn`).
  - Lưới phân vùng không gian kích thước ô `16 m` giúp truy vấn tức thời `sampleSupport()` (hỗ trợ nhiều tầng tòa nhà, bậc cầu thang/thang chéo D5–D7, lỗ sàn bị khoét và dốc xuống hầm B1 tòa `C7` tới `y = -3,0 m`).
  - `resolveStaticCollisions()` trượt dọc theo tường, lan can, cột trụ, hàng rào và bồn cây trước D3; `resolveDynamicCollisions()` đẩy bật và phát cảnh báo nhẹ khi va quệt xe máy/ô tô/người SUMO trên mặt đất (tự động bỏ qua xe trên mặt đường khi người chơi đang ở dưới hầm B1 `feetY < -0,5 m`); `resolveCameraDistance()` tự thu ngắn cần camera khi áp sát tường hoặc trần hầm.
- **Phím điều khiển**: `WASD` di chuyển theo hướng camera, chuột xoay 360° (Pointer Lock), giữ `Shift` hoặc bật `F` để chạy nhanh (`8,6 m/s`), `Space` nhảy, `E` ngồi/đứng tại ghế đá hoặc bậc thềm gần nhất, `R` quay về cổng, `Esc` thoát chế độ.

---

## 8. Công cụ Phụ trợ & Hệ thống Kiểm thử

- **Trình biên tập lộ trình trực quan (`net-build/`)**: máy chủ HTTP cục bộ (`net-build/server.py`) kèm giao diện SVG (`net-build/editor/app.js`) và bộ biên dịch `route_compiler.py` cho phép click chọn từng cạnh, tự tìm đường đi, sửa thuộc tính hướng/bãi đỗ, kiểm định qua SUMO headless và ghi đè an toàn (`save` / `apply` / `restore`).
- **Bản đồ tra cứu Way ID (`scripts/build_way_id_map.py`)**: sinh trang HTML độc lập `way-id-map.html` giúp tra nhanh mã OSM way/edge ID khi chỉnh luật giao thông.
- **Kiểm thử tự động**: kết hợp 3 lớp — `tests/` (`test_network.py`, `test_simulation.py`, `test_surfaces.py`, `check_web.py`), `net-build/test_net_build.py`, và 12 file unit test TypeScript trong `web/src/*.test.ts`.
