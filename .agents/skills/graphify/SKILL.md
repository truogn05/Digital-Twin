---
name: graphify
description: >-
  Use this skill to query, trace, or update the codebase knowledge graph in graphify-out/
  before reading large files (scripts/build_network.py, simulation.py, web/src/*, net-build/*).
  Provides fast local AST graph queries (query, path, explain, affected, god-nodes) and
  zero-cost incremental updates (graphify update .).
---

# Graphify — Truy Vấn & Cập Nhật Đồ Thị Mã Nguồn

Dự án đã được dựng sẵn đồ thị mã nguồn cục bộ tại `graphify-out/` (`graph.json`, `GRAPH_REPORT.md`, `graph.html`) bằng `graphifyy` (Tree-sitter AST, **0 token LLM**).

> **Quy tắc dự án**: KHÔNG chạy `python -c "..."` để gọi `graphify`; luôn dùng trực tiếp lệnh CLI `graphify ...`.

## 1. Khi cần định vị mã nguồn / kiểm tra phạm vi ảnh hưởng (Trước khi sửa)

Thay vì đọc toàn bộ các file hàng nghìn dòng (`scripts/build_network.py`, `simulation.py`, `net-build/editor/app.js`), chạy các lệnh truy vấn ngắn gọn sau:

```powershell
# Hỏi đáp đồ thị (trả về tiểu đồ thị liên quan, giới hạn token)
graphify query "traffic light TDN controller" --budget 1500 --depth 2

# Giải thích 1 hàm/class và các nút liên kết trực tiếp
graphify explain "Simulation"
graphify explain "export_map"

# Kiểm tra phạm vi ảnh hưởng (blast radius) trước khi sửa 1 hàm/class
graphify affected "SCENARIOS" --depth 2

# Tìm đường đi ngắn nhất giữa 2 khái niệm / hàm
graphify path "handle_command" "TrafficLightLayer"

# Xem các nút kiến trúc trung tâm (god nodes)
graphify god-nodes --top 10
```

- Đọc `graphify-out/GRAPH_REPORT.md` khi cần cái nhìn tổng quan toàn kiến trúc hoặc khi các lệnh truy vấn trên chưa đủ ngữ cảnh.
- Mở `graphify-out/graph.html` trên trình duyệt khi muốn xem trực quan cụm module và kết nối.

## 2. Sau khi sửa mã nguồn (Cập nhật đồ thị — 0 API cost)

Chạy cập nhật tăng dần (chỉ quét lại file thay đổi bằng AST cục bộ):

```powershell
graphify update .
```

Nếu vừa xóa nhiều file/hàm hoặc đổi cấu trúc lớn và cần dựng lại đầy đủ report + HTML không dùng API key:

```powershell
graphify extract . --code-only
graphify cluster-only . --no-label
```

## 3. Tự động hóa & Phạm vi lọc

- File `.graphifyignore` ở thư mục gốc loại trừ dữ liệu tĩnh nặng (`map/`, `sumo/`, `runs/`, `web/public/map.json`, `web/dist/`, `node_modules/`...) để đồ thị chỉ tập trung vào mã nguồn thực sự.
- Git hook của Graphify (`graphify hook status` / `graphify hook install`) có thể tự động cập nhật `graphify-out/` sau mỗi lần commit và xử lý merge cho `graph.json`.

## 4. Cài đặt lại trên máy mới (nếu thiếu lệnh `graphify`)

```powershell
python -m pip install graphifyy
graphify extract . --code-only
graphify cluster-only . --no-label
```
