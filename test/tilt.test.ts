import { describe, expect, test } from 'vitest';
import { TiltDetector, tiltAngle, type Gesture } from '../src/lib/tilt';

const G = 9.81;
/** Mesure correspondant à un écran incliné de `deg` degrés (0 = vertical, + = vers le plafond). */
const at = (deg: number): [number, number, number] => {
  const r = (deg * Math.PI) / 180;
  return [0, G * Math.cos(r), G * Math.sin(r)];
};

/** Rejoue une séquence d'angles à 60 Hz et renvoie les gestes détectés avec leur instant. */
function play(d: TiltDetector, angles: number[], startT = 0, stepMs = 16): Array<[Gesture, number]> {
  const out: Array<[Gesture, number]> = [];
  angles.forEach((a, i) => {
    const t = startT + i * stepMs;
    const g = d.feed(...at(a), t);
    if (g) out.push([g, t]);
  });
  return out;
}
const hold = (deg: number, n: number) => Array(n).fill(deg);
const ramp = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n);

function calibrated(neutralDeg = 0, opts = {}): TiltDetector {
  const d = new TiltDetector({ smoothing: 1, ...opts }); // sans lissage : plus lisible
  d.startCalibration();
  for (let i = 0; i < 30; i++) d.feed(...at(neutralDeg), i * 16);
  expect(d.endCalibration()).toBe(true);
  // quelques mesures stables pour réarmer
  for (let i = 0; i < 80; i++) d.feed(...at(neutralDeg), 1000 + i * 16);
  return d;
}

describe('angle d\'inclinaison', () => {
  test('écran vertical = 0°, vers le plafond = +90°, vers le sol = −90°', () => {
    expect(tiltAngle(0, G, 0)).toBeCloseTo(0, 5);
    expect(tiltAngle(0, 0, G)).toBeCloseTo(90, 5);
    expect(tiltAngle(0, 0, -G)).toBeCloseTo(-90, 5);
    expect(tiltAngle(0, G * Math.cos(Math.PI / 6), G * Math.sin(Math.PI / 6))).toBeCloseTo(30, 5);
  });
  test('indépendant de l\'orientation portrait / paysage', () => {
    expect(tiltAngle(G, 0, 0)).toBeCloseTo(0, 5); // paysage : gravité le long de x
    expect(tiltAngle(G * Math.cos(1), 0, G * Math.sin(1))).toBeCloseTo((1 * 180) / Math.PI, 5);
  });
  test('mesures aberrantes ignorées (secousse, chute libre, valeurs invalides)', () => {
    expect(tiltAngle(30, 30, 30)).toBeNull();
    expect(tiltAngle(0, 0, 0)).toBeNull();
    expect(tiltAngle(NaN, 0, G)).toBeNull();
  });
});

describe('détection des gestes', () => {
  test('inclinaison vers le haut : un seul geste « up »', () => {
    const d = calibrated();
    const g = play(d, [...ramp(0, 50, 20), ...hold(50, 30)], 2000);
    expect(g.map((x) => x[0])).toEqual(['up']);
  });
  test('inclinaison vers le bas : un seul geste « down »', () => {
    const d = calibrated();
    const g = play(d, [...ramp(0, -50, 20), ...hold(-50, 30)], 2000);
    expect(g.map((x) => x[0])).toEqual(['down']);
  });
  test('en dessous du seuil : rien', () => {
    const d = calibrated();
    expect(play(d, [...ramp(0, 25, 20), ...hold(25, 30), ...ramp(25, -25, 30)], 2000)).toEqual([]);
  });
  test('pas de double validation : rester incliné ne redéclenche pas', () => {
    const d = calibrated();
    expect(play(d, hold(60, 300), 2000)).toHaveLength(1);
  });
  test('il faut revenir près du neutre avant une nouvelle action', () => {
    const d = calibrated();
    // haut, puis presque neutre mais pas assez (20°) : toujours rien, puis retour complet, puis bas
    const seq = [...hold(50, 10), ...hold(20, 100), ...hold(50, 10)];
    expect(play(d, seq, 2000).map((x) => x[0])).toEqual(['up']);
    const seq2 = [...hold(0, 100), ...hold(-50, 10)];
    expect(play(d, seq2, 6000).map((x) => x[0])).toEqual(['down']);
  });
  test('délai minimal entre deux actions respecté', () => {
    const d = calibrated(0, { minGapMs: 900 });
    // haut à t=2000, retour neutre rapide (100 ms), re-haut : bloqué car < 900 ms
    const a = play(d, [...hold(50, 2), ...hold(0, 5), ...hold(50, 4)], 2000, 16);
    expect(a).toHaveLength(1);
    // une fois le délai passé et neutre retrouvé, ça refonctionne
    const b = play(d, [...hold(0, 80), ...hold(50, 3)], 4000, 16);
    expect(b.map((x) => x[0])).toEqual(['up']);
  });
  test('la calibration tient compte de la position réelle du joueur (neutre à 20°)', () => {
    const d = calibrated(20);
    // 20° n'est plus une inclinaison : c'est le neutre
    expect(play(d, hold(20, 50), 2000)).toEqual([]);
    // +32° d'écart = 52° absolus
    expect(play(d, hold(45, 30), 3000)).toEqual([]);
    expect(play(d, hold(56, 30), 4000).map((x) => x[0])).toEqual(['up']);
  });
  test('option « inverser haut / bas »', () => {
    const d = calibrated(0, { invert: true });
    expect(play(d, hold(50, 30), 2000).map((x) => x[0])).toEqual(['down']);
    const e = calibrated(0, { invert: true });
    expect(play(e, hold(-50, 30), 2000).map((x) => x[0])).toEqual(['up']);
  });
  test('sensibilité : un seuil plus bas déclenche plus tôt', () => {
    const douce = calibrated(0, { triggerDeg: 25 });
    expect(play(douce, hold(28, 30), 2000)).toHaveLength(1);
    const ferme = calibrated(0, { triggerDeg: 40 });
    expect(play(ferme, hold(28, 30), 2000)).toHaveLength(0);
  });
  test('une secousse brutale (mesure aberrante) ne déclenche rien', () => {
    const d = calibrated();
    const out: Gesture[] = [];
    for (let i = 0; i < 20; i++) {
      const g = d.feed(40, -35, 30, 2000 + i * 16);
      if (g) out.push(g);
    }
    expect(out).toEqual([]);
  });
  test('pas de geste tant que non calibré', () => {
    const d = new TiltDetector({ smoothing: 1 });
    expect(play(d, hold(60, 30))).toEqual([]);
  });
  test('après la calibration, le détecteur attend la stabilité avant d\'agir', () => {
    const d = new TiltDetector({ smoothing: 1 });
    d.startCalibration();
    for (let i = 0; i < 10; i++) d.feed(...at(0), i * 16);
    d.endCalibration();
    // incliné immédiatement après calibration : ignoré tant qu'on n'est pas repassé par le neutre
    expect(play(d, hold(50, 20), 500)).toEqual([]);
    expect(play(d, [...hold(0, 80), ...hold(50, 5)], 2000).map((x) => x[0])).toEqual(['up']);
  });
  test('calibration impossible sans mesures (capteurs absents)', () => {
    const d = new TiltDetector();
    d.startCalibration();
    expect(d.endCalibration()).toBe(false);
    expect(d.calibrated).toBe(false);
  });
  test('la calibration est robuste à une mesure parasite (médiane)', () => {
    const d = new TiltDetector({ smoothing: 1 });
    d.startCalibration();
    [0, 1, 0, -1, 0, 70, 0, 1, 0].forEach((a, i) => d.feed(...at(a), i * 16));
    d.endCalibration();
    expect(Math.abs(d.neutral)).toBeLessThan(2);
  });
  test('le lissage atténue un pic isolé', () => {
    const d = new TiltDetector({ smoothing: 0.4 });
    d.startCalibration();
    for (let i = 0; i < 20; i++) d.feed(...at(0), i * 16);
    d.endCalibration();
    for (let i = 0; i < 80; i++) d.feed(...at(0), 1000 + i * 16);
    // un seul échantillon à 40° (< seuil après lissage 0.4 × 40 = 16°)
    expect(d.feed(...at(40), 3000)).toBeNull();
  });
});
