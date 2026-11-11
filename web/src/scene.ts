import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Entity, Footprint, Kind, MapData, State, XY } from './types.ts';
import { bodyPosition, interpolateEntity } from './spatial.ts';
import {
  buildBuildingsLayer,
  createBuildingSelectionFrame,
  polygonShape as polygon,
  type BuildingsLayerResult,
} from './buildings.ts';

const COLORS = { motorcycle: 0xc48513, car: 0x277fb4, pedestrian: 0x39834d };

export class TrafficScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 1, 12000);
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private map?: MapData;
  private buildingGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private labelGroup = new THREE.Group();
  private buildingsLayer?: BuildingsLayerResult;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, time: 0 };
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
  private resizeObserver: ResizeObserver;

  constructor(
    private element: HTMLElement,
    private onHeading?: (radians: number) => void,
    private onInteraction?: () => void,
    private onSelectBuilding?: (building: Footprint | null) => void,
  ) {
    this.scene.background = new THREE.Color(0xf2f4f6);
    this.scene.fog = new THREE.FogExp2(0xf2f4f6, 0.00017);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.setAttribute('aria-label', 'Bản đồ 3D mạng đường Bách–Kinh–Xây. Kéo để xoay, cuộn để phóng to, bấm vào tòa nhà để xem khung 3D.');
    this.renderer.domElement.setAttribute('role', 'img');
    this.element.appendChild(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.addEventListener('start', () => this.onInteraction?.());
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 3200;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9ba3ab, 1.8));
    const sunlight = new THREE.DirectionalLight(0xffffff, 2.1);
    sunlight.position.set(-300, 650, 250);
    this.scene.add(sunlight, this.buildingGroup, this.selectionGroup, this.labelGroup);
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.button === 0) {
        this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      }
    });
    this.renderer.domElement.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      const elapsed = performance.now() - this.pointerDownPos.time;
      if (dist <= 5 && elapsed <= 400) {
        this.handleCanvasClick(e.clientX, e.clientY);
      }
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.element);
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

  private handleCanvasClick(clientX: number, clientY: number) {
    if (!this.buildingsLayer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.buildingsLayer.pickBuilding(this.raycaster);
    this.selectBuilding(hit ? hit.building : null);
  }

  selectBuilding(building: Footprint | null) {
    while (this.selectionGroup.children.length) {
      const child = this.selectionGroup.children.pop()!;
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh | THREE.LineSegments;
        if ('geometry' in mesh && mesh.geometry) mesh.geometry.dispose();
        if ('material' in mesh && mesh.material) {
          const mat = mesh.material as THREE.Material;
          mat.dispose();
        }
      });
    }
    if (building && this.map) {
      const cage = this.buildingsLayer
        ? this.buildingsLayer.createSelectionFrame(building)
        : createBuildingSelectionFrame(building, this.map.origin);
      this.selectionGroup.add(cage);
    }
    this.onSelectBuilding?.(building);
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

    const flatLayer = (features: MapData['land'] | undefined, color: number, height: number) => {
      const geometries = (features || []).flatMap((f) => {
        const shape = polygon(f.polygons, origin);
        if (!shape) return [];
        const geometry = new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        geometry.translate(0, height, 0);
        return [geometry];
      });
      if (!geometries.length) return;
      const merged = mergeGeometries(geometries, false);
      if (merged) this.scene.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 1 })));
      geometries.forEach((geometry) => geometry.dispose());
    };
    flatLayer(data.land, 0xdfe9dc, -.03);
    flatLayer(data.water, 0x93bdcf, .01);
    const surfaceStyle = {
      road: { color: 0x697079, height: .08, offset: 0 },
      sidewalk: { color: 0xb7bec7, height: .14, offset: -1 },
      crossing: { color: 0xf8f8f8, height: .17, offset: -2 },
    };
    for (const kind of ['road', 'sidewalk', 'crossing'] as const) {
      const style = surfaceStyle[kind];
      const geometries = data.surfaces.filter((surface) => surface.kind === kind).flatMap((surface) => {
        const shape = polygon(surface.polygons, origin);
        if (!shape) return [];
        const geometry = new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        geometry.translate(0, style.height, 0);
        return [geometry];
      });
      if (!geometries.length) continue;
      const merged = mergeGeometries(geometries, false);
      if (merged) {
        const material = new THREE.MeshStandardMaterial({ color: style.color, side: THREE.DoubleSide,
          roughness: 1, polygonOffset: style.offset !== 0, polygonOffsetFactor: style.offset, polygonOffsetUnits: style.offset });
        const mesh = new THREE.Mesh(merged, material);
        mesh.renderOrder = -style.offset;
        this.scene.add(mesh);
      }
      geometries.forEach((geometry) => geometry.dispose());
    }

    this.buildingsLayer = buildBuildingsLayer(data.buildings, origin);
    this.buildingGroup.add(this.buildingsLayer.visualGroup);
    this.labelGroup.add(this.buildingsLayer.badgeGroup);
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
      const marker = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x737d88 }));
      marker.position.set(signal.x - origin[0], 3, -(signal.y - origin[1]));
      const markers = this.signals.get(signal.id) || [];
      markers.push(marker); this.signals.set(signal.id, markers); this.scene.add(marker);
    });
    data.barriers?.forEach((barrier) => {
      const gate = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({ color: 0x9d514b, roughness: .9 });
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.3, 6), material);
        post.position.set(side * 1.6, .65, 0);
        gate.add(post);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, .12, .1), material);
      bar.position.y = 1.1;
      gate.add(bar);
      gate.position.set(barrier.x - origin[0], .2, -(barrier.y - origin[1]));
      gate.rotation.y = -barrier.angle * Math.PI / 180;
      this.scene.add(gate);
    });
    this.home();
  }

  focus(entity: Entity) {
    if (!this.map) return;
    const [x, z] = bodyPosition(entity, this.map.origin);
    this.controls.target.set(x, 1, z);
    this.camera.position.set(x + 22, 36, z + 28);
    this.controls.update();
  }

  clearTraffic() {
    this.current = [];
    this.previous.clear();
    this.frozen = undefined;
  }

  setBuildings(visible: boolean) {
    this.buildingGroup.visible = visible;
    this.selectionGroup.visible = visible;
    if (this.buildingsLayer) this.buildingsLayer.badgeGroup.visible = visible;
    if (!visible) this.selectBuilding(null);
  }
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

  dispose() {
    cancelAnimationFrame(this.animation);
    this.resizeObserver.disconnect();
    this.buildingsLayer?.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh | THREE.Sprite;
      if ('geometry' in mesh && mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material as (THREE.Material & { map?: THREE.Texture }) | undefined;
      if (mat) { mat.map?.dispose(); mat.dispose(); }
    });
    this.controls.dispose();
    this.renderer.dispose();
  }
}
