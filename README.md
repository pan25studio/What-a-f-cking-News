# le fil

Site d'actu quotidien : 9 news par édition (Good News, IA, politique, économie, NBA + foot, jeu vidéo, design graphique, photo, décès du jour), deux fois par jour à 6h30 et 20h, avec un calendrier sur 30 jours.

- Site statique, sans build : `index.html`, `style.css`, `app.js`, données dans `data/`.
- Installable sur iPhone : dans Safari, Partager → « Sur l'écran d'accueil ».
- Mise à jour par une tâche planifiée Claude qui suit `EDITION_GUIDE.md`, lance `scripts/update_index.py`, puis pousse sur `main` ; Cloudflare Pages republie à chaque push.

Tester en local : `python3 -m http.server` puis ouvrir http://localhost:8000.
