import type { TvState } from '../../../shared/tvlink';
import type { Slice, Store } from '../store';

declare module '../store' {
  interface Store {
    /** What's up on the office TV on your floor, and who put it there; nothing while `url` is unset. */
    tv: TvState;
  }
  interface Topics {
    tv: true;
  }
}

/** The link the floor's TV has up, as the office last said. */
export const tv: Slice = {
  init(s) {
    s.tv = { at: 0 };
  },
  on: {
    tv(s, m) {
      s.tv = m.state;
      return ['tv'];
    },
  },
  enter(s, v) {
    s.tv = v.tv;
    return ['tv'];
  },
};
