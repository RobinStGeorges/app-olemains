/** Minuscules, sans accents ni ponctuation (pour comparer des textes). */
export function normalizeText(input: string): string {
  return input
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
