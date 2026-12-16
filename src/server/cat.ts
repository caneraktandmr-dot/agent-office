import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { DESK_BY_ID, FLOOR, KIOSK, type DeskDef } from '../shared/layout.js';
import { CAT_COATS, catAt, catDefaults, catLegSeconds, cleanCatName, type CatAct, type CatState } from '../shared/cat.js';
import { deskPoint, nearestWalkable, route, walkable, type Pt } from '../shared/nav.js';
import type { PeerInfo, WorkerInfo } from '../shared/protocol.js';
import { callsForDog } from './dog.js';

// ---- Its day ------------------------------------------------------------------------------------

/** Spots on the lounge rug, by the TV (the dog's rug, shared with dignity). */
const LOUNGE: Pt[] = [
  [16.4, 0.4],
  [15.2, 2.2],
  [12.4, -2],
  [13.8, -0.6],
];

const PAD = 1.1; // a cat pads along, it doesn't trot
const HURRY = 2.2;
const PET_MS = 2600;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const toward = (from: Pt, to: Pt) => Math.atan2(to[0] - from[0], to[1] - from[1]);

type Mode = 'lounge' | 'nap' | 'wander' | 'follow' | 'watch' | 'pet';

export interface CatEnv {
  workers(): WorkerInfo[];
  /** Everyone on this floor, where they stand now. */
  people(): PeerInfo[];
  /** To everyone on this floor. */
  send(cat: CatState): void;
  /** How many rows the floor's back office is built out, for getting round its desks too (see WING). */
  wing?(): number;
}

type Leg = Omit<CatState, 'name' | 'coat' | 'elapsed'> & { start: number };

/**
 * A floor's cat, next to the dog. It naps under the desks of workers who are busy, pads after people
 * for a while, sits on the lounge rug grooming itself, and — when a worker needs input — goes and
 * sits by that desk, watching, saying nothing. Its name and coat are kept in .agent-office/cat.json.
 */
export class Cat {
  private name: string;
  private coat: number;
  private readonly fallbackName: string;
  private readonly file: string;
  private leg: Leg;
  private mode: Mode = 'lounge';
  private timer?: NodeJS.Timeout;
  /** Workers waiting on an answer, and since when. It watches whoever has waited longest. */
  private waiting = new Map<string, number>();
  /** Crawled under a desk from here, so it comes out the same way. */
  private exit?: Pt;
  private follow?: { id: string; until: number };
  private waking = false;
  private lastPet = 0;
  private stopped = false;

  constructor(
    readonly floorId: string,
    dataDir: string,
    private env: CatEnv,
  ) {
    const d = catDefaults(floorId);
    this.fallbackName = d.name;
    this.coat = d.coat;
    this.file = path.join(dataDir, 'cat.json');
    const saved = this.load();
    this.name = saved.name ?? d.name;
    if (saved.coat !== undefined) this.coat = saved.coat;
    // Curled on the rug when the office opens, up and about a few seconds later.
    const spot = pick(LOUNGE);
    this.leg = { path: [spot], speed: 0, act: 'lie', face: Math.PI / 2 + rand(-0.6, 0.6), start: Date.now() - 60_000 };
    this.wake(rand(3000, 8000));
  }

  view(): CatState {
    const { start, ...leg } = this.leg;
    return { name: this.name, coat: this.coat, ...leg, elapsed: Date.now() - start };
  }

  /** Where it is right now. */
  here(): Pt {
    const p = catAt(this.leg, (Date.now() - this.leg.start) / 1000);
    return [p.x, p.z];
  }

  get catName(): string {
    return this.name;
  }

  /** A worker on this floor changed. */
  onWorker(w: WorkerInfo) {
    const calls = callsForDog(w);
    if (calls && !this.waiting.has(w.id)) {
      this.waiting.set(w.id, Date.now());
      // It goes and watches, the way the dog goes and barks — minus the barking.
      if (this.mode !== 'watch' && this.mode !== 'pet') return this.wake(0);
    } else if (!calls && this.waiting.delete(w.id) && this.mode === 'watch' && this.leg.workerId === w.id) {
      return this.wake(rand(800, 1600));
    }
    if (this.mode === 'nap' && !this.waking && this.leg.workerId === w.id && w.status !== 'working') {
      this.waking = true;
      this.wake(rand(1500, 4000));
    }
  }

  onWorkerGone(workerId: string) {
    this.waiting.delete(workerId);
    if ((this.mode === 'watch' || this.mode === 'nap') && this.leg.workerId === workerId) this.wake(rand(800, 1600));
  }

  /** Someone stroked it: it stops, turns to them and puts its tail up for a moment. */
  pet(by: PeerInfo): boolean {
    if (by.floor !== this.floorId || by.y > 1) return false;
    const now = Date.now();
    if (now - this.lastPet < 400) return false;
    const at = this.here();
    if (Math.hypot(by.x - at[0], by.z - at[1]) > 3.5) return false;
    this.lastPet = now;
    const workerId = this.mode === 'watch' || this.mode === 'nap' ? this.leg.workerId : undefined;
    this.mode = 'pet';
    this.go([at], 0, 'wag', { face: toward(at, [by.x, by.z]), petBy: by.name, workerId });
    this.wake(PET_MS, () => {
      if (this.nextWatch()) return this.think();
      const p = this.env.people().find((q) => q.id === by.id);
      if (p && p.y < 0.5 && Math.random() < 0.6) return this.startFollow(p.id, rand(10_000, 20_000));
      this.think();
    });
    return true;
  }

  /** Renames it ('' goes back to its first name). Answers with the name it has now. */
  rename(raw: string): string {
    this.name = cleanCatName(raw) || this.fallbackName;
    this.save();
    this.send();
    return this.name;
  }

  /** Gives it another coat, for everyone on the floor; false when there's no such coat. */
  setCoat(raw: unknown): boolean {
    if (!Number.isInteger(raw) || (raw as number) < 0 || (raw as number) >= CAT_COATS.length) return false;
    this.coat = raw as number;
    this.save();
    this.send();
    return true;
  }

  private save() {
    try {
      writeFileSync(this.file, JSON.stringify({ name: this.name, coat: this.coat }, null, 2), { mode: 0o600 });
    } catch {
      // disk issues shouldn't take the office down
    }
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private load(): { name?: string; coat?: number } {
    if (!existsSync(this.file)) return {};
    try {
      const saved = JSON.parse(readFileSync(this.file, 'utf8')) as { name?: unknown; coat?: unknown };
      return {
        name: typeof saved.name === 'string' ? cleanCatName(saved.name) || undefined : undefined,
        coat: Number.isInteger(saved.coat) && (saved.coat as number) >= 0 && (saved.coat as number) < CAT_COATS.length ? (saved.coat as number) : undefined,
      };
    } catch {
      return {};
    }
  }

  private send() {
    this.env.send(this.view());
  }

  private wake(ms: number, fn: () => void = () => this.think()) {
    clearTimeout(this.timer);
    if (this.stopped) return;
    this.timer = setTimeout(fn, ms);
  }

  /** Starts a leg from where it is now. */
  private go(pathPts: Pt[], speed: number, act: CatAct, extra: Pick<CatState, 'face' | 'workerId' | 'following' | 'petBy'> = {}) {
    this.leg = { path: pathPts, speed, act, ...extra, start: Date.now() };
    this.send();
  }

  /** Walks to `to` (out from under a desk first, if it's under one) and says how long that takes, in ms. */
  private walkTo(to: Pt, speed: number, act: CatAct, extra: Pick<CatState, 'face' | 'workerId' | 'following'> = {}, last?: Pt): number {
    const from = this.here();
    const pts: Pt[] = [from];
    let start = from;
    if (this.exit && !walkable(from[0], from[1], this.wing)) {
      pts.push(this.exit);
      start = this.exit;
    }
    this.exit = undefined;
    pts.push(...route(start, to, this.wing).slice(1));
    if (last) pts.push(last);
    this.go(pts, speed, act, extra);
    return catLegSeconds(this.leg) * 1000;
  }

  /** The worker that has waited longest for an answer. */
  private nextWatch(): WorkerInfo | undefined {
    const byId = new Map(this.env.workers().map((w) => [w.id, w]));
    let best: WorkerInfo | undefined;
    let since = Infinity;
    for (const [id, t] of this.waiting) {
      const w = byId.get(id);
      if (!w || !callsForDog(w)) {
        this.waiting.delete(id);
        continue;
      }
      if (t < since) {
        since = t;
        best = w;
      }
    }
    return best;
  }

  private get wing(): number {
    return this.env.wing?.() ?? 0;
  }

  private think() {
    if (this.stopped) return;
    this.waking = false;
    const watch = this.nextWatch();
    if (watch) return this.watchAt(watch);
    const busy = this.env.workers().filter((w) => w.status === 'working' && DESK_BY_ID.has(w.deskId) && !DESK_BY_ID.get(w.deskId)?.station);
    const people = this.env.people().filter((p) => p.y < 0.5);
    const was = this.mode;
    const options: [number, () => void][] = [
      [was === 'lounge' ? 1 : 2.5, () => this.lounge()],
      [1.5, () => this.wander()],
    ];
    if (busy.length) options.push([was === 'nap' ? 1.5 : 3, () => this.nap(pick(busy))]);
    if (people.length) options.push([was === 'follow' ? 0.5 : 2, () => this.startFollow(pick(people).id, rand(15_000, 30_000))]);
    let roll = Math.random() * options.reduce((n, [w]) => n + w, 0);
    for (const [w, fn] of options) {
      roll -= w;
      if (roll <= 0) return fn();
    }
    options[0][1]();
  }

  private lounge() {
    this.mode = 'lounge';
    const at = this.here();
    const spot = pick(LOUNGE.filter((p) => dist(p, at) > 1));
    const ms = this.walkTo(spot, PAD, 'groom', { face: Math.PI / 2 + rand(-0.7, 0.7) });
    this.wake(ms + rand(20_000, 45_000));
  }

  private wander() {
    this.mode = 'wander';
    const at = this.here();
    let spot: Pt = at;
    for (let i = 0; i < 30; i++) {
      const p: Pt = [rand(FLOOR.minX + 1, FLOOR.maxX - 1), rand(FLOOR.minZ + 1, FLOOR.maxZ - 1)];
      if (walkable(p[0], p[1], this.wing) && dist(p, at) > 4) {
        spot = p;
        break;
      }
    }
    const ms = this.walkTo(spot, PAD, 'groom');
    this.wake(ms + rand(4000, 9000));
  }

  /** Curls up under a busy worker's desk, at its feet. */
  private nap(w: WorkerInfo) {
    const desk = DESK_BY_ID.get(w.deskId)!;
    this.mode = 'nap';
    let side = this.sideOf(desk);
    if (desk.beanbag && !walkable(...deskPoint(desk, side * 1.05, 0.1), this.wing)) side = -side;
    const approach = desk.beanbag ? deskPoint(desk, side * 1.3, 1.2) : deskPoint(desk, side * 0.8, 1.3);
    const under = desk.beanbag ? deskPoint(desk, side * 1.05, 0.1) : deskPoint(desk, side * 0.45, 0.15);
    const ms = this.walkTo(approach, PAD, 'nap', { workerId: w.id, face: desk.rotY }, under);
    this.exit = approach;
    this.wake(ms + rand(30_000, 70_000));
  }

  private startFollow(id: string, ms: number) {
    this.mode = 'follow';
    this.follow = { id, until: Date.now() + ms };
    this.followStep();
  }

  /** Every second or so: pad after them, and sit when they stop. */
  private followStep() {
    const f = this.follow;
    const p = f && this.env.people().find((q) => q.id === f.id);
    if (!f || !p || Date.now() > f.until || p.y > 1.5) {
      this.follow = undefined;
      return this.think();
    }
    const person: Pt = [p.x, p.z];
    const behind = nearestWalkable([p.x - Math.sin(p.rotY) * 1.1, p.z - Math.cos(p.rotY) * 1.1], this.wing);
    const end = this.leg.path[this.leg.path.length - 1];
    const along = this.leg.act === 'sit' && this.leg.following === p.id;
    const settled = along && ((!p.moving && dist(end, person) < 1.8 && dist(end, person) > 0.4) || dist(end, behind) < 0.8);
    if (!settled) {
      const at = this.here();
      if (dist(at, behind) < 0.8) this.go([at], 0, 'sit', { face: toward(at, person), following: p.id });
      else this.walkTo(behind, dist(at, behind) > 4 ? HURRY : 1.4, 'sit', { face: toward(behind, person), following: p.id });
    }
    this.wake(900, () => this.followStep());
  }

  /** Pads to the desk of a worker that needs input and sits there, watching it. */
  private watchAt(w: WorkerInfo) {
    const desk = DESK_BY_ID.get(w.deskId)!;
    const already = this.mode === 'watch' && this.leg.workerId === w.id;
    this.mode = 'watch';
    this.follow = undefined;
    if (!already) {
      const side = this.sideOf(desk);
      const spot = desk.station ? deskPoint(desk, side * 0.6, -1.1) : deskPoint(desk, side * 0.75, 1.45);
      this.walkTo(spot, HURRY, 'sit', { workerId: w.id, face: toward(spot, deskPoint(desk, 0, desk.station ? KIOSK.stand : 0.9)) });
    }
    this.wake(5000);
  }

  /** Which end of a desk (-1 or +1 along its width) is nearer. */
  private sideOf(desk: DeskDef): number {
    const at = this.here();
    const s = desk.station ? -1.1 : 1.3;
    return dist(at, deskPoint(desk, 1, s)) <= dist(at, deskPoint(desk, -1, s)) ? 1 : -1;
  }
}
