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

## [2026-12-22 00:46] Phóng to chữ và bố cục Hình 3.1 (`fig-3-1-dual-network`) & stage toàn bộ tệp sơ đồ cần thiết
- **Yêu cầu / Nguyên nhân**: Hình 3.1 (bố cục 4 cột ngang `W/H = 2,52`) hiển thị chữ quá nhỏ trên trang A4; người dùng yêu cầu tăng kích thước chữ, phóng to toàn bộ biểu đồ và `git add` (stage) toàn bộ các tệp sơ đồ cần thiết.
- **Files & Vùng đã sửa**:
  - `final/latex/diagrams/fig-3-1-dual-network.d2`: đổi sang bố cục 2 hàng ngang (`1 → 2` trên, `3 → 4` dưới) và tăng cỡ chữ (`26` tiêu đề cụm, `22–24` khối, `20` nhãn cạnh).
  - `final/latex/Images/diagrams/fig-3-1-dual-network.{svg,png}`: render lại với `-Pad 10` (`5508 × 4400`, `W/H = 1,25`).
  - `final/latex/NoiDung/Chuong3.tex` (`L8`): tăng khung nhúng `\diagramfigure[0.95]` → `\diagramfigure[1.0]`.
- **Kiểm chứng**:
  - `render-d2.ps1` → SVG + PNG PASS; kiểm tra trực quan `fig-3-1-dual-network.png` chữ lớn, rõ, không đè nhãn.
  - 2 lượt `xelatex` (`EXIT=0`) → `final/latex/main.pdf` (**33 trang**, `9.686.258` byte, `Overfull \hbox` lớn nhất `2,72 pt`; cảnh báo cũ `qcvn41` undefined do `main.tex` không gọi `TaiLieuThamKhao.tex`).
  - `git add` thành công (26 mục thay đổi trên `git status`: 8 nguồn `.d2`, xóa `fig-4-1-sim-step.mmd`, 16 tệp PNG/SVG tương ứng và `Chuong3.tex`; `fig-2-3-ws-sequence.*` không đổi so với HEAD); không stage các tệp sơ đồ thừa `fig-4-3-tls-state.*` và `fig-5-4-street-mode.*`, không chạy `git commit`.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Đang staged sẵn trong Git chờ người dùng tự commit.

## [2026-12-21 23:45] Vẽ lại toàn bộ 9 sơ đồ báo cáo bằng `/diagram-skills` (8 D2 + 1 Mermaid), giữ nguyên nội dung `.tex` và text trong sơ đồ
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu vẽ lại toàn bộ sơ đồ hiện dùng trong báo cáo bằng đúng các sub-skill `/diagram-skills` (`d2-architect`, `d2-activity`, `sequence`), giữ nguyên nội dung `.tex` của báo cáo và giữ nguyên toàn bộ text trong các sơ đồ hiện có.
- **Files & Vùng đã sửa**:
  - `final/latex/diagrams/`: tạo mới 8 tệp D2 (`fig-2-1-architecture.d2`, `fig-2-2-deployment.d2`, `fig-3-1-dual-network.d2`, `fig-4-1-sim-step.d2`, `fig-4-3a-tls-fixed.d2`, `fig-4-3b-tls-adaptive.d2`, `fig-4-3c-tls-manual.d2`, `fig-5-2-buildings-3d.d2`), xóa 8 tệp `.mmd` tương ứng cũ, giữ nguyên `fig-2-3-ws-sequence.mmd`.
  - `final/latex/Images/diagrams/`: xuất lại SVG + PNG độ phân giải cao cho 8 sơ đồ D2 và verify/render lại `fig-2-3-ws-sequence.png`.
  - `final/latex/README.md`: cập nhật mô tả `diagrams/` (8 D2 `.d2` + 1 Mermaid `.mmd`). Không chỉnh sửa bất kỳ tệp `.tex` nào.
- **Kiểm chứng**:
  - `render-d2.ps1` (8/8 SVG + PNG OK) & `mermaid-verify.mjs` (`1/1 block compile OK` cho `fig-2-3-ws-sequence.mmd`).
  - Kiểm tra tỷ lệ `W/H` & xem trực quan từng PNG: không đè chữ, không cắt viền (`2.1: 2.27`, `2.2: 1.35`, `2.3: 1.21`, `3.1: 2.52`, `4.1: 2.17`, `4.3a: 1.24`, `4.3b: 2.01`, `4.3c: 1.80`, `5.2: 1.85`).
  - `xelatex` pass trực tiếp (`EXIT=0`) → `final/latex/main.pdf` (**32 trang**, `9.550.381` byte, `Overfull \hbox` lớn nhất `2,72 pt`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Hiện `final/latex/main.tex` không gọi `\input{KetThuc/TaiLieuThamKhao}` nên bước `bibtex` trong `build.ps1` báo lỗi `no \bibdata/\bibstyle` và trích dẫn `qcvn41` ở `Chuong5.tex:19` báo `undefined`. Không sửa `main.tex` theo yêu cầu giữ nguyên nội dung báo cáo.

## [2026-12-21 16:16] Sửa gờ vỉa hè thừa & vạch vàng đứt đoạn ở phía Nam ngã tư Trần Đại Nghĩa
- **Yêu cầu / Nguyên nhân**: Trên ảnh chụp tại nhánh Nam Phố Trần Đại Nghĩa (`37731777#0/#1/#2`), xuất hiện các mảnh/gai vỉa hè 30 cm nhô ngang mặt đường tại 2 nút qua đường bị ẩn (`13818515204`, `6657842578`) và vạch vàng tim đường bị đứt đoạn ~9,6 m kèm mẩu 0,92 m.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`TDN_SOUTH_ROAD_CUT`, `_shape_tdn_gate_corners`, `_build_road_markings`, `export_map`): cắt sạch các mảnh/gai `sidewalk` lấn lòng đường tại nhánh Nam TĐN, bỏ mảnh vỉa hè siêu nhỏ (`area < 0.15 m²`) khi xuất `map.json`, và nối chuỗi các đoạn vạch tim vàng qua nút 2 nhánh đi thẳng trước khi cắt đầu/giữa (`solid_end=10 m` cho trục chính).
  - `web/src/scene.ts` (`load`): bỏ qua các polygon `sidewalk` suy biến có kích thước bounding box `< 0.25 m` trước khi extrude 3D.
  - `tests/test_surfaces.py`: trừ `TDN_SOUTH_ROAD_CUT` và bổ sung assertion đảm bảo `(458.0, 589.8)`, `(456.0, 593.9)`, `(458.5, 591.5)` là mặt đường phẳng, không bị vỉa hè đè.
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS (`surfaces: 178`, `roadMarkingLines: 267`).
  - Kiểm tra `web/public/map.json`: `0` đỉnh vỉa hè lọt vào lòng đường `[454.5..462.0, 585.5..595.0]`; vạch vàng nối liền từ `(379.38, 275.17)` → `yellow_solid (458.04, 585.93) → (458.56, 595.37)`.
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → **PASS (11/11)**.
  - `npm --prefix web run build` → **PASS** (đã cập nhật `web/dist/map.json` & bundle).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nếu server `run.py --web` đang chạy sẵn từ trước, cần tải lại trình duyệt (hard refresh `Ctrl+F5`) để nạp `map.json` mới.

## [2026-12-21 15:48] Cải tiến thuật toán đèn thích ứng (`adaptive`) vượt `fixed` ở cả Sáng & Trưa + cập nhật LaTeX 4.4, sơ đồ & Chương 6
- **Yêu cầu / Nguyên nhân**: Chế độ đèn thích ứng cũ tại ngã tư Trần Đại Nghĩa (`GS_283127795`) bị giảm hiệu suất nghiêm trọng ở kịch bản Trưa (bão hòa đồng thời) do xanh tối thiểu ngắn và đảo pha sớm khiến xe phải dừng/khởi hành liên tục.
- **Files & Vùng đã sửa**:
  - `simulation.py` (`TLS_ADAPTIVE_SAT_MIN_GREEN`, `TLS_ADAPTIVE_SAT_MAX_GREEN`, `TLS_ARM_WEIGHTS`, `TLS_APPROACH_FLOW_RADIUS`, `compute_tdn_approach_flows`, `select_adaptive_next_group`, `Simulation._step_tls_control`): đo kép hàng chờ dừng (`q`, 115 m) & dòng xe thoát (`f`, 65 m, `v ≥ 2.2 m/s`), nhận diện bão hòa đồng thời (nâng `min_green` lên `16/14/8/8 s`, siết ngưỡng đi bộ `q≥14` hoặc `w≥55 s`), áp lực có trọng số nhánh (`1.15/1.10/0.95`) cộng thưởng dòng thoát, gap-out theo dòng thoát và độ trễ chuyển pha (`hysteresis`).
  - `tests/test_simulation.py` (`test_tls_controller_validation_queues_adaptive_and_command`): bổ sung kiểm thử `compute_tdn_approach_flows`, giữ xanh khi còn dòng thoát và chế độ bão hòa.
  - `final/latex/diagrams/fig-4-3b-tls-adaptive.mmd` & `final/latex/Images/diagrams/fig-4-3b-tls-adaptive.png`: vẽ lại sơ đồ 2 cụm ngang cân đối thể hiện luồng đo kép → chọn ngưỡng bão hòa → áp lực có trọng số → hysteresis.
  - `final/latex/NoiDung/Chuong4.tex` (mục 4.4) & `final/latex/NoiDung/Chuong6.tex` (Bảng 6.1, Hình 6.1, Hình 6.2, phân tích & mục 6.3–6.4), `final/latex/data/scenarios_series.csv`, `final/latex/data/tls_compare_series.csv`.
- **Kiểm chứng**:
  - `python scripts/script.py full` (6 × 600 s headless SUMO, `seed=42`, `teleport=0`) → **PASS**:
    - `Sáng`: cố định `36,05 km/h | 27,07 dừng TB | 62 đỉnh | 721/66/728` → thích ứng **`45,48 km/h (+26,2%) | 18,79 (-30,6%) | 45 (-27,4%) | 847/77/736`**.
    - `Trưa`: cố định `34,59 km/h | 35,80 dừng TB | 66 đỉnh | 758/75/768` → thích ứng **`39,61 km/h (+14,5%) | 30,19 (-15,7%) | 58 (-12,1%) | 859/85/460`**.
  - `python -m unittest discover -s tests -p "test_simulation.py" -v` → 18/20 PASS (toàn bộ test TLS & test mới PASS; 2 fail cũ từ `84ccec2`).
  - `mermaid-verify.mjs` (`BypassSandbox: true`) → PASS (`1/1 block compile OK`), đã kiểm tra trực quan PNG.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Số liệu Chương 6 đo trên bộ `vType` tốc độ động học mới (13 loại). Ở kịch bản Trưa thích ứng, lượng người đi bộ phát sinh giảm xuống 460 do ưu tiên xe cơ giới kích hoạt điều tiết mật độ đi bộ quanh ngã tư (đã ghi rõ trong hạn chế 6.3 & hướng phát triển 6.4).

## [2026-12-21 14:04] Cập nhật Bảng 3.1 báo cáo LaTeX lên 13 loại tác nhân (`pilot.types.rou.xml`)
- **Yêu cầu / Nguyên nhân**: Đồng bộ Bảng 3.1 và đoạn dẫn trong `final/latex/NoiDung/Chuong3.tex` theo bộ `vType` mới (thêm `car_slow`, `car_fast`, cập nhật `maxSpeed`, `accel`, `speedFactor=normc(...)` và tốc độ người đi bộ mới).
- **Files & Vùng đã sửa**: `final/latex/NoiDung/Chuong3.tex` (`tab:vtypes`, L23-L49), `final/latex/main.pdf`.
- **Thay đổi chính**: Đổi tiêu đề và đoạn dẫn từ 11 sang 13 `vType`, bổ sung 2 dòng `car_slow` và `car_fast`, cập nhật đầy đủ thông số mới của 11 tác nhân cũ (bao gồm ghi chú nhóm đi vội 10% cho `ped_fast`).
- **Kiểm chứng**: `powershell -ExecutionPolicy Bypass -File final/latex/build.ps1` (`BypassSandbox: true`) → **PASS** (`final/latex/main.pdf`, `1734.3 KB`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Không.

## [2026-12-21 13:50] Tăng & phân hóa tốc độ theo tình huống (đi bộ 2–3.5×, xe máy 2.5–5×, ô tô 2–4×)
- **Yêu cầu / Nguyên nhân**: Tốc độ mô phỏng `x1` cũ làm người đi bộ (~1.35 m/s) và xe máy bị cảm giác gần nhau; người dùng muốn tốc độ nhanh hơn và phản ứng theo tình huống (đường trống phóng nhanh, bám xe/gần nút đông hạ về trung bình, 10% người đi bộ vội, phân cấp theo loại đường).
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`_patch_plain_network`, `_raise_pedestrian_lane_speeds`, `write_config`): nâng trần làn đi bộ lên `5.8 m/s` (kể cả `walkingarea` & `crossing` sinh bởi `netconvert`), thêm `car_slow`/`car_fast`, cập nhật `vType` xe máy/ô tô dùng phân phối `normc(mean,dev,min,max)` (SUMO không cho `mean > 2.0` nếu thiếu `normc`), giảm `pedestrian.striping.dawdling` từ `0.28` xuống `0.16`.
  - `simulation.py` (`PED_VTYPE_MAX_SPEEDS`, `PED_VTYPES_*`, `CORRIDOR_MIN_SPEED`, `_classify_road_zone`, `compute_situational_speed_factor`, `Simulation._update_situational_speeds`, `Simulation.step`, `_accelerate_trailing_actors`, `_resolve_campus_collisions`): cố định đúng **10%** `ped_fast` (4.75 m/s ≈ 3.5×), cấp biến thể `car_fast`/`car`/`car_slow` và map về `kind="car"`, điều khiển `speedFactor` động qua `getLeader()` mỗi 2 bước theo 3 vùng đường (`external`, `corridor`, `campus_narrow`), đồng bộ ngưỡng `CORRIDOR_MIN_SPEED=6.0`.
  - `web/src/scene.ts` (`poses`): nâng ngưỡng nội suy nhảy vị trí từ `22` lên `75` m.
  - `web/src/agentModels.ts` (`drawKind`): kéo dài sải chân thị giác người đi bộ (`effectiveStride`) khi đi nhanh để tránh giật chân.
  - `tests/test_simulation.py`: cập nhật assertion `_accelerate_trailing_actors`, thêm `SituationalSpeedTests` (tỉ lệ 10% `ped_fast`, dải hệ số `compute_situational_speed_factor`, mapping `car_fast`/`car_slow`).
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS (rebuild `pilot.net.xml`, `pilot.types.rou.xml`, `pilot.sumocfg`, `web/public/map.json`).
  - Kiểm tra `pilot.net.xml`: `0` làn `allow="pedestrian"` nào dưới `5.8 m/s`.
  - `python scripts/script.py` (60s headless SUMO, `normal`, `seed=42`) → PASS (`teleports=0`, `collisions=1`, `campus_collisions=3`, `ped_moving mean=3.02 max=4.69`, `moto_external mean=31.41 p95=56.99 max=66.90`, `moto_corridor mean=26.40 p95=40.31`, `moto_narrow mean=21.70 p50=22.45`, `car_external mean=35.86 p95=54.90`).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (11/11).
  - `python -m unittest discover -s tests -p "test_*.py" -v` → 50/53 PASS (3 fail cũ từ `84ccec2`: `test_core_focus_routes_cover_tdn_campus_and_ktx`, `test_scenario_route_weight_ratios`, `test_gentle_campus_collision_cooldown_and_recovery`); cả 3 test mới trong `SituationalSpeedTests` đều PASS.
  - `npm --prefix web run build` → PASS; `npm --prefix web test` → 60/64 PASS (4 fail cũ ở `markings.test.ts` & `scenarios.test.ts`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Giữ nguyên `demand` và chỉ số `meanSpeed` gốc từ SUMO (m/s). Với SUMO `vType`, khi `speedFactor > 2.0` **bắt buộc** dùng cú pháp `normc(mean,dev,min,max)` (default `max=2.0` gây lỗi validation).

## [2026-12-18 23:42] Chuẩn hóa 8/8 sơ đồ báo cáo sang hình chữ nhật ngang (`W/H ∈ [1,21; 2,07]`) & gia cố `build.ps1`
- **Yêu cầu / Nguyên nhân**: Các sơ đồ cũ (`fig-2-1`, `fig-2-2`, `fig-3-1`, `fig-4-3`) bị kéo dài dọc làm chữ nhỏ khi đưa lên trang A4, còn `fig-5-2` bị dẹt ngang. Chuẩn hóa toàn bộ 8 sơ đồ về khung hình chữ nhật ngang cân đối tương ứng bề rộng trang, sắp xếp lại bố cục để chữ to rõ, đồng thời sửa lỗi khóa tệp/bắt nhầm stderr MiKTeX trong `build.ps1`.
- **Files & Vùng đã sửa**:
  - `final/latex/diagrams/`: chuyển toàn bộ 8 sơ đồ sang Mermaid (`fig-2-1-architecture.mmd`, `fig-2-2-deployment.mmd`, `fig-2-3-ws-sequence.mmd`, `fig-3-1-dual-network.mmd`, `fig-4-1-sim-step.mmd`, `fig-4-3-tls-state.mmd`, `fig-5-2-buildings-3d.mmd`, `fig-5-4-street-mode.mmd`), xóa các tệp `.d2` và `.svg` cũ không còn dùng.
  - `final/latex/Images/diagrams/*.png`: render lại đồng bộ độ phân giải cao (`2232–2352 px` ngang).
  - `final/latex/main.tex` (`\diagramfigure[0.95]`, `height=0.60\textheight`), `final/latex/NoiDung/Chuong2.tex`, `Chuong3.tex`, `Chuong4.tex`, `Chuong5.tex` (đưa chiều rộng sơ đồ về `0.95`), `final/latex/README.md`.
  - `final/latex/build.ps1`: bổ sung `Invoke-BuildStep` với `Start-Sleep -Milliseconds 600` giữa các lượt, thử lại khi khóa tệp Windows và cô lập `$ErrorActionPreference = "Continue"` để không ngắt vì stderr MiKTeX.
- **Kiểm chứng**:
  - `mermaid-verify.mjs` → PASS toàn bộ sơ đồ sửa; đo `System.Drawing.Image` đạt **8/8** tỷ lệ chữ nhật ngang `1,21 .. 2,07` (`2.1: 2.06`, `2.2: 1.32`, `2.3: 1.21`, `3.1: 1.89`, `4.1: 1.67`, `4.3: 1.71`, `5.2: 1.78`, `5.4: 2.07`) và đã kiểm tra trực quan từng PNG.
  - `.\final\latex\build.ps1` (`BypassSandbox: true`, XeLaTeX + BibTeX) → **PASS** (`final/latex/main.pdf`, **47 trang**, `1.776,1 KB`, `0` lỗi, `0` undefined ref/cite, `Overfull \hbox` lớn nhất `3,48 pt`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Chưa đụng mã nguồn Python/TS/SUMO. Vẫn còn 4 vị trí `[CẦN NGUỒN: ...]` và 5 khung giữ chỗ screenshot theo Phụ lục C cần bổ sung trước khi in nộp.

## [2026-12-18 17:35] Cài đặt `/humanizer` global, chuẩn hóa báo cáo LaTeX XeLaTeX Times New Roman (`oneside`, bìa `baocao.docx`, 6 chương, 47 trang) & vẽ lại 8 sơ đồ quy tắc 4
- **Yêu cầu / Nguyên nhân**: Cài đặt `e:\Download\humanizer-main\humanizer-main` làm skill toàn cục `/humanizer`; chuyển báo cáo LaTeX (`final/latex/`) sang bố cục bìa và kích thước logo `2,99 cm × 4,42 cm` từ `baocao.docx`, phông `Times New Roman` (XeLaTeX + `fontspec`), in một mặt `oneside` căn đều hai bên, sắp xếp lại thứ tự Mở đầu (Lời cảm ơn → Mở đầu → Cam đoan → Mục lục → Danh mục), thu gọn còn ~50 trang với Chương 6 là Kết quả thực nghiệm, hạn chế và hướng phát triển (bỏ chương kiểm thử phần mềm), và biên tập toàn văn cùng 8 sơ đồ theo `/humanizer` và 5 nhóm quy tắc văn phong học thuật tiếng Việt.
- **Files & Vùng đã sửa**:
  - Global skill `C:\Users\nguye\.agents\skills\humanizer\SKILL.md` (cài đặt từ `e:\Download\humanizer-main\humanizer-main\SKILL.md`, `name: humanizer`).
  - `final/latex/Images/Logo_Hust_Docx.png` (tách từ `word/media/image1.png` trong `baocao.docx`), `final/latex/thesis-config.cls` (XeLaTeX + `fontspec`, `Times New Roman`, `Consolas`, `oneside`, lề `3.0/2.0/2.5/2.5 cm`, `\PassOptionsToPackage{hyphens}{url}`, `\projectCover` theo `baocao.docx`), `final/latex/main.tex`, `final/latex/build.ps1`, `final/latex/README.md`.
  - `final/latex/MoDau/*` (`Bia.tex`, `LoiCamOn.tex`, `MoDau.tex`, `LoiCamDoan.tex`, `DanhMucKyHieuVaChuVietTat.tex`), `final/latex/NoiDung/Chuong1.tex`..`Chuong6.tex`, `final/latex/KetThuc/*` (`KetLuan.tex`, `TaiLieuThamKhao.bib`, `TaiLieuThamKhao.tex`, `PhuLuc.tex` A–C). Xóa `Chuong7..9.tex` và `MoDau/CamOnvaTomTat.tex`.
  - `final/latex/diagrams/*` & `final/latex/Images/diagrams/*.png`: vẽ lại 8 sơ đồ lõi (`fig-2-1-architecture`, `fig-2-2-deployment`, `fig-2-3-ws-sequence`, `fig-3-1-dual-network`, `fig-4-1-sim-step`, `fig-4-3-tls-state`, `fig-5-2-buildings-3d`, `fig-5-4-street-mode`) dưới ngưỡng `<= 12` khối, nhãn tiếng Việt chuẩn hóa.
- **Kiểm chứng**:
  - `render-d2.ps1` (5/5 D2 PNG) & `mermaid-verify.mjs` (3/3 Mermaid PNG) → PASS; kiểm tra trực quan từng PNG.
  - `Select-String` kiểm tra từ cấm, gạch nối, nhãn in đậm hai chấm, ngoặc tiếng Anh và đánh dấu 4 vị trí `[CẦN NGUỒN: ...]`.
  - `.\final\latex\build.ps1` (`BypassSandbox: true`, XeLaTeX + BibTeX) → **PASS** (`final/latex/main.pdf`, **47 trang**, `3.507,3 KB`, `0` lỗi, `0` undefined ref/cite, `Overfull \hbox` lớn nhất `3,48 pt`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Người dùng cần tự kiểm tra và cung cấp nguồn cho 4 chỗ `[CẦN NGUỒN: ...]` (trong `MoDau.tex`, `Chuong1.tex`, `Chuong4.tex`) và đặt 5 ảnh PNG chụp màn hình vào `final/latex/Images/screenshots/` theo Phụ lục C.

## [2026-12-15 10:15] Cài đặt global `/diagram-skills`, vẽ 13 sơ đồ kỹ thuật & hoàn thiện báo cáo LaTeX HUST (`final/latex/main.pdf`)
- **Yêu cầu / Nguyên nhân**: Cài đặt gói `E:\Download\diagram-skills-package` cho Antigravity dưới tên `/diagram-skills`, sử dụng bộ skill vẽ đầy đủ sơ đồ kiến trúc/luồng/trạng thái/tuần tự/use case/swimlane, và viết báo cáo LaTeX hoàn chỉnh theo mẫu HUST (`ledangquangdangquang/GraduationThesisTemplate`) bám sát `final/latex/outline-bao-cao-cuoi-ky-digital-twin.md` và hồ sơ `final/docs/`.
- **Files & Vùng đã sửa**:
  - Global skill `C:\Users\nguye\.agents\skills\diagram-skills\` (`SKILL.md`, 11 sub-skill đã port sạch `0` tham chiếu `.claude/`, `scripts/mermaid-verify.mjs` vá Windows, `scripts/render-d2.ps1`, `scripts/render-plantuml.ps1`, `rules/`, `templates/`, `references/`, `agents/`). Cài đặt engine `d2` (`v0.11.0`) và `@mermaid-js/mermaid-cli` (`mmdc`).
  - `final/latex/`: nạp khung HUST (`thesis-config.cls`, `main.tex`, `build.ps1`, `MoDau/*`, `NoiDung/Chuong1..9.tex`, `KetThuc/TaiLieuThamKhao.bib`, `KetThuc/TaiLieuThamKhao.tex`, `KetThuc/PhuLuc.tex`), copy `data/*.csv`, lưu 13 mã nguồn sơ đồ (`diagrams/*.d2,*.mmd,*.puml`) và 13 ảnh PNG độ phân giải cao (`Images/diagrams/*.png`). Không chỉnh sửa mã nguồn Python/TypeScript/SUMO của dự án chính.
- **Thay đổi chính**: Hoàn thiện báo cáo Project III đầy đủ 9 chương + mở đầu (thông tin SV Nguyễn Hữu Trường `20235447`, Lớp Kĩ thuật Máy tính 01, GVHD TS. Nguyễn Kim Khánh) + tài liệu tham khảo IEEEtran + Phụ lục A–H, tích hợp 13 sơ đồ `/diagram-skills` + 3 biểu đồ/mặt cắt vector TikZ/`pgfplots` + 3 thuật toán giả mã + 9 khung giữ chỗ screenshot tự nhận ảnh trong `Images/screenshots/`. Thống nhất số liệu Frontend đo thực tế: `19` tệp TS nguồn (`16.485` dòng) + `12` tệp test (`3.058` dòng).
- **Kiểm chứng**:
  - `diagram-skills`: `13/13` sơ đồ compile & render PNG PASS (6 D2 + 5 Mermaid 3x + 2 PlantUML) và đã kiểm tra trực quan bố cục A4.
  - `.\final\latex\build.ps1` (4 lượt `pdflatex` + `bibtex` + `pdflatex` × 2, `BypassSandbox: true`) → **PASS** (`final/latex/main.pdf`, **74 trang**, `12,95 MB`, `0` lỗi, `0` undefined reference/citation).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Reload Antigravity IDE để kích hoạt lệnh `/diagram-skills` trong mọi workspace. Để thay ảnh 3D thật cho 9 khung giữ chỗ, chỉ cần đặt đúng 9 tệp PNG vào `final/latex/Images/screenshots/` (danh sách ở Phụ lục H) rồi chạy lại `.\final\latex\build.ps1`.

## [2026-12-12 11:42] Khởi tạo thư mục hoàn thiện `final/` (`docs/`, `defense-guide/`, `latex/`) & kiểm toán toàn dự án
- **Yêu cầu / Nguyên nhân**: Tạo thư mục riêng `final/` gồm `docs/` (hồ sơ A–Z cho agent khác lập dàn ý báo cáo), `defense-guide/` (cây kiến trúc, bản đồ hàm/biến, giải thích đồ họa 3D, kịch bản sửa code trực tiếp & ngân hàng 36 câu Q&A bảo vệ), và `latex/` (chờ báo cáo chính thức); đồng thời kiểm toán toàn bộ dự án để báo cáo các điểm cần bổ sung/sửa mà chưa thay đổi mã nguồn.
- **Files & Vùng đã sửa**: Tạo mới `final/README.md`, `final/latex/README.md`, `final/docs/00..07*.md` (8 tệp), `final/defense-guide/00..05*.md` (6 tệp). Không sửa mã nguồn/cấu hình hiện hành.
- **Thay đổi chính**: Tổng hợp đầy đủ kiến trúc 3 tầng, số liệu chuẩn hóa từ `pilot.manifest.json`/`simulation.py`/`map.json`, phát hiện lệch lưu lượng `SCENARIOS` giữa `simulation.py` vs `web/src/scenarios.ts` vs `README.md`, xác định nguyên nhân gốc 7 unit test fail (3 Python + 4 TS), phát hiện `.gitignore` dòng `docs/` ảnh hưởng tới `final/docs/` và dòng trùng lặp tại `GIAI_THICH_HE_THONG.md:178`.
- **Kiểm chứng**: Chạy kiểm toán read-only `python -m unittest discover -s tests -v` (`41 PASS / 3 FAIL / 6 SKIP`), `python -m unittest discover -s net-build -p "test_*.py" -v` (`6 PASS / 1 ERR sandbox socket`), `npm --prefix web test` (`60 PASS / 4 FAIL`); xác nhận toàn bộ 16 tệp trong `final/` tồn tại và không làm thay đổi mã nguồn dự án.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Chưa áp dụng bản vá cho các lỗi phát hiện (đợi người dùng xác nhận trong phiên sửa tiếp theo). Lưu ý `.gitignore` đang ghi `docs/` nên Git sẽ bỏ qua `final/docs/` cho tới khi đổi thành `/docs/`.

## [2026-12-10 13:34] Thêm cầu nối mở D7–D9 nhiều tầng, sảnh đón D7 & cầu thang 5 tầng D7 SW theo ảnh thực
- **Yêu cầu / Nguyên nhân**: Trên bản đồ OSM, tòa D7 và D9 bị hở đoạn nối giữa hai đầu hồi. Thực tế có khoảng nối thông thoáng kiểu sảnh cầu qua các tầng (chỉ gồm sàn bê tông nhô mép mái, cột trụ đỡ để trống tầng 1 và lan can đỏ hai mặt ngoài), kèm sảnh cửa chính **`D7`** mái hiên chữ vàng và cầu thang lớn phía Tây–Nam D7 nhìn ra gạch hoa gió phía sau.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `computeDClusterPlan('D7')`: cắt lùi lõi phòng học khỏi đầu Tây–Nam (`X >= 363,2`) để khoang SW `[352,01..363,20]` thông suốt qua cả 5 tầng nối giữa hành lang D7, buồng cầu thang D7 và sảnh nối D7–D9.
    - `addD7CanopySign()`, `addD7SwEntranceAndStair()`, `addHustHorizontalRedRailing()`: dựng sảnh mái che tầng 1 phía Bắc D7 gắn chữ đồng vàng **`D7`**, tường cửa chớp kỹ thuật cạnh sảnh, 4 bậc thềm đá granite (`Bậc cửa D7`), và **cầu thang 2 vế đi lên từ bên phải** (`Cầu thang D7 SW`, đục lỗ sàn tầng 2–5 `[354,1..360,7, 481,6..488,3]`, tường hậu gắn khung hoa gió `createC1BreezeLatticeMesh` sáng xuyên qua chiếu nghỉ).
    - `addD7ToD9OpenConnector()`: dựng khoảng nối mở D7 ↔ D9 (`[346,45..352,65, 474,80..492,20]`), bỏ trống hoàn toàn tầng 1 thông thoáng bên dưới (`4` cột góc + sân nền), đúc sàn tầng 2–5 cùng mép mái bê tông vươn ra đặc trưng và gắn lan can đỏ hai mặt Bắc/Nam (để hở 2 đầu Đông/Tây thông thẳng giữa D7 và D9).
    - `addOuterFacadeByRole()`: bỏ dải dầm/cột tường đầu hồi tiếp giáp ở mép Tây `D7` (`X < 354,5`) và mép Đông Bắc `D9` (`Y >= 474,6`), bỏ cột & lan can chắn miệng cửa `D7` tầng 1.
  - `web/src/streetController.ts`: đặt lại `bumpTimer = 0` và `bumpKind = null` trong `teleport()`.
  - `web/src/buildings.test.ts` & `web/src/streetController.test.ts`: bổ sung test kiểm tra 8 vế thang `Cầu thang D7 SW`, lỗ khoét sàn tầng 2–5 D7, 4 sàn `D7-D9` thông suốt từ tầng 2–5 và tầng 1 bên dưới đi bộ xuyên hoàn toàn không vướng cột/tường.
- **Kiểm chứng**:
  - `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts web/src/agentModels.test.ts` → `20/20 PASS`.
  - `npm --prefix web run build` → `tsc --noEmit` & Vite build (`2,11s`) PASS.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-10 13:37] Bỏ toàn bộ khoảng và mốc thời gian cụ thể khỏi báo cáo tuần & tài liệu giải thích hệ thống
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu không ghi khoảng thời gian hay mốc ngày/tháng/năm cụ thể trong báo cáo tuần và `GIAI_THICH_HE_THONG.md`.
- **Files & Vùng đã sửa**:
  - `baocao/2026-12-10_bao-cao-tuan-sumo-canh-quan/main.tex`, `chapters/01_tong_quan_tuan.tex`, `chapters/03_canh_quan_3d_hien_tai.tex`, `chapters/04_ket_qua_kiem_thu.tex`: xóa toàn bộ mốc ngày/tháng (`03/12`, `07/12`, `08/12`, `09/12`, `10/12`, `12/2026`), chuyển bảng cột mốc tuần sang dạng 2 cột chỉ giữ *Hạng mục chính* và *Nội dung kỹ thuật đã hoàn thiện*, giữ nguyên bảng kết quả kiểm thử tự động trong Chương 4.
  - `GIAI_THICH_HE_THONG.md`: xóa chú thích ngày cập nhật ở phần phạm vi tài liệu.
- **Kiểm chứng**:
  - Rà soát regex `2026|/12|03/|07/|08/|09/|10/|Mốc thời gian` → `0` chuỗi ngày/khoảng thời gian còn sót.
  - `.\baocao\2026-12-10_bao-cao-tuan-sumo-canh-quan\build.ps1` (`BypassSandbox: true`) → PASS (`main.pdf` 11 trang, `201,9 KB`, `0` lỗi).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Đang ở working tree (chưa commit).

## [2026-12-10 13:15] Tạo báo cáo tuần SUMO & cảnh quan 3D (10/12/2026) và tài liệu giải thích toàn hệ thống
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu viết báo cáo tuần mới tập trung vào hệ thống mô phỏng SUMO cùng cảnh quan 3D hiện tại, đồng thời tạo 1 file Markdown riêng giải thích chi tiết cách vận hành toàn bộ hệ thống từ lúc khởi động, chạy SUMO cho đến dựng cảnh quan và nhân vật đường phố.
- **Files & Vùng đã sửa**:
  - `baocao/2026-12-10_bao-cao-tuan-sumo-canh-quan/`: tạo `main.tex`, `build.ps1`, copy dữ liệu `data/` và biên soạn 5 chương (`01_tong_quan_tuan.tex` → `05_han_che_va_ke_hoach.tex`) bao gồm cả hạng mục mới nhất (`C1` & Quảng trường C1, xử lý kẹt xe nút `11198039561` trước hầm C7, xóa 4 ghế đá D3, đồng bộ tỷ lệ nhân vật `1,64 m`), biên dịch thành công `main.pdf` via XeLaTeX.
  - `baocao/README.md`: cập nhật dòng chỉ mục cho đợt báo cáo `2026-12-10`.
  - `GIAI_THICH_HE_THONG.md` *(mới)*: tài liệu kỹ thuật giải thích chi tiết toàn hệ thống (pipeline tách mạng đôi `build_network.py`, khởi động HTTP/WS `run.py`, vòng lặp TraCI `simulation.py`, xếp lớp cảnh quan `scene.ts`/`streetscape.ts`/`markings.ts`/`campusStructures.ts`/`trafficLights.ts`/`benches.ts`, kiến trúc thủ tục `buildings.ts`, hành vi phương tiện `chaosTraffic.ts`/`agentModels.ts`, camera & nhân vật đường phố HUST `street*`).
- **Kiểm chứng**:
  - `.\baocao\2026-12-10_bao-cao-tuan-sumo-canh-quan\build.ps1` (XeLaTeX 2 lượt, `BypassSandbox: true`) → PASS (`0` lỗi, `0` cảnh báo undefined).
  - Xác thực chỉ số từ `pilot.manifest.json`, `map.json`, `node --experimental-strip-types --test` 10 suite lõi (`54/54 PASS`) và `tests/test_surfaces.py` (`11/11 PASS`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Không sửa đổi code Python/TypeScript. `baocao/2026-12-10_bao-cao-tuan-sumo-canh-quan/` và `GIAI_THICH_HE_THONG.md` đang ở working tree (chưa commit).

## [2026-12-10 13:10] Dựng lại C1 & Quảng trường C1 theo ảnh thực, đồng bộ tỷ lệ nhân vật/SUMO, sửa kẹt xe trước hầm C7 và xóa ghế đá trước D3
- **Yêu cầu / Nguyên nhân**:
  1. Dựng lại tòa nhà Hành chính **C1** và **Quảng trường C1** bám sát ảnh thực tế (bức hoa gió 3 nhịp, phù hiệu HUST ĐH Bách Khoa, mái che sảnh rộng + bậc granite, hàng vòm cong trên mái, cột cờ Tổ quốc, hành lang hai cánh lan can đỏ nâu, đài phun nước tròn đá tối kèm vòi phun, tiểu cảnh `I ❤️ BK` và đèn cầu đôi).
  2. Khắc phục nhân vật Street Mode (`~1,45 m`) bị thấp hơn người đi bộ (`~1,70 m`) và người lái xe máy SUMO (`~1,93 m`).
  3. Xử lý triệt để hiện tượng hàng dài xe máy kẹt đứng yên trước lối xuống hầm C7 (`856290137#1.54` × `1208525181`) trong kịch bản `Sáng`.
  4. Xóa toàn bộ 4 ghế đá trước mặt tòa D3 (`zone = 1206838358`).
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py`:
    - Đặt `priority="3"` cho `856290137`, chuyển nút `11198039561` từ `right_before_left` sang `type="priority"` (giữ `keepClear` mặc định), đặt `contPos="0"` cho kết nối vào `11198039561`, giữ `keepClear="false"` trên micro-edge nhánh hầm C7 (`1208525181#0` ↔ `1208525181#1`), và nâng `lcCooperative="1.0"` cho 4 `vType` xe máy (`pilot.types.rou.xml`) để nhường khe chuyển làn trước nút giao C7.
    - Xóa `"1206838358"` (4 ghế đá `bench_1206838358_00..03`) khỏi `linear_row_specs` trong `_build_plaza_benches_and_dwell_points()`, dựng lại `sumo/pilot.net.xml`, `web/public/map.json`, `web/public/manifest.json` (`26` ghế đá, `78` `dwellPoints`).
  - `tests/test_surfaces.py` (`test_d3_front_sidewalk_trees_and_benches_preserved`): giữ nguyên kiểm tra 5 cây trước D3 và cập nhật khẳng định còn `0` ghế đá trước D3 / `26` tổng số ghế.
  - `web/src/streetPlayerModel.ts` & `web/src/streetWorld.ts`: bọc khung người vào `bodyRoot` scale `1,13` (cao đứng `~1,64 m`) và cập nhật `PLAYER_HEIGHT = 1.66` (căn lại `seatOffsetY / 1.13` khi ngồi).
  - `web/src/agentModels.ts` & `web/src/agentModels.test.ts`: gọn đầu người đi bộ (`0,124 m` bán kính) với `scale = 0,97` (`~1,644 m` khớp 1:1 nhân vật Street Mode), thu tỷ lệ xe máy + người ngồi lái (`r = 0,22 m`, `riderTorso` `0,86×`, `nominalLength = 1,92 m`, tổng chiều cao `~1,54 m < 1,66 m`).
  - `web/src/buildings.ts` & `web/src/buildings.test.ts`: thêm `createC1BreezeLatticeMesh()`, `createC1HustCrestMesh()`, `createC1VietnamFlagMesh()`, `buildC1AdminBuilding()`, điều phối `nameKey === 'C1'` trong `buildBuildingsLayer()`, bổ sung giải phóng geometry/material/texture trong `dispose()` và unit test riêng cho C1 & Quảng trường C1.
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS; `python -m unittest discover -s tests -p "test_surfaces.py" -v` → `11/11 PASS`; `test_campus_dwell_points_valid_and_present_in_map_and_manifest` → `1/1 PASS`.
  - Mô phỏng headless SUMO kịch bản `morning` `600s` (`3000` bước) qua `scripts/script.py` → `departed=549`, `arrived=469`, `teleports=0`, `c7_entered=99`, `west_passed=233`, `max_wait=2.6s`, `stuck_gt45s=0`, `0` va chạm tại nút `:11198039561`.
  - `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts web/src/agentModels.test.ts` → `19/19 PASS`.
  - `npm --prefix web run build` → `tsc --noEmit` & Vite build (`3,17s`) PASS.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-10 12:25] Căn thẳng cầu thang D5 NE theo trục D3, đổi căng tin tầng 1 thành phòng trống có biển & mở rộng thang chéo D5–D7
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu nhìn thẳng từ D3 thấy ngay vế cầu thang đi lên phía D5, bỏ cửa/đồ bên trong căng tin tầng 1 để thành phòng trống treo biển `CĂNG TIN`, đồng thời mở rộng toàn bộ thang chéo D5 → D7, bỏ lan can ở giữa & giữ duy nhất 1 lan can phía ngoài, và xóa hết dầm sàn/đầu hồi chắn ngang qua đoạn nối tầng này.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - **Căn thẳng `D5 NE` theo trục D3/D3-5**: mở rộng cạnh Đông `D5` tới `419,20`, đặt `D5 NE` tại `cx = 416,30` để vế đi lên (`X ∈ [413,69..416,20]`) thẳng tắp tầm nhìn từ hành lang nối `D3 ↔ D3-5`; dịch cột Tây tầng 1 `D3-5` ra sát mép (`minX + 0,45`) để đường nhìn giữa tầng 1 hoàn toàn thoáng; lùi khối WC & phòng ĐN `D3-5` sang `X ≥ 419,30`.
    - **Căng tin mở trống có biển `CĂNG TIN`**: bổ sung `createCanteenSignMesh()` (CanvasTexture chữ trắng nền xanh `#1e40af`), bỏ toàn bộ cánh cửa/khung cửa hẹp/bàn/tủ hấp/kệ ở Section 4a của `addEnclosedSwitchbackStairwell()` để thành phòng trống mở rộng kèm dầm trần treo biển `CĂNG TIN` phía trên và lùi collider chặn gầm thang về `entryEnd + 1,55`.
    - **Thang chéo `D5 → D7` rộng hết ô, 1 lan can ngoài & bỏ sạch dầm ngang**: gỡ tường/lan can xi măng + dầm đầu hồi trên toàn bộ mặt Nam `D5 NE` (`openMidGable`), thêm `notchD5UpperSlab()` / `notchD35UpperSlab()` và cắt sàn tầng 2–5 `D7` tại `u ≤ 9,0` kèm tỉa dải tường/cột/viền mái ở mép nối D5–D7; mở rộng `D5_TO_D7_LINK` (`stairWidth = 4,50 m`, nêm chiếu nghỉ liền mặt `wedgeXY`), bỏ 4 cột đứng và lan can phía trong, chỉ giữ **1 dải lan can đỏ liên tục phía ngoài Đông–Nam**.
  - `web/src/streetController.test.ts`: cập nhật kiểm tra L-notch trên `D5`, collider căng tin trống, cột WC `X = 419,30`, đi thẳng từ tầng 1 D3-5 lên thẳng `D5 NE` không vướng cột, và leo chéo từ cả nửa Đông & nửa Tây `D5 NE` lên `D7` tầng 2 không vướng lan can giữa.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`17/17 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `2,03s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 23:00] Sửa lỗi văng tab (`Ctrl+W` → `Shift` chạy nhanh & `E` ngồi), khôi phục bậc góc D3 và mở rộng tỷ lệ hành lang/sảnh cụm D
- **Yêu cầu / Nguyên nhân**: Khi người dùng giữ `Ctrl` chạy nhanh rồi bấm `W` để đi thẳng, trình duyệt thực thi phím tắt hệ thống `Ctrl + W` đóng ngay tab (JavaScript không chặn được); đồng thời việc đẩy cạnh Đông buồng thang `D3 NE` ra `427,60` làm hẹp góc thụt nên mất bậc thềm góc `D3`, và hành lang/sảnh chính các tòa cụm D chưa được nới rộng tương ứng với cầu thang ×1,5.
- **Files & Vùng đã sửa**:
  - `web/src/streetController.ts` & `web/src/main.ts`: đổi phím giữ **Chạy nhanh** từ `Ctrl` sang **`Shift`** (`isHoldingFastSprint`, `8,6 m/s`), giữ `F` bật/tắt chạy nhanh, và chuyển phím **Ngồi / Đứng** sang **`E`** (`KeyE`, prompt `[E] Ngồi ...`), loại bỏ `ControlLeft`/`ControlRight` khỏi phím điều khiển để không kích hoạt `Ctrl + W` đóng tab.
  - `web/src/buildings.ts`:
    - `expandDClusterStairBays('D3')`, `computeDClusterPlan('D3')`, `findD3NECornerPocket`, `classifyDEdgeRole('D3')`, `buildDCorridorBuilding`: đặt cạnh Đông ô thang `D3 NE` tại `426,15`, tâm `neStair.cx = 420,80`, nới ngưỡng góc lõm lên `7,5 m` để **khôi phục đầy đủ `bậc thềm góc D3`**.
    - Mở rộng tỷ lệ **hành lang & sảnh bậc thang** cụm D ăn khớp cầu thang ×1,5: hành lang Bắc `D3` `2,2 → 3,1 m` (`Y ≤ 579,70`), sảnh đón chính Bắc/Nam `D3` & `D5` (`topDeckW = 8,0 m`, mái `10,6–10,8 m`, bậc thềm Tây Bắc `2,2 m`), hành lang Bắc `D5` `2,3 → 3,2 m` (`Y ≤ 533,70`), hành lang Tây Bắc `D7` `1,85 → 2,80 m`, và hành lang Bắc/Đông `D9` (`~3,1–3,2 m`).
  - `web/src/streetController.test.ts`: cập nhật kiểm tra prompt `[E]`, tọa độ `D3 NE` (`cx = 420,80`) và bổ sung assertion leo lên `bậc thềm góc D3` khôi phục.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`17/17 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `2,54s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 22:48] Xóa tòa thừa sân D3–D5, sửa tầng 1 D3-5, đồng bộ cầu thang x1.5 & thêm nhánh thang chéo D5 NE -> D7
- **Yêu cầu / Nguyên nhân**: Thực hiện đồng bộ 5 hạng mục cụm giảng đường D: xóa khối nhà 3 tầng thừa giữa D3–D5 không có thật, kéo dài 2 đầu bậc thang tầng 1 D3-5 + thêm phòng nối cả hai phía + bỏ cột chắn phía D5, chuẩn hóa kích thước cả 6 cầu thang bằng nhau gấp 1,5× kèm mở rộng hợp lý ô thang các tòa, và bỏ lan can chắn mặt Nam cầu thang bên trái D5 (`D5 NE`) để nối thang chéo sang D7.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`export_map`, L3696–3705) & `web/public/map.json`: thêm `EXCLUDED_BUILDING_IDS = {"2c20e477-af2f-4cb7-81df-3fedda733699"}` lọc bỏ trước `coverage` và `data["buildings"]` (`1655 → 1654` công trình), mặt sân giữa D3–D5 tự động lấp liền.
  - `web/src/buildings.ts`:
    - `EXCLUDED_BUILDING_IDS` trong `buildBuildingsLayer()`: lọc phòng vệ cho tòa thừa trên.
    - `buildD35HollowGroundBuilding`: kéo dài sảnh bậc thang tầng 1 ở cả 2 phía (`northLandingD = 7,0 m`, `southLandingD = 10,8 m`), bổ sung phòng nối tầng 1 Đông–Bắc (phía D3) song song phòng Đông–Nam (phía D5), tách cổ sảnh Nam để không đè vào `D5 NE`, và thu 2 hàng cột trụ ra vùng giữa (`>= 3,4 m` cách chân 2 dãy bậc) để **xóa cột chắn trước bậc thang D5**.
    - `UNIFORM_STAIR_SHAFT_W = 10,60 m`, `UNIFORM_STAIR_SHAFT_D = 5,70 m`, `expandDClusterStairBays`, `computeDClusterPlan`, `classifyDEdgeRole`, `addOuterFacadeByRole`, `buildDCorridorBuilding`: đồng bộ toàn bộ 6 cầu thang (`D3 x2`, `D5 x2`, `D9 x2`) rộng `5,70 × 10,60 m` (vế thang `~2,35 m ≈ 1,5×`), mở rộng các ô thang nhô ra trên sàn/mái D3/D5/D9, lùi tường Đông lõi phòng D5 (`412,8 → 411,1`), giữ `findD3NorthPorchAnchor` chính tâm và cập nhật lan can ban công + chữ `D3`.
    - `StairwellSpec.openMidGable` (`D5 NE`), `addD5ToD7DiagonalStairLink`, `computeDClusterPlan('D7')`: bỏ tường/lan can chắn nửa Tây mặt Nam `D5 NE`, dựng nhánh cầu thang chéo 6 bậc góc Tây–Nam nối `D5 NE` chiếu nghỉ → hành lang/sảnh mở Đông–Bắc `D7` (tầng 2–5), đục lỗ tiếp nhận trên sàn `D7`, mở sảnh NE `D7` (`u <= 2,2`) + gắn lan can bảo vệ cạnh ĐN sảnh NE `D7`.
  - `web/src/buildings.test.ts` & `web/src/streetController.test.ts`: cập nhật tọa độ kiểm thử buồng thang mở rộng và bổ sung test xóa tòa thừa, 2 phòng tầng 1 D3-5 + sảnh D5 hết cột chắn, độ rộng đồng nhất 6 cầu thang (`halfW >= 1,25 m`, chênh lệch `< 0,05 m`), và đi bộ xuyên `D5 NE → Cầu thang chéo D5–D7 → hành lang Tây–Bắc D7`.
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS (`buildings: 1654`, `0` tòa `2c20e477*`).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → `11/11 PASS` (`test_network.py` `21/22 PASS`, 1 lỗi pre-existing `core car >= 6` từ commit `84ccec2`).
  - `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` → `17/17 PASS`.
  - `npm --prefix web run build` → `tsc --noEmit` & Vite build (`2,92s`) PASS.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 18:53] Thu nhỏ nhân vật Street Mode liền khối mặc đồng phục thể dục HUST, giữ Ctrl chạy nhanh & sửa camera cầu thang
- **Yêu cầu / Nguyên nhân**: Nhân vật Street Mode trước đây hơi to, nhảy đụng trần tầng, thiếu chữ/đồng phục thể dục HUST, chưa có phím giữ `Ctrl` chạy nhanh hơn, và camera trên cầu thang bị kẹt trần tầng 1 đè thấp nhìn từ dưới lên khó xoay.
- **Files & Vùng đã sửa**:
  - `web/src/streetPlayerModel.ts`: dựng lại `StreetPlayerAvatar` gọn hơn (`~1,50 m`, `STAND_PELVIS_Y = 0.72`) và liền khối bằng `LatheGeometry` (thân trên, hông, ống tay/chân thuôn nối khớp cầu); bỏ ba lô che lưng; mặc **áo thể dục đỏ HUST** có viền trắng hông, chữ `HUST` ngực trái, chữ `HUST / TRƯỜNG ĐẠI HỌC BÁCH KHOA HÀ NỘI` sau lưng, huy hiệu tròn tay trái, và **quần thể dục xanh than** sọc trắng hai bên + chữ `HUST` đùi trái.
  - `web/src/streetWorld.ts`: chỉnh `PLAYER_RADIUS = 0.24`, `PLAYER_HEIGHT = 1.52`, `JUMP_VELOCITY = 5.4` (độ cao nhảy `~0,66 m`, không đụng trần tầng); sửa `sampleSupport()` để `ceilingY` chỉ áp dụng đúng tầng đang đứng và bỏ giới hạn trần trên cầu thang nổi (`surfaceKind === 'stairs' && floorNum >= 0`).
  - `web/src/streetController.ts` & `web/src/main.ts`: thêm `FAST_RUN_SPEED = 8.6` khi giữ `Ctrl` (chặn shortcut trình duyệt lúc đang điều khiển, cập nhật HUD `<kbd>Ctrl</kbd>/<kbd>F</kbd> Chạy nhanh`); sửa `updateCamera()` (`pivotY = y + 1.26`, `DEFAULT_CAMERA_DIST = 3.4`) để không đè camera xuống dưới vai trên cầu thang/hành lang.
  - `web/src/streetController.test.ts`: cập nhật kiểm tra độ cao nhảy mới và thêm test nhảy tầng 1 không chạm trần, giữ `Ctrl` chạy nhanh và xoay pitch camera trên cầu thang.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`16/16 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `2,03s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 18:36] Nâng lan can gạch cầu thang bằng cao độ dầm tầng, bỏ khe hở giữa tầng
- **Yêu cầu / Nguyên nhân**: Trên mặt đầu hồi `+t` cầu thang cụm nhà D, mép trên lan can xi măng/gạch ở chiếu nghỉ trước đó dừng ở `mY + 1.04`, tạo khe hở nhỏ ngay dưới dầm sàn tầng kế tiếp.
- **Files & Vùng đã sửa**: `web/src/buildings.ts` (`addEnclosedSwitchbackStairwell`, `L1088–1100`): đặt `paraTop = BASE_Y + (mIdx + 1) * floorH + 0.16` để tường lan can đầu hồi bám từ đáy chiếu nghỉ (`mY - 0.18`) lên ngang bằng mặt dầm sàn tầng liền kề, viền đỏ đặt tại `paraTop + 0.032`.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`15/15 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `2,33s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 18:24] Sửa chiều cao căng tin tầng 1, lan can gạch áp sát chiếu nghỉ, bịt góc lan can sau D3 & đồng bộ cụm nhà C (C3–C10) kiểu D3/D5
- **Yêu cầu / Nguyên nhân**: Khắc phục 4 lỗi từ 5 ảnh chụp màn hình: (1) cổng/vách căng tin tầng 1 bị chồi lên mặt sàn tầng 2, (2) lan can xi măng ở mặt đầu hồi cầu thang bị lơ lửng không áp sát chiếu nghỉ + vạch ngang tường Tây D3/D5 cắt ngang ô thang, (3) thiếu đoạn lan can đỏ quay góc phía Đông ở mặt sau hành lang Tây D3, và (4) các tòa cụm C gần C1 (`C3`, `C4`, `C4b`, `C5`, `C10`, `C10b` + 4 dãy nối trục dọc) cần đồng bộ phong cách hành lang hở lan can đỏ giống D3/D5.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `addEnclosedSwitchbackStairwell`: kẹp toàn bộ căng tin tầng 1 & khung song sắt cổng thang xuống dưới mặt đáy sàn tầng 2 (`f1CeilingY = BASE_Y + floorH - 0.14`); tính `midYs[]` để gắn tường gạch/xi măng đầu hồi `+t` bám khít từ đáy sàn chiếu nghỉ (`mY - 0.18` đến `mY + 1.04`) không còn khe hở lơ lửng, kèm tường đặc từ `BASE_Y` lên đáy chiếu nghỉ 1.
    - `addOuterFacadeByRole`: cắt bớt dải tường ngang ở cạnh Tây `D3`/`D5` trước vùng cầu thang hở (`Y <= 580.65` cho D3, `Y <= 534.65` cho D5).
    - `buildDCorridorBuilding` (`isRealD3`): kéo lan can sau hành lang Tây tới góc `X = 368.75` và bổ sung đoạn lan can đỏ quay góc Đông `X = 368.75, Y ∈ [567.15, 568.95]` trên cả 5 tầng.
    - `C_CORRIDOR_NAMES`, `isCClusterSpineConnector`, `classifyDEdgeRole`, `computeDClusterPlan`, `buildBuildingsLayer`: áp dụng `buildDCorridorBuilding` cho `C3`, `C4`, `C4b`, `C5`, `C10`, `C10b` và 4 khối nối trục Bắc–Nam (`X ∈ [251, 266], Y ∈ [664, 816]`).
  - `web/src/buildings.test.ts` & `web/src/streetController.test.ts`: thêm unit test kiểm tra chiều cao cổng/căng tin tầng 1 (`maxY <= 3.85 m`), đoạn lan can quay góc sau D3 và hành lang/lan can cụm C3–C10 + trục nối.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`15/15 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `1,99s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle mới. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 14:54] Hành lang dọc phía Tây D3, thống nhất cầu thang HUST đi lên bên phải, căng tin tầng 1 dưới gầm cầu thang & đầu hồi hở lan can xi măng
- **Yêu cầu / Nguyên nhân**: Sửa kiến trúc cụm nhà D theo 6 ảnh thực tế: mở hành lang dọc phía Tây D3 thông ra sân sau, thống nhất mọi cầu thang HUST đều đi lên từ bên phải, thêm căng tin nhỏ tầng 1 ở bên trái dưới gầm cầu thang, và để hở hai mặt đầu hồi cầu thang kèm lan can xi măng thay cho lan can song sắt đỏ ở 2 đầu hồi.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `computeDClusterPlan` (`D3`): tách lõi phòng học phía Tây thành `farWestCore` và `midCore`, mở hành lang dọc Bắc–Nam thông suốt qua 5 tầng tại `X ∈ [364.35, 368.25]`.
    - `addEnclosedSwitchbackStairwell`: tự động tính `laneSign` theo tích vô hướng với véc-tơ bên phải `(-tz, tx)` để **tất cả 6 cầu thang HUST (`D3 x2`, `D5 x2`, `D9 x2`) đều đi lên từ làn bên phải**; mở hở các mặt đầu hồi cầu thang tầng 2–5 với lan can xi măng trắng cao `1,02 m` + viền đỏ mỏng trên đỉnh và ô cửa sổ chấn song tầng 1; thêm căng tin nhỏ tầng 1 bên trái dưới vế thang hồi (vách ngăn + cửa mở + biển xanh + bàn gỗ + tủ hấp bánh bao phát sáng + kệ đồ + khung song sắt trên đầu cửa thang + collider chặn lọt gầm).
    - `addOuterFacadeByRole` & `buildDCorridorBuilding`: đổi các đầu hồi hành lang ngắn ở 2 đầu `D3` (Đông/Tây), `D5` (Tây) và `D9` sang lan can xi măng trắng; mở tầng 1 & lắp lan can đỏ tầng 2–5 + bậc thềm sau cho hành lang dọc Tây `D3`; thêm bậc thềm góc Tây Bắc + tay vịn & chữ khối vàng đồng `D3` trên tường cầu thang NW.
  - `web/src/streetController.test.ts`: cập nhật kiểm tra làn đi lên bên phải của `D3 NW`, bổ sung unit test kiểm tra cả 6 cầu thang HUST đi lên từ bên phải, đi xuyên hành lang Tây `D3` tầng 1/2 và collider căng tin tầng 1.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`14/14 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `2,01s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để nạp bundle mới. Thay đổi đang ở working tree (chưa commit).

## [2026-12-09 14:26] Hoàn thiện hầm gửi xe C7 rỗng đi xuống được, 2 sân trong thụt hướng Tây & bồn cây vàng quanh C7
- **Yêu cầu / Nguyên nhân**: Sửa mô hình 3D tòa C7 theo 3 ảnh thực tế: mở rỗng & làm rõ đường dốc xuống hầm gửi xe (có thể đi xuống trong Street Mode), dựng chi tiết cả 2 sân trong thụt hướng Tây, và làm nổi bật dải bồn gạch vàng có bo đá & cây thấp trang trí quanh C7.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `StairRamp`, `BuildingNavData` (`basementCutouts`), `GeometryBuckets` & `materialConfigs` (`hustPlanterFoliage`, `hustPlanterFoliageLight`, `hustBasementLight`, `hustHazardYellow`).
    - Thêm `clipWorldRingHalfPlane`, `worldRingToShape`, `createC7HazardStripeMesh`, `createC7SignMesh`, `createC7ClearanceSignMesh`, `addC7YellowPlanterBed`, `addC7RecessedCourtyard`.
    - `buildC7ModernBuilding`: cắt rỗng tầng 1 phần hầm Nam tạo đường dốc xuống khoang hầm B1 (`y = -3,0 m`), thêm vạch phản quang vàng-đen chéo, trần ô cờ tối, tường kính tầng lửng + dầm chữ `2.2m`, 2 biển báo xanh (`GỬI XE NHÀ C7`, `KHU VỰC ĐỂ XE CÁN BỘ`), đèn trần & cột hầm; tự động phát hiện và dựng cả **2 sân trong thụt hướng Tây** (bồn cây vàng giật cấp 2 bên, lối đi xám dốc thoải, sảnh kính thông tầng + mái hiên + lưới cửa sổ 5 cột & tầng 9); bọc bồn gạch vàng + bo đá xám + bụi cây thấp + cây cọ cảnh quan quanh chu vi C7.
  - `web/src/scene.ts`: khởi tạo `buildingsLayer` trước `ground` để đục lỗ `basementCutouts` trên mặt `ground` và `data.land`.
  - `web/src/streetWorld.ts` & `web/src/streetController.ts`: hỗ trợ `basementCutouts` trong `sampleSupport()`, bỏ qua va chạm xe mặt đường khi đang dưới hầm (`feetY < -0.5`), hiển thị nhãn `C7 · Hầm B1` trên HUD và giới hạn chiều cao camera theo trần hầm.
  - `web/src/buildings.test.ts` & `web/src/streetController.test.ts`: thêm unit test kiểm tra hầm C7 rỗng, 2 sân trong Tây, bồn cây xanh, đi bộ xuống/lên hầm B1 và đục lỗ `land` trên `map.json` thật.
- **Kiểm chứng**: `node --experimental-strip-types --test web/src/buildings.test.ts web/src/streetController.test.ts` (`13/13 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `1,88s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle mới. Thay đổi đang ở working tree (chưa commit).

## [2026-12-08 14:31] Dựng lại kiến trúc 3D Thư viện Tạ Quang Bửu (TQB) theo 6 ảnh thực tế
- **Yêu cầu / Nguyên nhân**: Người dùng cung cấp 6 ảnh chụp xung quanh Thư viện TQB và phê duyệt `/plan` dựng lại mô hình 3D: sửa hướng mặt tiền đồng hồ từ Nam (`+Z`) quay đúng về **Bắc (`-Z`)**, nâng chiều cao 2 cánh lên 8 tầng có mái văng, đồng bộ tông màu sáng với cụm D3/D5/C7.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `GeometryBuckets` & `materialConfigs` (`L260–261`, `L3745–3765`): thêm 2 bucket vật liệu `hustLibraryBlue` (`0x244c8f`) và `hustDarkPlinth` (`0x2a3038`).
    - `createTqbClockMesh()`, `createTqbTitleSignMesh()`, `addHustMonumentSign()`, `addRibbonWindowStrip()`, `buildSymbolicLibrary()` (`L2486–2950`) & lời gọi trong `buildBuildingsLayer()`:
      - Tháp giữa 10 tầng (`36 m`) nhô Bắc, 2 cánh Đông–Tây 8 tầng (`28,8 m`) căn thẳng mặt hậu + mái văng phẳng (`+1,8 m`), chân đế đá granite đen bao quanh tầng 1.
      - Mặt tiền Bắc (`-Z`): phào xanh dương + hành lang 7 cột lùi sâu tầng 9–10; 5 tầng cửa sổ băng ngang 6 nhịp; khối sảnh đồng hồ nhô ra gồm 4 trụ tròn lớn ghi bạc, bậc tam cấp đá tối, 2 mảng lam chắn nắng 10 thanh, đồng hồ tròn `CanvasTexture` viền xanh chính giữa, bảng chữ vàng đồng `"THƯ VIỆN TẠ QUANG BỬU"`, và cụm chữ khối 3D đỏ `"HUST"` trên bệ đá phía trước bên trái (phía D3).
      - Mặt hông Đông/Tây: vách kính đứng thông 10 tầng khe nối, cột trụ tròn lớn + hàng ô cửa đứng nhỏ tầng 1–2, băng cửa sổ 2 nhịp tầng 3–8.
      - Mặt hậu Nam (`+Z`): băng cửa sổ liền mạch và sảnh hậu tầng 1 với 4 cột trụ trắng mảnh + bậc đá tối.
  - `web/src/buildings.test.ts` (`L314–375`): thêm unit test kiểm tra vật liệu TQB, hướng mặt tiền quay Bắc (`-Z`), raycast lên sảnh đồng hồ và đỉnh hữu hạn.
- **Kiểm chứng**: `node --test` (`31 / 31 PASS`), `npm --prefix web run build` (`tsc --noEmit` + Vite `1,94s` PASS).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`. Thay đổi đang ở working tree (chưa commit).

## [2026-12-08 13:53] Bỏ nút ẩn/hiện Địa danh, luôn ẩn
- **Files**: `web/src/main.ts` (xóa checkbox `#labels` + listener), `web/src/scene.ts` (`labelGroup.visible = false`, xóa `setLabels`).
- **Kiểm chứng**: `npm --prefix web run build` PASS; `npm --prefix web test` 51 pass / 4 fail (lỗi cũ `scenarios`/`markings` đã ghi trong active-context).

## [2026-12-08 13:40] Sửa C7: hầm xe + cửa chính không hiện, lệch tông với D3/D5
- **Yêu cầu / Nguyên nhân**: C7 thiếu hầm gửi xe & sảnh chính, màu quá tối so với D3/D5. Nguyên nhân: mặt Nam thật bị chia thành nhiều cạnh ngắn (22, 24, 1.6, 1.7, 10 m), không cạnh nào ≥ 25 m nên `buildC7ModernBuilding` không tìm được mặt chính.
- **Files**: `web/src/buildings.ts` (`buildC7ModernBuilding`: gom các cạnh thẳng hàng quay Nam thành một dải `mainMinX..mainMaxX`; `addC7PunchedWindow`/`addC7TallBaseBay` dùng `hustFloorSlice` xám sáng thay khung đen; `hustDarkFrame` đổi `0x414b59`), `web/src/buildings.test.ts` (màu mới).
- **Kiểm chứng**: dữ liệu `map.json` thật có bucket `c29b57` (chữ C7/barie) → PASS; `node --test` 30/30, `npm --prefix web run build` PASS.
- **Lưu ý**: Ctrl+F5 tại `http://127.0.0.1:5173`.

## [2026-12-08 13:32] Nâng cấp kiến trúc 3D thủ tục tòa C7 khớp ảnh thực tế từ hướng D3
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 2 ảnh chụp thực tế mặt Nam tòa `C7` nhìn từ hướng `D3` qua Đường đôi Bách khoa và yêu cầu dựng lại `C7` trong 3D cho giống ảnh thực tế theo cùng phong cách thủ tục đã làm với cụm `D3`/`D5`.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `GeometryBuckets` & `materialConfigs` (`L257–259`, `L3225–3238`): thêm 3 bucket vật liệu `hustDarkFrame` (`0x2b333d`, khung kính/mái sảnh/nan chớp/hầm xe), `hustWarmBrick` (`0xd4aa6a`, bồn gạch vàng thấp chân tòa), `hustBronzeGold` (`0xc29b57`, bộ chữ nổi `C7` đồng vàng & thanh chắn barie).
    - `buildC7ModernBuilding()`, `addC7PunchedWindow()`, `addC7TallBaseBay()`, `addC7Letters3D()` (`L2626–3054`) & điều hướng `else if (nameKey === 'C7')` (`L3149–3150`):
      - Dựng toàn bộ các khối chữ E 8–9 tầng kèm lan can viền mái và hộp kỹ thuật mái phía Tây; kiểm tra giao cắt `isCoveredByOtherPart` để không sinh cửa sổ trùng bên trong khớp nối.
      - Mặt tiền Nam chính diện `D3`: khối đế 2 tầng gồm bồn gạch vàng nhạt ngắt mạch tại hầm xe và tam cấp sảnh chính; hầm gửi xe phía Tây (`Hầm gửi xe C7`, cửa hầm tối recessed + barie đồng + nan chớp dọc bên cạnh + mảng kính toàn cảnh tầng 2 ngay phía trên); sảnh chính giữa–Đông gồm 3 bậc tam cấp, vách kính thông tầng, mái sảnh đen nhô ra ngoài (`canopyProj = 2,4 m`) và bộ chữ 3D `C7` đồng vàng nổi trên băng tường trắng; 3 khoang kính cao 2 tầng hai bên (ô ngoài cùng phía Đông có nan chớp tầng 1); chỉ phào ngang tầng 2 (`y = BASE_Y + 7,12 m`) và lưới 15 cột × 6 tầng cửa sổ vuông khung tối trên các tầng 3–8.
      - Các mặt ngoài còn lại của 5 khối thuộc `C7` đồng bộ hóa theo cùng ngôn ngữ khung kính tối, đế gạch vàng và lưới cửa sổ tầng trên.
  - `web/src/buildings.test.ts` (`L236–313`): thêm unit test cho tổ hợp nhiều khối `C7`, xác nhận vật liệu mới, đỉnh hữu hạn, tường va chạm và raycast chọn tòa nhà.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`30 / 30`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,64s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Thay đổi `D3-5` góc ĐN và nâng cấp `C7` đang ở working tree (chưa commit). Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`.

## [2026-12-08 11:25] Commit trước thay đổi và bịt kín toàn bộ góc giật cấp Đông Nam D3-5
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu commit các thay đổi trước đó rồi xử lý triệt để phần góc Đông Nam giật cấp của tòa `D3-5` (giáp cầu thang ĐB `D5`) đang bị hở rỗng, lòi dầm trần tầng 1 và lòi nền đất vàng ra ngoài biên giật cấp.
- **Files & Vùng đã sửa**:
  - Git commit `12cd823` (*feat: hoàn thiện cầu thang đối xứng D3/D5, mở nút nối D3-5 và thêm khối WC*, chưa push).
  - `web/src/buildings.ts`:
    - `computeDClusterPlan('D3-5')` (L797–809): đổi `wcCore` từ hình chữ nhật sang đa giác giật 3 cấp khớp toàn bộ góc Đông Nam `D3-5` (`X = 417,00` ra tới các bậc `422,15 / 424,20 / 426,42` từ `Y = 530,05` tới `540,45`).
    - `buildD35HollowGroundBuilding()`:
      - Thêm cửa thoáng trên cao và bệ cửa sổ dọc các mặt giật cấp của `wcCore` trên tầng 2–5, giữ nguyên cửa + ô kính WC hướng ra hành lang (`X = 416,98`, L2175–L2198).
      - Cắt gọn sàn đỗ xe tầng 1 bằng `extrudeShape(outerShape, BASE_Y, 0.08)` thay cho hình hộp chữ nhật để không lòi góc giật cấp (L2247).
      - Mở rộng phòng tầng 1 phía Đông Nam bằng đa giác giật 3 cấp khít toàn bộ biên (`Y ∈ [530,05, 540,50]`, L2270–L2289).
      - Dừng dầm trần dọc hàng cột phía Đông ngay tại `roomZ1` (`Y = 540,5`) để không thò ra khoảng không góc Đông Nam (L2412–L2422).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,10s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Thay đổi bịt kín góc ĐN D3-5 đang ở working tree (chưa commit). Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`.

## [2026-12-08 10:26] Mở thông nút giao D3-5 ↔ D5, xoay cầu thang ĐB D5 dọc theo D3-5, nới rộng hành lang & thêm khối WC ở D3-5
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 2 ảnh phản ánh lan can dọc hành lang Bắc `D5` kéo dài sang chặn ngang nút nối `D3-5`, yêu cầu cắt thông nút nối này, xoay lại buồng cầu thang bên trái (ĐB) của `D5` chạy dọc Bắc–Nam nối thẳng với hành lang `D3-5`, nới rộng hành lang `D3-5` cân xứng với 2 vế thang và bổ sung khu `WC` nhỏ ở góc Đông Nam `D3-5` quay cửa ra hành lang.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `StairwellSpec` / `addEnclosedSwitchbackStairwell()` (L681, L956–964, L1087): thêm cờ `keepOuterWallFull?: boolean` để giữ nguyên toàn chiều dài vách tường ngoài phía Đông (`X = 416,75`) của cầu thang ĐB `D5` khớp tới `Y = 534,60` dù miệng vào phía Bắc mở thoáng (`openEntryEnd: true`).
    - `computeDClusterPlan()` (`D3`, `D3-5`, `D5`, L747, L790–847): nới hành lang Tây `D3-5` (và hành lang nối phía Nam `D3`) lên `X ∈ [413,47, 417,00]` (`~3,53 m`); tách khối `wcCore` (`X ∈ [417,00, 424,10], Y ∈ [534,60, 540,45]`) tại góc Đông Nam `D3-5`; kéo dài khối phòng học `D5` đến `X = 412,80` và xoay `neCornerStair` của `D5` dọc Bắc–Nam (`cx: 414,85, cy: 529,10, tx: 0, ty: -1, nx: 1, ny: 0, shaftW: 11,0, shaftD: 3,80, corridorSideWall: true, flipFlights: true, openEntryEnd: true, keepOuterWallFull: true`), giữ nguyên `nwStair` bên phải của `D5`.
    - `addOuterFacadeByRole()` (L1433–1530): cắt gọn lan can & cột hành lang Bắc `D5` tại `X = 413,42` (và bỏ dải lan can mái tại nút nối) để mở thông hoàn toàn nút giao `D3-5 ↔ D5` trên đủ cả 5 tầng; mở khoảng cột thông nối `D3` khớp tới `X = 417,2`.
    - `buildD35HollowGroundBuilding()` (L2180–2205): dựng khối `wcCore` từ tầng 2 đến tầng 5 kèm khung cửa WC + ô kính lấy sáng phía trên hướng ra hành lang (`X = 416,98, Y = 537,50`) và cửa thông gió trên cao mặt Đông (`X = 424,12`).
  - `web/src/streetController.test.ts` (L407–430): bổ sung kiểm chứng đi thẳng hướng Nam từ hành lang `D3-5` (`X = 415,6`) qua nút giao `Y = 536,75` vào thẳng buồng cầu thang ĐB `D5` (`mapY < 534,0`), kiểm chứng thanh chắn tầng 5 ở vế thang lên (`mapY > 531,9`), và kiểm chứng bề rộng hành lang mới đạt `X > 416,3` tới tường `WC` (`X = 417,0`).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `1,87s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle 3D mới.

## [2026-12-08 10:08] Đồng bộ cầu thang Tây Bắc đối xứng trên D3 và D5 (giữ nguyên cầu thang ĐB bên trái D5)
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu dựng cầu thang bên phải (góc Tây Bắc) tòa `D3` đối xứng y hệt cầu thang Đông Bắc vừa hoàn thiện (kín tường 3 phía, mở miệng Đông, lan can chéo liên tục, chắn ngang tầng 5, thu ngắn tường Bắc & nối dài lan can ban công), và áp dụng tương tự cho cầu thang góc Tây Bắc bên phải tòa `D5` mà không đụng tới cầu thang Đông Bắc bên trái hiện có của `D5`.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - `classifyDEdgeRole()` (`D3`, L365–374): phân loại thêm mép khối nhô góc Tây Bắc `D3` là `'stair'` để bỏ khung lan can/cột xung đột quanh buồng thang.
    - `computeDClusterPlan()` (`D3`, L751–786): bổ sung `nwStair` đối xứng gương với `neStair` (`cx: 361,75, cy: 585,60, tx: -1, corridorSideWall: true, flipFlights: true, openEntryEnd: true`).
    - `computeDClusterPlan()` (`D5`, L810–827): cập nhật `nwStair` sang kiểu mở miệng Đông 3 vách tường kín giống `D3` (`cx: 361,30, cy: 538,55, tx: -1, shaftW: 9,2, corridorSideWall: true, flipFlights: true, openEntryEnd: true`); giữ nguyên `neCornerStair` của `D5`.
    - `buildDCorridorBuilding()` (L1840–1910): bổ sung hệ lan can đỏ ban công mở góc Tây Bắc & lan can đầu hành lang Tây 5 tầng cho cả `D3` (`X = 364,18..368,20`, `Y = 583,10..587,85` và `X = 357,12`) và `D5` (`X = 363,72..368,38`, `Y = 536,96..540,15` và `X = 356,60`).
  - `web/src/streetController.test.ts` (L292, L387–416): cập nhật kỳ vọng `D3` có 2 lỗ khoét sàn cầu thang ở tầng 2–5 và bổ sung kiểm chứng miệng thang mở, lan can ban công, lan can chắn tầng 5 cho cả cụm cầu thang Tây Bắc `D3` và `D5`.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,25s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle 3D mới.

## [2026-12-08 09:54] Nối liền lan can cầu thang thành thanh chéo liên tục (thay các đoạn ngang rời rạc từng bậc)
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu sửa lại lan can giữa/cạnh các cầu thang từ các thanh ngang tách rời theo từng bậc thành dạng thanh chéo nghiêng liền mạch theo độ dốc cầu thang.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - Bổ sung hàm `makeSlopedBeam()` dựng dầm hộp nghiêng thuận tay phải nối trực tiếp giữa hai điểm 3D `(x0, y0, z0)` và `(x1, y1, z1)` (L42–L71).
    - Trong `addEnclosedSwitchbackStairwell()` (`D3`, `D5`, `D9`): bỏ các đoạn tay vịn ngang rời trên từng bậc, thay bằng tay vịn trên (`+0,96m`) và 2 thanh bảo vệ song song (`+0,62m`, `+0,32m`) chạy chéo liên tục dọc hai vế thang lên/xuống, kèm trụ đứng nối khít lên tay vịn và thanh nối quay đầu tại chiếu nghỉ giữa tầng (L1170–L1247).
    - Trong `buildD35HollowGroundBuilding()`: thay thanh lan can phẳng ở hai đầu cầu thang hở 5 bậc của `D3-5` bằng đoạn ngang trên chiếu nghỉ nối liền đoạn dốc chéo chạy dọc theo 5 bậc cùng 3 trụ đứng đầu/giữa/chân thang (L2277–L2293).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,17s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle 3D mới.

## [2026-12-08 09:44] Thêm lan can chắn tầng 5 ở hố cầu thang đi lên và thu ngắn tường Bắc + kéo dài lan can đỏ cầu thang D3
- **Yêu cầu / Nguyên nhân**: Người dùng gửi ảnh tầng 5 cho thấy: (1) hố thang phía lối đi lên trên tầng 5 chưa có lan can chắn ngang dù không còn bậc đi lên tiếp; (2) tường chắn bên trái (mặt Bắc cầu thang ĐB D3) hơi thừa ra phía trước so với mép bậc thang nên cần thu ngắn lại và nối dài phần lan can đỏ sang cho khớp.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`:
    - Trong `addEnclosedSwitchbackStairwell()`: thu ngắn tường ngoài (`+n`) và tum mái khi `openEntryEnd` bật về đúng phạm vi buồng thang từ `entryEnd` (`X ≈ 418,39`..`425,45`, L892–L918, L1030, L1271–L1294).
    - Bổ sung mục `4b.` dựng lan can thép đỏ chắn ngang và collider `railing` ở tầng trên cùng (`floors - 1`) chắn bên vế thang đi lên (`laneSign`, tại `along = entryEnd`) mà vẫn chừa thoáng lối xuống từ tầng 5 (L1225–L1269).
    - Trong `buildDCorridorBuilding()` (`D3`): kéo dài lan can đỏ mặt Bắc ban công ĐB từ `X = 416,25` tới `418,42` đủ cả 5 tầng để khép kín liền mạch với mép tường Bắc vừa thu ngắn (L1832).
  - `web/src/streetController.test.ts` (L345–361): kiểm chứng trên tầng 5 lan can chắn ngang ngăn rơi tại mép `X < 418,45` và lan can đỏ mặt Bắc kéo dài chặn tại `X = 417,5` (`Y < 586,3`).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,28s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle 3D mới.

## [2026-12-08 09:24] Mở thoáng mặt vào/ra phía Tây cầu thang Đông Bắc tòa D3 (chỉ kín tường 3 phía)
- **Yêu cầu / Nguyên nhân**: Người dùng gửi ảnh góc nhìn hành lang tầng trên nhà D3 phản ánh buồng cầu thang đang bị đóng kín 4 mặt như một căn phòng chỉ chừa ô cửa nhỏ; yêu cầu chỉ xây tường kín 3 phía và để mở thông hoàn toàn phía ra/vào cầu thang.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts`: thêm `openEntryEnd?: boolean` vào `StairwellSpec` (L639) và bật cho `neStair` của `D3` (L724); trong `addEnclosedSwitchbackStairwell()` bỏ vách đầu `-t` phía Tây (chỉ giữ `side = 1` ở L914), bỏ dầm cửa phía trên miệng thang khi `openEntryEnd` bật (L945), bỏ collider tường đầu `-t` (L1044) và kéo dài vùng sàn đi bộ chiếu nghỉ tới sát mép `X = 416,25` (L1057-1076). Giữ nguyên 3 mặt tường kín còn lại (Bắc, Đông, và vách Nam dọc hai vế thang).
  - `web/src/streetController.test.ts` (L335-343): bổ sung assertion đi bộ thẳng hướng Đông từ khoang ban công (`X = 414,5`) xuyên qua miệng thang mở tại `X = 416,25` vào chiếu nghỉ (`mapX > 417,5`).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,29s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bundle 3D mới.

## [2026-12-03 17:43] Khôi phục 5 cây trước D3 và bổ sung 5 ô trồng cây nổi trên vỉa hè trước giảng đường D3
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu bổ sung các ô trồng cây cho hàng khoảng 5 cây xanh trên vỉa hè trước dãy giảng đường D3; đồng thời phát hiện dòng làm mới `sumo_surfaces` sau `extra_sidewalks` ở lần sửa trước đã làm `d3_front_apron` tự chặn mất 5 cây và 4 ghế đá trước D3.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py`: bỏ dòng gán đè `sumo_surfaces = unary_union(list(surf_map.values()))` trong nhánh `if extra_sidewalks:` (quanh L3774-3778), khôi phục đủ `471` cây (gồm 5 cây trước D3), `30` ghế đá và `90` `dwellPoints` khi xuất `web/public/map.json` và `web/dist/map.json` mà vẫn giữ nguyên `networkId`.
  - `web/src/streetscape.ts`: xuất `D3_PLANTER_W`, `D3_PLANTER_D`, `D3_PLANTER_CURB_H`, `D3_PLANTER_GRASS_H`, `isD3FrontSidewalkTree()` (L16-24); trong `buildSidewalkDetailsGroup()` dựng 5 ô trồng cây nổi `3,0m × 2,6m` gồm thành bó vỉa bê tông, mũ trắng trên đỉnh, thảm cỏ xanh, ô đất tối quanh gốc cây và 4 cụm cây bụi trang trí ở 4 góc (`d3PlanterCount`, L580-795).
  - `web/src/streetWorld.ts`: nạp chiều cao mặt trên bồn trồng cây (`SIDEWALK_TOP_Y + D3_PLANTER_GRASS_H`) vào `sidewalkPolys` cho 5 cây trước D3 để hỗ trợ đi/nhảy mượt trong Chế độ đường phố (L11-18, L270-296).
  - `tests/test_surfaces.py` (`test_d3_front_sidewalk_trees_and_benches_preserved`, L169-185) và `web/src/streetscape.test.ts` (case kiểm tra 5 bồn trồng cây trước D3, L89-125).
- **Kiểm chứng**:
  - `python scripts/script.py` → PASS (`networkId` giữ nguyên, `trees: 471`, `d3_front_trees: 5`, `benches: 30`, `dwellPoints: 90`).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (`11 / 11 OK`).
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`29 / 29`).
  - `npm --prefix web run build` → PASS (`tsc --noEmit` + Vite build `2,21s` ra `web/dist/`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Tất cả thay đổi từ sau commit `55d81df` (nắn thẳng vạch qua đường cổng TĐN, mục 6.2 báo cáo và 5 ô trồng cây trước D3) đang ở working tree (chưa commit). Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`.

## [2026-12-03 17:31] Chuyển 5 ảnh minh họa vào thư mục LaTeX và thêm mục 6.2 Một số hình ảnh
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu đưa 5 ảnh chụp màn hình từ `baocao/` vào trong thư mục báo cáo LaTeX (đổi tên theo số thứ tự) và chèn mục `6.2 Một số hình ảnh` vào Chương 6.
- **Files & Vùng đã sửa**:
  - Di chuyển và đổi tên 5 ảnh vào `baocao/2026-12-03_bao-cao-tong-hop/figures/`: `01.png` (`image.png`), `02.png` (`image (1).png`), `03.png` (`Screenshot 2026-12-03 170116.png`), `04.png` (`Screenshot 2026-12-03 170028.png`), `05.png` (`Screenshot 2026-12-03 170153.png`).
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/06_ket_qua_han_che.tex` (L112-156): thêm `\subsection{Một số hình ảnh}` với Hình 6–10 kèm `\clearpage` trước mục `6.3 Hạn chế hiện tại và hướng phát triển` để giữ toàn bộ ảnh nằm gọn trong mục `6.2`.
  - `baocao/2026-12-03_bao-cao-tong-hop/main.pdf`: biên dịch lại sạch (16 trang, `2.566,0 KB`).
- **Kiểm chứng**:
  - `powershell -ExecutionPolicy Bypass -File baocao/2026-12-03_bao-cao-tong-hop/build.ps1` → PASS (`Output written on main.pdf (16 pages)` trong `main.log`, 0 Warning, 0 Overfull/Underfull).
  - Kiểm tra trực quan 16 trang `main.pdf` qua `read_file` → PASS (mục lục cập nhật `6.2`/`6.3`, Hình 6–10 hiển thị sắc nét và không trôi sang mục `6.3`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nếu đang mở `main.pdf` trên trình duyệt, nhấn `Ctrl + R` hoặc `F5` để tải lại bản mới.

## [2026-12-03 17:23] Commit báo cáo/lưu lượng 1,5x và nắn thẳng vạch qua đường + bo góc vỉa hè trước cổng Trần Đại Nghĩa
- **Yêu cầu / Nguyên nhân**: Commit toàn bộ báo cáo LaTeX và bản tăng x1,5 lưu lượng kịch bản, sau đó sửa lại vạch qua đường phía Tây ngay trước cổng Trần Đại Nghĩa (`:283127795_c2`) bị xiên góc, bo tròn mượt 2 góc vỉa hè Tây Bắc/Tây Nam và lấp các hốc hở cạnh trụ đá cổng.
- **Files & Vùng đã sửa**:
  - Git commit `55d81df` (*feat: tăng 1,5 lần lưu lượng kịch bản và hoàn thiện báo cáo kỹ thuật 2026-12-03*, chưa push).
  - `scripts/build_network.py`: thêm `_build_tdn_gate_corner_geometries()`, `TDN_GATE_CORNER_CUT`, `TDN_GATE_CORNER_FILL` và `_shape_tdn_gate_corners()` (L2428-2467); cập nhật `_tuck_tdn_crosswalk_shape()` nhánh `nx < -0.7` trả về đoạn thẳng Bắc–Nam `[(452.0, 612.35), (452.0, 599.80)]` (L2624-2626); gọi `_shape_tdn_gate_corners(surf_map)` trong `export_map()` (L3562, L3755-3780) và loại `TDN_GATE_CORNER_CUT` khỏi `tdn_west_flush`.
  - `web/public/map.json` và `web/dist/map.json`: tái tạo trực tiếp từ `sumo/pilot.net.xml` qua `export_map()`, giữ nguyên `networkId` (`81046941...`).
  - `tests/test_surfaces.py`: trừ `TDN_GATE_CORNER_CUT`/`TDN_GATE_CORNER_FILL` (kèm ngưỡng kiểm tra `raw_missing.area <= 0.5` trên làn xe), bổ sung `test_tdn_gate_west_crosswalk_vertical_and_smooth_rounded_corners` (L8-14, L87-96, L137-169).
- **Kiểm chứng**:
  - `python scripts/script.py` → PASS (`networkId` giữ nguyên, `:283127795_c2` thẳng `[452.0, 612.35] -> [452.0, 599.8]`, 2 đầu đèn đi bộ tại `(451.5, 599.1)` và `(451.5, 613.05)`, 0 đa giác lỗi, 0 lỗ hổng vỉa hè/mặt đường phía trước cổng).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (`10 / 10 OK`).
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (`28 / 28`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Thay đổi vạch qua đường và góc vỉa hè đang để ở working tree (chưa commit); nếu tab trình duyệt đang mở, nhấn `Ctrl + F5` để nạp lại `map.json`.

## [2026-12-03 16:49] Loại bỏ số liệu chi tiết khỏi văn xuôi báo cáo, thiết kế lại sơ đồ kiến trúc 4 tầng và chỉnh chú giải Hình 3
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu bỏ các con số kỹ thuật chi tiết khỏi phần văn xuôi báo cáo (chỉ giữ số liệu trong bảng và biểu đồ), đồng thời làm chi tiết hơn sơ đồ kiến trúc tổng thể theo đúng cấu trúc dự án và không đưa skill, test hay công cụ AI vào sơ đồ.
- **Files & Vùng đã sửa**:
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/01_tong_quan.tex`..`06_ket_qua_han_che.tex`: lược bỏ toàn bộ số liệu chi tiết (bề rộng, chiều cao, vận tốc, bán kính, ngưỡng đếm, thời lượng từng pha, số cổng mạng, số lượng đối tượng) khỏi văn xuôi, giữ đầy đủ trong Bảng 1–4 và Hình 3–5; giữ nguyên `main.tex` và các đoạn sửa tay của người dùng.
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/02_kien_truc_cong_cu.tex` (`fig:architecture`): thiết kế lại sơ đồ kiến trúc 4 tầng gồm 12 khối mô tả đầy đủ các module của dự án (Nguồn GIS và tiền xử lý, Dữ liệu chuẩn hóa, Động cơ SUMO và máy chủ điều phối, Trực quan 3D và lưu trữ), tách nhãn tầng sang cột trái và định tuyến lại mũi tên không chồng chéo.
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/04_kich_ban_logic.tex` (`fig:transition`): dời hộp chú giải xuống dưới trục hoành để không đè lên nhãn `Pha 3: tăng mới`.
  - `baocao/2026-12-03_bao-cao-tong-hop/main.pdf`: biên dịch lại sạch (13 trang, 146,7 KB).
- **Kiểm chứng**:
  - `powershell -ExecutionPolicy Bypass -File baocao/2026-12-03_bao-cao-tong-hop/build.ps1` → PASS (13 trang, 0 cảnh báo, 0 lỗi, 0 Overfull).
  - Kiểm tra trực quan cả 13 trang `main.pdf` qua `read_file` → đạt, không đè chữ ở sơ đồ và đồ thị.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nếu mở sẵn `main.pdf` trên trình duyệt theo `file:///`, nhấn `Ctrl + R` hoặc `F5` để nạp bản mới.

## [2026-12-03 15:29] Tăng x1.5 lưu lượng kịch bản, chạy lại benchmark 600s và hoàn thiện báo cáo theo phản hồi
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu giữ nguyên các chỉnh sửa tay trong báo cáo, bỏ mục tiến trình phát triển, sửa lỗi cắt chữ trên sơ đồ kiến trúc tổng thể, tăng x1.5 lưu lượng trong dự án và báo cáo, bỏ raw ID OSM/Overture, bỏ tên hàm và bỏ công thức toán học.
- **Files & Vùng đã sửa**:
  - `simulation.py` (`SCENARIOS`, L34-L53): tăng x1.5 lưu lượng cho cả 4 kịch bản (`normal`: 2400/270/2250, `morning`: 5400/495/4500, `noon`: 6300/630/4950, `afternoon`: 5400/495/4500).
  - `web/src/scenarios.ts` (`SCENARIOS`, L22-L43): tăng x1.5 lưu lượng hiển thị đồng bộ cho cả 4 kịch bản (`normal`: 1800/150/1500, `morning`: 4800/420/3900, `noon`: 5100/450/4200, `afternoon`: 4800/420/3900) và build lại `web/dist/`.
  - `baocao/2026-12-03_bao-cao-tong-hop/data/`: cập nhật `benchmarks.json`, `scenarios_series.csv`, `tls_compare_series.csv` theo 6 phiên SUMO headless 600s mới (`seed=42`, `0` teleport).
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/01_tong_quan.tex`..`06_ket_qua_han_che.tex` & `main.pdf`: giữ nguyên `main.tex` và các mục người dùng sửa tay; sửa định tuyến sơ đồ TikZ `fig:architecture` hết chồng mũi tên; bỏ toàn bộ công thức, tên hàm/class/biến, raw ID OSM/Overture/SUMO; cập nhật số liệu x1.5 trong bảng kịch bản và phân tích thực nghiệm.
- **Kiểm chứng**:
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
  - `python scripts/script.py` (6 phiên SUMO headless 600s) → PASS (`0` teleport).
  - `powershell -ExecutionPolicy Bypass -File baocao/2026-12-03_bao-cao-tong-hop/build.ps1` → PASS (13 trang, 0 cảnh báo, 0 Overfull, 0 công thức/tên hàm/raw ID).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp `web/dist/` với lưu lượng mới. Dưới mức x1.5, kịch bản `noon` chế độ đèn `adaptive` bị nghẽn do các nhánh cạnh tranh áp lực liên tục (tốc độ TB `5.91 km/h`), trong khi `morning` `adaptive` cải thiện rõ (`16.55 -> 22.69 km/h`).

## [2026-12-03 14:43] Rút gọn báo cáo 2026-12-03 sang mẫu kỹ thuật 13 trang đen trắng, kẻ đủ ô mọi bảng và bỏ toàn bộ phần test/kiểm thử
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu thu gọn thành tài liệu kỹ thuật chỉ giữ thông tin cần thiết (không làm báo cáo đồ án rườm rà), bỏ kiểu viết chú thích trong ngoặc hoặc khung đặt chỗ chèn ảnh, kẻ rõ đầy đủ ô cho mọi bảng và bỏ hoàn toàn phần kiểm thử/test.
- **Files & Vùng đã sửa**:
  - `baocao/2026-12-03_bao-cao-tong-hop/main.tex`: chuyển từ `report` sang `article` (11pt, A4), bỏ trang bìa, tóm tắt, danh mục hình/bảng, tài liệu tham khảo và phụ lục.
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/01_tong_quan.tex`..`06_ket_qua_han_che.tex`: viết gọn theo 6 mục cốt lõi, bỏ toàn bộ khung đặt chỗ ảnh và ghi chú ngoặc đơn dư thừa, bỏ hoàn toàn mục kiểm thử, chuyển toàn bộ 5 bảng sang `tabularx` kẻ đủ đường dọc và ngang từng ô.
  - Xóa các tệp không còn dùng: `00_mo_dau.tex`, `06_kiem_thu_danh_gia.tex`, `07_han_che_huong_phat_trien.tex`, `08_tai_lieu_phu_luc.tex`, `figures/README.md`.
  - `baocao/2026-12-03_bao-cao-tong-hop/main.pdf`: biên dịch hoàn chỉnh (13 trang, 0 cảnh báo).
- **Kiểm chứng**:
  - `build.ps1` + lượt ổn định mục lục `xelatex` → PASS (13 trang, 0 cảnh báo, 0 lỗi bảng tràn cột, 0 chuỗi `kiểm thử`/`unittest`/`Khung chèn ảnh`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Mọi tài liệu sau này trong `baocao/` giữ phong cách `article` gọn đen trắng, kẻ đủ ô bảng và không chèn nội dung test hay khung đặt chỗ.

## [2026-12-03 14:06] Đổi mẫu báo cáo LaTeX sang giao diện đơn giản đen trắng
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu bỏ toàn bộ màu trang trí (đỏ, xanh navy, màu biểu đồ) trong báo cáo `baocao/2026-12-03_bao-cao-tong-hop/`, chuyển sang mẫu đơn giản đen trắng.
- **Files & Vùng đã sửa**:
  - `baocao/2026-12-03_bao-cao-tong-hop/main.tex` (L49-L176): bỏ bảng màu học thuật, chuyển trang bìa sang 1 viền đen đơn mảnh, tiêu đề chương, đầu/chân trang, hộp mã nguồn và khung đặt chỗ ảnh sang đen trắng.
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/02_kien_truc_cong_cu.tex`, `03_mang_sumo.tex`: chuyển 2 sơ đồ TikZ sang nét đen nền trắng.
  - `baocao/2026-12-03_bao-cao-tong-hop/chapters/04_kich_ban_logic.tex`, `06_kiem_thu_danh_gia.tex`: chuyển 3 biểu đồ `pgfplots` sang đơn sắc đen/xám phân biệt bằng kiểu nét (`solid`, `dashed`, `dashdotted`, `dotted`) và ký hiệu điểm (`*`, `square`, `triangle*`, `diamond*`).
  - `baocao/2026-12-03_bao-cao-tong-hop/main.pdf`: biên dịch lại (267.1 KB).
- **Kiểm chứng**:
  - `powershell -ExecutionPolicy Bypass -File baocao/2026-12-03_bao-cao-tong-hop/build.ps1` → PASS (0 lỗi, 0 màu thừa trong `.tex`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Các đợt báo cáo mới sau này trong `baocao/` giữ phong cách đơn giản đen trắng mặc định này.

## [2026-12-03 13:26] Khởi tạo thư mục `baocao/` phân chia theo thời gian và biên dịch báo cáo LaTeX tổng hợp (`2026-12-03_bao-cao-tong-hop`)
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu tạo thư mục `baocao/` chia theo mốc thời gian để lưu trữ các đợt báo cáo về sau và biên soạn báo cáo LaTeX đầy đủ cho dự án từ đầu đến hiện tại theo phong cách Humanizer.
- **Files & Vùng đã sửa**:
  - `baocao/README.md`, `baocao/.gitignore` *(tạo mới)*: quy ước lưu trữ theo `YYYY-MM-DD_ten-bao-cao/` và bỏ qua tệp trung gian khi biên dịch LaTeX.
  - `baocao/2026-12-03_bao-cao-tong-hop/main.tex`, `build.ps1`, `chapters/00_mo_dau.tex`..`08_tai_lieu_phu_luc.tex`, `figures/README.md` *(tạo mới)*: báo cáo LaTeX 7 chương + phụ lục dùng `XeLaTeX` (chỉ dùng gói đã cài sẵn trong MiKTeX 25.12), kèm sơ đồ TikZ kiến trúc & tách mạng 3D/SUMO, đồ thị `pgfplots` chuyển tiếp 3 pha, vận tốc 4 kịch bản và so sánh đèn `fixed` với `adaptive`.
  - `baocao/2026-12-03_bao-cao-tong-hop/data/benchmarks.json`, `scenarios_series.csv`, `tls_compare_series.csv` *(tạo mới)*: số liệu thực nghiệm 600 giây mô phỏng (`seed=42`) đo trực tiếp từ SUMO cho 4 kịch bản `fixed` cùng `morning`/`noon` ở chế độ `adaptive`.
  - `baocao/2026-12-03_bao-cao-tong-hop/main.pdf`: bản PDF biên dịch hoàn chỉnh (270.4 KB).
- **Kiểm chứng**:
  - `python scripts/script.py` (6 phiên benchmark 600s SUMO headless) → PASS (`0` teleport).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (9/9).
  - `python -m unittest discover -s net-build -p "test_*.py" -v` → PASS (7/7).
  - `node --test` trên 10 suite frontend (`streetController`, `buildings`, `camera`, `trafficLights`, `streetscape`, `campusStructures`, `agentModels`, `chaosTraffic`, `spatial`, `startup`) → PASS (45/45).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
  - `powershell -ExecutionPolicy Bypass -File baocao/2026-12-03_bao-cao-tong-hop/build.ps1` → PASS (0 lỗi, 0 cảnh báo tham chiếu, xuất `main.pdf`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Mọi báo cáo mới sau này đặt trong `baocao/YYYY-MM-DD_ten-bao-cao/` và cập nhật bảng chỉ mục trong `baocao/README.md`. MiKTeX trên máy đang để `AutoInstall=2` và chưa có `kvsetkeys.sty`, nên `main.tex` dùng `url` thay cho `hyperref` và chạy `xelatex --disable-installer`.

## [2026-12-03 12:43] Bổ sung lan can đỏ mặt Tây góc TB D3, xây tường kín mặt hành lang cầu thang ĐB D3 & đảo chiều vế thang lên sang bên phải
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 2 ảnh chụp 3D yêu cầu: (1) bổ sung lan can đỏ mặt bên phải (mặt Tây góc TB) tòa D3 đang bị trống cả 5 tầng; (2) che mặt hành lang bên trong cầu thang ĐB D3 bằng tường trắng kín thay vì lan can đỏ; (3) đảo chiều vế cầu thang D3 từ lên bên trái sang lên bên phải.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`StairwellSpec`, `computeDClusterPlan`, `addEnclosedSwitchbackStairwell`, `buildDCorridorBuilding`):
    - Thêm lan can đỏ + collider `railing` dọc toàn bộ mặt Tây khoang ban công góc TB `D3` (`X = 357.12, Y ∈ [580.60, 587.85]`) trên đủ cả 5 tầng.
    - Bổ sung tùy chọn `corridorSideWall` & `flipFlights` trên `StairwellSpec` và bật cho buồng cầu thang ĐB `D3`: dựng tường trắng đặc kín che dọc mặt hành lang (kèm collider `wall` & dầm cửa mở) thay cho lan can đỏ, đồng thời đảo vế thang đi lên sang phía bên phải (`laneSign = -1`) cùng tay vịn & ramp điều hướng tương ứng.
  - `web/src/streetController.test.ts`: bổ sung kiểm chứng lan can đỏ mặt Tây góc TB `D3` (`X = 357.12`) chặn rơi khỏi hành lang tầng 2.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-03 12:36] Thu gọn tháp cầu thang ĐB D3 về đúng nửa Đông (chỗ đỏ), mở khoang ban công lan can đỏ (chỗ xanh) nhìn thông sang hành lang D3-5 & bổ sung lan can ngắn đầu Đông D3 cả 5 tầng
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 2 ảnh chụp góc ĐB nhà D3 yêu cầu: (1) tháp cầu thang kín chỉ nằm ở nửa Đông (vùng vẽ đỏ), nửa Tây bên cạnh (khung xanh) là khoang hành lang hở lắp lan can đỏ nhìn thông thẳng xuống hành lang D3-5; (2) bổ sung đoạn lan can đỏ ngắn bị thiếu ở đầu phía Đông hành lang Bắc D3 trên cả 5 tầng.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`computeDClusterPlan`, `buildDCorridorBuilding`, L706-L722 & L1685-L1740):
    - Dịch & thu gọn tháp cầu thang kín ĐB `D3` về đúng phần phía Đông (`cx = 420.85, shaftW = 9.2`, chiếm `X ∈ [416.25, 425.45]`, cửa mở tại `X ≈ 417.5`), mở hoàn toàn khoang khung xanh (`X ∈ [412.2, 416.25]`) nhìn thông thẳng xuống hành lang nối `D3 ↔ D3-5`.
    - Lắp cột góc trắng + lan can đỏ (kèm collider `railing`) dọc mặt Bắc và mặt cạnh Tây của khoang khung xanh trên cả 5 tầng.
    - Bổ sung đoạn lan can đỏ ngắn (kèm cột góc trắng & collider `railing`) chắn đầu Đông hành lang Bắc `D3` (`X = 428.95, Y ∈ [580.60, 582.48]`) trên đủ cả 5 tầng.
  - `web/src/streetController.test.ts`: cập nhật kiểm chứng cửa vào buồng thang ĐB `D3` (`X = 417.5`), xác nhận khoang khung xanh (`X = 414.5`) thông thoáng ra tới lan can đỏ mặt Bắc (`Y = 586.3`), và xác nhận lan can đỏ ngắn đầu Đông (`X = 428.95`) chặn rơi khỏi hành lang tầng 2.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-03 09:15] Mở rộng Phố Trần Đại Nghĩa & nhánh Đông KTX, lấp kín 4 dải vỉa hè sát hàng rào ĐHBK và mặt tiền các tòa nhà phía Đông
- **Yêu cầu / Nguyên nhân**: Người dùng gửi ảnh nhìn từ trên xuống ngã tư Trần Đại Nghĩa chỉ rõ 4 dải khoảng trống trắng thụt xuống nằm giữa vỉa hè với hàng rào ĐHBK (phía Tây) và các tòa nhà KTX/Highlands/ADCBook (phía Đông), yêu cầu đưa vỉa hè sát vào khu nhà/hàng rào, làm rộng vỉa hè và mở rộng thêm mặt đường đi.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`build_visual_net`, `export_map`, L2858-L2900 & L3700-L3738):
    - Mở rộng mặt đường hiển thị trong `build_visual_net()` (giữ nguyên hoàn toàn `pilot.net.xml`, `pilot.routes.json` và `networkId`): **Phố Trần Đại Nghĩa** từ `3.2m/làn` → **`4.2m/làn` (mặt đường `8.4m`)** & vỉa hè `2.0m` → **`3.6m`**; **nhánh Đông KTX (`37731470`)** từ `3.2m` → **`3.8m/làn` (`7.6m`)** & vỉa hè `2.0m` → **`3.0m`** — tự động đồng bộ toàn bộ vạch qua đường zebra, vạch dừng, mũi tên và vị trí các cột đèn tín hiệu lên đúng bó vỉa mới.
    - Lấp kín bằng vỉa hè lát gạch nâng `0.38m` cả 4 dải thụt rỗng quanh ngã tư TĐN (`tdn_west_flush` sát khít hàng rào sắt ĐHBK `hust_campus` phía Tây; `tdn_east_flush` sát khít mặt tiền KTX B8, Highlands Coffee, ADCBook, KTX B7bis phía Đông).
  - `web/src/streetscape.ts` (`buildSidewalkDetailsGroup`): tránh cắm cột đèn đường ở mép sau sát hàng rào/tường nhà của dải vỉa hè TĐN rộng mới, chỉ giữ cột đèn đúng mép bó vỉa sát lòng đường.
  - `web/public/map.json`, `web/dist/map.json`: xuất lại từ `export_map(net)` và build lại `web/dist/`.
  - `tests/test_surfaces.py`: bổ sung `test_tdn_widened_road_and_flush_sidewalks_to_fence_and_buildings`.
- **Kiểm chứng**:
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (9/9).
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp `map.json` và bundle mới.

## [2026-12-03 09:06] Nâng lát gạch toàn bộ sân trước D3 & tỉa thưa 1/2 cây, bỏ khối thừa ĐN D3-5, chuyển cầu thang góc D35–D5 sang ĐB D5, tường thang đặc không kính + collider lan can thang, thêm sảnh bậc thềm nhô ra giữa D5
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 5 ảnh chụp 3D yêu cầu 5 điều chỉnh cụ thể: (1) bỏ khối phòng tầng 1 thừa nhô ra góc ĐN D3-5; (2) nâng và lát gạch vỉa hè toàn bộ sân trước nhà D3, chỉ chừa ô vuông trồng cây và giảm một nửa số cây hàng trước D3; (3) cầu thang bộ xây tường ngoài đặc kín (không lắp kính nhìn xuyên), phía hành lang dùng lan can đỏ thay vì tường kín, và bổ sung collider cho lan can giữa vế thang để không bị rơi; (4) thay vị trí cầu thang góc D35–D5 cũ (bị đánh X) thành phòng học và dời cầu thang sang góc ĐB nhà D5 (nhìn từ hành lang D3 sang thấy rõ); (5) thêm bậc thềm nhô ra chính giữa mặt Bắc nhà D5 giống D3 nhưng không thông ra mặt sau.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`classifyDEdgeRole`, `computeDClusterPlan`, `addEnclosedSwitchbackStairwell`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`):
    - Cắt gọn phòng tầng 1 phía Đông `D3-5` nằm khít trong biên giật cấp (`Y ≥ 540.5` cho khối chính và `X ≤ 422.15` cho phần góc ĐN), bỏ hoàn toàn khối nhô thừa (ảnh 1).
    - Chuyển toàn bộ 3 mặt tường ngoài của 5 buồng thang sang **tường bê tông trắng đặc kín** (bỏ kính nhìn xuyên), đổi vách phía hành lang sang **lan can đỏ an toàn** (ảnh 3) kèm collider `railing`, và bổ sung **collider `railing` cho tay vịn giữa 2 vế thang** chống rơi cầu thang (ảnh 4).
    - Bỏ cầu thang góc ĐN `D3-5` và thay bằng phòng học chữ nhật (`seCore`); dời cầu thang góc `D35–D5` sang góc ĐB tòa `D5` (`cx=410.8, cy=532.35`, mở cửa + lan can đỏ hướng Bắc ra hành lang `D5` nhìn thẳng sang từ `D3`, ảnh 5) kèm lỗ khoét sàn tầng 2–5.
    - Bổ sung sảnh **bậc thềm 3 phía nhô ra chính giữa mặt Bắc `D5`** (`mapX = 388.5`, 5 bậc + mái đua trắng + 2 cột tròn + điểm ngồi `[Shift]`, giữ tường phòng học phía sau kín không thông ra mặt Nam).
  - `scripts/build_network.py` (`export_map`), `web/public/map.json`, `web/dist/map.json`: nâng và lát gạch toàn bộ sân trước `D3` (`X ∈ [356.5, 431.4], Y ∈ [582.4, 599.8]` trừ footprint `D3`) nối liền vỉa hè Đường đôi; tỉa thưa 1/2 hàng cây trước `D3` (giữ cách quãng mỗi 2 cây); giữ lại ô bồn cây đá vuông tự động quanh từng gốc cây còn lại.
  - `web/src/benches.ts`, `web/src/scene.ts`, `web/src/streetWorld.ts`, `web/src/streetscape.ts`: nâng ghế đá (cả mesh 3D lẫn cao độ ngồi `[Shift]`) đứng trên vỉa hè mới lên `SIDEWALK_TOP_Y = 0.38m` và tránh đặt đèn đường sát tường `D3`.
  - `tests/test_surfaces.py`, `web/src/streetController.test.ts`: cập nhật test xác minh sân gạch trước `D3`, 2 lỗ khoét cầu thang `D5` (gồm góc D35–D5 mới) và bậc thềm nhô ra giữa `D5`.
- **Kiểm chứng**:
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (8/8).
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp cả `map.json` lẫn bundle JS mới.

## [2026-12-03 08:29] Cắt bỏ vỉa hè chắn lối vào Nhà xe D3–D5 & uốn cong 2 cánh vỉa hè về bậc góc ĐB D3 và trụ Nam Cổng TĐN
- **Yêu cầu / Nguyên nhân**: Người dùng gửi ảnh Chế độ đường phố đánh dấu X đoạn vỉa hè chắn ngang cửa vào Nhà xe D3–D5 và vẽ 2 đường cong uốn vỉa hè: một nhánh bo tròn dẫn thẳng về bậc thềm góc ĐB nhà D3, một nhánh bo gọn quanh trụ đá Nam Cổng Trần Đại Nghĩa về đầu hàng rào sắt.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`D3_PARKING_DRIVEWAY_CUT`, `_shape_d3_parking_sidewalk`, `export_map`, L2423-L2476 & L3508):
    - Cắt bỏ đoạn vỉa hè nâng `0.38m` chắn ngang cửa vào Nhà xe D3–D5 (`X ∈ [431.8, 447.8]`) và trải nhựa mặt đường phẳng (`Y = 0.08m`) nối thông trực tiếp Đường đôi Bách khoa vào lối xe.
    - Thêm **cánh vỉa hè cong phía Tây** (`west_apron`, rộng `2.0m`) bo tròn mượt từ vỉa hè Đường đôi (`X ≈ 431.5`), men sát phía Đông gốc cây `(428.23, 592.47)` chạy thẳng xuống bậc thềm góc ĐB tòa `D3` (`429.95, 583.10`).
    - Thêm **cánh vỉa hè cong phía Đông** (`east_apron`, rộng `2.0m`) bo gọn từ vỉa hè Cổng TĐN quanh trụ đá Nam `(448.79, 597.57)` xuống đầu hàng rào sắt `(449.55, 594.25)` (giữ nguyên điểm spawn bên trái Cổng TĐN trên vỉa hè).
  - `web/public/map.json`, `web/dist/map.json`: xuất lại từ `export_map(net)` giữ nguyên `networkId` và mạng SUMO.
  - `tests/test_surfaces.py`: loại trừ vùng cắt cửa xe `D3_PARKING_DRIVEWAY_CUT` khỏi đối chiếu làn vỉa hè thô và thêm `test_d3_parking_driveway_curb_cut_and_curved_sidewalk_aprons`.
- **Kiểm chứng**:
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (8/8).
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Đèn đường, thùng rác (`streetscape.ts`) và vật lý Chế độ đường phố (`streetWorld.ts`) tự động thích ứng theo polygon vỉa hè mới trong `map.json`. Nhấn `Ctrl + F5` để tải `map.json` mới.

## [2026-12-03 08:17] Nối liền bậc thềm giữa D3, chặn xuyên bục cao, thông hành lang D3↔D3-5 tầng 1–5, kéo dài thềm D3-5 đến 2 cột & thêm phòng tầng 1 che góc nhìn TĐN
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh Chế độ đường phố yêu cầu: (1) xóa khoảng hở tại bậc thềm nhô ra giữa D3; (2) chặn tuyệt đối nhân vật đi xuyên vào các bục/nền cao hơn tầm bước mà không phải bậc thang; (3) bảo đảm hành lang D3 thông thẳng sang hành lang D3-5; (4) kéo dài bậc thềm tầng 1 D3-5 chạm tới hàng 2 cột tròn và thêm phòng kín phía bên trái (phía Đông) tầng 1 D3-5 để không nhìn xuyên ra hàng rào/phố Trần Đại Nghĩa.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`addWrapAround3SideSteps`, `computeDClusterPlan`, `addOuterFacadeByRole`, `addEnclosedSwitchbackStairwell`, `buildD35HollowGroundBuilding`):
    - Lồng mép sau bậc thềm 3 phía giữa `D3` sâu thêm `0.70m` vào bục nền tầng 1 (`backOverlap = 0.70`) xóa hoàn toàn khe hở cả mặt Bắc lẫn mặt Nam.
    - Mở rộng hành lang nối `D3 ↔ D3-5` thành `2.8m` (`X ∈ [413.4, 416.2]`), bỏ cột trang trí chắn miệng nối mặt Nam D3 trên mọi tầng 1–5; căn mép Tây bậc thềm Bắc tầng 1 `D3-5` khít `minX` (`landingD = 4.8m`) để thông liền tầng 1 `D3 → D3-5`.
    - Kéo dài bậc thềm Nam tầng 1 `D3-5` (`landingD = 6.8m`) vươn thẳng tới hàng 2 cột tròn, thêm collider mép đứng hai bên thềm; dựng **phòng kín tầng 1 phía Đông Nam `D3-5`** (tường trắng + cửa sổ kính khung trắng hướng vào sảnh xe + tường kín phía Đông/Nam + wall collider) che kín góc nhìn xuyên ra hàng rào/đường TĐN.
    - Bổ sung thanh trụ đứng cho tay vịn đỏ bên trong 5 buồng thang.
  - `web/src/streetWorld.ts` (`isBlockedByRaisedSlab`), `web/src/streetController.ts` (`update`): bổ sung cơ chế chống xuyên nền/bục cao (`surfaceY ∈ (feetY + MAX_STEP_UP, feetY + PLAYER_HEIGHT)`) khi không đứng trên cầu thang/bậc thềm — tự trượt dọc mép bục và phát hoạt ảnh `bump_wall` (vẫn cho phép bấm `Space` nhảy lên bục).
  - `web/src/streetController.test.ts`: bổ sung kiểm chứng chặn xuyên bục D3 `1.19m` + `bump_wall`, đi thông tầng 1 `D3 → D3-5`, và tường phòng tầng 1 phía Đông `D3-5` chặn đi xuyên sang hướng TĐN.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`. Người dùng yêu cầu trong conversation này luôn tự động commit bằng commit message tiếng Việt sau mỗi tác vụ.

## [2026-12-03 08:10] Xếp đều phòng học hình chữ nhật, hành lang thông thẳng sau tháp thang, khoét lỗ sàn cầu thang & xây tường che kín 5 buồng thang cụm D
- **Yêu cầu / Nguyên nhân**: Người dùng gửi ảnh chụp góc ĐB nhà D3 chỉ ra 3 lỗi cần khắc phục: (1) một số phòng học theo viền OSM bị nhô ra ăn mất hành lang (ví dụ ngay sau tháp thang ĐB D3 — chỗ gạch đỏ); (2) bản sàn các tầng chưa khoét lỗ mở cho cầu thang lên tầng; (3) cầu thang bộ đang để hở hoàn toàn bên ngoài, cần xây tường che kín (có cửa sổ buồng thang & mở cửa đi vào từ hành lang).
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`WalkablePoly.holes`, `computeDClusterPlan`, `polygonShapeWithHoles`, `addEnclosedSwitchbackStairwell`, `classifyDEdgeRole`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`):
    - **Phòng học chữ nhật thẳng đều (`computeDClusterPlan`)**: thay phần giật lùi theo viền lồi lõm OSM bằng các khối phòng học hình chữ nhật chuẩn cho `D3` (tách 2 khối Tây/Đông chừa hành lang nối Bắc–Nam `2.5m` thông thẳng sang `D3-5`, giữ sảnh rỗng tầng 1 ở giữa), `D3-5` (1 khối chữ nhật tầng 2–5, hành lang Tây thẳng `2.5m`), `D5` (1 khối chữ nhật, hành lang Bắc thẳng `2.2m`) và `D9` (2 khối chữ nhật xoay chuẩn trục tòa nhà, hành lang Bắc thẳng + hành lang nhánh Đông nối 2 buồng thang). Không còn phòng nào nhô ra chặn hành lang.
    - **Khoét lỗ bản sàn cầu thang (`polygonShapeWithHoles` + `WalkablePoly.holes`)**: đục lỗ chữ nhật đúng vị trí vế thang + chiếu nghỉ trên mọi bản sàn tầng 2–5 (giữ đặc chiếu tới cửa ra vào từng tầng) để cả hình học 3D lẫn vật lý leo thang không bị đụng trần bản sàn.
    - **Xây tường che kín 5 buồng thang (`addEnclosedSwitchbackStairwell`)**: dựng tường bê tông trắng kín 3 mặt ngoài kèm ô cửa sổ kính buồng thang có đố trắng + tường chắn phía hành lang dọc khoang lỗ mở + chừa cửa ra vào rộng `2.1–2.35m` thông thẳng ra hành lang trên từng tầng, bỏ lan can đỏ hở bao ngoài tháp thang.
  - `web/src/streetWorld.ts` (`IndexedWorldPoly.holes`, `sampleSupport`): bỏ qua bản sàn phẳng tại vùng lỗ khoét cầu thang để nhân vật leo liền mạch qua lỗ mở tầng trên.
  - `web/src/streetController.test.ts`: bổ sung test kiểm chứng lỗ khoét sàn tầng 2–5 trên cả `D3`, `D3-5`, `D5`, `D9`, hành lang Bắc D3 thông suốt sau tháp thang ĐB không va tường, và đi qua cửa mở vào buồng thang kín có tường ngoài chặn.
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (28/28).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`. Khi đi ở Chế độ đường phố có thể đi thẳng hành lang Bắc D3 từ Tây sang Đông (ngay phía sau tháp thang ĐB), rẽ vào cửa buồng thang leo xuyên lỗ sàn lên tầng 2–5 và đi thông sang D3-5 → D5.

## [2026-12-03 00:34] Chế độ đường phố góc nhìn thứ 3 (nhân vật đỏ HUST, WASD + Chuột, leo bậc/cầu thang nhiều tầng, Space nhảy, Shift ngồi ghế đá/bậc thềm, va chạm tường & SUMO)
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu triển khai kế hoạch `/plan` bổ sung nút hình người mở **Chế độ đường phố** điều khiển 1 nhân vật màu đỏ cố định khởi tạo bên trái cổng Trần Đại Nghĩa, góc nhìn thứ 3 kết hợp chuột + WASD (hoạt động cả khi SUMO chạy hoặc dừng), đầy đủ animation di chuyển/chạy/leo thang/nhảy/ngồi ghế đá & bậc thềm/va chạm tường & phương tiện SUMO.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`BuildingNavData`, `WalkablePoly`, `StairRamp`, `WallSegment`, `CylinderCollider`, `SeatSpot`, `addMultiFloorSwitchbackStairwell`, `addOuterFacadeByRole`, `addWrapAround3SideSteps`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`, `buildBuildingsLayer`): xuất dữ liệu điều hướng 3D nhiều tầng (`navData`: sàn hành lang tầng 1–5, 5 tháp cầu thang zic-zac nối liền chiếu nghỉ không khe hở, bậc thềm 3 phía D3 & góc ĐB, cột tròn, tường, lan can đỏ và điểm ngồi bậc thềm).
  - `web/src/streetWorld.ts` *(file mới)*: `computeTdnLeftSpawn` (vỉa hè bên trái cổng TĐN hướng Tây vào Đường đôi), `StreetWorld` với spatial hash grid `16m`, truy vấn cao độ sàn/vỉa hè/bậc thang/cầu thang/hành lang nhiều tầng (`sampleSupport`), trượt tường 3 vòng lặp (`resolveStaticCollisions`), va chạm động người đi bộ/xe máy/ô tô SUMO (`resolveDynamicCollisions`), tìm ghế đá & bậc thềm gần nhất (`findNearestSeat`), và spring-arm tránh xuyên tường cho camera (`resolveCameraDistance`).
  - `web/src/streetPlayerModel.ts` *(file mới)*: `StreetPlayerAvatar` — nhân vật sinh viên ĐHBK áo đỏ khớp phân cấp + bóng tiếp đất động + hệ thống hoạt ảnh chuyển tiếp mượt (`idle`, `walk`, `run`, `climb`, `jump_up`, `airborne`, `land`, `sit_bench`, `sit_step`, `bump_wall`, `bump_agent`).
  - `web/src/streetController.ts` *(file mới)*: `StreetController` — máy trạng thái điều khiển góc nhìn thứ 3 (Pointer Lock xoay 360° + kéo chuột fallback + cuộn zoom `2.2–7.5m`), `WASD`/phím mũi tên theo hướng camera, `F`/`Alt` chạy nhanh, `Space` nhảy (có coyote time + jump buffer + trọng lực + trần hành lang), `Shift` ngồi/đứng ghế đá & bậc thềm, `R` về cổng TĐN, `Esc` thả chuột/thoát.
  - `web/src/camera.ts` (`MapCameraController.setEnabled`, `getPose`): thêm cơ chế bật/tắt điều khiển camera bản đồ và lưu/khôi phục góc nhìn khi vào/thoát Chế độ đường phố.
  - `web/src/scene.ts` (`TrafficScene.setStreetMode`, `isStreetMode`, `resetStreetPlayer`, `load`, `drawTraffic`, `render`, `dispose`): tích hợp `StreetWorld` + `StreetController`, truyền `lastAgentPoses` từ SUMO theo từng khung hình, đổi `fov=54 / near=0.15` khi ở chế độ đường phố và đồng bộ la bàn.
  - `web/src/main.ts`, `web/src/style.css`: thêm nút biểu tượng hình người **"Đường phố"** (`#street-mode`) trên `.map-tools` và thanh HUD gọn (tên tầng/khu vực, gợi ý khóa chuột, nút về cổng/thoát, toast va chạm, prompt `[Shift]` ngồi/đứng, thanh phím tắt).
  - `web/src/streetController.test.ts` *(file mới)*: 6 bài kiểm thử tự động trên dữ liệu thật `web/public/map.json` (spawn cổng TĐN, WASD+Space, leo bậc D3 & cầu thang zic-zac lên tầng 2+, va chạm/trượt tường, va chạm SUMO, Shift ngồi/đứng ghế đá & bậc thềm).
- **Kiểm chứng**:
  - `node --test web/src/streetController.test.ts web/src/buildings.test.ts web/src/camera.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (27/27).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Chế độ đường phố chạy độc lập hoàn toàn với trạng thái SUMO (dừng/chạy đều điều khiển được). Bấm `Esc` lần 1 để thả chuột (thao tác sidebar SUMO), bấm `Esc` lần 2 hoặc nút `Thoát` / `Đường phố` để về góc nhìn bản đồ cũ.

## [2026-12-02 23:52] Bố trí chuẩn xác hành lang (nét đỏ), 5 tháp cầu thang lên tầng (vùng vàng) & mặt tường cửa sổ phẳng cho D3, D3-5, D5, D7, D9
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 2 sơ đồ mặt bằng nhìn từ trên xuống đánh dấu đỏ (hành lang hở có thể đi được kèm lan can đỏ), vàng (cầu thang lên các tầng), và yêu cầu các mặt còn lại không có hành lang & lan can mà chỉ là tường phẳng có cửa sổ phòng học.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`classifyDEdgeRole`, `insetPolygonSelectiveXY`, `computeSelectiveInsets`, `addMultiFloorSwitchbackStairwell`, `addOuterFacadeByRole`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`, L189-L1270):
    - **Phân vai chọn lọc từng cạnh (`classifyDEdgeRole` + `insetPolygonSelectiveXY`)**:
      - **`corridor` (nét đỏ — giật lùi `1.85m`)**: hành lang hở đi được + cột trắng độc lập + lan can đỏ + cửa kính thụt sâu trên đúng các mặt: Bắc của `D3` (kèm góc lõm ĐB & TB), Tây (sân trong) của `D3-5` nối thông `D3 ↔ D5`, Bắc (sân trong) của `D5`, Tây Bắc (sân trong) của `D7`, và Bắc (hướng hồ/sân trong) của `D9`.
      - **`stair` (vùng vàng — giật lùi `2.6m`)**: dựng đủ **5 tháp cầu thang 3D lên các tầng** (`addMultiFloorSwitchbackStairwell`: vế thang zic-zac bê tông 7 bậc + chiếu nghỉ giữa tầng + tay vịn đỏ + tum cầu thang trên mái) tại đúng 5 vị trí đánh dấu vàng: **D3 Đông Bắc**, **D3-5 Đông Nam**, **D5 Tây Bắc**, **D9 Tây Bắc** và **D9 Đông Nam**.
      - **`wall` (các mặt còn lại — giật lùi `0.0m`)**: tường phẳng khít mép ngoài, **không có hành lang và không có lan can đỏ**, chỉ có dải sàn/cột trắng nhẹ và hệ cửa sổ kính sáng khung trắng của phòng học.
  - `web/src/buildings.test.ts`: Bổ sung kiểm chứng `D5` chỉ có lan can đỏ ở hành lang mặt Bắc và không có lan can ở mặt Nam phòng học.
- **Kiểm chứng**:
  - `node --test web/src/buildings.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-02 23:30] Hành lang 3D sâu thật 1.75m cho D3/D5/D7/D9, bậc thang 3 phía giữa D3 + bậc góc ĐB, phủ kín lan can đỏ, bỏ lan can sau D3-5 & bỏ xe tĩnh nhà xe
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh chụp màn hình 3D với 6 yêu cầu cụ thể: (1) bậc thang 2 đầu sảnh giữa D3 phải bước xuống ở cả 3 phía; (2) phủ đủ lan can đỏ các đoạn tường ngắn đang bị thiếu trên D3, D5 (và góc Đông Bắc D3 ở ảnh 3); (3) thêm bậc thang tầng 1 đi vào góc Đông Bắc nhà D3; (4) bỏ lan can đỏ ở mặt sau (phía Đông hướng ra nhà xe) của D3-5; (5) nhà xe chỉ dựng mái che, không đặt xe tĩnh; (6) tạo hành lang 3D hở có chiều sâu thật cho các tòa D3, D5, D7, D9.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`simplifyCollinearXY`, `insetPolygonXY`, `addClassroomCoreWindows`, `addOuterCorridorColumnsAndRailings`, `addWrapAround3SideSteps`, `findD3NECornerPocket`, `buildDCorridorBuilding`, `buildD35HollowGroundBuilding`, L112-L960):
    - **Hành lang 3D thật cho `D3`, `D5`, `D7`, `D9`**: giật lùi khối phòng học lõi vào trong `1.75m` (`insetPolygonXY`), đúc các bản sàn hành lang trắng nhô ra ở từng tầng + mái, dựng hàng cột đứng trắng & lan can đỏ độc lập dọc mép ngoài hành lang, cửa kính khung trắng đặt trên vách phòng học thụt sâu bên trong.
    - **Phủ kín lan can đỏ**: gộp các cạnh thẳng hàng (`simplifyCollinearXY`) và hạ ngưỡng `minEdgeLen` xuống `1.6m` giúp phủ đủ lan can đỏ cho toàn bộ các đoạn góc ngắn trước đây bị bỏ trống trên D3, D5, D7, D9 (gồm cả vị trí gạch đỏ ảnh 1 và ảnh 3).
    - **Bậc thang 3 phía giữa D3 + bậc góc ĐB D3**: nâng cấp bậc thang sảnh giữa D3 cả mặt Bắc (có mái đua) và mặt Nam (không mái đua) thành bậc bao quanh 3 phía (`addWrapAround3SideSteps`), bỏ lan can chắn 2 bên bậc; bổ sung cụm 5 bậc thang tầng 1 tại góc lõm Đông Bắc D3 (`findD3NECornerPocket`) mở lối vào hành lang tầng 1.
    - **`D3-5`**: chỉ giữ lan can đỏ mặt Tây (hướng sân trong), bỏ hoàn toàn lan can đỏ mặt Đông phía nhà xe (`skipRailings: (nx) => nx > -0.5`) và xóa toàn bộ xe máy tĩnh dưới tầng 1 rỗng.
  - `web/src/campusStructures.ts` (`buildParkingCanopyGate`, L555-L606): Xóa toàn bộ các hàng xe máy tĩnh dưới 4 dãy mái tôn Nhà xe D3–D5, chỉ giữ mái tôn che nắng mưa, hệ cột/kèo thép và sảnh soát vé.
  - `web/src/buildings.test.ts`: Bổ sung kiểm chứng D3-5 không có lan can đỏ ở mặt Đông (hướng nhà xe) và giữ nguyên lan can mặt Tây (hướng sân trong).
- **Kiểm chứng**:
  - `node --test web/src/buildings.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại trình duyệt để tải bundle mới từ `web/dist/`.

## [2026-12-02 23:02] Làm sáng hành lang/cửa kính trắng cụm nhà D, mở thông sảnh giữa D3 ra sau có bậc thang & thêm cầu thang 2 đầu tầng 1 rỗng D3-5
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh chụp màn hình 3D nhận xét: (1) bên trong hành lang và kính các tầng nhà D đang quá tối, thực tế là tường sáng, cửa khung trắng kính trong sáng màu; (2) chính giữa tầng 1 nhà D3 không có phòng mà thông rỗng thẳng ra sân sau, phía sau có bậc thang tương tự phía trước nhưng không có mái bê tông nhô ra; (3) hai đầu tầng 1 rỗng nhà D3-5 là các bậc cầu thang hở dẫn lên D3 và D5 chứ không bịt tường kín.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`clipRingByX`, `addDClusterFacadeDetails`, `buildD3HollowCenterBuilding`, `buildD35HollowGroundBuilding`, `buildBuildingsLayer`, L183-L1150):
    - Đổi tường hành lang sang trắng xám sáng (`0xe6ecf2`, có nhẹ `emissive`), kính cửa sổ/cửa đi sang kính trong suốt xanh sáng (`0xdaf0fc`, `transparent: true`, `opacity: 0.68`) kèm đầy đủ khung nhôm & đố chia ô màu trắng tinh (`hustWhiteMass` sáng hơn với `0xffffff` + nhẹ `emissive`).
    - **`D3`** (`buildD3HollowCenterBuilding` + `clipRingByX`): cắt đôi mặt bằng tầng 1 để chừa hành lang sảnh **thông rỗng rộng `9.6m` xuyên thẳng từ mặt Bắc ra sân trong phía Nam** (sàn hiên nâng cao liên tục, cột & dầm trắng bên trong, cửa kính hai bên tường sảnh); mặt Bắc giữ 5 bậc thang + mái đua bê tông trắng + 2 cột tròn lớn; mặt Nam có **5 bậc thang đá + lan can đỏ tương tự nhưng không có mái bê tông đua phía trên**.
    - **`D3-5`** (`buildD35HollowGroundBuilding`): bỏ hoàn toàn 2 khối tường kín ở đầu Bắc & Nam tầng 1; thay bằng **2 hệ bậc cầu thang 5 bậc + chiếu nghỉ rộng hở** dẫn thẳng lên D3 (đầu Bắc) và D5 (đầu Nam) kèm cột trụ tròn trắng, tay vịn đỏ và khu đỗ xe máy ở chính giữa.
  - `web/src/buildings.test.ts`: Bổ sung kiểm chứng kính trong sáng màu, raycast xuyên sảnh giữa D3 từ Bắc sang Nam, không có mái đua phía Nam D3, và 2 đầu cầu thang D3-5 thông thoáng.
- **Kiểm chứng**:
  - `node --test web/src/buildings.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-02 22:52] Kiến trúc chi tiết cụm giảng đường D3, D5, D3-5, D7, D9 (khung trắng + lan can đỏ, D3-5 tầng 1 rỗng để xe, D3 sảnh bậc thang nhô ra)
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh thực tế khu nhà D ĐHBK yêu cầu: (1) chính giữa tầng 1 nhà D3-5 làm rỗng để xe máy; (2) chính giữa mặt Bắc nhà D3 có sảnh mái đua + bậc thang nhô ra; (3) dựng chi tiết mặt đứng các tầng cho D3, D5, D3-5, D7, D9 theo phong cách khung bê tông trắng, hành lang hở và lan can thép màu đỏ đặc trưng Bách khoa.
- **Files & Vùng đã sửa**:
  - `web/src/buildings.ts` (`addDClusterFacadeDetails`, `addD3CenterProtrudingPorch`, `buildD35HollowGroundBuilding`, `findD3NorthPorchAnchor`, `buildBuildingsLayer`, L95-L1030):
    - Thêm kiến trúc mặt đứng cụm nhà D (`D3`, `D5`, `D3-5`, `D7`, `D9`): bản sàn trắng nổi, hàng cột đứng trắng nhịp `4.4m`, hành lang hở tối chiều sâu, dải cửa kính phòng học bên trong, tường chắn mái trắng và hệ **lan can thép sơn đỏ (`0xb92b2b`)** đầy đủ tay vịn + thanh ngang + trụ đứng trên từng ô hành lang.
    - **`D3-5`** (`buildD35HollowGroundBuilding`): nâng khối đặc lên từ tầng 2–5 (`Y = BASE_Y + 3.6m`), giữ 2 lõi thang đầu Bắc/Nam nối D3–D5 và để **trống thông suốt toàn bộ tầng 1 chính giữa** với nền gạch kem, hệ 15 cột trụ tròn trắng + dầm trần trắng và 4 hàng xe máy sinh viên đỗ phía dưới.
    - **`D3`** (`addD3CenterProtrudingPorch`): dựng sảnh hiên nhô ra chính giữa mặt Bắc (`x ≈ 390`, lọt gọn giữa 2 ghế đá `384` & `396`), gồm 5 bậc thang đá rộng nhô ra, sàn hiên cao, mái đua phẳng trắng dày đỡ bởi 2 cột trụ tròn trắng lớn, cửa kính sảnh chính và lan can đỏ hai bên.
  - `web/src/buildings.test.ts` (L87-L173): Bổ sung test kiểm chứng lan can đỏ cụm nhà D, raycast sảnh nhô ra nhà D3, và raycast ngang xuyên qua tầng 1 rỗng nhà D3-5 (tầng 1 rỗng trả `null`, tầng 3 trúng `D3-5`).
- **Kiểm chứng**:
  - `node --test web/src/buildings.test.ts web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` trên trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-02 22:38] Đèn giao thông 2 cần vươn vuông góc 90°, chắn giữa Đường đôi sơn trắng + 2 biển báo, Nhà xe D3–D5 & mái tôn chắn
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh góp ý trực tiếp: (1) mỗi cột đèn xe ở 2 góc phải có 2 đèn ngang quay về 2 hướng vuông góc (thêm nhánh cần vươn thứ 2 vuông góc theo nét đỏ vẽ trên ảnh); (2) sửa dải phân cách giữa Đường đôi Bách khoa theo ảnh thực tế (bó vỉa sơn trắng thấp, mũi thoáng có biển Cấm đi ngược chiều + biển chỉ dẫn xanh 2 chân); (3) dựng lại Nhà để xe D3–D5 theo ảnh thực tế kèm các dãy mái tôn chắn nắng mưa phía sau.
- **Files & Vùng đã sửa**:
  - `web/src/trafficLights.ts` (`pairCornerVehiclePoles`, `appendCantileverArm`, `appendCornerVehiclePole`, `TrafficLightLayer`, L18-L590): Ghép 4 nhánh xe vào 2 cột góc đối diện dạng chữ L (2 cần vươn vuông góc 90°/cột, mỗi cần gắn 1 bộ đèn ngang 3 màu đồng bộ đúng pha SUMO riêng từng hướng: ĐN = hướng Bắc TĐN + hướng Đông Cổng TĐN; TB = hướng Nam TĐN + hướng Tây KTX); giữ nguyên 8 cột đèn đi bộ.
  - `web/src/streetscape.ts` (`MEDIAN_DEPTH`, `buildRaisedMediansGroup`, L12-L545): Hạ chiều cao bó vỉa dải phân cách về `0.24m` (`MEDIAN_TOP_Y=0.32m`) sơn trắng tinh (`0xf4f7fa`/`0xe8edf2`/`0xf8fafc`), chừa thoáng `6.8m` đầu mũi Đông cho 2 biển báo, cắt tỉa bụi cây thấp gọn, giãn khoảng cách cây bóng mát và bổ sung hàng cột đèn công viên 2 cầu dọc trục giữa.
  - `web/src/campusStructures.ts` (`createParkingFasciaMaterial`, `createCorrugatedRoofMaterial`, `createMedianDirectionSignMaterial`, `buildParkingCanopyGate`, `buildTranDaiNghiaGate`, L273-L1088):
    - Đầu mũi Đông dải phân cách Cổng TĐN: hạ cao độ mặt trên khớp `0.32m`, đặt biển tròn đỏ Cấm đi ngược chiều bên trái (`+Z`) và biển chỉ dẫn nền xanh chữ trắng 2 chân (`LỐI ĐI DÀNH CHO XE MÁY`) bên phải (`-Z`).
    - Nhà xe D3–D5 (`gate-hust-d3-parking`): dựng sảnh soát vé mái tôn sóng xanh đậm dốc, mặt tiền biển đỏ `ĐIỂM TRÔNG GIỮ XE D3 - D5 (P)` với 3 trụ tròn, bốt bảo vệ xanh ngọc, đảo phân làn + máy quẹt thẻ; bổ sung 4 dãy mái tôn sóng mạ kẽm (`Bay A–D`, kiểm chứng 100% nằm gọn trong `parking[87]`) có khung kèo thép và các dãy xe máy đỗ bên dưới.
  - `web/src/trafficLights.test.ts` & `web/src/campusStructures.test.ts`: Cập nhật unit test xác nhận 2 cần vuông góc 90° (dot product ≈ 0), pha độc lập cả 4 hướng xe + 8 đèn đi bộ, và cấu trúc nhà xe D3–D5.
- **Kiểm chứng**:
  - `node --test web/src/trafficLights.test.ts web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (12/12).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại trình duyệt để nạp bundle mới từ `web/dist/`.

## [2026-12-02 22:11] Sửa cột đèn giao thông 3D theo ảnh thực tế (2 cột liền cần vươn × 2 đèn ngang + 8 đèn người đi bộ)
- **Yêu cầu / Nguyên nhân**: Người dùng gửi 3 ảnh thực tế ngã tư Cổng Trần Đại Nghĩa ĐHBK, yêu cầu sửa hệ thống đèn giao thông 3D thành: 2 cột đèn giao thông dạng liền cho xe ở 2 góc đối diện (mỗi cột gắn 2 bộ đèn ngang 3 màu) và 8 cột đèn cho người đi bộ (đèn dọc 2 màu Đỏ/Xanh) đặt tại 2 đầu của 4 vạch sang đường.
- **Files & Vùng đã sửa**:
  - `web/src/trafficLights.ts` (`selectPrimaryVehicleHeads`, `appendVehicleHead`, `appendPedHead`, `TrafficLightLayer`, L1-L547):
    - Nâng `BASE_Y` lên `0.38m` khớp mặt vỉa hè 3D; đổi màu cột thép mạ kẽm sang bạc xám sáng (`0x9aa4ae`).
    - Thêm `selectPrimaryVehicleHeads` chọn đúng 2 cột góc đối diện trục Trần Đại Nghĩa (góc ĐN hướng Bắc trước Highlands Coffee & góc TB hướng Nam cạnh hàng rào ĐHBK).
    - Nâng cấp `appendVehicleHead` thành cột cần vươn dạng liền (thân cột côn `6.0m`, cần vươn ngang dài `5.2–5.8m` vươn qua mặt đường, thanh giằng góc), gắn 2 bộ đèn ngang 3 màu song song dọc cần vươn (cùng đồng bộ trạng thái SUMO).
    - Thêm `appendPedHead` & `PedLensBinding` dựng đủ 8 cột đèn người đi bộ độc lập (`2.62m`, đế vuông bắt xuống bó vỉa, hộp đèn đen dọc 2 mắt Đỏ trên / Xanh dưới có chao che nắng) hướng thẳng qua từng vạch sang đường và đồng bộ trực tiếp pha đi bộ SUMO (`resolvePedAspect`).
  - `web/src/trafficLights.test.ts` (L1-L252): Cập nhật & bổ sung unit test cho `selectPrimaryVehicleHeads`, kiểm chứng 2 cột xe × 2 đèn ngang (12 mắt) + 8 cột đi bộ × 2 mắt dọc (16 mắt) = 28 mắt đèn và chuyển màu trực tiếp theo chuỗi trạng thái SUMO.
- **Kiểm chứng**:
  - `node --test web/src/trafficLights.test.ts` → PASS (6/6).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Không thay đổi `map.json` hay `tests/test_network.py` (vẫn giữ nguyên 4 `vehicleHeads` & 8 `pedHeads` trong dữ liệu mạng); chỉ thay đổi tầng dựng hình 3D trong `web/src/trafficLights.ts`.

## [2026-12-02 13:05] Nâng cấp dải phân cách trồng cây xanh, thêm chi tiết vỉa hè & bỏ mũi tên/vạch dừng đèn trong trường
- **Yêu cầu / Nguyên nhân**: (1) Bồn tròn màu nâu + 6 bụi nhỏ ở đầu dải phân cách Đường đôi Bách khoa nhìn thô và dải phân cách xanh trống trơn không có cây; (2) vỉa hè đơn điệu thiếu chi tiết; (3) xóa bỏ mũi tên chỉ hướng và vạch dừng đèn giao thông nằm bên trong khuôn viên trường.
- **Files & Vùng đã sửa**:
  - `web/src/streetscape.ts` *(file mới)*: `createSidewalkMaterials` (texture gạch lát vỉa hè terrazzo 50×50cm & bó vỉa bê tông), `buildRaisedMediansGroup` (viền đá bó vỉa nổi quanh 3 dải phân cách, thảm cỏ có vân, hàng cây bóng mát tán đa lớp + bồn đất, bụi cây cảnh & hoa trang trí), `buildSidewalkDetailsGroup` (bồn gốc cây viền đá cho cây trên vỉa hè, đèn chiếu sáng vỉa hè cần vươn, thùng rác công cộng).
  - `web/src/streetscape.test.ts` *(file mới)*: Unit test cho vật liệu vỉa hè, dải phân cách trồng cây và chi tiết vỉa hè.
  - `web/src/campusStructures.ts` (`buildTranDaiNghiaGate`, L672-L695): Xóa bỏ bồn tròn nâu lồi ra ở đầu dải phân cách, giữ biển báo Cấm đi ngược chiều gắn gọn lên đỉnh dải phân cách (`Y=0.54m`).
  - `web/src/scene.ts` (`TrafficScene.load`, L253-L355): Tích hợp `createSidewalkMaterials`, `buildRaisedMediansGroup`, `buildSidewalkDetailsGroup` và nâng chân cây vỉa hè lên đúng cao độ mặt vỉa hè (`Y=0.38m`).
  - `scripts/build_network.py` (`_build_road_markings`, L3067-L3265 & `export_map`, L3482-L3705): Truyền `campus_interior` (ĐHBK `1189683385` + ĐHXD `217338578`), bỏ nhánh `:283127795_c2` và lọc toàn bộ `stop_line` + `arrows` bên trong khuôn viên trường; xuất lại `web/public/map.json` & `web/dist/map.json` (`roadMarkingLines=286`, `roadMarkingArrows=50`, 0 vạch dừng & 0 mũi tên trong trường).
- **Kiểm chứng**:
  - `python scripts/script.py` (xuất `map.json` + kiểm tra 0 `stop_line` & 0 `arrows` trong ĐHBK/ĐHXD) → PASS.
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `node --experimental-strip-types --test web/src/streetscape.test.ts web/src/campusStructures.test.ts` → PASS (6/6).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
  - `graphify update .` → PASS (860 nodes, 2193 edges).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải `map.json` và bundle mới.

## [2026-12-01 13:36] Nâng rõ khối 3D vỉa hè & dải phân cách có thành bó vỉa tối màu, bỏ Highlands Coffee
- **Yêu cầu / Nguyên nhân**: (1) Vỉa hè (`0,16m`) và dải phân cách (`0,18m`) đồng màu với mặt trên nên nhìn từ xa vẫn phẳng lì; (2) người dùng yêu cầu bỏ mô hình Highlands Coffee để giữ nguyên khối nhà gốc.
- **Files & Vùng đã sửa**:
  - `web/src/scene.ts` (extrude vỉa hè cao `0,30m` tới `Y=0,38m` và 3 dải phân cách cao `0,44m` tới `Y=0,52m` dùng 2 vật liệu tách mặt trên sáng & thành đứng bó vỉa tối `#6b7582`/`#737e8c` để nổi khối 3D rõ rệt kể cả khi ẩn khối nhà)
  - `web/src/buildings.ts` (xóa hoàn toàn `createHighlandsSignMaterial` & `buildHighlandsCoffee`, nâng `BASE_Y=0.34`)
  - `web/src/campusStructures.ts` (nâng chân hàng rào `GROUND_Y=0.34`, giữ chân cổng `GATE_BASE_Y=0.12`, nâng đầu bo tròn dải phân cách TĐN khớp `0,44m`)
  - `web/src/chaosTraffic.ts`, `web/src/agentModels.ts` (đồng bộ cao độ bước lên `0,38m` vỉa hè / `0,53m` dải phân cách và vòng cung nhấc chân `0,12m`).
- **Kiểm chứng**:
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts web/src/buildings.test.ts web/src/chaosTraffic.test.ts web/src/agentModels.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173`.

## [2026-12-01 13:08] Nâng cao vỉa hè & dải phân cách 3D, hoạt ảnh bước lên, căn chỉnh Cổng Parabol, sửa Highlands Coffee, bỏ rào/cổng KTX & thêm cổng nhà xe D3–D5
- **Yêu cầu / Nguyên nhân**: Theo 7 ảnh đối chiếu của người dùng: (1) xóa khoảng trắng thừa trước Cổng TĐN; (2) căn giữa lại Cổng Parabol + làm cổng xếp dạng kéo rõ nét; (3) nâng cao 3D vỉa hè và 3 dải phân cách giữa Đường đôi Bách khoa kèm hoạt ảnh người đi bộ bước lên thay vì xuyên qua; (4) bỏ toàn bộ cổng và hàng rào khu KTX; (5) giữ nguyên khối nhà cao 10,8m phía sau Highlands Coffee và bổ sung sân ngoài trời với ô đỏ + bàn ghế gỗ; (6) thêm cổng mái che mở thoáng cho nhà xe đầu D3–D5 không cản xe máy.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`_build_university_gates` căn Cổng Parabol về `(39.8, 611.96)`, bỏ 3 cổng KTX, thêm `gate-hust-d3-parking`; `_build_campus_fences` bỏ 3 khối `ktx_iron`; `export_map` lấp khoảng hở `x=449.2..453.2` trước Cổng TĐN và xuất 3 đảo `raisedMedians`)
  - `web/src/types.ts` (thêm `'parking_canopy'` và `MapData.raisedMedians`)
  - `web/src/campusStructures.ts` (nâng cấp `buildAccordionGate` dạng lưới chéo chữ X cho Cổng Parabol; thêm `buildParkingCanopyGate` cho nhà xe D3–D5)
  - `web/src/buildings.ts` (`buildHighlandsCoffee` giữ nguyên khối nhà 10,8m sẵn có, bọc tầng 1 gỗ sọc dọc + kính + chữ `HIGHLANDS COFFEE`, thêm sân ngoài trời có 4 bộ ô đỏ + bàn ghế gỗ + chậu cây)
  - `web/src/scene.ts`, `web/src/chaosTraffic.ts`, `web/src/agentModels.ts` (extrude 3D vỉa hè cao `0.24m` & 3 dải phân cách cao `0.265m`; thêm `MEDIAN_BIT`/`getPedestrianGroundY` và hoạt ảnh bước lên vỉa hè/dải phân cách trong `AgentRenderer`)
  - Tái xuất `web/public/map.json`, `web/dist/map.json` và build `web/dist/*`.
- **Kiểm chứng**:
  - `python scripts/script.py` (`export_map`) → PASS (`raisedMedians: 3`, `fences: 28` không còn KTX, `gates: 7`).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts web/src/buildings.test.ts web/src/chaosTraffic.test.ts web/src/agentModels.test.ts` → PASS (14/14).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` tại `http://127.0.0.1:5173` để tải bản mới.

## [2026-12-01 12:42] Nối liền hàng rào HUST, bỏ đường dư ngoài rào, thu ngắn dải phân cách TĐN, chuẩn hóa 2 cổng ĐCV & dựng Highlands Coffee
- **Yêu cầu / Nguyên nhân**: Theo ảnh chụp thực tế và chú thích của người dùng: (1) nối liền hoàn toàn hàng rào ĐH Bách khoa, chỉ mở tại 4 cổng chính (Parabol, TĐN, 2 cổng ĐCV) và xóa dải đường phụ dư nằm ngoài hàng rào; (2) thu ngắn dải đất giữa Đường đôi Bách khoa ngay sau Cổng TĐN để thông mặt đường và đặt biển cấm đi ngược chiều ở chính giữa đầu dải đất đó; (3) dựng lại Cổng Parabol theo ảnh thật (vòm bê tông trắng đơn + 2 mái hiên phẳng + cổng xếp) dùng cho cả Cổng Parabol Giải Phóng và Cổng thứ 2 Đại Cồ Việt, còn Cổng số 1 Đại Cồ Việt đặt biển đá chẻ bên cạnh cổng + nhà bảo vệ trắng; (4) bổ sung quán Highlands Coffee đối diện Cổng TĐN.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`_build_university_gates` đổi `gate-hust-dcv-c7` sang `parabol`; `_build_campus_fences` tách `hust_main_blocked` chỉ mở đúng 4 cổng chính; `export_map` bổ sung `tdn_crossover` thu ngắn dải phân cách sau Cổng TĐN và cắt `campusPaths` gọn trong `hust_campus`)
  - `web/src/campusStructures.ts` (`buildAccordionGate`, `buildParabolGate`, `buildHustMainGate`, `buildTranDaiNghiaGate` chuyển biển cấm đi ngược chiều ra chính giữa đầu bo tròn dải phân cách `x=-10.8`)
  - `web/src/buildings.ts` (`createHighlandsSignMaterial`, `buildHighlandsCoffee` dựng quán Highlands Coffee 1 tầng nâu gỗ + kính + biển hiệu trắng `HIGHLANDS COFFEE` + logo tròn đỏ + cây xanh ngay trên footprint thực tế)
  - Tái xuất `web/public/map.json`, `web/dist/map.json` và build `web/dist/*`.
- **Thay đổi chính**:
  - Toàn bộ chu vi ĐH Bách khoa dài 1.498 m nay nối liền thành **5 đoạn liên tục** (709m, 338m, 250m, 117m, 84m), chỉ mở tại 4 cổng chính; xóa sạch đường phụ dư ngoài hàng rào.
  - Mở mặt đường băng qua dài ~8 m ngay sau Cổng Trần Đại Nghĩa, bo tròn đầu dải phân cách và đặt biển cấm đi ngược chiều ở chính giữa.
  - Chuẩn hóa Cổng Parabol (Giải Phóng & C7–C9 ĐCV), Cổng số 1 ĐCV (biển đá bên cạnh + nhà bảo vệ) và dựng quán **Highlands Coffee** đối diện ngã tư Cổng Trần Đại Nghĩa.
- **Kiểm chứng**:
  - `python scripts/script.py` (`export_map`) → PASS (5 đoạn hàng rào HUST liền mạch 1.498 m, 69 fences, 9 gates).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts web/src/buildings.test.ts` → PASS (4/4).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` để tải `map.json` và bundle mới.

## [2026-12-01 10:35] Dịch Cổng Trần Đại Nghĩa thẳng hàng hàng rào & mở 2 cổng phụ người đi bộ hai bên
- **Yêu cầu / Nguyên nhân**: Người dùng yêu cầu dịch Cổng Trần Đại Nghĩa ra phía ngoài (`+X` thẳng hàng với hàng rào sắt HUST), chỉ giữ 2 trụ đá chẻ hai bên làn xe và mở thêm 2 cổng phụ cho người đi bộ ở hai bên ngoài 2 trụ đá.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`_build_university_gates` dịch `gate-hust-tdn` `+4.1m` ra `x=448.79`, `span=17.0`; `_build_campus_fences` nới khoảng cắt `+3.4m` hai bên cổng TĐN)
  - `web/src/campusStructures.ts` (`buildTranDaiNghiaGate` bổ sung cánh cổng sắt đi bộ mở gập gọn sát mặt ngoài 2 trụ đá)
  - Tái xuất `web/public/map.json`, `web/dist/map.json` và build `web/dist/*`.
- **Thay đổi chính**: Bức tường đá chẻ trung tâm, 2 trụ đá chẻ hai bên (`y=597.57`, `y=614.57`) và hàng rào sắt HUST (`y<=594.2`, `y>=617.9`) nằm thẳng một trục tại `x≈449`, tạo 2 lối cổng phụ người đi bộ thông thoáng rộng ~3m hai bên.
- **Kiểm chứng**:
  - `python scripts/script.py` (`export_map`) → PASS (`fence-hust_iron-1189683385-21`: `y=617.9..734.8`, `fence-hust_iron-1189683385-22`: `y=541.4..594.2`).
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts` → PASS (3/3).
  - `npm --prefix web run build` → PASS.
- **Ảnh hưởng / Lưu ý cho phiên sau**: Nhấn `Ctrl + F5` để tải bản build mới.

## [2026-12-01 10:26] Tinh chỉnh Cổng Trần Đại Nghĩa theo ảnh thật, khôi phục hàng rào mặt phố & chuẩn hóa vạch kẻ đường
- **Yêu cầu / Nguyên nhân**: Đối chiếu ảnh chụp thực tế Cổng Trần Đại Nghĩa và ảnh màn hình 3D: (1) Cổng Trần Đại Nghĩa thật là bức tường đá chẻ màu kem kèm chữ nổi + bồn hoa cây xanh và 2 trụ đá chẻ hai bên (không có dầm ngang trên cao); (2) hàng rào HUST mặt Phố Trần Đại Nghĩa dài ~126m bị `sumo_surfaces.buffer(0.9)` (vỉa hè) cắt mất; (3) vạch kẻ đường còn dư `edge_line` sát bó vỉa, dùng `yellow_double` trên phố 2 làn và thiếu 4 vạch dừng tại ngã tư Trần Đại Nghĩa.
- **Files & Vùng đã sửa**:
  - `web/src/campusStructures.ts` (`createLimestoneWallMaterial`, `buildTranDaiNghiaGate`, `buildGatesGroup`)
  - `scripts/build_network.py` (`_build_road_markings`, `_build_university_gates`, `_build_campus_fences`, `export_map`)
  - Tái xuất `web/public/map.json`, `web/dist/map.json` và build `web/dist/*`.
- **Thay đổi chính**:
  - Dựng lại **Cổng Trần Đại Nghĩa** đúng theo ảnh thật: bức tường đá chẻ màu kem/vàng nhạt nằm trên đảo phân cách giữa, chữ nổi *"ĐẠI HỌC BÁCH KHOA HÀ NỘI / HANOI UNIVERSITY OF SCIENCE AND TECHNOLOGY"*, bồn bê tông trồng hàng cây bụi xanh rậm sát chân tường, 2 trụ đá chẻ vuông hai bên (bỏ dầm ngang), tủ barie đen có đèn cam và biển cấm đi ngược chiều phía sau.
  - Sửa `_build_campus_fences` chỉ cắt theo mặt đường xe chạy (`surf_map["road"]`), đường nội bộ, tòa nhà và cửa cổng (lùi vào trong ranh giới khuôn viên `0.25m`), khôi phục toàn bộ **120,4 m + 59,5 m** hàng rào sắt HUST chạy liền mạch dọc Phố Trần Đại Nghĩa hai bên cổng (tổng 77 đoạn hàng rào).
  - Chuẩn hóa vạch kẻ đường: bỏ `edge_line` sát bó vỉa, chuyển tim đường phố 2 làn sang vạch vàng đơn liền/đứt chuẩn QCVN 41:2019, bổ sung chính xác **4 vạch dừng trắng + 4 mũi tên chỉ hướng** trên nửa làn đi vào của cả 4 nhánh ngã tư `GS_283127795`.
- **Kiểm chứng**:
  - `python scripts/script.py` (`export_map`) → PASS (287 roadMarkingLines, 51 roadMarkingArrows, 77 fences, 9 gates; 4 stop lines tại `GS_283127795`; hàng rào HUST TĐN 120.4m + 59.5m).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts` → PASS (3/3).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Tải lại trình duyệt (`Ctrl + F5`) để nạp `map.json` và bundle mới.

## [2026-12-01 09:40] Bổ sung vạch kẻ đường QCVN 41:2019, hàng rào và cổng trường đại học 3D
- **Yêu cầu / Nguyên nhân**: Mặt đường 3D trước đây chỉ có 4 vạch đi bộ zebra tại ngã tư Trần Đại Nghĩa, chưa có vạch kẻ phân làn/tim đường/vạch dừng/mũi tên, chưa có hàng rào bao quanh khuôn viên đại học và chưa có kiến trúc cổng trường (ngoài vòm Parabol đơn giản).
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (`_offset_polyline`, `_trim_linestring`, `_extract_linestrings`, `_build_road_markings`, `_build_university_gates`, `_build_campus_fences` L2991-3352; `export_map` L3623-3645)
  - `web/src/types.ts` (bổ sung `RoadMarkingLine`, `RoadArrowSpec`, `RoadMarkingsData`, `FenceSpec`, `GateSpec`, cập nhật `MapData`)
  - `web/src/markings.ts` (`buildRoadMarkingsMesh` L165-380 — vẽ vạch vàng liền/đứt/đôi, vạch trắng đứt/liền, vạch mép, vạch dừng, mũi tên chỉ hướng)
  - `web/src/campusStructures.ts` *(tạo mới)* (`buildFencesMesh`, `buildGatesGroup` — hàng rào HUST/KTX/HUCE + rào dải phân cách; 9 cổng trường 3D kèm trụ cổng, biển tên tiếng Việt, bốt bảo vệ, barie nâng và cánh cổng mở)
  - `web/src/scene.ts` (`TrafficScene.load` nạp `buildRoadMarkingsMesh`, `buildFencesMesh`, `buildGatesGroup`)
  - `web/src/campusStructures.test.ts` *(tạo mới)* — kiểm thử vạch kẻ đường, hàng rào và cổng trường 3D
  - Tái xuất `web/public/map.json`, `web/dist/map.json` và build `web/dist/*`.
- **Thay đổi chính**:
  - Sinh **466 đoạn vạch kẻ đường** (49 vạch vàng liền, 37 vàng đứt, 39 vàng đôi, 104 trắng đứt, 16 trắng liền sát nút giao, 186 vạch mép đường, 35 vạch dừng) và **48 mũi tên chỉ hướng** trên toàn bộ 5 trục phố chính + hành lang nội bộ, tự động trừ vùng vạch đi bộ để không chồng nét.
  - Sinh **67 đoạn hàng rào** từ ranh giới thực tế trong OSM (ĐH Bách khoa, KTX Bách khoa, ĐH Xây dựng Hà Nội + 3 đoạn rào dải phân cách Đại Cồ Việt/Giải Phóng), tự động cắt mở tại toàn bộ đường, vỉa hè, tòa nhà và lối vào cổng trường.
  - Dựng **9 cổng trường 3D** theo đúng tọa độ node OSM: Cổng Parabol nâng cấp, Cổng Trần Đại Nghĩa (3 trụ + đảo bốt bảo vệ giữa + barie đôi + biển tên ĐHBK), Cổng số 1 & C7–C9 Đại Cồ Việt, 3 cổng KTX Bách khoa (TĐN–B1, TQB–B1, TQB Bắc), Cổng chính 55 Giải Phóng & Cổng Trần Đại Nghĩa ĐH Xây dựng Hà Nội (tông xanh cô-ban).
- **Kiểm chứng**:
  - `python scripts/script.py` (`export_map`) → PASS (466 roadMarkingLines, 48 roadMarkingArrows, 67 fences, 9 gates).
  - `python -m unittest discover -s tests -p "test_surfaces.py" -v` → PASS (7/7).
  - `node --experimental-strip-types --test web/src/campusStructures.test.ts` → PASS (3/3).
  - `npm --prefix web run build` → PASS (`tsc --noEmit && vite build`).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Người dùng cần F5 / tải lại trình duyệt (`127.0.0.1:5173` hoặc server `run.py --web`) để nạp `map.json` và bundle `web/dist/` mới.

## [2026-11-26 15:04] Tăng tốc độ hành trình & gia tốc cho ô tô và xe máy
- **Yêu cầu / Nguyên nhân**: Tốc độ xe máy & ô tô trước đây thấp (`maxSpeed` 8.8–13.2 m/s, đường nội bộ/KTX giới hạn 4.17–6.94 m/s) nên nhìn trên cảnh 3D gần chậm ngang người đi bộ.
- **Files & Vùng đã sửa**:
  - `scripts/build_network.py` (L230, L327, `_patch_plain_network` L542–575, `write_config` L1119–1170)
  - Tái tạo `sumo/pilot.net.xml`, `sumo/pilot.types.rou.xml`, `sumo/pilot.manifest.json`, `web/public/map.json`, `web/dist/map.json`.
- **Thay đổi chính**:
  - Nâng giới hạn tốc độ đường KTX/nhánh nội khu từ `4.17 m/s` (15 km/h) → `7.5 m/s` (27 km/h); đường đôi Bách Khoa từ `6.94` → `10.0 m/s` (36 km/h); cổng TĐN từ `8.33` → `10.5 m/s` (38 km/h); mặc định phố ngoài từ `40` → `55 km/h`.
  - Nâng `vType` ô tô (`maxSpeed=16.5 m/s`, `accel=3.5`, `speedFactor=1.15`) và xe máy (`maxSpeed=13.5–18.5 m/s`, `accel=3.4–4.8`, `speedFactor=1.05–1.25`), kèm `jmTimegapMinor=2.2`, `tau=0.72/0.90`, `minGapLat=0.42` để tăng tốc dứt khoát và tạo độ chênh rõ rệt gấp ~10–12 lần so với người đi bộ (`~1.1 m/s`).
- **Kiểm chứng**:
  - `python scripts/build_network.py` → PASS (validate 246 moto, 46 car, 333 ped).
  - Đo tốc độ thực tế SUMO: `car` khi chạy đạt trung bình `12.7–14.4 m/s` (46–52 km/h, max 59.4 km/h), `motorcycle` đạt `10.8–11.2 m/s` (39–40 km/h, max 66.5 km/h) so với `pedestrian` `~1.1 m/s` (4 km/h).
  - `$env:SUMO_INTEGRATION='1'; python -m unittest discover -s tests -p "test_simulation.py" -v` → `test_all_four_scenarios_and_live_smooth_transition` & `test_campus_plaza_sitting_and_zero_sumo_faults` PASS (**0 collisions, 0 teleports**; riêng `overload` 20.000 xe/h có 1 cặp chạm góc giao lộ `collisions=2`, 0 teleports).
- **Ảnh hưởng / Lưu ý cho phiên sau**: Cần khởi động lại `python run.py --web` để nạp `pilot.net.xml` và `pilot.types.rou.xml` mới.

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
