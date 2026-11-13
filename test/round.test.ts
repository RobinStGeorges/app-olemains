import { describe, expect, test } from 'vitest';
import {
  MIN_ANSWER_GAP_MS, ROUND_MS, answer, begin, buildDeck, currentQuestion, newRound, pause, questionId,
  remainingMs, resume, shownQuestions, shuffle, tick, updateSeen, type Round,
} from '../src/lib/round';

function seeded(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DECK = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const started = (t = 0): Round => begin(newRound(DECK), t);

describe('une manche de 60 secondes', () => {
  test('démarre avec 60 s, score 0, première question', () => {
    const r = started(1000);
    expect(r.phase).toBe('playing');
    expect(remainingMs(r, 1000)).toBe(ROUND_MS);
    expect([r.correct, r.passed]).toEqual([0, 0]);
    expect(currentQuestion(r)).toBe('A');
  });
  test('trouvé : +1 point et nouvelle question immédiate', () => {
    const r = answer(started(0), 'correct', 2000);
    expect([r.correct, r.passed, currentQuestion(r)]).toEqual([1, 0, 'B']);
  });
  test('passé : aucun point, question suivante', () => {
    const r = answer(started(0), 'pass', 2000);
    expect([r.correct, r.passed, currentQuestion(r)]).toEqual([0, 1, 'B']);
  });
  test('le journal des réponses est conservé dans l\'ordre', () => {
    let r = started(0);
    r = answer(r, 'correct', 1000);
    r = answer(r, 'pass', 2000);
    r = answer(r, 'correct', 3000);
    expect(r.answers).toEqual([
      { question: 'A', result: 'correct' },
      { question: 'B', result: 'pass' },
      { question: 'C', result: 'correct' },
    ]);
    expect(shownQuestions(r)).toEqual(['A', 'B', 'C', 'D']);
  });
  test('la manche se termine à 60 s précises', () => {
    let r = started(0);
    expect(tick(r, 59_999).phase).toBe('playing');
    r = tick(r, 60_000);
    expect(r.phase).toBe('finished');
    expect(remainingMs(r, 70_000)).toBe(0);
  });
  test('aucune réponse acceptée après la fin du temps', () => {
    const r = answer(started(0), 'correct', 61_000);
    expect(r.phase).toBe('finished');
    expect(r.correct).toBe(0);
  });
  test('anti double validation : deux réponses trop rapprochées = une seule', () => {
    let r = answer(started(0), 'correct', 2000);
    r = answer(r, 'correct', 2000 + MIN_ANSWER_GAP_MS - 1);
    expect(r.correct).toBe(1);
    r = answer(r, 'correct', 2000 + MIN_ANSWER_GAP_MS);
    expect(r.correct).toBe(2);
  });
  test('réponse ignorée avant le début ou en pause', () => {
    expect(answer(newRound(DECK), 'correct', 5000).correct).toBe(0);
    const p = pause(started(0), 10_000);
    expect(answer(p, 'correct', 20_000).correct).toBe(0);
  });
});

describe('pause', () => {
  test('le temps restant est figé pendant la pause', () => {
    const p = pause(started(0), 20_000);
    expect(p.phase).toBe('paused');
    expect(remainingMs(p, 20_000)).toBe(40_000);
    expect(remainingMs(p, 500_000)).toBe(40_000);
    expect(tick(p, 500_000).phase).toBe('paused');
  });
  test('la reprise repart du temps restant', () => {
    const r = resume(pause(started(0), 20_000), 100_000);
    expect(r.phase).toBe('playing');
    expect(remainingMs(r, 100_000)).toBe(40_000);
    expect(tick(r, 139_999).phase).toBe('playing');
    expect(tick(r, 140_000).phase).toBe('finished');
  });
  test('plusieurs pauses successives', () => {
    let r = started(0);
    r = pause(r, 10_000);
    r = resume(r, 30_000); // reste 50 s
    r = pause(r, 40_000); // reste 40 s
    r = resume(r, 90_000);
    expect(remainingMs(r, 90_000)).toBe(40_000);
  });
  test('pas de réponse possible juste après la reprise (laisse le temps de se repositionner)', () => {
    const r = resume(pause(started(0), 20_000), 100_000);
    expect(answer(r, 'correct', 100_100).correct).toBe(0);
    expect(answer(r, 'correct', 100_000 + MIN_ANSWER_GAP_MS).correct).toBe(1);
  });
  test('mettre en pause à 0 s termine la manche', () => {
    expect(pause(started(0), 60_000).phase).toBe('finished');
  });
});

describe('paquet de questions', () => {
  test('mélange sans perte ni doublon', () => {
    for (let s = 0; s < 20; s++) {
      expect([...buildDeck(DECK, new Set(), seeded(s))].sort()).toEqual(DECK);
    }
  });
  test('les questions jamais vues passent en premier', () => {
    const seen = new Set(['A', 'B', 'C'].map(questionId));
    for (let s = 0; s < 20; s++) {
      const deck = buildDeck(DECK, seen, seeded(s));
      expect(deck.slice(0, 5).every((q) => !['A', 'B', 'C'].includes(q))).toBe(true);
    }
  });
  test('pas de répétition au cours d\'une partie, même très rapide', () => {
    let r = begin(newRound(buildDeck(DECK, new Set(), seeded(1))), 0);
    const seen = new Set<string>();
    for (let i = 0; i < 7; i++) {
      seen.add(currentQuestion(r));
      r = answer(r, 'pass', 1000 + i * 1000);
    }
    expect(seen.size).toBe(7);
  });
  test('si le paquet est épuisé, on continue sans répéter la question qui vient d\'être vue', () => {
    let r = begin(newRound(['X', 'Y', 'Z']), 0);
    const order: string[] = [];
    for (let i = 0; i < 9; i++) {
      order.push(currentQuestion(r));
      r = answer(r, 'pass', 1000 + i * 1000);
    }
    for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
  });
  test('plusieurs cycles complets : jamais deux fois la même carte de suite', () => {
    for (let seed = 0; seed < 50; seed++) {
      let r = begin(newRound(shuffle(['X', 'Y', 'Z', 'W'], seeded(seed))), 0);
      const order: string[] = [];
      for (let i = 0; i < 40; i++) {
        order.push(currentQuestion(r));
        r = answer(r, 'pass', 1000 + i * 1000);
      }
      for (let i = 1; i < order.length; i++) expect(order[i], `graine ${seed}, rang ${i}`).not.toBe(order[i - 1]);
    }
  });
  test('paquet vide refusé', () => expect(() => newRound([])).toThrow());
  test('shuffle ne modifie pas la source', () => {
    const a = [1, 2, 3];
    shuffle(a, seeded(2));
    expect(a).toEqual([1, 2, 3]);
  });
});

describe('mémoire des questions déjà vues', () => {
  test('cumule les questions affichées', () => {
    const s = updateSeen(new Set(['a']), ['B', 'C'], 100);
    expect([...s].sort()).toEqual(['a', 'b', 'c']);
  });
  test('repart de zéro quand il reste trop peu de nouveautés', () => {
    const big = new Set(Array.from({ length: 90 }, (_, i) => `q${i}`));
    const s = updateSeen(big, ['Z1', 'Z2'], 100);
    expect([...s].sort()).toEqual(['z1', 'z2']);
  });
  test('l\'identifiant ignore casse, accents et ponctuation', () => {
    expect(questionId('  Édith Piaf ! ')).toBe('edith piaf');
  });
});
