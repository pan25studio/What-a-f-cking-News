// Envoie « Tes news du jour sont prêtes » à tous les abonnés, une seule fois par édition.
// Appelé par la tâche planifiée après publication : GET /api/notify?d=AAAA-MM-JJ
// Notification sans contenu chiffré : le téléphone affiche le texte prévu dans sw.js.
import { vapid, sendPush } from '../../lib/webpush.js';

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
      const res = await sendPush(s.endpoint, v);
      if (res === 'ok') sent++;
      else if (res === 'gone') { gone++; await env.PREFS.delete(k.name); } // téléphone désabonné
      else failed++;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return new Response(`notifications envoyées : ${sent} · abonnements expirés supprimés : ${gone} · échecs : ${failed}`);
}
