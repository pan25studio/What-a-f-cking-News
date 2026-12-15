// Outils Web Push partagés par les fonctions /api/push et /api/notify.
export async function vapid(env) {
  const saved = await env.PREFS.get('vapid', 'json');
  if (saved) return saved;
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const v = { priv: await crypto.subtle.exportKey('jwk', kp.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)) };
  await env.PREFS.put('vapid', JSON.stringify(v));
  return v;
}
export const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const subKey = async endpoint => 'p:' + b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))).slice(0, 32);

// Notification sans contenu vers un abonnement ; renvoie 'ok' | 'gone' (désabonné, à supprimer) | 'fail'.
const enc = s => b64u(new TextEncoder().encode(s));
async function jwt(aud, v) {
  const key = await crypto.subtle.importKey('jwk', v.priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const data = enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' +
    enc(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://waf-news.pages.dev' }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(data));
  return data + '.' + b64u(sig);
}
export async function sendPush(endpoint, v, ttl = 43200) {
  let r;
  try { r = await fetch(endpoint, { method: 'POST', headers: { TTL: String(ttl), Urgency: 'normal', Authorization: `vapid t=${await jwt(new URL(endpoint).origin, v)}, k=${v.pub}`, 'Content-Length': '0' } }); }
  catch { return 'fail'; }
  return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'gone' : 'fail';
}
