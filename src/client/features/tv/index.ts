/**
 * The office TV: the screen someone on the floor is sharing, the link someone put up for everyone
 * (a YouTube or Vimeo video, a video file, or a page), or its idle card while there's neither. What's
 * shared, and watching it full screen, is features/voice's; what's up, and putting it up, is this.
 */
import * as THREE from 'three';
import type { Ctx } from '../../core/context';
import { aside, hintTitle, key, onE } from '../../core/hint';
import { store } from '../../state';
import { tvTitle } from '../../../shared/tvlink';
import { openTv, watchLink } from './ui';

// The kinds of thing you can use that this defines (see InteractKinds in world/types.ts).
declare module '../../world/types' {
  interface InteractKinds {
    tv: true;
  }
}

export interface TvDeps {
  /** The screens shared on this floor, by who's sharing them (see features/voice). */
  shares(): [string, MediaStream][];
  /** Watches what's on the TV full screen, or shares your screen when nobody's sharing (see features/voice). */
  watch(): void;
}

export function installTv(ctx: Ctx, deps: TvDeps) {
  // TV
  const tvVideo = document.createElement('video');
  tvVideo.muted = true;
  tvVideo.playsInline = true;
  tvVideo.autoplay = true;
  const tvTexture = new THREE.VideoTexture(tvVideo);
  tvTexture.colorSpace = THREE.SRGBColorSpace;

  // A video file someone put up: it plays on the TV itself, silently, as the shared screen does.
  const fileVideo = document.createElement('video');
  fileVideo.muted = true;
  fileVideo.loop = true;
  fileVideo.playsInline = true;
  fileVideo.crossOrigin = 'anonymous';
  const fileTexture = new THREE.VideoTexture(fileVideo);
  fileTexture.colorSpace = THREE.SRGBColorSpace;

  /** The TV's card while nothing is playing: its idle one, or the link that's up. */
  const card = document.createElement('canvas');
  card.width = 1280;
  card.height = 720;
  const cardTexture = new THREE.CanvasTexture(card);
  cardTexture.colorSpace = THREE.SRGBColorSpace;
  const g = card.getContext('2d')!;
  function drawCard(title: string, line: string, play: boolean) {
    const grad = g.createLinearGradient(0, 0, 1280, 720);
    grad.addColorStop(0, '#3a0ca3');
    grad.addColorStop(1, '#4cc9f0');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1280, 720);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(0, 0, 1280, 720);
    g.textAlign = 'center';
    if (play) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(640, 300, 74, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#3a0ca3';
      g.beginPath();
      g.moveTo(618, 258);
      g.lineTo(678, 300);
      g.lineTo(618, 342);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#fff';
    g.font = '900 76px Nunito, ui-rounded, system-ui, sans-serif';
    g.fillText(title, 640, play ? 470 : 330);
    g.font = '700 40px Nunito, ui-rounded, system-ui, sans-serif';
    g.fillText(line, 640, play ? 540 : 420);
    cardTexture.needsUpdate = true;
  }

  const tvMat = ctx.office.tvScreen.material as THREE.MeshBasicMaterial;
  tvMat.color.set('#ffffff');
  tvMat.toneMapped = false;

  let shared: MediaStream | null = null;
  let fileUrl = '';
  /** What the TV shows right now: a shared screen wins over a link, and a link over the idle card. */
  function render() {
    const up = store.tv;
    if (shared) {
      if (tvMat.map !== tvTexture) {
        tvMat.map = tvTexture;
        tvMat.needsUpdate = true;
      }
      fileUrl = '';
      fileVideo.removeAttribute('src');
      return;
    }
    if (up.url && up.kind === 'video') {
      if (fileUrl !== up.url) {
        fileUrl = up.url;
        fileVideo.src = up.url;
        void fileVideo.play().catch(() => {});
      }
      if (tvMat.map !== fileTexture) {
        tvMat.map = fileTexture;
        tvMat.needsUpdate = true;
      }
      return;
    }
    fileUrl = '';
    fileVideo.removeAttribute('src');
    if (up.url) {
      drawCard(tvTitle(up), up.by ? `${up.by} put it on · E to watch` : 'E to watch', true);
      tvMat.map = cardTexture;
    } else {
      drawCard('📺 Office TV', 'E to put something up', false);
      tvMat.map = cardTexture;
    }
    tvMat.needsUpdate = true;
  }

  store.on('tv', () => {
    render();
    ctx.hint.invalidate();
  });

  ctx.interactions.define('tv', {
    reach: 10,
    hint: () => {
      const up = store.tv;
      const sharing = deps.shares().length > 0;
      const what = sharing ? 'a shared screen' : tvTitle(up);
      return {
        k: `${sharing}|${up.url ?? ''}`,
        parts: [hintTitle('📺 Office TV'), ...(what ? [aside(what)] : []), key('E', sharing ? 'Watch full screen' : up.url ? 'Watch it' : 'Put something up')],
      };
    },
    use: onE(() => {
      if (deps.shares().length) return deps.watch();
      if (store.tv.url) return watchLink();
      openTv(ctx.net, deps.watch);
    }),
  });

  /** Puts `stream` up on the TV, or what the floor has up when there's none. */
  function show(stream: MediaStream | null) {
    if (stream !== shared) {
      shared = stream;
      tvVideo.srcObject = stream;
      if (stream) void tvVideo.play().catch(() => {});
      render();
    }
  }

  render();
  return { show };
}
