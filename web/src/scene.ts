import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Entity, Kind, MapData, State, XY } from './types.ts';
import { bodyPosition, interpolateEntity } from './spatial.ts';

const COLORS = { motorcycle: 0xc48513, car: 0x277fb4, pedestrian: 0x39834d };

function polygon(rings: XY[][], origin: XY): THREE.Shape | null {
  if (!rings.length || rings[0].length < 3) return null;
  const points = (ring: XY[]) => ring.map(([x, y]) => new THREE.Vector2(x - origin[0], y - origin[1]));
  const shape = new THREE.Shape(points(rings[0]));
  rings.slice(1).filter((ring) => ring.length >= 3).forEach((ring) => shape.holes.push(new THREE.Path(points(ring))));
  return shape;
}

function ribbon(points: XY[], width: number, origin: XY, height: number): THREE.BufferGeometry | null {
  if (points.length < 2) return null;
  const positions: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!length) continue;
    const dx = -(b[1] - a[1]) / length * width / 2;
    const dy = (b[0] - a[0]) / length * width / 2;
    const v = (p: XY, sign: number) => [p[0] + sign * dx - origin[0], height, -(p[1] + sign * dy - origin[1])];
    positions.push(...v(a, -1), ...v(b, -1), ...v(b, 1), ...v(a, -1), ...v(b, 1), ...v(a, 1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class TrafficScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 1, 12000);
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private map?: MapData;
  private buildingGroup = new THREE.Group();
  private labelGroup = new THREE.Group();
  private signals = new Map<string, THREE.Mesh[]>();
  private batches = new Map<Kind, THREE.InstancedMesh>();
  private current: Entity[] = [];
  private previous = new Map<string, Entity>();
  private receivedAt = 0;
  private interval = 200;
  private connected = false;
  private paused = true;
  private object = new THREE.Object3D();
  private frozen?: Entity[];
  private animation = 0;

  constructor(private element: HTMLElement, private onHeading?: (radians: number) => void) {
    this.scene.background = new THREE.Color(0xf2f4f6);
    this.scene.fog = new THREE.FogExp2(0xf2f4f6, 0.00017);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'Bản đồ 3D mạng đường Bách–Kinh–Xây. Kéo để xoay, cuộn để phóng to.');
    this.renderer.domElement.setAttribute('role', 'img');
    this.element.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 35;
    this.controls.maxDistance = 3200;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9ba3ab, 1.8));
    const sunlight = new THREE.DirectionalLight(0xffffff, 2.1);
    sunlight.position.set(-300, 650, 250);
    this.scene.add(sunlight, this.buildingGroup, this.labelGroup);
    new ResizeObserver(() => this.resize()).observe(this.element);
    this.resize();
    const render = () => {
      this.animation = requestAnimationFrame(render);
      this.controls.update();
      this.onHeading?.(this.controls.getAzimuthalAngle());
      this.drawTraffic();
      this.renderer.render(this.scene, this.camera);
    };
    render();
  }

  private resize() {
    const width = this.element.clientWidth, height = this.element.clientHeight;
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  home(topDown = false) {
    const bounds = this.map?.bounds;
    const span = bounds ? Math.max(bounds[2] - bounds[0], bounds[3] - bounds[1]) : 1100;
    this.camera.position.set(topDown ? 0 : span * .48, span * (topDown ? 1.5 : 1.05), topDown ? 0.01 : span * .8);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  load(data: MapData) {
    this.map = data;
    const origin = data.origin;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -.15;
    this.scene.add(ground);

    const flat = (rings: XY[][], color: number, height: number) => {
      const shape = polygon(rings, origin);
      if (!shape) return;
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = height;
      this.scene.add(mesh);
    };
    data.land?.forEach((feature) => flat(feature.polygons, 0xdfe9dc, -.03));
    data.water?.forEach((feature) => flat(feature.polygons, 0x93bdcf, .01));
    data.junctions.forEach((junction) => flat([junction.shape], 0x697079, .07));

    const groups: Record<string, THREE.BufferGeometry[]> = { road: [], sidewalk: [], crossing: [] };
    data.roads.forEach((road) => {
      const kind = road.kind || 'road';
      const geometry = ribbon(road.shape, road.width || 3.2, origin, kind === 'road' ? .08 : kind === 'sidewalk' ? .14 : .17);
      if (geometry) groups[kind].push(geometry);
    });
    for (const [kind, geometries] of Object.entries(groups)) {
      if (!geometries.length) continue;
      const merged = mergeGeometries(geometries, false);
      if (merged) this.scene.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: kind === 'road' ? 0x697079 : kind === 'crossing' ? 0xf8f8f8 : 0xb7bec7, side: THREE.DoubleSide, roughness: 1 })));
      geometries.forEach((geometry) => geometry.dispose());
    }

    const buildingGeometries: THREE.BufferGeometry[] = [];
    data.buildings.forEach((building) => {
      const shape = polygon(building.polygons, origin);
      if (!shape) return;
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: building.height || 9, bevelEnabled: false, curveSegments: 1 });
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, .18, 0);
      buildingGeometries.push(geometry);
    });
    if (buildingGeometries.length) {
      const merged = mergeGeometries(buildingGeometries, false);
      if (merged) this.buildingGroup.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0xc7cdd4, roughness: .9 })));
      buildingGeometries.forEach((geometry) => geometry.dispose());
    }
    data.labels?.forEach((label) => {
      const canvas = document.createElement('canvas');
      canvas.width = 768; canvas.height = 112;
      const context = canvas.getContext('2d')!;
      context.font = '600 48px "Segoe UI", sans-serif';
      context.fillStyle = '#334155'; context.textAlign = 'center'; context.textBaseline = 'middle';
      context.strokeStyle = '#ffffff'; context.lineWidth = 8; context.lineJoin = 'round';
      context.strokeText(label.text, 384, 56, 730);
      context.fillText(label.text, 384, 56, 730);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
      sprite.position.set(label.x - origin[0], 23, -(label.y - origin[1]));
      sprite.scale.set(150, 22, 1);
      sprite.renderOrder = 10;
      this.labelGroup.add(sprite);
    });
    data.signals?.forEach((signal) => {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 6), new THREE.MeshBasicMaterial({ color: 0x737d88 }));
      marker.position.set(signal.x - origin[0], 6, -(signal.y - origin[1]));
      const markers = this.signals.get(signal.id) || [];
      markers.push(marker); this.signals.set(signal.id, markers); this.scene.add(marker);
    });
    this.home();
  }

  setBuildings(visible: boolean) { this.buildingGroup.visible = visible; }
  setLabels(visible: boolean) { this.labelGroup.visible = visible; }

  update(state: State) {
    const now = performance.now();
    if (state.simTime === 0 || state.status === 'idle') this.previous.clear();
    else this.previous = new Map(this.current.map((entity) => [entity.id, entity]));
    this.interval = Math.max(50, Math.min(1000, now - this.receivedAt || 200));
    this.current = state.entities;
    this.receivedAt = now;
    this.paused = state.status !== 'running';
    this.frozen = undefined;
    state.signals.forEach((signal) => {
      const markers = this.signals.get(signal.id);
      if (!markers) return;
      const color = /[gG]/.test(signal.state) ? 0x39864f : /[yY]/.test(signal.state) ? 0xc48513 : 0xb64036;
      markers.forEach((marker) => (marker.material as THREE.MeshBasicMaterial).color.setHex(color));
    });
  }

  setConnected(connected: boolean) {
    if (this.connected && !connected) this.frozen = this.poses();
    this.connected = connected;
  }

  private poses() {
    if (this.frozen) return this.frozen;
    const fraction = this.paused ? 1 : (performance.now() - this.receivedAt) / this.interval;
    return this.current.map((entity) => {
      const old = this.previous.get(entity.id);
      return old ? interpolateEntity(old, entity, fraction) : entity;
    });
  }

  private drawTraffic() {
    if (!this.map) return;
    const grouped: Record<Kind, Entity[]> = { car: [], motorcycle: [], pedestrian: [] };
    this.poses().forEach((entity) => grouped[entity.type]?.push(entity));
    for (const kind of ['car', 'motorcycle', 'pedestrian'] as Kind[]) {
      const entities = grouped[kind];
      let mesh = this.batches.get(kind);
      if (!mesh || mesh.instanceMatrix.count < entities.length) {
        if (mesh) { this.scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }
        const geometry = kind === 'pedestrian' ? new THREE.CylinderGeometry(.5, .5, 1, 6) : new THREE.BoxGeometry(1, 1, 1);
        mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: COLORS[kind], roughness: .5 }), Math.max(128, 2 ** Math.ceil(Math.log2(entities.length || 1))));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        this.batches.set(kind, mesh); this.scene.add(mesh);
      }
      mesh.count = entities.length;
      entities.forEach((entity, i) => {
        const [x, z] = bodyPosition(entity, this.map!.origin);
        const height = kind === 'pedestrian' ? 1.7 : kind === 'car' ? 1.45 : 1.15;
        this.object.position.set(x, height / 2 + .2, z);
        this.object.rotation.set(0, -entity.angle * Math.PI / 180, 0);
        this.object.scale.set(entity.width, height, entity.length);
        this.object.updateMatrix(); mesh!.setMatrixAt(i, this.object.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() { cancelAnimationFrame(this.animation); this.controls.dispose(); this.renderer.dispose(); }
}
