export type Route =
  | { name: 'home' }
  | { name: 'play'; themeId: string }
  | { name: 'test' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  const play = hash.match(/^#\/jouer\/([a-z0-9-]+)$/);
  if (play) return { name: 'play', themeId: play[1] };
  if (hash === '#/test') return { name: 'test' };
  if (hash === '#/reglages') return { name: 'settings' };
  return { name: 'home' };
}
