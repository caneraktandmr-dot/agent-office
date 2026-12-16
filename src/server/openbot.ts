// OpenBot integration: lists local OpenBot agents and drives a desk worker through the
// OpenBot desktop app's local automation API, rendering updates into the desk terminal.
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';
import type { WorkerAction, WorkerStatus } from '../shared/protocol.js';
import type { ModelOption } from '../shared/providers.js';
import type { WorkerSession } from './workers/types.js';

const POLL_MS = 1500;
const ENDED_STATUSES = new Set(['completed', 'failed', 'interrupted', 'cancelled']);

export interface OpenBotConnection {
  url: string;
  token: string;
}

export interface OpenBotAgent {
  id: string;
  name: string;
}

export interface OpenBotSessionLaunch {
  model?: string;
  resumeSessionId?: string;
  firstPrompt?: string;
}

export interface OpenBotSessionEvents {
  output: (data: string) => void;
  status: (status: WorkerStatus) => void;
  action: (action: WorkerAction | undefined) => void;
  session: (sessionId: string) => void;
  prompted: (text: string) => void;
  exit: (code: number | null, error: string | undefined, quiet: boolean) => void;
}

function appDataRoot(): string {
  if (process.platform === 'darwin') return path.join(homedir(), 'Library', 'Application Support', 'OpenBot');
  if (process.platform === 'win32') return path.join(process.env.APPDATA ?? path.join(homedir(), 'AppData', 'Roaming'), 'OpenBot');
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(homedir(), '.config'), 'OpenBot');
}

export function openbotAutomationDir(): string {
  return process.env.OPENBOT_AUTOMATION_DIR || path.join(appDataRoot(), 'automation');
}

export async function readOpenBotConnection(): Promise<OpenBotConnection> {
  const dir = openbotAutomationDir();
  try {
    const [url, token] = await Promise.all([
      readFile(path.join(dir, 'url'), 'utf8'),
      readFile(path.join(dir, 'token'), 'utf8'),
    ]);
    return { url: url.trim(), token: token.trim() };
  } catch {
    throw new Error('OpenBot is not running or Local scripts are disabled.');
  }
}

class RequestError extends Error {
  constructor(message: string, readonly stale = false) {
    super(message);
  }
}

async function requestOnce<T>(target: OpenBotConnection, method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(target.url + route, {
      method,
      headers: {
        authorization: `Bearer ${target.token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new RequestError(`OpenBot did not answer at ${target.url}`, true);
  }
  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // non-json body
  }
  if (response.ok) return parsed as T;
  const reason = parsed && typeof parsed.error === 'string' ? parsed.error : `HTTP ${response.status}`;
  if (response.status === 401) throw new RequestError(reason, true);
  throw new RequestError(reason, false);
}

export async function openbotRequest<T>(target: OpenBotConnection, method: 'GET' | 'POST', route: string, body?: unknown): Promise<T> {
  try {
    return await requestOnce<T>(target, method, route, body);
  } catch (error) {
    if (!(error instanceof RequestError) || !error.stale) throw error;
    const fresh = await readOpenBotConnection().catch(() => null);
    if (!fresh || (fresh.url === target.url && fresh.token === target.token)) throw error;
    Object.assign(target, fresh);
    return requestOnce<T>(target, method, route, body);
  }
}

function readAgentsFromDb(): OpenBotAgent[] {
  const dbPath = process.env.OPENBOT_DB || path.join(appDataRoot(), 'openbot.db');
  try {
    const req = createRequire(import.meta.url);
    const { DatabaseSync } = req('node:sqlite') as { DatabaseSync: new (p: string, opts: { readOnly: boolean }) => any };
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const rows = db.prepare('SELECT agent_id AS id, agent_json AS json FROM projection_agents').all() as Array<{ id: string; json: string }>;
      return rows
        .filter((r) => typeof r.id === 'string' && r.id.startsWith('agent-'))
        .map((r) => {
          let name = r.id;
          try {
            const profile = JSON.parse(r.json || '{}');
            if (typeof profile.name === 'string' && profile.name.trim()) name = profile.name.trim();
          } catch {
            // ignore malformed json
          }
          return { id: r.id, name };
        });
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function listOpenBotAgents(): Promise<ModelOption[]> {
  try {
    const conn = await readOpenBotConnection();
    const agents = await openbotRequest<OpenBotAgent[]>(conn, 'GET', '/v1/agents');
    if (Array.isArray(agents) && agents.length > 0) {
      return agents.map((a) => ({ id: a.id, name: a.name }));
    }
  } catch {
    // Fall back to read-only SQLite projection if OpenBot automation server is offline.
  }
  return readAgentsFromDb().map((a) => ({ id: a.id, name: a.name }));
}

function toXterm(text: string): string {
  return text.replace(/\r?\n/g, '\r\n');
}

// ---- Routines -----------------------------------------------------------------------------------
// An OpenBot agent's routines (its scheduled prompts) can be listed and run from the office, so
// "run the morning summary now" doesn't mean leaving the floor: GET /v1/agents/<id>/routines lists
// them, POST .../routines/<routineId>/run runs one, with an optional payload the run starts with.

export interface OpenBotRoutine {
  id: string;
  name: string;
  active?: boolean;
}

/** An agent and routine id a run can be aimed at, or why not: ids only, nothing with a path in it. */
export function validRoutineTarget(agentId: unknown, routineId: unknown): { agentId: string; routineId: string } | string {
  const id = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9][\w-]*$/.test(v.trim()) ? v.trim() : null);
  const a = id(agentId);
  const r = id(routineId);
  if (!a) return 'Say which OpenBot agent';
  if (!r) return 'Say which routine';
  return { agentId: a, routineId: r };
}

/** Every OpenBot agent's routines: agents with none come back with an empty list. */
export async function listOpenBotRoutines(): Promise<Array<{ agent: OpenBotAgent; routines: OpenBotRoutine[] }>> {
  const conn = await readOpenBotConnection();
  const agents = await openbotRequest<OpenBotAgent[]>(conn, 'GET', '/v1/agents');
  if (!Array.isArray(agents)) return [];
  const out: Array<{ agent: OpenBotAgent; routines: OpenBotRoutine[] }> = [];
  for (const agent of agents) {
    if (!agent || typeof agent.id !== 'string') continue;
    const raw = await openbotRequest<unknown>(conn, 'GET', `/v1/agents/${encodeURIComponent(agent.id)}/routines`).catch(() => []);
    const routines: OpenBotRoutine[] = (Array.isArray(raw) ? raw : [])
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .flatMap((r) => (typeof r.id === 'string' && typeof r.name === 'string' ? [{ id: r.id, name: r.name, ...(typeof r.active === 'boolean' ? { active: r.active } : {}) }] : []));
    out.push({ agent: { id: agent.id, name: typeof agent.name === 'string' ? agent.name : agent.id }, routines });
  }
  return out;
}

/** Runs one of an OpenBot agent's routines now, with an optional payload it starts with. */
export async function runOpenBotRoutine(agentId: unknown, routineId: unknown, payload?: unknown): Promise<unknown> {
  const target = validRoutineTarget(agentId, routineId);
  if (typeof target === 'string') throw new Error(target);
  const text = typeof payload === 'string' ? payload.trim().slice(0, 4000) : '';
  const conn = await readOpenBotConnection();
  return openbotRequest<unknown>(conn, 'POST', `/v1/agents/${encodeURIComponent(target.agentId)}/routines/${encodeURIComponent(target.routineId)}/run`, text ? { payload: text } : {});
}

export class OpenBotSession implements WorkerSession {
  private conn: OpenBotConnection | undefined;
  private agent: OpenBotAgent | undefined;
  private closed = false;
  private lineBuffer = '';
  private busy = false;
  private pendingPrompts: string[] = [];
  private pollTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly launch: OpenBotSessionLaunch,
    private readonly events: OpenBotSessionEvents,
  ) {}

  start(): void {
    void this.boot();
  }

  private async boot(): Promise<void> {
    try {
      this.conn = await readOpenBotConnection();
      const agents = await openbotRequest<OpenBotAgent[]>(this.conn, 'GET', '/v1/agents');
      if (this.closed) return;
      if (!Array.isArray(agents) || agents.length === 0) {
        this.events.exit(1, 'No OpenBot agents with Local scripts enabled were found.', false);
        return;
      }
      const wanted = this.launch.model || this.launch.resumeSessionId;
      const found = wanted
        ? agents.find((a) => a.id === wanted || a.name.toLowerCase() === wanted.toLowerCase())
        : agents[0];
      if (!found) {
        this.events.exit(1, `OpenBot agent "${wanted}" not found or Local scripts disabled.`, false);
        return;
      }
      this.agent = found;
      this.events.session(found.id);
      this.events.status('idle');
      this.events.output(
        `\x1b[36m[OpenBot]\x1b[0m Connected to \x1b[1m${found.name}\x1b[0m (${found.id})\r\n` +
        `\x1b[2mType a message and press Enter, or send /new for a fresh chat.\x1b[0m\r\n\r\n`,
      );
      if (this.launch.firstPrompt) {
        this.prompt(this.launch.firstPrompt);
      }
    } catch (error) {
      if (this.closed) return;
      const msg = error instanceof Error ? error.message : String(error);
      this.events.exit(1, msg, false);
    }
  }

  writeInput(data: string): void {
    if (this.closed) return;
    for (const ch of data) {
      if (ch === '\r' || ch === '\n') {
        const line = this.lineBuffer.trim();
        this.lineBuffer = '';
        this.events.output('\r\n');
        if (line) this.prompt(line);
      } else if (ch === '\x7f' || ch === '\b') {
        if (this.lineBuffer.length > 0) {
          this.lineBuffer = this.lineBuffer.slice(0, -1);
          this.events.output('\b \b');
        }
      } else if (ch === '\x03') {
        this.lineBuffer = '';
        this.events.output('^C\r\n');
      } else if (ch >= ' ') {
        this.lineBuffer += ch;
        this.events.output(ch);
      }
    }
  }

  prompt(text: string): void {
    const clean = text.replace(/\r\n?/g, '\n').trim();
    if (!clean || this.closed) return;
    if (this.busy || !this.agent) {
      this.pendingPrompts.push(clean);
      this.events.output(`\x1b[2m[Queued: ${clean.slice(0, 80)}]\x1b[0m\r\n`);
      return;
    }
    void this.runTurn(clean);
  }

  private async runTurn(clean: string): Promise<void> {
    if (!this.conn || !this.agent || this.closed) return;
    if (clean === '/new') {
      try {
        await openbotRequest(this.conn, 'POST', `/v1/agents/${encodeURIComponent(this.agent.id)}/context/clear`);
        this.events.output(`\x1b[33m[OpenBot]\x1b[0m Started a new chat for ${this.agent.name}.\r\n`);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.events.output(`\x1b[31m[OpenBot error]\x1b[0m ${toXterm(msg)}\r\n`);
      }
      this.drainQueue();
      return;
    }

    this.busy = true;
    this.events.prompted(clean);
    this.events.output(`\x1b[32m> \x1b[0m${toXterm(clean)}\r\n`);
    this.events.status('working');
    this.events.action('read');

    try {
      const receipt = await openbotRequest<{
        messageId: string;
        deliveries: Array<{ id: string; recipientAgentId: string; status: string }>;
      }>(this.conn, 'POST', `/v1/agents/${encodeURIComponent(this.agent.id)}/messages`, {
        text: clean,
        clientMessageId: `office-${randomUUID()}`,
      });
      const delivery = receipt.deliveries?.find((d) => d.recipientAgentId === this.agent!.id);
      if (!delivery) throw new Error('OpenBot did not queue the message.');
      await this.pollDelivery(delivery.id);
    } catch (error) {
      if (!this.closed) {
        const msg = error instanceof Error ? error.message : String(error);
        this.events.output(`\x1b[31m[OpenBot error]\x1b[0m ${toXterm(msg)}\r\n`);
        this.events.status('idle');
        this.events.action(undefined);
      }
    } finally {
      this.busy = false;
      this.drainQueue();
    }
  }

  private async pollDelivery(deliveryId: string): Promise<void> {
    if (!this.conn || !this.agent) return;
    const base = `/v1/agents/${encodeURIComponent(this.agent.id)}`;
    let warnedWait = false;

    while (!this.closed) {
      const delivery = await openbotRequest<{
        id: string;
        status: string;
        error?: string | null;
        answer?: string | null;
      }>(this.conn, 'GET', `${base}/deliveries/${encodeURIComponent(deliveryId)}`);

      if (ENDED_STATUSES.has(delivery.status)) {
        if (delivery.status === 'completed') {
          const answer = delivery.answer?.trim() || '(no response)';
          this.events.output(`\r\n${toXterm(answer)}\r\n\r\n`);
        } else {
          const detail = delivery.error ? `: ${delivery.error}` : '';
          this.events.output(`\r\n\x1b[31m[OpenBot: ${delivery.status}${toXterm(detail)}]\x1b[0m\r\n\r\n`);
          this.events.action('failing');
        }
        this.events.status('idle');
        if (delivery.status === 'completed') this.events.action(undefined);
        return;
      }

      if (delivery.status === 'running' || delivery.status === 'queued') {
        const pending = await openbotRequest<{
          prompts: unknown[];
          approvals: unknown[];
          browserTakeovers: unknown[];
        }>(this.conn, 'GET', `${base}/pending`).catch(() => null);
        const waiting = pending
          ? pending.prompts.length + pending.approvals.length + pending.browserTakeovers.length
          : 0;
        if (waiting > 0) {
          this.events.status('needs_input');
          this.events.action(undefined);
          if (!warnedWait) {
            warnedWait = true;
            this.events.output(`\x1b[33m[OpenBot]\x1b[0m ${this.agent.name} needs your input or approval in OpenBot.\r\n`);
          }
        } else {
          warnedWait = false;
          this.events.status('working');
          this.events.action(delivery.status === 'queued' ? 'read' : 'edit');
        }
      }

      await new Promise<void>((resolve) => {
        this.pollTimer = setTimeout(resolve, POLL_MS);
      });
    }
  }

  private drainQueue(): void {
    if (this.closed || this.busy) return;
    const next = this.pendingPrompts.shift();
    if (next) void this.runTurn(next);
  }

  close(): void {
    this.closed = true;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }
    this.pendingPrompts = [];
  }
}
