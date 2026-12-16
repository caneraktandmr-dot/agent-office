import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkTvUrl, type TvState } from '../shared/tvlink.js';

/** What a floor's TV remembers between restarts: the link that was up, and who put it there. */
interface Saved {
  url?: string;
  kind?: TvState['kind'];
  by?: string;
  at: number;
}

/**
 * The office TV on one floor, saved in .agent-office/tv.json. It only says what is up; every browser
 * plays it for itself (see the client's features/tv), as the jukebox does with its music.
 */
export class OfficeTv {
  private s: Saved = { at: Date.now() };
  private readonly file: string;

  constructor(dataDir: string) {
    this.file = path.join(dataDir, 'tv.json');
    this.load();
  }

  state(): TvState {
    const { url, kind, by, at } = this.s;
    return { ...(url ? { url } : {}), ...(kind ? { kind } : {}), ...(by ? { by } : {}), at };
  }

  /** Puts a link up (everyone on the floor sees it), or says why it can't. */
  play(input: unknown, by: string): { changed: boolean } | { error: string } {
    const checked = checkTvUrl(input);
    if ('error' in checked) return checked;
    const was = this.s.url;
    this.s = { url: checked.url, kind: checked.kind, by, at: Date.now() };
    this.save();
    return { changed: was !== checked.url };
  }

  /** Takes it down. Says whether there was anything up. */
  stop(by: string): boolean {
    if (!this.s.url) return false;
    this.s = { by, at: Date.now() };
    this.save();
    return true;
  }

  private save() {
    try {
      writeFileSync(this.file, JSON.stringify(this.s, null, 2), { mode: 0o600 });
    } catch {
      // The TV is a nicety: a floor it can't write to still has one.
    }
  }

  private load() {
    if (!existsSync(this.file)) return;
    try {
      const s = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<Saved>;
      const checked = s.url ? checkTvUrl(s.url) : null;
      if (checked && 'error' in checked) return;
      this.s = {
        ...(checked && 'url' in checked ? { url: checked.url, kind: checked.kind } : {}),
        ...(typeof s.by === 'string' ? { by: s.by } : {}),
        at: typeof s.at === 'number' ? s.at : Date.now(),
      };
    } catch {
      // A half-written file is no TV at all, not a broken floor.
    }
  }
}
