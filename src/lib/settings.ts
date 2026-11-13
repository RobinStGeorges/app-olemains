import type { TiltOptions } from './tilt';
import { DEFAULT_TILT } from './tilt';

export type Sensitivity = 'douce' | 'normale' | 'ferme';

export interface Settings {
  invert: boolean; // inverser haut / bas
  sensitivity: Sensitivity;
  vibration: boolean;
  buttons: boolean; // boutons à l'écran (en plus des capteurs)
}

export const DEFAULT_SETTINGS: Settings = { invert: false, sensitivity: 'normale', vibration: true, buttons: false };

const DEGREES: Record<Sensitivity, number> = { douce: 25, normale: 32, ferme: 40 };

export function parseSettings(raw: unknown): Settings {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    invert: r.invert === true,
    sensitivity: r.sensitivity === 'douce' || r.sensitivity === 'ferme' ? r.sensitivity : 'normale',
    vibration: r.vibration !== false,
    buttons: r.buttons === true,
  };
}

export function tiltOptions(s: Settings): Partial<TiltOptions> {
  return { ...DEFAULT_TILT, triggerDeg: DEGREES[s.sensitivity], invert: s.invert };
}

const KEY = 'olemains.reglages';
const SEEN_KEY = (themeId: string) => `olemains.vues.${themeId}`;

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}
export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignoré */
  }
}

export function loadSeen(themeId: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY(themeId)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
export function saveSeen(themeId: string, seen: ReadonlySet<string>): void {
  try {
    localStorage.setItem(SEEN_KEY(themeId), JSON.stringify([...seen]));
  } catch {
    /* ignoré */
  }
}
