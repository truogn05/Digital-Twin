# Quy Trình Làm Việc Chuẩn cho AI Agent (`workflow.md`)

Tài liệu này mô tả quy trình 4 pha áp dụng cho mọi tác vụ sửa lỗi, thêm tính năng hoặc tối ưu trong dự án **Digital Twin Bách–Kinh–Xây**. Mục tiêu là **đọc tối thiểu – sửa chính xác – kiểm chứng đủ – bàn giao sạch ngữ cảnh**.

---

## Pha 1 — Orient (Định vị nhanh, KHÔNG đọc toàn repo)

1. **Đọc trạng thái nóng**: Mở `.agents/memory/active-context.md` (chỉ ~50–80 dòng) để biết lần cuối làm gì, trạng thái hiện tại và các ràng buộc đang mở.
2. **Định tuyến mục tiêu**:
   - Tra bảng định tuyến trong `AGENTS.md` hoặc chi tiết hơn trong `.agents/memory/codebase-map.md` (hoặc dùng skill `change-router`).
   - Nếu cần truy vết hàm gọi chéo / phạm vi ảnh hưởng (*blast radius*) ở file lớn (`build_network.py`, `simulation.py`, `web/src/*`, `net-build/*`), dùng skill `graphify` (`graphify query`, `graphify explain`, `graphify path` hoặc đọc `graphify-out/GRAPH_REPORT.md`).
3. **Đọc đúng phạm vi**: Chỉ dùng `read_file` với `StartLine`/`EndLine` bao quanh hàm mục tiêu và các hàm phụ thuộc trực tiếp. Không mở toàn bộ file > 500 dòng trừ khi thực sự refactor toàn file.

---

## Pha 2 — Targeted Edit (Sửa đúng chỗ & Đồng bộ chéo)

Trước khi sửa, kiểm tra các **điểm đồng bộ chéo** hay gây lỗi lệch dữ liệu của dự án:

1. **Kịch bản (`SCENARIOS`)**: Nếu sửa lưu lượng mặc định hoặc danh sách kịch bản trong `simulation.py` (`SCENARIOS`), phải đồng bộ `web/src/scenarios.ts` và kiểm tra `tests/test_simulation.py` + `web/src/scenarios.test.ts`.
2. **Giao thức WebSocket (`State` / `command`)**: Nếu thêm/đổi trường trong `Simulation.snapshot()` (`simulation.py`) hoặc lệnh trong `handle_command()` (`run.py`), phải đồng bộ `web/src/types.ts` và `web/src/main.ts`.
3. **Hình học mạng & `map.json`**:
   - Nếu sửa `scripts/build_network.py`, **luôn** đảm bảo hình học mặt đường 3D sinh từ `build_visual_net()` (chưa cắt nhỏ) còn `networkId` và `dwellPoints` khớp với `pilot.net.xml` (Quy tắc 2 trong `AGENTS.md`).
   - Không chạy `python scripts/build_network.py` khi tiến trình SUMO cũ đang mở.
   - Sau khi build lại mạng: chạy `npm --prefix web run build` nếu cần và nhắc người dùng `Ctrl+F5` trên trình duyệt.
4. **Script Python tạm**: Mọi script kiểm tra/thử nghiệm tạm ghi vào `scripts/script.py` và chạy `python scripts/script.py` (Quy tắc 1 trong `AGENTS.md`). Tuyệt đối không dùng `python -c "..."`.
5. **Phân hệ `net-build/`**: Không làm hỏng dữ liệu `sumo/pilot.*` khi chưa người dùng yêu cầu Apply; giữ đúng cơ chế backup của `route_compiler.py`.

---

## Pha 3 — Verify (Kiểm chứng theo ma trận)

Chạy đúng lệnh kiểm thử tương ứng phân hệ vừa sửa (không bỏ qua bước xác minh):

| Phân hệ vừa sửa | Lệnh kiểm chứng bắt buộc |
| :--- | :--- |
| `scripts/build_network.py` | `python -m unittest tests/test_network.py tests/test_surfaces.py -v` (và dựng lại `python scripts/build_network.py` nếu thay đổi cấu trúc mạng/map) |
| `simulation.py` (logic thuần) | `python -m unittest tests/test_simulation.py -v` |
| `simulation.py` (TraCI / TLS / hành vi SUMO thật) | `$env:SUMO_INTEGRATION='1'; python -m unittest tests/test_simulation.py -v` |
| `run.py` | `python -m unittest discover -s tests -v` (+ `python tests/check_web.py` nếu đang chạy `--web`) |
| `web/src/*.ts` hoặc `web/src/style.css` | `npm --prefix web test` và `npm --prefix web run build` |
| `net-build/*` | `python -m unittest discover -s net-build -p "test_*.py" -v` |
| `scripts/build_way_id_map.py` | `python scripts/build_way_id_map.py` |

> Mẹo tối ưu token: Khi log test quá dài, chỉ đọc phần tóm tắt cuối hoặc dòng lỗi đầu tiên.

---

## Pha 4 — Log & Sync (Bàn giao ngữ cảnh & Compound Engineering)

**Bắt buộc** thực hiện qua skill `context-sync` sau mọi lần sửa đổi:

1. **Ghi nhật ký**: Chèn 1 mục mới lên đầu `.agents/memory/changelog.md` theo đúng template (Ngày giờ, Yêu cầu, Files & hàm đã sửa, Tóm tắt, Kiểm chứng, Lưu ý).
   - Nếu `changelog.md` vượt quá **30 mục**, di chuyển các mục cũ hơn sang `.agents/memory/changelog-archive.md`.
2. **Cập nhật ngữ cảnh nóng**: Cập nhật `.agents/memory/active-context.md` (giữ ngắn < 80 dòng) gồm: thời điểm cập nhật, lần cuối làm gì, trạng thái hiện tại, việc còn mở.
3. **Đồng bộ bản đồ & đồ thị**:
   - Nếu thêm/xóa file hoặc đổi tên/vùng dòng hàm lớn → cập nhật `.agents/memory/codebase-map.md`.
   - Chạy `graphify update .` để cập nhật `graphify-out/` (tăng dần, 0 token LLM cho mã nguồn).
4. **Compound Engineering**: Nếu trong quá trình sửa phát hiện một ràng buộc kỹ thuật mới hoặc quy ước quan trọng để tránh lỗi tái diễn → ghi vào mục Lưu ý nóng của `active-context.md` hoặc đề xuất bổ sung vào `AGENTS.md`.
