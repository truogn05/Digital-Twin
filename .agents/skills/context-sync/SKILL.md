---
name: context-sync
description: >-
  Use this skill at the end of EVERY code, network, or configuration change in the
  Digital Twin (Bách–Kinh–Xây) repository to log what changed in changelog.md, update
  active-context.md, keep codebase-map.md and Graphify synchronized, and capture new
  lessons into AGENTS.md (Compound Engineering).
---

# Context Sync — Ghi Log & Đồng Bộ Ngữ Cảnh Sau Khi Sửa

Skill này đảm bảo mọi phiên làm việc sau đều biết chính xác **lần cuối đã làm gì**, **file/hàm nào vừa thay đổi**, và **có lưu ý gì mới**.

## Checklist bắt buộc trước khi kết thúc phản hồi

### Bước 1 — Ghi nhật ký vào `.agents/memory/changelog.md`
Chèn 1 mục mới lên **đầu** phần lịch sử (ngay dưới dòng `---`) theo đúng định dạng:

```markdown
## [YYYY-MM-DD HH:MM] <Tiêu đề ngắn gọn>
- **Yêu cầu / Nguyên nhân**: <Tóm tắt 1 câu>
- **Files & Vùng đã sửa**: `path/to/file` (`symbol`, Lx-Ly)
- **Thay đổi chính**: <Mô tả ngắn gọn, đi thẳng vào kỹ thuật>
- **Kiểm chứng**: `<lệnh đã chạy>` → PASS / FAIL / Chưa chạy (nêu rõ lý do)
- **Ảnh hưởng / Lưu ý cho phiên sau**: <Điểm cần chú ý hoặc "Không">
```

- **Quy tắc nén**: Nếu `.agents/memory/changelog.md` có hơn **30 mục**, cắt các mục cũ hơn chuyển sang `.agents/memory/changelog-archive.md`.

### Bước 2 — Cập nhật `.agents/memory/active-context.md`
Giữ file ngắn gọn (**< 80 dòng**) và cập nhật:
- `Cập nhật lần cuối` (ngày giờ hiện tại).
- `1. Lần cuối đã làm gì` (thay thế hoặc tóm gọn mục gần nhất).
- `2. Trạng thái hiện tại của dự án` (chỉ sửa nếu có thay đổi trạng thái tính năng/test).
- `3. Ràng buộc & Lưu ý nóng` (thêm lưu ý mới nếu phát hiện; bỏ lưu ý đã giải quyết).
- `4. Việc còn mở / Bước tiếp theo` (ghi rõ việc dang dở nếu có để phiên sau tiếp nối ngay).

### Bước 3 — Đồng bộ Bản đồ & Đồ thị Mã nguồn
- Nếu có **thêm/xóa file**, **đổi tên hàm/class chính**, hoặc **dịch chuyển vị trí hàm > 30 dòng**: cập nhật lại dòng tương ứng trong `.agents/memory/codebase-map.md`.
- Nếu có thay đổi mã nguồn Python/TypeScript/JS: chạy lệnh cập nhật đồ thị Graphify (xem skill `graphify`) để `graphify-out/` luôn khớp với code mới nhất.

### Bước 4 — Compound Engineering (Tự tiến hóa quy tắc)
- Tự hỏi: *"Lần sửa này có phát hiện ràng buộc ẩn, lỗi dễ tái diễn, hoặc quy ước mới từ người dùng không?"*
  - Nếu **có**: đề xuất cập nhật ngắn gọn (1–3 dòng) vào `AGENTS.md` hoặc cập nhật thẳng nếu là bài học dự án rõ ràng được người dùng yêu cầu lưu.
  - Nếu **không**: bỏ qua, không làm phình `AGENTS.md`.

## Kiểm tra hoàn tất
- [ ] `.agents/memory/changelog.md` đã có mục mới nhất ở trên cùng.
- [ ] `.agents/memory/active-context.md` đã phản ánh đúng trạng thái hiện tại.
- [ ] `.agents/memory/codebase-map.md` & `graphify-out/` đã đồng bộ (nếu sửa code/cấu trúc).
