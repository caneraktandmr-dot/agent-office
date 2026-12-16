// Graphics/render settings (client-side), applied to the renderer/scene.
export type GraphicsSettings = {
  shadows: boolean;
  exposure: number; // tone mapping exposure
  shadowMapSize: 1024 | 2048 | 4096;
};

const KEY = 'agent-office.graphics';
const DEFAULTS: GraphicsSettings = { shadows: true, exposure: 1.1, shadowMapSize: 2048 };

export function loadGraphics(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    return {
      shadows: typeof parsed.shadows === 'boolean' ? parsed.shadows : DEFAULTS.shadows,
      exposure: typeof parsed.exposure === 'number' ? Math.min(1.8, Math.max(0.6, parsed.exposure)) : DEFAULTS.exposure,
      shadowMapSize: parsed.shadowMapSize === 1024 || parsed.shadowMapSize === 4096 ? parsed.shadowMapSize : DEFAULTS.shadowMapSize,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveGraphics(g: GraphicsSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(g));
  } catch {
    /* ignore */
  }
}

declare module '../store' {
  interface Topics {
    graphics: null;
  }
  interface Store {
    graphics: GraphicsSettings;
  }
}

import type { Slice } from '../store';

export const graphics: Slice = {
  init(s) {
    s.graphics = loadGraphics();
  },
};
