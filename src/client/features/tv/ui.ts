import './tv.css';
import { checkTvUrl, tvFrameUrl, tvTitle } from '../../../shared/tvlink';
import type { Net } from '../../net';
import { store } from '../../state';
import { h, openModal, toast } from '../../ui/dom';

/** What's up on the floor's TV full screen: the site's own player in a frame, a video file, or the page. */
export function watchLink() {
  const up = store.tv;
  const src = tvFrameUrl(up);
  if (!src || !up.url) return;
  const close = h('button.btn.close', { 'aria-label': 'Close' }, '✕');
  const body =
    up.kind === 'video'
      ? h('video', { src, autoplay: true, controls: true, playsinline: true }) as HTMLVideoElement
      : h('iframe', { src, allow: 'autoplay; fullscreen; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }) as HTMLIFrameElement;
  const note =
    up.kind === 'page'
      ? h('p.tv-note', {}, `${tvTitle(up)} may refuse to show inside another page. If it stays blank, open the link in a tab of its own.`)
      : '';
  const el = h(
    'div.modal.viewer.tv-viewer',
    { role: 'dialog', 'aria-label': 'Office TV' },
    h('header', {}, h('h2', {}, `📺 ${up.kind === 'page' ? tvTitle(up) : tvTitle(up)}${up.by ? ` · put up by ${up.by}` : ''}`), close),
    body,
    note,
  );
  const modal = openModal(el, { doing: '📺 watching the TV', onClose: () => (up.kind === 'video' ? (body as HTMLVideoElement).pause() : undefined) });
  close.addEventListener('click', () => modal.close());
}

/** The office TV: what's up, a box for a link, and the button that shares your screen instead. */
export function openTv(net: Net, share: () => void) {
  const close = h('button.btn.close', { 'aria-label': 'Close' }, '✕');
  const now = h('div.tv-now');
  const url = h('input', {
    type: 'text',
    placeholder: 'https://youtu.be/… or a link to an .mp4',
    'aria-label': 'Link to put on the TV',
    spellcheck: 'false',
    autocomplete: 'off',
  }) as HTMLInputElement;
  const play = h('button.btn.primary', { type: 'button' }, '▶ Put it up');
  const el = h(
    'div.modal.tv-window',
    { role: 'dialog', 'aria-label': 'Office TV' },
    h('header', {}, h('h2', {}, '📺 Office TV'), close),
    h(
      'div.body',
      {},
      now,
      h('label', { style: 'margin-top:16px' }, 'Put a link up'),
      h('div.webhook', {}, url, play),
      h('p.setting-note', {}, 'A YouTube or Vimeo video, a link to an .mp4 or .webm, or any page. Everyone on this floor sees it on the TV, and E there opens it full screen.'),
    ),
    h('footer', {}, h('span.grow', {}, 'A screen someone is sharing goes up in front of it.'), h('button.btn', { type: 'button', onclick: () => {
      modal.close();
      share();
    } }, '🖥 Share your screen')),
  );

  const render = () => {
    const up = store.tv;
    now.replaceChildren(
      h('span.tv-set', {}, up.url ? '📺' : '📴'),
      h(
        'div.svc-main',
        {},
        h('div.svc-title', {}, up.url ? tvTitle(up) : 'Nothing on the TV'),
        h('div.svc-meta', {}, up.url ? [up.by && `put up by ${up.by}`].filter(Boolean).join(' · ') : 'Paste a link below, or share your screen'),
      ),
      up.url ? h('button.btn', { type: 'button', onclick: () => watchLink() }, '▶ Watch full screen') : '',
      up.url ? h('button.btn', { type: 'button', onclick: () => net.send({ t: 'tv.stop' }) }, '⏹ Turn it off') : '',
    );
  };

  const put = () => {
    const checked = checkTvUrl(url.value);
    if ('error' in checked) {
      toast(checked.error, 'warn');
      return url.focus();
    }
    net.send({ t: 'tv.play', url: checked.url });
    url.value = '';
  };
  play.addEventListener('click', put);
  url.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') put();
  });

  const modal = openModal(el, { doing: '📺 at the TV', onClose: store.on('tv', render) });
  close.addEventListener('click', () => modal.close());
  render();
}
