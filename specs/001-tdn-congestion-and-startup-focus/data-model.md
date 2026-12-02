# Phase 1 Data Model & Configuration Matrix

**Feature**: `001-tdn-congestion-and-startup-focus`  
**Date**: 2026-12-02

---

## 1. Scenario Demand Matrix (`SCENARIOS`)

Đồng bộ 100% giữa `simulation.py` (`SCENARIOS`) và `web/src/scenarios.ts` (`SCENARIOS`):

| Scenario ID | Nhãn UI | Xe máy (`xe/giờ`) | Ô tô (`xe/giờ`) | Người đi bộ (`người/giờ`) | `dwellRatio` | Mục tiêu trạng thái giao thông tại Cổng TĐN |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| `normal` | Bình thường | `1600` | `180` | `1500` | `0.35` | Thông thoáng, dòng chảy đều, làm mốc đối chiếu |
| `morning` | Sáng | `5600` | `700` | `4600` | `0.55` | Cao điểm vào trường: ùn ứ rõ xe máy + ô tô + đi bộ tại ngã tư & Cổng TĐN |
| `noon` | Trưa | `6400` | `850` | `5200` | `1.00` | Cao điểm 2 chiều mạnh nhất: xung đột dày đặc tại Cổng TĐN |
| `afternoon` | Chiều | `5800` | `750` | `4800` | `0.40` | Cao điểm tan học: hàng chờ dài từ Đường đôi Bách khoa thoát ra trục TĐN |

---

## 2. Spawn Throttle Thresholds (`simulation.py`)

| Hằng số | Giá trị cũ | Giá trị mới | Vai trò |
| :--- | ---: | ---: | :--- |
| `TDN_CROWD_VEH_RADIUS` | `70.0` m | `70.0` m | Bán kính đếm xe quanh tâm ngã tư TĐN |
| `TDN_CROWD_PED_RADIUS` | `50.0` m | `50.0` m | Bán kính đếm người đi bộ quanh tâm ngã tư TĐN |
| `TDN_VEH_SOFT` | `45` | `115` | Ngưỡng bắt đầu giảm nhẹ phát sinh xe quanh TĐN |
| `TDN_VEH_HARD` | `75` | `220` | Trần an toàn xe quanh TĐN |
| `TDN_PED_SOFT` | `50` | `120` | Ngưỡng bắt đầu giảm nhẹ phát sinh đi bộ quanh TĐN |
| `TDN_PED_HARD` | `90` | `240` | Trần an toàn người đi bộ quanh TĐN |
| `PENDING_VEH_SOFT` | `18` | `70` | Ngưỡng bắt đầu giảm nhẹ khi hàng chờ nạp SUMO tăng |
| `PENDING_VEH_HARD` | `45` | `170` | Trần an toàn xe chờ nạp SUMO |
| `ACTIVE_VEH_SOFT` | `160` | `360` | Ngưỡng mềm tổng xe đang chạy toàn mạng |
| `ACTIVE_VEH_HARD` | `230` | `580` | Trần cứng tổng xe đang chạy toàn mạng |
| `ACTIVE_PED_SOFT` | `190` | `360` | Ngưỡng mềm tổng người đi bộ đang di chuyển |
| `ACTIVE_PED_HARD` | `280` | `580` | Trần cứng tổng người đi bộ đang di chuyển |
| `TOTAL_MOVING_SOFT` | `330` | `680` | Ngưỡng mềm tổng thực thể di chuyển (bảo vệ FPS) |
| `TOTAL_MOVING_HARD` | `440` | `1050` | Trần cứng tổng thực thể di chuyển |

### Quy tắc bổ sung:
- **`scenario_route_weight` (`kind == "car"`)**:
  - `scenario == "normal"`: `base * 3 if is_tdn else base`
  - `scenario != "normal"`: `base * 5 if is_tdn else base` (tập trung thêm ô tô qua trục Trần Đại Nghĩa giờ cao điểm).
- **`_select_ped_route_and_type`**:
  - Gỡ bỏ nhánh đẩy 55% người đi bộ rời TĐN khi `_near_tdn_peds >= TDN_PED_SOFT`.

---

## 3. Startup State Machine (`web/src/startup.ts`)

```text
[Idle]
  │ begin('start' | 'reset', now, previousRunId)
  ▼
[Pending] (chờ snapshot có status === 'running' và runId !== previousRunId)
  ├── expire(now) >= 15000ms ──► [Error] (error = thông báo timeout, pending = null)
  ├── state.status === 'error' ─► [Error] (error = state.message, pending = null)
  └── state.status === 'running' && new runId ─► [Ready] (pending = null, KHÔNG tự focus camera)
```

- **Bất biến (Invariant)**: `Startup.observe(state)` **không bao giờ** yêu cầu `TrafficScene.focus(...)` khi bắt đầu hoặc đặt lại phiên chạy.
- Camera giữ nguyên vị trí người dùng đang xem (mặc định là `TrafficScene.home()` hướng về Cổng Trần Đại Nghĩa).
- Nút `#find-entity` ("Tìm phương tiện") hoạt động độc lập, chỉ gọi `scene?.focus(...)` khi người dùng chủ động click.
