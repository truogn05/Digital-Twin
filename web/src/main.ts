import './style.css';
import {
  DEFAULT_SCENARIO,
  DEFAULT_SIM_SPEED,
  formatTransitionText,
  SCENARIO_ORDER,
  SCENARIOS,
  SIM_SPEEDS,
} from './scenarios.ts';
import { TrafficScene } from './scene.ts';
import type { StreetHudState } from './streetController.ts';
import { networksMatch, Startup } from './startup.ts';
import type { Demand, Kind, MapData, ScenarioId, SimSpeed, State, TlsGroup, TlsMode, TrafficLightState, TransitionState } from './types.ts';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="topbar">
    <h1>Mô phỏng giao thông cổng TĐN Bách Khoa </h1>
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
      <div class="play-controls"><button id="start" class="primary">Bắt đầu</button><button id="pause" disabled>Tạm dừng</button><button id="reset" title="Đặt lại mô phỏng về 00:00" disabled>Đặt lại</button></div>
      <div class="speed-row">
        <span>Tốc độ</span>
        <div class="speed-controls" role="group" aria-label="Tốc độ mô phỏng">${SIM_SPEEDS.map((speed) => `<button type="button" data-speed="${speed}"${speed === DEFAULT_SIM_SPEED ? ' class="selected"' : ''}>x${speed}</button>`).join('')}</div>
      </div>
      <p id="control-feedback" class="control-feedback" role="status" aria-live="polite">Đang tải bản đồ và kết nối máy chủ.</p>
      <div class="running-summary"><span>Trong mạng: <strong id="active-total">0</strong></span><span>Lượt đã phát: <strong id="issued-total">0</strong></span></div>
      <button id="find-entity" class="find-button" disabled>Tìm phương tiện</button>
      <div class="divider"></div>
      <h2>Kịch bản giao thông</h2>
      <p class="section-help">Chọn bối cảnh thời điểm quanh khuôn viên ĐHBK &amp; KTX.</p>
      <div class="scenarios" role="group" aria-label="Kịch bản giao thông">${SCENARIO_ORDER.map((id) => `<button type="button" data-scenario="${id}"${id === DEFAULT_SCENARIO ? ' class="selected"' : ''}>${SCENARIOS[id].label}</button>`).join('')}</div>
      <div id="scenario-note" class="scenario-note"></div>
      <div id="transition-banner" class="transition-banner" hidden><span id="transition-text"></span><div class="transition-track"><div id="transition-fill" class="transition-fill"></div></div></div>
      <details class="settings" id="custom-demand-details">
        <summary>Tùy chỉnh lưu lượng chi tiết</summary>
        <form id="demand-form">
          <label class="demand-field"><span><i class="legend-dot motorcycle"></i>Xe máy <small>xe/giờ</small></span><input id="motorcycle" name="motorcycle" type="number" min="0" max="100000" step="1" value="${SCENARIOS[DEFAULT_SCENARIO].demand.motorcycle}" required inputmode="numeric" /></label>
          <label class="demand-field"><span><i class="legend-dot car"></i>Ô tô <small>xe/giờ</small></span><input id="car" name="car" type="number" min="0" max="100000" step="1" value="${SCENARIOS[DEFAULT_SCENARIO].demand.car}" required inputmode="numeric" /></label>
          <label class="demand-field"><span><i class="legend-dot pedestrian"></i>Người đi bộ <small>người/giờ</small></span><input id="pedestrian" name="pedestrian" type="number" min="0" max="100000" step="1" value="${SCENARIOS[DEFAULT_SCENARIO].demand.pedestrian}" required inputmode="numeric" /></label>
          <button type="submit" id="apply" class="apply-button">Áp dụng lưu lượng</button>
          <p class="field-help">Mức mới áp dụng cho lượt khởi hành tiếp theo. Nhập 0 để ngừng phát sinh mới.</p>
        </form>
      </details>
      <details class="settings"><summary>Tùy chọn tái lập</summary><label class="seed-field" for="seed">Seed <input id="seed" type="number" min="0" max="2147483647" step="1" value="42" required /></label><p class="field-help">Đổi trước khi bắt đầu hoặc đặt lại phiên. Cùng seed và thao tác điều khiển cho kết quả lặp lại.</p></details>
      <div class="divider"></div>
      <h2>Đèn giao thông ngã tư TĐN</h2>
      <p class="section-help">Chọn chế độ điều phối hoặc bấm chọn trực tiếp hướng ưu tiên đèn xanh.</p>
      <div class="tls-modes" role="group" aria-label="Chế độ đèn ngã tư TĐN">
        <button type="button" data-tls-mode="fixed" class="selected">Tự động</button>
        <button type="button" data-tls-mode="adaptive" title="Tự cân chỉnh thời lượng xanh theo hàng chờ thực tế để giảm tắc">Thông minh</button>
        <button type="button" data-tls-mode="manual" title="Giữ xanh thủ công theo hướng bạn chọn">Thủ công</button>
      </div>
      <div class="tls-status" id="tls-status" role="status" aria-live="polite">
        <span class="tls-status-main"><i class="tls-dot" id="tls-dot"></i><strong id="tls-active-label">Trục TĐN (B–N)</strong></span>
        <span class="tls-timer" id="tls-timer">Chu kỳ 62s</span>
      </div>
      <div class="tls-phases" role="group" aria-label="Ưu tiên pha xanh tại ngã tư TĐN">
        <button type="button" class="tls-phase-btn" data-tls-phase="tdn"><span class="tls-phase-name">Trục TĐN (B–N)</span><span class="tls-phase-queue" id="tls-q-tdn">Chờ: 0 xe</span></button>
        <button type="button" class="tls-phase-btn" data-tls-phase="campus"><span class="tls-phase-name">Cổng ĐHBK ra</span><span class="tls-phase-queue" id="tls-q-campus">Chờ: 0 xe</span></button>
        <button type="button" class="tls-phase-btn" data-tls-phase="ktx"><span class="tls-phase-name">Nhánh KTX vào</span><span class="tls-phase-queue" id="tls-q-ktx">Chờ: 0 xe</span></button>
        <button type="button" class="tls-phase-btn" data-tls-phase="ped"><span class="tls-phase-name">Đi bộ 4 hướng</span><span class="tls-phase-queue" id="tls-q-ped">Chờ: 0 ng</span></button>
      </div>
      <button type="button" id="tls-next" class="tls-next-btn">Chuyển sang pha tiếp theo →</button>
      <details class="settings" id="tls-timing-details">
        <summary>Tùy chỉnh thời lượng đèn xanh</summary>
        <form id="tls-timing-form">
          <label class="demand-field"><span>Trục đường TĐN <small>giây</small></span><input id="tls-dur-tdn" type="number" min="6" max="60" step="1" value="24" required inputmode="numeric" /></label>
          <label class="demand-field"><span>Cổng TĐN ra <small>giây</small></span><input id="tls-dur-campus" type="number" min="6" max="60" step="1" value="18" required inputmode="numeric" /></label>
          <label class="demand-field"><span>Cổng KTX  <small>giây</small></span><input id="tls-dur-ktx" type="number" min="6" max="60" step="1" value="10" required inputmode="numeric" /></label>
          <label class="demand-field"><span>Đi bộ <small>giây</small></span><input id="tls-dur-ped" type="number" min="6" max="30" step="1" value="10" required inputmode="numeric" /></label>
          <div class="tls-timing-actions">
            <button type="submit" id="tls-apply-timing" class="apply-button">Áp dụng chu kỳ</button>
            <button type="button" id="tls-reset-timing">Mặc định</button>
          </div>
          <p class="field-help">Áp dụng ngay cho đèn TĐN mà không cần đặt lại mô phỏng (đèn chuyển qua pha vàng an toàn 3s).</p>
        </form>
      </details>
      <div class="divider"></div>
      <h2>Đang hoạt động</h2>
      <div class="active-metrics"><div><span><i class="legend-dot motorcycle"></i>Xe máy</span><strong id="active-motorcycle">0</strong></div><div><span><i class="legend-dot car"></i>Ô tô</span><strong id="active-car">0</strong></div><div><span><i class="legend-dot pedestrian"></i>Đi bộ</span><strong id="active-pedestrian">0</strong></div></div>
      <details class="settings"><summary>Thống kê chi tiết</summary><dl class="detail-metrics"><div><dt>Xe chờ vào mạng</dt><dd id="pending">0</dd></div><div><dt>Xe thực vào trong 60 giây</dt><dd id="inserted">0</dd></div><div><dt>Xe đang dừng</dt><dd id="halting">0</dd></div><div><dt>Tốc độ trung bình</dt><dd><span id="speed">0.0</span> <small>km/h</small></dd></div><div><dt>Va chạm khuôn viên</dt><dd id="campus-collisions">0</dd></div></dl></details>
      <p class="notice">Lưu lượng giả định.</p>
    </aside>
    <section class="map-panel" aria-label="Bản đồ mô phỏng 3D">
      <button type="button" id="sidebar-open" class="sidebar-open-btn" title="Mở thanh điều khiển" aria-label="Mở thanh điều khiển" hidden>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      </button>
      <div id="map"></div>
      <div id="map-loading" class="map-loading" role="status"><span class="spinner"></span> Đang tải bản đồ…</div>
      <div class="map-tools"><button id="home" title="Trở về góc nhìn ban đầu">Góc nhìn mặc định</button><button id="top-view" title="Nhìn từ trên xuống">Nhìn từ trên</button><button type="button" id="street-mode" class="street-mode-btn" title="Chế độ đường phố — điều khiển nhân vật góc nhìn thứ 3 (WASD + Chuột)" aria-pressed="false" disabled><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.5" r="2.2"></circle><path d="M12 7.5v5.5"></path><path d="M8.5 10.5l3.5-1.5 3.5 1.5"></path><path d="M12 13l-2.6 6.5"></path><path d="M12 13l2.6 6.5"></path></svg><span>Đường phố</span></button><label><input id="buildings" type="checkbox" checked /> Khối nhà</label><label><input id="labels" type="checkbox" checked /> Địa danh</label></div>
      <div id="street-hud" class="street-hud" hidden aria-live="polite">
        <div class="street-hud-top">
          <span class="street-floor-pill"><i class="street-player-dot"></i><strong id="street-floor">Vỉa hè · Cổng TĐN</strong></span>
          <span id="street-lock-hint" class="street-lock-hint">Bấm bản đồ để xoay chuột 360° (hoặc kéo chuột)</span>
          <div class="street-hud-actions">
            <button type="button" id="street-respawn" title="Đưa nhân vật về bên trái cổng TĐN (phím R)">Về cổng TĐN (R)</button>
            <button type="button" id="street-exit" class="street-exit-btn" title="Thoát chế độ đường phố">Thoát</button>
          </div>
        </div>
        <div id="street-toast" class="street-toast" hidden></div>
        <div id="street-prompt" class="street-prompt" hidden></div>
        <div class="street-keys" aria-label="Phím điều khiển chế độ đường phố">
          <span><kbd>WASD</kbd> Di chuyển</span>
          <span><kbd>Chuột</kbd> Xoay góc nhìn</span>
          <span><kbd>Space</kbd> Nhảy</span>
          <span><kbd>Shift</kbd> Ngồi / Đứng</span>
          <span id="street-sprint-chip"><kbd>F</kbd> Chạy</span>
          <span><kbd>R</kbd> Về cổng</span>
        </div>
      </div>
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
let tlsTimingDirty = false;
let activeScenario: ScenarioId = DEFAULT_SCENARIO;
let activeSpeed: SimSpeed = DEFAULT_SIM_SPEED;
let activeTlsMode: TlsMode = 'fixed';
const TLS_GROUPS: TlsGroup[] = ['tdn', 'campus', 'ktx', 'ped'];
const TLS_DEFAULT_DURATIONS: Record<TlsGroup, number> = { tdn: 24, campus: 18, ktx: 10, ped: 10 };
const TLS_LABELS: Record<TlsGroup, string> = {
  tdn: 'Trục TĐN (B–N)',
  campus: 'Cổng ĐHBK ra',
  ktx: 'Nhánh KTX vào',
  ped: 'Đi bộ 4 hướng',
};
let pendingScenario: { id: ScenarioId; since: number } | null = null;
let pendingSpeed: { speed: SimSpeed; since: number } | null = null;
let messageTimer = 0;
let reconnectTimer = 0;
let closing = false;

function isSocketCompatible(): boolean {
  return (
    socket?.readyState === WebSocket.OPEN &&
    !mismatchMessage &&
    !mapError &&
    Boolean(latest) &&
    networksMatch(mapNetworkId, latest!.networkId)
  );
}

function renderScenarioUi() {
  document.querySelectorAll<HTMLButtonElement>('[data-scenario]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.scenario === activeScenario);
  });
  const info = SCENARIOS[activeScenario];
  const note = el('scenario-note');
  note.innerHTML = '<strong class="scenario-time"></strong><span class="scenario-summary"></span>';
  note.querySelector('.scenario-time')!.textContent = info.timeRange;
  note.querySelector('.scenario-summary')!.textContent = info.summary;
}

function renderSpeedUi() {
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((button) => {
    button.classList.toggle('selected', Number(button.dataset.speed) === activeSpeed);
  });
}

function renderTrafficLightUi(tls: TrafficLightState | undefined) {
  if (tls) {
    activeTlsMode = tls.mode;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-tls-mode]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.tlsMode === activeTlsMode);
  });
  const dot = el('tls-dot');
  const labelEl = el('tls-active-label');
  const timerEl = el('tls-timer');
  if (!tls) {
    dot.classList.remove('yellow');
    labelEl.textContent = TLS_LABELS.tdn;
    timerEl.textContent = activeTlsMode === 'adaptive' ? 'Thông minh' : activeTlsMode === 'manual' ? 'Thủ công' : 'Tự động';
    return;
  }
  dot.classList.toggle('yellow', tls.isTransition);
  if (tls.isTransition && tls.pendingGroup) {
    labelEl.textContent = `Vàng → ${TLS_LABELS[tls.pendingGroup]}`;
  } else if (tls.isTransition) {
    labelEl.textContent = `${TLS_LABELS[tls.activeGroup]} (chuyển)`;
  } else {
    labelEl.textContent = TLS_LABELS[tls.activeGroup];
  }
  if (tls.isTransition && tls.remaining !== null) {
    timerEl.textContent = `Chuyển ${Math.ceil(tls.remaining)}s`;
  } else if (tls.mode === 'manual') {
    timerEl.textContent = `Giữ xanh · ${Math.floor(tls.elapsed)}s`;
  } else if (tls.mode === 'adaptive') {
    timerEl.textContent = `Thông minh · ${Math.floor(tls.elapsed)}s`;
  } else if (tls.remaining !== null) {
    timerEl.textContent = `Còn ${Math.ceil(tls.remaining)}s`;
  } else {
    timerEl.textContent = 'Chu kỳ cố định';
  }
  TLS_GROUPS.forEach((group) => {
    const q = tls.queues[group] ?? 0;
    el(`tls-q-${group}`).textContent = group === 'ped' ? `Chờ: ${format.format(q)} ng` : `Chờ: ${format.format(q)} xe`;
    const btn = document.querySelector<HTMLButtonElement>(`[data-tls-phase="${group}"]`);
    if (btn) {
      btn.classList.toggle('active-green', !tls.isTransition && tls.activeGroup === group);
      btn.classList.toggle('active-yellow', tls.isTransition && tls.activeGroup === group);
      btn.classList.toggle('pending-target', tls.pendingGroup === group && tls.activeGroup !== group);
    }
    if (!tlsTimingDirty) {
      const input = el<HTMLInputElement>(`tls-dur-${group}`);
      if (document.activeElement !== input) {
        input.value = String(Math.round(tls.durations[group] ?? TLS_DEFAULT_DURATIONS[group]));
      }
    }
  });
}

function renderTransition(transition: TransitionState | null | undefined) {
  const banner = el('transition-banner');
  const text = formatTransitionText(transition);
  if (!text || !transition) {
    banner.hidden = true;
    el('transition-text').textContent = '';
    el('transition-fill').style.width = '0%';
    return;
  }
  const pct = Number.isFinite(transition.progress)
    ? Math.max(0, Math.min(100, Math.round(transition.progress * 100)))
    : 0;
  banner.hidden = false;
  el('transition-text').textContent = text;
  el('transition-fill').style.width = `${pct}%`;
}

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
  el<HTMLButtonElement>('tls-apply-timing').disabled = blocked;
  el<HTMLButtonElement>('tls-reset-timing').disabled = blocked;
  el<HTMLButtonElement>('tls-next').disabled = blocked || status === 'idle';
  document.querySelectorAll<HTMLButtonElement>('[data-tls-mode], [data-tls-phase]').forEach((btn) => {
    btn.disabled = blocked;
  });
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
  if (send(command, extra)) demandDirty = false;
  else startup.fail(startup.error || 'Không thể gửi yêu cầu khởi động. Kiểm tra bản đồ và kết nối máy chủ.');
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

  if (state.scenario && SCENARIOS[state.scenario]) {
    if (pendingScenario && (state.scenario === pendingScenario.id || performance.now() - pendingScenario.since >= 1500)) {
      pendingScenario = null;
    }
    if (!pendingScenario && activeScenario !== state.scenario) {
      activeScenario = state.scenario;
      renderScenarioUi();
    }
  }
  if (state.simSpeed && SIM_SPEEDS.includes(state.simSpeed)) {
    if (pendingSpeed && (state.simSpeed === pendingSpeed.speed || performance.now() - pendingSpeed.since >= 1500)) {
      pendingSpeed = null;
    }
    if (!pendingSpeed && activeSpeed !== state.simSpeed) {
      activeSpeed = state.simSpeed;
      renderSpeedUi();
    }
  }
  renderTransition(state.transition);
  renderTrafficLightUi(state.trafficLight);

  if (!demandDirty && !pendingScenario) {
    kinds.forEach((kind) => { el<HTMLInputElement>(kind).value = String(Math.round(state.demand[kind])); });
  }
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

document.querySelectorAll<HTMLButtonElement>('[data-scenario]').forEach((button) => button.addEventListener('click', () => {
  const id = button.dataset.scenario as ScenarioId;
  if (!SCENARIOS[id]) return;
  activeScenario = id;
  const demand = SCENARIOS[id].demand;
  kinds.forEach((kind) => { el<HTMLInputElement>(kind).value = String(demand[kind]); });
  renderScenarioUi();
  if (isSocketCompatible()) {
    if (send('set_scenario', { scenario: id })) {
      pendingScenario = { id, since: performance.now() };
      demandDirty = false;
      if (status === 'running') {
        showMessage(`Đang chuyển tiếp sang ${SCENARIOS[id].label}.`);
      }
    }
  } else if (!connected || status === 'idle') {
    demandDirty = false;
  }
}));
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((button) => button.addEventListener('click', () => {
  const simSpeed = Number(button.dataset.speed) as SimSpeed;
  if (!SIM_SPEEDS.includes(simSpeed)) return;
  activeSpeed = simSpeed;
  renderSpeedUi();
  if (isSocketCompatible() && send('set_speed', { simSpeed })) {
    pendingSpeed = { speed: simSpeed, since: performance.now() };
  }
}));
kinds.forEach((kind) => el(kind).addEventListener('input', () => { demandDirty = true; }));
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

document.querySelectorAll<HTMLButtonElement>('[data-tls-mode]').forEach((button) => button.addEventListener('click', () => {
  const mode = button.dataset.tlsMode as TlsMode;
  if (!mode || startup.pending) return;
  activeTlsMode = mode;
  renderTrafficLightUi(latest?.trafficLight ? { ...latest.trafficLight, mode } : undefined);
  if (isSocketCompatible() && send('set_tls', { mode })) {
    const label = mode === 'adaptive' ? 'Thông minh (chống tắc)' : mode === 'manual' ? 'Thủ công' : 'Tự động';
    showMessage(`Đèn ngã tư TĐN: chế độ ${label}.`);
  }
}));

document.querySelectorAll<HTMLButtonElement>('[data-tls-phase]').forEach((button) => button.addEventListener('click', () => {
  const phase = button.dataset.tlsPhase as TlsGroup;
  if (!phase || startup.pending) return;
  activeTlsMode = 'manual';
  if (isSocketCompatible() && send('set_tls', { mode: 'manual', phase })) {
    showMessage(`Đèn TĐN ưu tiên xanh: ${TLS_LABELS[phase]}.`);
  }
}));

el('tls-next').addEventListener('click', () => {
  if (startup.pending) return;
  if (isSocketCompatible() && send('set_tls', { phase: 'next' })) {
    showMessage('Đèn TĐN đang chuyển sang pha tiếp theo.');
  }
});

TLS_GROUPS.forEach((group) => {
  el(`tls-dur-${group}`).addEventListener('input', () => { tlsTimingDirty = true; });
});

el('tls-timing-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (startup.pending) return;
  const durations = {} as Record<TlsGroup, number>;
  for (const group of TLS_GROUPS) {
    const raw = el<HTMLInputElement>(`tls-dur-${group}`).value.trim();
    const val = Number(raw);
    const maxVal = group === 'ped' ? 30 : 60;
    if (!raw || !Number.isFinite(val) || val < 6 || val > maxVal) {
      showError(`Thời lượng pha ${TLS_LABELS[group]} phải từ 6 đến ${maxVal} giây.`);
      return;
    }
    durations[group] = Math.round(val);
  }
  if (send('set_tls', { mode: 'fixed', durations })) {
    tlsTimingDirty = false;
    activeTlsMode = 'fixed';
    startup.error = '';
    refreshControls();
    showMessage('Đã cập nhật chu kỳ đèn xanh ngã tư TĐN.');
  }
});

el('tls-reset-timing').addEventListener('click', () => {
  if (startup.pending) return;
  TLS_GROUPS.forEach((group) => {
    el<HTMLInputElement>(`tls-dur-${group}`).value = String(TLS_DEFAULT_DURATIONS[group]);
  });
  if (isSocketCompatible() && send('set_tls', { mode: 'fixed', durations: { ...TLS_DEFAULT_DURATIONS } })) {
    tlsTimingDirty = false;
    activeTlsMode = 'fixed';
    showMessage('Đã khôi phục thời lượng đèn TĐN mặc định (24/18/10/10s).');
  }
});
function readStartParams() {
  const demand = readDemand(), rawSeed = el<HTMLInputElement>('seed').value.trim(), seed = Number(rawSeed);
  if (!demand || startup.pending) return null;
  if (!rawSeed || !Number.isInteger(seed) || seed < 0 || seed > 2147483647) { showError('Seed phải là số nguyên từ 0 đến 2147483647.'); return null; }
  return { seed, demand, scenario: activeScenario, simSpeed: activeSpeed };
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
el('street-mode').addEventListener('click', () => {
  if (!scene) return;
  startup.cancelFocus();
  scene.setStreetMode(!scene.isStreetMode());
});
el('street-respawn').addEventListener('click', () => scene?.resetStreetPlayer());
el('street-exit').addEventListener('click', () => scene?.setStreetMode(false));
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

function renderStreetHud(hud: StreetHudState) {
  const btn = el<HTMLButtonElement>('street-mode');
  btn.classList.toggle('active', hud.active);
  btn.setAttribute('aria-pressed', String(hud.active));
  const panel = el('street-hud');
  panel.hidden = !hud.active;
  if (!hud.active) return;

  el('street-floor').textContent = hud.floorLabel;
  el('street-lock-hint').textContent = hud.pointerLocked
    ? 'Đang xoay 360° · Bấm Esc để thả chuột'
    : 'Bấm vào bản đồ để xoay 360° · hoặc giữ chuột kéo';
  el('street-sprint-chip').classList.toggle('is-running', hud.running);

  const promptEl = el('street-prompt');
  if (hud.seatPrompt) {
    promptEl.textContent = hud.seatPrompt;
    promptEl.hidden = false;
  } else {
    promptEl.hidden = true;
  }

  const toastEl = el('street-toast');
  if (hud.bumpToast) {
    toastEl.textContent = hud.bumpToast;
    toastEl.hidden = false;
  } else {
    toastEl.hidden = true;
  }
}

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
      (hud) => renderStreetHud(hud),
    );
    const response = await fetch('/map.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Thiếu dữ liệu map.json; hãy chạy bước tạo mạng đường.');
    const data: MapData = await response.json();
    if (!Array.isArray(data.origin) || !Array.isArray(data.roads) || !Array.isArray(data.surfaces) || !data.surfaces.length || !data.networkId) {
      throw new Error('Bản đồ thiếu dữ liệu mặt đường hoặc phiên bản mạng. Chạy lại bước tạo mạng và tải lại trang.');
    }
    scene.load(data);
    el<HTMLButtonElement>('street-mode').disabled = false;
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
renderScenarioUi();
renderSpeedUi();
refreshControls();
void initMap();
connect();
