# app-olemains

Mini-application **Olé Mains** (jeu du téléphone sur le front, façon « Heads Up ») du portail familial
« Le Petit Perchoir ». Projet totalement indépendant : code, contenus et déploiement distincts des autres apps.

- URL publique : `https://lepetitperchoir.fr/olemains/` (servie par `famille-routeur`)
- Déploiement : Worker Cloudflare nommé **`famille-olemains`** (fichiers statiques)
- **Aucune donnée en ligne** : pas de compte, pas de base, pas de classement. Tout reste sur le téléphone.
  Elle ne partage que la charte graphique (thème clair / sombre) via `famille-core`.

## Principe

Choisir un thème → « Démarrer » → compte à rebours de 3 s (le téléphone se place sur le front, écran vers
les autres) → **60 secondes** : une carte s'affiche, les autres font deviner.
**Incliner vers le haut = trouvé (+1 point)**, **vers le bas = passer**. Fin : score, bonnes réponses, passées.

## Fonctionnement des capteurs (`src/lib/tilt.ts`)

- On lit l'accéléromètre (gravité incluse). La composante le long de la normale de l'écran donne l'angle :
  écran vers le plafond = positif, vers le sol = négatif, **quelle que soit l'orientation** (portrait ou paysage).
- **Calibrage** : pendant la dernière seconde du compte à rebours, la position neutre réelle du joueur est
  mesurée (médiane). Les inclinaisons sont comptées par rapport à ce neutre (seuil 32° par défaut ; 25° / 40°
  dans les réglages).
- **Anti double validation** : après une action, il faut revenir près du neutre (< 14°) **et** attendre 0,9 s ;
  la manche refuse aussi deux réponses espacées de moins de 0,5 s. Un lissage et le rejet des secousses
  brutales évitent les faux déclenchements.
- Plein écran, paysage et écran allumé sont demandés au démarrage (si le téléphone l'accepte) ; vibration à
  chaque action ; pause automatique si l'app passe en arrière-plan.
- Si aucun capteur ne répond : message + boutons « Trouvé / Passer » à l'écran. Flèches ↑ ↓ du clavier sur ordinateur.
- Réglage « Inverser haut / bas » si le sens te paraît à l'envers.

### Dépannage

Écran **« Tester les capteurs »** (accueil) : jauge en direct, valeurs brutes, détection haut / bas.
Pas de signal sur téléphone : Chrome ⋮ → Paramètres → Paramètres des sites → *Capteurs de mouvement* → autoriser.

## Contenu (hors du code)

`src/content/themes/*.json`, un fichier par thème. **Ajouter un thème = ajouter un fichier**, sans toucher au code
(découverte automatique). Ajouter des cartes = ajouter des lignes dans `questions`.

```json
{
  "id": "sport",                       // minuscules, chiffres, tirets
  "nom": "Sport",
  "emoji": "⚽",
  "couleur": "#0b6e4f",                // #rrggbb, texte blanc par-dessus
  "ordre": 50,                         // position sur l'accueil
  "description": "Disciplines, champions et clubs",
  "consigne": "Fais deviner le sport, le champion ou le club !",
  "questions": ["Zinedine Zidane", "Roland-Garros", "..."]   // 30 minimum, 60 caractères maximum
}
```

`npm test` valide tous les fichiers : identifiants uniques, au moins 120 cartes pour les thèmes fournis, aucun
doublon (casse et accents ignorés), cartes courtes. Un fichier invalide est ignoré par l'app (avertissement en console).

Thèmes fournis : Films (201 cartes), Musique (186), Mime (150), Années 2000 (133).

**Répétitions** : les cartes d'une partie ne se répètent jamais ; d'une partie à l'autre, les cartes déjà vues
passent en dernier (mémorisées sur le téléphone, remises à zéro quand il reste peu de nouveautés).

## Fiche catalogue (Firestore, collection `catalog`, document `olemains`)

| Champ | Valeur |
|---|---|
| `name` | `Olé Mains` |
| `description` | `Fais-toi deviner en 60 secondes` |
| `icon` | `🤳` |
| `color` | `#ad1457` |
| `path` | `/olemains/` |
| `status` | `active` |
| `order` (nombre) | `30` |

À créer dans **chaque** projet Firebase (dev et prod).

## Commandes

```
npm install
npm run dev      # http://localhost:5176/olemains/
npm test         # logique (inclinaison, manche, thèmes) + parcours complet d'une manche dans l'interface
npm run check    # types
npm run build    # génère dist/
```

## Déploiement

Cloudflare Workers Builds, dépôt GitHub `app-olemains`, nom du Worker **`famille-olemains`**,
build `npm run build`, deploy `npx wrangler deploy` (config : `wrangler.jsonc`).

## Limites connues (volontaires, première version)

- Pas de classement ni d'historique (choix du projet).
- Pas de son ; pas de cartes avec indice.
- Les seuils de détection (32° / 14° / 0,9 s) sont raisonnables mais à ajuster sur de vrais téléphones :
  voir l'écran « Tester les capteurs » et les réglages de sensibilité.
- `firebase` est installé uniquement parce que `famille-core` en dépend ; il n'est pas embarqué dans l'app.
