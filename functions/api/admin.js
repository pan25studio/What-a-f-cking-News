// Page admin : réservée au profil « Louis » (son identifiant aléatoire, gardé sur ses téléphones, sert de clé).
// Renvoie tous les lecteurs, leurs catégories, l'empreinte de leur code (retrouvée dans admin.html) et qui est en ligne.
import { listReaders } from '../../lib/readers.js';

const ADMIN = 'louis'; // pseudo normalisé de l'admin, pas un secret
const json = (b, status = 200) => new Response(JSON.stringify(b), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
});

export async function onRequestGet({ request, env }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  const admin = await env.PREFS.get('n:' + ADMIN);
  if (!id || id !== admin) return json({ error: 'réservé à l’admin' }, 403);
  if (new URL(request.url).searchParams.has('check')) return json({ ok: true }); // l'app demande juste s'il faut montrer le bouton

  const online = new Set();
  let cursor;
  do { // clés « s: » posées par /api/prefs à chaque ouverture, effacées seules après 5 minutes
    const page = await env.PREFS.list({ prefix: 's:', cursor });
    for (const k of page.keys) online.add(k.name.slice(2));
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);

  const readers = (await listReaders(env))
    .map(v => ({ id: v.id, name: v.name, cats: v.cats, gold: v.gold, pin: v.pin || null, updated: v.updated, online: online.has(v.id) }))
    .sort((a, b) => b.online - a.online || a.name.localeCompare(b.name, 'fr'));
  return json({ total: readers.length, online: readers.filter(r => r.online).length, readers });
}
