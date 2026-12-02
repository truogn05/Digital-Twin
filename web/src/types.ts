export type Kind = 'motorcycle' | 'car' | 'pedestrian';
export type Demand = Record<Kind, number>;
export type ScenarioId = 'normal' | 'morning' | 'noon' | 'afternoon';
export type SimSpeed = 1 | 2 | 4;
export type TlsMode = 'fixed' | 'adaptive' | 'manual';
export type TlsGroup = 'tdn' | 'campus' | 'ktx' | 'ped';
export interface TrafficLightState {
  id: string;
  mode: TlsMode;
  phase: number;
  activeGroup: TlsGroup;
  isTransition: boolean;
  pendingGroup: TlsGroup | null;
  remaining: number | null;
  elapsed: number;
  durations: Record<TlsGroup, number>;
  queues: Record<TlsGroup, number>;
}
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
  signals: { id: string; state: string }[];
  trafficLight?: TrafficLightState;
  message?: string;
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
export interface CrosswalkSpec {
  id: string;
  shape: XY[];       // curb-to-curb centerline in SUMO XY coordinates
  width: number;     // belt width along roadway (typically 3.2 - 4.0m)
  tlsId?: string;
  linkIndex?: number;
}

export interface VehicleSignalHead {
  x: number;         // pole base on right-hand curb in SUMO XY
  y: number;
  dir: XY;           // unit travel direction [dx, dy] of approaching vehicles in SUMO XY
  roadWidth: number; // incoming carriageway width (m)
  cantilever: boolean;
  linkIndices: number[]; // SUMO linkIndex values in State.signals[].state
}

export interface PedSignalHead {
  x: number;         // pole base at one curb end of the crosswalk in SUMO XY
  y: number;
  dir: XY;           // unit facing direction [dx, dy] across crosswalk in SUMO XY
  linkIndex: number; // SUMO pedestrian linkIndex in State.signals[].state
  crossingId?: string;
}

export interface SignalAssembly {
  id: string;        // exact SUMO tlLogic id (matches State.signals[].id)
  nodeId: string;
  x: number;
  y: number;
  vehicleHeads: VehicleSignalHead[];
  pedHeads: PedSignalHead[];
}

export interface BenchSpec {
  id: string;
  x: number;
  y: number;
  angle: number;
  length: number;
  seats: number;
  zone: string;
}

export type RoadMarkingLineKind =
  | 'yellow_solid'
  | 'yellow_dashed'
  | 'yellow_double'
  | 'white_dashed'
  | 'white_solid'
  | 'stop_line'
  | 'edge_line';

export interface RoadMarkingLine {
  kind: RoadMarkingLineKind;
  shape: XY[];
  width: number;
}

export type RoadArrowKind = 'straight' | 'left' | 'right' | 'straight_left' | 'straight_right';

export interface RoadArrowSpec {
  x: number;
  y: number;
  angle: number;
  kind: RoadArrowKind;
}

export interface RoadMarkingsData {
  lines: RoadMarkingLine[];
  arrows: RoadArrowSpec[];
}

export type FenceStyle = 'hust_iron' | 'huce_wall' | 'ktx_iron' | 'median_railing';

export interface FenceSpec {
  id: string;
  style: FenceStyle;
  shape: XY[];
}

export type GateStyle = 'parabol' | 'hust_portal' | 'hust_main' | 'huce_main' | 'ktx_gate' | 'parking_canopy';

export interface GateSpec {
  id: string;
  name: string;
  university: 'hust' | 'huce' | 'ktx';
  style: GateStyle;
  x: number;
  y: number;
  angle: number;
  span: number;
  hasMedianBooth?: boolean;
  hasBarrier?: boolean;
  signText?: string;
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
  crosswalks?: CrosswalkSpec[];
  roadMarkings?: RoadMarkingsData;
  fences?: FenceSpec[];
  gates?: GateSpec[];
  raisedMedians?: { polygons: XY[][] }[];
  signalAssemblies?: SignalAssembly[];
  benches?: BenchSpec[];
  barriers?: { id: string; x: number; y: number; type: string; angle: number }[];
  campusZones?: { kind: 'lawn' | 'pitch' | 'parking' | 'plaza'; polygons: XY[][] }[];
  campusPaths?: { kind: 'service_road' | 'footway'; polygons: XY[][] }[];
  trees?: XY[];
  parabol?: { x: number; y: number; span: number; angle: number };
}
