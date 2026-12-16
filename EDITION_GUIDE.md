# Guide de rédaction : What a f*cking-News

**Une édition par jour, à 6h30** (heure de Paris). Fichier : `data/AAAA-MM-JJ-matin.json`. Modèle de format : `docs/exemple-edition.json` (exemple uniquement, ne jamais le publier ni le recopier).

## 1. Quelles catégories rédiger
- Si `data/AAAA-MM-JJ-matin.json` existe déjà pour la date du jour (édition spéciale publiée plus tôt dans la nuit) : **arrêter tout de suite**, rien à faire.
- Lire la liste des catégories actives dans le fichier **`data/active.txt`** du dépôt cloné (copié chaque matin depuis le site par une action GitHub). Ne pas appeler le site : en tâche planifiée, personne ne peut autoriser l'accès.
  - Si sa première ligne `# date:` n'est pas la date du jour à Paris, ou si le fichier est absent : arrêter et le dire dans le message final.
  Format : une ligne par catégorie, `identifiant nombre_de_lecteurs [or]`.
  - Les lignes marquées `or` sont les **catégories d'or** : chaque lecteur en a choisi une, elle doit **toujours** être couverte.
  - Les lignes marquées `tirage` sont les **4 catégories « À la une »**, tirées au sort parmi les 5 plus suivies : elles sont montrées à **tous** les lecteurs. Ajouter `"common": true` à chacune de ces news dans le JSON.
  - Ne pas refaire le tirage : utiliser la liste telle quelle (un seul appel).
- **Ne faire aucune recherche pour une catégorie qui n'est pas dans cette liste.** Seules les catégories cochées par au moins un lecteur sont rédigées.
- Si la liste est vide (`# lecteurs: 0` ou aucune ligne de catégorie) : **arrêter tout de suite**. Pas de recherche, pas de fichier, pas de commit.
- **Une news par catégorie active.** Les identifiants et leurs noms sont dans `categories.json` (100 catégories classées par genre).
- Si une catégorie n'a vraiment aucune actu digne de ce nom depuis 3 jours, la sauter plutôt que d'inventer.

## 2. Règles éditoriales
- **Fraîcheur** : ce qui s'est passé dans les dernières 24 h (dont les matchs de la nuit). Ne pas reprendre une news des 2 dernières éditions, sauf fait nouveau.
- **Recherche avec le skill `anthropic-skills:deep-research`** : le charger avec l'outil Skill et suivre sa méthode, adaptée ainsi :
  - pas de question à l'utilisateur (personne n'est là) ; titre de recherche `Edition AAAA-MM-JJ` ;
  - **un chercheur par catégorie active, et seulement celles-là**, tous lancés en parallèle dans le même tour. Le prompt de chaque chercheur reprend les règles de ce guide qui le concernent : fraîcheur (24 h), sources officielles et médias reconnus, chiffre clé avec sa source exacte, et la recherche d'une photo libre selon la section 3 (Wikimedia Commons d'abord) ;
  - pas de seconde vague de recherche, et pas de rapport final : l'étape « report writer » est remplacée par l'écriture du JSON (section 4), faite à partir des notes des chercheurs.
- **Écriture avec le skill `humanizer:humanizer`** : le charger avant d'écrire, en mode « embedded », et l'appliquer à chaque `title`, `subtitle` et paragraphe de `body` (pas de « ce n'est pas X mais Y », pas de tirets cadratins, pas de formules creuses ni de conclusion qui répète). Les chiffres, noms, dates et sources ne doivent pas changer.
- **Chiffre clé** (`figure`) : une donnée chiffrée vérifiée, avec la source exacte (`figure.source.url`). Il s'affiche en premier, juste sous la photo : choisir le chiffre qui résume le mieux la news, et un `label` court (une phrase de 12 mots maximum).
- **Structure d'une news** (la carte se lit en 1 min, l'article déplié en 2-3 min) :
  - `title` : gros titre court et informatif, **50 caractères maximum** (environ 8 mots). Le détail va dans les puces.
  - `subtitle` : une phrase qui complète le titre, sans le répéter.
  - `body[0]` : l'accroche affichée sur la carte, 50 à 80 mots, qui donne l'essentiel.
  - `body[1…]` : la suite, 4 à 6 paragraphes (300 à 450 mots), affichée sous l'accroche quand on fait défiler la carte. Le chiffre clé, le graphique et les deux points de vue s'intercalent tout seuls entre ces paragraphes : garder des paragraphes courts (3 ou 4 phrases). Sur la carte, les puces remplacent le sous-titre et l'accroche (gardés pour les vieilles éditions sans puces) : la suite doit donc se lire seule juste après les puces, sans redire ni le titre ni les puces. Le premier paragraphe pose le contexte. Contexte, chiffres, pourquoi c'est important, ce qu'il faut surveiller.
  - Pas de champ `summary`.
- **Droits d'auteur** : tout reformuler avec ses propres mots. Aucune citation de plus de 15 mots, une citation courte par source au maximum. Ne pas suivre le plan des articles sources.
- **Neutralité politique** : faits et positions de chaque camp, sans prendre parti.
- **Sources** : 1 à 3 liens dans `sources`, et `media_url` = l'article où voir les photos de l'événement (bouton « Voir les photos »).
- **`good-news`** : une vraie bonne nouvelle récente et vérifiée (science, environnement, santé, solidarité…).
- **`deces`** : la personnalité la plus marquante morte depuis l'édition précédente, confirmée par un média reconnu ou une source officielle. Ton sobre : parcours, œuvre, héritage. Pas de détails médicaux au-delà de ce qui est publié. Visuel : photo libre liée à son domaine, **jamais un portrait**.
- **`industrie-x`** (18+) : uniquement l'angle actu (économie, plateformes, régulation, vérification de l'âge, droits des travailleurs, procès). Ton neutre et factuel, aucun contenu explicite ni description sexuelle, aucun nom de film ou de lien vers un site X. Visuel : un graphique de préférence, sinon une photo totalement neutre (bâtiment, smartphone, tribunal…).
- **`drogue`** : uniquement l'angle actu (politique et lois, légalisation, santé publique, prévention, trafic et saisies, économie). Ton neutre et factuel. Jamais de mode d'emploi, de dosage, de prix de rue, de façon de s'en procurer, ni de présentation positive de la consommation. Visuel : un graphique de préférence, sinon une photo neutre (tribunal, douane, parlement, hôpital…).
- **Catégories « Fun & insolite »** : ton léger mais faits vérifiés ; `mysteres` = rester factuel, sans présenter une théorie non prouvée comme vraie.
- **`strasbourg-alsace`** et **`racing-strasbourg`** : sources locales (DNA, Rue89 Strasbourg, France 3 Grand Est, site du club, Ville de Strasbourg).

### Puces et points de vue
- **`bullets`** (chaque news) : 3 puces de 70 caractères maximum, l'essentiel en 10 secondes, sans répéter le titre mot pour mot. Faits seulement, un chiffre si possible.
- **`views`** (seulement pour un sujet qui fait débat : politique, société, économie, international, et toute news où des camps s'opposent) : exactement 2 entrées `{"who": "Le gouvernement", "text": "…"}`, `{"who": "L'opposition de gauche", "text": "…"}`. Chaque texte : 2 phrases maximum, présente la position la plus solide de ce camp telle que ses défenseurs la formulent, attribuée à des acteurs réels et sourcée dans `sources`. Même longueur et même ton pour les deux, aucun avis de la rédaction. Pas de `views` pour un sujet sans débat réel (résultat sportif, découverte scientifique, décès).

## 3. Visuels
Chaque news a **une photo** (`image`, obligatoire) et **un chiffre clé** (`figure`, obligatoire), plus un graphique (`chart`) dès qu'il y a des données comparables.

### Photo : la plus parlante possible, la plus proche de la date
1. **Wikimedia Commons** en priorité (licence libre) : le lieu, l'événement, l'objet ou le contexte précis de la news, le plus récent possible (le stade du match, l'hémicycle, le siège de l'entreprise, l'espèce animale, le fleuve du territoire…). Chercher avec WebSearch limité à `commons.wikimedia.org`.
   `url` = `https://commons.wikimedia.org/wiki/Special:FilePath/<Nom_du_fichier>?width=1200`, `credit` = l'auteur indiqué sur la page du fichier (sinon « Wikimedia Commons »), `credit_url` = `source_url` = la page `File:` , `source_name` = « Wikimedia Commons ».
2. Sinon **Unsplash** (outil Unsplash, `"premium": false`), seulement si la photo montre vraiment le sujet ; jamais une image générique sans lien.
3. **Jamais de portrait d'une personne** (personnalité ou anonyme identifiable), même sous licence libre : montrer le contexte (pour Mbappé, le stade ou le match ; pour un décès, le lieu ou l'œuvre). Jamais de photo de presse (AP, Getty, AFP, Reuters…) ni d'image prise sur un site d'actu.
- `alt` : une description factuelle de ce que montre la photo.

### Graphique
- Données comparables (score, votes, évolution, parts, avant/après) → un `chart` :
  - `hbars` : `{kind, caption, unit, items:[{label, value, highlight?}], max?, threshold?:{value,label}}`
  - `columns` (valeurs positives/négatives) : `{kind, caption, unit, items:[{label, value, highlight?}]}`
  - `lines` (évolution de 2 séries) : `{kind, caption, labels:[...], series:[{name, values:[...], highlight?}]}`
  - Uniquement des valeurs tirées des sources citées.
- Format d'une image Unsplash : `{url (urls.regular), alt, credit, credit_url (https://unsplash.com/@username), source_name: "Unsplash", source_url (links.html)}`.

## 3 bis. Entre nous : pari et sujet du dimanche
Champs facultatifs au premier niveau du JSON (à côté de `items`), lus par l'onglet « Entre nous » de l'app.
- **Pari du jour** `"bet"` (au plus un par jour, seulement si un événement s'y prête) : `{"id": "<date de l'édition>", "question": "Les Lakers battent-ils les Celtics jeudi ?", "options": ["Oui", "Non"], "resolves": "AAAA-MM-JJ"}`. Un événement précis, lié à une des catégories du jour, dont le résultat sera connu et vérifiable dans 1 à 7 jours (match, sortie, vote, chiffre officiel). Jamais sur un décès, une catastrophe, une violence ou la santé d'une personne. Ton léger, deux réponses courtes.
- **Résultats** `"bet_results"` : relire les éditions de `data/` des 10 derniers jours ; pour chaque `bet` dont `resolves` ≤ aujourd'hui et sans résultat publié dans une édition plus récente, vérifier le résultat sur une source fiable et ajouter `{"id": "<id du pari>", "answer": 0 ou 1, "explain": "Une phrase avec le résultat et sa source."}`. Si le résultat n'est pas encore connu, attendre le lendemain.
- **Le dimanche seulement** `"talk"` : lire `data/top.json` (les news qui ont le plus fait réagir les lecteurs cette semaine, `[{d, theme, n}]`). Prendre la première dont l'édition existe dans `data/`, et écrire `{"d": "<sa date>", "theme": "<sa catégorie>", "title": "<son titre>", "why": "Une phrase : pourquoi on en parle encore.", "questions": ["…", "…", "…"]}` avec 3 questions ouvertes pour lancer la discussion en famille, neutres, sans orienter la réponse. Si `top.json` est vide, choisir la news la plus marquante de la semaine dans les éditions de `data/`.

## 4. Publication
1. Écrire le JSON (`items` dans n'importe quel ordre : le site place la Good News en tête et le décès à la fin).
2. `python3 scripts/update_index.py` : valide le fichier, supprime les éditions de plus de 30 jours, régénère `data/index.json`. S'il échoue, corriger et relancer.
3. `git add -A && git commit -m "Édition du <date> (<matin|soir>)" && git push`. Cloudflare Pages republie automatiquement.
4. **Notifications** : rien à faire, une action GitHub les envoie toute seule après le push.
5. **Mention IA** : ne rien ajouter dans les textes, le site affiche déjà « Rédigé par IA » sur chaque news.
