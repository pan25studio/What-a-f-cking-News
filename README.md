# What a f*cking-News

Site d'actu personnalisé pour la famille et les amis : chacun choisit 3 à 10 catégories parmi 108 (classées par genre). Une édition par jour à 6h30, qui couvre la catégorie d'or de chaque lecteur + 4 catégories « À la une » tirées au sort parmi les 5 plus suivies et montrées à tous, en news courtes (1 min), calendrier sur 30 jours, installable sur iPhone (Safari → Partager → « Sur l'écran d'accueil »).

- Site statique sans build : `index.html`, `style.css`, `app.js`, catalogue `categories.json`, éditions dans `data/`.
- Choix des lecteurs : Cloudflare Pages Functions (`functions/api/`) + un espace KV lié sous le nom `PREFS`.
  - `POST /api/prefs` enregistre les choix d'un lecteur ; `GET /api/active` donne les catégories à rédiger.
- Mise à jour : tâche planifiée Claude qui suit `EDITION_GUIDE.md`, lance `scripts/update_index.py`, puis pousse sur `main`.

Tester en local : `npx wrangler pages dev . --kv PREFS`.
