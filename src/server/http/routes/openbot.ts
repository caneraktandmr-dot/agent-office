// OpenBot routines from the office: list an agent's routines, and run one now (see ../../openbot.ts).
import { listOpenBotRoutines, runOpenBotRoutine, validRoutineTarget } from '../../openbot.js';
import { readBody, sameOrigin, send } from '../util.js';
import type { Route } from '../router.js';

export const openbotRoutes = {
  /** GET /api/openbot/routines — every OpenBot agent and its routines. */
  routines: {
    method: 'GET',
    path: '/api/openbot/routines',
    auth: 'session',
    async handle(_ctx, { res }) {
      try {
        const agents = await listOpenBotRoutines();
        return send(res, 200, { agents: agents.map(({ agent, routines }) => ({ id: agent.id, name: agent.name, routines })) });
      } catch (err) {
        return send(res, 502, { error: err instanceof Error ? err.message : 'Could not reach OpenBot' });
      }
    },
  },
  /** POST /api/openbot/routines/run {agentId, routineId, payload?} — run one routine now. */
  runRoutine: {
    method: 'POST',
    path: '/api/openbot/routines/run',
    auth: 'session',
    async handle(ctx, { req, res }) {
      if (!sameOrigin(req, ctx.cfg)) return send(res, 403, { error: 'Forbidden' });
      let body: { agentId?: unknown; routineId?: unknown; payload?: unknown };
      try {
        body = JSON.parse(await readBody(req, 16 * 1024));
      } catch {
        return send(res, 400, { error: 'Bad request' });
      }
      const target = validRoutineTarget(body.agentId, body.routineId);
      if (typeof target === 'string') return send(res, 400, { error: target });
      try {
        await runOpenBotRoutine(target.agentId, target.routineId, body.payload);
        return send(res, 200, { ok: true });
      } catch (err) {
        return send(res, 502, { error: err instanceof Error ? err.message : 'OpenBot refused to run that routine' });
      }
    },
  },
} satisfies Record<string, Route>;
