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
    summary: 'xe qua lại thưa thớt hơn',
    demand: { motorcycle: 1800, car: 150, pedestrian: 1500 },
  },
  morning: {
    id: 'morning',
    label: 'Sáng',
    timeRange: '06:30–08:30',
    summary: 'Cao điểm sinh viên vào trường, đổ về nhà xe D3–D5, D7–D9, C7 và các tòa giảng đường',
    demand: { motorcycle: 4800, car: 420, pedestrian: 3900 },
  },
  noon: {
    id: 'noon',
    label: 'Trưa',
    timeRange: '11:25–13:15',
    summary: 'Cao điểm đan xen hai chiều: sinh viên ca sáng ra về và ca chiều đổ vào D3–D5, D7–D9, C7',
    demand: { motorcycle: 5100, car: 450, pedestrian: 4200 },
  },
  afternoon: {
    id: 'afternoon',
    label: 'Chiều',
    timeRange: '16:30–18:30',
    summary: 'Cao điểm tan học: sinh viên ùa ra từ D3, D9, Thư viện, C7 và đổ ra khỏi các bãi gửi xe',
    demand: { motorcycle: 4800, car: 420, pedestrian: 3900 },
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
