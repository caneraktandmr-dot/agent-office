import type { MapConfig, PropConfig } from './types.js';

/*
 * The showroom: a modern real-world office, the kind the photos on the wall are of. A wide hall
 * floored in big grey stone tiles, under a dark slatted ceiling with lines of warm light in it.
 * One long wall is factory glazing looking out over the city; the others are walnut panelling and
 * a grey stone feature wall. The workers sit at U-shaped oak benches in white-divided clusters;
 * board agents have sleek stands under the wall displays, meetings round a walnut table, and you
 * have a leather chair at a desk of your own in the south-west corner.
 *
 * It's all data, like the castle and the station (./castle.ts, ./station.ts): moving something is
 * changing a number here, or a map of your own that `extends: 'showroom'` in the office's
 * .agent-office/maps/ (docs/maps.md).
 *
 * North (-z) is the window wall; x is across the hall, west (-x) to east (+x); the way in is south.
 */

const W = 30;
const L = 34;
const H = 4.4;
/** Just off the inside of each side wall. */
const WALL_X = W / 2 - 0.08;
const WALL_Z = L / 2 - 0.08;
/** The boards hang down the side walls, two a side, a board agent under each. */
const BOARD_Z = [-6, 6];
/** The middle of each U-shaped bench cluster, and where its three benches sit. */
const CLUSTERS_X = [-7, 7];
const BACK_Z = -9;
const ARM_Z = -5.7;
const ARM_OFF = 3.5;
const facing = (side: number) => (side < 0 ? Math.PI / 2 : -Math.PI / 2);

const benches = CLUSTERS_X.flatMap((cx) => [
  { name: 'Cluster back bench', x: cx, z: BACK_Z, length: 6, rotY: Math.PI / 2, seats: 3 },
  { name: 'Cluster left bench', x: cx - ARM_OFF, z: ARM_Z, length: 5.4, rotY: 0, seats: 3 },
  { name: 'Cluster right bench', x: cx + ARM_OFF, z: ARM_Z, length: 5.4, rotY: 0, seats: 3 },
]);

const props: PropConfig[] = [
  // Factory glazing across the north wall: three tall windows, the city beyond them.
  ...[-10, 0, 10].map((x) => ({ kind: 'window', x, z: -L / 2, y: 0.95, width: 8.4, height: 2.9, rotY: 0 })),
  // Lines of warm light in the slatted ceiling.
  ...[-8, 0, 8].flatMap((x) => [-8, 4].map((z, i) => ({ kind: 'lamp', x, z, y: H - 0.55, light: i === 0 && x === 0 }))),
  ...[-8, 0, 8].map((x) => ({ kind: 'lamp', x, z: 12, y: H - 0.55 })),
  // Walnut lockers by the way in.
  { kind: 'lockers', x: -7.5, z: WALL_Z - 0.35, width: 6, height: 2.4, rotY: Math.PI },
  // Palms at the corners and between the windows.
  { kind: 'palm', x: -13.4, z: -14.6 },
  { kind: 'palm', x: 13.4, z: -14.6 },
  { kind: 'palm', x: 13.2, z: 13.4 },
  { kind: 'palm', x: -13.2, z: 13.6, scale: 0.9 },
  // The printer and the coffee machine.
  { kind: 'printer', x: 12.6, z: 13.8, rotY: -Math.PI / 2 },
  { kind: 'dispenser', x: 13.9, z: 8, rotY: -Math.PI / 2 },
  // A whiteboard and a display on the east wall.
  { kind: 'whiteboard', x: WALL_X, z: 13, y: 1.8, width: 3, height: 1.2, rotY: -Math.PI / 2 },
  { kind: 'screen', x: WALL_X, z: -13, y: 2.1, width: 3.2, height: 1.8, rotY: -Math.PI / 2 },
  // The merge gong, by the west wall.
  { kind: 'gong', x: -12.8, z: 5.6, rotY: Math.PI / 2 },
  // A console table on the east side of the way in, and a rug under the meeting table.
  { kind: 'table', x: 8.5, z: 15.4, width: 1.3, length: 2.6, rotY: 0 },
  { kind: 'rug', x: 10, z: 11, width: 5.6, length: 5.6, rotY: 0 },
];

export const SHOWROOM: MapConfig = {
  id: 'showroom',
  name: 'Modern office',
  icon: '🏢',
  description:
    'A modern office in walnut, stone and glass: grey tile floor, a dark slatted ceiling, factory windows over the city, U-shaped oak benches with white dividers, palms and wooden lockers. Workers sit at the benches and line up at your desk when they’re done or need you. Speak to the office manager to bring a new one in.',
  style: 'showroom',
  hall: { width: W, length: L, height: H },
  spawn: { x: 0, z: 13.4, rotY: Math.PI },
  door: { x: 0, z: 16.4 },
  // Your own corner office: a leather chair at a walnut desk, no dais to climb.
  throne: { x: -11.6, z: 13.4, rotY: Math.PI, dais: { width: 5, depth: 2.8, height: 0, steps: 0 }, label: '🪑 Your chair' },
  herald: { x: -10.9, z: 10.4, rotY: 0, name: 'Office manager', says: 'Speak to me to bring a new worker in', ask: 'What are they working on?', button: 'Onboard them 🏢' },
  // The queue for your desk, running east from the west wall, each facing your chair.
  lineup: { x: -13.6, z: 10.4, rotY: 0, step: [1.35, 0], count: 8 },
  tables: benches,
  stations: {
    issues: { x: -12.6, z: BOARD_Z[0], rotY: -Math.PI / 2 },
    queue: { x: -12.6, z: BOARD_Z[1], rotY: -Math.PI / 2 },
    pulls: { x: 12.6, z: BOARD_Z[0], rotY: Math.PI / 2 },
  },
  // The meeting table, east of the middle, with its display behind it.
  council: { x: 10, z: 11, rotY: Math.PI / 2 },
  boards: {
    issues: { x: -WALL_X, y: 2.5, z: BOARD_Z[0], rotY: Math.PI / 2, width: 4.6, height: 2.4, label: '📌 Issues' },
    queue: { x: -WALL_X, y: 2.5, z: BOARD_Z[1], rotY: Math.PI / 2, width: 4.6, height: 2.4, label: '🗂️ Task queue' },
    pulls: { x: WALL_X, y: 2.5, z: BOARD_Z[0], rotY: -Math.PI / 2, width: 4.6, height: 2.4, label: '🔀 Pull requests' },
    services: { x: WALL_X, y: 2.5, z: BOARD_Z[1], rotY: -Math.PI / 2, width: 4.6, height: 2.4, label: '🛠️ Services' },
  },
  props,
  agents: { outfit: 'none', ageMinutes: 0 },
  palette: {
    floor: '#c8cbcd',
    stone: '#7f8286',
    wood: '#6a4a33',
    panel: '#2f3235',
    metal: '#4d5257',
    glow: '#ffe6b0',
  },
};
