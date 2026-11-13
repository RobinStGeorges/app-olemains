import { describe, expect, test } from 'vitest';
import { MIN_QUESTIONS, THEMES, findTheme, loadThemes, parseTheme } from '../src/lib/themes';
import { normalizeText } from '../src/lib/text';
import { DEFAULT_SETTINGS, parseSettings, tiltOptions } from '../src/lib/settings';
import { parseHash } from '../src/lib/nav';

describe('contenu fourni', () => {
  test('les quatre thèmes prévus sont présents, dans l\'ordre', () => {
    expect(THEMES.map((t) => t.id)).toEqual(['films', 'musique', 'mime', 'annees-2000']);
  });
  test('chaque thème est riche (au moins 120 cartes)', () => {
    for (const t of THEMES) expect(t.questions.length, t.id).toBeGreaterThanOrEqual(120);
  });
  test('aucun doublon dans un thème, même en ignorant casse et accents', () => {
    for (const t of THEMES) {
      const keys = t.questions.map(normalizeText);
      expect(new Set(keys).size, t.id).toBe(keys.length);
    }
  });
  test('cartes courtes et sans espace parasite', () => {
    for (const t of THEMES) {
      for (const q of t.questions) {
        expect(q.length, q).toBeLessThanOrEqual(60);
        expect(q, q).toBe(q.trim());
        expect(q.includes('  '), q).toBe(false);
      }
    }
  });
  test('métadonnées complètes (emoji, couleur, consigne)', () => {
    for (const t of THEMES) {
      expect(t.couleur).toMatch(/^#[0-9a-f]{6}$/i);
      expect(t.emoji.length).toBeGreaterThan(0);
      expect(t.consigne.length).toBeGreaterThan(10);
    }
  });
  test('findTheme', () => {
    expect(findTheme('mime')?.nom).toBe('Mime');
    expect(findTheme('inconnu')).toBeUndefined();
  });
});

describe('ajout facile de thèmes', () => {
  const base = { id: 'sport', nom: 'Sport', couleur: '#112233', questions: Array.from({ length: MIN_QUESTIONS }, (_, i) => `Question ${i}`) };
  test('un fichier valide est accepté avec des valeurs par défaut', () => {
    const t = parseTheme(base);
    expect(t).toMatchObject({ id: 'sport', emoji: '🎲', ordre: 100 });
  });
  test('le format { texte } est accepté pour de futures évolutions', () => {
    const t = parseTheme({ ...base, questions: base.questions.map((q) => ({ texte: q })) });
    expect(t.questions).toHaveLength(MIN_QUESTIONS);
  });
  test.each([
    [{ ...base, id: 'Sport Extra' }, /identifiant/],
    [{ ...base, nom: '' }, /nom manquant/],
    [{ ...base, couleur: 'rouge' }, /couleur/],
    [{ ...base, questions: undefined }, /questions manquante/],
    [{ ...base, questions: ['x'] }, /minimum/],
    [{ ...base, questions: [...base.questions, ''] }, /vide/],
    [{ ...base, questions: [...base.questions, 'x'.repeat(80)] }, /trop longue/],
  ])('fichier invalide refusé : %#', (raw, message) => {
    expect(() => parseTheme(raw)).toThrow(message);
  });
  test('les doublons exacts sont ignorés', () => {
    const t = parseTheme({ ...base, questions: [...base.questions, 'question 0', ' Question 1 '] });
    expect(t.questions).toHaveLength(MIN_QUESTIONS);
  });
  test('un thème invalide est ignoré sans casser les autres, et signalé', () => {
    const warnings: string[] = [];
    const themes = loadThemes(
      { 'a/ok.json': { ...base, ordre: 2 }, 'a/ko.json': { ...base, id: 'X Y' }, 'a/first.json': { ...base, id: 'premier', ordre: 1 } },
      (m) => warnings.push(m),
    );
    expect(themes.map((t) => t.id)).toEqual(['premier', 'sport']);
    expect(warnings).toHaveLength(1);
  });
  test('deux thèmes avec le même identifiant : le second est refusé', () => {
    const warnings: string[] = [];
    const themes = loadThemes({ 'a.json': base, 'b.json': base }, (m) => warnings.push(m));
    expect(themes).toHaveLength(1);
    expect(warnings[0]).toMatch(/double/);
  });
});

describe('réglages et navigation', () => {
  test('valeurs par défaut et lecture tolérante', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ invert: true, sensitivity: 'ferme', vibration: false, buttons: true })).toEqual({
      invert: true, sensitivity: 'ferme', vibration: false, buttons: true,
    });
    expect(parseSettings({ sensitivity: 'n\'importe quoi' }).sensitivity).toBe('normale');
  });
  test('sensibilité → seuil en degrés', () => {
    expect(tiltOptions({ ...DEFAULT_SETTINGS, sensitivity: 'douce' }).triggerDeg).toBe(25);
    expect(tiltOptions(DEFAULT_SETTINGS).triggerDeg).toBe(32);
    expect(tiltOptions({ ...DEFAULT_SETTINGS, sensitivity: 'ferme', invert: true })).toMatchObject({ triggerDeg: 40, invert: true });
  });
  test('routes', () => {
    expect(parseHash('')).toEqual({ name: 'home' });
    expect(parseHash('#/jouer/films')).toEqual({ name: 'play', themeId: 'films' });
    expect(parseHash('#/jouer/annees-2000')).toEqual({ name: 'play', themeId: 'annees-2000' });
    expect(parseHash('#/jouer/../x')).toEqual({ name: 'home' });
    expect(parseHash('#/test')).toEqual({ name: 'test' });
    expect(parseHash('#/reglages')).toEqual({ name: 'settings' });
  });
});
