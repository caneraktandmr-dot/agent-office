import './routines.css';
import { h, openModal, toast } from '../../ui/dom';

interface RoutineRow {
  id: string;
  name: string;
  active?: boolean;
}
interface AgentRoutines {
  id: string;
  name: string;
  routines: RoutineRow[];
}

async function apiError(res: Response): Promise<string> {
  try {
    return ((await res.json()) as { error?: string }).error ?? `The office answered ${res.status}`;
  } catch {
    return `The office answered ${res.status}`;
  }
}

/** Run one of an agent's routines now, with whatever the payload box holds. */
async function runRoutine(agent: AgentRoutines, routine: RoutineRow, payload: string, btn: HTMLButtonElement) {
  btn.disabled = true;
  try {
    const res = await fetch('/api/openbot/routines/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ agentId: agent.id, routineId: routine.id, ...(payload.trim() ? { payload: payload.trim() } : {}) }),
    });
    if (!res.ok) throw new Error(await apiError(res));
    toast(`▶ ${agent.name} is running “${routine.name}” now`);
  } catch (err) {
    toast(err instanceof Error ? err.message : 'OpenBot would not run that routine', 'warn');
  } finally {
    btn.disabled = false;
  }
}

/** OpenBot routines: each agent's routines, and running one without leaving the floor. */
export function openRoutines() {
  const close = h('button.btn.close', { 'aria-label': 'Close' }, '✕');
  const list = h('div.routines-list', {}, h('span.spinner'));
  const payload = h('textarea', { rows: 2, placeholder: 'Optional: something the run starts with…', 'aria-label': 'Payload' }) as HTMLTextAreaElement;
  const el = h(
    'div.modal.routines',
    { role: 'dialog', 'aria-label': 'OpenBot routines' },
    h('header', {}, h('h2', {}, '🔁 OpenBot routines'), close),
    h(
      'div.body',
      {},
      list,
      h('label', { style: 'margin-top:14px' }, 'Payload (optional)'),
      payload,
      h('p.setting-note', {}, 'Running a routine starts that OpenBot agent on it right away, payload and all — the same as pressing run in OpenBot.'),
    ),
  );
  const modal = openModal(el, { doing: '🔁 in OpenBot routines' });
  close.addEventListener('click', () => modal.close());

  const render = (agents: AgentRoutines[]) => {
    const withRoutines = agents.filter((a) => a.routines.length);
    if (!withRoutines.length) {
      list.replaceChildren(h('p.routines-empty', {}, 'No OpenBot agent here has a routine. Make one in OpenBot, and it shows up here.'));
      return;
    }
    list.replaceChildren(
      ...withRoutines.flatMap((agent) => [
        h('h3.routines-agent', {}, agent.name),
        ...agent.routines.map((routine) => {
          const run = h('button.btn', { type: 'button' }, '▶ Run') as HTMLButtonElement;
          run.addEventListener('click', () => void runRoutine(agent, routine, payload.value, run));
          return h(
            'div.routines-row',
            {},
            h('div.svc-main', {}, h('div.svc-title', {}, routine.name), h('div.svc-meta', {}, routine.active === false ? 'Paused in OpenBot' : 'On its schedule')),
            run,
          );
        }),
      ]),
    );
  };

  void (async () => {
    try {
      const res = await fetch('/api/openbot/routines');
      if (!res.ok) throw new Error(await apiError(res));
      render(((await res.json()) as { agents: AgentRoutines[] }).agents ?? []);
    } catch (err) {
      list.replaceChildren(h('p.routines-empty', {}, `⚠️ ${err instanceof Error ? err.message : 'Could not reach OpenBot'} — is OpenBot running with Local scripts on?`));
    }
  })();
}
