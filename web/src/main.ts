import './style.css';
import { TrafficScene } from './scene.ts';
import type { Demand, Kind, MapData, State } from './types.ts';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="topbar">
    <h1>Mô phỏng giao thông Bách–Kinh–Xây</h1>
    <span class="connection" id="connection" role="status"><i></i> Đang kết nối</span>
  </header>
  <main class="workspace">
    <aside class="sidebar" aria-label="Điều khiển mô phỏng">
      <h2>Điều khiển mô phỏng</h2>
      <div class="session-row"><span><i id="session-dot"></i><strong id="session-status">Chưa bắt đầu</strong></span><span id="sim-time">00:00</span></div>
      <div class="play-controls"><button id="start" class="primary">Bắt đầu</button><button id="pause" disabled>Tạm dừng</button><button id="reset" disabled>Đặt lại</button></div>
      <div class="divider"></div>
      <form id="demand-form">
        <h2>Lưu lượng</h2>
        <p class="section-help">Tổng số lượt khởi hành toàn mạng mỗi giờ.</p>
        <div class="presets" aria-label="Kịch bản lưu lượng"><button type="button" data-preset="low">Thưa</button><button type="button" data-preset="normal" class="selected">Trung bình</button><button type="button" data-preset="high">Đông</button></div>
        <label class="demand-field"><span><i class="legend-dot motorcycle"></i>Xe máy <small>xe/giờ</small></span><input id="motorcycle" name="motorcycle" type="number" min="0" max="20000" step="1" value="1200" required inputmode="numeric" /></label>
        <label class="demand-field"><span><i class="legend-dot car"></i>Ô tô <small>xe/giờ</small></span><input id="car" name="car" type="number" min="0" max="20000" step="1" value="300" required inputmode="numeric" /></label>
        <label class="demand-field"><span><i class="legend-dot pedestrian"></i>Người đi bộ <small>người/giờ</small></span><input id="pedestrian" name="pedestrian" type="number" min="0" max="20000" step="1" value="600" required inputmode="numeric" /></label>
        <button type="submit" id="apply" class="apply-button">Áp dụng lưu lượng</button>
        <p class="field-help">Mức mới áp dụng cho lượt khởi hành tiếp theo. Nhập 0 để ngừng phát sinh mới.</p>
      </form>
      <details class="settings"><summary>Tùy chọn tái lập</summary><label class="seed-field" for="seed">Seed <input id="seed" type="number" min="0" max="2147483647" step="1" value="42" required /></label><p class="field-help">Đổi trước khi bắt đầu phiên mới. Cùng seed và thao tác điều khiển cho kết quả lặp lại.</p></details>
      <div class="divider"></div>
      <h2>Đang hoạt động</h2>
      <div class="active-metrics"><div><span><i class="legend-dot motorcycle"></i>Xe máy</span><strong id="active-motorcycle">0</strong></div><div><span><i class="legend-dot car"></i>Ô tô</span><strong id="active-car">0</strong></div><div><span><i class="legend-dot pedestrian"></i>Đi bộ</span><strong id="active-pedestrian">0</strong></div></div>
      <details class="settings"><summary>Thống kê chi tiết</summary><dl class="detail-metrics"><div><dt>Xe chờ vào mạng</dt><dd id="pending">0</dd></div><div><dt>Xe thực vào trong 60 giây</dt><dd id="inserted">0</dd></div><div><dt>Xe đang dừng</dt><dd id="halting">0</dd></div><div><dt>Tốc độ trung bình</dt><dd><span id="speed">0.0</span> <small>km/h</small></dd></div></dl></details>
      <p class="notice">Lưu lượng giả định, chưa hiệu chỉnh theo thực địa.</p>
    </aside>
    <section class="map-panel" aria-label="Bản đồ mô phỏng 3D">
      <div id="map"></div>
      <div id="map-loading" class="map-loading" role="status"><span class="spinner"></span> Đang tải bản đồ…</div>
      <div class="map-tools"><button id="home" title="Trở về góc nhìn ban đầu">Góc nhìn mặc định</button><button id="top-view" title="Nhìn từ trên xuống">Nhìn từ trên</button><label><input id="buildings" type="checkbox" checked /> Khối nhà</label><label><input id="labels" type="checkbox" checked /> Địa danh</label></div>
      <div class="compass" aria-label="Hướng bắc"><span>Bắc</span><div>↑</div></div>
      <div class="map-footer"><span>Kéo để xoay · Cuộn để thu phóng · Chuột phải để dịch chuyển</span><span id="map-summary"></span><span>© OpenStreetMap contributors · Overture Maps Foundation</span></div>
      <div id="message" class="message" role="status" aria-live="polite" hidden></div>
    </section>
  </main>
`;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const presets: Record<string, Demand> = {
  low: { motorcycle: 600, car: 150, pedestrian: 300 },
  normal: { motorcycle: 1200, car: 300, pedestrian: 600 },
  high: { motorcycle: 2400, car: 600, pedestrian: 1200 },
};
const kinds: Kind[] = ['motorcycle', 'car', 'pedestrian'];
const format = new Intl.NumberFormat('vi-VN');
let scene: TrafficScene | undefined;
let socket: WebSocket | undefined;
let status: State['status'] = 'idle';
let latest: State | undefined;
let connected = false;
let demandDirty = false;
let seedDirty = false;
let messageTimer = 0;
let reconnectTimer = 0;
let closing = false;

function showMessage(message: string, error = false, persistent = false) {
  clearTimeout(messageTimer);
  el('message').textContent = message;
  el('message').classList.toggle('error', error);
  el('message').hidden = false;
  if (!persistent) messageTimer = window.setTimeout(() => { el('message').hidden = true; }, 5000);
}

function refreshButtons() {
  el<HTMLButtonElement>('start').disabled = !connected || status === 'running' || status === 'paused';
  el<HTMLButtonElement>('pause').disabled = !connected || !['running', 'paused'].includes(status);
  el<HTMLButtonElement>('reset').disabled = !connected || status === 'idle';
  el<HTMLButtonElement>('apply').disabled = !connected;
  el<HTMLButtonElement>('pause').textContent = status === 'paused' ? 'Tiếp tục' : 'Tạm dừng';
  el<HTMLInputElement>('seed').disabled = status === 'running' || status === 'paused';
}

function readDemand(): Demand | null {
  const demand = Object.fromEntries(kinds.map((kind) => [kind, Number(el<HTMLInputElement>(kind).value)])) as Demand;
  if (kinds.some((kind) => !el<HTMLInputElement>(kind).value.trim() || !Number.isFinite(demand[kind]) || demand[kind] < 0 || demand[kind] > 20000)) {
    showMessage('Nhập lưu lượng từ 0 đến 20.000 cho từng nhóm.', true); return null;
  }
  return demand;
}

function send(command: string, extra: object = {}): boolean {
  if (socket?.readyState !== WebSocket.OPEN) { showMessage('Chưa kết nối máy chủ SUMO. Hãy chạy chế độ web của chương trình Python.', true); return false; }
  socket.send(JSON.stringify({ command, ...extra }));
  return true;
}

function renderState(state: State) {
  const newMessage = state.message && (state.message !== latest?.message || state.status !== latest?.status);
  status = state.status;
  latest = state;
  const seconds = Math.floor(state.simTime);
  el('sim-time').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  el('session-status').textContent = { idle: 'Chưa bắt đầu', running: 'Đang mô phỏng', paused: 'Đã tạm dừng', error: 'Mô phỏng dừng do lỗi' }[status];
  el('session-dot').className = status;
  kinds.forEach((kind) => { el(`active-${kind}`).textContent = format.format(state.metrics.active[kind]); });
  el('pending').textContent = format.format(state.metrics.pending);
  el('inserted').textContent = format.format(state.metrics.insertedLast60);
  el('halting').textContent = format.format(state.metrics.halting);
  el('speed').textContent = (state.metrics.meanSpeed * 3.6).toFixed(1);
  if (!demandDirty) kinds.forEach((kind) => { el<HTMLInputElement>(kind).value = String(state.demand[kind]); });
  const seedInput = el<HTMLInputElement>('seed');
  if (seedDirty && seedInput.value.trim() && Number(seedInput.value) === state.seed) seedDirty = false;
  if (!seedDirty && document.activeElement !== seedInput) seedInput.value = String(state.seed);
  scene?.update(state);
  refreshButtons();
  if (newMessage) showMessage(state.message!, status === 'error', status === 'error');
}

function connect() {
  const hostname = window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname;
  socket = new WebSocket(`ws://${hostname}:8765`);
  socket.onopen = () => {
    connected = true; scene?.setConnected(true);
    el('connection').innerHTML = '<i></i> SUMO đã kết nối';
    el('connection').classList.add('online');
    el('message').hidden = true;
    refreshButtons();
  };
  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'error') showMessage(data.message, true);
      else if (data.type === 'state') renderState(data as State);
    } catch { showMessage('Không đọc được trạng thái mô phỏng từ máy chủ.', true); }
  };
  socket.onclose = () => {
    connected = false; scene?.setConnected(false);
    el('connection').innerHTML = '<i></i> Chưa kết nối SUMO';
    el('connection').classList.remove('online');
    refreshButtons();
    showMessage('Chưa kết nối máy chủ Python tại cổng 8765. Bản đồ vẫn xem được; chuyển động dừng cho đến khi kết nối lại.', false, true);
    if (!closing) reconnectTimer = window.setTimeout(connect, 2500);
  };
  socket.onerror = () => { socket?.close(); };
}

document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((button) => button.addEventListener('click', () => {
  const demand = presets[button.dataset.preset!];
  kinds.forEach((kind) => { el<HTMLInputElement>(kind).value = String(demand[kind]); });
  demandDirty = true;
  document.querySelectorAll('[data-preset]').forEach((item) => item.classList.toggle('selected', item === button));
}));
kinds.forEach((kind) => el(kind).addEventListener('input', () => {
  demandDirty = true;
  document.querySelectorAll('[data-preset]').forEach((item) => item.classList.remove('selected'));
}));
el('seed').addEventListener('input', () => { seedDirty = true; });
el('demand-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const demand = readDemand();
  if (!demand) return;
  if (send('set_demand', { demand })) {
    demandDirty = false;
    showMessage('Đã gửi lưu lượng. Mức mới có hiệu lực từ bước mô phỏng tiếp theo.');
  }
});
el('start').addEventListener('click', () => {
  const demand = readDemand(), seed = Number(el<HTMLInputElement>('seed').value);
  if (!demand) return;
  if (!el<HTMLInputElement>('seed').value.trim() || !Number.isInteger(seed) || seed < 0 || seed > 2147483647) { showMessage('Seed phải là số nguyên từ 0 đến 2147483647.', true); return; }
  demandDirty = false; send('start', { seed, demand });
});
el('pause').addEventListener('click', () => send(status === 'paused' ? 'resume' : 'pause'));
el('reset').addEventListener('click', () => { demandDirty = false; send('reset'); });
el('home').addEventListener('click', () => scene?.home());
el('top-view').addEventListener('click', () => scene?.home(true));
el('buildings').addEventListener('change', () => scene?.setBuildings(el<HTMLInputElement>('buildings').checked));
el('labels').addEventListener('change', () => scene?.setLabels(el<HTMLInputElement>('labels').checked));

async function initMap() {
  try {
    scene = new TrafficScene(el('map'), (radians) => {
      const arrow = document.querySelector<HTMLElement>('.compass > div');
      if (arrow) arrow.style.transform = `rotate(${radians}rad)`;
    });
    const response = await fetch('/map.json');
    if (!response.ok) throw new Error('Thiếu dữ liệu map.json; hãy chạy bước tạo mạng đường.');
    const data: MapData = await response.json();
    if (!Array.isArray(data.origin) || !Array.isArray(data.roads)) throw new Error('Dữ liệu bản đồ không hợp lệ.');
    scene.load(data);
    scene.setConnected(connected);
    if (latest) scene.update(latest);
    el('map-loading').hidden = true;
    el('map-summary').textContent = `${format.format(data.buildings.length)} công trình · ${format.format(data.roads.length)} đoạn làn`;
  } catch (error) {
    el('map-loading').textContent = error instanceof Error ? error.message : 'Không khởi tạo được WebGL. Hãy bật tăng tốc phần cứng của trình duyệt.';
    el('map-loading').classList.add('failed');
  }
}

window.addEventListener('beforeunload', () => { closing = true; clearTimeout(reconnectTimer); socket?.close(); scene?.dispose(); });
refreshButtons();
void initMap();
connect();
