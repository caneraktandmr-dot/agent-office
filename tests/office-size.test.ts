import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DESKS, beanbagsOut, desksInSize, nextFreeSeat, officeSize, sizeDeskCap } from '../src/shared/layout.js';
import { cleanPlan } from '../src/shared/floorplan.js';
import { FloorPlanStore } from '../src/server/floorplan.js';

test('the sizes are whole desk islands: 1, 2 and all 4', () => {
  assert.equal(sizeDeskCap('small'), 4);
  assert.equal(sizeDeskCap('medium'), 8);
  assert.equal(sizeDeskCap('large'), DESKS.length);
  assert.deepEqual(desksInSize('small').map((d) => d.id), ['desk-1', 'desk-2', 'desk-3', 'desk-4']);
  assert.equal(desksInSize('medium').at(-1)?.id, 'desk-8');
  assert.equal(officeSize('small'), 'small');
  assert.equal(officeSize('huge'), 'large');
  assert.equal(officeSize(undefined), 'large');
});

test('a saved plan without a size is the whole room, as before', () => {
  assert.equal(cleanPlan({ wing: 1, labels: {} }).size, 'large');
  assert.equal(cleanPlan({ wing: 0, size: 'medium', labels: {} }).size, 'medium');
  assert.equal(cleanPlan({ wing: 0, size: 'bogus', labels: {} }).size, 'large');
});

test('workers are seated only on desks the size builds', () => {
  assert.equal(nextFreeSeat(() => false, 0, 'small')?.id, 'desk-1');
  const firstIslandFull = (id: string) => /^desk-[1-4]$/.test(id);
  // Past the one island, the next seat is a bean bag, not desk-5.
  assert.equal(nextFreeSeat(firstIslandFull, 0, 'small')?.beanbag, true);
  assert.equal(nextFreeSeat(firstIslandFull, 0, 'large')?.id, 'desk-5');
  // And a spare bean bag comes out once a small office's desks are all taken.
  assert.ok(beanbagsOut(firstIslandFull, 0, 'small').size > 0);
});

test('shrinking under a worker is refused, and a resize sticks across a restart', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-size-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const plan = new FloorPlanStore(dir);
  assert.equal(plan.size, 'large');
  const err = plan.resize('small', (id) => id === 'desk-9');
  assert.equal(typeof err, 'string');
  assert.match(err as string, /Desk 9/);
  assert.equal(plan.size, 'large');
  const gone = plan.resize('medium', () => false);
  assert.ok(Array.isArray(gone) && gone.length === DESKS.length - 8);
  assert.equal(new FloorPlanStore(dir).size, 'medium');
  // Already that size: nothing changes, nothing is reported gone.
  assert.deepEqual(plan.resize('medium', () => true), []);
});
