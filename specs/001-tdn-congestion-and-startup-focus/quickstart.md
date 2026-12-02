# Quickstart Validation Guide

**Feature**: `001-tdn-congestion-and-startup-focus`  
**Date**: 2026-12-02

Tài liệu này mô tả các bước kiểm chứng nhanh sau khi triển khai thay đổi để xác nhận: (1) ùn tắc thực tế xuất hiện tại Cổng Trần Đại Nghĩa trong các kịch bản cao điểm, (2) không còn tự động nhảy camera khi bắt đầu chạy, và (3) hệ thống ổn định, pass toàn bộ test.

---

## 1. Kiểm chứng Unit Tests (Backend & Frontend)

```powershell
# Backend: kiểm tra SCENARIOS, trọng số TĐN, compute_spawn_throttle
python -m unittest tests/test_simulation.py -v

# Frontend: kiểm tra Startup (không auto-focus), Scenarios (đồng bộ lưu lượng)
node --experimental-strip-types --test web/src/startup.test.ts web/src/scenarios.test.ts

# Build production bundle
npm --prefix web run build
```

**Kỳ vọng**:
- `startup.test.ts` xác nhận `Startup.observe()` không trả về thực thể focus khi `start` / `reset`, nhưng vẫn xử lý `pending`, `expire` (15s) và `error`.
- `scenarios.test.ts` xác nhận mức lưu lượng 4 kịch bản khớp với [data-model.md](data-model.md).
- `test_simulation.py` pass các test về `SCENARIOS`, `compute_spawn_throttle` ngưỡng mới và trọng số ô tô/xe máy/đi bộ quanh TĐN.
- `npm --prefix web run build` không có lỗi TypeScript/Vite.

---

## 2. Kiểm chứng SUMO Headless (So sánh `normal` vs `noon` / `morning`)

Chạy benchmark ngắn (60–90 giây mô phỏng SUMO thực tế) qua `scripts/script.py` (không dùng `python -c`):
- So sánh `normal` vs `morning` / `noon` / `afternoon` trong 90 giây với chế độ đèn `fixed`.
- **Kỳ vọng**:
  - `normal`: dòng xe trôi đều, số xe dừng (`halting`) thấp, tốc độ trung bình cao.
  - `morning` / `noon` / `afternoon`: `active` quanh TĐN tăng rõ (ô tô + xe máy + người đi bộ), hàng chờ tại `GS_283127795` (`tls.queues`) và `halting` tăng mạnh so với `normal`, tốc độ trung bình giảm rõ rệt; không crash TraCI, `teleports` trong ngưỡng kiểm soát.

---

## 3. Kiểm chứng trực quan trên trình duyệt (`http://127.0.0.1:5173`)

```powershell
python run.py --web
```

1. Mở `http://127.0.0.1:5173` (nhấn `Ctrl + F5`).
2. Giữ nguyên góc nhìn mặc định (đang nhìn vào Cổng Trần Đại Nghĩa), bấm **Bắt đầu**:
   - **Kỳ vọng**: Camera **đứng yên tuyệt đối**, không tự động phóng tới xe hay người đi bộ đầu tiên.
3. Chuyển sang kịch bản **Trưa** (`noon`) hoặc **Sáng** (`morning`), chạy tốc độ `x2` trong ~45–60 giây thực:
   - **Kỳ vọng**: Quan sát thấy dòng xe máy, ô tô và người đi bộ dồn ứ thành hàng chờ rõ rệt tại ngã tư & Cổng Trần Đại Nghĩa.
4. Thử bấm nút **Tìm phương tiện** thủ công:
   - **Kỳ vọng**: Camera vẫn nhảy tới một phương tiện đang chạy như bình thường.
5. Bấm **Đặt lại**:
   - **Kỳ vọng**: Phiên chạy reset về `00:00`, camera không tự động nhảy đi chỗ khác.
