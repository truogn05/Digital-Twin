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
    demand: { motorcycle: 1500, car: 100, pedestrian: 2000 },
  },
  morning: {
    id: 'morning',
    label: 'Sáng',
    timeRange: '06:30–08:30',
    summary: 'Cao điểm sinh viên vào trường, đổ về nhà xe D3–D5, D7–D9, C7 và các tòa giảng đường',
    demand: { motorcycle: 4500, car: 450, pedestrian: 5000 },
  },
  noon: {
    id: 'noon',
    label: 'Trưa',
    timeRange: '11:25–13:15',
    summary: 'Sinh viên ra về và sinh viên học chiều',
    demand: { motorcycle: 2500, car: 250, pedestrian: 3000 },
  },
  afternoon: {
    id: 'afternoon',
    label: 'Chiều',
    timeRange: '16:30–18:30',
    summary: 'sinh viên ra về',
    demand: { motorcycle: 2300, car: 200, pedestrian: 2500 },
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
