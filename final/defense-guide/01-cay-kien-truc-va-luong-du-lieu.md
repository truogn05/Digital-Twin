# 01. Cây Kiến trúc, Cây Phụ thuộc & Cây Luồng Dữ liệu

Tài liệu này trình bày toàn bộ hệ thống dưới dạng **cây phân cấp** để bạn dễ theo dõi mối liên hệ giữa từng thư mục, từng module và từng bước xử lý dữ liệu từ lúc khởi chạy đến lúc hiển thị.

---

## 1. Cây Thư mục & Vai trò Từng Tệp

```text
digitalTwin/
├── scripts/
│   ├── build_network.py          # [OFFLINE] OSM + Overture -> sumo/pilot.* & web/public/map.json
│   └── build_way_id_map.py       # [OFFLINE] sumo/pilot.osm.xml -> way-id-map.html
├── map/                          # [INPUT CHỈ ĐỌC] Dữ liệu địa lý nguồn
│   ├── map.osm                   # OpenStreetMap (đường, nút, cổng, tòa nhà)
│   └── overture-2026-09-23.1-*.geojson  # Overture Maps (building, building_part, land, water...)
├── sumo/                         # [OUTPUT CỦA BUILD_NETWORK] Dữ liệu chạy SUMO
│   ├── pilot.net.xml             # Mạng mô phỏng (có nút cắt cross_/med_, cấm ô tô nội khu)
│   ├── pilot.routes.json         # 625 lộ trình hợp lệ kèm metadata (flowDir, flowRole, parkingId...)
│   ├── pilot.sumocfg             # Cấu hình SUMO (step=0.2, SL2015=0.64, striping, teleport=-1)
│   ├── pilot.types.rou.xml       # 11 vType (1 car, 4 moto, 6 ped)
│   └── pilot.manifest.json       # Mã băm SHA-256 networkId, routesSha256, dwellPoints, metadata
├── simulation.py                 # [BACKEND CORE] Lớp Simulation điều khiển SUMO qua TraCI
├── run.py                        # [BACKEND ENTRY] CLI (--web, --headless, Tkinter) + HTTP + WebSocket
├── web/
│   ├── public/map.json           # [CONTRACT 3D] Dữ liệu bản đồ 3D (876 KB, cùng networkId)
│   ├── dist/                     # [BUILD OUTPUT] Gói tĩnh Vite được run.py phục vụ ở :5173
│   └── src/
│       ├── types.ts              # Định nghĩa toàn bộ kiểu dữ liệu (State, Entity, MapData, TLS...)
│       ├── scenarios.ts          # Metadata 4 kịch bản & định dạng chữ chuyển tiếp
│       ├── startup.ts            # Chống bấm đúp Start, timeout 15s, kiểm tra khớp networkId, autofocus
│       ├── main.ts               # Giao diện HTML, WebSocket client, điều khiển nút bấm & HUD
│       ├── style.css             # CSS giao diện Sidebar, building card, Street HUD
│       ├── scene.ts              # Lớp TrafficScene: WebGL, ánh sáng, xếp lớp Y, vòng lặp 60 FPS
│       ├── spatial.ts            # Đổi tọa độ cản trước -> tâm xe + nội suy mượt giữa 2 gói WS
│       ├── camera.ts             # Camera toàn cảnh (pan 1:1 mặt đất, orbit quanh điểm bấm, zoom)
│       ├── buildings.ts          # Dựng 1.654 công trình (17 bucket) + pickingMesh + BuildingNavData
│       ├── streetscape.ts        # Vỉa hè 3D terrazzo, 3 dải phân cách, 5 bồn cây D3, đèn đường
│       ├── markings.ts           # 284 vạch kẻ + 50 mũi tên QCVN 41:2019 + 4 zebra
│       ├── campusStructures.ts   # 30 hàng rào + 7 cổng trường (Parabol, TĐN, KTX, Nhà xe D3-D5)
│       ├── trafficLights.ts      # 2 cột đèn chữ L (4 tay vươn) + 8 trụ đi bộ đổi màu theo SUMO
│       ├── benches.ts            # 26 ghế đá 3 chỗ ngồi (InstancedMesh)
│       ├── chaosTraffic.ts       # RoadSurfaceMask (0,4m) + tìm khe trống ngang + đẩy tách 2D
│       ├── agentModels.ts        # Model 3D xe máy/ô tô/người/ngồi ghế bằng InstancedMesh
│       ├── streetPlayerModel.ts  # Nhân vật sinh viên HUST (1,64m, 11 hoạt ảnh)
│       ├── streetWorld.ts        # Vật lý & va chạm đa tầng, cầu thang, hầm B1, ghế ngồi, SUMO
│       ├── streetController.ts   # Nhập phím WASD/Shift/Space/E/R + camera góc nhìn thứ 3
│       └── *.test.ts             # 12 bộ unit test TypeScript (64 test cases)
├── net-build/                    # [CÔNG CỤ PHỤ TRỢ] Trình biên tập lộ trình bằng SVG
│   ├── route_compiler.py         # Biên dịch, giải đường đi, validate SUMO, save/apply/restore
│   ├── server.py                 # HTTP API cục bộ
│   └── editor/app.js             # Giao diện bản đồ SVG tương tác
├── tests/                        # [KIỂM THỬ PYTHON] test_network, test_simulation, test_surfaces, check_web
└── runs/                         # [LOG CHẠY] summary.json, statistics.csv, tripinfo.xml (gitignored)
```

---

## 2. Cây Luồng Khởi động Khi Gõ `python run.py --web`

```text
python run.py --web
│
├── 1. Kiểm tra sumo/pilot.sumocfg
│   └── Nếu chưa có -> tự chạy scripts/build_network.py
│
├── 2. Khởi tạo Simulation(gui=False, seed=42, scenario='normal', sim_speed=1)
│   ├── Đọc sumo/pilot.manifest.json -> lấy networkId, dwellPoints (78 điểm)
│   ├── Đọc sumo/pilot.routes.json -> nạp 625 tuyến & kiểm tra khớp routesSha256
│   └── Trạng thái ban đầu: status = 'idle' (chưa bật tiến trình sumo)
│
├── 3. Khởi chạy web_server() trong run.py
│   ├── So sánh mtime web/src/* với web/dist/index.html -> nếu mới hơn tự chạy npm run build
│   ├── Copy web/public/map.json -> web/dist/map.json
│   ├── Mở HTTP Server (127.0.0.1:5173) phục vụ web/dist/ (no-store cho index.html & map.json)
│   ├── Mở WebSocket Server (127.0.0.1:8765)
│   └── Mở trình duyệt tại http://127.0.0.1:5173
│
└── 4. Trình duyệt tải trang -> web/src/main.ts chạy initMap()
    ├── [Song song A] fetch('/map.json')
    │   └── TrafficScene.load(data)
    │       ├── 1. Dựng RoadSurfaceMask(data) (lưới bitmask 0,4 m/ô cho xe máy)
    │       ├── 2. buildBuildingsLayer(data.buildings) -> 17 mesh + pickingMesh + navData (basementCutouts!)
    │       ├── 3. Dựng nền đất & lớp land (đục lỗ basementCutouts cho hầm B1 C7)
    │       ├── 4. Dựng mặt đường nhựa (0,08m) -> vỉa hè 3D (0,08..0,38m) -> streetscape -> dải phân cách
    │       ├── 5. Dựng crosswalks -> roadMarkings -> fences -> gates -> benches -> 472 cây -> TrafficLightLayer
    │       └── 6. Khởi tạo StreetWorld(data, navData) + StreetController + đặt camera về Cổng TĐN (home())
    │
    └── [Song song B] connect() mở WebSocket ws://127.0.0.1:8765
        ├── Nhận gói snapshot đầu tiên (status = 'idle', chứa networkId)
        ├── Kiểm tra networksMatch(map.networkId, state.networkId)
        └── Mở khóa nút "Bắt đầu" trên Sidebar
```

---

## 3. Cây Vòng lặp Thời gian Thực Khi Nhấn "Bắt đầu"

Mỗi nhịp hoạt động là sự phối hợp giữa **2 vòng lặp chạy ở 2 tốc độ khác nhau**:
- **Vòng lặp Backend (SUMO/TraCI)**: `5 Hz` (ở tốc độ `x1`, mỗi `200 ms` 1 bước `0,2 s`) hoặc `10 Hz` (ở `x2`/`x4`).
- **Vòng lặp Frontend (Three.js WebGL)**: **`60 FPS`** (mỗi `~16,7 ms` vẽ lại 1 khung hình bằng nội suy mượt).

```mermaid
sequenceDiagram
    participant User as Người dùng (Trình duyệt)
    participant Main as web/src/main.ts
    participant Run as run.py (WS :8765)
    participant Sim as simulation.py (TraCI)
    participant Sumo as Tiến trình sumo
    participant Scene as TrafficScene (60 FPS)

    User->>Main: Bấm "Bắt đầu" (hoặc đổi kịch bản / đèn TĐN)
    Main->>Run: WS JSON { command: "start", scenario, demand, seed }
    Run->>Sim: handle_command() -> sim.start()
    Sim->>Sumo: Mở tiến trình sumo --remote-port & kết nối TraCI
    Sim->>Sumo: Khởi tạo đèn GS_283127795 & đăng ký edge subscriptions

    loop Mỗi 200ms (x1) hoặc 100ms (x2/x4)
        Run->>Sim: asyncio.to_thread(sim.step)
        Sim->>Sim: 1. _step_transition(24s) & compute_spawn_throttle()
        Sim->>Sumo: 2. vehicle.add() / person.add() (theo trọng số kịch bản)
        Sim->>Sumo: 3. simulationStep() -> đọc Subscriptions
        Sim->>Sumo: 4. _resolve_campus_collisions() -> slowDown / setSpeed
        Sim->>Sumo: 5. _step_tls_control() -> setPhase / setProgramLogic
        Sim-->>Run: 6. sim.snapshot() (entities + dwell + metrics + signals + trafficLight)
        Run-->>Main: Broadcast JSON State
        Main->>Main: Cập nhật Sidebar, bảng đèn TĐN, thông số
        Main->>Scene: scene.update(state) + trafficLights.update(signals)
    end

    loop Mỗi 16.7ms (60 FPS — requestAnimationFrame)
        Scene->>Scene: poses() -> interpolateEntity(previous, current, fraction)
        Scene->>Scene: computeChaoticPoses() -> tìm khe trống 2D + bám RoadSurfaceMask
        Scene->>Scene: agents.update(poses, dt) -> cập nhật ma trận InstancedMesh
        alt Đang ở Street Mode
            Scene->>Scene: streetController.update(dt, agentPoses) -> vật lý + va chạm + hoạt ảnh
        else Đang ở Bird Mode
            Scene->>Scene: controls.update(nowMs) -> camera toàn cảnh
        end
        Scene->>User: renderer.render(scene, camera)
    end
```

---

## 4. Cây Phụ thuộc giữa các Module (Ai gọi ai?)

```text
[BACKEND]
scripts/build_network.py  ──(xuất tệp)──>  sumo/pilot.*  &  web/public/map.json
                                                │
run.py ──(import)──> simulation.py ──(đọc)──────┘
  │
  └──(HTTP + WS)──> [FRONTEND]

[FRONTEND]
web/src/main.ts
  ├── startup.ts
  ├── scenarios.ts
  ├── types.ts
  └── scene.ts (TrafficScene)
        ├── camera.ts (MapCameraController)
        ├── buildings.ts (buildBuildingsLayer -> visualGroup, pickingMesh, navData)
        ├── streetscape.ts (vỉa hè, dải phân cách, bồn cây D3, đèn đường)
        ├── markings.ts (zebra, vạch kẻ, mũi tên)
        ├── campusStructures.ts (hàng rào, 7 cổng trường)
        ├── trafficLights.ts (TrafficLightLayer)
        ├── benches.ts (buildBenchesMesh)
        ├── spatial.ts (bodyPosition, interpolateEntity)
        ├── chaosTraffic.ts (RoadSurfaceMask, computeChaoticPoses)
        ├── agentModels.ts (AgentRenderer)
        └── Street Mode:
              ├── streetWorld.ts ──(dùng navData từ buildings.ts & streetscape.ts & benches.ts)
              └── streetController.ts ──(dùng streetWorld.ts & streetPlayerModel.ts)
```
