import type { Entity, State } from './types.ts';

export function networksMatch(mapId: string | undefined, stateId: string): boolean {
  return Boolean(mapId && stateId && mapId === stateId);
}

export class Startup {
  pending: { command: 'start' | 'reset'; since: number; previousRunId: string | null } | null = null;
  error = '';
  private focusArmed = false;
  private focusRunId: string | null = null;

  begin(command: 'start' | 'reset', now: number, previousRunId: string | null): boolean {
    if (this.pending) return false;
    this.pending = { command, since: now, previousRunId };
    this.error = '';
    this.focusArmed = true;
    this.focusRunId = null;
    return true;
  }

  fail(message: string) {
    this.error = message;
    this.pending = null;
    this.cancelFocus();
  }

  expire(now: number): boolean {
    if (!this.pending || now - this.pending.since < 15000) return false;
    this.fail('Chưa nhận được phản hồi khởi động sau 15 giây. Kiểm tra cửa sổ Python và sumo.log, rồi thử lại.');
    return true;
  }

  cancelFocus() { this.focusArmed = false; }

  observe(state: State): Entity | undefined {
    if (state.status === 'error') {
      this.fail(state.message || 'SUMO dừng do lỗi. Kiểm tra sumo.log của lần chạy.');
      return;
    }
    if (this.pending) {
      if (state.status !== 'running' || !state.runId || state.runId === this.pending.previousRunId) return;
      this.pending = null;
      this.focusRunId = state.runId;
    }
    if (!this.focusArmed || state.status === 'idle' || state.runId !== this.focusRunId) return;
    const vehicles = state.entities.filter((entity) => entity.type !== 'pedestrian');
    const entity = vehicles[0] || (state.demand.motorcycle === 0 && state.demand.car === 0 ? state.entities[0] : undefined);
    if (entity) this.cancelFocus();
    return entity;
  }
}
