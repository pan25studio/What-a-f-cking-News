// Catégories à rédiger :
//  1. la catégorie d'or de chaque lecteur, toujours couverte ;
//  2. + `popular_cap` catégories tirées au sort parmi les `popular_pool` plus suivies (hors catégories d'or),
//     montrées à tous les lecteurs (« À la une »), jamais deux jours de suite pour une même catégorie.
// Personne n'a rien coché : liste vide, aucune recherche.
// Réponse en texte brut (« id nombre_de_lecteurs or|tirage ») pour la tâche planifiée.
import catalog from '../../categories.json';
import { listReaders } from '../../lib/readers.js';

export async function onRequestGet({ request, env }) {
  const count = {}, gold = {};
  const list = await listReaders(env);
  // Absent depuis plus de 3 jours : sa catégorie d'or est en pause jusqu'au lendemain de son retour (économie de crédits).
  // Dernière ouverture connue, sinon date de sa dernière modification de profil.
  const limit = new Date(Date.now() - 3 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  let paused = 0;
  for (const v of list) {
    for (const c of v.cats) count[c] = (count[c] || 0) + 1;
    const last = await env.PREFS.get('l:' + v.id) || (v.updated || '').slice(0, 10);
    if (last && last < limit) { paused++; continue; }
    if (v.gold) gold[v.gold] = (gold[v.gold] || 0) + 1;
  }
  const readers = list.length;

  const order = catalog.groups.flatMap(g => g.cats.map(c => c.id));
  const byPop = (a, b) => count[b] - count[a] || order.indexOf(a) - order.indexOf(b);
  const golds = Object.keys(gold).sort(byPop);
  // Le tirage est fait une fois par jour puis gardé (même réponse toute la journée).
  // Une catégorie tirée hier ne peut pas être retirée aujourd'hui : on prend les plus suivies parmi les autres.
  const day = t => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // AAAA-MM-JJ
  const date = day(Date.now()), yesterday = day(Date.now() - 864e5);
  let drawn = await env.PREFS.get('draw:' + date, 'json');
  if (drawn) drawn = drawn.filter(c => count[c] && !gold[c]);
  else {
    // « À la une » réellement publiées hier (lues dans l'édition elle-même, pas dans un tirage qui n'aurait pas servi)
    let prev = new Set();
    try {
      const r = await env.ASSETS.fetch(new URL(`/data/${yesterday}-matin.json`, request.url));
      const ed = r.ok && (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
      if (ed?.date === yesterday) prev = new Set(ed.items.filter(it => it.common).map(it => it.theme));
    } catch {}
    const pool = Object.keys(count).filter(c => !gold[c] && !prev.has(c)).sort(byPop).slice(0, catalog.popular_pool);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } // mélange de Fisher-Yates
    drawn = pool.slice(0, catalog.popular_cap);
    if (drawn.length) await env.PREFS.put('draw:' + date, JSON.stringify(drawn), { expirationTtl: 3 * 86400 });
  }
  const body = `# date: ${date}\n# lecteurs: ${readers}\n# en pause (absents > 3 jours): ${paused}\n`
    + golds.map(c => `${c} ${count[c]} or`).concat(drawn.map(c => `${c} ${count[c]} tirage`)).join('\n') + '\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
