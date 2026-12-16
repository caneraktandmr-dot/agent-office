/**
 * The office TV: a link someone put up for the whole floor. The server keeps which one it is (see
 * server/tv.ts); every browser shows it, and its own player for it (features/tv).
 */

export type TvKind = 'youtube' | 'vimeo' | 'video' | 'page';

export interface TvState {
  /** The link as it was pasted, while something is up. */
  url?: string;
  kind?: TvKind;
  /** Who put it up. */
  by?: string;
  /** When it went up, on the office's clock, so a video everyone watches starts near the same place. */
  at: number;
}

/** A link longer than this is not a video someone meant to show, and worth refusing. */
export const TV_MAX_URL = 500;

/**
 * A link for the TV, checked: what kind of player it needs, or why it can't go up. Only http and https,
 * since a `javascript:` or `file:` link has no business in a frame everyone on the floor watches.
 */
export function checkTvUrl(input: unknown): { url: string; kind: TvKind } | { error: string } {
  if (typeof input !== 'string' || !input.trim()) return { error: 'Paste a link to put on the TV' };
  if (input.length > TV_MAX_URL) return { error: 'That link is too long for the TV' };
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return { error: "That isn't a link" };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'The TV plays http and https links' };
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be' && u.pathname.length > 1) return { url: u.href, kind: 'youtube' };
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
    if (u.pathname === '/watch' && u.searchParams.get('v')) return { url: u.href, kind: 'youtube' };
    if (/^\/(embed|shorts|live)\/\S+/.test(u.pathname)) return { url: u.href, kind: 'youtube' };
    return { error: 'That YouTube link has no video in it' };
  }
  if (host === 'vimeo.com' && /^\/\d+/.test(u.pathname)) return { url: u.href, kind: 'vimeo' };
  if (/\.(mp4|webm|ogv|m4v)$/i.test(u.pathname)) return { url: u.href, kind: 'video' };
  return { url: u.href, kind: 'page' };
}

/** The video id a YouTube link names, or null. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.toLowerCase().replace(/^www\./, '') === 'youtu.be') return u.pathname.slice(1).split('/')[0] || null;
    const v = u.searchParams.get('v');
    if (v) return v;
    const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** The Vimeo video id a link names, or null. */
export function vimeoId(url: string): string | null {
  try {
    const u = new URL(url);
    const m = u.pathname.match(/^\/(\d+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

/** Where the link plays in a frame of its own: the site's own player where it has one, else the page. */
export function tvFrameUrl(s: Pick<TvState, 'url' | 'kind'>): string | null {
  if (!s.url || !s.kind) return null;
  if (s.kind === 'youtube') {
    const id = youtubeId(s.url);
    return id ? `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1` : null;
  }
  if (s.kind === 'vimeo') {
    const id = vimeoId(s.url);
    return id ? `https://player.vimeo.com/video/${id}?autoplay=1` : null;
  }
  return s.url;
}

/** What's up, in a few words, for the TV's card and the hint bar: "YouTube", "a video", "example.com". */
export function tvTitle(s: Pick<TvState, 'url' | 'kind'>): string {
  if (!s.url || !s.kind) return '';
  if (s.kind === 'youtube') return 'YouTube';
  if (s.kind === 'vimeo') return 'Vimeo';
  if (s.kind === 'video') return 'a video';
  try {
    return new URL(s.url).hostname.replace(/^www\./, '');
  } catch {
    return 'a page';
  }
}
