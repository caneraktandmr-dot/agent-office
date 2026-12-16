import type { Circle, Rect } from '../nav.js';
import { PROP_SIZE, boxFootprint } from './props.js';
import type { PropConfig } from './types.js';

/*
 * The pieces a showroom-style map can put up (MapConfig.props), and how much floor each takes, as
 * ./props.ts has the castle's and ./station-props.ts the station's. How each one looks is the
 * showroom builder's (world/showroom/): a modern office in walnut, stone and glass.
 */

export const SHOWROOM_PROP_KINDS = {
  /** A window cut through the wall it's on, its sill at `y`, `width` by `height`: the city shows through it. */
  window: 'A window out onto the city',
  /** A run of walnut lockers against a wall, `width` wide and `height` tall. */
  lockers: 'A run of wooden lockers',
  /** An executive palm in a pot. */
  palm: 'A potted palm',
  /** A long planter trough, `width` wide. */
  planter: 'A planter trough',
  /** A freestanding white privacy screen, `width` wide. */
  divider: 'A white privacy screen',
  /** An office printer on its stand. */
  printer: 'An office printer',
  /** A linear pendant light hanging from the ceiling, down to `y`. */
  lamp: 'A linear pendant light',
  /** A display on a wall, its middle at `y`, `width` by `height`, facing `rotY`. */
  screen: 'A display on a wall',
  /** A whiteboard on a wall, its middle at `y`, `width` by `height`. */
  whiteboard: 'A whiteboard on a wall',
  /** The gong a merged pull request rings (one per map). */
  gong: 'The merge gong',
  /** A coffee machine: a cup perks you up, like the office's coffee. */
  dispenser: 'A coffee machine',
  /** A console table with nothing to sit at, `width` by `length`. */
  table: 'A console table without seats',
  /** A rug on the floor, `width` by `length`; you walk over it. */
  rug: 'A rug on the floor',
  /** A low lounge sofa. */
  sofa: 'A lounge sofa',
} as const;
export type ShowroomPropKind = keyof typeof SHOWROOM_PROP_KINDS;

/** The size of a locker run, a printer and the rest, before `scale`. */
export const SHOWROOM_SIZE = {
  lockers: { width: 6, depth: 0.6, height: 2.4 },
  palm: 0.75,
  planter: { width: 2.4, depth: 0.7 },
  divider: { width: 1.6, depth: 0.24 },
  printer: { width: 1.1, depth: 0.75 },
  lamp: 0.9,
  dispenser: { width: 1.1, depth: 0.7 },
  table: { width: 1.4, length: 3 },
  sofa: { width: 2.2, depth: 0.9 },
} as const;

/** How much floor a showroom's prop takes: a box, a circle, or none (it's on a wall, in the floor or up in the air). */
export function showroomFootprint(p: PropConfig): { rect?: Rect; circle?: Circle } | null {
  const s = p.scale ?? 1;
  const r = p.rotY ?? 0;
  switch (p.kind) {
    case 'lockers':
      return { rect: boxFootprint(p.x, p.z, (p.width ?? SHOWROOM_SIZE.lockers.width) * s, SHOWROOM_SIZE.lockers.depth * s, r) };
    case 'palm':
      return { circle: [p.x, p.z, SHOWROOM_SIZE.palm * s] };
    case 'planter':
      return { rect: boxFootprint(p.x, p.z, (p.width ?? SHOWROOM_SIZE.planter.width) * s, SHOWROOM_SIZE.planter.depth * s, r) };
    case 'divider':
      return { rect: boxFootprint(p.x, p.z, (p.width ?? SHOWROOM_SIZE.divider.width) * s, SHOWROOM_SIZE.divider.depth * s, r) };
    case 'printer':
      return { rect: boxFootprint(p.x, p.z, SHOWROOM_SIZE.printer.width * s, SHOWROOM_SIZE.printer.depth * s, r) };
    case 'gong':
      return { rect: boxFootprint(p.x, p.z, PROP_SIZE.gong.width, PROP_SIZE.gong.depth, r) };
    case 'dispenser':
      return { rect: boxFootprint(p.x, p.z, SHOWROOM_SIZE.dispenser.width * s, SHOWROOM_SIZE.dispenser.depth * s, r) };
    case 'table':
      return { rect: boxFootprint(p.x, p.z, (p.width ?? SHOWROOM_SIZE.table.width) * s, (p.length ?? SHOWROOM_SIZE.table.length) * s, r) };
    case 'sofa':
      return { rect: boxFootprint(p.x, p.z, SHOWROOM_SIZE.sofa.width * s, SHOWROOM_SIZE.sofa.depth * s, r) };
    default:
      return null;
  }
}

/** How high up a showroom's prop that's on a wall or hangs from the ceiling reaches (0 for what stands on the floor). */
export function showroomTop(p: PropConfig): number {
  switch (p.kind) {
    case 'window':
      return (p.y ?? 0) + (p.height ?? 2.8);
    case 'screen':
    case 'whiteboard':
      return (p.y ?? 2.2) + (p.height ?? 1.4) / 2;
    case 'lamp':
      return p.y ?? 0;
    case 'lockers':
      return (p.height ?? SHOWROOM_SIZE.lockers.height) * (p.scale ?? 1);
    default:
      return 0;
  }
}
