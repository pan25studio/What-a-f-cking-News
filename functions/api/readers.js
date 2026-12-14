// Qui suit quelle catégorie : { "nba": ["Louis", "Isaure"], ... } (prénoms seulement, jamais les identifiants).
// shortcut: relit tout le KV à chaque appel, suffisant pour une famille ; mettre en cache si l'app dépasse quelques centaines de lecteurs.
export async function onRequestGet({ env }) {
  const byCat = {};
  let cursor;
  do {
    const page = await env.PREFS.list({ prefix: 'u:', cursor });
    for (const k of page.keys) {
      const v = await env.PREFS.get(k.name, 'json');
      if (!v) continue;
      for (const c of v.cats) (byCat[c] ||= []).push(v.name);
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  for (const c in byCat) byCat[c].sort((a, b) => a.localeCompare(b, 'fr'));
  return new Response(JSON.stringify(byCat), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
