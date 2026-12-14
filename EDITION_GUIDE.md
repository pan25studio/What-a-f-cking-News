# Guide de rédaction — le fil

Chaque édition (matin 6h30, soir 20h, heure de Paris) = **9 news, une par thème, dans l'ordre ci-dessous**, dans `data/AAAA-MM-JJ-matin.json` ou `data/AAAA-MM-JJ-soir.json`.
Modèle de référence : le fichier d'édition le plus récent dans `data/`.

## Thèmes (clé → contenu), dans cet ordre
- `good-news` : **en premier**, une vraie bonne nouvelle récente (science, environnement, santé, solidarité…), vérifiée
- `ia` : intelligence artificielle et ses avancées
- `politique` : politique française
- `economie` : économie française
- `sport` : NBA + foot (tout le foot : prendre l'info la plus marquante, NBA et foot dans la même news si besoin)
- `jeu-video` : industrie et actu du jeu vidéo
- `design` : design graphique (identités, typo, affiches, outils)
- `photo` : photographie (concours, matériel, expositions, photographes)
- `deces` : **en dernier**, le décès du jour : la personnalité la plus marquante morte depuis l'édition précédente, confirmée par au moins un média reconnu ou une source officielle. Ton sobre et respectueux : parcours, œuvre, héritage. Pas de détails médicaux au-delà de ce qui est publié. Visuel : photo libre de droits liée à son domaine ou à son combat, **jamais un portrait**.

## Règles éditoriales
- **Fraîcheur** : édition du matin = ce qui s'est passé depuis la veille au soir (dont les matchs NBA de la nuit) ; édition du soir = l'actu de la journée. Ne jamais reprendre une news déjà publiée dans les 2 dernières éditions, sauf développement nouveau.
- **Recherche** : plusieurs recherches web par thème, privilégier les sources officielles (Insee, Assemblée nationale, sites des clubs/ligues, communiqués) et les médias reconnus. Croiser au moins 2 sources quand c'est possible.
- **Chiffre clé** (`figure`) : une donnée chiffrée vérifiée, avec la source exacte du chiffre (`figure.source.url`).
- **Texte** : `summary` = 2-3 phrases. `body` = 5 à 7 paragraphes, 350 à 550 mots au total (2-3 min de lecture), en français clair, avec : les faits, le contexte, pourquoi c'est important, ce qu'il faut surveiller.
- **Droits d'auteur** : tout reformuler avec ses propres mots. Aucune citation de plus de 15 mots, au maximum une citation courte par source. Ne pas suivre le plan des articles sources.
- **Neutralité politique** : exposer les faits et les positions de chaque camp, sans prendre parti.
- **Sources** : 1 à 5 liens dans `sources`, et `media_url` = l'article où l'on peut voir les photos de l'événement (bouton « Voir les photos »).

## Visuel (mix)
- S'il y a des données comparables (score par quart-temps, votes, évolution d'un indicateur, parts, avant/après) → un `chart` :
  - `hbars` : `{kind, caption, unit, items:[{label, value, highlight?}], max?, threshold?:{value,label}}`
  - `columns` (valeurs positives/négatives) : `{kind, caption, unit, items:[{label, value, highlight?}]}`
  - `lines` (évolution de 2 séries) : `{kind, caption, labels:[...], series:[{name, values:[...], highlight?}]}`
  - Les valeurs viennent uniquement des sources citées.
- Sinon → une `image` **libre de droits** via l'outil Unsplash (photo non premium, `"premium": false`), en rapport le plus direct possible avec le sujet :
  `{url (urls.regular), alt, credit (nom du photographe), credit_url (https://unsplash.com/@username), source_name: "Unsplash", source_url (links.html)}`.
- **Interdit** : photos de presse (AP, Getty, AFP, Reuters…), images trouvées sur des sites d'actu, photos de personnalités publiques ou de personnes identifiables présentées comme le sujet.

## Publication
1. Écrire le JSON de l'édition.
2. `python3 scripts/update_index.py` (valide le fichier, supprime les éditions de plus de 30 jours, régénère `data/index.json`). S'il échoue, corriger puis relancer.
3. `git add -A && git commit -m "Édition du <date> (<matin|soir>)" && git push`. Cloudflare Pages republie automatiquement.
