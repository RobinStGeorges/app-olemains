// @vitest-environment jsdom
// Parcours complet d'une manche dans l'interface, avec capteurs simulés et temps accéléré.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import Play from '../src/lib/Play.svelte';
import { DEFAULT_SETTINGS } from '../src/lib/settings';
import { findTheme } from '../src/lib/themes';

const G = 9.81;
const theme = findTheme('films')!;
let comp: ReturnType<typeof mount> | null = null;

const text = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const button = (label: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('button, a')).find((b) => (b.textContent ?? '').includes(label));
const score = () => Number(document.querySelector('.hud .score')?.textContent?.replace(/\D/g, ''));
const cardText = () => document.querySelector('.card')?.textContent ?? '';

/** Envoie une mesure d'accéléromètre correspondant à un écran incliné de `deg` degrés. */
function motion(deg: number) {
  const r = (deg * Math.PI) / 180;
  const ev = new Event('devicemotion') as Event & { accelerationIncludingGravity: object };
  ev.accelerationIncludingGravity = { x: 0, y: G * Math.cos(r), z: G * Math.sin(r) };
  window.dispatchEvent(ev);
}

/** Maintient une inclinaison pendant `ms` millisecondes (mesures à ~60 Hz). */
async function hold(deg: number, ms: number) {
  for (let t = 0; t < ms; t += 16) {
    motion(deg);
    await vi.advanceTimersByTimeAsync(16);
  }
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

async function click(el: HTMLElement | undefined, label: string) {
  if (!el) throw new Error(`Introuvable : ${label}\n${text()}`);
  el.click();
  await tick();
  await vi.advanceTimersByTimeAsync(0);
}

/** Lance la partie et traverse le compte à rebours de 3 s avec un téléphone immobile à `neutral`°. */
async function startAndCalibrate(neutral = 0, withSensors = true) {
  await click(button('Démarrer'), 'démarrer');
  expect(text()).toContain('Prépare-toi');
  if (withSensors) await hold(neutral, 3100);
  else await wait(3100);
  await tick();
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-11-12T20:00:00Z') });
  document.body.innerHTML = '';
  localStorage.clear();
  comp = mount(Play, { target: document.body, props: { theme, settings: { ...DEFAULT_SETTINGS } } });
});
afterEach(() => {
  if (comp) unmount(comp);
  comp = null;
  vi.useRealTimers();
});

describe('une manche dans l\'interface', () => {
  test('écran de départ : consigne, sens des inclinaisons, bouton Démarrer', async () => {
    await tick();
    expect(text()).toContain('Films');
    expect(text()).toContain('60 secondes');
    expect(text()).toContain('vers le haut');
    expect(button('Démarrer')).toBeTruthy();
  });

  test('calibrage 3-2-1 puis une question s\'affiche avec 60 s au chronomètre', async () => {
    await click(button('Démarrer'), 'démarrer');
    expect(document.querySelector('.big-count .n')?.textContent).toBe('3');
    await hold(0, 1100);
    expect(document.querySelector('.big-count .n')?.textContent).toBe('2');
    await hold(0, 2100);
    expect(document.querySelector('.stage .card')).toBeTruthy();
    expect(cardText().length).toBeGreaterThan(0);
    expect(theme.questions).toContain(cardText());
    expect(document.querySelector('.hud .time')?.textContent).toBe('60');
    expect(score()).toBe(0);
  });

  test('inclinaison vers le haut : +1 point et nouvelle question ; vers le bas : passer sans point', async () => {
    await startAndCalibrate();
    const q1 = cardText();

    await hold(50, 300); // haut
    expect(score()).toBe(1);
    const q2 = cardText();
    expect(q2).not.toBe(q1);
    expect(document.querySelector('.flash.correct')).toBeTruthy();

    await hold(0, 1200); // retour au neutre (réarmement)
    await hold(-50, 300); // bas
    expect(score()).toBe(1);
    expect(cardText()).not.toBe(q2);
  });

  test('pas de double validation : rester incliné ne compte qu\'un point', async () => {
    await startAndCalibrate();
    await hold(55, 3000);
    expect(score()).toBe(1);
  });

  test('le chronomètre décompte puis la manche se termine à 60 s avec le récapitulatif', async () => {
    await startAndCalibrate();
    await hold(50, 300);
    await hold(0, 1200);
    await hold(-50, 300);
    await hold(0, 1200);
    await hold(50, 300);
    expect(score()).toBe(2);

    await wait(65_000);
    await tick();
    expect(text()).toContain('Temps écoulé');
    expect(document.querySelector('.final .score')?.textContent).toBe('2');
    expect(text()).toContain('2 bonnes réponses');
    expect(text()).toContain('1 passée');
    expect(button('Rejouer')).toBeTruthy();
    expect(button('Choisir un autre thème')).toBeTruthy();
    // plus aucune réaction aux capteurs une fois terminé
    await hold(60, 500);
    expect(document.querySelector('.final .score')?.textContent).toBe('2');
  });

  test('pause : le temps est figé, la reprise recalibre puis continue', async () => {
    await startAndCalibrate();
    await hold(0, 10_000);
    const before = Number(document.querySelector('.hud .time')?.textContent);
    expect(before).toBeLessThanOrEqual(50);

    await click(button('⏸'), 'pause');
    expect(text()).toContain('Pause');
    await wait(30_000);
    await click(button('Reprendre'), 'reprendre');
    expect(text()).toContain('On reprend');
    await hold(0, 3100);
    const after = Number(document.querySelector('.hud .time')?.textContent);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(1); // les 30 s de pause n'ont pas été décomptées
    // pendant la pause, une inclinaison ne comptait pas
    expect(score()).toBe(0);
  });

  test('rejouer : nouvelle manche, nouvelles questions (peu de répétitions avec la manche précédente)', async () => {
    await startAndCalibrate();
    const shown1: string[] = [cardText()];
    for (let i = 0; i < 4; i++) {
      await hold(50, 300);
      shown1.push(cardText());
      await hold(0, 1200);
    }
    await wait(65_000);
    await click(button('Rejouer'), 'rejouer');
    await hold(0, 3100);
    const first2 = cardText();
    expect(shown1).not.toContain(first2); // les cartes déjà vues passent en dernier
  });

  test('sans capteurs : message et boutons à l\'écran, la partie reste jouable', async () => {
    await startAndCalibrate(0, false);
    expect(text()).toContain('Capteurs de mouvement indisponibles');
    expect(score()).toBe(0);
    await click(button('Trouvé'), 'trouvé');
    expect(score()).toBe(1);
    await wait(700);
    await click(button('Passer'), 'passer');
    expect(score()).toBe(1);
    // deux clics quasi simultanés : un seul compte
    await wait(700);
    await click(button('Trouvé'), 'trouvé 1');
    await click(button('Trouvé'), 'trouvé 2');
    expect(score()).toBe(2);
  });

  test('réglage « inverser » : haut = passer, bas = trouvé', async () => {
    unmount(comp!);
    document.body.innerHTML = '';
    comp = mount(Play, { target: document.body, props: { theme, settings: { ...DEFAULT_SETTINGS, invert: true } } });
    await tick();
    expect(text()).toContain('vers le bas');
    await startAndCalibrate();
    await hold(50, 300);
    expect(score()).toBe(0);
    await hold(0, 1200);
    await hold(-50, 300);
    expect(score()).toBe(1);
  });

  test('une position de départ inclinée (neutre à 20°) est bien calibrée', async () => {
    await startAndCalibrate(20);
    await hold(30, 1500); // +10° seulement : rien
    expect(score()).toBe(0);
    await hold(58, 300); // +38° par rapport au neutre
    expect(score()).toBe(1);
  });

  test('les cartes affichées sont mémorisées pour la prochaine partie', async () => {
    await startAndCalibrate();
    await hold(50, 300);
    await wait(65_000);
    const seen = JSON.parse(localStorage.getItem('olemains.vues.films') ?? '[]');
    expect(seen.length).toBeGreaterThanOrEqual(2);
  });
});
