export type Kind = 'motorcycle' | 'car' | 'pedestrian';
export type Demand = Record<Kind, number>;
export type ScenarioId = 'normal' | 'morning' | 'noon' | 'afternoon';
export type SimSpeed = 1 | 2 | 4;
export interface TransitionState {
  from: ScenarioId;
  to: ScenarioId;
  progress: number;
}
export type XY = [number, number];
export interface Entity {
  id: string; type: Kind; x: number; y: number; angle: number;
  length: number; width: number; speed: number;
  pose?: 'walk' | 'sit';
  incident?: boolean;
}
export interface State {
  type: 'state'; status: 'idle' | 'running' | 'paused' | 'error';
  networkId: string; runId: string | null;
  simTime: number; demand: Demand; seed: number; entities: Entity[];
  scenario?: ScenarioId;
  simSpeed?: SimSpeed;
  transition?: TransitionState | null;
  metrics: {
    active: Demand; pending: number; insertedLast60: number; halting: number;
    meanSpeed: number; issued: Demand; campusCollisions?: number;
  };
  signals: { id: string; state: string }[]; message?: string;
}
export interface BuildingPart {
  id: string;
  polygons: XY[][];
  levels: number;
  height: number;
}
export interface Footprint {
  id?: string;
  polygons: XY[][];
  height?: number;
  estimated?: boolean;
  name?: string;
  levels?: number;
  isHust?: boolean;
  archetype?: string;
  parts?: BuildingPart[];
}
export interface MapData {
  networkId: string;
  bounds: [number, number, number, number]; origin: XY;
  surfaces: { kind: 'road' | 'sidewalk' | 'crossing'; polygons: XY[][] }[];
  roads: { id: string; name?: string; shape: XY[]; width: number; kind: 'road' | 'sidewalk' | 'crossing' }[];
  junctions: { id: string; shape: XY[] }[];
  buildings: Footprint[]; water: Footprint[]; land: Footprint[];
  labels: { text: string; x: number; y: number }[];
  signals: { id: string; x: number; y: number }[];
  barriers?: { id: string; x: number; y: number; type: string; angle: number }[];
  campusZones?: { kind: 'lawn' | 'pitch' | 'parking' | 'plaza'; polygons: XY[][] }[];
  campusPaths?: { kind: 'service_road' | 'footway'; polygons: XY[][] }[];
  trees?: XY[];
  parabol?: { x: number; y: number; span: number; angle: number };
}
