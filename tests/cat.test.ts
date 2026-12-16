import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Cat } from '../src/server/cat.js';
import { CAT_COATS, CAT_NAMES, catDefaults } from '../src/shared/cat.js';
import type { CatState } from '../src/shared/cat.js';
import type { PeerInfo, WorkerInfo } from '../src/shared/protocol.js';

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-cat-'));
  const sent: CatState[] = [];
  const workers: WorkerInfo[] = [];
  const make = () =>
    new Cat('floor-1', dir, {
      workers: () => workers,
      people: () => [],
      send: (cat) => sent.push(cat),
    });
  return { dir, sent, workers, make };
}

const peerAt = (cat: Cat, name = 'Ada'): PeerInfo => {
  const [x, z] = cat.here();
  return { id: 'p1', name, floor: 'floor-1', x, z, y: 0 } as PeerInfo;
};

test('a floor’s cat has a name and coat of its own, kept from its id', () => {
  const a = catDefaults('floor-1');
  assert.deepEqual(catDefaults('floor-1'), a);
  assert.ok(CAT_NAMES.includes(a.name));
  assert.ok(a.coat >= 0 && a.coat < CAT_COATS.length);
});

test('the cat can be renamed and recoated, and it sticks across a restart', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.dir, { recursive: true, force: true }));
  const cat = f.make();
  t.after(() => cat.stop());
  assert.equal(cat.rename('  Miso  '), 'Miso');
  assert.equal(cat.setCoat(1), true);
  assert.equal(cat.setCoat(99), false);
  assert.equal(cat.setCoat(1.5), false);
  const again = f.make();
  t.after(() => again.stop());
  assert.deepEqual([again.view().name, again.view().coat], ['Miso', 1]);
  assert.equal(again.rename(''), catDefaults('floor-1').name);
});

test('a stroke stops the cat, tail up, facing who stroked it', (t) => {
  const f = fixture();
  t.after(() => rmSync(f.dir, { recursive: true, force: true }));
  const cat = f.make();
  t.after(() => cat.stop());
  assert.equal(cat.pet(peerAt(cat)), true);
  assert.deepEqual([cat.view().act, cat.view().petBy], ['wag', 'Ada']);
  // Too far away, or from another floor: no stroke.
  const far = { ...peerAt(cat), x: peerAt(cat).x + 30 } as PeerInfo;
  assert.equal(cat.pet(far), false);
  assert.equal(cat.pet({ ...peerAt(cat), floor: 'elsewhere' } as PeerInfo), false);
});

test('when a worker needs input the cat goes and sits by its desk, watching', async (t) => {
  const f = fixture();
  t.after(() => rmSync(f.dir, { recursive: true, force: true }));
  const cat = f.make();
  t.after(() => cat.stop());
  const waiting = { id: 'w1', deskId: 'desk-3', status: 'needs_input', acked: false } as WorkerInfo;
  f.workers.push(waiting);
  cat.onWorker(waiting);
  await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual([cat.view().act, cat.view().workerId], ['sit', 'w1']);
  // Answered: the cat thinks of something else.
  cat.onWorker({ ...waiting, acked: true, status: 'working' });
  await new Promise((r) => setTimeout(r, 2100));
  assert.notDeepEqual([cat.view().act, cat.view().workerId], ['sit', 'w1']);
});
