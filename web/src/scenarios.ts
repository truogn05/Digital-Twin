import type { Demand, ScenarioId, SimSpeed, TransitionState } from './types.ts';

export interface ScenarioMetadata {
  id: ScenarioId;
  label: string;
  timeRange: string;
  summary: string;
  demand: Demand;
}

export const DEFAULT_SCENARIO: ScenarioId = 'normal';
export const SCENARIO_ORDER: ScenarioId[] = ['normal', 'morning', 'noon', 'afternoon'];
export const SIM_SPEEDS: SimSpeed[] = [1, 2, 4];
export const DEFAULT_SIM_SPEED: SimSpeed = 1;

export const SCENARIOS: Record<ScenarioId, ScenarioMetadata> = {
  normal: {
    id: 'normal',
    label: 'Bình thường',
    timeRange: '09:30–11:00 · 14:30–16:00',
    summary: 'Xe cộ qua lại thưa thớt trên các trục ngoài, sinh viên đi bộ rải rác trong sân trường và KTX.',
    demand: { motorcycle: 1100, car: 360, pedestrian: 700 },
  },
  morning: {
    id: 'morning',
    label: 'Sáng',
    timeRange: '06:30–08:30 · Vào ca sáng',
    summary: 'Sinh viên đi học đông: xe máy vào trường gửi 6 bãi xe và người đi bộ từ KTX, các cổng hướng vào giảng đường nhiều hơn chiều ra.',
    demand: { motorcycle: 3400, car: 660, pedestrian: 2600 },
  },
  noon: {
    id: 'noon',
    label: 'Trưa',
    timeRange: '11:25–13:15 · Giao ca trưa',
    summary: 'Cả chiều ra lẫn vào đan xen quanh KTX, Tạ Quang Bửu – Trần Đại Nghĩa và các bãi xe; đông sinh viên ngồi nghỉ tại quảng trường.',
    demand: { motorcycle: 2600, car: 480, pedestrian: 2400 },
  },
  afternoon: {
    id: 'afternoon',
    label: 'Chiều',
    timeRange: '16:30–18:30 · Tan học & tan tầm',
    summary: 'Lượng xe máy lấy ra khỏi bãi đỗ và người đi bộ từ giảng đường tỏa về KTX, ra cổng áp đảo chiều vào.',
    demand: { motorcycle: 3800, car: 780, pedestrian: 2500 },
  },
};

/** Format human-readable progress text for an active scenario transition. */
export function formatTransitionText(transition: TransitionState | null | undefined): string {
  if (!transition) return '';
  const fromLabel = SCENARIOS[transition.from]?.label ?? transition.from;
  const toLabel = SCENARIOS[transition.to]?.label ?? transition.to;
  const ratio = Number.isFinite(transition.progress)
    ? Math.max(0, Math.min(1, transition.progress))
    : 0;
  const percent = Math.round(ratio * 100);
  return `Đang chuyển tiếp mượt: ${fromLabel} → ${toLabel} (${percent}%)`;
}
