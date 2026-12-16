import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { listOpenBotRoutines, runOpenBotRoutine, validRoutineTarget } from '../src/server/openbot.js';

test('a routine run can only be aimed at a plain agent and routine id', () => {
  assert.deepEqual(validRoutineTarget('agent-1', 'routine-2'), { agentId: 'agent-1', routineId: 'routine-2' });
  for (const [a, r] of [['', 'r1'], ['agent-1', ''], ['../x', 'r1'], ['agent-1', 'a/b'], [5, 'r1'], ['agent-1', null]] as const) {
    assert.equal(typeof validRoutineTarget(a, r), 'string', `${a}/${r}`);
  }
});

test("each agent's routines are listed, and a run posts its payload", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-openbot-'));
  t.after(() => {
    delete process.env.OPENBOT_AUTOMATION_DIR;
    globalThis.fetch = realFetch;
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(path.join(dir, 'url'), 'http://127.0.0.1:9');
  writeFileSync(path.join(dir, 'token'), 'test-token');
  process.env.OPENBOT_AUTOMATION_DIR = dir;

  const calls: { url: string; method: string; body?: unknown }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });
    if (String(url).endsWith('/v1/agents')) return json([{ id: 'agent-1', name: 'Ada' }, { id: 'agent-2', name: 'Bo' }]);
    if (String(url).endsWith('/v1/agents/agent-1/routines')) return json([{ id: 'r1', name: 'Morning summary', active: true }, { nope: true }, { id: 'r2', name: 'Nightly' }]);
    if (String(url).endsWith('/v1/agents/agent-2/routines')) return json([]);
    return json({ ran: true });
  }) as typeof fetch;

  const listed = await listOpenBotRoutines();
  assert.deepEqual(listed, [
    { agent: { id: 'agent-1', name: 'Ada' }, routines: [{ id: 'r1', name: 'Morning summary', active: true }, { id: 'r2', name: 'Nightly' }] },
    { agent: { id: 'agent-2', name: 'Bo' }, routines: [] },
  ]);

  await runOpenBotRoutine('agent-1', 'r1', '  today please  ');
  const run = calls.at(-1)!;
  assert.match(run.url, /\/v1\/agents\/agent-1\/routines\/r1\/run$/);
  assert.deepEqual(run.body, { payload: 'today please' });

  await runOpenBotRoutine('agent-1', 'r2');
  assert.deepEqual(calls.at(-1)!.body, {});

  await assert.rejects(() => runOpenBotRoutine('../evil', 'r1'), /Say which OpenBot agent/);
});
