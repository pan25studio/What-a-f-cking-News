// Préférences d'un lecteur, stockées dans le KV « PREFS » (binding à créer dans Cloudflare Pages).
import catalog from '../../categories.json';
import { norm } from '../../lib/readers.js';

const PIN = /^\d{4}$/;
// Dernier jour où le lecteur a ouvert l'app (une écriture par jour au plus).
async function seen(env, id) {
  const d = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  if (await env.PREFS.get('l:' + id) !== d) await env.PREFS.put('l:' + id, d);
}
const pub = (id, v) => ({ id, name: v.name, cats: v.cats, gold: v.gold, hasPin: !!v.pin });
async function hashPin(id, pin) { // salé par l'identifiant : le même code ne donne pas la même empreinte d'un profil à l'autre
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id + ':' + pin));
  return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
}

const VALID = new Set(catalog.groups.flatMap(g => g.cats.map(c => c.id)));
const ID = /^[a-z0-9-]{8,64}$/;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export async function onRequestGet({ request, env, waitUntil }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'id invalide' }, 400);
  const v = await env.PREFS.get('u:' + id, 'json');
  if (v) waitUntil(Promise.all([
    env.PREFS.put('s:' + id, '1', { expirationTtl: 300 }), // « en ligne » pendant 5 min (page admin)
    seen(env, id), // dernier jour d'ouverture, pour mettre en pause la catégorie d'or des absents
  ]));
  return v ? json(pub(id, v)) : json({ error: 'inconnu' }, 404);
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

  // Un pseudo = une personne, protégée par un code à 4 chiffres (pour la retrouver sur un autre téléphone).
  const nk = 'n:' + norm(name), owner = await env.PREFS.get(nk);
  if (owner && owner !== b.id) return json({ error: 'pseudo déjà pris', taken: true }, 409);
  const mine = await env.PREFS.get('u:' + b.id, 'json');
  const pin = String(b.pin || '');
  if (pin && !PIN.test(pin)) return json({ error: 'le code doit faire 4 chiffres' }, 400);
  if (!pin && !mine?.pin) return json({ error: 'choisis un code à 4 chiffres', needPin: true }, 400);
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
  const prev = mine; // changement de pseudo : libérer l'ancien
  if (prev && norm(prev.name) !== norm(name) && await env.PREFS.get('n:' + norm(prev.name)) === b.id) await env.PREFS.delete('n:' + norm(prev.name));
  const rec = { name, cats, gold: b.gold, pin: pin ? await hashPin(b.id, pin) : mine.pin, updated: new Date().toISOString() };
  await env.PREFS.put('u:' + b.id, JSON.stringify(rec));
  await env.PREFS.put(nk, b.id);
  return json(pub(b.id, rec));
}

// Connexion depuis un autre téléphone : pseudo + code → on renvoie l'identifiant et les choix du profil.
// 5 essais ratés par pseudo bloquent 15 minutes (un code à 4 chiffres se devine sinon en 10 000 essais).
export async function onRequestPut({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'JSON invalide' }, 400); }
  const n = norm(b.name), pin = String(b.pin || '');
  if (!n || !PIN.test(pin)) return json({ error: 'pseudo ou code invalide' }, 400);
  const tk = 't:' + n, tries = +(await env.PREFS.get(tk) || 0);
  if (tries >= 5) return json({ error: 'trop d’essais, réessaie dans 15 minutes' }, 429);
  const id = await env.PREFS.get('n:' + n), v = id && await env.PREFS.get('u:' + id, 'json');
  if (!v?.pin || v.pin !== await hashPin(id, pin)) {
    await env.PREFS.put(tk, String(tries + 1), { expirationTtl: 900 });
    return json({ error: v && !v.pin ? "ce profil n'a pas encore de code : choisis-en un sur ton premier téléphone" : 'pseudo ou code incorrect' }, 401);
  }
  await env.PREFS.delete(tk);
  return json(pub(id, v));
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
