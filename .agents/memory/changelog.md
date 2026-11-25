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
