# Nhật Ký Thay Đổi Dự Án (`changelog.md`)

> **Quy tắc**: Sau **mọi lần sửa code/cấu hình**, chèn 1 mục mới lên **đầu** phần *Lịch sử thay đổi* (ngay dưới đường kẻ ngang) theo đúng mẫu bên dưới.
> Khi file vượt quá **30 mục**, chuyển các mục cũ nhất sang `.agents/memory/changelog-archive.md` để giữ nhẹ ngữ cảnh.

### Mẫu ghi log chuẩn
```markdown
## [YYYY-MM-DD HH:MM] <Tiêu đề ngắn gọn>
- **Yêu cầu / Nguyên nhân**: ...
- **Files & Vùng đã sửa**: `path/to/file` (`symbol`, Lx-Ly)
- **Thay đổi chính**: ...
- **Kiểm chứng**: `<lệnh>` → PASS / FAIL / Chưa chạy (lý do)
- **Ảnh hưởng / Lưu ý cho phiên sau**: ...
```

---

## [2026-11-26 14:28] Sửa lỗi ô tô và xe máy chồng lên nhau trên 3D (Hard 2D Non-Overlap Solver)
- **Yêu cầu / Nguyên nhân**: Khi kết hợp SUMO SL2015 sublane với `chaosTraffic.ts`, việc cộng thêm `baseSlot`/`along` lớn đè lên tọa độ sublane, bỏ qua Pass 2 lúc dừng đèn đỏ và `roadMask.clampLateral` ép ngược xe máy từ lề đường vào bụng ô tô gây chồng hình ô tô–xe máy.
- **Files & Vùng đã sửa**:
  - `web/src/chaosTraffic.ts` (`vehicleHalfDims`, `syncItemOffsets`, `computeChaoticPoses` — Pass 5–6 Hard 2D Non-Overlap Solver + chế độ `sublaneMode` gọn nhẹ khi có `roadMask`; nâng `minSep` người đi bộ lên `0.54m`)
  - `web/src/chaosTraffic.test.ts` (thêm test hàng đợi dừng đèn đỏ 2 ô tô + 4 xe máy có `RoadSurfaceMask` kiểm tra 0 chồng hình và không leo vỉa hè)
- **Thay đổi chính**:
  - Giảm độ lệch thẩm mỹ `baseSlot`/`along` khi chạy cùng `roadMask` (SUMO SL2015 đã rải ngang sẵn) để không đẩy xe máy lấn ngược vào thân ô tô.
  - Bổ sung Pass 6 giải ràng buộc chống chồng 2D lặp 5 vòng cho **tất cả** cặp `car–car`, `car–moto`, `moto–moto` (kể cả khi dừng `speed = 0`, mọi góc xoay tại ngã tư), hỗ trợ thoát ra hai bên hông hợp lệ hoặc lùi ra sau đuôi ô tô nếu hai bên hông chạm vỉa hè, đồng bộ ngược lại vào `stateMap`.
- **Kiểm chứng**:
  - `node --experimental-strip-types --test web/src/chaosTraffic.test.ts` → PASS (9/9).
  - Kiểm tra thực chiến 100 frame SUMO thật (`morning`, 15.493 cặp `car–moto` trên `map.json`) → `carMotoOverlaps: 0`, `carCarOverlaps: 0`.
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Không.

## [2026-11-25 22:37] Dựng lại model người 3D liền khối (người đi bộ, ngồi ghế đá & người lái xe máy)
- **Yêu cầu / Nguyên nhân**: Model người cũ ghép từ các khối capsule/sphere rời nhau, để lộ khe hở ở cổ, vai–nách, hông và khuỷu/đầu gối; cần dựng lại thành hình khối liền mạch.
- **Files & Vùng đã sửa**:
  - `web/src/agentModels.ts` (`lathe`, `curvedLimb`, `buildSeamlessTorsoHead`, `buildPedestrian`, `buildMotorcycle`, `AgentRenderer.drawKind` L109-310 & L486)
  - `web/src/agentModels.test.ts` *(tạo mới)* — kiểm tra độ liên tục geometry, chiều rộng vai che kín khớp tay và tọa độ hữu hạn cho cả 4 loại tác tử.
- **Thay đổi chính**:
  - Thay thân trụ + đầu rời bằng khối điêu khắc `LatheGeometry` liền mạch từ hông → eo → ngực → cầu vai → cổ → đầu (`buildSeamlessTorsoHead`), bổ sung cầu vai ôm trọn đầu khớp tay (`pivot ±0.165` lồng trong vai rộng `±0.24`, góc khép tay `-0.04`).
  - Dựng tay và chân đứng thuôn mượt (`LatheGeometry`) kèm bàn chân bo tròn lồng sâu trong khớp vai/hông; dựng chân ngồi ghế đá và tay/chân người lái xe máy bằng ống cong liên tục `TubeGeometry` (`curvedLimb`) không còn gãy khúc tại đầu gối/khuỷu tay.
- **Kiểm chứng**:
  - `node --experimental-strip-types --test web/src/agentModels.test.ts` → PASS (1/1).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Không.

## [2026-11-25 18:30] Bật SUMO Sublane + Gap-Seeking cho xe máy/người đi bộ & Thay ngồi đất bằng ghế đá 3 chỗ
- **Yêu cầu / Nguyên nhân**: (1) Xe máy xếp hàng dọc sau ô tô thiếu thực tế khi vẫn còn chỗ trống; cần xe máy & người đi bộ chủ động đi vào chỗ trống, lộn xộn tự nhiên hơn. (2) Chuyển toàn bộ người ngồi từ ngồi đất sang ngồi trên ghế đá dài 3 chỗ, sắp xếp đối xứng và đều tại Quảng trường Thư viện Tạ Quang Bửu.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`write_config` L1119-1195; `_build_plaza_benches_and_dwell_points` & `_bench_*` L2860-2985; `export_map` L3253-3271)
  - `simulation.py` (`Simulation.step` L1500-1522 — thêm biến thể `moto_filter`)
  - `web/src/benches.ts` *(tạo mới)* (`buildBenchesMesh`, `BENCH_SEAT_TOP_Y`)
  - `web/src/types.ts` (`BenchSpec`, `MapData.benches`)
  - `web/src/scene.ts` (`TrafficScene.load` nạp `buildBenchesMesh`)
  - `web/src/agentModels.ts` (`buildPedestrian`, `AgentRenderer.drawKind` — tư thế ngồi ghế gập đầu gối `seatedLeg`, đặt hông khớp `BENCH_SEAT_TOP_Y`)
  - `web/src/chaosTraffic.ts` (`RoadSurfaceMask` thêm `WALKABLE_BIT`/`isWalkableWorld`/`clampPedestrianLateral`; `computeChaoticPoses` thêm Pass 0 gap-seeking xe máy & Pass 3–4 gap-seeking/tránh nhau người đi bộ, khóa nguyên vị trí người ngồi ghế)
  - `tests/test_network.py`, `web/src/chaosTraffic.test.ts` (bổ sung unit tests cho ghế đá đối xứng & gap-seeking)
  - Tái tạo `sumo/pilot.sumocfg`, `sumo/pilot.types.rou.xml`, `sumo/pilot.manifest.json`, `web/public/map.json`, `web/dist/*`.
- **Thay đổi chính**:
  - Bật mô hình sublane SL2015 trong SUMO (`lateral-resolution="0.64"`, `lanechange.overtake-right="true"`, `latAlignment="nice"/"compact"/"right"`, `minGapLat="0.38"`, `lcSublane="1.8"`, `lcSpeedGain="3.0-3.8"`, `jmCrossingGap="3.0"`), cùng tinh chỉnh pedestrian striping (`stripe-width="0.52"`, `dawdling="0.28"`).
  - Thêm Pass 0 chủ động tìm khoảng trống ngang (gap-seeking) cho xe máy khi gặp xe chậm/ô tô phía trước và Pass 3–4 tản ngang/tránh nhau cho người đi bộ đang đi trên vùng đi bộ hợp lệ; giữ nguyên tọa độ tuyệt đối cho người ngồi ghế (`pose === 'sit'`).
  - Thay thế toàn bộ điểm ngồi đất bằng 30 chiếc ghế đá dài 2.2m × 3 chỗ (90 chỗ ngồi), trong đó Quảng trường Thư viện Tạ Quang Bửu có 12 ghế (36 chỗ) đối xứng gương tuyệt đối qua trục lối vào chính `x = 304.35`; dựng model ghế đá 3D dạng `InstancedMesh` và tư thế người ngồi gập gối chân chạm mặt sân.
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS (validate 246 moto, 46 car, 333 ped; 30 benches, 90 dwellPoints).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `$env:SUMO_INTEGRATION='1'; python -m unittest discover -s tests -p "test_simulation.py" -v` → PASS cho toàn bộ test liên quan (`test_all_four_scenarios_and_live_smooth_transition`, `test_campus_plaza_sitting_and_zero_sumo_faults`, `test_overload_is_pending_and_zero_only_stops_new_demand`, `test_signals_populated_on_start_and_synced_every_step_with_sumo`: **0 collisions, 0 teleports**; 3 lỗi còn lại là pre-existing từ commit `84ccec2`).
  - `node --experimental-strip-types --test web/src/chaosTraffic.test.ts` → PASS (8/8).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**:
  - Trong SUMO SL2015, không dùng `latAlignment="arbitrary"` trên mạng này vì nhánh nội bộ HUST rộng `1.6m` dễ kẹt ở cuối internal junction lane; giữ `nice`/`compact`/`right` với `lateral-resolution="0.64"`, `minGapLat="0.38"`, `jmCrossingGap="3.0"` để đạt 0 collisions và 0 teleports.
  - TraCI `vehicle.add()` không hỗ trợ keyword `departPosLat`.

## [2026-11-24 16:40] Thiết lập hệ thống Context Engineering, Memory Bank, Skills & Graphify
- **Yêu cầu / Nguyên nhân**: Tránh việc AI agent phải đọc lại toàn bộ dự án mỗi khi sửa tính năng nhỏ; bổ sung quy trình ghi log bắt buộc, bảng định tuyến "sửa gì → ở đâu" và đồ thị mã nguồn Graphify.
- **Files & Vùng đã sửa**:
  - `AGENTS.md` (bổ sung Mục 3–5: giao thức đọc ngữ cảnh, bảng định tuyến nhanh, quy tắc ghi log & đồng bộ).
  - `.gitignore` (bỏ ignore `.agents/` để track trong Git cùng `graphify-out/`).
  - `.agents/memory/workflow.md`, `codebase-map.md`, `active-context.md`, `changelog.md` (tạo mới).
  - `.agents/skills/graphify/SKILL.md`, `change-router/SKILL.md`, `context-sync/SKILL.md` (tạo mới).
  - `.agents/rules/graphify.md`, `.agents/workflows/graphify.md` (cài bởi `graphify antigravity install`).
  - `.graphifyignore`, `.gitattributes` (lọc dữ liệu tĩnh & merge driver cho `graph.json`).
  - `graphify-out/*` (sinh đồ thị mã nguồn ban đầu: 748 nodes, 1.936 edges, 38 communities).
- **Thay đổi chính**: Áp dụng mô hình *Progressive Disclosure* + Memory Bank + Graphify AST Knowledge Graph + *Compound Engineering* theo quy chuẩn Antigravity; cài Git hooks tự cập nhật đồ thị (`post-commit`, `post-checkout`, `post-merge`, `post-rewrite`).
- **Kiểm chứng**: `graphify extract . --code-only` & `graphify cluster-only . --no-label` → PASS (748 nodes, 1.936 edges, 0 token); `graphify query "traffic light TDN"` → PASS; `graphify hook install` → PASS.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Mọi phiên sau bắt buộc đọc `.agents/memory/active-context.md` đầu phiên và chạy quy trình `context-sync` cuối phiên.

## [2026-11-24] Mốc lịch sử Git trước khi bật `changelog.md` (tham chiếu nhanh)
- `84ccec2`: sửa logic giao thông trong SUMO.
- `4c014c5`: thêm model 3D (`web/src/agentModels.ts`, `web/src/agentsPreview.ts`).
- `92c8b09`: sửa lại logic giao thông và thêm điều khiển đèn giao thông ngã tư TĐN.
- `10ea9d4`: sửa kịch bản các thời điểm.
- `3041e2c` (`2026-11-23`): sửa kịch bản cho buổi sáng.
- `b7e90a9` (`2026-11-23`): sửa vạch qua đường (`web/src/markings.ts`).
