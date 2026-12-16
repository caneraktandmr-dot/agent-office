// ⚙️ Settings' Office cat, under Building: its name and coat as buttons, for everyone on the floor
// (see server/cat.ts). The dog's setting sits above it (settings-dog.ts).
import type { Net } from '../net';
import { store } from '../state';
import { CAT_COATS, CAT_COAT_NAMES, CAT_NAME_MAX, cleanCatName } from '../../shared/cat';
import { h } from './dom';

/** The setting, made by `frame` from what goes in it, and how to paint it afresh when the cat changes. */
export function catSetting(net: Net, frame: (body: Node[]) => HTMLElement): { section: HTMLElement; paint: () => void } {
  const catInput = h('input', { type: 'text', maxlength: CAT_NAME_MAX, 'aria-label': 'The cat’s name', spellcheck: 'false', autocomplete: 'off' }) as HTMLInputElement;
  const catSave = h('button.btn.primary', { type: 'button' }, 'Rename');
  const catNote = h('p.setting-note');
  const coatRow = h('div.swatches', { role: 'radiogroup', 'aria-label': 'Coat' });
  const catSection = frame([h('div.webhook', {}, catInput, catSave), coatRow, catNote]);
  const paintCat = () => {
    const cat = store.cat;
    catSection.classList.toggle('hidden', !cat);
    if (!cat) return;
    catInput.placeholder = cat.name;
    catNote.textContent = `${cat.name} lives on this floor, with the dog. It naps under busy workers, pads after people, and sits watching whoever is waiting on an answer. Walk up and press E to stroke it. Its name and coat are for everyone on this floor.`;
    coatRow.replaceChildren(
      ...CAT_COATS.map(([body, light], i) =>
        h('button.swatch', {
          type: 'button',
          role: 'radio',
          title: CAT_COAT_NAMES[i],
          'aria-label': CAT_COAT_NAMES[i],
          'aria-checked': String(i === cat.coat),
          class: i === cat.coat ? 'sel' : '',
          style: `background:linear-gradient(135deg, ${body} 55%, ${light} 55%)`,
          onclick: () => i !== store.cat?.coat && net.send({ t: 'cat.coat', coat: i }),
        }),
      ),
    );
  };
  paintCat();
  const renameCat = () => {
    const name = cleanCatName(catInput.value);
    if (!name) return catInput.focus();
    net.send({ t: 'cat.name', name });
    catInput.value = '';
  };
  catSave.addEventListener('click', renameCat);
  catInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') renameCat();
  });

  return { section: catSection, paint: paintCat };
}
