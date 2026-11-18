import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Entity, Footprint, Kind, MapData, State, XY } from './types.ts';
import { bodyPosition, interpolateEntity } from './spatial.ts';
import { MapCameraController, type WorldBounds } from './camera.ts';
import {
  buildBuildingsLayer,
  createBuildingSelectionFrame,
  polygonShape as polygon,
  type BuildingsLayerResult,
} from './buildings.ts';
import { buildCrosswalksMesh } from './markings.ts';
import { TrafficLightLayer } from './trafficLights.ts';

const COLORS = { motorcycle: 0xc48513, car: 0x277fb4, pedestrian: 0x39834d };
const SITTING_COLOR = 0x2b6e5f;
const INCIDENT_COLOR = 0xdc2626;

function vehicleStagger(id: string, kind: Kind): { along: number; lat: number; yawRad: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u1 = ((h >>> 0) % 1000) / 999 - 0.5;
  const u2 = (((h >>> 10) ^ h) & 0x3ff) / 1023 - 0.5;
  const u3 = (((h >>> 20) ^ h) & 0x3ff) / 1023 - 0.5;
  if (kind === 'motorcycle') {
    const slot = ((h >>> 5) & 3) - 1.5; // -1.5, -0.5, +0.5, +1.5 (4 abreast tracks)
    return {
      along: u1 * 1.3,
      lat: slot * 0.62 + u2 * 0.22,
      yawRad: u3 * 0.11,
    };
  }
  if (kind === 'car') {
    return {
      along: u1 * 0.3,
      lat: u2 * 0.24,
      yawRad: u3 * 0.03,
    };
  }
  return { along: 0, lat: 0, yawRad: 0 };
}

export class TrafficScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 1, 12000);
  private renderer: THREE.WebGLRenderer;
  private controls: MapCameraController;
  private map?: MapData;
  private buildingGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  private labelGroup = new THREE.Group();
  private buildingsLayer?: BuildingsLayerResult;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private trafficLights?: TrafficLightLayer;
  private batches = new Map<Kind, THREE.InstancedMesh>();
  private current: Entity[] = [];
  private previous = new Map<string, Entity>();
  private receivedAt = 0;
  private interval = 200;
  private connected = false;
  private paused = true;
  private object = new THREE.Object3D();
  private instanceColor = new THREE.Color();
  private frozen?: Entity[];
  private lastHeading = Number.NaN;
  private trafficDirty = true;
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
    this.renderer.domElement.setAttribute('aria-label', 'Bản đồ 3D mạng đường Bách–Kinh–Xây. Chuột trái để xoay quanh điểm bấm, chuột phải để kéo bản đồ, cuộn để phóng to, bấm vào tòa nhà để xem khung 3D.');
    this.renderer.domElement.setAttribute('role', 'img');
    this.element.appendChild(this.renderer.domElement);
    this.controls = new MapCameraController(this.camera, this.renderer.domElement, {
      pickPivot: (ndc) => {
        if (!this.buildingsLayer) return null;
        this.raycaster.setFromCamera(ndc, this.camera);
        return this.buildingsLayer.pickBuilding(this.raycaster)?.point ?? null;
      },
      onInteraction: () => this.onInteraction?.(),
    });
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9ba3ab, 1.8));
    const sunlight = new THREE.DirectionalLight(0xffffff, 2.1);
    sunlight.position.set(-300, 650, 250);
    this.scene.add(sunlight, this.buildingGroup, this.selectionGroup, this.labelGroup);
    this.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && !e.shiftKey) {
        this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      }
    });
    this.renderer.domElement.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || e.shiftKey) return;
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
      const heading = this.controls.getAzimuthalAngle();
      if (Math.abs(heading - this.lastHeading) > 1e-4) {
        this.lastHeading = heading;
        this.onHeading?.(heading);
      }
      if (this.trafficDirty || (!this.paused && !this.frozen && this.current.length)) {
        this.drawTraffic();
        this.trafficDirty = false;
      }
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
    this.controls.setView(
      new THREE.Vector3(topDown ? 0 : span * 0.48, span * (topDown ? 1.5 : 1.05), topDown ? 0.01 : span * 0.8),
      new THREE.Vector3(0, 0, 0),
    );
  }

  load(data: MapData) {
    this.map = data;
    const origin = data.origin;
    if (data.bounds) {
      const span = Math.max(data.bounds[2] - data.bounds[0], data.bounds[3] - data.bounds[1]);
      const pad = Math.max(800, span * 0.8);
      const worldBounds: WorldBounds = {
        minX: data.bounds[0] - origin[0] - pad,
        maxX: data.bounds[2] - origin[0] + pad,
        minZ: -(data.bounds[3] - origin[1]) - pad,
        maxZ: -(data.bounds[1] - origin[1]) + pad,
      };
      this.controls.setBounds(worldBounds);
    }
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
    const zoneStyles: Record<string, { color: number; height: number }> = {
      lawn: { color: 0xc5e0bf, height: -0.01 },
      pitch: { color: 0x9fd196, height: 0.015 },
      parking: { color: 0xd1d7de, height: 0.025 },
      plaza: { color: 0xd7dde4, height: 0.035 },
    };
    for (const [zkind, zstyle] of Object.entries(zoneStyles)) {
      const items = (data.campusZones || []).filter((z) => z.kind === zkind);
      flatLayer(items, zstyle.color, zstyle.height);
    }
    const pathStyles: Record<string, { color: number; height: number }> = {
      footway: { color: 0xc7cfd7, height: 0.045 },
      service_road: { color: 0x7d858f, height: 0.06 },
    };
    for (const [pkind, pstyle] of Object.entries(pathStyles)) {
      const items = (data.campusPaths || []).filter((p) => p.kind === pkind);
      flatLayer(items, pstyle.color, pstyle.height);
    }
    flatLayer(data.water, 0x7eb6cc, .02);
    const surfaceStyle = {
      road: { color: 0x697079, height: .08, offset: 0 },
      sidewalk: { color: 0xb7bec7, height: .14, offset: -2 },
    };
    for (const kind of ['road', 'sidewalk'] as const) {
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

    const crosswalksMesh = buildCrosswalksMesh(data.crosswalks ?? [], origin);
    if (crosswalksMesh) this.scene.add(crosswalksMesh);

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
    this.trafficLights = new TrafficLightLayer(data.signalAssemblies ?? [], origin);
    this.scene.add(this.trafficLights.group);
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
    if (data.trees?.length) {
      const count = data.trees.length;
      const trunkMesh = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.18, 0.24, 1, 5),
        new THREE.MeshStandardMaterial({ color: 0x785940, roughness: 0.9 }),
        count,
      );
      const crownMesh = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(1, 1),
        new THREE.MeshStandardMaterial({ color: 0x629b5e, roughness: 0.82 }),
        count,
      );
      const dummy = new THREE.Object3D();
      data.trees.forEach(([tx, ty], idx) => {
        const wx = tx - origin[0];
        const wz = -(ty - origin[1]);
        const scale = 0.85 + ((idx * 37) % 10) * 0.045;
        const trunkH = 2.2 * scale;
        const crownR = 2.1 * scale;
        dummy.position.set(wx, trunkH * 0.5 + 0.1, wz);
        dummy.scale.set(1, trunkH, 1);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(wx, trunkH + crownR * 0.72, wz);
        dummy.scale.set(crownR, crownR * 0.9, crownR);
        dummy.updateMatrix();
        crownMesh.setMatrixAt(idx, dummy.matrix);
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      crownMesh.instanceMatrix.needsUpdate = true;
      this.buildingGroup.add(trunkMesh, crownMesh);
    }
    if (data.parabol) {
      const parabolGroup = new THREE.Group();
      const archMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.08 });
      const span = data.parabol.span || 21.5;
      const halfSpan = span * 0.5;
      const peakH = 12.8;
      const pts: THREE.Vector3[] = [];
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * 2 - 1; // -1 .. 1
        const z = t * halfSpan;
        const y = peakH * (1 - t * t);
        pts.push(new THREE.Vector3(0, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const mainArch = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.55, 8, false), archMat);
      const secondArch = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.38, 8, false), archMat);
      secondArch.position.x = 1.6;
      secondArch.scale.set(1, 0.88, 0.95);
      parabolGroup.add(mainArch, secondArch);
      parabolGroup.position.set(data.parabol.x - origin[0], 0.18, -(data.parabol.y - origin[1]));
      this.buildingGroup.add(parabolGroup);
    }
    this.home();
  }

  focus(entity: Entity) {
    if (!this.map) return;
    const [x, z] = bodyPosition(entity, this.map.origin);
    this.controls.setView(
      new THREE.Vector3(x + 22, 36, z + 28),
      new THREE.Vector3(x, 1, z),
    );
  }

  clearTraffic() {
    this.current = [];
    this.previous.clear();
    this.frozen = undefined;
    this.trafficDirty = true;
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
    this.trafficDirty = true;
    this.trafficLights?.update(state.signals);
  }

  setConnected(connected: boolean) {
    if (this.connected && !connected) this.frozen = this.poses();
    this.connected = connected;
    this.trafficDirty = true;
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
        mesh = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }), Math.max(128, 2 ** Math.ceil(Math.log2(entities.length || 1))));
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        this.batches.set(kind, mesh); this.scene.add(mesh);
      }
      mesh.count = entities.length;
      entities.forEach((entity, i) => {
        let [x, z] = bodyPosition(entity, this.map!.origin);
        let yaw = -entity.angle * Math.PI / 180;
        if (kind === 'motorcycle' || kind === 'car') {
          const { along, lat, yawRad } = vehicleStagger(entity.id, kind);
          const headingRad = entity.angle * Math.PI / 180;
          x += Math.sin(headingRad) * along + Math.cos(headingRad) * lat;
          z += -Math.cos(headingRad) * along + Math.sin(headingRad) * lat;
          yaw += yawRad;
        }
        const sitting = kind === 'pedestrian' && entity.pose === 'sit';
        const height = sitting ? 0.98 : kind === 'pedestrian' ? 1.48 : kind === 'car' ? 1.24 : 0.88;
        this.object.position.set(x, height / 2 + (sitting ? 0.12 : 0.2), z);
        this.object.rotation.set(0, yaw, 0);
        this.object.scale.set(sitting ? entity.width * 1.18 : entity.width, height, sitting ? entity.length * 1.18 : entity.length);
        this.object.updateMatrix(); mesh!.setMatrixAt(i, this.object.matrix);
        this.instanceColor.setHex(entity.incident ? INCIDENT_COLOR : sitting ? SITTING_COLOR : COLORS[kind]);
        mesh!.setColorAt(i, this.instanceColor);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    cancelAnimationFrame(this.animation);
    this.resizeObserver.disconnect();
    this.buildingsLayer?.dispose();
    this.trafficLights?.dispose();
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
