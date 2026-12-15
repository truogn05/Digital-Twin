# 05. Ngân hàng 36 Câu hỏi Phản biện Bảo vệ Đồ án & Gợi ý Trả lời Sắc bén

> Bộ câu hỏi được phân thành **6 chủ đề** từ cơ bản đến hóc búa mà giảng viên hướng dẫn và hội đồng thường đặt ra cho đồ án Digital Twin giao thông & Web 3D. Hãy tập trả lời ngắn gọn: **Kết luận trước → Giải thích cơ chế → Dẫn chứng số liệu/tên hàm thực tế**.

---

## Chủ đề 1: Kiến trúc Tổng thể & Tính Độc đáo của Dự án

**Câu 1: "Digital Twin" trong dự án của em khác gì so với một bản đồ 3D tĩnh hay chỉ mở `sumo-gui`?**
- **Trả lời**: Một bản đồ 3D tĩnh không có trạng thái động; `sumo-gui` chỉ là công cụ kỹ thuật 2D. Hệ thống của em kết nối **2 chiều thời gian thực** giữa động cơ mô phỏng vật lý SUMO (TraCI) và không gian 3D Web: thay đổi kịch bản, lưu lượng hay pha đèn trên Web tác động trực tiếp xuống luồng xe SUMO ngay tức thì, và ngược lại hàng chờ/vị trí/va chạm/tín hiệu đèn từ SUMO phản chiếu 60 FPS lên 3D và thậm chí tương tác va chạm trực tiếp với người dùng trong Chế độ Đường phố.

**Câu 2: Tại sao em phải tách thành 2 mạng đường (`pilot.net.xml` và `build_visual_net()`) trong `scripts/build_network.py`?**
- **Trả lời**: Đây là giải pháp cho xung đột giữa **topo định tuyến** và **hình học hiển thị**. SUMO bắt buộc phải cắt nhỏ đoạn đường (chèn các nút `cross_*`, `med_*`) để người đi bộ băng qua giữa đoạn và tạo micro-edge rẽ vào bãi xe/hầm C7. Nếu vẽ trực tiếp mạng bị băm nhỏ đó lên 3D thì mặt đường sẽ bị răng cưa và gãy khúc tại các nút ảo. Tách `build_visual_net()` giúp mặt đường 3D liền khối, bo góc mềm ở cổng TĐN, nhưng vẫn dùng chung SHA-256 `networkId` và tọa độ `dwellPoints` nên 100% đồng bộ vị trí.

**Câu 3: Làm sao đảm bảo bản đồ 3D trên trình duyệt không chạy lệch phiên bản với mạng SUMO ở Backend?**
- **Trả lời**: Khi `build_network.py` chạy, nó băm SHA-256 tệp `pilot.net.xml` tạo ra `networkId` và băm `pilot.routes.json` tạo ra `routesSha256`, ghi đồng thời vào `pilot.manifest.json` và `web/public/map.json`. Trước khi mở SUMO, `simulation.py` kiểm tra khớp hash mạng và route; phía Web, `networksMatch()` trong `startup.ts` đối chiếu `map.networkId === state.networkId` — nếu lệch sẽ khóa nút Bắt đầu và yêu cầu tải lại (`Ctrl+F5`). Ngoài ra `run.py` còn gắn `Cache-Control: no-store` cho `map.json`.

**Câu 4: Tại sao Backend dùng WebSocket song song với HTTP mà không dùng REST API polling?**
- **Trả lời**: Mô phỏng đẩy danh sách hàng trăm tọa độ xe/người liên tục `5–10` lần mỗi giây (`200 ms` ở `x1`, `100 ms` ở `x2/x4`). WebSocket giữ kết nối TCP song công giúp giảm hoàn toàn chi phí bắt tay HTTP header mỗi nhịp, hỗ trợ server chủ động `broadcast` đồng thời cho nhiều tab trình duyệt, và nhận lệnh điều khiển (`set_tls`, `set_scenario`...) với độ trễ vài mili-giây.

**Câu 5: Khi chạy `sim.step()` nặng, WebSocket server có bị treo không?**
- **Trả lời**: Không. Trong `run.py` (`web_server()`), mọi lời gọi TraCI (`sim.step()` và `handle_command()`) đều được đẩy ra luồng phụ bằng `await asyncio.to_thread(...)` và được tuần tự hóa bằng `asyncio.Lock()`. Vòng lặp `asyncio` chính vẫn phản hồi mạng bình thường, đồng thời bảo đảm quy tắc an toàn của TraCI là chỉ có 1 lệnh chạy tại một thời điểm.

**Câu 6: Tại sao lại xây dựng thêm công cụ `net-build/` thay vì viết tay route trong `build_network.py`?**
- **Trả lời**: Mạng có `625` tuyến đường giao thoa phức tạp giữa 7 bãi đỗ xe, KTX và các cổng. Viết tay danh sách mã edge SUMO rất dễ ngược chiều hoặc đứt đoạn. `net-build/` cung cấp giao diện SVG cho phép bấm chọn trực quan waypoint, tự giải đường ngắn nhất (`route_compiler.py`), kiểm chứng qua SUMO headless (`validate`) trước khi `apply` và có cơ chế `restore` sao lưu an toàn.

---

## Chủ đề 2: Mô phỏng Giao thông SUMO, SL2015 & Các Kịch bản

**Câu 7: Giao thông Việt Nam có xe máy đi dàn hàng ngang — em mô phỏng đặc điểm này trong SUMO như thế nào?**
- **Trả lời**: Em kết hợp **2 lớp**:
  1. Ở **Backend SUMO (`pilot.sumocfg`, `pilot.types.rou.xml`)**: Bật mô hình làn phụ **SL2015** với `lateral-resolution = 0.64 m` (trong làn rộng `3,2 m` chứa được nhiều dải xe máy), bật `lanechange.overtake-right = true`, và định nghĩa **4 biến thể tính cách xe máy** (`moto_fast`, `motorcycle`, `moto_filter`, `moto_slow`) có `latAlignment` khác nhau (`nice`, `compact`, `right`) cùng `lcCooperative="1.0"`.
  2. Ở **Frontend 3D (`chaosTraffic.ts`)**: Bổ sung lớp tìm khoảng trống 2D dựa trên `RoadSurfaceMask` (`0,4 m/ô`) để xe máy tự dàn 3–4 hàng, lách nhẹ bên hông ô tô mà không bao giờ leo lên vỉa hè.

**Câu 8: Tại sao em không dùng `latAlignment="arbitrary"` cho xe máy trong SL2015?**
- **Trả lời**: Qua thực nghiệm trên mạng HUST, các nhánh đường nội bộ và lối vào bãi xe chỉ rộng khoảng `1,6 m`. Khi bật `latAlignment="arbitrary"`, nhiều xe máy dừng lệch mép cuối các làn nội bộ (*internal lanes*) và không tự căn lại được để qua nút, gây kẹt cứng cục bộ. Đổi sang `nice`/`compact`/`right` kết hợp `lcCooperative="1.0"` giải quyết triệt để vấn đề này.

**Câu 9: Tại sao em tắt `time-to-teleport = -1` trong SUMO?**
- **Trả lời**: Mặc định SUMO sẽ tự "dịch chuyển tức thời" (*teleport*) các xe bị kẹt quá 300 giây để che giấu bế tắc. Tắt `time-to-teleport = -1` buộc hệ thống phải bộc lộ trung thực mọi điểm nghẽn hình học hoặc lỗi phân luồng; đạt **`0` lượt teleport** qua tất cả 6 phiên benchmark 600s chứng minh topo mạng và bộ điều phối thực sự thông suốt.

**Câu 10: Em đã xử lý kẹt xe tại nút trước hầm gửi xe C7 (`11198039561`) bằng cách nào?**
- **Trả lời**: Trước đó nút `11198039561` ở chế độ `right_before_left` nên xe đi thẳng trục Đường đôi và xe rẽ vào hầm C7 nhường chéo nhau tạo thành hàng dài đứng yên. Em đã nâng `priority="3"` cho trục chính `856290137`, chuyển nút sang `type="priority"`, đặt `contPos="0"`, `keepClear="false"` trên micro-edge nhánh hầm `1208525181`, và nâng `lcCooperative="1.0"` cho xe máy. Kết quả chạy thử 600s kịch bản Sáng: `99` xe vào hầm C7 trơn tru, thời gian chờ tối đa chỉ `2,6 s`, `0` xe kẹt > 45s và `0` va chạm.

**Câu 11: Cơ chế chuyển tiếp mượt 24 giây giữa các kịch bản hoạt động ra sao? Tại sao không đổi ngay lập tức?**
- **Trả lời**: Nếu đổi đột ngột từ Sáng (dòng vào ồ ạt) sang Chiều (dòng ra ồ ạt), 2 dòng ngược chiều mật độ cực cao sẽ đâm đầu nhau gây tắc cứng tại Cổng TĐN. Hàm `_transition_blend(progress)` dùng đường cong mượt Hermite $s(t)=t^2(3-2t)$ chia `24 s` thành 3 chặng: (0–35%) rút kịch bản cũ về nền trung tính `normal`, (35–65%) giữ nền trung tính để xả giao lộ, (65–100%) dâng lên kịch bản mới, đồng thời tăng nhẹ tốc độ xả cho xe cũ ngược pha — giữ nguyên `runId` và đồng hồ liên tục.

**Câu 12: Hàm `compute_spawn_throttle()` giải quyết vấn đề gì?**
- **Trả lời**: Khi người dùng nhập lưu lượng rất cao (ví dụ 20.000 xe/giờ) hoặc giờ cao điểm kéo dài, nếu vẫn nhồi xe không giới hạn thì hàng đợi `pending` sẽ phình vô hạn và toàn mạng bị nghẽn cứng. `compute_spawn_throttle()` giám sát đồng thời 6 ngưỡng (mật độ xe/người quanh TĐN bán kính 70m/50m, hàng đợi `pending`, tổng xe/người toàn mạng) và hạ tuyến tính hệ số sinh về `[0, 1]` qua `_crowd_scale()`, giữ mạng luôn ổn định.

**Câu 13: Tại sao em dùng TraCI Subscription thay vì gọi `getPosition()` cho từng xe trong vòng lặp?**
- **Trả lời**: Mỗi lời gọi `traci.vehicle.getPosition(vid)` là 1 gói tin TCP khứ hồi sang tiến trình SUMO. Với 300 xe × 6 thuộc tính = 1.800 gói TCP/bước sẽ làm chậm mô phỏng đi nhiều lần. Khi dùng `c.vehicle.subscribe()` một lần lúc xe mới xuất phát, ở các bước sau SUMO đóng gói toàn bộ dữ liệu trả về trong **1 phản hồi duy nhất** ngay khi gọi `simulationStep()`, giúp hệ thống đạt `9,91× – 17,09×` thời gian thực.

**Câu 14: 78 người ngồi trên ghế đá có chạy trong SUMO không?**
- **Trả lời**: Không. Để tiết kiệm chi phí tính toán TraCI và không làm nhiễu thống kê `issued` / tốc độ đi bộ, `select_dwell_entities()` trong `simulation.py` chọn xác định một tập con từ `78` tọa độ `dwellPoints` (theo `seed + 97` và `dwellRatio` của kịch bản) rồi ghép trực tiếp vào danh sách `entities` với `pose: "sit"`. Phía Web nhận `pose === 'sit'` sẽ vẽ tư thế chân gập ngồi chuẩn trên mặt ghế đá `BENCH_SEAT_TOP_Y`.

**Câu 15: Cơ chế phát hiện va chạm nội khu (`_resolve_campus_collisions`) hoạt động thế nào và tại sao phải có vùng miễn phanh sát Cổng TĐN?**
- **Trả lời**: Trong khuôn viên trường (`CAMPUS_INTERNAL_WAYS`), người đi bộ đi chung đường với xe máy. Khi xe máy chạy `>= 1,5 m/s` áp sát người đi bộ `< 1,5 m`, Backend gọi `vehicle.slowDown()` và hãm tạm người đi bộ `0,05 m/s` kèm bật cờ `incident = true` (hiện màu đỏ trên 3D trong `1,2 s`). Tuy nhiên sát miệng Cổng TĐN (`TDN_GATE_NO_BRAKE_RADIUS = 25 m` và `TDN_GATE_NO_BRAKE_EDGES`), mật độ người qua cổng rất cao nên phải loại trừ vùng này để xe không bị phanh chết ngay nút cổ chai giao lộ.

---

## Chủ đề 3: Đèn Giao thông Ngã tư Cổng Trần Đại Nghĩa (`GS_283127795`)

**Câu 16: Ngã tư Cổng TĐN có mấy pha đèn và công thức thuật toán đèn Thông minh (`adaptive`) là gì?**
- **Trả lời**: Có **8 pha** gồm 4 pha xanh chính (`0: tdn`, `2: campus`, `4: ktx`, `6: ped`) xen kẽ 4 pha chuyển tiếp vàng an toàn (`3 s` cho xe, `5 s` cho đi bộ). Thuật toán `select_adaptive_next_group()` thuộc họ **Max-Pressure có Anti-Starvation và Early Gap-Out**:
  - Đếm xe chạy chậm (`< 2,2 m/s`) trong bán kính `115 m` từng nhánh và người đi bộ chờ (`< 0,25 m/s`) trong bán kính `38 m`.
  - Áp suất nhánh xe: $P_g = q_g(1 + w_g/30) + 0{,}14\,w_g\cdot\mathbb{I}(q_g>0)$. Nhánh đi bộ chỉ cạnh tranh khi $q \ge 8$ hoặc chờ $\ge 35\,\text{s}$.
  - Cắt xanh sớm (*gap-out*) nếu nhánh đang xanh hết xe trong khi nhánh khác có hàng chờ; bắt buộc nhường nếu nhánh khác chờ $\ge 48\,\text{s}$ (*anti-starvation*) hoặc đạt `max_green`.

**Câu 17: Nhìn vào bảng kết quả, tại sao đèn `adaptive` rất tốt vào buổi Sáng (`+37,1%` tốc độ) nhưng lại tệ hơn `fixed` vào buổi Trưa (`5,91` vs `17,39 km/h`)?**
- **Trả lời**: *(Đây là câu hỏi ăn điểm tư duy nghiên cứu!)* Buổi Sáng dòng xe **bất đối xứng mạnh** (nhánh vào TĐN rất đông, nhánh ra ít) nên `adaptive` cắt ngắn nhánh vắng để dồn xanh cho nhánh đông → hiệu suất tăng vọt. Ngược lại, buổi Trưa cả 4 nhánh đều **bão hòa đồng thời**: ngưỡng `min_green` ngắn (`6–8 s`) khiến thuật toán đổi pha quá nhanh theo biến động áp suất tức thời, làm tiêu tốn quá nhiều thời gian chết ở các pha chuyển tiếp vàng (`3–5 s`) và thời gian xe khởi hành lại từ trạng thái dừng (*start-up lost time*).
- **Hướng khắc phục**: Phát hiện trạng thái bão hòa đa hướng ($\ge 3$ nhánh cùng đông) để tự động nâng `min_green` lên `14–18 s` và thêm ngưỡng trễ (*hysteresis*) trước khi đảo pha.

**Câu 18: Khi chuyển chế độ thủ công (`manual`) và bấm đổi pha, đèn có nhảy thẳng từ xanh sang đỏ gây tai nạn không?**
- **Trả lời**: Không bao giờ. Mọi chuyển pha trong `Simulation._start_tls_transition()` đều bắt buộc đi qua pha chuyển tiếp vàng an toàn (`3 s` cho nhánh xe, `5 s` cho nhánh đi bộ) trước khi bật xanh nhóm pha đích.

---

## Chủ đề 4: Đồ họa 3D trên Web (Three.js, Tòa nhà, Tác nhân & Tối ưu)

**Câu 19: Làm thế nào để vẽ 1.654 tòa nhà chi tiết mà trình duyệt vẫn mượt 60 FPS?**
- **Trả lời**: Không tạo 1.654 (hay hàng chục nghìn) `THREE.Mesh` riêng lẻ. Trong `buildings.ts`, em phân toàn bộ hình học (tường, kính, lan can đỏ, bồn gạch, cột...) vào đúng **17 bucket vật liệu tĩnh (`GeometryBuckets`)** rồi gộp mỗi bucket thành **1 `Mesh` duy nhất** bằng `mergeGeometries()`. Kết quả là toàn bộ 1.654 công trình chỉ tốn tối đa **17 draw calls** trên GPU!

**Câu 20: Hệ thống có dùng mô hình 3D tải từ Blender (`.glb`) không? Ưu nhược điểm của cách vẽ bằng code (procedural)?**
- **Trả lời**: Không dùng `.glb`, 100% dựng thủ tục bằng Three.js (`ExtrudeGeometry`, `BoxGeometry`, `CylinderGeometry`, `LatheGeometry`, `TubeGeometry`, `CanvasTexture`).
  - *Ưu điểm*: Tải cực nhanh (`web/dist` chỉ ~1,6 MB), ăn khớp tuyệt đối tọa độ thực địa OSM/Overture, và sinh luôn dữ liệu va chạm/sàn đa tầng (`BuildingNavData`) cho Chế độ Đường phố.
  - *Nhược điểm*: Khó tạo chi tiết điêu khắc hữu cơ cực phức tạp như phần mềm CAD/Blender, và file `buildings.ts` dài (~7.000 dòng) cần tách module nếu mở rộng thêm nhiều tòa nữa.

**Câu 21: Giải thích cách dựng hành lang hở lan can đỏ và cầu thang đi lên được ở cụm nhà D (`D3`, `D5`, `D7`, `D9`)?**
- **Trả lời**: Từ đa giác mặt bằng 2D của tòa nhà, `classifyDEdgeRole()` gán nhãn từng cạnh là `corridor` (hành lang), `stair` (ô cầu thang) hay `wall` (tường kín). Sau đó `insetPolygonSelectiveXY()` đẩy lùi riêng các cạnh `corridor` vào trong `~2–3 m` để tạo lõi phòng học đặt thụt bên trong, còn phần vỏ ngoài được đúc thành 5 bản sàn mỏng (`polygonShapeWithHoles` có khoét lỗ hình chữ nhật tại vị trí ô cầu thang), gắn cột trắng, kính và lan can đỏ `#b92b2b`. Bên trong lỗ khoét, `addEnclosedSwitchbackStairwell()` dựng 2 vế thang dầm xiên (`makeSlopedBeam`) + chiếu nghỉ đi lên từ bên phải. Song song đó, mỗi bản sàn và mỗi vế thang được ghi vào `navData.walkablePolys` và `navData.stairRamps` để nhân vật đi bộ leo lên thật được.

**Câu 22: Em đục hầm gửi xe B1 tòa `C7` đi xuống âm `-3,0 m` dưới lòng đất như thế nào mà không bị mặt đất che mất?**
- **Trả lời**: Em dùng kỹ thuật **thứ tự khởi tạo đảo ngược + đục lỗ `Shape.holes`**: trong `TrafficScene.load()`, `buildBuildingsLayer()` được gọi **trước** khi dựng mặt đất. Khi `buildC7ModernBuilding()` dựng đường dốc xuống hầm B1, nó xuất đa giác miệng hầm vào `navData.basementCutouts`. Sau đó `scene.ts` đẩy trực tiếp các đa giác này vào `groundShape.holes` (mặt `y = -0,15 m`) và `land.holes` (`y = -0,03 m`), nên mặt đất mở rỗng hoàn toàn dẫn thẳng xuống sàn hầm `y = -3,0 m`.

**Câu 23: Tại sao không bị hiện tượng nhấp nháy mặt đường và vạch kẻ đường (*z-fighting*)?**
- **Trả lời**: Em áp đặt bảng phân tầng cao độ `Y` tuyệt đối và tách biệt rõ ràng giữa mọi lớp: nền đất (`-0,15`) < `land` (`-0,03`) < cỏ/quảng trường (`-0,01..0,035`) < đường nội bộ (`0,06`) < nhựa đường (`0,08`) < vạch vàng (`0,112`) < vạch trắng/mũi tên (`0,114`) < zebra (`0,115`) < dải phân cách (`0,32`) < chân nhà (`0,34`) < vỉa hè (`0,38`).

**Câu 24: Khi click chuột lên 1 tòa nhà, làm sao xác định trúng đúng tòa nhà đó trong khi 1.654 tòa đã bị gộp chung vào 17 mesh?**
- **Trả lời**: Lúc gộp hình học, em tạo thêm 1 lưới ẩn `pickingMesh` từ các khối đặc (`solidBlocks`) và 1 mảng ánh xạ phẳng `faceToBuilding: Int32Array` có độ dài bằng tổng số tam giác (`faceToBuilding[triIndex] = buildingIndex`). Khi click chuột, `Raycaster` chỉ kiểm tra đúng 1 lưới `pickingMesh`, lấy `hit.faceIndex` và tra ngược ra tòa nhà trong độ phức tạp $O(1)$. Sau đó `createBuildingSelectionFrame()` dựng khung chọn ôm sát đúng các khối thật của tòa đó (kể cả nhà chữ E/L).

**Câu 25: Phương tiện SUMO chỉ gửi 5 gói/giây, làm sao trên Web xe chạy mượt 60 FPS và không bị giật cục?**
- **Trả lời**: `TrafficScene.update()` lưu 2 mốc trạng thái `previous` và `current` cùng khoảng thời gian đo thực tế `interval` (làm mượt theo trung bình hàm mũ). Ở mỗi khung hình 60 FPS, `poses()` tính `fraction = (now - receivedAt) / interval` kẹp trong `[0, 1]` (không bao giờ ngoại suy quá đà gây xuyên tường), nội suy tuyến tính vị trí `(x, y)` và nội suy **cung góc ngắn nhất** `((curr - prev + 540) % 360) - 180` trong `spatial.ts` (nhờ vậy khi xe quay qua mốc `359° → 1°` không bị xoay ngược 358°!). Nếu khoảng nhảy `> 22 m` (trường hợp sinh/hủy đột ngột), bỏ qua nội suy.

**Câu 26: `RoadSurfaceMask` trong `chaosTraffic.ts` làm việc như thế nào? Có làm nặng trình duyệt không?**
- **Trả lời**: Nó chỉ raster hóa **1 lần duy nhất** lúc nạp `map.json` toàn bộ đa giác đường/vỉa hè/dải phân cách vào một mảng `Uint8Array` độ phân giải `0,4 m/ô` (~2.400 × 2.460 ô ≈ `5,9 MB` RAM), mỗi ô dùng 5 bit cờ (`ROAD_BIT`, `SIDEWALK_BIT`, `SERVICE_ROAD_BIT`, `WALKABLE_BIT`, `MEDIAN_BIT`). Khi chạy 60 FPS, việc kiểm tra xe có bị lấn vỉa hè không chỉ là 1 phép đọc mảng `O(1)` kèm tìm kiếm nhị phân 5 bước (`clampLateral`), tốn chưa tới `1 ms`/frame.

**Câu 27: Cột đèn giao thông 3D đổi màu đồng bộ với SUMO như thế nào?**
- **Trả lời**: Mỗi đèn trong `map.json` (`signalAssemblies`) lưu danh sách `linkIndices` khớp chính xác vị trí ký tự trong chuỗi trạng thái `state.signals[].state` (ví dụ `"GGrrryy..."`) của SUMO. Trong `TrafficLightLayer`, toàn bộ bóng đèn là 1 `InstancedMesh`. Mỗi nhịp WebSocket, `resolveVehicleAspect()` và `resolvePedAspect()` đọc ký tự tại đúng `linkIndex` và cập nhật màu `LIT_*` / `DIM_*` trực tiếp vào `instanceColor`.

**Câu 28: Xe máy, ô tô, người đi bộ được vẽ bằng cách gì để vừa có hoạt ảnh chân tay/bánh xe vừa nhẹ?**
- **Trả lời**: Dùng `AgentRenderer` (`agentModels.ts`): chia mỗi model thành ít bộ phận (`static` + `leg`/`arm`/`wheel`), tô màu trực tiếp vào đỉnh (`vertexColors: true`) và tạo 1 `InstancedMesh` cho mỗi bộ phận. Riêng thân+đầu người tiện liền mạch bằng `LatheGeometry`, chân ngồi ghế đá uốn cong bằng `CatmullRomCurve3` + `TubeGeometry`. Mỗi frame chỉ cập nhật ma trận biến đổi 4×4 theo vận tốc thực tế (`STRIDE_LENGTH = 1,4 m`).

---

## Chủ đề 5: Chế độ Đường phố (Street Mode) & Vật lý Va chạm

**Câu 29: Làm sao nhân vật trong Chế độ Đường phố đi bộ được trên nhiều tầng nhà, leo cầu thang và không xuyên tường?**
- **Trả lời**: `StreetWorld` nạp toàn bộ `BuildingNavData` từ `buildings.ts` và chia `wallSegments` + `cylinders` vào **lưới băm không gian `16×16 m` (`wallGrid`, `cylGrid`)** để truy vấn va chạm `O(1)`. Mỗi frame:
  1. `sampleSupport(x, z, feetY)` tìm bề mặt đỡ hợp lệ gần chân nhất (vỉa hè, sàn tầng 1–5 có trừ lỗ khoét `holes`, cầu thang `stairRamps`, hoặc đường dốc hầm B1 `basementCutouts`), cho phép bước lên bậc tối đa `MAX_STEP_UP = 0,48 m`.
  2. `resolveStaticCollisions()` đẩy hình tròn bán kính `PLAYER_RADIUS = 0,24 m` ra khỏi đoạn tường/trụ theo pháp tuyến → tự động tạo hiệu ứng **trượt dọc tường (wall-sliding)** tự nhiên.

**Câu 30: Làm sao nhân vật ở dưới hầm B1 tòa `C7` không bị đụng xe máy đang chạy trên mặt đường phía trên?**
- **Trả lời**: Trong `StreetWorld.resolveDynamicCollisions()`, hệ thống kiểm tra cao độ chân nhân vật `feetY`: khi `feetY < -0,5 m` (đang ở trong khoang hầm ngầm), va chạm với các `AgentPose` trên mặt đường được tự động bỏ qua!

**Câu 31: Camera góc nhìn thứ 3 xử lý ra sao khi nhân vật đi vào hành lang hẹp hoặc xuống hầm C7?**
- **Trả lời**: `StreetWorld.resolveCameraDistance()` bắn tia 2D từ vị trí vai nhân vật về phía camera; nếu cắt tường/lan can, nó lập tức thu ngắn khoảng cách cần camera (`MIN_CAMERA_DIST = 1,8 m`) để camera không bị lọt ra sau tường. Đồng thời trần `ceilingY` của hầm B1 kẹp độ cao camera lại để không bị vướng mặt đất phía trên.

**Câu 32: Em đã giải quyết bài toán tỷ lệ giữa nhân vật Street Mode và người đi bộ / xe máy SUMO như thế nào?**
- **Trả lời**: Ban đầu nhân vật Street Mode chỉ cao `~1,45 m` nên trông bị lọt thỏm cạnh người SUMO `1,70 m`. Em đã bọc toàn bộ khớp xương `StreetPlayerAvatar` vào `bodyRoot` với tỷ lệ `1,13` (cao `~1,64 m`, `PLAYER_HEIGHT = 1,66 m`), đồng thời căn chỉnh người đi bộ SUMO về `~1,644 m` và xe máy tổng cao `~1,54 m` → đạt tỷ lệ 1:1 tự nhiên khi đứng cạnh nhau.

---

## Chủ đề 6: Kiểm thử, Hạn chế Thực tế & Hướng Phát triển

**Câu 33: Em kiểm thử hệ thống bằng những lớp nào?**
- **Trả lời**: Hệ thống có **3 tầng kiểm thử tự động** với `121` test case:
  1. Kiểm thử Python (`tests/test_network.py`, `test_simulation.py`, `test_surfaces.py`, `check_web.py`): kiểm tra topo mạng, quyền cấm ô tô, 625 routes, trọng số kịch bản, đèn TLS, tính hợp lệ bề mặt Shapely và tích hợp SUMO thật.
  2. Kiểm thử công cụ `net-build/test_net_build.py`: kiểm tra compiler XML/JSON, giải đường và chạy SUMO headless.
  3. Kiểm thử TypeScript (`web/src/*.test.ts`): 12 suite kiểm tra trực tiếp hình học 3D, `RoadSurfaceMask`, `chaosTraffic`, raycast `buildings`, camera, đèn 3D, leo cầu thang & xuống hầm B1 Street Mode.

**Câu 34: Điểm hạn chế lớn nhất hiện nay của dự án là gì? (Câu hỏi chắc chắn gặp!)**
- **Trả lời thẳng thắn, có chiều sâu kỹ thuật**: Có 4 hạn chế chính em đã tự kiểm toán và ghi nhận rõ:
  1. **Dữ liệu lưu lượng đầu vào là giả định theo giờ học**, chưa hiệu chuẩn trực tiếp từ số liệu đếm xe thực địa (camera/cảm biến) tại ngã tư TĐN.
  2. **Thuật toán đèn `adaptive` bị giảm hiệu suất khi bão hòa đa hướng buổi Trưa** do `min_green` ngắn gây đảo pha nhiều; cần bổ sung chế độ chống bão hòa (nâng `min_green` + hysteresis).
  3. **Kiến trúc chi tiết 3D mới tập trung ở vùng lõi HUST** (`C1`, `TQB`, `C7`, cụm `D`, cụm `C3–C10`), các khu phụ như Nhà B1 và KTX vẫn ở dạng khối trắng giật cấp cơ bản.
  4. **Chưa có mô hình đỗ xe vật lý từng ô** trong bãi xe (hiện phương tiện kết thúc chuyến khi đi vào nhánh bãi đỗ).

**Câu 35: Nếu phát triển tiếp thành đề tài nghiên cứu / sản phẩm thực tế, em sẽ làm gì tiếp theo?**
- **Trả lời**: 3 hướng thực tiễn nhất:
  1. **Tích hợp thị giác máy tính (YOLO + ByteTrack)** đếm lưu lượng theo loại xe và hướng rẽ từ video thực địa ngã tư TĐN để hiệu chuẩn ma trận O-D thật (chuyển từ *mô phỏng kịch bản* sang *Bản sao số hiệu chuẩn thực tế*).
  2. **Thử nghiệm học tăng cường (RL — DQN / PPO) hoặc Max-Pressure chống bão hòa** cho bài toán điều khiển đèn thích ứng nhiều nút liên kết (mở rộng sang ngã tư Tạ Quang Bửu – Lê Thanh Nghị – Giải Phóng).
  3. **Tối ưu phân tải Web 3D** (tách `buildings.ts` theo cụm kiến trúc, hỗ trợ tải lười/LOD khi mở rộng sang toàn bộ khuôn viên ĐH Kinh tế Quốc dân và ĐH Xây dựng).

**Câu 36: Nếu thầy hỏi "Có thể chạy mô phỏng trên máy không có GPU rời hoặc không cài Three.js nặng không?"**
- **Trả lời**: Hoàn toàn chạy tốt. Frontend đã tối ưu tối đa số draw call (17 mesh công trình + vài `InstancedMesh` cho xe/cây/ghế/đèn), không dùng bóng đổ động `ShadowMap` tốn GPU và không dùng post-processing nặng nên chạy mượt trên GPU tích hợp laptop phổ thông; ngoài ra hệ thống vẫn có chế độ `--headless` để chạy benchmark thu thập số liệu không cần bất kỳ đồ họa nào.
