// Catégories à rédiger :
//  1. la catégorie d'or de chaque lecteur, toujours couverte ;
//  2. + les `popular_cap` catégories les plus cochées parmi les autres.
// Personne n'a rien coché : liste vide, aucune recherche.
// Réponse en texte brut (« id nombre_de_lecteurs [or] ») pour la tâche planifiée.
import catalog from '../../categories.json';

export async function onRequestGet({ env }) {
  const count = {}, gold = {};
  let readers = 0, cursor;
  do {
    const page = await env.PREFS.list({ prefix: 'u:', cursor });
    for (const k of page.keys) {
      const v = await env.PREFS.get(k.name, 'json');
      if (!v) continue;
      readers++;
      for (const c of v.cats) count[c] = (count[c] || 0) + 1;
      if (v.gold) gold[v.gold] = (gold[v.gold] || 0) + 1;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  const order = catalog.groups.flatMap(g => g.cats.map(c => c.id));
  const byPop = (a, b) => count[b] - count[a] || order.indexOf(a) - order.indexOf(b);
  const golds = Object.keys(gold).sort(byPop);
  const others = Object.keys(count).filter(c => !gold[c]).sort(byPop).slice(0, catalog.popular_cap);
  const body = `# lecteurs: ${readers}\n`
    + golds.map(c => `${c} ${count[c]} or`).concat(others.map(c => `${c} ${count[c]}`)).join('\n') + '\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
