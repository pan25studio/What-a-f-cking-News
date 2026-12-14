// Qui suit quelle catégorie : { "nba": ["Louis", "Isaure"], ... } (pseudos seulement, chacun une seule fois).
import { listReaders } from '../../lib/readers.js';

export async function onRequestGet({ env }) {
  const byCat = {};
  for (const v of await listReaders(env)) for (const c of v.cats) (byCat[c] ||= []).push(v.name);
  for (const c in byCat) byCat[c].sort((a, b) => a.localeCompare(b, 'fr'));
  return new Response(JSON.stringify(byCat), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
}
