import * as THREE from 'three';
import { BOARD_KEYS, type BoardKey } from '../../../shared/maps';
import type { Interactable } from '../types';
import { mesh, textPlane } from '../toon';
import { box, type Kit } from './kit';

/** The four boards: big displays on the walls, a brass line round each and its name over it. */
export function buildBoards(kit: Kit): Record<BoardKey, THREE.Mesh> {
  const { mats } = kit;
  const faces = {} as Record<BoardKey, THREE.Mesh>;
  for (const k of BOARD_KEYS) {
    const bd = kit.plan.boards[k];
    const nx = Math.sin(bd.rotY);
    const nz = Math.cos(bd.rotY);
    const g = new THREE.Group();
    g.position.set(bd.x + nx * 0.1, bd.y, bd.z + nz * 0.1);
    g.rotation.y = bd.rotY;
    g.add(mesh(box(bd.width + 0.22, bd.height + 0.22, 0.1), mats.black, 0, 0, 0));
    for (const sy of [-1, 1]) g.add(mesh(box(bd.width + 0.22, 0.03, 0.02), mats.accent, 0, sy * (bd.height / 2 + 0.09), 0.055, false));
    for (const sx of [-1, 1]) g.add(mesh(box(0.03, bd.height + 0.22, 0.02), mats.accent, sx * (bd.width / 2 + 0.09), 0, 0.055, false));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bd.width, bd.height), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    face.position.z = 0.06;
    g.add(face);
    faces[k] = face;
    const label = textPlane(bd.label, { bg: '#1d2024', color: '#f3efe4', size: 64, border: '#b08a5a' });
    label.scale.multiplyScalar(1.05);
    label.position.set(0, bd.height / 2 + 0.48, 0.055);
    g.add(label);
    const it: Interactable = { kind: k, x: bd.x + nx * 1.6, z: bd.z + nz * 1.6, radius: 2.4 };
    kit.interactables.push(it);
    g.userData.interact = it;
    kit.group.add(g);
  }
  return faces;
}
