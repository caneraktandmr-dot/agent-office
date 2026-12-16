// The office cat. Every floor has one, next to the dog (see shared/dog.ts). The server decides what
// it does (see server/cat.ts) and sends one CatState per leg of its day; every browser works out from
// that state where the cat is at any moment, the way the dog's browsers do. The leg maths is the
// dog's, shared: a path, a speed and a facing are a path, a speed and a facing.

import { cleanDogName, dogAt, legSeconds } from './dog.js';

export { dogAt as catAt, legSeconds as catLegSeconds };

/** What the cat does once it gets where it's going. */
export type CatAct = 'stand' | 'sit' | 'lie' | 'nap' | 'groom' | 'wag';

export interface CatState {
  name: string;
  /** Which of CAT_COATS it wears. */
  coat: number;
  /** This leg: from where it was when the leg began, on through each point in turn. Never empty. */
  path: [number, number][];
  /** Meters per second along the path. */
  speed: number;
  /** How long ago the leg began, in ms, as of when the server sent it. */
  elapsed: number;
  act: CatAct;
  /** Which way it faces once it's there (rotation around y; 0 looks down +z). */
  face?: number;
  /** Napping: the worker whose desk it's under. Sitting with: the worker waiting on someone. */
  workerId?: string;
  /** The person it's padding after. */
  following?: string;
  /** Wagging (tail up, pleased): who just petted it. */
  petBy?: string;
}

export const CAT_NAME_MAX = 24;

/** A new floor's cat is called one of these until someone names it in ⚙️ Settings. */
export const CAT_NAMES = ['Miso', 'Pretzel', 'Tofu', 'Zelda', 'Momo', 'Pixel', 'Noodle', 'Olive', 'Mochi', 'Figaro'];

/** Coats: [body, chest and muzzle, ears and stripes]. */
export const CAT_COATS: [string, string, string][] = [
  ['#9aa3ad', '#e8ecf0', '#6f7884'], // grey tabby
  ['#e8933c', '#fff1d6', '#c26a24'], // ginger
  ['#33333d', '#55555f', '#1f1f26'], // black
  ['#f3dcb0', '#fffaf0', '#d9a066'], // cream
  ['#ffffff', '#ffffff', '#f3e9e2'], // white
  ['#8a5a3b', '#f0d2b0', '#5e3a24'], // chocolate
];
/** What ⚙️ Settings calls each coat, in CAT_COATS's order. */
export const CAT_COAT_NAMES = ['Grey tabby', 'Ginger', 'Black', 'Cream', 'White', 'Chocolate'];

/** How much of its own colour each coat gives off (the white one, mostly), so it stays pale in warm light. */
export const CAT_COAT_GLOW: readonly number[] = [0, 0, 0, 0, 0.42, 0];

/** Takes control characters out and trims to CAT_NAME_MAX; '' when nothing's left (the dog's cleaner, same rules). */
export function cleanCatName(raw: string): string {
  return cleanDogName(raw).slice(0, CAT_NAME_MAX).trim();
}

/**
 * A name and coat for a floor's cat, picked from its id so it keeps them. Stirred differently from
 * the dog's hash, so a floor's cat and dog don't both come up "first in the list" together.
 */
export function catDefaults(floorId: string): { name: string; coat: number } {
  let h = 0x9e3779b9;
  for (const ch of floorId) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  return { name: CAT_NAMES[h % CAT_NAMES.length], coat: (h >>> 8) % CAT_COATS.length };
}
