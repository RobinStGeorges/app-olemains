// Les thèmes sont des fichiers JSON dans src/content/themes/ : en ajouter un
// (ou ajouter des questions) ne demande AUCUNE modification du code.

export interface Theme {
  id: string;
  nom: string;
  emoji: string;
  couleur: string; // #rrggbb
  ordre: number;
  description: string;
  consigne: string;
  questions: string[];
}

export const MIN_QUESTIONS = 30; // en dessous, le thème est jugé inutilisable
export const MAX_QUESTION_LENGTH = 60;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR = /^#[0-9a-f]{6}$/i;

/** Valide un fichier de thème. Renvoie le thème nettoyé, ou lève une erreur explicite. */
export function parseTheme(raw: unknown, source = 'thème'): Theme {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') throw new Error(`${source} : fichier invalide`);
  const text = (k: string) => (typeof r[k] === 'string' ? (r[k] as string).trim() : '');

  const id = text('id');
  if (!ID.test(id)) throw new Error(`${source} : identifiant « ${id} » invalide (minuscules, chiffres, tirets)`);
  const nom = text('nom');
  if (!nom) throw new Error(`${source} : nom manquant`);
  const couleur = text('couleur');
  if (!COLOR.test(couleur)) throw new Error(`${source} : couleur « ${couleur} » invalide (format #rrggbb)`);
  if (!Array.isArray(r.questions)) throw new Error(`${source} : liste de questions manquante`);

  const seen = new Set<string>();
  const questions: string[] = [];
  for (const q of r.questions) {
    // Une question est un texte, ou un objet { "texte": "..." } (réservé pour de futurs champs).
    const t = (typeof q === 'string' ? q : (q as { texte?: unknown } | null)?.texte);
    if (typeof t !== 'string' || !t.trim()) throw new Error(`${source} : question vide ou invalide`);
    const clean = t.trim();
    if (clean.length > MAX_QUESTION_LENGTH) throw new Error(`${source} : question trop longue « ${clean} »`);
    const key = clean.toLowerCase();
    if (seen.has(key)) continue; // doublon exact ignoré
    seen.add(key);
    questions.push(clean);
  }
  if (questions.length < MIN_QUESTIONS) {
    throw new Error(`${source} : ${questions.length} question(s), minimum ${MIN_QUESTIONS}`);
  }

  return {
    id,
    nom,
    emoji: text('emoji') || '🎲',
    couleur,
    ordre: typeof r.ordre === 'number' ? r.ordre : 100,
    description: text('description'),
    consigne: text('consigne'),
    questions,
  };
}

/** Transforme les fichiers trouvés en liste triée. Un fichier invalide est ignoré (et signalé). */
export function loadThemes(files: Record<string, unknown>, warn: (msg: string) => void = () => {}): Theme[] {
  const themes: Theme[] = [];
  const ids = new Set<string>();
  for (const [path, raw] of Object.entries(files)) {
    try {
      const t = parseTheme(raw, path.split('/').pop() ?? path);
      if (ids.has(t.id)) throw new Error(`identifiant « ${t.id} » en double`);
      ids.add(t.id);
      themes.push(t);
    } catch (e) {
      warn(e instanceof Error ? e.message : String(e));
    }
  }
  return themes.sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom));
}

// Découverte automatique : tout fichier ajouté dans src/content/themes/ apparaît dans l'app.
const files = import.meta.glob('../content/themes/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
export const THEMES: Theme[] = loadThemes(files, (m) => console.warn(m));

export function findTheme(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}
