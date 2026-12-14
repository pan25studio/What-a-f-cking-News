// Remise à zéro unique des comptes (pseudos, codes, choix). Les abonnements aux notifications et les clés VAPID restent.
// shortcut: endpoint temporaire, supprimé juste après usage.
const HASH = '4ecbb81b89997429dc9b8fb2c6ee49a7ddf0311ac78382116497febb55327bc8';
export async function onRequestPost({ request, env }) {
  const t = request.headers.get('x-reset') || '';
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (h !== HASH) return new Response('non', { status: 403 });
  let n = 0;
  for (const prefix of ['u:', 'n:', 't:', 'notified:']) {
    let cursor;
    do {
      const page = await env.PREFS.list({ prefix, cursor });
      for (const k of page.keys) { await env.PREFS.delete(k.name); n++; }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
  }
  return new Response(JSON.stringify({ deleted: n }), { headers: { 'content-type': 'application/json' } });
}
