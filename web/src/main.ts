import './style.css';
import { TrafficScene } from './scene.ts';
import { networksMatch, Startup } from './startup.ts';
import type { Demand, Kind, MapData, State } from './types.ts';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="topbar">
    <h1>Mô phỏng giao thông Bách–Kinh–Xây</h1>
    <span class="connection" id="connection" role="status"><i></i> Đang kết nối</span>
  </header>
  <main class="workspace">
    <aside class="sidebar" id="sidebar" aria-label="Điều khiển mô phỏng">
      <div class="sidebar-header">
        <h2>Điều khiển mô phỏng</h2>
        <button type="button" id="sidebar-close" class="sidebar-close-btn" title="Thu gọn thanh điều khiển" aria-label="Thu gọn thanh điều khiển">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <div class="session-row"><span><i id="session-dot"></i><strong id="session-status">Chưa bắt đầu</strong></span><span id="sim-time">00:00</span></div>
      <div class="play-controls"><button id="start" class="primary">Bắt đầu</button><button id="pause" disabled>Tạm dừng</button><button id="reset" disabled>Đặt lại</button></div>
      <p id="control-feedback" class="control-feedback" role="status" aria-live="polite">Đang tải bản đồ và kết nối máy chủ.</p>
      <div class="running-summary"><span>Trong mạng: <strong id="active-total">0</strong></span><span>Lượt đã phát: <strong id="issued-total">0</strong></span></div>
      <button id="find-entity" class="find-button" disabled>Tìm phương tiện</button>
      <div class="divider"></div>
      <form id="demand-form">
        <h2>Lưu lượng</h2>
        <p class="section-help">Tổng số lượt khởi hành toàn mạng mỗi giờ.</p>
        <div class="presets" aria-label="Kịch bản lưu lượng"><button type="button" data-preset="low">Thưa</button><button type="button" data-preset="normal" class="selected">Trung bình</button><button type="button" data-preset="high">Đông</button></div>
        <label class="demand-field"><span><i class="legend-dot motorcycle"></i>Xe máy <small>xe/giờ</small></span><input id="motorcycle" name="motorcycle" type="number" min="0" max="100000" step="1" value="2400" required inputmode="numeric" /></label>
        <label class="demand-field"><span><i class="legend-dot car"></i>Ô tô <small>xe/giờ</small></span><input id="car" name="car" type="number" min="0" max="100000" step="1" value="600" required inputmode="numeric" /></label>
        <label class="demand-field"><span><i class="legend-dot pedestrian"></i>Người đi bộ <small>người/giờ</small></span><input id="pedestrian" name="pedestrian" type="number" min="0" max="100000" step="1" value="1200" required inputmode="numeric" /></label>
        <button type="submit" id="apply" class="apply-button">Áp dụng lưu lượng</button>
        <p class="field-help">Mức mới áp dụng cho lượt khởi hành tiếp theo. Nhập 0 để ngừng phát sinh mới.</p>
      </form>
      <details class="settings"><summary>Tùy chọn tái lập</summary><label class="seed-field" for="seed">Seed <input id="seed" type="number" min="0" max="2147483647" step="1" value="42" required /></label><p class="field-help">Đổi trước khi bắt đầu hoặc đặt lại phiên. Cùng seed và thao tác điều khiển cho kết quả lặp lại.</p></details>
      <div class="divider"></div>
      <h2>Đang hoạt động</h2>
      <div class="active-metrics"><div><span><i class="legend-dot motorcycle"></i>Xe máy</span><strong id="active-motorcycle">0</strong></div><div><span><i class="legend-dot car"></i>Ô tô</span><strong id="active-car">0</strong></div><div><span><i class="legend-dot pedestrian"></i>Đi bộ</span><strong id="active-pedestrian">0</strong></div></div>
      <details class="settings"><summary>Thống kê chi tiết</summary><dl class="detail-metrics"><div><dt>Xe chờ vào mạng</dt><dd id="pending">0</dd></div><div><dt>Xe thực vào trong 60 giây</dt><dd id="inserted">0</dd></div><div><dt>Xe đang dừng</dt><dd id="halting">0</dd></div><div><dt>Tốc độ trung bình</dt><dd><span id="speed">0.0</span> <small>km/h</small></dd></div><div><dt>Va chạm khuôn viên</dt><dd id="campus-collisions">0</dd></div></dl></details>
      <p class="notice">Lưu lượng giả định, chưa hiệu chỉnh theo thực địa.</p>
    </aside>
    <section class="map-panel" aria-label="Bản đồ mô phỏng 3D">
      <button type="button" id="sidebar-open" class="sidebar-open-btn" title="Mở thanh điều khiển" aria-label="Mở thanh điều khiển" hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      </button>
      <div id="map"></div>
      <div id="map-loading" class="map-loading" role="status"><span class="spinner"></span> Đang tải bản đồ…</div>
      <div class="map-tools"><button id="home" title="Trở về góc nhìn ban đầu">Góc nhìn mặc định</button><button id="top-view" title="Nhìn từ trên xuống">Nhìn từ trên</button><label><input id="buildings" type="checkbox" checked /> Khối nhà</label><label><input id="labels" type="checkbox" checked /> Địa danh</label></div>
      <div id="building-card" class="building-card" role="region" aria-label="Thông tin tòa nhà đang chọn" hidden>
        <div class="building-card-header">
          <div>
            <span id="building-badge" class="building-badge">ĐHBK Hà Nội</span>
            <h3 id="building-title">Tòa nhà</h3>
          </div>
          <button type="button" id="building-close" class="building-close-btn" title="Bỏ chọn tòa nhà" aria-label="Bỏ chọn tòa nhà">✕</button>
        </div>
        <div id="building-meta" class="building-meta"></div>
      </div>
      <div class="compass" aria-label="Hướng bắc"><span>Bắc</span><div>↑</div></div>
      <div class="map-footer"><span></span><span id="map-summary"></span><span></span></div>
      <div id="message" class="message" role="status" aria-live="polite" hidden></div>
    </section>
  </main>
`;

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const presets: Record<string, Demand> = {
  low: { motorcycle: 1200, car: 300, pedestrian: 600 },
  normal: { motorcycle: 2400, car: 600, pedestrian: 1200 },
  high: { motorcycle: 24000, car: 6000, pedestrian: 12000 },
};
const kinds: Kind[] = ['motorcycle', 'car', 'pedestrian'];
const format = new Intl.NumberFormat('vi-VN');
const startup = new Startup();
let scene: TrafficScene | undefined;
let socket: WebSocket | undefined;
let status: State['status'] = 'idle';
let latest: State | undefined;
let mapNetworkId: string | undefined;
let mapError = '';
let mismatchMessage = '';
let connected = false;
let demandDirty = false;
let seedDirty = false;
let messageTimer = 0;
let reconnectTimer = 0;
let closing = false;

function showMessage(message: string) {
  clearTimeout(messageTimer);
  el('message').textContent = message;
  el('message').hidden = false;
  messageTimer = window.setTimeout(() => { el('message').hidden = true; }, 5000);
}

function showError(message: string) {
  startup.fail(message);
  refreshControls();
}

function currentEntity() {
  return latest?.entities.find((entity) => entity.type !== 'pedestrian') || latest?.entities[0];
}

function refreshControls() {
  const busy = Boolean(startup.pending);
  const compatible = latest && networksMatch(mapNetworkId, latest.networkId) && !mismatchMessage;
  const blocked = !connected || !compatible || Boolean(mapError) || busy;
  el<HTMLButtonElement>('start').disabled = blocked || status === 'running' || status === 'paused';
  el<HTMLButtonElement>('pause').disabled = !connected || busy || !['running', 'paused'].includes(status) || (status === 'paused' && !compatible);
  el<HTMLButtonElement>('reset').disabled = blocked || status === 'idle';
  el<HTMLButtonElement>('apply').disabled = blocked;
  el<HTMLButtonElement>('find-entity').disabled = !compatible || !currentEntity() || busy;
  el<HTMLButtonElement>('start').textContent = startup.pending?.command === 'start' ? 'Đang khởi động…' : 'Bắt đầu';
  el<HTMLButtonElement>('reset').textContent = startup.pending?.command === 'reset' ? 'Đang đặt lại…' : 'Đặt lại';
  el<HTMLButtonElement>('pause').textContent = status === 'paused' ? 'Tiếp tục' : 'Tạm dừng';
  el<HTMLInputElement>('seed').disabled = busy;
  el('session-status').textContent = busy ? 'Đang khởi động SUMO' : { idle: 'Chưa bắt đầu', running: 'Đang mô phỏng', paused: 'Đã tạm dừng', error: 'Mô phỏng dừng do lỗi' }[status];
  el('session-dot').className = busy ? 'starting' : status;

  const error = mapError || mismatchMessage || startup.error;
  let feedback = error;
  if (!feedback) {
    if (!connected) feedback = 'Chưa kết nối máy chủ Python. Hãy chạy python run.py --web.';
    else if (!mapNetworkId) feedback = 'Đang tải bản đồ…';
    else if (!latest) feedback = 'Đang chờ trạng thái từ máy chủ…';
    else if (busy) feedback = startup.pending?.command === 'reset' ? 'Đang đặt lại mô phỏng. Vui lòng chờ phản hồi từ SUMO.' : 'Đang khởi động SUMO. Vui lòng chờ phản hồi.';
    else if (status === 'running') {
      const issued = kinds.reduce((sum, kind) => sum + latest!.metrics.issued[kind], 0);
      const active = latest.entities.length;
      const rates = kinds.map((kind) => latest!.demand[kind]).filter((rate) => rate > 0);
      if (!rates.length) feedback = 'Đang chạy với lưu lượng 0. Nhập lưu lượng rồi bấm Áp dụng để tạo lượt mới.';
      else if (!issued) feedback = `Đang chạy. Chờ lượt đầu tiên, khoảng ${Math.ceil(3600 / Math.max(...rates))} giây mô phỏng.`;
      else if (!active && latest.metrics.pending) feedback = `${format.format(latest.metrics.pending)} xe đang chờ đủ chỗ để vào mạng.`;
      else feedback = 'Mô phỏng đang chạy. Bấm Tìm phương tiện để xem ở gần.';
    } else if (status === 'paused') feedback = 'Đã tạm dừng. Bấm Tiếp tục để chạy tiếp.';
    else if (status === 'idle') feedback = 'Sẵn sàng. Bấm Bắt đầu để chạy mô phỏng.';
    else feedback = latest.message || 'SUMO dừng do lỗi.';
  }
  el('control-feedback').textContent = feedback;
  el('control-feedback').classList.toggle('error', Boolean(error));
  el('control-feedback').setAttribute('role', error ? 'alert' : 'status');
}

function readDemand(): Demand | null {
  const demand = Object.fromEntries(kinds.map((kind) => [kind, Number(el<HTMLInputElement>(kind).value)])) as Demand;
  if (kinds.some((kind) => !el<HTMLInputElement>(kind).value.trim() || !Number.isFinite(demand[kind]) || demand[kind] < 0 || demand[kind] > 100000)) {
    showError('Nhập lưu lượng từ 0 đến 100.000 cho từng nhóm.'); return null;
  }
  return demand;
}

function send(command: string, extra: object = {}): boolean {
  if (socket?.readyState !== WebSocket.OPEN) { showError('Chưa kết nối máy chủ Python. Hãy chạy python run.py --web.'); return false; }
  if (command !== 'pause' && (mismatchMessage || mapError || !latest || !networksMatch(mapNetworkId, latest.networkId))) {
    refreshControls(); return false;
  }
  socket.send(JSON.stringify({ command, ...extra }));
  return true;
}

function requestStartup(command: 'start' | 'reset', extra: object = {}) {
  if (!startup.begin(command, performance.now(), latest?.runId || null)) return;
  refreshControls();
  if (!send(command, extra)) startup.fail(startup.error || 'Không thể gửi yêu cầu khởi động. Kiểm tra bản đồ và kết nối máy chủ.');
  refreshControls();
}

function renderState(state: State) {
  status = state.status;
  latest = state;
  const seconds = Math.floor(state.simTime);
  el('sim-time').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  kinds.forEach((kind) => { el(`active-${kind}`).textContent = format.format(state.metrics.active[kind]); });
  el('active-total').textContent = format.format(kinds.reduce((sum, kind) => sum + state.metrics.active[kind], 0));
  el('issued-total').textContent = format.format(kinds.reduce((sum, kind) => sum + state.metrics.issued[kind], 0));
  el('pending').textContent = format.format(state.metrics.pending);
  el('inserted').textContent = format.format(state.metrics.insertedLast60);
  el('halting').textContent = format.format(state.metrics.halting);
  el('speed').textContent = (state.metrics.meanSpeed * 3.6).toFixed(1);
  el('campus-collisions').textContent = format.format(state.metrics.campusCollisions ?? 0);
  if (!demandDirty) kinds.forEach((kind) => { el<HTMLInputElement>(kind).value = String(state.demand[kind]); });
  const seedInput = el<HTMLInputElement>('seed');
  if (seedDirty && seedInput.value.trim() && Number(seedInput.value) === state.seed) seedDirty = false;
  if (!seedDirty && document.activeElement !== seedInput) seedInput.value = String(state.seed);

  if (mapNetworkId && !networksMatch(mapNetworkId, state.networkId)) {
    mismatchMessage = 'Bản đồ và mô phỏng đang dùng hai phiên bản mạng khác nhau. Tải lại trang và khởi động lại máy chủ trước khi chạy tiếp.';
    scene?.clearTraffic();
    startup.fail(mismatchMessage);
  } else if (mapNetworkId && !mismatchMessage) {
    scene?.update(state);
    const focus = startup.observe(state);
    if (focus) scene?.focus(focus);
  }
  refreshControls();
}

function connect() {
  const params = new URLSearchParams(window.location.search);
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const hostname = (window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname) || '127.0.0.1';
  socket = new WebSocket(params.get('ws') || `${protocol}://${hostname}:${params.get('wsPort') || '8765'}`);
  socket.onopen = () => {
    connected = true; scene?.setConnected(true);
    el('connection').innerHTML = '<i></i> Máy chủ đã kết nối';
    el('connection').classList.add('online');
    refreshControls();
  };
  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'error') showError(data.message);
      else if (data.type === 'state') renderState(data as State);
    } catch { showError('Không đọc được trạng thái mô phỏng từ máy chủ. Hãy tải lại trang.'); }
  };
  socket.onclose = () => {
    connected = false; scene?.setConnected(false);
    el('connection').innerHTML = '<i></i> Chưa kết nối máy chủ';
    el('connection').classList.remove('online');
    if (startup.pending) startup.fail('Mất kết nối trong khi khởi động SUMO. Kiểm tra cửa sổ Python rồi thử lại.');
    refreshControls();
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
  if (!demand || startup.pending) return;
  if (send('set_demand', { demand })) {
    demandDirty = false;
    startup.error = '';
    refreshControls();
    showMessage('Đã gửi lưu lượng. Mức mới có hiệu lực từ bước mô phỏng tiếp theo.');
  }
});
function readStartParams() {
  const demand = readDemand(), rawSeed = el<HTMLInputElement>('seed').value.trim(), seed = Number(rawSeed);
  if (!demand || startup.pending) return null;
  if (!rawSeed || !Number.isInteger(seed) || seed < 0 || seed > 2147483647) { showError('Seed phải là số nguyên từ 0 đến 2147483647.'); return null; }
  demandDirty = false;
  return { seed, demand };
}
el('start').addEventListener('click', () => { const params = readStartParams(); if (params) requestStartup('start', params); });
el('pause').addEventListener('click', () => {
  if (send(status === 'paused' ? 'resume' : 'pause')) { startup.error = ''; refreshControls(); }
});
el('reset').addEventListener('click', () => { const params = readStartParams(); if (params) requestStartup('reset', params); });
el('find-entity').addEventListener('click', () => {
  const entity = currentEntity();
  if (!entity || mismatchMessage) return;
  startup.cancelFocus();
  scene?.focus(entity);
});
el('home').addEventListener('click', () => { startup.cancelFocus(); scene?.home(); });
el('top-view').addEventListener('click', () => { startup.cancelFocus(); scene?.home(true); });
el('buildings').addEventListener('change', () => scene?.setBuildings(el<HTMLInputElement>('buildings').checked));
el('labels').addEventListener('change', () => scene?.setLabels(el<HTMLInputElement>('labels').checked));

const sidebar = el('sidebar');
const workspace = document.querySelector<HTMLElement>('.workspace');
const sidebarCloseBtn = el<HTMLButtonElement>('sidebar-close');
const sidebarOpenBtn = el<HTMLButtonElement>('sidebar-open');

function setSidebarCollapsed(collapsed: boolean) {
  if (!sidebar || !workspace || !sidebarOpenBtn) return;
  if (collapsed) {
    workspace.classList.add('sidebar-collapsed');
    sidebar.classList.add('collapsed');
    sidebar.setAttribute('aria-hidden', 'true');
    sidebarOpenBtn.hidden = false;
    sidebarOpenBtn.focus();
  } else {
    workspace.classList.remove('sidebar-collapsed');
    sidebar.classList.remove('collapsed');
    sidebar.removeAttribute('aria-hidden');
    sidebarOpenBtn.hidden = true;
    sidebarCloseBtn?.focus();
  }
  window.setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
  }, 300);
}

sidebarCloseBtn?.addEventListener('click', () => setSidebarCollapsed(true));
sidebarOpenBtn?.addEventListener('click', () => setSidebarCollapsed(false));
sidebar?.addEventListener('transitionend', (event) => {
  if (event.propertyName === 'margin-left') {
    window.dispatchEvent(new Event('resize'));
  }
});

const ARCHETYPE_LABELS: Record<string, string> = {
  hust_library: 'Thư viện trung tâm · Vách kính & lam chắn nắng',
  hust_lecture_hall: 'Giảng đường · Hành lang ngoài, lan can & phòng học',
  hust_modern_complex: 'Tổ hợp giảng đường & nghiên cứu đa tầng',
  hust_c1_admin: 'Khối hành chính & hội trường trung tâm',
  hust_dorm: 'Khu ký túc xá sinh viên',
  hust_sports: 'Nhà thi đấu & thể thao',
  hust_pavilion: 'Công trình dịch vụ / phụ trợ nội khu',
};

el('building-close')?.addEventListener('click', () => scene?.selectBuilding(null));
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') scene?.selectBuilding(null);
});

async function initMap() {
  try {
    scene = new TrafficScene(
      el('map'),
      (radians) => {
        const arrow = document.querySelector<HTMLElement>('.compass > div');
        if (arrow) arrow.style.transform = `rotate(${radians}rad)`;
      },
      () => startup.cancelFocus(),
      (building) => {
        const card = el('building-card');
        if (!card) return;
        if (!building) {
          card.hidden = true;
          return;
        }
        const isHust = Boolean(building.isHust);
        const height = building.height || 9;
        const levels = building.levels || Math.max(1, Math.round(height / (isHust ? 3.6 : 3)));
        const rawName = building.name?.trim();
        const title = rawName
          ? /^(D|C|B)\d/i.test(rawName)
            ? `Tòa ${rawName}`
            : rawName
          : isHust
            ? 'Công trình nội khu ĐHBK'
            : 'Công trình đô thị';
        el('building-title').textContent = title;
        const badge = el('building-badge');
        badge.textContent = isHust ? 'Khuôn viên ĐHBK Hà Nội' : 'Khu vực lân cận';
        badge.classList.toggle('is-hust', isHust);
        const desc = isHust && building.archetype ? ARCHETYPE_LABELS[building.archetype] || '' : '';
        el('building-meta').innerHTML = `
          <span><strong>Số tầng:</strong> ${levels} tầng</span>
          <span><strong>Chiều cao:</strong> ${height.toFixed(1)} m</span>
          ${building.parts?.length ? `<span><strong>Phân khối 3D:</strong> ${building.parts.length} khối</span>` : ''}
          ${desc ? `<span class="building-arch">${desc}</span>` : ''}
        `;
        card.hidden = false;
      },
    );
    const response = await fetch('/map.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Thiếu dữ liệu map.json; hãy chạy bước tạo mạng đường.');
    const data: MapData = await response.json();
    if (!Array.isArray(data.origin) || !Array.isArray(data.roads) || !Array.isArray(data.surfaces) || !data.surfaces.length || !data.networkId) {
      throw new Error('Bản đồ thiếu dữ liệu mặt đường hoặc phiên bản mạng. Chạy lại bước tạo mạng và tải lại trang.');
    }
    scene.load(data);
    mapNetworkId = data.networkId;
    scene.setConnected(connected);
    if (latest) renderState(latest);
    el('map-loading').hidden = true;
    el('map-summary').textContent = `${format.format(data.buildings.length)} công trình · ${format.format(data.roads.length)} đoạn làn`;
    refreshControls();
  } catch (error) {
    mapError = error instanceof Error ? error.message : 'Không khởi tạo được WebGL. Hãy bật tăng tốc phần cứng của trình duyệt.';
    el('map-loading').textContent = mapError;
    el('map-loading').classList.add('failed');
    refreshControls();
  }
}

const timeoutCheck = window.setInterval(() => { if (startup.expire(performance.now())) refreshControls(); }, 200);
window.addEventListener('beforeunload', () => { closing = true; clearTimeout(reconnectTimer); clearInterval(timeoutCheck); socket?.close(); scene?.dispose(); });
refreshControls();
void initMap();
connect();
