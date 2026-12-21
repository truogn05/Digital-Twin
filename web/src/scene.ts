import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Entity, Footprint, Kind, MapData, State, XY } from './types.ts';
import { bodyPosition, interpolateEntity } from './spatial.ts';
import {
  computeChaoticPoses,
  RoadSurfaceMask,
  type ChaosAgentState,
} from './chaosTraffic.ts';
import { MapCameraController, type CameraPose, type WorldBounds } from './camera.ts';
import {
  buildBuildingsLayer,
  createBuildingSelectionFrame,
  polygonShape as polygon,
  type BuildingsLayerResult,
} from './buildings.ts';
import { buildCrosswalksMesh, buildRoadMarkingsMesh } from './markings.ts';
import { buildBenchesMesh, PLAZA_GROUND_Y } from './benches.ts';
import { buildFencesMesh, buildGatesGroup } from './campusStructures.ts';
import {
  buildRaisedMediansGroup,
  buildSidewalkDetailsGroup,
  createSidewalkMaterials,
  pointInIndexedPolygons,
  SIDEWALK_BASE_Y,
  SIDEWALK_DEPTH,
  SIDEWALK_TOP_Y,
} from './streetscape.ts';
import { TrafficLightLayer } from './trafficLights.ts';
import { AgentRenderer, type AgentPose } from './agentModels.ts';
import { StreetWorld } from './streetWorld.ts';
import { StreetController, type StreetHudState } from './streetController.ts';

export class TrafficScene {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 1, 12000);
  private renderer: THREE.WebGLRenderer;
  private controls: MapCameraController;
  private map?: MapData;
  private buildingGroup = new THREE.Group();
  private selectionGroup = new THREE.Group();
  // Place-name labels are permanently hidden (toggle removed from UI)
  private labelGroup = Object.assign(new THREE.Group(), { visible: false });
  private buildingsLayer?: BuildingsLayerResult;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0, time: 0 };
  private trafficLights?: TrafficLightLayer;
  private agents = new AgentRenderer();
  private roadMask?: RoadSurfaceMask;
  private chaosState = new Map<string, ChaosAgentState>();
  private current: Entity[] = [];
  private previous = new Map<string, Entity>();
  private lastSimTime = -1;
  private receivedAt = 0;
  private interval = 200;
  private connected = false;
  private paused = true;
  private frozen?: Entity[];
  private lastHeading = Number.NaN;
  private trafficDirty = true;
  private chaosTimeSec = 0;
  private lastFrameMs = performance.now();
  private lastRenderMs = performance.now();
  private lastAgentPoses: AgentPose[] = [];
  private streetWorld?: StreetWorld;
  private streetController?: StreetController;
  private savedBirdPose?: CameraPose;
  private animation = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    private element: HTMLElement,
    private onHeading?: (radians: number) => void,
    private onInteraction?: () => void,
    private onSelectBuilding?: (building: Footprint | null) => void,
    private onStreetHudChange?: (hud: StreetHudState) => void,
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
    this.scene.add(sunlight, this.buildingGroup, this.selectionGroup, this.labelGroup, this.agents.group);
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
      const nowMs = performance.now();
      const frameDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderMs) * 0.001));
      this.lastRenderMs = nowMs;

      if (this.trafficDirty || (!this.paused && !this.frozen && this.current.length)) {
        this.drawTraffic();
        this.trafficDirty = false;
      }

      if (this.streetController?.isActive()) {
        this.streetController.update(frameDt, this.lastAgentPoses);
        const heading = this.streetController.getCameraYaw();
        if (Math.abs(heading - this.lastHeading) > 1e-4) {
          this.lastHeading = heading;
          this.onHeading?.(heading);
        }
      } else {
        this.controls.update(nowMs);
        const heading = this.controls.getAzimuthalAngle();
        if (Math.abs(heading - this.lastHeading) > 1e-4) {
          this.lastHeading = heading;
          this.onHeading?.(heading);
        }
      }
      this.renderer.render(this.scene, this.camera);
    };
    render();
  }

  private handleCanvasClick(clientX: number, clientY: number) {
    if (this.streetController?.isActive()) return;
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
    if (this.streetController?.isActive()) {
      this.setStreetMode(false, false);
    }
    const origin = this.map?.origin ?? [459.23, 606.87];
    const tdnAssembly = this.map?.signalAssemblies?.find((a) => a.id === 'GS_283127795');
    const tdnSumoX = tdnAssembly?.x ?? 459.23;
    const tdnSumoY = tdnAssembly?.y ?? 606.87;
    const tdnX = tdnSumoX - origin[0];
    const tdnZ = -(tdnSumoY - origin[1]);
    this.controls.setView(
      new THREE.Vector3(
        topDown ? tdnX : tdnX + 95,
        topDown ? 260 : 110,
        topDown ? tdnZ + 0.01 : tdnZ + 125,
      ),
      new THREE.Vector3(tdnX, 0, tdnZ),
    );
  }

  load(data: MapData) {
    this.map = data;
    this.roadMask = new RoadSurfaceMask(data);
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
    this.buildingsLayer = buildBuildingsLayer(data.buildings, origin);
    const cutouts = this.buildingsLayer.navData.basementCutouts ?? [];
    const worldRingToHolePath = (ring: [number, number][]): THREE.Path =>
      new THREE.Path(ring.map(([wx, wz]) => new THREE.Vector2(wx, -wz)));
    const pointInRingXZ = (px: number, pz: number, ring: [number, number][]): boolean => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, zi] = ring[i];
        const [xj, zj] = ring[j];
        const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
        if (intersect) inside = !inside;
      }
      return inside;
    };

    let groundGeom: THREE.BufferGeometry;
    if (cutouts.length > 0) {
      const groundShape = new THREE.Shape([
        new THREE.Vector2(-4000, -4000),
        new THREE.Vector2(4000, -4000),
        new THREE.Vector2(4000, 4000),
        new THREE.Vector2(-4000, 4000),
      ]);
      for (const c of cutouts) {
        if (c.length >= 3) groundShape.holes.push(worldRingToHolePath(c));
      }
      groundGeom = new THREE.ShapeGeometry(groundShape);
      groundGeom.rotateX(-Math.PI / 2);
      groundGeom.translate(0, -.15, 0);
    } else {
      groundGeom = new THREE.PlaneGeometry(8000, 8000);
      groundGeom.rotateX(-Math.PI / 2);
      groundGeom.translate(0, -.15, 0);
    }
    const ground = new THREE.Mesh(
      groundGeom,
      new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 1, side: THREE.DoubleSide }),
    );
    this.scene.add(ground);

    const flatLayer = (features: MapData['land'] | undefined, color: number, height: number, applyCutouts = false) => {
      const geometries = (features || []).flatMap((f) => {
        const shape = polygon(f.polygons, origin);
        if (!shape) return [];
        if (applyCutouts && cutouts.length > 0 && f.polygons[0]?.length >= 3) {
          const outerWorld: [number, number][] = f.polygons[0].map(([x, y]) => [x - origin[0], -(y - origin[1])]);
          for (const c of cutouts) {
            if (c.length >= 3 && c.every(([cx, cz]) => pointInRingXZ(cx, cz, outerWorld))) {
              shape.holes.push(worldRingToHolePath(c));
            }
          }
        }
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
    flatLayer(data.land, 0xdfe9dc, -.03, true);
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
    // Road asphalt surface (Y = 0.08)
    const roadGeoms = data.surfaces.filter((s) => s.kind === 'road').flatMap((surface) => {
      const shape = polygon(surface.polygons, origin);
      if (!shape) return [];
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(0, 0.08, 0);
      if (geometry.getAttribute('uv')) geometry.deleteAttribute('uv');
      return [geometry.index ? geometry.toNonIndexed() : geometry];
    });
    if (roadGeoms.length) {
      const mergedRoad = mergeGeometries(roadGeoms, false);
      if (mergedRoad) {
        this.scene.add(new THREE.Mesh(mergedRoad, new THREE.MeshStandardMaterial({ color: 0x626a73, side: THREE.DoubleSide, roughness: 0.98 })));
      }
      roadGeoms.forEach((g) => g.dispose());
    }

    // Raised 3D sidewalks (depth = 0.30m, top at Y = 0.38m) with procedural Hanoi terrazzo paving tiles & curbstone blocks
    const { topMat: swTopMat, curbMat: swCurbMat } = createSidewalkMaterials();
    const swGroup = new THREE.Group();
    for (const surface of data.surfaces) {
      if (surface.kind !== 'sidewalk') continue;
      const outer = surface.polygons[0];
      if (!outer || outer.length < 3) continue;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [px, py] of outer) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      if (maxX - minX < 0.25 || maxY - minY < 0.25) continue;
      const shape = polygon(surface.polygons, origin);
      if (!shape) continue;
      const extrude = new THREE.ExtrudeGeometry(shape, { depth: SIDEWALK_DEPTH, bevelEnabled: false, curveSegments: 1 });
      extrude.rotateX(-Math.PI / 2);
      extrude.translate(0, SIDEWALK_BASE_Y, 0);
      swGroup.add(new THREE.Mesh(extrude, [swTopMat, swCurbMat]));
    }
    if (swGroup.children.length) this.scene.add(swGroup);

    // Sidewalk street furniture (stone tree pits, cantilevered street lamps, civic trash bins)
    const sidewalkDetails = buildSidewalkDetailsGroup(data.surfaces, data.trees, data.gates, origin);
    if (sidewalkDetails.group.children.length) this.scene.add(sidewalkDetails.group);

    // Raised 3D median planter islands along Duong Doi Bach Khoa (curb coping, textured lawn, shade trees & ornamental shrubs)
    const mediansGroup = buildRaisedMediansGroup(data.raisedMedians, origin);
    if (mediansGroup) this.scene.add(mediansGroup);

    const crosswalksMesh = buildCrosswalksMesh(data.crosswalks ?? [], origin);
    if (crosswalksMesh) this.scene.add(crosswalksMesh);

    const roadMarkingsMesh = buildRoadMarkingsMesh(data.roadMarkings, origin);
    if (roadMarkingsMesh) this.scene.add(roadMarkingsMesh);

    const fencesMesh = buildFencesMesh(data.fences, origin);
    if (fencesMesh) this.scene.add(fencesMesh);

    const gatesGroup = buildGatesGroup(data.gates, origin);
    if (gatesGroup) this.scene.add(gatesGroup);

    const benchesMesh = buildBenchesMesh(
      data.benches ?? [],
      origin,
      (x, y) => (pointInIndexedPolygons(x, y, sidewalkDetails.sidewalkPolys) ? SIDEWALK_TOP_Y : PLAZA_GROUND_Y),
    );
    if (benchesMesh) this.scene.add(benchesMesh);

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
        const baseY = pointInIndexedPolygons(tx, ty, sidewalkDetails.sidewalkPolys) ? SIDEWALK_TOP_Y : 0.1;
        dummy.position.set(wx, baseY + trunkH * 0.5, wz);
        dummy.scale.set(1, trunkH, 1);
        dummy.updateMatrix();
        trunkMesh.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(wx, baseY + trunkH + crownR * 0.68, wz);
        dummy.scale.set(crownR, crownR * 0.9, crownR);
        dummy.updateMatrix();
        crownMesh.setMatrixAt(idx, dummy.matrix);
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      crownMesh.instanceMatrix.needsUpdate = true;
      this.buildingGroup.add(trunkMesh, crownMesh);
    }
    if (!data.gates?.length && data.parabol) {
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
    this.streetWorld = new StreetWorld(data, this.buildingsLayer.navData);
    this.streetController = new StreetController(
      this.camera,
      this.renderer.domElement,
      this.streetWorld,
      {
        onHudChange: (hud) => this.onStreetHudChange?.(hud),
        onExitRequest: () => this.setStreetMode(false),
      },
    );
    this.scene.add(this.streetController.avatar.group);
    this.home();
  }

  isStreetMode(): boolean {
    return Boolean(this.streetController?.isActive());
  }

  setStreetMode(enabled: boolean, restorePose = true) {
    if (!this.streetController) return;
    if (enabled === this.streetController.isActive()) return;
    if (enabled) {
      this.savedBirdPose = this.controls.getPose();
      this.selectBuilding(null);
      this.controls.setEnabled(false);
      this.camera.fov = 54;
      this.camera.near = 0.15;
      this.camera.far = 3500;
      this.camera.updateProjectionMatrix();
      this.streetController.activate(true);
    } else {
      this.streetController.deactivate();
      this.camera.fov = 42;
      this.camera.near = 1;
      this.camera.far = 12000;
      this.camera.updateProjectionMatrix();
      this.controls.setEnabled(true);
      if (restorePose && this.savedBirdPose) {
        this.controls.setView(this.savedBirdPose.position, this.savedBirdPose.target);
      }
      this.savedBirdPose = undefined;
    }
  }

  resetStreetPlayer() {
    if (this.streetController?.isActive()) {
      this.streetController.resetToSpawn();
    }
  }

  focus(entity: Entity) {
    if (!this.map) return;
    if (this.streetController?.isActive()) {
      this.setStreetMode(false, false);
    }
    const [x, z] = bodyPosition(entity, this.map.origin);
    this.controls.setView(
      new THREE.Vector3(x + 22, 36, z + 28),
      new THREE.Vector3(x, 1, z),
    );
  }

  clearTraffic() {
    this.current = [];
    this.previous.clear();
    this.chaosState.clear();
    this.lastAgentPoses = [];
    this.lastSimTime = -1;
    this.frozen = undefined;
    this.trafficDirty = true;
  }

  setBuildings(visible: boolean) {
    this.buildingGroup.visible = visible;
    this.selectionGroup.visible = visible;
    if (this.buildingsLayer) this.buildingsLayer.badgeGroup.visible = visible;
    if (!visible) this.selectBuilding(null);
  }

  update(state: State) {
    const now = performance.now();
    if (state.simTime === 0 || state.status === 'idle') {
      this.previous.clear();
      this.chaosState.clear();
      this.lastSimTime = state.simTime;
      this.receivedAt = now;
    } else if (state.simTime !== this.lastSimTime) {
      this.previous = new Map(this.current.map((entity) => [entity.id, entity]));
      const expectedMs = (state.simSpeed ?? 1) >= 2 ? 100 : 200;
      const measuredMs = now - this.receivedAt || expectedMs;
      const clampedMs = Math.max(expectedMs * 0.75, Math.min(expectedMs * 1.8, measuredMs));
      this.interval = this.receivedAt > 0 ? this.interval * 0.65 + clampedMs * 0.35 : expectedMs;
      this.receivedAt = now;
      this.lastSimTime = state.simTime;
    }
    this.current = state.entities;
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
      if (!old) return entity;
      if (Math.hypot(entity.x - old.x, entity.y - old.y) > 75) return entity;
      return interpolateEntity(old, entity, fraction);
    });
  }

  private drawTraffic() {
    if (!this.map) return;
    const nowMs = performance.now();
    let dt = 0;
    if (!this.paused && !this.frozen) {
      dt = Math.min(0.1, Math.max(0, (nowMs - this.lastFrameMs) * 0.001));
      this.chaosTimeSec += dt;
    }
    this.lastFrameMs = nowMs;
    const posedEntities = this.poses();
    const chaoticPoses = computeChaoticPoses(posedEntities, this.map.origin, this.chaosTimeSec, {
      dtSec: dt,
      state: this.chaosState,
      roadMask: this.roadMask,
    });
    const origin = this.map.origin;
    const agentPoses: AgentPose[] = posedEntities.map((entity) => {
      const pose = chaoticPoses.get(entity.id);
      if (pose) {
        const groundY = entity.type === 'pedestrian' ? this.roadMask?.getPedestrianGroundY(pose.x, pose.z) : undefined;
        return { entity, x: pose.x, z: pose.z, yaw: pose.yaw, groundY };
      }
      const [x, z] = bodyPosition(entity, origin);
      const groundY = entity.type === 'pedestrian' ? this.roadMask?.getPedestrianGroundY(x, z) : undefined;
      return { entity, x, z, yaw: -entity.angle * Math.PI / 180, groundY };
    });
    this.lastAgentPoses = agentPoses;
    this.agents.update(agentPoses, this.frozen ? 0 : dt);
  }

  dispose() {
    cancelAnimationFrame(this.animation);
    this.resizeObserver.disconnect();
    this.streetController?.dispose();
    this.buildingsLayer?.dispose();
    this.trafficLights?.dispose();
    this.agents.dispose();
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
