// Accès aux capacités du téléphone (capteurs, vibration, plein écran, écran allumé).
// Tout est optionnel : si une capacité manque, le jeu continue sans.

export interface MotionSample {
  ax: number;
  ay: number;
  az: number;
  t: number;
}

/** Sur certains appareils (iOS) une autorisation est demandée ; sur Android Chrome, rien à faire. */
export async function requestMotionPermission(): Promise<boolean> {
  const DME = (window as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  if (DME && typeof DME.requestPermission === 'function') {
    try {
      return (await DME.requestPermission()) === 'granted';
    } catch {
      return false;
    }
  }
  return true;
}

/** Écoute l'accéléromètre (gravité incluse). Les mesures vides (ordinateur) sont ignorées. */
export function listenMotion(onSample: (s: MotionSample) => void): () => void {
  const handler = (e: Event) => {
    const a = (e as DeviceMotionEvent).accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    onSample({ ax: a.x, ay: a.y, az: a.z, t: Date.now() });
  };
  window.addEventListener('devicemotion', handler);
  return () => window.removeEventListener('devicemotion', handler);
}

export function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
  } catch {
    /* ignoré */
  }
}

let wakeLock: { release: () => Promise<void> } | null = null;

/** Plein écran + paysage + écran qui reste allumé (à appeler depuis un appui de l'utilisateur). */
export async function enterImmersive(): Promise<void> {
  try {
    if (document.fullscreenElement == null && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
  } catch {
    /* refusé : on joue quand même */
  }
  try {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.('landscape');
  } catch {
    /* non pris en charge */
  }
  try {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
  } catch {
    wakeLock = null;
  }
}

export async function exitImmersive(): Promise<void> {
  try {
    await wakeLock?.release();
  } catch {
    /* ignoré */
  }
  wakeLock = null;
  try {
    screen.orientation?.unlock?.();
  } catch {
    /* ignoré */
  }
  try {
    if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
  } catch {
    /* ignoré */
  }
}
