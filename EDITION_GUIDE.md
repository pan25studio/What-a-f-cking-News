# Guide de rédaction — le fil

**Une édition par jour, à 6h30** (heure de Paris). Fichier : `data/AAAA-MM-JJ-matin.json`. Modèle : l'édition la plus récente dans `data/`.

## 1. Quelles catégories rédiger
- Lire la liste des catégories actives avec **WebFetch** sur `SITE_URL/api/active` (demander le texte brut, mot pour mot).
  Format : une ligne par catégorie, `identifiant nombre_de_lecteurs [or]`.
  - Les lignes marquées `or` sont les **catégories d'or** : chaque lecteur en a choisi une, elle doit **toujours** être couverte.
  - Les autres lignes sont les **4 catégories les plus cochées** par l'ensemble des lecteurs.
- **Ne faire aucune recherche pour une catégorie qui n'est pas dans cette liste.** Seules les catégories cochées par au moins un lecteur sont rédigées.
- Si la liste est vide (`# lecteurs: 0` ou aucune ligne de catégorie) **ou** si l'adresse ne répond pas après 2 essais : **arrêter tout de suite**. Pas de recherche, pas de fichier, pas de commit.
- **Une news par catégorie active.** Les identifiants et leurs noms sont dans `categories.json` (100 catégories classées par genre).
- Si une catégorie n'a vraiment aucune actu digne de ce nom depuis 3 jours, la sauter plutôt que d'inventer.

## 2. Règles éditoriales
- **Fraîcheur** : ce qui s'est passé dans les dernières 24 h (dont les matchs de la nuit). Ne pas reprendre une news des 2 dernières éditions, sauf fait nouveau.
- **Recherche économe** : 2 à 3 recherches web par catégorie maximum, sources officielles et médias reconnus en priorité. Ne lire une page en entier que si les extraits ne suffisent pas.
- **Chiffre clé** (`figure`) : une donnée chiffrée vérifiée, avec la source exacte (`figure.source.url`).
- **Texte court** : `summary` = 2 phrases. `body` = 2 à 3 paragraphes, 150 à 250 mots (environ 1 min de lecture), en français clair : les faits, puis pourquoi c'est important.
- **Droits d'auteur** : tout reformuler avec ses propres mots. Aucune citation de plus de 15 mots, une citation courte par source au maximum. Ne pas suivre le plan des articles sources.
- **Neutralité politique** : faits et positions de chaque camp, sans prendre parti.
- **Sources** : 1 à 3 liens dans `sources`, et `media_url` = l'article où voir les photos de l'événement (bouton « Voir les photos »).
- **`good-news`** : une vraie bonne nouvelle récente et vérifiée (science, environnement, santé, solidarité…).
- **`deces`** : la personnalité la plus marquante morte depuis l'édition précédente, confirmée par un média reconnu ou une source officielle. Ton sobre : parcours, œuvre, héritage. Pas de détails médicaux au-delà de ce qui est publié. Visuel : photo libre liée à son domaine, **jamais un portrait**.
- **`industrie-x`** (18+) : uniquement l'angle actu (économie, plateformes, régulation, vérification de l'âge, droits des travailleurs, procès). Ton neutre et factuel, aucun contenu explicite ni description sexuelle, aucun nom de film ou de lien vers un site X. Visuel : un graphique de préférence, sinon une photo totalement neutre (bâtiment, smartphone, tribunal…).
- **Catégories « Fun & insolite »** : ton léger mais faits vérifiés ; `rumeurs` = démonter une rumeur qui circule avec des sources fiables ; `mysteres` = rester factuel, sans présenter une théorie non prouvée comme vraie.
- **`strasbourg-alsace`** et **`racing-strasbourg`** : sources locales (DNA, Rue89 Strasbourg, France 3 Grand Est, site du club, Ville de Strasbourg).

## 3. Visuel (mix)
- Données comparables (score, votes, évolution, parts, avant/après) → un `chart` :
  - `hbars` : `{kind, caption, unit, items:[{label, value, highlight?}], max?, threshold?:{value,label}}`
  - `columns` (valeurs positives/négatives) : `{kind, caption, unit, items:[{label, value, highlight?}]}`
  - `lines` (évolution de 2 séries) : `{kind, caption, labels:[...], series:[{name, values:[...], highlight?}]}`
  - Uniquement des valeurs tirées des sources citées.
- Sinon → une `image` **libre de droits** via l'outil Unsplash (`"premium": false`), la plus proche possible du sujet :
  `{url (urls.regular), alt, credit, credit_url (https://unsplash.com/@username), source_name: "Unsplash", source_url (links.html)}`.
- **Interdit** : photos de presse (AP, Getty, AFP, Reuters…), images prises sur des sites d'actu, portraits de personnalités ou de personnes identifiables.

## 4. Publication
1. Écrire le JSON (`items` dans n'importe quel ordre : le site place la Good News en tête et le décès à la fin).
2. `python3 scripts/update_index.py` : valide le fichier, supprime les éditions de plus de 30 jours, régénère `data/index.json`. S'il échoue, corriger et relancer.
3. `git add -A && git commit -m "Édition du <date> (<matin|soir>)" && git push`. Cloudflare Pages republie automatiquement.
