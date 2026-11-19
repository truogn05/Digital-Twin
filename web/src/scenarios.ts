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
    summary: 'Tập trung quanh Ngã tư Trần Đại Nghĩa, sân ĐHBK và KTX với lượng ô tô ít, xe máy và sinh viên qua lại thưa thoáng cả hai chiều.',
    demand: { motorcycle: 540, car: 80, pedestrian: 800 },
  },
  morning: {
    id: 'morning',
    label: 'Sáng',
    timeRange: '06:30–08:30 · Vào ca sáng',
    summary: 'Xe máy đi vào nổi bật từ 3 hướng (hai đầu Trần Đại Nghĩa cân bằng và luồng ít hơn từ phía KTX) qua Cổng Trần Đại Nghĩa vào 6 bãi xe cùng dòng sinh viên vào giảng đường.',
    demand: { motorcycle: 1650, car: 80, pedestrian: 1300 },
  },
  noon: {
    id: 'noon',
    label: 'Trưa',
    timeRange: '11:25–13:15 · Giao ca trưa',
    summary: 'Lưu lượng VÀO và RA cân bằng hai phía Trần Đại Nghĩa, Cổng trường và KTX; đông sinh viên đi lại và ngồi nghỉ tại quảng trường.',
    demand: { motorcycle: 1250, car: 80, pedestrian: 1700 },
  },
  afternoon: {
    id: 'afternoon',
    label: 'Chiều',
    timeRange: '16:30–18:30 · Tan học & tan tầm',
    summary: 'Áp đảo chiều RA: xe máy từ 6 bãi đỗ và sinh viên từ giảng đường tỏa đều qua Cổng Trần Đại Nghĩa về hai đầu phố và khu KTX.',
    demand: { motorcycle: 1450, car: 80, pedestrian: 1350 },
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
