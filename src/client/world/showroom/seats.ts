import * as THREE from 'three';
import { KIOSK, STATION_AGENT, deskSeat, type DeskDef, type StationKind } from '../../../shared/layout';
import { BENCH_OUT, COUNCIL, THRONE_SIZE } from '../../../shared/maps';
import { boxFootprint } from '../../../shared/maps/props';
import { deskPoint } from '../../../shared/nav';
import { vacancyMarker } from '../office';
import type { DeskView, Interactable } from '../types';
import { mesh, roundedBox, textPlane } from '../toon';
import { BENCH_TOP, TABLE_TOP, box, collide, lit, xz, type Kit } from './kit';

// Where everyone sits and stands in the showroom: the oak benches with a place at each for a
// worker and a white screen between the facing rows, the board agents' stands, the meeting table,
// and your own desk with its leather chair in the corner. Everything is where the plan has it (see
// planMap), as in the castle and the station.

/** The oak benches the workers work at, as the plan has them: an oak top, a white divider down the middle, a padded seat down each side, a PC under it. */
export function buildBenches(kit: Kit) {
  const { mats } = kit;
  for (const t of kit.plan.tables) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    g.rotation.y = t.rotY;
    g.add(mesh(roundedBox(t.width, 0.07, t.length, 0.04), mats.oak, 0, TABLE_TOP - 0.035, 0));
    g.add(mesh(box(t.width - 0.08, 0.04, t.length - 0.08), mats.metalDark, 0, TABLE_TOP - 0.085, 0, false));
    // The white privacy screen down the middle, between the facing rows.
    g.add(mesh(box(0.05, 0.42, t.length - 0.24), mats.white, 0, TABLE_TOP + 0.24, 0));
    g.add(mesh(box(0.07, 0.03, t.length - 0.2), mats.metal, 0, TABLE_TOP + 0.46, 0, false));
    for (const sz of [-1, 1]) g.add(mesh(box(0.07, 0.5, 0.07), mats.metalDark, 0, TABLE_TOP + 0.23, sz * (t.length / 2 - 0.16)));
    // Steel legs at each end, and a cable tray under the top.
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) g.add(mesh(box(0.07, TABLE_TOP - 0.07, 0.07), mats.metalDark, sx * (t.width / 2 - 0.18), (TABLE_TOP - 0.07) / 2, sz * (t.length / 2 - 0.45)));
      g.add(mesh(box(t.width - 0.1, 0.05, 0.07), mats.metalDark, 0, TABLE_TOP - 0.12, sz * (t.length / 2 - 0.45), false));
    }
    // A black PC tower under the top, its power light on.
    g.add(mesh(box(0.22, 0.44, 0.44), mats.black, t.width / 2 - 0.32, 0.22, -t.length / 2 + 0.55));
    g.add(mesh(box(0.02, 0.03, 0.03), lit('#7fc8ff'), t.width / 2 - 0.21, 0.36, -t.length / 2 + 0.55, false));
    for (const s of t.sides) {
      const bx = s * (t.width / 2 + BENCH_OUT);
      g.add(mesh(roundedBox(0.44, 0.09, t.length - 0.2, 0.05), mats.pad, bx, BENCH_TOP - 0.045, 0));
      g.add(mesh(box(0.28, BENCH_TOP - 0.09, t.length - 0.7), mats.metalDark, bx, (BENCH_TOP - 0.09) / 2, 0));
      collide(kit, t.x + Math.cos(t.rotY) * bx, t.z - Math.sin(t.rotY) * bx, 0.44, t.length - 0.2, t.rotY, BENCH_TOP);
    }
    kit.still.add(g);
    collide(kit, t.x, t.z, t.width, t.length, t.rotY, TABLE_TOP);
  }
}

/** A place at a bench: its laptop, the worker on the seat, a mug and a notebook, and the '+' while it's free. */
export function placeSetting(kit: Kit, def: DeskDef, overflow: boolean): { view: DeskView; it: Interactable } {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rotY;
  const laptopAnchor = new THREE.Object3D();
  laptopAnchor.position.set(0, TABLE_TOP, -0.02);
  laptopAnchor.scale.setScalar(1.25);
  g.add(laptopAnchor);
  const seatAnchor = new THREE.Object3D();
  seatAnchor.position.set(0, BENCH_TOP - 0.06, 0.82);
  seatAnchor.rotation.y = Math.PI;
  seatAnchor.scale.setScalar(0.82);
  g.add(seatAnchor);
  const stage = new THREE.Object3D();
  stage.position.set(0.66, TABLE_TOP - 0.06, 0.12);
  g.add(stage);
  // A mug, and a notebook and pen.
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.11, 14), kit.mats.white, -0.6, TABLE_TOP + 0.055, 0.12, false));
  g.add(mesh(box(0.2, 0.012, 0.28), kit.mats.black, -0.62, TABLE_TOP + 0.006, -0.2, false));
  g.add(mesh(box(0.14, 0.008, 0.012), kit.mats.metal, -0.62, TABLE_TOP + 0.014, -0.2, false));
  const vacancy = vacancyMarker(1.35);
  g.add(vacancy);
  g.visible = !overflow;
  const it: Interactable = { kind: 'desk', deskId: def.id, ...xz(deskSeat(def, 1.25)), radius: 1.3, off: overflow };
  kit.interactables.push(it);
  g.userData.interact = it;
  kit.group.add(g);
  return { view: { def, group: g, laptopAnchor, seatAnchor, stage, chair: new THREE.Group(), vacancy, vacancyY: 1.35 }, it };
}

const CONSOLE_SIGN: Record<StationKind, string> = { issues: '📌 Ask me', pulls: '🔀 Ask me', queue: '🗂️ Ask me' };

/** A board agent's stand: a black pedestal with a tablet on it, lit in the agent's color; the agent stands behind it. */
export function agentConsole(kit: Kit, def: DeskDef): DeskView {
  const kind = def.station!;
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rotY;
  const { metalDark, metal, black, white } = kit.mats;
  const color = STATION_AGENT[kind].color;
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.05, 24), metalDark, 0, 0.025, 0));
  g.add(mesh(box(0.26, 0.9, 0.26), metal, 0, 0.5, 0));
  const top = new THREE.Group();
  top.position.set(0, 1.0, 0);
  top.rotation.x = 0.42;
  top.add(mesh(roundedBox(KIOSK.width, 0.06, KIOSK.depth, 0.03), metalDark, 0, 0, 0));
  top.add(mesh(box(KIOSK.width - 0.1, 0.012, KIOSK.depth - 0.12), black, 0, 0.038, 0, false));
  top.add(mesh(box(KIOSK.width - 0.22, 0.012, 0.04), lit(color), 0, 0.042, -0.08, false));
  top.add(mesh(box(KIOSK.width - 0.34, 0.012, 0.04), lit(color), -0.04, 0.042, 0.03, false));
  g.add(top);
  g.add(mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 22).rotateX(Math.PI / 2), lit(color), 0, 0.74, 0, false));
  const sign = textPlane(CONSOLE_SIGN[kind], { bg: '#1d2024', color: '#f3efe4', border: color, size: 56 });
  sign.scale.multiplyScalar(0.48);
  sign.position.set(0, 0.44, -0.16);
  sign.rotation.y = Math.PI;
  g.add(sign);
  const laptopAnchor = new THREE.Object3D();
  laptopAnchor.visible = false;
  g.add(laptopAnchor);
  const stand = new THREE.Object3D();
  stand.position.set(0, -0.07 * 1.1, KIOSK.stand);
  stand.rotation.y = Math.PI;
  stand.scale.setScalar(1.1);
  const seatAnchor = stand.clone();
  g.add(seatAnchor);
  const vacancy = new THREE.Group();
  vacancy.add(stand);
  g.add(vacancy);
  const stage = new THREE.Object3D();
  stage.position.set(0, 1.0, 0);
  stage.rotation.y = Math.PI;
  g.add(stage);
  g.add(mesh(box(0.02, 0.02, 0.02), white, 0, 0, 0, false));
  kit.group.add(g);
  const corners = [-1, 1].flatMap((t) => [-0.25, KIOSK.stand + 0.35].map((s) => deskPoint(def, (t * KIOSK.width) / 2, s)));
  kit.colliders.push({ minX: Math.min(...corners.map((p) => p[0])), maxX: Math.max(...corners.map((p) => p[0])), minZ: Math.min(...corners.map((p) => p[1])), maxZ: Math.max(...corners.map((p) => p[1])), top: 1.5, fence: true });
  const [fx, fz] = deskPoint(def, 0, -1);
  const it: Interactable = { kind: 'station', deskId: def.id, x: fx, z: fz, radius: 1.3 };
  kit.interactables.push(it);
  g.userData.interact = it;
  return { def, group: g, laptopAnchor, seatAnchor, stage, chair: new THREE.Group(), vacancy, vacancyY: 0 };
}

/** The meeting table: a round oak top on a steel base, mesh chairs round it, and the display on a stand behind. */
export function buildBriefing(kit: Kit): { board?: THREE.Mesh; sign?: THREE.Mesh } {
  const cp = kit.plan.council;
  if (!cp) return {};
  const { mats } = kit;
  const t = new THREE.Group();
  t.position.set(cp.x, 0, cp.z);
  t.add(mesh(new THREE.CylinderGeometry(COUNCIL.radius, COUNCIL.radius, 0.07, 40), mats.oak, 0, COUNCIL.height - 0.035, 0));
  t.add(mesh(new THREE.TorusGeometry(COUNCIL.radius, 0.02, 6, 44).rotateX(Math.PI / 2), mats.metalDark, 0, COUNCIL.height - 0.04, 0, false));
  t.add(mesh(new THREE.CylinderGeometry(0.16, 0.3, COUNCIL.height - 0.07, 18), mats.metalDark, 0, (COUNCIL.height - 0.07) / 2, 0));
  t.add(mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.05, 24), mats.metal, 0, 0.025, 0));
  // A speakerphone in the middle of it.
  t.add(mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.03, 24), mats.black, 0, COUNCIL.height + 0.015, 0, false));
  t.add(mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 26).rotateX(Math.PI / 2), mats.accent, 0, COUNCIL.height + 0.032, 0, false));
  kit.group.add(t);
  const r = COUNCIL.radius * Math.SQRT1_2;
  kit.colliders.push({ minX: cp.x - r, maxX: cp.x + r, minZ: cp.z - r, maxZ: cp.z + r, top: COUNCIL.height });
  const meeting: Interactable = { kind: 'meeting', x: cp.x, z: cp.z, radius: 2.5 };
  t.userData.interact = meeting;
  kit.interactables.push(meeting);
  for (const def of kit.plan.meeting) kit.desks.set(def.id, briefingChair(kit, def));
  const stand = new THREE.Group();
  stand.position.set(cp.x - Math.sin(cp.rotY) * COUNCIL.easel, 0, cp.z - Math.cos(cp.rotY) * COUNCIL.easel);
  stand.rotation.y = cp.rotY;
  for (const sx of [-1, 1]) {
    stand.add(mesh(box(0.08, 2.25, 0.08), mats.metalDark, sx * 1.05, 1.12, -0.04));
    stand.add(mesh(box(0.12, 0.05, 0.66), mats.metalDark, sx * 1.05, 0.025, -0.04, false));
  }
  stand.add(mesh(box(2.52, 1.62, 0.07), mats.black, 0, 1.95, 0.02));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  board.position.set(0, 1.95, 0.065);
  stand.add(board);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.32), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  sign.position.set(0, 0.92, 0.065);
  stand.add(mesh(box(1.32, 0.42, 0.05), mats.black, 0, 0.92, 0.02));
  stand.add(sign);
  const title = textPlane('🤝 Team sync', { bg: '#1d2024', color: '#f3efe4', border: '#b08a5a', size: 56 });
  title.scale.multiplyScalar(0.62);
  title.position.set(0, 2.95, 0.06);
  stand.add(title);
  stand.userData.interact = meeting;
  kit.group.add(stand);
  const [minX, maxX, minZ, maxZ] = boxFootprint(stand.position.x, stand.position.z, 2.6, 0.5, cp.rotY);
  kit.colliders.push({ minX, maxX, minZ, maxZ, top: 99 });
  return { board, sign };
}

/** A mesh task chair at the meeting table: black frame, a padded seat and back, five legs. */
function briefingChair(kit: Kit, def: DeskDef): DeskView {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rotY;
  const chair = new THREE.Group();
  chair.position.set(0, 0, 0.85);
  const { metalDark, metal, pad, black } = kit.mats;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const leg = mesh(box(0.05, 0.05, 0.34), metalDark, Math.sin(a) * 0.17, 0.05, Math.cos(a) * 0.17, false);
    leg.rotation.y = a;
    chair.add(leg);
  }
  chair.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.42, 10), metal, 0, 0.26, 0));
  chair.add(mesh(roundedBox(0.52, 0.09, 0.5, 0.06), pad, 0, 0.48, 0));
  const back = mesh(roundedBox(0.48, 0.62, 0.07, 0.04), pad, 0, 0.85, 0.24);
  back.rotation.x = -0.12;
  chair.add(back);
  chair.add(mesh(box(0.05, 0.34, 0.05), black, 0, 0.62, 0.22));
  g.add(chair);
  const laptopAnchor = new THREE.Object3D();
  laptopAnchor.position.set(0, COUNCIL.height, COUNCIL.tome.z);
  laptopAnchor.scale.setScalar(COUNCIL.tome.scale);
  g.add(laptopAnchor);
  const seatAnchor = new THREE.Object3D();
  seatAnchor.position.set(0, 0.47, 0.85);
  seatAnchor.rotation.y = Math.PI;
  seatAnchor.scale.setScalar(0.82);
  g.add(seatAnchor);
  const stage = new THREE.Object3D();
  stage.position.set(0, 0.53, 0.85);
  g.add(stage);
  const vacancy = vacancyMarker(1.4);
  g.add(vacancy);
  kit.group.add(g);
  kit.colliders.push({ minX: def.x + Math.sin(def.rotY) * 0.85 - 0.3, maxX: def.x + Math.sin(def.rotY) * 0.85 + 0.3, minZ: def.z + Math.cos(def.rotY) * 0.85 - 0.3, maxZ: def.z + Math.cos(def.rotY) * 0.85 + 0.3, top: 0.5 });
  const it: Interactable = { kind: 'desk', deskId: def.id, ...xz(deskSeat(def, 1.5)), radius: 1.1 };
  kit.interactables.push(it);
  g.userData.interact = it;
  return { def, group: g, laptopAnchor, seatAnchor, stage, chair, vacancy, vacancyY: 1.4 };
}

/**
 * Your own desk: a walnut desk with a monitor, and a high-backed leather chair to sit in (the
 * map's throne). Returns somewhere to sit.
 */
export function buildDesk(kit: Kit): Interactable | undefined {
  const t = kit.plan.throne;
  const dais = kit.plan.dais;
  if (!t || !dais) return undefined;
  const { mats } = kit;
  const g = new THREE.Group();
  g.position.set(t.x, 0, t.z);
  g.rotation.y = t.rotY;
  const top = dais.height;
  // A low platform, if the map gives one.
  if (top > 0) {
    g.add(mesh(box(dais.width, top, dais.depth), mats.wood, 0, top / 2, 1.2));
    g.add(mesh(box(dais.width - 0.2, 0.01, dais.depth - 0.2), mats.stone, 0, top + 0.005, 1.2, false));
    const [cx, cz] = [t.x + Math.sin(t.rotY) * 1.2, t.z + Math.cos(t.rotY) * 1.2];
    collide(kit, cx, cz, dais.width, dais.depth, t.rotY, top);
  }
  // The desk, in front of the chair.
  const desk = new THREE.Group();
  desk.position.set(0, top, 1.22);
  desk.add(mesh(roundedBox(2.1, 0.07, 0.92, 0.04), mats.oak, 0, TABLE_TOP - 0.035, 0));
  desk.add(mesh(box(1.9, 0.62, 0.06), mats.wood, 0, 0.38, -0.4));
  for (const sx of [-1, 1]) desk.add(mesh(box(0.08, TABLE_TOP - 0.06, 0.8), mats.metalDark, sx * 0.95, (TABLE_TOP - 0.06) / 2, 0));
  // A monitor at the side of the desk, angled to face the chair, so the way ahead stays clear.
  const monitor = new THREE.Group();
  monitor.position.set(-0.78, TABLE_TOP, -0.14);
  monitor.add(mesh(box(0.42, 0.02, 0.18), mats.metalDark, 0, 0.01, 0));
  monitor.add(mesh(box(0.05, 0.28, 0.05), mats.metalDark, 0, 0.14, 0));
  monitor.add(mesh(box(0.68, 0.4, 0.04), mats.black, 0, 0.38, 0));
  monitor.add(mesh(box(0.62, 0.34, 0.01), lit('#dfe9f2'), 0, 0.38, -0.026, false));
  monitor.rotation.y = Math.PI - 0.24;
  desk.add(monitor);
  desk.add(mesh(box(0.24, 0.012, 0.32), mats.pad, 0.55, TABLE_TOP + 0.006, 0.12, false));
  g.add(desk);
  // The chair: a high leather back on a five-star base.
  const chair = new THREE.Group();
  chair.position.y = top;
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const leg = mesh(box(0.06, 0.05, 0.4), mats.metalDark, Math.sin(a) * 0.2, 0.06, Math.cos(a) * 0.2, false);
    leg.rotation.y = a;
    chair.add(leg);
  }
  chair.add(mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.4, 10), mats.metal, 0, 0.3, 0));
  chair.add(mesh(roundedBox(0.62, 0.13, 0.6, 0.08), mats.pad, 0, 0.58, 0.02));
  const back = mesh(roundedBox(0.58, 1.0, 0.14, 0.07), mats.pad, 0, 1.15, -0.28);
  back.rotation.x = -0.1;
  chair.add(back);
  chair.add(mesh(roundedBox(0.4, 0.2, 0.12, 0.05), mats.pad, 0, 1.7, -0.33));
  for (const sx of [-1, 1]) {
    chair.add(mesh(box(0.06, 0.05, 0.5), mats.black, sx * 0.36, 0.82, 0.05, false));
    chair.add(mesh(box(0.05, 0.08, 0.14), mats.black, sx * 0.36, 0.8, -0.14, false));
  }
  g.add(chair);
  kit.group.add(g);
  const [dx, dz] = [t.x + Math.sin(t.rotY) * 1.22, t.z + Math.cos(t.rotY) * 1.22];
  collide(kit, dx, dz, 2.1, 0.92, t.rotY, TABLE_TOP * 1.3);
  collide(kit, t.x - Math.sin(t.rotY) * 0.2, t.z - Math.cos(t.rotY) * 0.2, THRONE_SIZE.width, THRONE_SIZE.depth, t.rotY, 99);
  const seat: Interactable = { kind: 'seat', seatId: t.id, x: t.x, y: t.y, z: t.z, radius: 1.7 };
  chair.userData.interact = seat;
  kit.interactables.push(seat);
  return seat;
}
