// Lecteurs enregistrés, un seul par pseudo (le plus récent l'emporte : ancien appareil, ancienne inscription).
export const norm = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
// Code de récupération : 6 caractères tirés de l'identifiant, affiché dans les réglages de l'appareil d'origine.
export const recoveryCode = id => String(id).replace(/-/g, '').slice(-6).toUpperCase();

export async function listReaders(env) {
  const byName = new Map();
  let cursor;
  do {
    const page = await env.PREFS.list({ prefix: 'u:', cursor });
    for (const k of page.keys) {
      const v = await env.PREFS.get(k.name, 'json');
      if (!v) continue;
      const n = norm(v.name), prev = byName.get(n);
      if (!prev || (v.updated || '') > (prev.updated || '')) byName.set(n, { ...v, id: k.name.slice(2) });
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return [...byName.values()];
}
