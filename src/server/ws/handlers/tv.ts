// The office TV on every floor: the link that's up, for everyone there.
import type { Floor } from '../../floor.js';
import type { TvClientMsg } from '../../../shared/protocol.js';
import type { Ctx } from '../../office/context.js';
import { tvTitle } from '../../../shared/tvlink.js';
import { here } from './common.js';
import type { HandlerMap, ViewPieces } from './types.js';

export const tvView: ViewPieces['tv'] = (_ctx, floor) => floor?.tv.state() ?? { at: Date.now() };
export const tvChanged = (ctx: Ctx, floor: Floor) => ctx.toFloor(floor, { t: 'tv', state: floor.tv.state() });

export const tvHandlers = {
  'tv.play'(ctx, c, msg) {
    const who = c.peer.name;
    const floor = here(ctx, c);
    if (!floor) return;
    const r = floor.tv.play(msg.url, who);
    if ('error' in r) return ctx.warn(c, r.error);
    tvChanged(ctx, floor);
    if (r.changed) ctx.toastFloor(floor, `📺 ${who} put ${tvTitle(floor.tv.state())} on the TV`);
  },
  'tv.stop'(ctx, c) {
    const who = c.peer.name;
    const floor = here(ctx, c);
    if (!floor || !floor.tv.stop(who)) return;
    tvChanged(ctx, floor);
    ctx.toastFloor(floor, `📺 ${who} turned the TV off`);
  },
} satisfies HandlerMap<TvClientMsg>;
