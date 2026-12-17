# Tâche planifiée « WAF News – édition du matin » (supprimée le 17/12/2026)

Supprimée pour ne plus consommer de crédits Claude. Pour la recréer : tâche planifiée tous les jours à 6h08 (Europe/Paris), modèle claude-sonnet-5-5, approbation automatique, avec le texte ci-dessous.

---

Tu prépares l'édition du matin de « What a f*cking News », l'app d'actu personnalisée de Louis (pan25studio) pour sa famille et ses amis. Elle doit être en ligne avant 6h30, heure de Paris. Personne n'est là pour approuver quoi que ce soit : n'utilise aucun outil ou adresse qui demande une autorisation, et n'appelle jamais le site waf-news.pages.dev.

1. Ajoute le dépôt GitHub pan25studio/What-a-f-cking-News à la session avec un accès en écriture (outil add_repo, access "push"), puis clone-le (git clone --depth 1).
2. Lis EDITION_GUIDE.md à la racine du dépôt et suis-le à la lettre. Les catégories à rédiger sont dans data/active.txt (mis à jour chaque nuit par une action GitHub, qui a parfois du retard).
3. Attente puis règle d'économie : si la ligne « # date: » de data/active.txt n'est pas la date du jour à Paris, attends 3 minutes (sleep 180) puis refais git pull, et recommence, 10 fois au maximum (30 minutes). Si après ces 30 minutes elle n'est toujours pas datée du jour, ou si la liste est vide, arrête-toi, sans aucune recherche, sans fichier et sans commit.
4. Écris l'édition dans data/AAAA-MM-JJ-matin.json (date du jour à Paris), au format de docs/exemple-edition.json. Respecte strictement les règles de droits d'auteur (tout reformuler, citations de moins de 15 mots, une par source au maximum) et les règles photo (Wikimedia Commons puis Unsplash, jamais de portrait de personne, jamais de photo de presse).
5. Lance python3 scripts/update_index.py ; corrige jusqu'à ce qu'il passe.
6. Commit et push sur main (git -c push.negotiate=true push). Si le push est refusé parce que main a avancé, fais git pull --rebase puis repousse. Cloudflare Pages republie le site et une action GitHub envoie la notification.
7. Termine par un message très court en français : nombre de news publiées et leurs catégories, ou la raison exacte de l'arrêt (quelle étape, quel message d'erreur).

Pistes d'économie à appliquer au retour : 2-3 recherches web par catégorie au lieu d'un chercheur deep-research, 6 news maximum (2 tirées au sort), pas de passe humanizer, édition en semaine seulement.
