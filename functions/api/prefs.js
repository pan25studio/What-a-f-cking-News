// Préférences d'un lecteur, stockées dans le KV « PREFS » (binding à créer dans Cloudflare Pages).
// shortcut: pas d'authentification (app familiale, id aléatoire gardé sur le téléphone) ; ajouter un code d'accès si l'app devient publique.
import catalog from '../../categories.json';

const VALID = new Set(catalog.groups.flatMap(g => g.cats.map(c => c.id)));
const ID = /^[a-z0-9-]{8,64}$/;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'id invalide' }, 400);
  const v = await env.PREFS.get('u:' + id, 'json');
  return v ? json(v) : json({ error: 'inconnu' }, 404);
}

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'JSON invalide' }, 400); }
  const name = String(b.name || '').trim().slice(0, 30);
  const cats = [...new Set(Array.isArray(b.cats) ? b.cats : [])].filter(c => VALID.has(c));
  if (!ID.test(b.id || '')) return json({ error: 'id invalide' }, 400);
  if (!name) return json({ error: 'prénom manquant' }, 400);
  if (cats.length < catalog.min || cats.length > catalog.max)
    return json({ error: `choisis entre ${catalog.min} et ${catalog.max} catégories` }, 400);
  if (!cats.includes(b.gold)) return json({ error: "la catégorie d'or doit faire partie de tes choix" }, 400);
  const rec = { name, cats, gold: b.gold, updated: new Date().toISOString() };
  await env.PREFS.put('u:' + b.id, JSON.stringify(rec));
  return json(rec);
}

// Suppression de ses propres données (bouton « Supprimer mes données »).
export async function onRequestDelete({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'id invalide' }, 400);
  await env.PREFS.delete('u:' + id);
  return json({ ok: true });
}
