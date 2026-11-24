// Standalone preview of the agent models (dev only): open /agents-preview.html with `npm run dev`.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AgentRenderer, type AgentPose } from './agentModels.ts';
import type { Entity } from './types.ts';

const host = document.getElementById('view')!;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf2f4f6);
scene.add(new THREE.HemisphereLight(0xffffff, 0x9ba3ab, 1.8));
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.position.set(-30, 65, 25);
scene.add(sun);

const road = new THREE.Mesh(new THREE.PlaneGeometry(40, 9), new THREE.MeshStandardMaterial({ color: 0xb9c0c7, roughness: 1 }));
road.rotation.x = -Math.PI / 2;
road.position.y = 0.08;
scene.add(road);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);
camera.position.set(-6, 6, 12);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);

const agents = new AgentRenderer();
scene.add(agents.group);

const sit = document.getElementById('sit') as HTMLInputElement;
const incident = document.getElementById('incident') as HTMLInputElement;

// SUMO-like entities moving along +X (angle 90°) on three lanes, looping over 40 m.
const lanes: { type: Entity['type']; speed: number; z: number; length: number; width: number }[] = [
  { type: 'pedestrian', speed: 1.3, z: -3, length: 0.25, width: 0.5 },
  { type: 'motorcycle', speed: 5, z: 0, length: 2, width: 0.8 },
  { type: 'car', speed: 8, z: 3, length: 4.6, width: 1.8 },
];
const positions = [-4, -2, 0];

function resize() {
  const { clientWidth: w, clientHeight: h } = host;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const poses: AgentPose[] = lanes.map((lane, i) => {
    const sitting = lane.type === 'pedestrian' && sit.checked;
    const speed = sitting ? 0 : lane.speed;
    positions[i] += speed * dt;
    if (positions[i] > 20) positions[i] -= 40;
    const entity: Entity = {
      id: `${lane.type}-demo`, type: lane.type, x: positions[i], y: -lane.z, angle: 90,
      length: lane.length, width: lane.width, speed,
      pose: sitting ? 'sit' : 'walk', incident: incident.checked,
    };
    return { entity, x: positions[i], z: lane.z, yaw: -Math.PI / 2 };
  });
  agents.update(poses, dt);
  controls.update();
  renderer.render(scene, camera);
});
