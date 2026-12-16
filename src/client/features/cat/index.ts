import type { Ctx } from '../../core/context';
import { aside, hintTitle, key, onE } from '../../core/hint';
import { noOutline } from '../../core/outline';
import { store } from '../../state';
import { Cat } from './world';

// The kinds of thing you can use that this defines (see InteractKinds in world/types.ts).
declare module '../../world/types' {
  interface InteractKinds {
    cat: true;
  }
}

/** The floor's cat, next to the dog: it naps under busy workers, pads after people, watches whoever waits — and E strokes it. */
export function installCat(ctx: Ctx): Cat {
  const cat = new Cat();
  ctx.scene.add(cat.root);
  noOutline(cat.root);
  ctx.usables.add({ usable: () => cat.interactables, pickable: () => cat.root });
  store.on('cat', () => {
    cat.sync(store.cat, store.catStart);
    if (!ctx.inOffice()) cat.root.visible = false;
  });
  ctx.ticks.add('others', ({ dt }) => {
    if (ctx.inOffice()) cat.update(dt);
  });
  ctx.interactions.define('cat', {
    reach: 3.2,
    hint: () => {
      const doing = cat.doing(
        (id) => store.workers.get(id)?.name,
        (id) => (id === store.you ? 'you' : store.peers.get(id)?.name),
      );
      return { k: `${cat.name}|${doing}`, parts: [hintTitle(`🐱 ${cat.name}`), doing ? aside(doing) : '', key('E', 'Stroke')] };
    },
    use: onE(() => ctx.net.send({ t: 'cat.pet' })),
  });
  return cat;
}
