import * as THREE from 'three';
import type { PropConfig, WallSide } from '../../../shared/maps';
import type { Bounds, Pt } from '../../../shared/nav';
import { canvasTexture, tilingCanvasTexture } from '../texture';
import { mesh, textPlane } from '../toon';
import { Batch, FLOOR_TILE, box, lit, placed, surfaceMap, tileBox, type Kit } from './kit';
import { cityView, floorTiles, stoneSlabs, woodPanels } from './textures';

// The showroom's shell: the tiled floor, the walnut and stone walls with the factory glazing cut
// through the north wall and the way in through the south, and the dark slatted ceiling with its
// lines of light.

const SIDES: readonly WallSide[] = ['west', 'east', 'north', 'south'];
const T = 0.5;
const DOOR = { width: 2.8, height: 2.7 };
const WALL_TILE = 2.4;

/** A wall as somewhere to build: `at(u, d)` is the point `u` along it and `d` out through it from its inside face. */
interface WallFrame {
  side: WallSide;
  out: Pt;
  alongX: boolean;
  rotY: number;
  at(u: number, d: number): Pt;
  box(su: number, h: number, sd: number): THREE.BoxGeometry;
}

function wallFrame(b: Bounds, side: WallSide): WallFrame {
  const out: Pt = side === 'west' ? [-1, 0] : side === 'east' ? [1, 0] : side === 'north' ? [0, -1] : [0, 1];
  const alongX = side === 'north' || side === 'south';
  const face = side === 'west' ? b.minX : side === 'east' ? b.maxX : side === 'north' ? b.minZ : b.maxZ;
  return {
    side,
    out,
    alongX,
    rotY: Math.atan2(out[0], out[1]),
    at: (u, d) => (alongX ? [u, face + out[1] * d] : [face + out[0] * d, u]),
    box: (su, h, sd) => (alongX ? box(su, h, sd) : box(sd, h, su)),
  };
}

/** The wall whose face (x, z) is nearest: the one a window or a door is on. */
export function wallAt(b: Bounds, x: number, z: number): WallSide {
  const d = [
    [Math.abs(x - b.minX), 'west'],
    [Math.abs(x - b.maxX), 'east'],
    [Math.abs(z - b.minZ), 'north'],
    [Math.abs(z - b.maxZ), 'south'],
  ] as const;
  return [...d].sort((p, q) => p[0] - q[0])[0][1];
}

interface Hole {
  kind: 'door' | 'window';
  u: number;
  y: number;
  width: number;
  height: number;
}

/** Puts up the shell. Returns where the way in is, which way is out through it, and how to slide its doors (0 shut, 1 open). */
export function buildShell(kit: Kit, pal: { floor: string; wood: string; stone: string }): { doorAt: THREE.Vector3; out: Pt; slide(open: number): void } {
  const { plan, group, still, mats } = kit;
  const b = plan.bounds;
  const H = plan.height;
  const W = b.maxX - b.minX;
  const L = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const pieces = new Batch();
  const panes = new Batch();
  const slats = new Batch();
  const floorMat = surfaceMap(tilingCanvasTexture(512, 512, floorTiles(pal.floor)), 0.68);
  const woodMat = surfaceMap(tilingCanvasTexture(512, 512, woodPanels(pal.wood)), 0.72);
  const stoneMat = surfaceMap(tilingCanvasTexture(512, 512, stoneSlabs(pal.stone)), 0.88);
  const wallMat = (side: WallSide) => (side === 'west' ? stoneMat : woodMat);

  // The floor and its slab, and the dark ceiling void above the slats.
  pieces.add(tileBox(W + 2 * T, 0.4, L + 2 * T, FLOOR_TILE, { x: cx, y: -0.2, z: cz }), floorMat);
  pieces.add(tileBox(W + 2 * T, T, L + 2 * T, WALL_TILE, { x: cx, y: H + T / 2, z: cz }), mats.panel);
  kit.colliders.push({ minX: b.minX - 8, maxX: b.maxX + 8, minZ: b.minZ - 8, maxZ: b.maxZ + 8, top: 0 });

  // The slatted ceiling: a dark slat every 30 cm, and lines of warm light let in between them.
  for (let x = b.minX + 0.2; x <= b.maxX - 0.2; x += 0.3) slats.add(box(0.09, 0.16, L - 0.2).translate(x, H - 0.12, cz), mats.panel);
  for (const x of [-8, 0, 8]) for (const z0 of [-9, 4]) slats.add(box(0.05, 0.02, 9).translate(x, H - 0.26, z0), mats.glow);
  group.add(slats.build());

  // What's cut through each wall: a window for every window prop on it, and the way in.
  const props: PropConfig[] = plan.config?.props ?? [];
  const doorSide = wallAt(b, plan.door.x, plan.door.z);
  const holes: Record<WallSide, Hole[]> = { west: [], east: [], north: [], south: [] };
  for (const p of props) {
    if (p.kind !== 'window') continue;
    const side = wallAt(b, p.x, p.z);
    holes[side].push({ kind: 'window', u: side === 'north' || side === 'south' ? p.x : p.z, y: p.y ?? 0.95, width: p.width ?? 8, height: p.height ?? 2.8 });
  }
  holes[doorSide].push({ kind: 'door', u: doorSide === 'north' || doorSide === 'south' ? plan.door.x : plan.door.z, y: 0, width: DOOR.width, height: DOOR.height });

  for (const side of SIDES) {
    const f = wallFrame(b, side);
    // The side walls run past the end walls, to close the corners.
    const [lo, hi] = f.alongX ? [b.minX, b.maxX] : [b.minZ - T, b.maxZ + T];
    const piece = (u0: number, u1: number, y0: number, y1: number) => {
      if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
      const [x, z] = f.at((u0 + u1) / 2, T / 2);
      const [w, d] = f.alongX ? [u1 - u0, T] : [T, u1 - u0];
      pieces.add(tileBox(w, y1 - y0, d, WALL_TILE, { x, y: (y0 + y1) / 2, z }), wallMat(side));
    };
    const cut = holes[side].sort((p, q) => p.u - q.u);
    let from = lo;
    for (const o of cut) {
      const a = o.u - o.width / 2;
      const end = o.u + o.width / 2;
      piece(from, a, 0, H);
      piece(a, end, 0, o.y);
      piece(a, end, o.y + o.height, H);
      from = end;
      if (o.kind === 'window') windowFrame(kit, f, o, panes);
    }
    piece(from, hi, 0, H);
    // You stay inside: the windows and the way in are the workers' to go through.
    const [x0, z0] = f.at(lo, 0);
    const [x1, z1] = f.at(hi, T);
    kit.colliders.push({ minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), top: 99, fence: true });

    // A dark skirting along the foot of it, broken where the way in is.
    let s = f.alongX ? b.minX : b.minZ;
    const end = f.alongX ? b.maxX : b.maxZ;
    const skirt = (u0: number, u1: number) => {
      if (u1 - u0 < 0.05) return;
      const [x, z] = f.at((u0 + u1) / 2, -0.03);
      still.add(mesh(f.box(u1 - u0, 0.12, 0.06), mats.panel, x, 0.06, z, false));
    };
    for (const o of cut.filter((o) => o.kind === 'door')) {
      skirt(s, o.u - o.width / 2 - 0.2);
      s = o.u + o.width / 2 + 0.2;
    }
    skirt(s, end);

    // A shadow gap and a thin brass line where the panelling meets the ceiling.
    const [gx, gz] = f.at((lo + hi) / 2, -0.02);
    still.add(mesh(f.box(hi - lo, 0.05, 0.03), mats.metalDark, gx, H - 0.08, gz, false));
  }
  group.add(pieces.build());
  group.add(panes.build(false));

  // The city beyond the glazing: one wide picture, so the windows look out on something.
  const city = new THREE.Mesh(new THREE.PlaneGeometry(W + 10, H + 6), new THREE.MeshBasicMaterial({ map: canvasTexture(1024, 512, cityView()), toneMapped: false }));
  city.position.set(cx, H / 2, b.minZ - T - 6);
  group.add(city);

  // The way in: two glass leaves that slide apart, in a black frame.
  const way = holes[doorSide].find((o) => o.kind === 'door')!;
  const f = wallFrame(b, doorSide);
  const [dx, dz] = f.at(way.u, 0);
  const doorAt = new THREE.Vector3(dx, 0, dz);
  const frame = placed(dx, 0, dz, f.rotY);
  const w = DOOR.width;
  const h = DOOR.height;
  for (const sx of [-1, 1]) frame.add(mesh(box(0.16, h + 0.2, T + 0.16), mats.black, sx * (w / 2 + 0.08), (h + 0.2) / 2, T / 2));
  frame.add(mesh(box(w + 0.32, 0.2, T + 0.16), mats.black, 0, h + 0.1, T / 2));
  const sign = textPlane('🏢 Agent Office', { bg: '#1d2024', color: '#f3efe4', border: '#b08a5a', size: 56 });
  sign.scale.multiplyScalar(1.0);
  sign.position.set(0, h + 0.62, -0.05);
  sign.rotation.y = Math.PI;
  frame.add(sign);
  const leaves: THREE.Group[] = [];
  for (const sx of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.add(mesh(box(w / 2 - 0.04, h - 0.06, 0.05), mats.glass, 0, h / 2, 0, false));
    leaf.add(mesh(box(w / 2, 0.07, 0.1), mats.black, 0, h - 0.03, 0));
    leaf.add(mesh(box(w / 2, 0.07, 0.1), mats.black, 0, 0.03, 0));
    for (const ex of [-1, 1]) leaf.add(mesh(box(0.06, h, 0.1), mats.black, (ex * (w / 2)) / 2, h / 2, 0));
    leaf.add(mesh(box(0.03, h - 0.4, 0.03), mats.metal, sx * (w / 4 - 0.12), h / 2, 0.09, false));
    leaf.position.set((sx * w) / 4, 0, T / 2);
    frame.add(leaf);
    leaves.push(leaf);
  }
  group.add(frame);

  return {
    doorAt,
    out: f.out,
    slide(open) {
      const e = open * open * (3 - 2 * open);
      leaves.forEach((leaf, i) => (leaf.position.x = (i ? 1 : -1) * (w / 4 + e * (w / 2 - 0.1))));
    },
  };
}

/** A window's frame and its glass, in the hole the shell left for it. */
function windowFrame(kit: Kit, f: WallFrame, o: Hole, panes: Batch) {
  const { still, mats } = kit;
  const deep = T + 0.2;
  const mid = o.y + o.height / 2;
  const [wcx, wcz] = f.at(o.u, T / 2);
  const lap = 0.05;
  // Black metal frame, lapping into the opening.
  for (const sy of [-1, 1]) still.add(mesh(f.box(o.width + 0.24, 0.12, deep), mats.black, wcx, mid + sy * (o.height / 2 + 0.06 - lap), wcz));
  for (const su of [-1, 1]) {
    const [x, z] = f.at(o.u + su * (o.width / 2 + 0.06 - lap), T / 2);
    still.add(mesh(f.box(0.12, o.height, deep), mats.black, x, mid, z));
  }
  // Mullions: every 1.6 m, and a transom across.
  const lights = Math.max(2, Math.round(o.width / 1.6));
  for (let i = 1; i < lights; i++) {
    const [x, z] = f.at(o.u - o.width / 2 + (i * o.width) / lights, T / 2);
    still.add(mesh(f.box(0.07, o.height, 0.16), mats.black, x, mid, z, false));
  }
  still.add(mesh(f.box(o.width, 0.07, 0.16), mats.black, wcx, o.y + o.height * 0.68, wcz, false));
  // A stone sill to lean on, inside.
  const [sx, sz] = f.at(o.u, -0.16);
  still.add(mesh(f.box(o.width + 0.3, 0.09, 0.34), mats.stone, sx, o.y - 0.045, sz, false));
  const glass = new THREE.PlaneGeometry(o.width, o.height);
  glass.rotateY(f.rotY);
  glass.translate(wcx, mid, wcz);
  panes.add(glass, mats.glass);
  // A warm light along the head of the window, so the glazing reads at night too.
  const [lx, lz] = f.at(o.u, -0.02);
  still.add(mesh(f.box(o.width, 0.03, 0.03), lit('#fff1cf', { opacity: 0.7 }), lx, o.y + o.height + 0.02, lz, false));
}
