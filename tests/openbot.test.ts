import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isValidOpenBotModel, PROVIDER_META } from '../src/shared/providers.js';
import { isAgentProvider } from '../src/shared/protocol.js';
import { listOpenBotAgents, OpenBotSession } from '../src/server/openbot.js';

test('OpenBot provider metadata and model id validation', () => {
  assert.equal(isAgentProvider('openbot'), true);
  assert.equal(PROVIDER_META.openbot.label, 'OpenBot');
  assert.equal(PROVIDER_META.openbot.models?.catalog, true);
  assert.equal(isValidOpenBotModel('agent-18ce1f52-6c4e-4cf1-a6c7-64594da7e4b0'), true);
  assert.equal(isValidOpenBotModel('openbot-workflow-builder'), true);
  assert.equal(isValidOpenBotModel(''), false);
  assert.equal(isValidOpenBotModel('bad agent'), false);
  assert.equal(isValidOpenBotModel('x'.repeat(129)), false);
});

test('listOpenBotAgents and OpenBotSession talk to local OpenBot automation API', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-office-openbot-test-'));
  const prevEnv = process.env.OPENBOT_AUTOMATION_DIR;
  let deliveryChecks = 0;

  const server = http.createServer((req, res) => {
    if (req.headers.authorization !== 'Bearer test-token') {
      res.writeHead(401, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    if (req.method === 'GET' && req.url === '/v1/agents') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify([{ id: 'agent-1', name: 'Research Desk' }]));
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/agents/agent-1/messages') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        messageId: 'msg-1',
        deliveries: [{ id: 'del-1', recipientAgentId: 'agent-1', status: 'running' }],
      }));
      return;
    }
    if (req.method === 'GET' && req.url === '/v1/agents/agent-1/deliveries/del-1') {
      deliveryChecks++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(
        deliveryChecks >= 1
          ? { id: 'del-1', status: 'completed', answer: 'Done from OpenBot!' }
          : { id: 'del-1', status: 'running' },
      ));
      return;
    }
    if (req.method === 'GET' && req.url === '/v1/agents/agent-1/pending') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ prompts: [], approvals: [], browserTakeovers: [] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  writeFileSync(path.join(dir, 'url'), `http://127.0.0.1:${addr.port}`);
  writeFileSync(path.join(dir, 'token'), 'test-token');
  process.env.OPENBOT_AUTOMATION_DIR = dir;

  try {
    const models = await listOpenBotAgents();
    assert.deepEqual(models, [{ id: 'agent-1', name: 'Research Desk' }]);

    const outputs: string[] = [];
    const statuses: string[] = [];
    let sessionId = '';
    await new Promise<void>((resolve, reject) => {
      const session = new OpenBotSession(
        { model: 'agent-1', firstPrompt: 'hello openbot' },
        {
          output: (d) => {
            outputs.push(d);
            if (outputs.join('').includes('Done from OpenBot!')) {
              session.close();
              resolve();
            }
          },
          status: (s) => statuses.push(s),
          action: () => {},
          session: (id) => { sessionId = id; },
          prompted: () => {},
          exit: (_code, err) => reject(new Error(err || 'unexpected exit')),
        },
      );
      session.start();
    });

    assert.equal(sessionId, 'agent-1');
    assert.ok(statuses.includes('working'));
    assert.equal(statuses[statuses.length - 1], 'idle');
    assert.ok(outputs.join('').includes('Connected to'));
    assert.ok(outputs.join('').includes('Done from OpenBot!'));
  } finally {
    if (prevEnv === undefined) delete process.env.OPENBOT_AUTOMATION_DIR;
    else process.env.OPENBOT_AUTOMATION_DIR = prevEnv;
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
