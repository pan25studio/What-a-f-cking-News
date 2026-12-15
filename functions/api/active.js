// Catégories à rédiger :
//  1. la catégorie d'or de chaque lecteur, toujours couverte ;
//  2. + `popular_cap` catégories tirées au sort parmi les `popular_pool` plus suivies (hors catégories d'or),
//     montrées à tous les lecteurs (« À la une »).
// Personne n'a rien coché : liste vide, aucune recherche.
// Réponse en texte brut (« id nombre_de_lecteurs or|tirage ») pour la tâche planifiée.
import catalog from '../../categories.json';
import { listReaders } from '../../lib/readers.js';

export async function onRequestGet({ env }) {
  const count = {}, gold = {};
  const list = await listReaders(env);
  for (const v of list) {
    for (const c of v.cats) count[c] = (count[c] || 0) + 1;
    if (v.gold) gold[v.gold] = (gold[v.gold] || 0) + 1;
  }
  const readers = list.length;

  const order = catalog.groups.flatMap(g => g.cats.map(c => c.id));
  const byPop = (a, b) => count[b] - count[a] || order.indexOf(a) - order.indexOf(b);
  const golds = Object.keys(gold).sort(byPop);
  const pool = Object.keys(count).filter(c => !gold[c]).sort(byPop).slice(0, catalog.popular_pool);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; } // mélange de Fisher-Yates
  const drawn = pool.slice(0, catalog.popular_cap);
  const date = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
  const body = `# date: ${date}\n# lecteurs: ${readers}\n`
    + golds.map(c => `${c} ${count[c]} or`).concat(drawn.map(c => `${c} ${count[c]} tirage`)).join('\n') + '\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
