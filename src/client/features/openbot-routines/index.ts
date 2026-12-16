/** OpenBot routines from the office: list an agent's routines and run one now (see ui.ts, server/openbot.ts). */
import { openRoutines } from './ui';

export function installOpenBotRoutines() {
  return { showRoutines: () => openRoutines() };
}
