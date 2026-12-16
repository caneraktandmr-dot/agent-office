import * as THREE from 'three';
import { Person } from '../character';
import type { Interactable } from '../types';
import { mesh, toon } from '../toon';
import type { World } from '../world';
import { box, type Kit } from './kit';

// The showroom's people who aren't workers: the office manager, who brings a new one in when you
// speak to them.

/** The office manager, in a slate blazer with a lanyard, where the plan has them. */
export function buildHerald(kit: Kit): World['herald'] {
  const hd = kit.plan.herald;
  if (!hd) return undefined;
  const slate = '#3b4754';
  const person = new Person(hd.name, slate, { skin: 2, hair: 0, style: 2 });
  const y = kit.floorAt(hd.x, hd.z);
  person.root.position.set(hd.x, y, hd.z);
  person.root.rotation.y = hd.rotY;
  person.setLabel(hd.name, null);
  person.setDoing(hd.says);
  // A blazer over the body, and a collar and lanyard at the neck.
  const jacket = mesh(
    new THREE.LatheGeometry(
      [
        [0.186, 0.86],
        [0.184, 1.14],
        [0.168, 1.36],
        [0.128, 1.5],
      ].map(([r, yy]) => new THREE.Vector2(r, yy)),
      20,
    ),
    toon(slate),
  );
  person.wear(jacket, 'body');
  person.wear(mesh(box(0.12, 0.02, 0.02), toon('#d9d4ca'), 0, 1.46, 0.16, false), 'body');
  person.wear(mesh(box(0.04, 0.22, 0.015), toon('#b08a5a'), 0, 1.31, 0.185, false), 'body');
  person.wear(mesh(box(0.12, 0.09, 0.02), toon('#f1efe9'), 0, 1.17, 0.185, false), 'body');
  kit.group.add(person.root);
  const interactable: Interactable = { kind: 'herald', x: hd.x + Math.sin(hd.rotY) * 0.9, y, z: hd.z + Math.cos(hd.rotY) * 0.9, radius: 1.9 };
  person.root.userData.interact = interactable;
  kit.interactables.push(interactable);
  kit.colliders.push({ minX: hd.x - 0.35, maxX: hd.x + 0.35, minZ: hd.z - 0.35, maxZ: hd.z + 0.35, top: 99 });
  return { person, interactable };
}
