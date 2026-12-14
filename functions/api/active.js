// Catégories à rédiger : union des choix de tous les lecteurs, triée par popularité, plafonnée.
// Réponse en texte brut (une ligne par catégorie : « id nombre_de_lecteurs ») pour être lue facilement par la tâche planifiée.
import catalog from '../../categories.json';

export async function onRequestGet({ env }) {
  const count = {};
  let readers = 0, cursor;
  do {
    const page = await env.PREFS.list({ prefix: 'u:', cursor });
    for (const k of page.keys) {
      const v = await env.PREFS.get(k.name, 'json');
      if (!v) continue;
      readers++;
      for (const c of v.cats) count[c] = (count[c] || 0) + 1;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  const order = catalog.groups.flatMap(g => g.cats.map(c => c.id));
  const ids = Object.keys(count).sort((a, b) => count[b] - count[a] || order.indexOf(a) - order.indexOf(b));
  const active = ids.length ? ids.slice(0, catalog.per_edition_cap) : catalog.default;
  const body = `# lecteurs: ${readers}\n` + active.map(c => `${c} ${count[c] || 0}`).join('\n') + '\n';
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
}
