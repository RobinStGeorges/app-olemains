// Déroulement d'une manche de 60 secondes : logique pure, sans minuteur ni navigateur.
// Toutes les fonctions reçoivent l'heure en paramètre et renvoient un nouvel état.

import { normalizeText } from './text';

export const ROUND_MS = 60_000;
/** Délai minimal entre deux réponses (sécurité contre les doubles validations). */
export const MIN_ANSWER_GAP_MS = 500;

export type RoundPhase = 'ready' | 'playing' | 'paused' | 'finished';
export type AnswerResult = 'correct' | 'pass';

export interface Answered {
  question: string;
  result: AnswerResult;
}

export interface Round {
  phase: RoundPhase;
  deck: string[];
  index: number; // position de la question affichée
  correct: number;
  passed: number;
  answers: Answered[];
  durationMs: number;
  endsAt: number | null; // heure de fin (quand la manche est en cours)
  remainingMs: number; // temps restant (hors jeu : pause / prêt)
  lastAnswerAt: number;
}

export function questionId(text: string): string {
  return normalizeText(text);
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Paquet mélangé : les questions jamais vues d'abord, puis les autres. Aucune répétition dans le paquet. */
export function buildDeck(pool: readonly string[], seen: ReadonlySet<string>, rng: () => number = Math.random): string[] {
  const fresh = pool.filter((q) => !seen.has(questionId(q)));
  const old = pool.filter((q) => seen.has(questionId(q)));
  return [...shuffle(fresh, rng), ...shuffle(old, rng)];
}

/**
 * Met à jour la liste des questions déjà vues. Quand il reste trop peu de nouveautés,
 * on repart de zéro en ne gardant que celles de la partie qui vient de se terminer.
 */
export function updateSeen(seen: ReadonlySet<string>, shown: readonly string[], poolSize: number): Set<string> {
  const ids = shown.map(questionId);
  const merged = new Set([...seen, ...ids]);
  if (merged.size > poolSize - 25) return new Set(ids);
  return merged;
}

/** Prolonge un paquet épuisé : un bloc mélangé sans doublon, qui ne commence pas par la dernière carte vue. */
export function extendDeck(deck: readonly string[], rng: () => number = Math.random): string[] {
  const last = deck[deck.length - 1];
  const unique = [...new Set(deck)];
  if (unique.length === 1) return [...deck, ...unique];
  const block = shuffle(unique, rng).filter((q) => q !== last);
  block.push(last); // la carte qui vient d'être vue passe en dernier du nouveau bloc
  return [...deck, ...block];
}

export function newRound(deck: string[], durationMs: number = ROUND_MS): Round {
  if (deck.length === 0) throw new Error('Paquet vide.');
  return {
    phase: 'ready',
    deck: [...deck],
    index: 0,
    correct: 0,
    passed: 0,
    answers: [],
    durationMs,
    endsAt: null,
    remainingMs: durationMs,
    lastAnswerAt: -Infinity,
  };
}

export function currentQuestion(r: Round): string {
  return r.deck[r.index % r.deck.length];
}

/** Questions affichées jusqu'ici (réponses données + question en cours). */
export function shownQuestions(r: Round): string[] {
  const out = r.answers.map((a) => a.question);
  if (r.phase !== 'ready') out.push(currentQuestion(r));
  return out;
}

export function remainingMs(r: Round, now: number): number {
  if (r.phase === 'playing' && r.endsAt !== null) return Math.max(0, r.endsAt - now);
  return Math.max(0, r.remainingMs);
}

export function begin(r: Round, now: number): Round {
  if (r.phase !== 'ready') return r;
  return { ...r, phase: 'playing', endsAt: now + r.remainingMs };
}

/** Constate la fin du temps. À appeler régulièrement. */
export function tick(r: Round, now: number): Round {
  if (r.phase !== 'playing' || r.endsAt === null) return r;
  if (now < r.endsAt) return r;
  return { ...r, phase: 'finished', endsAt: null, remainingMs: 0 };
}

export function pause(r: Round, now: number): Round {
  if (r.phase !== 'playing' || r.endsAt === null) return r;
  const left = Math.max(0, r.endsAt - now);
  if (left === 0) return tick(r, now);
  return { ...r, phase: 'paused', endsAt: null, remainingMs: left };
}

export function resume(r: Round, now: number): Round {
  if (r.phase !== 'paused') return r;
  return { ...r, phase: 'playing', endsAt: now + r.remainingMs, lastAnswerAt: now };
}

/** Réponse du joueur : +1 point si trouvé, 0 si passé ; la question suivante s'affiche aussitôt. */
export function answer(r: Round, result: AnswerResult, now: number): Round {
  const ticked = tick(r, now);
  if (ticked.phase !== 'playing') return ticked;
  if (now - ticked.lastAnswerAt < MIN_ANSWER_GAP_MS) return ticked;

  const answered: Answered = { question: currentQuestion(ticked), result };
  let deck = ticked.deck;
  let index = ticked.index + 1;
  // Paquet épuisé (très improbable en 60 s) : on repart avec les mêmes questions mélangées.
  if (index >= deck.length) deck = extendDeck(deck);
  return {
    ...ticked,
    deck,
    index,
    correct: ticked.correct + (result === 'correct' ? 1 : 0),
    passed: ticked.passed + (result === 'pass' ? 1 : 0),
    answers: [...ticked.answers, answered],
    lastAnswerAt: now,
  };
}
