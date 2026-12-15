// Notifications Web Push.
//  GET  : clé publique VAPID (créée et gardée dans le KV au premier appel : aucun secret ne passe par un humain).
//  POST : enregistre l'abonnement d'un téléphone.
import { vapid, subKey } from '../../lib/webpush.js';
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export async function onRequestGet({ env }) {
  return json({ pub: (await vapid(env)).pub });
}

export async function onRequestPost({ request, env }) {
  let s;
  try { s = await request.json(); } catch { return json({ error: 'JSON invalide' }, 400); }
  let host;
  try { host = new URL(s.endpoint).hostname; } catch { return json({ error: 'abonnement invalide' }, 400); }
  // seuls les services de notification des navigateurs sont acceptés
  if (!/(^|\.)(push\.apple\.com|googleapis\.com|mozilla\.com|windows\.com|mozaws\.net)$/.test(host)) return json({ error: 'service inconnu' }, 400);
  const uid = /^[a-z0-9-]{8,64}$/.test(s.uid || '') ? s.uid : undefined; // profil du téléphone, pour recevoir les news envoyées par un proche
  await env.PREFS.put(await subKey(s.endpoint), JSON.stringify({ endpoint: s.endpoint, uid, at: new Date().toISOString() }));
  return json({ ok: true });
}
