import * as THREE from 'three';
import { CAT_COATS, CAT_COAT_GLOW, catAt, type CatAct, type CatState } from '../../../shared/cat';
import type { Interactable } from '../../world/types';
import { disposeSprite, mesh, roundedBox, textSprite, toon, toonUnique } from '../../world/toon';

/** Pose targets per act: body pitch (front up when sitting), body height, head pitch, tail base angle. */
const POSES: Record<CatAct, { pitch: number; y: number; head: number; tail: number }> = {
  stand: { pitch: 0, y: 0.34, head: 0, tail: 0.5 },
  sit: { pitch: -0.62, y: 0.2, head: 0.5, tail: 1.35 },
  lie: { pitch: 0.06, y: 0.13, head: -0.25, tail: 1.25 },
  nap: { pitch: 0.06, y: 0.12, head: -0.35, tail: 1.3 },
  groom: { pitch: -0.62, y: 0.2, head: 0.75, tail: 1.35 },
  wag: { pitch: 0, y: 0.34, head: -0.15, tail: -0.25 },
};

/**
 * The floor's cat, built from primitives (no GLB rig like the dog's): a body, head, our own legs and
 * a jointed tail, posed by its act and padded along by the walk cycle. Its coat repaints on sync.
 */
export class Cat {
  readonly root = new THREE.Group();
  readonly interactable: Interactable = { kind: 'cat', x: 0, z: 0, radius: 1.4 };
  /** What a closer look at workers and people would call who's where, for the hint line. */
  name = '';
  private state: CatState | null = null;
  private start = 0;
  private coat = -1;
  private tag: THREE.Sprite | null = null;
  private heart: THREE.Sprite | null = null;
  private heartUntil = 0;
  private t = 0;

  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly headG = new THREE.Group();
  private readonly legs: THREE.Group[] = [];
  private readonly tailSegs: THREE.Group[] = [];
  private readonly paintBody = toonUnique('#ffffff');
  private readonly paintLight = toonUnique('#ffffff');
  private readonly paintEar = toonUnique('#ffffff');
  private pose = { ...POSES.stand };

  constructor() {
    const fur = this.paintBody;
    const light = this.paintLight;
    const dark = toon('#1d1d1d');
    const pink = toon('#ffb3c2');
    // Torso: a barrel chest and a haunch, facing +z (its head at +z).
    const chest = mesh(new THREE.SphereGeometry(0.21, 20, 16), fur);
    chest.scale.set(1, 0.95, 1.25);
    chest.position.set(0, 0.02, 0.12);
    this.torso.add(chest);
    const bib = mesh(new THREE.SphereGeometry(0.15, 16, 12), light);
    bib.scale.set(0.9, 0.9, 1);
    bib.position.set(0, -0.05, 0.24);
    this.torso.add(bib);
    const haunch = mesh(new THREE.SphereGeometry(0.2, 20, 16), fur);
    haunch.scale.set(1.05, 0.9, 1.1);
    haunch.position.set(0, -0.01, -0.18);
    this.torso.add(haunch);
    // Head with ears, muzzle and eyes.
    const skull = mesh(new THREE.SphereGeometry(0.165, 20, 16), fur);
    skull.scale.set(1.05, 0.92, 0.95);
    this.headG.add(skull);
    for (const s of [-1, 1]) {
      const ear = mesh(new THREE.ConeGeometry(0.065, 0.14, 4), this.paintEar);
      ear.position.set(s * 0.1, 0.16, -0.01);
      ear.rotation.y = Math.PI / 4;
      ear.rotation.z = -s * 0.18;
      this.headG.add(ear);
      const inner = mesh(new THREE.ConeGeometry(0.035, 0.08, 4), pink);
      inner.position.set(s * 0.1, 0.15, 0.03);
      inner.rotation.y = Math.PI / 4;
      inner.rotation.z = -s * 0.18;
      this.headG.add(inner);
      const eye = mesh(new THREE.SphereGeometry(0.022, 10, 8), dark);
      eye.position.set(s * 0.065, 0.03, 0.145);
      this.headG.add(eye);
    }
    const muzzle = mesh(new THREE.SphereGeometry(0.07, 14, 10), light);
    muzzle.scale.set(1.1, 0.75, 0.9);
    muzzle.position.set(0, -0.045, 0.12);
    this.headG.add(muzzle);
    const nose = mesh(new THREE.SphereGeometry(0.018, 10, 8), pink);
    nose.scale.set(1.2, 0.8, 0.7);
    nose.position.set(0, -0.02, 0.185);
    this.headG.add(nose);
    this.headG.position.set(0, 0.16, 0.3);
    this.torso.add(this.headG);
    this.body.add(this.torso);
    // Four legs on hips, so a walk can swing them.
    const legAt = (x: number, z: number) => {
      const hip = new THREE.Group();
      hip.position.set(x, -0.08, z);
      const leg = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.26, 10), fur);
      leg.position.y = -0.13;
      hip.add(leg);
      const paw = mesh(new THREE.SphereGeometry(0.045, 12, 10), light);
      paw.scale.set(1, 0.6, 1.3);
      paw.position.set(0, -0.26, 0.02);
      hip.add(paw);
      this.body.add(hip);
      this.legs.push(hip);
    };
    legAt(-0.11, 0.2);
    legAt(0.11, 0.2);
    legAt(-0.12, -0.24);
    legAt(0.12, -0.24);
    // A jointed tail: three short segments, curving as it goes.
    let parent: THREE.Object3D = this.body;
    let at: [number, number, number] = [0, 0.04, -0.36];
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Group();
      seg.position.set(at[0], at[1], at[2]);
      const part = mesh(new THREE.CylinderGeometry(0.032 - i * 0.006, 0.028 - i * 0.006, 0.16, 10), this.paintEar);
      part.position.set(0, 0, -0.08);
      part.rotation.x = Math.PI / 2;
      seg.add(part);
      parent.add(seg);
      this.tailSegs.push(seg);
      parent = seg;
      at = [0, 0, -0.16];
    }
    this.root.add(this.body);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    this.root.userData.interact = this.interactable;
    this.root.visible = false;
  }

  get interactables(): Interactable[] {
    return this.state ? [this.interactable] : [];
  }

  /** A fresh leg from the server: repaint if the coat changed, and show a heart when it's stroked. */
  sync(state: CatState | null, start: number) {
    this.state = state;
    this.start = start;
    this.root.visible = !!state;
    if (!state) return;
    this.name = state.name;
    if (state.coat !== this.coat) {
      this.coat = state.coat;
      const [body, light, ear] = CAT_COATS[state.coat] ?? CAT_COATS[0];
      this.paintBody.color.set(body);
      this.paintLight.color.set(light);
      this.paintEar.color.set(ear);
      const glow = CAT_COAT_GLOW[state.coat] ?? 0;
      for (const m of [this.paintBody, this.paintLight, this.paintEar]) m.emissive.setRGB(glow * 0.4, glow * 0.38, glow * 0.34);
    }
    if (this.tag) disposeSprite(this.tag);
    this.tag = textSprite(`🐱 ${state.name}`, { bg: '#fffaf3', size: 30 });
    this.tag.position.y = 0.85;
    this.root.add(this.tag);
    if (state.act === 'wag') {
      if (this.heart) disposeSprite(this.heart);
      this.heart = textSprite('♥', { bg: '#ffd6e0', size: 36 });
      this.heart.position.y = 1.15;
      this.root.add(this.heart);
    }
    this.heartUntil = state.act === 'wag' ? performance.now() + 2600 : 0;
  }

  /** What's it doing, in a few words for the hint bar. */
  doing(workerName: (id: string) => string | undefined, peerName: (id: string) => string | undefined): string {
    const s = this.state;
    if (!s) return '';
    if (s.act === 'wag') return s.petBy ? `${s.petBy} is stroking it` : 'pleased about something';
    if (s.act === 'nap' && s.workerId) return `napping under ${workerName(s.workerId) ?? 'a desk'}`;
    if (s.workerId && s.act === 'sit') return `watching ${workerName(s.workerId) ?? 'a worker'} work`;
    if (s.following) return `padding after ${peerName(s.following) ?? 'someone'}`;
    switch (s.act) {
      case 'lie':
        return 'curled up';
      case 'groom':
        return 'grooming itself';
      case 'sit':
        return 'sitting';
      default:
        return 'padding about';
    }
  }

  update(dt: number) {
    const s = this.state;
    if (!s) return;
    this.t += dt;
    const t = (performance.now() - this.start) / 1000;
    const pose = catAt(s, t);
    const arrived = !pose.moving;
    const act: CatAct = arrived ? s.act : 'stand';
    const target = POSES[act];
    const k = Math.min(1, dt * 6);
    for (const key of ['pitch', 'y', 'head', 'tail'] as const) this.pose[key] += (target[key] - this.pose[key]) * k;

    this.root.position.set(pose.x, 0, pose.z);
    this.root.rotation.y = pose.heading;
    this.interactable.x = pose.x;
    this.interactable.z = pose.z;

    const walk = pose.moving ? Math.sin(this.t * 11) : 0;
    const bob = pose.moving ? Math.abs(Math.sin(this.t * 11)) * 0.025 : 0;
    this.body.position.y = this.pose.y + bob;
    this.body.rotation.x = this.pose.pitch + (pose.moving ? Math.sin(this.t * 11) * 0.04 : 0);
    const groomBob = act === 'groom' ? Math.sin(this.t * 2.4) * 0.12 : 0;
    this.headG.rotation.x = this.pose.head + groomBob;
    this.headG.rotation.z = act === 'groom' ? Math.sin(this.t * 1.7) * 0.1 : 0;
    this.legs.forEach((leg, i) => {
      const phase = i % 2 === 0 ? 0 : Math.PI;
      const folded = act === 'lie' || act === 'nap';
      leg.rotation.x = folded ? (i < 2 ? 1.25 : -0.4) : pose.moving ? Math.sin(this.t * 11 + phase) * 0.55 : 0;
      leg.rotation.z = folded ? (i % 2 === 0 ? -0.5 : 0.5) * (i < 2 ? 0.4 : 1) : 0;
    });
    const tailSpeed = act === 'wag' ? 14 : pose.moving ? 5 : 2.2;
    this.tailSegs.forEach((seg, i) => {
      seg.rotation.x = this.pose.tail / 3 + Math.sin(this.t * tailSpeed + i * 0.9) * 0.08;
      seg.rotation.y = Math.sin(this.t * (tailSpeed * 0.6) + i) * (act === 'wag' ? 0.16 : 0.07);
    });
    if (this.tag) this.tag.position.y = 0.62 + this.pose.y;
    if (this.heart) {
      this.heart.visible = performance.now() < this.heartUntil;
      if (this.heart.visible) this.heart.position.y = 0.95 + Math.sin(this.t * 3) * 0.04 + this.pose.y;
    }
  }
}
