# Bách–Kinh–Xây Traffic Lab

Mô phỏng các trục chính khu Bách–Kinh–Xây bằng **SUMO**, có xe máy, ô tô, người đi bộ và thay đổi riêng ba lưu lượng khi đang chạy. Có hai giao diện dùng chung lõi: **SUMO GUI + Tkinter** và **web 3D cục bộ**.

![Web 3D](docs/web-demo.png)

> Đây là vùng thí điểm với nhu cầu giao thông giả định. Số làn thiếu dữ liệu, bề rộng vỉa hè, chu kỳ đèn và phần lớn chiều cao nhà chưa được khảo sát thực địa.

## Chạy nhanh

Mở PowerShell tại thư mục dự án:

```powershell
# Phase 1: mở SUMO và bảng điều khiển Python
python run.py

# Phase 2: mở web 3D, backend SUMO chạy không giao diện
python run.py --web
```

Web mở tại <http://127.0.0.1:5173>; WebSocket tại `ws://127.0.0.1:8765`. Các dịch vụ chỉ nghe trên loopback. `Ctrl+C` ở terminal để dừng web và đóng SUMO. Đóng cửa sổ Tkinter để kết thúc phiên desktop. Mỗi lệnh tạo phiên riêng; dùng bảng Python để điều khiển SUMO GUI thay cho nút chạy của SUMO.

`--web` tự build nếu chưa có `web/dist`; nếu phát triển mã frontend, build lại bằng `npm --prefix web run build`. Mỗi lần khởi động web sẽ đồng bộ bản đồ mới nhất vào thư mục phục vụ.

### Môi trường

Đã kiểm tra trên Windows với SUMO 1.28.0, Python 3.12, Node.js và npm. Cần SUMO/bin trong `PATH`, `SUMO_HOME` trỏ tới thư mục SUMO. TraCI và sumolib lấy từ SUMO/tools; phase 1 không cần web framework.

```powershell
# Chỉ cần khi cài trên máy mới; sửa đường dẫn SUMO theo máy
$env:SUMO_HOME = 'C:\Program Files (x86)\SUMO'
$env:Path = "$env:SUMO_HOME\bin;$env:Path"
python -m pip install -r requirements.txt
npm --prefix web ci
```

## Phạm vi và dựng lại dữ liệu

- Trần Đại Nghĩa và Tạ Quang Bửu: Đại Cồ Việt → Lê Thanh Nghị.
- Lê Thanh Nghị: Giải Phóng → Tạ Quang Bửu.
- Đại Cồ Việt: đoạn nối hai trục trên và đường dẫn biên.
- Giải Phóng: dọc phía tây khu Bách khoa, từ phía nam Lê Thanh Nghị đến Đại Cồ Việt, gồm các nhánh nối mặt đất có trong OSM.
- Đường đôi nội bộ Bách khoa: từ cổng Trần Đại Nghĩa đến cổng Parabol trên Giải Phóng, giữ đúng các nhánh và điểm nối trong OSM.
- Các đường nối chính: Ngõ 30, Ngõ 40 Tạ Quang Bửu, Ngõ 106 Lê Thanh Nghị, Nguyễn Hiền/Ngõ 27 và các trục nội bộ chính Bách khoa.

Mạng bao gồm các trục trên, đường dẫn biên và các đường nối chính. Không mô phỏng toàn bộ ba trường hoặc Ngõ Tự Do. Hầm Kim Liên, đường sắt và ngõ ngoài phạm vi không tham gia mạng chủ động. Phạm vi, ID OSM, quyền lưu thông, giả định và số route hiện tại nằm trong `sumo/pilot.manifest.json`.

Đoạn không tên đối diện cổng Trần Đại Nghĩa sang Tạ Quang Bửu ([OSM 37731470](https://www.openstreetmap.org/way/37731470)) hiển thị đủ mặt đường và hai cổng chắn, nhưng đóng luồng xuyên cổng cho cả xe và người vì chưa xác minh quyền tiếp cận. Ngõ 30 giữ chiều ô tô Tạ Quang Bửu → Trần Đại Nghĩa và xe máy hai chiều. Đoạn Nguyễn Hiền có `motorcar=destination` không được dùng làm lối tắt cho ô tô. Các đường nội bộ mới không tự trở thành đầu vào sinh giao thông công cộng.

Chưa tạo chuyến ô tô đến địa chỉ nội bộ Nguyễn Hiền hoặc chuyến vào bãi xe cuối trục nội bộ `36730545`. Các nhánh cụt do giới hạn phạm vi vẫn giữ hình học và quyền nguồn, nhưng không được chọn trong route xuyên mạng; không thêm quay đầu hoặc lối nối giả.

Đường nội bộ là khu vực có kiểm soát ra vào. Theo [quy định của HUST áp dụng từ 1/4/2025](https://hust.edu.vn/vi/news/hoat-dong-chung/dai-hoc-bach-khoa-ha-noi-trien-khai-quy-dinh-giao-thong-moi-trong-khuon-vien-dai-hoc-655290.html), ô tô không qua đường đôi và không vào/ra cổng Trần Đại Nghĩa; mạng mô phỏng chặn ô tô trên hành lang này. Xe máy/người đi bộ trong kịch bản nội bộ được giả định đã có quyền vào trường, không đại diện việc mở cổng tự do cho giao thông công cộng.

```powershell
# Dừng các phiên đang chạy trước khi dựng lại
python scripts/build_network.py
npm --prefix web run build
python run.py --web
```

Sau khi khởi động lại, tải lại các tab đang mở bằng `Ctrl+F5` để lấy đúng cả giao diện và bản đồ mới. Bản đồ và trạng thái SUMO có cùng `networkId`; khi lệch phiên bản, giao diện khóa điều khiển chạy và yêu cầu tải lại. Backend cũng kiểm tra hash của mạng và route trước khi mở SUMO. Không dựng mạng mới trong khi phiên SUMO cũ vẫn đang chạy.

Builder dùng OSM → netconvert, xuất `sumo/pilot.*` và `web/public/map.json`, giữ nguyên dữ liệu nguồn và các file SUMO cũ. Có thể kiểm tra mạng trong Netedit:

```powershell
netedit --sumo-net-file sumo/pilot.net.xml
```

Nếu sửa mạng thủ công trong Netedit, phải đưa thay đổi vào builder trước khi dựng lại; builder tái tạo toàn bộ artifact `pilot.*`. Các file chuyến xe cũ đang lỗi/rỗng không được cấu hình mới nạp vào.

`pilot.manifest.json` lưu vùng lọc, nguồn dữ liệu, giả định, số đối tượng và kết quả chạy từng route. Builder kiểm tra các route trong 3.600 giây mô phỏng, gồm route đi bộ qua đường. Dữ liệu web gồm mặt đường/vỉa hè liên tục, crossing, tim làn đường, khối nhà, nước và lớp đất/khuôn viên; số lượng được ghi theo từng lần dựng mạng.

**Giả định bản đầu:** ưu tiên tag OSM; thiếu thì dùng 40 km/h, hai làn tổng cho đường hai chiều, làn rộng 3,2 m, vỉa hè rộng 2 m. Vỉa hè được dựng thành lane liên tục thay cho toàn bộ đường đi bộ OSM riêng biệt. Chu kỳ đèn do SUMO sinh, không phải số đo. Đường đôi giữ từng chiều riêng. Bật sublane 0,4 m, bước thời gian 0,2 s và pedestrian striping. Không bật tự teleport để che bế tắc.

## Cách điều khiển và đọc số liệu

Ba mức nhập là **tổng lượt khởi hành toàn mạng mỗi giờ**, không phải mỗi làn hoặc mỗi nút. Có 4 kịch bản thời điểm định sẵn quanh khu Bách khoa, KTX và các bãi xe:

| Kịch bản | ID (`--scenario`) | Khung giờ | Xe máy/giờ | Ô tô/giờ | Người/giờ | Đặc trưng luồng & ngồi nghỉ |
|---|---|---|---:|---:|---:|---|
| Bình thường | `normal` | 09:30–11:00 · 14:30–16:00 | 1.100 | 360 | 700 | Lưu lượng trục ngoài nhẹ, đi bộ rải rác (`dwellRatio = 0,35`) |
| Sáng | `morning` | 06:30–08:30 | 3.400 | 660 | 2.600 | Xe máy vào bãi đỗ và người từ KTX/cổng vào giảng đường áp đảo chiều ra (`dwellRatio = 0,55`) |
| Trưa | `noon` | 11:25–13:15 | 2.600 | 480 | 2.400 | Chiều ra/vào đan xen cân bằng quanh KTX, bãi xe và trục Tạ Quang Bửu – Trần Đại Nghĩa; đông sinh viên ngồi quảng trường (`dwellRatio = 1,00`) |
| Chiều | `afternoon` | 16:30–18:30 | 3.800 | 780 | 2.500 | Xe máy rời bãi đỗ và người đi bộ từ giảng đường tỏa về KTX/cổng ra áp đảo chiều vào (`dwellRatio = 0,40`) |

- Có thể chọn kịch bản và tốc độ ngay khi khởi chạy bằng tùy chọn CLI `--scenario {normal,morning,noon,afternoon}` (mặc định `normal`) và `--speed {1,2,4}` (mặc định `1`), ví dụ `python run.py --web --scenario morning --speed 2` hoặc `python run.py --headless --duration 300 --scenario noon`.
- Cụm tốc độ **`x1` / `x2` / `x4`** đổi trực tiếp nhịp chạy mô phỏng (tương ứng 1 bước 0,2 s mỗi 0,2 s thực; 1 bước mỗi 0,1 s thực; và 2 bước mỗi 0,1 s thực) mà không cần dừng hay đặt lại phiên.
- Khi đổi kịch bản lúc đang chạy, mô phỏng **chuyển tiếp mượt không đặt lại** trong 24 giây mô phỏng (`runId` giữ nguyên, đồng hồ chạy liên tục) qua 3 pha trọng số `(w_from, w_neutral, w_to)`: pha 1 (0–35%) rút dần từ kịch bản nguồn về nền trung tính `normal`, pha 2 (35–65%) đi qua vùng chuyển tiếp trung tính, pha 3 (65–100%) tăng dần về kịch bản đích; các xe máy và người đi bộ đang chạy theo hướng cũ được tăng tốc nhẹ để thoát luồng mượt mà.
- Tùy chỉnh thủ công lưu lượng chi tiết áp dụng từ bước mô phỏng tiếp theo. Mỗi mức nhận số hữu hạn từ 0 đến 100.000/giờ.
- Về 0 dừng lượt mới; xe đang chạy và xe đã chờ chèn vẫn tiếp tục. Bấm **Về lúc bắt đầu** để đặt lại phiên sạch về `00:00` với seed, kịch bản và lưu lượng hiện tại.
- Tạm dừng giữ thời gian và không tích lũy nhu cầu theo thời gian máy.
- Bấm **Bắt đầu** hiện trạng thái chờ ngay; chỉ báo đang chạy sau phản hồi từ SUMO. Thời gian, số đối tượng đang hoạt động và số lượt đã phát nằm ngay dưới cụm điều khiển. Khởi động không phản hồi trong 15 giây sẽ có thông báo lỗi.
- Camera chuyển một lần tới phương tiện thật đầu tiên; nếu chỉ phát người đi bộ thì tới người đầu tiên. Thao tác camera thủ công hủy lần chuyển tự động. Bấm **Tìm phương tiện** để quay lại một đối tượng đang hoạt động. Không có đối tượng mới khi cả ba mức bằng 0.
- Chọn đều giữa các đầu vào có route hợp lệ theo trọng số kịch bản, rồi chọn route theo RNG có seed. Cùng seed và cùng lịch đổi kịch bản/lưu lượng tại cùng thời gian mô phỏng sẽ lặp lại kết quả.
- “Xe chờ vào mạng” là xe đã yêu cầu nhưng chưa chèn được. “Xe thực vào trong 60 giây” chỉ đếm xe thực sự xuất phát, không đếm người đi bộ và không đồng nghĩa nhu cầu nhập.
- “Xe đang dừng” dùng tốc độ < 0,1 m/s; tốc độ trung bình chỉ tính phương tiện đang hoạt động, đơn vị hiển thị km/h.

Mỗi phiên tạo thư mục riêng trong `runs/`, chứa network/config/routes đã dùng, manifest nguồn, seed, lịch đổi mức `demand.jsonl`, lịch phát sinh `departures.jsonl`, thống kê mỗi giây `statistics.csv`, `tripinfo.xml` gồm chuyến chưa xong, `summary.json` và `sumo.log`. Không ghi đè phiên trước.

## Kiến trúc và web 3D

`simulation.py` sở hữu tiến trình SUMO và các thao tác `start`, `pause`, `reset`, `set_demand`, `set_scenario`, `set_sim_speed`, `step`, `snapshot`, `close`. `run.py` nối lõi này với Tkinter hoặc WebSocket. Chỉ một vòng điều khiển gọi TraCI trong mỗi phiên.

Web dùng Three.js + TypeScript + Vite. Mặt đường được buffer theo toàn bộ tim làn và hợp nhất với nút/kết nối nội bộ của SUMO bằng Shapely; vỉa hè ghép với walkingarea, crossing thành lớp riêng. Polygon giữ các lỗ/dải phân cách, thay cho cách vẽ từng hình chữ nhật gây khe tam giác ở chỗ cong. `map.json` giữ cả `surfaces` và tim làn `roads` để đối chiếu. Nhà/nước/khuôn viên được chiếu sang cùng hệ SUMO bằng sumolib. Footprint OSM bổ sung phần ngoài vùng Overture. Chiều cao lấy `height`, sau đó `num_floors × 3 m`, cuối cùng mặc định 9 m; trường `estimated` và `heightSource` giữ nguồn gốc.

Đổi SUMO XY sang Three.js bằng `X=x-originX`, `Y=height`, `Z=-(y-originY)`. Xe được lùi nửa chiều dài từ tâm cản trước, yaw theo góc SUMO. Web nhận trạng thái 5 lần/giây và nội suy giữa hai trạng thái; ngắt kết nối thì đóng băng hình ảnh, không tự tạo chuyển động.

Lệnh WebSocket là JSON với `command` bằng `start`, `pause`, `resume`, `reset`, `set_demand`, `set_scenario` hoặc `set_speed`. Tham số tùy chọn gồm `scenario` (`normal` | `morning` | `noon` | `afternoon`), `simSpeed` (`1` | `2` | `4`, cũng nhận `speed`), `demand` (`motorcycle`, `car`, `pedestrian`) và `seed` (số nguyên `0..2147483647`). Trạng thái trả về chứa `status`, `simTime`, `scenario`, `simSpeed`, `transition` (`{from, to, progress}` hoặc `null`), `demand`, `seed`, `entities`, `metrics`, `signals`, `networkId` và `runId`. Không có xác thực hoặc triển khai công khai trong bản chạy cục bộ này.

## Kiểm thử

```powershell
# Kiểm tra mạng, polygon mặt đường, trọng số kịch bản và số học demand, không cần chạy SUMO
python -m unittest discover -s tests -v

# Tích hợp thật: 4 kịch bản, chuyển tiếp mượt, đổi mức, pause/reset/seed, quá tải, đóng tiến trình
$env:SUMO_INTEGRATION = '1'
python -m unittest discover -s tests -v

# Kiểm tra vị trí, kịch bản, nội suy và build TypeScript
npm --prefix web test
npm --prefix web run build

# Khi máy chủ web thử nghiệm đang chạy: kiểm tra HTTP → WebSocket → SUMO
# Lệnh này đặt lại phiên hai lần và kết thúc ở trạng thái tạm dừng
python tests/check_web.py

# Bài chạy 30 phút mô phỏng cho từng kịch bản và báo hệ số thời gian thực
python run.py --headless --duration 1800 --scenario morning --speed 1
```

TraCI dùng TCP cục bộ; trong sandbox chặn loopback cần cho phép lệnh kiểm thử kết nối cục bộ. Không cần mở dịch vụ ra mạng ngoài hoặc thay đổi tường lửa.

Kết quả nghiệm thu gần nhất nằm trong [`docs/acceptance.json`](docs/acceptance.json): 25 kiểm thử Python, 7 kiểm thử web và bài kiểm tra HTTP/WebSocket/SUMO. Bài chạy trung bình 30 phút đạt khoảng 26× thời gian thực, không va chạm/teleport; có một cảnh báo phanh khẩn cấp được giữ trong báo cáo. Ảnh kiểm tra: [đường nối](docs/roads-updated.png), [xe máy đầu tiên](docs/start-focused.png), [chỉ người đi bộ](docs/pedestrian-focused.png).

Nguồn tham khảo: [HUST về khu Bách–Kinh–Xây](https://library.hust.edu.vn/vi/node/832), [SUMO OSM import](https://sumo.dlr.de/docs/Networks/Import/OpenStreetMap.html), [SUMO pedestrians](https://sumo.dlr.de/docs/Simulation/Pedestrians.html), [SUMO sublane](https://sumo.dlr.de/docs/Simulation/SublaneModel.html), [Overture Buildings](https://docs.overturemaps.org/guides/buildings/). Bản đồ ghi nguồn © OpenStreetMap contributors · Overture Maps Foundation.
