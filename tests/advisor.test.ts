import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claude } from '../src/server/providers/claude.js';
import { validateWorkerAdvisor } from '../src/server/agents.js';
import { isAdvisorModel, savedAdvisor } from '../src/shared/providers.js';
import { readHireRequest } from '../src/server/office-workers.js';
import type { WorkerInfo } from '../src/shared/protocol.js';

const launchArgs = (info: Partial<WorkerInfo>) =>
  claude.launch({
    h: { info: info as WorkerInfo },
    args: [],
    prompt: undefined,
    resumeSessionId: undefined,
    station: undefined,
    setup: { settings: 'settings.json' },
  } as Parameters<typeof claude.launch>[0]).args;

test("a Claude worker's advisor rides on its command line, and 'none' leaves it off", () => {
  assert.deepEqual(launchArgs({ model: 'sonnet', advisor: 'fable' }), ['--settings', 'settings.json', '--model', 'sonnet', '--advisor', 'fable']);
  assert.deepEqual(launchArgs({ model: 'sonnet', advisor: 'none' }), ['--settings', 'settings.json', '--model', 'sonnet']);
  assert.deepEqual(launchArgs({}), ['--settings', 'settings.json']);
});

test('only Claude workers take an advisor, and only a model or none', () => {
  assert.equal(validateWorkerAdvisor('agent', 'claude', 'fable'), undefined);
  assert.equal(validateWorkerAdvisor('agent', 'claude', 'none'), undefined);
  assert.equal(validateWorkerAdvisor('agent', 'claude', 'claude-opus-5-5'), undefined);
  assert.match(validateWorkerAdvisor('agent', 'claude', 'gpt-5') ?? '', /Invalid advisor model/);
  assert.match(validateWorkerAdvisor('agent', 'codex', 'fable') ?? '', /advisor model can only be selected for/);
  assert.match(validateWorkerAdvisor('shell', undefined, 'fable') ?? '', /Shell workers do not have an advisor model/);
  assert.equal(isAdvisorModel('opus'), true);
  assert.equal(isAdvisorModel(''), false);
  assert.equal(isAdvisorModel(5), false);
  assert.equal(savedAdvisor('claude', 'none'), 'none');
  assert.equal(savedAdvisor('codex', 'fable'), undefined);
});

test('a hire request carries its advisor, trimmed, and refuses a bad one', () => {
  const ask = readHireRequest({ prompt: 'Fix it', advisor: ' fable ' }, ['claude', 'codex']);
  assert.ok(typeof ask === 'object' && ask.advisor === 'fable');
  assert.equal(typeof readHireRequest({ prompt: 'Fix it', advisor: '  ' }, ['claude']), 'string');
  assert.equal(typeof readHireRequest({ prompt: 'Fix it', advisor: 5 }, ['claude']), 'string');
});
