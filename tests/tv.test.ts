import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkTvUrl, tvFrameUrl, tvTitle, youtubeId } from '../src/shared/tvlink.js';
import { OfficeTv } from '../src/server/tv.js';

test('a YouTube link of any shape is a YouTube video, and its id comes out', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
  ]) {
    const checked = checkTvUrl(url);
    assert.ok('kind' in checked && checked.kind === 'youtube', url);
    assert.equal(youtubeId(url), 'dQw4w9WgXcQ', url);
  }
  assert.deepEqual(tvFrameUrl({ url: 'https://youtu.be/dQw4w9WgXcQ', kind: 'youtube' }), 'https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1');
  assert.equal(tvTitle({ url: 'https://youtu.be/dQw4w9WgXcQ', kind: 'youtube' }), 'YouTube');
});

test('a Vimeo link is a Vimeo video, a video file is a video, and the rest is a page', () => {
  assert.equal(checkTvUrl('https://vimeo.com/123456789').kind, 'vimeo');
  assert.equal(tvFrameUrl({ url: 'https://vimeo.com/123456789', kind: 'vimeo' }), 'https://player.vimeo.com/video/123456789?autoplay=1');
  assert.equal(checkTvUrl('https://example.com/clip.mp4').kind, 'video');
  assert.equal(checkTvUrl('https://example.com/clip.webm?x=1').kind, 'video');
  assert.equal(tvTitle({ url: 'https://example.com/clip.mp4', kind: 'video' }), 'a video');
  assert.equal(checkTvUrl('https://example.com/news').kind, 'page');
  assert.equal(tvTitle({ url: 'https://www.example.com/news', kind: 'page' }), 'example.com');
});

test('a link the TV will not play says why', () => {
  assert.ok('error' in checkTvUrl(''));
  assert.ok('error' in checkTvUrl('not a link'));
  assert.ok('error' in checkTvUrl('javascript:alert(1)'));
  assert.ok('error' in checkTvUrl('file:///etc/passwd'));
  assert.ok('error' in checkTvUrl('https://www.youtube.com/feed/subscriptions'));
  assert.ok('error' in checkTvUrl(`https://example.com/${'a'.repeat(600)}`));
});

test("a floor's TV remembers what was up, and turns it off", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-tv-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const tv = new OfficeTv(dir);
  assert.equal(tv.state().url, undefined);
  assert.deepEqual(tv.play('https://youtu.be/dQw4w9WgXcQ', 'Ann'), { changed: true });
  const up = tv.state();
  assert.equal(up.url, 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(up.kind, 'youtube');
  assert.equal(up.by, 'Ann');
  assert.deepEqual(tv.play('https://youtu.be/dQw4w9WgXcQ', 'Bo'), { changed: false });
  assert.equal(tv.state().by, 'Bo');
  // What it saved comes back after a restart.
  const again = new OfficeTv(dir);
  assert.equal(again.state().url, 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(again.state().kind, 'youtube');
  assert.equal(again.stop('Bo'), true);
  assert.equal(again.state().url, undefined);
  assert.equal(again.stop('Bo'), false);
});
