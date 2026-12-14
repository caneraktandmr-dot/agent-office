// OpenBot: runs through the local OpenBot desktop app's automation API (see ../openbot.ts).
import type { ProviderAdapter } from './types.js';

export const openbot: ProviderAdapter = {
  id: 'openbot',
  launch: ({ args }) => ({ args }),
  transport: 'acp',
};
