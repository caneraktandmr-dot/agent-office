import * as THREE from 'three';
import type { FloorPalette } from '../../../shared/floors';
import type { MapPlan } from '../../../shared/maps';
import type { ShowroomPropKind } from '../../../shared/maps/showroom-props';
import { NavGrid, type Pt } from '../../../shared/nav';
// The people first, as the castle's are: Person (and what it loads) before the rest, so the materials
// the modules make as they load keep their order.
import { buildHerald } from './people';
import type { Interactable } from '../types';
import { mergeByMaterial, textPlane } from '../toon';
import type { World } from '../world';
import { buildBoards } from './boards';
import { materials, type Kit } from './kit';
import { PROPS } from './props';
import { agentConsole, buildBenches, buildBriefing, buildDesk, placeSetting } from './seats';
import { buildShell, wallAt } from './shell';

/*
 * The showroom's style of map (see shared/maps/showroom.ts for the office itself): a modern office
 * in walnut, stone and glass. A tiled floor under a dark slatted ceiling, factory glazing on the
 * north wall with the city beyond it, U-shaped oak benches with white dividers, stands for the
 * board agents, a walnut meeting table, and your own desk with a leather chair. Everything is
 * placed from the map's plan, so another map in this style is just other numbers.
 *
 * It goes up a part at a time, each in a file of its own beside this one: the shell (the floor, the
 * walls and glazing, the ceiling and the way in), the props (one builder for each kind), the seats
 * (the benches, the stands, the meeting table and your desk), the boards, the people, and what they
 * build with (kit.ts) and paint with (textures.ts).
 */

/** Puts up the showroom in `plan` (a showroom-style map). */
export function buildShowroom(plan: MapPlan): World {
  const c = plan.config!;
  const b = plan.bounds;
  const H = plan.height;
  const pal = {
    floor: '#c8cbcd',
    stone: '#7f8286',
    wood: '#6a4a33',
    panel: '#2f3235',
    metal: '#4d5257',
    glow: '#ffe6b0',
    ...(c.palette ?? {}),
  };
  const group = new THREE.Group();
  const kit: Kit = {
    plan,
    group,
    still: new THREE.Group(),
    colliders: [],
    interactables: [],
    mats: materials(pal),
    height: H,
    desks: new Map(),
    lights: [],
    spinners: [],
    pulses: [],
    floorAt(x, z) {
      let top = 0;
      for (const cc of kit.colliders) if (cc.top < 50 && !cc.fence && cc.top > top && x > cc.minX && x < cc.maxX && z > cc.minZ && z < cc.maxZ) top = cc.top;
      return top;
    },
  };

  const shell = buildShell(kit, pal);
  for (const p of c.props ?? []) PROPS[p.kind as ShowroomPropKind](kit, p);
  buildBenches(kit);
  const overflow = new Map<string, Interactable>();
  for (const def of plan.desks) kit.desks.set(def.id, placeSetting(kit, def, false).view);
  for (const def of plan.overflow) {
    const { view, it } = placeSetting(kit, def, true);
    kit.desks.set(def.id, view);
    overflow.set(def.id, it);
  }
  for (const def of plan.stations) kit.desks.set(def.id, agentConsole(kit, def));
  const briefing = buildBriefing(kit);
  const boardMeshes = buildBoards(kit);
  const herald = buildHerald(kit);
  const seat = buildDesk(kit);
  group.add(mergeByMaterial(kit.still));

  // The name of the project on the wall behind your desk.
  const nameAt = plan.throne ?? { x: (b.minX + b.maxX) / 2, z: b.maxZ - 0.3, rotY: Math.PI };
  let nameplate: THREE.Mesh | null = null;
  let name = '';
  const christen = () => {
    if (nameplate) {
      nameplate.removeFromParent();
      nameplate.geometry.dispose();
      (nameplate.material as THREE.MeshBasicMaterial).map?.dispose();
      (nameplate.material as THREE.Material).dispose();
      nameplate = null;
    }
    if (!name) return;
    nameplate = textPlane(`🏢 ${name.toUpperCase()}`, { bg: '#1d2024', color: '#f3efe4', border: `#${kit.mats.accent.color.getHexString()}`, size: 64 });
    nameplate.scale.multiplyScalar(1.4);
    const [bx, bz] = [-Math.sin(nameAt.rotY), -Math.cos(nameAt.rotY)];
    const reach = (at: number, d: number, lo: number, hi: number) => (Math.abs(d) < 1e-6 ? Infinity : ((d > 0 ? hi : lo) - at) / d);
    const back = Math.min(reach(nameAt.x, bx, b.minX, b.maxX), reach(nameAt.z, bz, b.minZ, b.maxZ)) - 0.08;
    nameplate.position.set(nameAt.x + bx * back, H - 1.15, nameAt.z + bz * back);
    nameplate.rotation.y = nameAt.rotY;
    group.add(nameplate);
  };

  // Walking about: in through the doors and out again, round what's in the way.
  const nav = new NavGrid(b, plan.obstacles!);
  const { doorAt, out } = shell;
  const inside: Pt = [plan.door.x, plan.door.z];
  const threshold: Pt = [doorAt.x + out[0] * 0.25, doorAt.z + out[1] * 0.25];
  const beyond: Pt = [doorAt.x + out[0] * 4.6, doorAt.z + out[1] * 4.6];
  let doorOpen = 0;

  // The windows, for the sounds from outside to come in at.
  const windows = (c.props ?? [])
    .filter((p) => p.kind === 'window')
    .map((p) => {
      const side = wallAt(b, p.x, p.z);
      const inward = side === 'west' ? [1, 0] : side === 'east' ? [-1, 0] : side === 'north' ? [0, 1] : [0, -1];
      return { x: p.x + inward[0] * 0.5, y: (p.y ?? 0.95) + (p.height ?? 2.8) / 2, z: p.z + inward[1] * 0.5 };
    });
  const gongAt = kit.gong?.top;

  // It's lit the way a real office is: the daylight through the glazing, and the warm lines in the ceiling.
  const sky = new THREE.Color('#eef0ee');
  const ground = new THREE.Color('#6f6a61');
  const sunlight = new THREE.Color('#fff1d8');

  return {
    plan,
    group,
    colliders: kit.colliders,
    interactables: kit.interactables,
    pickables: [group],
    desks: kit.desks,
    boardMeshes,
    meetingBoard: briefing.board,
    meetingSign: briefing.sign,
    gong: kit.gong,
    nav,
    ways: {
      home: (s, from) => ({ way: [...(from ? nav.route(from, inside) : nav.wayFrom(s, inside)), threshold, beyond], chute: false }),
      in: (s) => [beyond, threshold, ...nav.wayTo(inside, s)],
    },
    rain: [{ area: b, top: () => H - 0.35 }],
    device: 'laptop',
    room: { wall: 0.5, enclosed: true },
    acoustics: { gong: gongAt ? { x: gongAt.x, y: gongAt.y - 1.8, z: gongAt.z } : null, windows },
    herald,
    setBeanbags(outNow) {
      for (const [id, it] of overflow) {
        const show = outNow.has(id);
        kit.desks.get(id)!.group.visible = show;
        it.off = !show;
      }
      return [];
    },
    setLook(p: FloorPalette) {
      // The brass lines and the displays take the floor's own color, so each project's office is its own.
      const hsl = { h: 0, s: 0, l: 0 };
      new THREE.Color(p.trim).getHSL(hsl);
      kit.mats.accent.color.setHSL(hsl.h, 0.65, 0.55);
      christen();
    },
    setProjectName(n) {
      if (n === name) return;
      name = n;
      christen();
    },
    update(t, dt, people) {
      for (const s of kit.spinners) s.obj.rotation.y += s.speed * dt;
      for (const p of kit.pulses) p.set(0.5 + 0.5 * Math.sin((t * p.rate + p.phase) * Math.PI * 2));
      // The doors slide open for anyone coming up to them, from either side.
      let near = false;
      for (const q of people) if (Math.hypot(q.x - doorAt.x, q.z - doorAt.z) < 4) near = true;
      const want = near ? 1 : 0;
      if (doorOpen !== want) {
        doorOpen = want > doorOpen ? Math.min(1, doorOpen + dt * 1.6) : Math.max(0, doorOpen - dt * 1.1);
        shell.slide(doorOpen);
      }
      for (const d of kit.desks.values()) {
        if (!d.vacancy.visible || !d.group.visible || d.def.station) continue;
        d.vacancy.position.y = d.vacancyY + Math.sin(t * 2 + d.def.x) * 0.06;
        d.vacancy.rotation.y = t * 1.2;
      }
      kit.gong?.update(dt);
      herald?.person.update(dt, t, false, false);
    },
    mood(lights) {
      lights.hemi.color.copy(sky);
      lights.hemi.groundColor.copy(ground);
      lights.hemi.intensity = 0.9;
      lights.ambient.color.copy(sky);
      lights.ambient.intensity = 0.32;
      lights.sun.color.copy(sunlight);
      lights.sun.intensity = 2.1;
      // Low morning sun through the north glazing, so the room gets long, real shadows.
      lights.sun.position.copy(lights.sun.target.position).add(new THREE.Vector3(-14, 26, -30));
    },
    dispose() {
      // Its geometry, and every material with a picture of its own (walls, boards, displays); the
      // shared materials are everyone's, and stay.
      const freed = new Set<THREE.Material>();
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
          const map = (mat as THREE.MeshBasicMaterial).map;
          if (!map || freed.has(mat)) continue;
          map.dispose();
          mat.dispose();
          freed.add(mat);
        }
      });
      seat;
    },
  };
}
