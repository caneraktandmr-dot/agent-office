import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseEnv, readEnvFile } from '../src/server/env.js';

test('a .env line is KEY=value, with comments, blank lines and export', () => {
  assert.deepEqual(parseEnv('A=1\n# a comment\n\nexport B=2\n  C = three  '), [
    { key: 'A', value: '1' },
    { key: 'B', value: '2' },
    { key: 'C', value: 'three' },
  ]);
});

test('quotes keep what is inside them, and a value keeps a # of its own', () => {
  assert.deepEqual(parseEnv(`PW="a b#c"\nPLAIN=p#ss\nSINGLE='x y'\nN="line\\nbreak"`), [
    { key: 'PW', value: 'a b#c' },
    { key: 'PLAIN', value: 'p#ss' },
    { key: 'SINGLE', value: 'x y' },
    { key: 'N', value: 'line\nbreak' },
  ]);
});

test('a line that is not a variable is skipped, not taken for one', () => {
  assert.deepEqual(parseEnv('just some words\n=no key\n1BAD=x\nA=1'), [{ key: 'A', value: '1' }]);
});

test('the file fills in only what is not already set, as a real variable wins', (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-env-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, '.env');
  writeFileSync(file, 'A=from-file\nB=from-file\n');
  const env: NodeJS.ProcessEnv = { A: 'already' };
  assert.deepEqual(readEnvFile(file, env), ['B']);
  assert.equal(env.A, 'already');
  assert.equal(env.B, 'from-file');
});

test('there is no .env, and that is not an error', () => {
  assert.equal(readEnvFile(path.join(tmpdir(), 'agent-office-no-such', '.env'), {}), null);
});
