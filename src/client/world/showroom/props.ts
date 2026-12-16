import * as THREE from 'three';
import type { PropConfig } from '../../../shared/maps';
import { SHOWROOM_SIZE, type ShowroomPropKind } from '../../../shared/maps/showroom-props';
import { buildGong } from '../../features/gong/world';
import type { Interactable } from '../types';
import { canvasTexture } from '../texture';
import { mesh, roundedBox, textPlane } from '../toon';
import { MAX_LIGHTS, TABLE_TOP, box, collide, lit, placed, surface, type Kit } from './kit';
import { boardFace, whiteboardFace } from './textures';

// The props a showroom-style map places (see shared/maps/showroom-props.ts): the lockers, palms,
// planters, privacy screens, printer, pendant lights, displays, whiteboards, the gong, the coffee
// machine and the rest, each put up by its entry in PROPS. (A window is cut by the shell: shell.ts.)

/** A group at a prop's spot, turned its way. */
const at = (kit: Kit, p: PropConfig) => placed(p.x, kit.floorAt(p.x, p.z), p.z, p.rotY ?? 0);

/** A run of walnut lockers: a body of doors, each with a handle and a number plate. */
function lockers(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const w = (p.width ?? SHOWROOM_SIZE.lockers.width) * s;
  const h = (p.height ?? SHOWROOM_SIZE.lockers.height) * s;
  const d = SHOWROOM_SIZE.lockers.depth;
  const g = at(kit, p);
  g.add(mesh(box(w, h, d), kit.mats.wood, 0, h / 2, 0));
  g.add(mesh(box(w, 0.06, d + 0.04), kit.mats.metalDark, 0, h + 0.02, 0, false));
  g.add(mesh(box(w, 0.1, d + 0.02), kit.mats.panel, 0, 0.05, 0, false));
  const n = Math.max(2, Math.round(w / 0.6));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i * w) / n + w / n / 2;
    g.add(mesh(box(w / n - 0.03, h - 0.2, 0.02), kit.mats.wood, x, h / 2, d / 2 + 0.005, false));
    g.add(mesh(box(w / n - 0.12, 0.02, 0.03), kit.mats.metal, x, h - 0.16, d / 2 + 0.03, false));
    g.add(mesh(box(0.02, 0.14, 0.05), kit.mats.metal, x + w / n / 2 - 0.09, h / 2, d / 2 + 0.04, false));
    g.add(mesh(box(0.16, 0.06, 0.01), kit.mats.white, x, h / 2 + 0.34, d / 2 + 0.03, false));
  }
  kit.still.add(g);
  collide(kit, p.x, p.z, w, d, p.rotY ?? 0, h);
}

const LEAVES = ['#3f7f4b', '#4f9358', '#2f6b3f', '#67a86a'];

/** An executive palm: a ceramic pot, a trunk, and a crown of long fronds. */
function palm(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const g = at(kit, p);
  g.scale.setScalar(s);
  const h = 1.9 + ((p.x * 7 + p.z * 3) % 5) * 0.08;
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.46, 18), kit.mats.white, 0, 0.23, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 18), kit.mats.pad, 0, 0.46, 0, false));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, h, 8), surface('#8a6a44', 0.9), 0, 0.46 + h / 2, 0));
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9 + 0.4;
    const leaf = mesh(new THREE.SphereGeometry(0.34, 8, 6), surface(LEAVES[i % LEAVES.length], 0.8), Math.sin(a) * 0.34, 0.5 + h, Math.cos(a) * 0.34);
    leaf.scale.set(0.5, 0.09, 1.5);
    leaf.rotation.y = a;
    leaf.rotation.z = 0.32;
    g.add(leaf);
  }
  g.add(mesh(new THREE.SphereGeometry(0.2, 10, 8), surface(LEAVES[1], 0.8), 0, 0.5 + h + 0.06, 0, false));
  kit.still.add(g);
  collide(kit, p.x, p.z, 0.6 * s, 0.6 * s, 0, 0.46 * s);
}

/** A long planter trough with clipped greenery, under a window or against a wall. */
function planter(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const w = (p.width ?? SHOWROOM_SIZE.planter.width) * s;
  const d = SHOWROOM_SIZE.planter.depth * s;
  const g = at(kit, p);
  g.add(mesh(roundedBox(w, 0.5, d, 0.06), kit.mats.stone, 0, 0.25, 0));
  g.add(mesh(box(w - 0.12, 0.04, d - 0.12), surface('#2f2a20', 1), 0, 0.5, 0, false));
  const n = Math.max(4, Math.round(w / 0.34));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.18 + (i * (w - 0.36)) / (n - 1);
    const tall = 0.3 + ((i * 37) % 5) * 0.05;
    g.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), surface(LEAVES[i % LEAVES.length], 0.82), x, 0.52 + tall / 2, (i % 2 ? 0.07 : -0.07)));
    g.add(mesh(new THREE.ConeGeometry(0.12, tall, 7), surface(LEAVES[(i + 1) % LEAVES.length], 0.82), x + 0.06, 0.5 + tall / 2, 0));
  }
  kit.still.add(g);
  collide(kit, p.x, p.z, w, d, p.rotY ?? 0, 0.5 * s);
}

/** A freestanding white acoustic screen on two feet, its face in soft vertical ribs. */
function divider(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const w = (p.width ?? SHOWROOM_SIZE.divider.width) * s;
  const h = 1.5 * s;
  const g = at(kit, p);
  g.add(mesh(box(w, h, 0.06), kit.mats.white, 0, h / 2 + 0.06, 0));
  for (let i = 0; i < Math.round(w / 0.12); i++) g.add(mesh(box(0.05, h - 0.08, 0.015), surface('#e2e0da', 0.9), -w / 2 + 0.06 + i * 0.12, h / 2 + 0.06, 0.038, false));
  for (const sx of [-1, 1]) g.add(mesh(box(0.08, 0.06, 0.5), kit.mats.metalDark, sx * (w / 2 - 0.12), 0.03, 0, false));
  kit.still.add(g);
  collide(kit, p.x, p.z, w, 0.5, p.rotY ?? 0, h);
}

/** An office printer on its stand, its screen awake. */
function printer(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const { width: w, depth: d } = SHOWROOM_SIZE.printer;
  const g = at(kit, p);
  g.scale.setScalar(s);
  g.add(mesh(box(w, 0.62, d), kit.mats.white, 0, 0.68, 0));
  g.add(mesh(box(w - 0.1, 0.2, d - 0.1), kit.mats.black, 0, 1.02, 0));
  g.add(mesh(box(w - 0.2, 0.05, d - 0.16), kit.mats.metalDark, 0, 0.38, 0.02, false));
  g.add(mesh(box(0.32, 0.2, 0.02), lit('#9fd8ff'), -w / 2 + 0.28, 0.86, d / 2 + 0.012, false));
  g.add(mesh(box(w - 0.3, 0.02, 0.3), kit.mats.white, 0, 0.74, d / 2 + 0.1, false));
  for (const sx of [-1, 1]) g.add(mesh(box(0.06, 0.38, d - 0.1), kit.mats.metalDark, sx * (w / 2 - 0.08), 0.19, 0));
  collide(kit, p.x, p.z, w * s, d * s, p.rotY ?? 0, 1.12 * s);
  kit.still.add(g);
}

/** A linear pendant: a black bar hanging from the ceiling, its warm lens along the bottom, down to `y`. */
function lamp(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const y = p.y ?? kit.height - 0.55;
  const g = placed(p.x, y, p.z);
  const len = 2.6 * s;
  for (const sz of [-1, 1]) g.add(mesh(box(0.02, kit.height - y, 0.02), kit.mats.black, 0, (kit.height - y) / 2, sz * (len / 2 - 0.2), false));
  g.add(mesh(box(0.16, 0.12, len), kit.mats.black, 0, 0, 0, false));
  g.add(mesh(box(0.12, 0.02, len - 0.1), kit.mats.glow, 0, -0.07, 0, false));
  kit.still.add(g);
  if (!p.light || kit.lights.length >= MAX_LIGHTS) return;
  const light = new THREE.PointLight('#fff0d0', 26, 20, 1.8);
  light.position.set(p.x, y - 0.4, p.z);
  kit.group.add(light);
  kit.lights.push(light);
}

/** A display on a wall: a thin black frame with a productivity board on it. */
function screen(kit: Kit, p: PropConfig) {
  const w = p.width ?? 2.4;
  const h = p.height ?? 1.4;
  const g = placed(p.x, p.y ?? 2.2, p.z, p.rotY ?? 0);
  g.add(mesh(box(w + 0.14, h + 0.14, 0.06), kit.mats.black, 0, 0, 0.04, false));
  const px = 512;
  const py = Math.max(64, Math.round((px * h) / w));
  const ink = `#${kit.mats.accent.color.getHexString()}`;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTexture(px, py, boardFace(ink, Math.round(p.x * 7 + p.z * 13))), toneMapped: false }));
  face.position.z = 0.075;
  g.add(face);
  kit.group.add(g);
}

/** A whiteboard on a wall: white face, an aluminium frame, a marker tray. */
function whiteboard(kit: Kit, p: PropConfig) {
  const w = p.width ?? 3;
  const h = p.height ?? 1.2;
  const g = placed(p.x, p.y ?? 1.8, p.z, p.rotY ?? 0);
  g.add(mesh(box(w + 0.1, h + 0.1, 0.05), kit.mats.metal, 0, 0, 0.03, false));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTexture(512, 256, whiteboardFace()), toneMapped: false }));
  face.position.z = 0.058;
  g.add(face);
  g.add(mesh(box(w - 0.1, 0.03, 0.1), kit.mats.metalDark, 0, -h / 2 - 0.08, 0.1, false));
  kit.group.add(g);
}

/** A coffee machine against a wall: a cup from it perks you up, like the office's coffee. */
function dispenser(kit: Kit, p: PropConfig): Interactable {
  const s = p.scale ?? 1;
  const { width: w, depth: d } = SHOWROOM_SIZE.dispenser;
  const g = at(kit, p);
  g.scale.setScalar(s);
  const { black, white, glow, metal } = kit.mats;
  g.add(mesh(roundedBox(w, 1.9, d, 0.06), surface('#2c3136', 0.5, 0.4), 0, 0.95, 0));
  g.add(mesh(box(w - 0.24, 0.5, 0.03), black, 0, 1.42, d / 2 + 0.01, false));
  g.add(mesh(box(w - 0.4, 0.05, 0.02), glow, 0, 1.55, d / 2 + 0.03, false));
  g.add(mesh(box(w - 0.4, 0.05, 0.02), glow, -0.1, 1.42, d / 2 + 0.03, false));
  g.add(mesh(box(w - 0.3, 0.42, 0.05), black, 0, 0.84, d / 2 - 0.02, false));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.11, 8), metal, 0, 1.0, d / 2 + 0.05, false));
  g.add(mesh(box(w - 0.4, 0.04, 0.22), metal, 0, 0.62, d / 2 + 0.08, false));
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.13, 12), white, 0, 0.71, d / 2 + 0.08, false));
  const sign = textPlane('☕ Coffee', { bg: '#1d2024', color: '#f3efe4', border: '#b08a5a', size: 48 });
  sign.scale.multiplyScalar(0.55);
  sign.position.set(0, 2.05, d / 2 - 0.08);
  g.add(sign);
  kit.group.add(g);
  const r = p.rotY ?? 0;
  collide(kit, p.x, p.z, w * s, d * s, r, 99);
  const it: Interactable = { kind: 'coffee', label: '☕ Coffee machine', x: p.x + Math.sin(r) * 1.1, y: 0, z: p.z + Math.cos(r) * 1.1, radius: 1.5 };
  g.userData.interact = it;
  return it;
}

/** A console table with nothing to sit at. */
function table(kit: Kit, p: PropConfig) {
  const w = (p.width ?? SHOWROOM_SIZE.table.width) * (p.scale ?? 1);
  const l = (p.length ?? SHOWROOM_SIZE.table.length) * (p.scale ?? 1);
  const g = at(kit, p);
  g.add(mesh(roundedBox(w, 0.07, l, 0.04), kit.mats.oak, 0, TABLE_TOP - 0.035, 0));
  for (const sz of [-1, 1]) g.add(mesh(box(Math.max(0.3, w - 0.4), TABLE_TOP - 0.07, 0.08), kit.mats.metalDark, 0, (TABLE_TOP - 0.07) / 2, sz * (l / 2 - 0.25)));
  g.add(mesh(box(w - 0.3, 0.03, l - 0.4), kit.mats.metalDark, 0, TABLE_TOP - 0.11, 0, false));
  kit.still.add(g);
  collide(kit, p.x, p.z, w, l, p.rotY ?? 0, TABLE_TOP);
}

/** A rug: a soft rectangle on the floor; you walk over it. */
function rug(kit: Kit, p: PropConfig) {
  const w = (p.width ?? 4) * (p.scale ?? 1);
  const l = (p.length ?? 3) * (p.scale ?? 1);
  const g = at(kit, p);
  g.add(mesh(box(w, 0.015, l), surface('#8b8378', 1), 0, 0.008, 0, false));
  g.add(mesh(box(w - 0.18, 0.016, l - 0.18), surface('#a39a8d', 1), 0, 0.009, 0, false));
  kit.still.add(g);
}

/** A low lounge sofa: a padded base, a back and two arms. */
function sofa(kit: Kit, p: PropConfig) {
  const s = p.scale ?? 1;
  const { width: w, depth: d } = SHOWROOM_SIZE.sofa;
  const g = at(kit, p);
  g.scale.setScalar(s);
  g.add(mesh(roundedBox(w, 0.36, d, 0.08), surface('#6d6153', 0.95), 0, 0.18, 0));
  g.add(mesh(roundedBox(w - 0.3, 0.12, d - 0.2, 0.06), surface('#7c7060', 0.95), 0, 0.4, 0.03));
  g.add(mesh(roundedBox(w, 0.5, 0.18, 0.07), surface('#6d6153', 0.95), 0, 0.52, -d / 2 + 0.1));
  for (const sx of [-1, 1]) g.add(mesh(roundedBox(0.16, 0.44, d, 0.06), surface('#6d6153', 0.95), sx * (w / 2 - 0.08), 0.38, 0));
  collide(kit, p.x, p.z, w * s, d * s, p.rotY ?? 0, 0.7 * s);
  kit.still.add(g);
}

/** Each kind of prop, put up (every kind there is has one: see SHOWROOM_PROP_KINDS). */
export const PROPS: Record<ShowroomPropKind, (kit: Kit, p: PropConfig) => void> = {
  // Cut through its wall by the shell, frame and glass and all.
  window: () => {},
  lockers,
  palm,
  planter,
  divider,
  printer,
  lamp,
  screen,
  whiteboard,
  gong: (kit, p) => {
    const gong = buildGong({ x: p.x, y: kit.floorAt(p.x, p.z), z: p.z, rotY: p.rotY ?? 0 });
    kit.group.add(gong.group);
    kit.colliders.push(...gong.colliders);
    kit.interactables.push(gong.interactable);
    kit.gong = gong;
  },
  dispenser: (kit, p) => kit.interactables.push(dispenser(kit, p)),
  table,
  rug,
  sofa,
};
