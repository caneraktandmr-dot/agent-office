import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decorKind, isVideoUrl, sanitizePlacement } from '../src/shared/decor.js';
import { Decor } from '../src/server/decor.js';

test('a video file link is a video, a picture link is a picture', () => {
  for (const url of ['https://example.com/clip.mp4', 'https://example.com/a/b.webm?dl=1', 'https://cdn.example.com/x.MP4#t=3']) {
    assert.equal(isVideoUrl(url), true, url);
    assert.equal(decorKind(url), 'video', url);
  }
  for (const url of ['https://example.com/photo.png', 'https://example.com/anim.gif?x=.mp4', 'https://example.com/watch?v=clip.mp4']) {
    assert.equal(isVideoUrl(url), false, url);
    assert.equal(decorKind(url), 'image', url);
  }
});

test('a hung video is saved as a video, whatever kind the client claims', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-decor-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const decor = new Decor(dir);
  const clip = decor.add(
    { url: 'https://example.com/clip.webm', kind: 'image', wall: 'north', u: 0, y: 2, w: 1.6, h: 0.9, frame: 0 },
    'Ann',
  );
  assert.ok(typeof clip !== 'string' && clip.kind === 'video');
  const pic = decor.add(
    { url: 'https://example.com/photo.png', kind: 'video', wall: 'north', u: 0, y: 2, w: 1, h: 1, frame: 0 },
    'Ann',
  );
  assert.ok(typeof pic !== 'string' && pic.kind === 'image');
  // What was saved comes back as a video after a restart.
  const again = new Decor(dir);
  assert.equal(again.list().find((d) => d.url.endsWith('.webm'))?.kind, 'video');
  assert.equal(again.list().find((d) => d.url.endsWith('.png'))?.kind, 'image');
});

test('sanitizePlacement still refuses a non-web link', () => {
  const bad = sanitizePlacement({ url: 'javascript:alert(1)', wall: 'north', u: 0, y: 2, w: 1, h: 1, frame: 0 });
  assert.equal(typeof bad, 'string');
});
