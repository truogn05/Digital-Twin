# Feature Specification: Tăng lưu lượng gây ùn tắc thực tế tại Cổng Trần Đại Nghĩa & Bỏ tự động tìm tác nhân khi bắt đầu

**Feature ID**: `001-tdn-congestion-and-startup-focus`  
**Date**: 2026-12-02  
**Status**: Planned

## 1. Bối cảnh & Vấn đề hiện tại

1. **Các kịch bản cao điểm (`morning`, `noon`, `afternoon`) chạy quá mượt, khó xuất hiện ùn tắc tại Cổng Trần Đại Nghĩa (`GS_283127795`)**:
   - Logic điều tiết phát sinh khi đông (`compute_spawn_throttle` trong `simulation.py`) đang cắt giảm lưu lượng quá sớm: bắt đầu giảm từ `45` xe / `50` người đi bộ quanh TĐN và dừng phát sinh hoàn toàn (`0.0`) ở `75` xe / `90` người hoặc khi `pending >= 45`.
   - Ngoài ra, `_select_ped_route_and_type` đang chuyển hướng 55% người đi bộ ra khỏi khu vực TĐN ngay khi số người quanh TĐN đạt `50`.
   - Mức lưu lượng mặc định của 3 kịch bản cao điểm (`morning`, `noon`, `afternoon`) chưa đủ cao để tạo hàng chờ đa chu kỳ đèn cho cả ô tô, xe máy và người đi bộ cắt ngang tại ngã tư Cổng Trần Đại Nghĩa.
   - Bảng `SCENARIOS` giữa `simulation.py` và `web/src/scenarios.ts` hiện đang lệch giá trị.
2. **Tự động nhảy camera đi tìm phương tiện/người khi mới bấm Bắt đầu / Đặt lại**:
   - Khi người dùng bấm **Bắt đầu** (`start`) hoặc **Đặt lại** (`reset`), lớp `Startup` (`web/src/startup.ts`) tự bật `focusArmed = true` và `web/src/main.ts` gọi `scene?.focus(focus)` ngay khi tác nhân đầu tiên xuất hiện.
   - Hành vi này kéo camera rời khỏi góc nhìn mặc định (đang ngắm thẳng vào Cổng Trần Đại Nghĩa) hoặc góc nhìn người dùng vừa chỉnh, gây khó chịu.

## 2. Yêu cầu chức năng (Functional Requirements)

- **FR-1 — Giữ nguyên kịch bản `normal` chạy mượt**: Kịch bản Bình thường (`normal`) duy trì lưu lượng nhẹ, thông thoáng để làm mốc đối chiếu.
- **FR-2 — Tăng lưu lượng cao điểm (`morning`, `noon`, `afternoon`)**: Tăng mạnh nhu cầu phát sinh xe máy, ô tô và người đi bộ cho 3 kịch bản cao điểm (đồng bộ giữa `simulation.py` và `web/src/scenarios.ts`), đồng thời tăng trọng số tuyến ô tô đi qua trục Trần Đại Nghĩa (`GS_283127795`) để tạo tương tác ùn tắc rõ rệt giữa ô tô + xe máy + người đi bộ tại Cổng TĐN.
- **FR-3 — Nới lỏng cơ chế cắt giảm lưu lượng khi đông**:
  - Nâng cao ngưỡng `soft`/`hard` trong `compute_spawn_throttle` để không còn "bóp nghẹt" sớm trước khi hình thành hàng chờ ùn tắc thực tế tại Cổng TĐN.
  - Chỉ giữ vai trò trần an toàn chống quá tải SUMO/WebGL ở mật độ rất cao, đồng thời giữ sàn phát sinh tối thiểu trong vùng đông vừa để duy trì áp lực dòng xe.
  - Gỡ bỏ (hoặc chỉ giữ ở mức rất cao) cơ chế đẩy 55% người đi bộ đi vòng khỏi TĐN trong `_select_ped_route_and_type`.
- **FR-4 — Bỏ tự động focus tác nhân khi bắt đầu / đặt lại**:
  - Khi bấm **Bắt đầu** hoặc **Đặt lại**, camera **giữ nguyên vị trí hiện tại** (mặc định là góc nhìn toàn cảnh Cổng Trần Đại Nghĩa), không tự động nhảy tới xe hay người đầu tiên xuất hiện.
  - Giữ nguyên nút bấm thủ công **Tìm phương tiện** (`#find-entity`) để người dùng chủ động nhảy tới phương tiện khi cần.
- **FR-5 — Đảm bảo ổn định mô phỏng & đồng bộ kiểm thử**:
  - Không gây treo SUMO, không bùng nổ teleport/lỗi TraCI trong 60–120 giây chạy cao điểm.
  - Cập nhật unit test liên quan (`tests/test_simulation.py`, `web/src/startup.test.ts`, `web/src/scenarios.test.ts`).

## 3. Tiêu chí nghiệm thu (Acceptance Criteria)

1. Ở kịch bản `morning`, `noon`, `afternoon` (chế độ đèn `fixed`), sau 60–90 giây chạy, khu vực ngã tư & Cổng Trần Đại Nghĩa xuất hiện hàng chờ rõ rệt gồm cả **xe máy, ô tô và người đi bộ** (tốc độ trung bình giảm rõ so với `normal`, `halting` và hàng chờ TĐN tăng mạnh).
2. Ở kịch bản `normal`, giao thông vẫn thông thoáng, không tắc kéo dài.
3. Khi bấm **Bắt đầu** hoặc **Đặt lại** trên giao diện web, camera hoàn toàn đứng yên tại góc nhìn hiện tại, không tự động phóng tới bất kỳ xe hay người đi bộ nào.
4. Nút **Tìm phương tiện** khi bấm tay vẫn hoạt động bình thường.
5. Tất cả unit test cập nhật và `npm --prefix web run build` đều **PASS**.
