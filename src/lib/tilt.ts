// Détection de l'inclinaison du téléphone : logique pure (aucun accès au navigateur).
//
// Principe : l'accéléromètre mesure la gravité. La composante le long de la normale de
// l'écran (axe z) indique si l'écran regarde le plafond (angle > 0) ou le sol (angle < 0),
// quelle que soit l'orientation (portrait ou paysage) du téléphone.
// Front du joueur = écran à la verticale = angle proche de 0 (la calibration mesure
// l'angle neutre réel de chaque joueur).

export type Gesture = 'up' | 'down';

export interface TiltOptions {
  triggerDeg: number; // inclinaison (par rapport au neutre) qui déclenche l'action
  rearmDeg: number; // il faut revenir sous cet écart pour pouvoir déclencher à nouveau
  minGapMs: number; // délai minimal entre deux actions
  invert: boolean; // inverse haut / bas
  smoothing: number; // 0..1 : poids de la nouvelle mesure dans le lissage
}

export const DEFAULT_TILT: TiltOptions = {
  triggerDeg: 32,
  rearmDeg: 14,
  minGapMs: 900,
  invert: false,
  smoothing: 0.4,
};

const G = 9.81;

/** Angle d'inclinaison en degrés : +90 = écran vers le plafond, −90 = vers le sol. null = mesure inexploitable. */
export function tiltAngle(ax: number, ay: number, az: number): number | null {
  const norm = Math.hypot(ax, ay, az);
  // Secousse brutale ou chute libre : la mesure ne représente pas la gravité, on l'ignore.
  if (!Number.isFinite(norm) || norm < G * 0.6 || norm > G * 1.5) return null;
  const ratio = Math.max(-1, Math.min(1, az / norm));
  return (Math.asin(ratio) * 180) / Math.PI;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export class TiltDetector {
  opts: TiltOptions;
  neutral = 0;
  calibrated = false;
  /** Dernier angle lissé (pour l'affichage). */
  angle: number | null = null;

  private armed = true;
  private lastFireAt = -Infinity;
  private collecting: number[] | null = null;

  constructor(opts: Partial<TiltOptions> = {}) {
    this.opts = { ...DEFAULT_TILT, ...opts };
  }

  /** Écart par rapport à la position neutre, orienté « haut = positif » (selon l'option d'inversion). */
  get delta(): number {
    if (this.angle === null) return 0;
    const d = this.angle - this.neutral;
    return this.opts.invert ? -d : d;
  }

  startCalibration(): void {
    this.collecting = [];
  }

  /** Termine la calibration. Renvoie false si aucune mesure n'a été reçue (capteurs absents). */
  endCalibration(): boolean {
    const samples = this.collecting ?? [];
    this.collecting = null;
    if (samples.length < 5) return false;
    this.neutral = median(samples);
    this.calibrated = true;
    this.armed = false; // il faudra d'abord être stable près du neutre
    this.lastFireAt = -Infinity;
    return true;
  }

  /** Définit directement le neutre (utilisé par l'écran de test). */
  setNeutral(angle: number): void {
    this.neutral = angle;
    this.calibrated = true;
    this.armed = false;
  }

  /** Reçoit une mesure ; renvoie un geste ('up' / 'down') quand il est déclenché. */
  feed(ax: number, ay: number, az: number, t: number): Gesture | null {
    const raw = tiltAngle(ax, ay, az);
    if (raw === null) return null;

    this.angle = this.angle === null ? raw : this.angle + (raw - this.angle) * this.opts.smoothing;
    if (this.collecting) this.collecting.push(raw);
    if (!this.calibrated) return null;

    const d = this.delta;
    if (!this.armed) {
      // Réarmement : retour près du neutre ET délai écoulé (évite les doubles validations).
      if (Math.abs(d) <= this.opts.rearmDeg && t - this.lastFireAt >= this.opts.minGapMs) this.armed = true;
      return null;
    }
    if (d >= this.opts.triggerDeg) return this.fire('up', t);
    if (d <= -this.opts.triggerDeg) return this.fire('down', t);
    return null;
  }

  private fire(g: Gesture, t: number): Gesture {
    this.armed = false;
    this.lastFireAt = t;
    return g;
  }

  /** Réinitialise l'état de déclenchement (ex. à la reprise après une pause). */
  rearm(): void {
    this.armed = false;
    this.lastFireAt = -Infinity;
  }
}
