import type { Entity, XY } from './types.ts';

export function bodyPosition(entity: Entity, origin: XY): [number, number] {
  const angle = entity.angle * Math.PI / 180;
  const offset = entity.type === 'pedestrian' ? 0 : entity.length / 2;
  return [entity.x - origin[0] - Math.sin(angle) * offset,
    -(entity.y - origin[1] - Math.cos(angle) * offset)];
}

export function interpolateEntity(previous: Entity, current: Entity, fraction: number): Entity {
  const t = Math.max(0, Math.min(1, fraction));
  const turn = ((current.angle - previous.angle + 540) % 360) - 180;
  const speed = previous.speed + (current.speed - previous.speed) * t;
  return {
    ...current,
    x: previous.x + (current.x - previous.x) * t,
    y: previous.y + (current.y - previous.y) * t,
    angle: previous.angle + turn * t,
    speed,
  };
}
