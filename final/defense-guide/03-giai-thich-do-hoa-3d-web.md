# 03. Giải thích Chi tiết Cách Vẽ Đồ họa 3D trên Web (Three.js)

> Giảng viên rất hay hỏi sâu về phần này: *"Tại sao dự án chạy nhẹ vậy, có dùng Blender hay file `.glb` không?"*, *"Làm sao vẽ được 1.654 tòa nhà mà vẫn đạt 60 FPS?"*, *"Cách dựng Thư viện Tạ Quang Bửu, C1, hầm C7, cầu thang cụm D như thế nào?"*, *"Làm sao bấm chuột biết trúng đúng tòa nào?"*, *"Xe máy, người đi bộ, cột đèn được vẽ và chuyển động ra sao?"*. Tài liệu này giải thích từng cơ chế từ gốc đến ngọn.

---

## 1. Triết lý Đồ họa: 100% Procedural Geometry (Không dùng file `.glb`/`.obj`)

- Dự án **không nạp bất kỳ file 3D có sẵn (`.glb`, `.gltf`, `.fbx`) hay ảnh texture `.png`/`.jpg` nào từ bên ngoài**.
- Mọi thứ trên màn hình đều được **tính toán và sinh trực tiếp bằng toán học + Three.js API** từ dữ liệu đa giác 2D trong `web/public/map.json` (`876 KB`):
  - **Ưu điểm**: Dung lượng tải cực nhẹ (`~1,6 MB` tổng cả JS + bản đồ), sửa kiến trúc/màu sắc/kích thước chỉ cần sửa hằng số TypeScript, và **dữ liệu vật lý cho Chế độ Đường phố (`BuildingNavData`) được sinh đồng thời cùng lúc dựng hình** nên không bao giờ lệch collider với hình vẽ!

---

## 2. Năm Kỹ thuật Cốt lõi Giúp WebGL Đạt 60 FPS

Nếu tạo riêng 1 `THREE.Mesh` cho mỗi tường, cửa sổ, thanh lan can, cây xanh và xe máy thì sẽ có hơn **50.000 lệnh vẽ (draw calls)** — trình duyệt sẽ đứng hình ngay lập tức. Dự án giải quyết bằng 5 kỹ thuật kinh điển:

```text
5 KỸ THUẬT TỐI ƯU ĐỒ HỌA 3D TRONG DỰ ÁN
│
├── 1. GeometryBuckets + mergeGeometries()  [buildings.ts, markings.ts, campusStructures.ts, trafficLights.ts]
│      └── Gom hàng nghìn khối có CÙNG vật liệu vào 1 mảng BufferGeometry[] rồi gộp thành ĐÚNG 1 Mesh duy nhất!
│          Ví dụ: 1.654 tòa nhà + hàng nghìn cửa sổ/lan can -> CHỈ TỐN TỐI ĐA 17 DRAW CALLS (17 bucket)!
│
├── 2. InstancedMesh + Vertex Colors        [agentModels.ts, benches.ts, scene.ts (472 cây), streetscape.ts]
│      └── 1 hình học mẫu + 1 vật liệu, gửi mảng ma trận 4x4 (vị trí/xoay/scale) lên GPU vẽ hàng trăm bản sao trong 1 lệnh!
│          Gán màu trực tiếp vào thuộc tính đỉnh (`color` attribute) nên 1 xe máy có lốp đen + yên xám + thân vàng + người xanh
│          vẫn vẽ gói gọn trong cùng 1 vật liệu `vertexColors: true`.
│
├── 3. CanvasTexture thủ tục 2D             [streetscape.ts, buildings.ts, campusStructures.ts, streetPlayerModel.ts]
│      └── Tạo thẻ <canvas> ảo trong RAM, dùng Canvas 2D vẽ gạch terrazzo, mặt đồng hồ TQB, biển "CĂNG TIN",
│          bức hoa gió C1, phù hiệu HUST, cờ Tổ quốc, chữ áo thể dục HUST -> chuyển thành THREE.CanvasTexture.
│
├── 4. LatheGeometry & TubeGeometry         [agentModels.ts, streetPlayerModel.ts, campusStructures.ts]
│      └── Tiện khối tròn xoay từ biên dạng 2D [bán kính, cao độ] (LatheGeometry) để thân/đầu/tay/chân liền mạch;
│          dùng đường cong CatmullRomCurve3 + TubeGeometry vẽ Cổng Parabol và chân/tay cong ngồi ghế đá/xe máy.
│
└── 5. Phân tầng Cao độ Y chống Z-Fighting  [scene.ts, markings.ts, streetscape.ts]
       └── Không bao giờ đặt 2 mặt phẳng trùng cao độ Y (gây nhấp nháy bộ đệm độ sâu):
           Nền đất (-0,15) < land (-0,03) < cỏ (-0,01) < sân/nước/bãi/quảng trường (0,015..0,035)
           < lối bộ (0,045) < đường nội bộ (0,06) < đường nhựa (0,08) < vạch vàng (0,112)
           < vạch trắng/mũi tên (0,114) < zebra (0,115) < dải phân cách (0,32) < chân nhà (0,34) < vỉa hè (0,38).
```

---

## 3. Cách Quy đổi Tọa độ Bản đồ 2D sang Không gian 3D

- Trong **SUMO / `map.json`**: Mặt phẳng 2D là `(x, y)` với `+x` hướng Đông, `+y` hướng Bắc, đơn vị mét.
- Trong **Three.js**: Hệ tọa độ bàn tay phải `(wx, Y, wz)` với `+X` hướng Đông, **`+Y` hướng Lên trời**, **`-Z` hướng Bắc** (`+Z` hướng Nam).
- Do đó mọi điểm `(x, y)` đều đổi sang 3D bằng đúng 2 dòng code:
  ```ts
  const wx = x - origin[0];
  const wz = -(y - origin[1]);
  ```
- **Mẹo cực hay cần nhớ khi thầy hỏi `rotateX(-Math.PI / 2)`**:
  - `THREE.Shape` và `THREE.ExtrudeGeometry` trong Three.js mặc định nằm trên mặt phẳng đứng `XY` (đùn theo trục `+Z`).
  - Khi tạo `polygonShape(rings, origin)` ta đưa `(x - ox, y - oy)` vào mặt `XY`, sau đó xoay toàn bộ hình học quanh trục X góc `-90°` (`rotateX(-Math.PI / 2)`):
    - Trục `+Y` cũ của `Shape` tự động ngả thành **`-Z` (hướng Bắc)**!
    - Chiều đùn `+Z` cũ của `ExtrudeGeometry` tự động dựng đứng lên thành **`+Y` (chiều cao tòa nhà / vỉa hè)**!
- **Dịch tâm phương tiện (`spatial.ts` → `bodyPosition`)**:
  - SUMO xuất `(x, y)` tại **cản trước** xe (góc `angle` theo chiều kim đồng hồ từ hướng Bắc `0°`).
  - Khối 3D xe đặt gốc tại **tâm hình học**, nên phải dịch lùi nửa chiều dài `length / 2` ngược hướng đi:
    `wx = x - ox - sin(angle) * (L/2)`, `wz = -(y - oy - cos(angle) * (L/2))`, và `yaw = -angle * Math.PI / 180`.

---

## 4. Cách Vẽ Từng Nhóm Đối tượng trên Web 3D

### 4.1. Nền đất, Mặt đường, Vỉa hè & Đục lỗ Hầm B1 (`scene.ts`, `streetscape.ts`)
1. **Nền đất & `land` có đục lỗ hầm C7**: Trong `TrafficScene.load()`, hệ thống gọi `buildBuildingsLayer()` **TRƯỚC** khi dựng nền đất để lấy danh sách đa giác lỗ hổng `navData.basementCutouts`. Sau đó đẩy lỗ hổng đó vào `groundShape.holes` (mặt `y = -0,15 m`) và `land.holes` (`y = -0,03 m`) → tạo khoang mở thật đi thẳng xuống hầm B1 (`y = -3,0 m`).
2. **Mặt đường nhựa (`y = 0,08 m`)**: Dùng `ShapeGeometry` dựng trực tiếp từ các đa giác có lỗ (*holes*) đã được Shapely hợp nhất ở Backend, gộp thành 1 lưới duy nhất `mergedRoad`.
3. **Vỉa hè 3D (`0,08 → 0,38 m`)**: Đùn khối `ExtrudeGeometry` dày `SIDEWALK_DEPTH = 0,30 m` gắn mảng 2 vật liệu `[swTopMat, swCurbMat]`:
   - Mặt trên (`swTopMat`): `CanvasTexture` vẽ họa tiết gạch lát terrazzo Hà Nội (lặp theo UV thế giới).
   - Thành đứng (`swCurbMat`): đá bó vỉa tối màu tạo gờ sắc nét với mặt đường.
4. **Cảnh quan vỉa hè & Dải phân cách (`streetscape.ts`)**:
   - `buildRaisedMediansGroup()`: Dựng 3 đảo dải phân cách Đường đôi (bó vỉa trắng cao `0,24 m`, cỏ xanh có texture, cây bóng mát & cây bụi).
   - `buildSidewalkDetailsGroup()`: Rải bồn cây đá, đèn đường cần vươn, thùng rác trên vỉa hè; riêng 5 cây trước mặt D3 (`isD3FrontSidewalkTree`) được xây **5 bồn cây gờ nổi** có đất/cỏ và đăng ký tường va chạm cho Street Mode.
   - `472` cây xanh trong `scene.ts`: Chỉ tốn **2 `InstancedMesh`** (`trunkMesh` hình trụ + `crownMesh` khối 20 mặt `IcosahedronGeometry`).

### 4.2. Vạch kẻ đường, Hàng rào, Cổng trường, Ghế đá & Cột đèn 3D
- **Vạch kẻ & Zebra (`markings.ts`)**:
  - `computeZebraStripes()`: Chia đều dải vạch dọc theo chiều dài qua đường với bề rộng `0,36 m` và khoảng hở `0,36 m`, hướng các thanh vuông góc với trục băng đường (song song dòng xe), gộp vào 1 `BufferGeometry` ở `y = 0,115 m`.
  - `buildRoadMarkingsMesh()`: Tự sinh tam giác (*quad ribbon*) cho vạch vàng (`0,112 m`), vạch trắng đứt/liền & 5 loại mũi tên chỉ hướng (`0,114 m`) → chỉ tốn 2 Mesh (1 vàng, 1 trắng).
- **Hàng rào & 7 Cổng trường (`campusStructures.ts`)**:
  - `buildFencesMesh()`: Duyệt theo polyline `shape`, đặt trụ đứng + thanh ngang/nan sắt hoặc tường xây tùy `style` (`hust_iron`, `huce_wall`, `ktx_iron`, `median_railing`), gộp vào vài bucket tĩnh.
  - `buildGatesGroup()`: Mỗi cổng có hàm dựng chuyên biệt — nổi bật là **Cổng Parabol** (`CatmullRomCurve3` + `TubeGeometry` vẽ vòm parabol kép $y = H(1 - t^2)$), **Cổng Trần Đại Nghĩa** (trụ đá vôi, tường chữ Đại học Bách khoa bằng `CanvasTexture`, barie, bốt bảo vệ), và **Nhà xe D3–D5** (mái tôn sóng `CanvasTexture`, biển chỉ dẫn, cột thép).
- **Ghế đá (`benches.ts`)**: Dùng `RoundedBoxGeometry` bo cạnh mịn cho mặt ghế (`y = 0,46 m`), lưng tựa nghiêng `-0,18 rad`, 2 chân đá → gộp thành 1 hình học gốc rồi nhân bản `26` ghế bằng **1 `InstancedMesh`**.
- **Đèn giao thông 3D (`trafficLights.ts`)**:
  - `pairCornerVehiclePoles()`: Tự động nhóm 4 hướng xe vào ngã tư TĐN thành **2 cột thép chữ L đặt ở 2 góc chéo**, mỗi cột có 2 tay vươn vuông góc mang hộp đèn 3 bóng ngang; thêm 8 trụ đèn đi bộ đặt ở 2 đầu 4 vạch zebra.
  - Phần khung cột + hộp đèn gộp thành lưới tĩnh; riêng các bóng đèn (*lens*) dùng **1 `InstancedMesh`** lưu `instanceColor`. Mỗi khi WebSocket gửi `state.signals`, `TrafficLightLayer.update()` đọc ký tự tại đúng `linkIndex` (`G/g` → xanh sáng, `Y/y` → vàng sáng, `R/r` → đỏ sáng, các bóng còn lại đổi sang màu tối `DIM_*`) và bật `instanceColor.needsUpdate = true`!

### 4.3. Cách Vẽ 1.654 Công trình Kiến trúc (`web/src/buildings.ts`)
Trong `buildBuildingsLayer()`, mỗi tòa nhà trong `data.buildings` được định tuyến vào đúng bộ dựng theo thứ tự ưu tiên `if / else if`:

```text
Footprint từ map.json
 ├── 1. Không phải HUST (!isHust)          --> extrudeShape() -> bucket genericMass (xám nhạt)
 ├── 2. archetype === 'hust_library'       --> buildSymbolicLibrary()        [Thư viện Tạ Quang Bửu]
 ├── 3. name === 'C7'                      --> buildC7ModernBuilding()       [Tổ hợp C7 + Hầm B1]
 ├── 4. name === 'C1'                      --> buildC1AdminBuilding()        [Tòa C1 + Quảng trường C1]
 ├── 5. Có nhiều khối (building.parts)     --> extrude từng part giật cấp + addSymbolicFloorSlices()
 ├── 6. name === 'D3-5' / 'D35'            --> buildD35HollowGroundBuilding() [Tầng 1 trống gửi xe]
 ├── 7. Cụm D (D3,D5,D7,D9) & C3..C10      --> buildDCorridorBuilding()      [Hành lang hở lan can đỏ]
 └── 8. Công trình HUST còn lại            --> extrudeShape() trắng + addSymbolicFloorSlices()
```

**Kỹ thuật đặc sắc bên trong 4 nhóm kiến trúc trọng điểm**:
1. **Cụm Giảng đường D & Cụm C (`buildDCorridorBuilding`)**:
   - Đọc đa giác mặt bằng 2D từ `map.json`, chuẩn hóa gộp cạnh thẳng hàng (`simplifyCollinearXY`), phân loại vai trò từng cạnh ngoài (`corridor` / `stair` / `wall` qua `classifyDEdgeRole`).
   - Dùng `insetPolygonSelectiveXY()` **đẩy lùi riêng các cạnh `corridor` vào trong `1,85–3,2 m`** để tách thành 2 đa giác: **sàn ngoài** (đúc mỏng từng tầng, có đục lỗ cầu thang bằng `polygonShapeWithHoles`) và **lõi phòng học bên trong** (đục cửa sổ `addClassroomCoreWindows`).
   - Dựng cột trắng + kính hành lang + **lan can đỏ đặc trưng HUST** (`#b92b2b`); dựng 6 buồng cầu thang 2 vế đi lên bên phải (`addEnclosedSwitchbackStairwell`, dầm xiên `makeSlopedBeam` + từng bậc thang + chiếu nghỉ + căng tin trống tầng 1 treo biển `CĂNG TIN`), thang chéo `D5 NE → D7` (`addD5ToD7DiagonalStairLink`), sảnh & cầu thang `D7 SW`, và cầu nối mở nhiều tầng `D7–D9` (`addD7ToD9OpenConnector`).
   - Đồng thời ghi từng mặt sàn vào `navData.walkablePolys`, từng vế thang vào `navData.stairRamps`, từng tường/lan can vào `navData.wallSegments`!
2. **Tổ hợp C7 (`buildC7ModernBuilding`)**:
   - Dựng 5 khối chữ E (8–9 tầng), tự phát hiện giao nhau (`isCoveredByOtherPart`) để không vẽ cửa sổ bị khuất bên trong.
   - Cắt nửa mặt phẳng (`clipWorldRingHalfPlane`) tầng 1 phần Nam để mở khoang hầm B1, đẩy đường dốc xuống `y = -3,0 m`, ghi đa giác miệng hầm vào `navData.basementCutouts` để `scene.ts` đục thủng nền đất.
   - Dựng 2 sân trong thụt hướng Tây (`addC7RecessedCourtyard`), bồn cây gạch vàng giật cấp quanh chu vi (`addC7YellowPlanterBed`), chữ nổi 3D đồng vàng `C7` (`addC7Letters3D`) và biển báo hầm (`CanvasTexture`).
3. **Thư viện Tạ Quang Bửu (`buildSymbolicLibrary`)**:
   - Dựng tháp giữa 10 tầng (`36 m`) + 2 cánh 8 tầng (`28,8 m`) căn thẳng mặt hậu, quay mặt chính về hướng Bắc (`-Z`): sảnh 4 cột tròn ghi bạc, 2 mảng lam chắn nắng 10 thanh, đồng hồ tròn (`createTqbClockMesh`), bảng chữ đồng `"THƯ VIỆN TẠ QUANG BỬU"`, phào xanh dương, hành lang 7 cột tầng 9–10 và tượng chữ 3D đỏ **`HUST`**.
4. **Tòa Hành chính C1 & Quảng trường C1 (`buildC1AdminBuilding`)**:
   - Dựng khối trung tâm với bức hoa gió 3 nhịp (`createC1BreezeLatticeMesh`), phù hiệu HUST tròn (`createC1HustCrestMesh`), hàng vòm cong mái, mái che sảnh rộng + 5 bậc granite, cột cờ Tổ quốc (`createC1VietnamFlagMesh`), hai cánh hành lang lan can đỏ nâu và Quảng trường C1 (đài phun nước tròn, tiểu cảnh `I ❤️ BK`, đèn cầu đôi).

### 4.4. Hệ thống Bấm Chọn Tòa nhà (Raycast Picking chính xác)
- Khi dựng từng tòa nhà, các khối đặc gốc (`solidBlocks`) được gộp vào 1 lưới ẩn duy nhất **`pickingMesh`** (chỉ giữ vị trí đỉnh, không gắn vào scene vẽ).
- Đồng thời tạo mảng **`faceToBuilding = new Int32Array(totalTriangles)`** ghi lại: tam giác thứ `k` thuộc tòa nhà số mấy (`buildingIndex`).
- Khi người dùng click chuột (`handleCanvasClick` trong `scene.ts`):
  1. Đổi tọa độ chuột màn hình sang tọa độ chuẩn hóa NDC `[-1, 1]`.
  2. Bắn 1 tia duy nhất `pickingMesh.raycast(raycaster, hits)` — cực nhanh vì chỉ kiểm tra trên 1 mesh.
  3. Lấy giao điểm gần nhất → đọc `hit.faceIndex` → tra `buildings[faceToBuilding[faceIdx]]` trong `O(1)`!
  4. Gọi `createBuildingSelectionFrame()`: vẽ lớp vỏ kính xanh trong suốt + đường viền `EdgesGeometry(blockGeom, 24)` ôm sát đúng hình khối thật của tòa nhà đó.

### 4.5. Cách Vẽ Phương tiện, Người đi bộ & Nhân vật Đường phố
- **Phương tiện & Người SUMO (`agentModels.ts`)**:
  - Mỗi loại tác nhân được chia thành phần tĩnh (`static`) và các phần chuyển động xoay quanh khớp (`pivot`):
    - Người đi bộ: thân+đầu liền khối (`LatheGeometry` trong `buildSeamlessTorsoHead`), 2 chân đứng (`leg`), 2 chân ngồi cong (`seatedLeg` vẽ bằng `CatmullRomCurve3` + `TubeGeometry`), 2 tay (`arm`).
    - Xe máy: khung xe + người lái ngồi nghiêng `0,86×` (`static`), 2 bánh xe (`wheel`).
    - Ô tô: thân sedan + kính + đèn (`static`), 4 bánh xe (`wheel`).
  - Ở mỗi khung hình, `AgentRenderer.update()` tích lũy góc quay bánh $\Delta\alpha = v \cdot \Delta t / R_{\text{wheel}}$ và pha bước chân $\Delta\phi = 2\pi \cdot v \cdot \Delta t / 1{,}4$, lắp ma trận `Matrix4` cho từng instance (cơ chế `matrix = T_agent * T_pivot * R_anim`) rồi gửi 1 lượt lên GPU.
- **Nhân vật Đường phố HUST (`streetPlayerModel.ts`)**:
  - Chỉ có đúng 1 nhân vật nên dùng cây phân cấp `THREE.Group` khớp xương thật (`pelvis → torso → head / arms / legs`), mọi bộ phận đều tiện bằng `LatheGeometry` nối khớp cầu, bọc trong `bodyRoot.scale = 1,13` (cao `~1,64 m`), dán decal đồng phục thể dục HUST bằng `CanvasTexture`, và nội suy góc từng khớp mượt theo 11 trạng thái hoạt ảnh.
