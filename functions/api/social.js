// Le côté « entre nous » : réactions, « lu par », paris, news envoyées à un proche.
//  GET  ?d=AAAA-MM-JJ[&bets=id,id][&id=<profil>] : réactions et lectures du jour, votes des paris, news reçues
//  GET  ?ep=<abonnement push>                     : message en attente pour ce téléphone (lu par sw.js), puis effacé
//  GET  ?top=1                                    : news qui ont le plus fait réagir ces 7 derniers jours (pour le dimanche)
//  POST {id, d, theme, react} | {id, d, theme, read:true} | {id, bet, opt} | {id, to, d, theme, title}
// shortcut: lecture puis écriture d'un même document KV par jour, deux gestes à la même seconde peuvent s'écraser ;
//           sans gravité pour quelques proches, passer à Durable Objects si l'app grandit.
import { listReaders, norm } from '../../lib/readers.js';
import { vapid, sendPush, subKey } from '../../lib/webpush.js';

const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const DAY = /^\d{4}-\d{2}-\d{2}$/, THEME = /^[a-z0-9-]{1,40}$/, ID = /^[a-z0-9-]{8,64}$/;
export const REACTS = ['😮', '😂', '🤔', '😡'];
const TTL = 40 * 86400;

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  if (q.has('ep')) { // le téléphone vient de recevoir une notification : est-ce une news envoyée par un proche ?
    let k;
    try { new URL(q.get('ep')); k = 'pm:' + (await subKey(q.get('ep'))).slice(2); } catch { return json({}); }
    const m = await env.PREFS.get(k, 'json');
    if (m) await env.PREFS.delete(k);
    return json(m || {});
  }
  if (q.has('top')) {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.now() - i * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
      const so = await env.PREFS.get('so:' + d, 'json');
      for (const [theme, r] of Object.entries(so?.reacts || {})) out.push({ d, theme, n: Object.keys(r).length });
    }
    return json(out.sort((a, b) => b.n - a.n).slice(0, 5));
  }
  const d = q.get('d') || '';
  if (!DAY.test(d)) return json({ error: 'date invalide' }, 400);
  const so = await env.PREFS.get('so:' + d, 'json') || {};
  const bets = {};
  for (const b of (q.get('bets') || '').split(',').filter(x => DAY.test(x)).slice(0, 14)) bets[b] = await env.PREFS.get('bet:' + b, 'json') || {};
  const id = q.get('id') || '';
  const inbox = ID.test(id) ? await env.PREFS.get('in:' + id, 'json') || [] : [];
  return json({ reacts: so.reacts || {}, reads: so.reads || {}, bets, inbox });
}

export async function onRequestPost({ request, env }) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'JSON invalide' }, 400); }
  if (!ID.test(b.id || '')) return json({ error: 'profil invalide' }, 400);
  const me = await env.PREFS.get('u:' + b.id, 'json');
  if (!me) return json({ error: 'profil inconnu' }, 404);

  if ('bet' in b) { // pari : un vote par personne, modifiable jusqu'au résultat
    if (!DAY.test(b.bet) || ![0, 1].includes(b.opt)) return json({ error: 'pari invalide' }, 400);
    const votes = await env.PREFS.get('bet:' + b.bet, 'json') || {};
    votes[me.name] = b.opt;
    await env.PREFS.put('bet:' + b.bet, JSON.stringify(votes), { expirationTtl: TTL });
    return json(votes);
  }

  if (!DAY.test(b.d || '') || !THEME.test(b.theme || '')) return json({ error: 'news invalide' }, 400);

  if ('to' in b) { // « Envoie à… » : boîte de réception du proche + notification sur ses téléphones
    const title = String(b.title || '').slice(0, 120);
    const targets = (await listReaders(env)).filter(v => norm(v.name) === norm(b.to) && v.id !== b.id);
    if (!targets.length) return json({ error: 'personne introuvable' }, 404);
    const msg = { from: me.name, d: b.d, theme: b.theme, title, at: new Date().toISOString() };
    const v = await vapid(env);
    let pushed = 0, cursor;
    for (const t of targets) {
      const inbox = await env.PREFS.get('in:' + t.id, 'json') || [];
      await env.PREFS.put('in:' + t.id, JSON.stringify([msg, ...inbox].slice(0, 30)), { expirationTtl: TTL });
    }
    const ids = new Set(targets.map(t => t.id));
    do {
      const page = await env.PREFS.list({ prefix: 'p:', cursor });
      for (const k of page.keys) {
        const s = await env.PREFS.get(k.name, 'json');
        if (!s || !ids.has(s.uid)) continue;
        await env.PREFS.put('pm:' + k.name.slice(2), JSON.stringify(msg), { expirationTtl: 86400 });
        const res = await sendPush(s.endpoint, v, 3600);
        if (res === 'ok') pushed++;
        else if (res === 'gone') await env.PREFS.delete(k.name);
      }
      cursor = page.list_complete ? null : page.cursor;
    } while (cursor);
    return json({ ok: true, pushed });
  }

  const so = await env.PREFS.get('so:' + b.d, 'json') || { reacts: {}, reads: {} };
  if ('react' in b) { // une réaction par personne et par news ; la même une 2e fois = retirée
    if (b.react !== null && !REACTS.includes(b.react)) return json({ error: 'réaction inconnue' }, 400);
    const r = so.reacts[b.theme] ||= {};
    if (b.react === null || r[me.name] === b.react) delete r[me.name]; else r[me.name] = b.react;
  } else if (b.read) {
    const r = so.reads[b.theme] ||= [];
    if (!r.includes(me.name)) r.push(me.name);
  } else return json({ error: 'action inconnue' }, 400);
  await env.PREFS.put('so:' + b.d, JSON.stringify(so), { expirationTtl: TTL });
  return json({ reacts: so.reacts, reads: so.reads });
}
