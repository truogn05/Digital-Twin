# Interface Contract: Simulation Backend ↔ Web Viewer UI

**Feature**: `001-tdn-congestion-and-startup-focus`  
**Date**: 2026-12-02

---

## 1. Scenario Metadata Sync Contract

Cả `simulation.py` (`SCENARIOS`) và `web/src/scenarios.ts` (`SCENARIOS`) phải khớp tuyệt đối khóa và giá trị `demand` cho mọi `ScenarioId` (`normal`, `morning`, `noon`, `afternoon`):

```json
{
  "normal":    { "motorcycle": 1600, "car": 180, "pedestrian": 1500 },
  "morning":   { "motorcycle": 5600, "car": 700, "pedestrian": 4600 },
  "noon":      { "motorcycle": 6400, "car": 850, "pedestrian": 5200 },
  "afternoon": { "motorcycle": 5800, "car": 750, "pedestrian": 4800 }
}
```

- Không thay đổi schema WebSocket (`State`, `Demand`, `Metrics`, `TrafficLightState`).
- Khi người dùng chọn kịch bản trên sidebar, UI gửi `{ command: "set_scenario", scenario }` và backend chuyển tiếp mượt trong `TRANSITION_DURATION = 24.0s` tới mức `demand` mới.

---

## 2. Startup & Camera Control Contract

- **Hành vi khi bấm `Bắt đầu` (`start`) hoặc `Đặt lại` (`reset`)**:
  - `Startup.begin(command, now, previousRunId)` chuyển trạng thái chờ xác nhận `runId` mới từ backend.
  - `Startup.observe(state)` xác nhận phiên chạy mới (`pending = null`) và báo lỗi nếu `status === "error"`, **không trả về thực thể để tự động di chuyển camera**.
  - `TrafficScene` giữ nguyên pose camera hiện tại (`home()` mặc định tại Cổng Trần Đại Nghĩa, hoặc góc nhìn người dùng vừa xoay/zoom).
- **Hành vi nút thủ công `Tìm phương tiện` (`#find-entity`)**:
  - Vẫn bật khi có thực thể đang hoạt động (`status !== 'idle' && entities.length > 0`).
  - Chỉ khi người dùng chủ động click `#find-entity`, `main.ts` mới gọi `scene.focus(entity)`.

---

## 3. Spawn Throttle Function Contract (`simulation.py`)

```python
compute_spawn_throttle(entities, pending: int = 0, tdn_center=TDN_CENTER) -> dict[str, float]
```

- Trả về `{"motorcycle": float, "car": float, "pedestrian": float}` trong đoạn `[0.0, 1.0]`.
- Tại mật độ thấp/trung bình (`near_tdn_veh <= 115`, `near_tdn_ped <= 120`, `pending <= 70`, `total_moving <= 680`), tất cả hệ số giữ nguyên `1.0` (không cắt giảm lưu lượng sớm).
- Chỉ giảm tuyến tính từ `1.0` về `0.0` khi mật độ vượt ngưỡng mềm tới ngưỡng cứng an toàn (`220` xe TĐN / `240` người TĐN / `170` pending / `1050` tổng di chuyển).
