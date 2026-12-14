// Envoie « Tes news du jour sont prêtes » à tous les abonnés, une seule fois par édition.
// Appelé par la tâche planifiée après publication : GET /api/notify?d=AAAA-MM-JJ
// Notification sans contenu chiffré : le téléphone affiche le texte prévu dans sw.js.
import { vapid, b64u } from '../../lib/webpush.js';

const enc = s => b64u(new TextEncoder().encode(s));

async function jwt(aud, v) {
  const key = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const data = enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' +
    enc(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://waf-news.pages.dev' }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(data));
  return data + '.' + b64u(sig);
}

export async function onRequestGet({ request, env }) {
  const d = new URL(request.url).searchParams.get('d') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Response('date invalide (AAAA-MM-JJ)', { status: 400 });
  // Pages renvoie la page d'accueil pour un fichier absent : on vérifie que c'est bien l'édition du jour.
  const ed = await env.ASSETS.fetch(new URL(`/data/${d}-matin.json`, request.url));
  let published = false;
  try { published = ed.ok && (await ed.json()).date === d; } catch {}
  if (!published) return new Response(`édition du ${d} pas encore publiée`, { status: 404 });
  if (await env.PREFS.get('notified:' + d)) return new Response(`déjà notifié pour le ${d}`);
  await env.PREFS.put('notified:' + d, '1', { expirationTtl: 3 * 86400 }); // posé avant l'envoi : pas de double notification

  const v = await vapid(env);
  let sent = 0, gone = 0, failed = 0, cursor;
  do {
    const page = await env.PREFS.list({ prefix: 'p:', cursor });
    for (const k of page.keys) {
      const s = await env.PREFS.get(k.name, 'json');
      if (!s) continue;
      const aud = new URL(s.endpoint).origin;
      let r;
      try { r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: '43200', Urgency: 'normal', Authorization: `vapid t=${await jwt(aud, v)}, k=${v.pub}`, 'Content-Length': '0' } }); }
      catch { failed++; continue; }
      if (r.ok) sent++;
      else if (r.status === 404 || r.status === 410) { gone++; await env.PREFS.delete(k.name); } // téléphone désabonné
      else failed++;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return new Response(`notifications envoyées : ${sent} · abonnements expirés supprimés : ${gone} · échecs : ${failed}`);
}
