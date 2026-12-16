import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapPlan } from '../../../shared/maps';
import { boxFootprint } from '../../../shared/maps/props';
import type { Gong } from '../../features/gong/world';
import type { Collider, DeskView, Interactable } from '../types';
import { mesh } from '../toon';

// What every part of the showroom is built with: its sizes, the Kit the builder hands each part,
// the materials in the map's colors, and how a part says what's in the way.

/** The most pendant lights that light the room for real (the rest just glow). */
export const MAX_LIGHTS = 6;
export const TABLE_TOP = 0.74;
export const BENCH_TOP = 0.45;
/** How big one tile of the floor's stone is, and of the walls' panelling (m). */
export const FLOOR_TILE = 1.2;
export const WALL_TILE = 2.4;

/** What the builder hands each part: where to put meshes, what's in the way, and what moves or glows. */
export interface Kit {
  plan: MapPlan;
  /** The top of whatever the floor is at (x, z). */
  floorAt(x: number, z: number): number;
  group: THREE.Group;
  /** Merged into a few draw calls at the end: whatever never moves, and has no picture on it. */
  still: THREE.Group;
  colliders: Collider[];
  interactables: Interactable[];
  mats: Mats;
  height: number;
  /** Every seat by id, as it's built. */
  desks: Map<string, DeskView>;
  lights: THREE.PointLight[];
  /** What turns, and how fast (rad/s, about y). */
  spinners: { obj: THREE.Object3D; speed: number }[];
  /** What pulses: `set` is handed 0–1, `rate` times a second, each `phase` out of step. */
  pulses: { set(k: number): void; rate: number; phase: number }[];
  gong?: Gong;
}

export interface Mats {
  /** Walnut panelling and lockers. */
  wood: THREE.Material;
  /** The oak the benches and the meeting table are made of. */
  oak: THREE.Material;
  /** The grey stone of the feature wall and the floor trim. */
  stone: THREE.Material;
  /** The dark slats of the ceiling and the black metal of the frames. */
  panel: THREE.Material;
  metal: THREE.Material;
  metalDark: THREE.Material;
  black: THREE.Material;
  white: THREE.Material;
  /** The black mesh of the chairs, and the padded bench seats. */
  pad: THREE.Material;
  glass: THREE.Material;
  /** Warm light: the lines in the ceiling, the displays' glow. */
  glow: THREE.MeshBasicMaterial;
  /** Light in the floor's color, so each project's office is its own. */
  accent: THREE.MeshBasicMaterial;
  leaf: THREE.Material;
}

/** `color`, `k` lighter (or darker, below 0). */
export function shade(color: string, k: number): string {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, k);
  return `#${c.getHexString()}`;
}

/** A real-world surface: matte by default, `metalness` for the things that are metal. */
export function surface(color: THREE.ColorRepresentation, roughness = 0.75, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

/** A real-world surface with a picture on it (see ../texture). */
export function surfaceMap(map: THREE.Texture, roughness = 0.8, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness, metalness });
}

/** Something that glows: unlit, and without the toon outline. */
export function lit(color: THREE.ColorRepresentation, opts: { opacity?: number; additive?: boolean; side?: THREE.Side } = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, side: opts.side ?? THREE.FrontSide });
  if (opts.opacity !== undefined || opts.additive) {
    m.transparent = true;
    m.opacity = opts.opacity ?? 1;
    m.depthWrite = false;
    if (opts.additive) m.blending = THREE.AdditiveBlending;
  }
  m.userData.outlineParameters = { visible: false };
  return m;
}

/** The colors of the room, as the map's palette has them. */
export function materials(pal: { floor: string; stone: string; wood: string; panel: string; metal: string; glow: string }): Mats {
  const glass = new THREE.MeshPhysicalMaterial({ color: '#cfe4ef', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
  glass.userData.outlineParameters = { visible: false };
  return {
    wood: surface(pal.wood, 0.72),
    oak: surface(shade(pal.wood, 0.2), 0.62),
    stone: surface(pal.stone, 0.9),
    panel: surface(pal.panel, 0.62),
    metal: surface(pal.metal, 0.45, 0.55),
    metalDark: surface(shade(pal.metal, -0.16), 0.4, 0.7),
    black: surface('#191b1d', 0.5, 0.25),
    white: surface('#f1f0ec', 0.85),
    pad: surface('#232629', 0.9),
    glass,
    glow: lit(pal.glow),
    accent: lit(pal.glow),
    leaf: surface('#3f7f4b', 0.78),
  };
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/**
 * A box whose picture tiles across it at `tile` meters a repeat, laid out by where it is in the
 * world (its middle at `at`), so the panels on one piece of wall line up with the next piece's.
 */
export function tileBox(w: number, h: number, d: number, tile: number, at: { x: number; y: number; z: number }): THREE.BufferGeometry {
  const geo = box(w, h, d);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + at.x;
    const y = pos.getY(i) + at.y;
    const z = pos.getZ(i) + at.z;
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, z / tile, y / tile);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  geo.translate(at.x, at.y, at.z);
  return geo;
}

/** Pieces with a picture on them (see tileBox), gathered as they're built and merged into one mesh per material. */
export class Batch {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(geo: THREE.BufferGeometry, mat: THREE.Material) {
    const list = this.by.get(mat) ?? [];
    list.push(geo);
    this.by.set(mat, list);
  }

  /** One mesh per material, casting shadows or not. */
  build(shadow = true): THREE.Group {
    const out = new THREE.Group();
    for (const [mat, geos] of this.by) {
      out.add(mesh(mergeGeometries(geos)!, mat, 0, 0, 0, shadow));
      for (const g of geos) g.dispose();
    }
    this.by.clear();
    return out;
  }
}

/** Something `w` by `d` at (x, z), turned `rotY`, standing `top` high: in the way (see Collider). */
export function collide(kit: Kit, x: number, z: number, w: number, d: number, rotY: number, top: number, extra: Partial<Collider> = {}) {
  const [minX, maxX, minZ, maxZ] = boxFootprint(x, z, w, d, rotY);
  kit.colliders.push({ minX, maxX, minZ, maxZ, top, ...extra });
}

export const xz = (p: { x: number; z: number }) => ({ x: p.x, z: p.z });

/** A group at (x, y, z), turned `rotY`. */
export function placed(x: number, y: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  return g;
}
