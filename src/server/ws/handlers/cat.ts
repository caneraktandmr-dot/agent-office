// The cat on every floor, next to the dog.
import type { CatClientMsg } from '../../../shared/protocol.js';
import { str } from '../../office/input.js';
import { here } from './common.js';
import { CAT_COAT_NAMES } from '../../../shared/cat.js';
import type { HandlerMap, ViewPieces } from './types.js';

export const catView: ViewPieces['cat'] = (_ctx, floor) => floor?.cat.view() ?? null;

export const catHandlers = {
  'cat.pet'(ctx, c) {
    ctx.floorOf(c)?.cat.pet(c.peer);
  },
  'cat.name'(ctx, c, msg) {
    const floor = here(ctx, c);
    if (!floor) return;
    const name = floor.cat.rename(str(msg.name, 200));
    ctx.toastFloor(floor, `🐱 ${c.peer.name} named the cat ${name}`);
  },
  'cat.coat'(ctx, c, msg) {
    const floor = here(ctx, c);
    if (!floor) return;
    if (floor.cat.setCoat(msg.coat)) ctx.toastFloor(floor, `🐱 ${c.peer.name} gave ${floor.cat.catName} a ${(CAT_COAT_NAMES[msg.coat] ?? '').toLowerCase()} coat`);
  },
} satisfies HandlerMap<CatClientMsg>;
