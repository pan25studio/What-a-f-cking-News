// Préférences d'un lecteur, stockées dans le KV « PREFS » (binding à créer dans Cloudflare Pages).
// shortcut: pas d'authentification (app familiale, id aléatoire gardé sur le téléphone) ; ajouter un code d'accès si l'app devient publique.
import catalog from '../../categories.json';
import { norm, recoveryCode } from '../../lib/readers.js';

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

  // Un pseudo = une personne. Pris par un autre appareil : il faut son code de récupération pour le reprendre.
  const nk = 'n:' + norm(name), owner = await env.PREFS.get(nk);
  if (owner && owner !== b.id) {
    if (String(b.claim || '').trim().toUpperCase() !== recoveryCode(owner)) return json({ error: 'pseudo déjà pris', taken: true }, 409);
    await env.PREFS.delete('u:' + owner); // le profil passe sur ce nouvel appareil
  }
  if (!owner) { // anciennes inscriptions en double sous ce pseudo (avant l'index) : on les fusionne dans celle-ci
    let cursor;
    do {
      const page = await env.PREFS.list({ prefix: 'u:', cursor });
      for (const k of page.keys) {
        if (k.name === 'u:' + b.id) continue;
        const v = await env.PREFS.get(k.name, 'json');
        if (v && norm(v.name) === norm(name)) await env.PREFS.delete(k.name);
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
  }
  const prev = await env.PREFS.get('u:' + b.id, 'json'); // changement de pseudo : libérer l'ancien
  if (prev && norm(prev.name) !== norm(name) && await env.PREFS.get('n:' + norm(prev.name)) === b.id) await env.PREFS.delete('n:' + norm(prev.name));
  const rec = { name, cats, gold: b.gold, updated: new Date().toISOString() };
  await env.PREFS.put('u:' + b.id, JSON.stringify(rec));
  await env.PREFS.put(nk, b.id);
  return json(rec);
}

// Suppression de ses propres données (bouton « Supprimer mes données »).
export async function onRequestDelete({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'id invalide' }, 400);
  const prev = await env.PREFS.get('u:' + id, 'json');
  if (prev && await env.PREFS.get('n:' + norm(prev.name)) === id) await env.PREFS.delete('n:' + norm(prev.name));
  await env.PREFS.delete('u:' + id);
  return json({ ok: true });
}
