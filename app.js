const THEMES = {
  'good-news': 'Good News', ia: 'IA', politique: 'Politique', economie: 'Économie', sport: 'NBA · Foot',
  'jeu-video': 'Jeu vidéo', design: 'Design graphique', photo: 'Photographie', deces: 'Le décès du jour'
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
const fmt = n => String(n).replace('.', ',');

let editions = [], current = null, theme = 'all';

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(r.status + ' ' + url);
  return r.json();
}

// ---------- charts (pure SVG, no library) ----------
function hbars(c) {
  const W = 340, row = 34, max = c.max || Math.max(...c.items.map(i => i.value)) * 1.1, x0 = 0;
  const H = c.items.length * row + (c.threshold ? 18 : 0);
  const sx = v => (v / max) * (W - 60);
  let g = c.items.map((it, k) => {
    const y = k * row + (c.threshold ? 18 : 0);
    return `<text x="0" y="${y + 11}">${esc(it.label)}</text>
      <rect class="track" x="${x0}" y="${y + 16}" width="${W - 60}" height="10" rx="5"/>
      <rect class="bar ${it.highlight ? 'hl' : ''}" x="${x0}" y="${y + 16}" width="${Math.max(4, sx(it.value))}" height="10" rx="5"/>
      <text class="val" x="${W}" y="${y + 25}" text-anchor="end">${fmt(it.value)}${esc(c.unit || '')}</text>`;
  }).join('');
  if (c.threshold) {
    const tx = sx(c.threshold.value);
    g += `<line class="thr" x1="${tx}" x2="${tx}" y1="12" y2="${H}"/><text x="${tx}" y="9" text-anchor="end">${esc(c.threshold.label)}</text>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.caption)}">${g}</svg>`;
}

function columns(c) {
  const W = 340, H = 172, n = c.items.length, bw = W / n * 0.5;
  const m = Math.max(...c.items.map(i => Math.abs(i.value)), 0.1);
  const mid = (H - 24) / 2, s = v => (v / m) * (mid - 28);
  const g = c.items.map((it, k) => {
    const cx = (k + 0.5) * W / n, h = s(it.value), y = h >= 0 ? mid - h : mid;
    const ty = h >= 0 ? mid - h - 6 : mid - h + 16;
    return `<rect class="bar ${it.highlight ? 'hl' : ''}" x="${cx - bw / 2}" y="${y}" width="${bw}" height="${Math.max(2, Math.abs(h))}" rx="4"/>
      <text class="val" x="${cx}" y="${ty}" text-anchor="middle">${it.value > 0 ? '+' : ''}${fmt(it.value)}${esc(c.unit || '')}</text>
      <text x="${cx}" y="${H}" text-anchor="middle">${esc(it.label)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.caption)}"><line class="axis" x1="0" x2="${W}" y1="${mid}" y2="${mid}"/>${g}</svg>`;
}

function lines(c) {
  const W = 340, H = 160, L = c.labels.length, top = 14, bot = 22;
  const max = Math.max(...c.series.flatMap(s => s.values)) * 1.05;
  const px = k => 16 + k * (W - 110) / (L - 1), py = v => top + (H - top - bot) * (1 - v / max);
  let g = c.labels.map((l, k) => `<line class="axis" x1="${px(k)}" x2="${px(k)}" y1="${top}" y2="${H - bot}"/><text x="${px(k)}" y="${H - 4}" text-anchor="middle">${esc(l)}</text>`).join('');
  // étiquettes de fin : écartées verticalement si les courbes finissent proches
  const ends = c.series.map(s => ({ s, y: py(s.values[L - 1]) })).sort((a, b) => a.y - b.y);
  ends.forEach((e, k) => { if (k && e.y - ends[k - 1].y < 15) e.y = ends[k - 1].y + 15; });
  ends.forEach(({ s, y }) => {
    const cls = s.highlight ? 'hl' : '';
    g += `<polyline class="ln ${cls}" points="${s.values.map((v, k) => px(k) + ',' + py(v)).join(' ')}"/>`;
    g += s.values.map((v, k) => `<circle class="pt ${cls}" cx="${px(k)}" cy="${py(v)}" r="3.5"/>`).join('');
    g += `<text class="val" x="${px(L - 1) + 10}" y="${y + 4}">${esc(s.name)} ${s.values[L - 1]}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.caption)}">${g}</svg>`;
}

const CHARTS = { hbars, columns, lines };

// ---------- rendering ----------
function readTime(it) {
  const words = [it.summary, ...(it.body || [])].join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

function visual(it) {
  if (it.chart && CHARTS[it.chart.kind]) {
    return `<div class="visual chart"><p class="chart-cap">${esc(it.chart.caption)}</p>${CHARTS[it.chart.kind](it.chart)}</div>`;
  }
  if (it.image) {
    return `<div class="visual"><img src="${safeUrl(it.image.url)}" alt="${esc(it.image.alt)}" loading="lazy" decoding="async"></div>`;
  }
  return '';
}

function card(it, i) {
  const host = it.media_url ? new URL(it.media_url).hostname.replace(/^www\./, '') : '';
  return `<article class="card" style="--i:${i}" data-theme="${esc(it.theme)}">
    ${visual(it)}
    <div class="body">
      <div class="meta"><span class="t">${esc(THEMES[it.theme] || it.theme)}</span><span>· ${readTime(it)} min</span></div>
      <div class="fig"><b>${esc(it.figure.value)}</b><span>${esc(it.figure.label)}</span>
        <a href="${safeUrl(it.figure.source.url)}" target="_blank" rel="noopener">Source : ${esc(it.figure.source.name)}</a></div>
      <h2>${esc(it.title)}</h2>
      <p class="sum">${esc(it.summary)}</p>
      <details><summary>Lire l'article</summary><div class="art">
        ${(it.body || []).map(p => `<p>${esc(p)}</p>`).join('')}
        ${it.media_url ? `<a class="photos" href="${safeUrl(it.media_url)}" target="_blank" rel="noopener">Voir les photos sur ${esc(host)} ↗</a>` : ''}
        ${it.image ? `<p class="credit">Photo : <a href="${safeUrl(it.image.credit_url)}?utm_source=le_fil&utm_medium=referral" target="_blank" rel="noopener">${esc(it.image.credit)}</a> sur <a href="${safeUrl(it.image.source_url)}?utm_source=le_fil&utm_medium=referral" target="_blank" rel="noopener">${esc(it.image.source_name)}</a></p>` : ''}
        ${it.chart ? `<p class="credit">Graphique réalisé à partir des données des sources citées.</p>` : ''}
        <div class="src"><h3>Sources</h3><ul>${(it.sources || []).map(s => `<li><a href="${safeUrl(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join('')}</ul></div>
      </div></details>
    </div>
  </article>`;
}

function renderChips() {
  const all = [['all', 'Tout'], ...Object.entries(THEMES)];
  $('#chips').innerHTML = all.map(([k, v]) => `<button data-t="${k}" aria-pressed="${k === theme}">${v}</button>`).join('');
}

function renderFeed(data) {
  const items = data.items.filter(it => theme === 'all' || it.theme === theme);
  const feed = $('#feed');
  feed.innerHTML = items.length ? items.map(card).join('') : '<p class="empty">Rien sur ce thème dans cette édition.</p>';
  feed.setAttribute('aria-busy', 'false');
}

function longDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

async function show(date, ed) {
  const avail = editions.filter(e => e.date === date).map(e => e.edition);
  if (!avail.length) return;
  if (!avail.includes(ed)) ed = avail.includes('soir') ? 'soir' : avail[0];
  current = { date, edition: ed };
  history.replaceState(null, '', `#${date}/${ed}`);
  for (const b of document.querySelectorAll('.seg button')) {
    b.disabled = !avail.includes(b.dataset.ed);
    b.setAttribute('aria-selected', b.dataset.ed === ed);
  }
  $('#dateline').textContent = `${longDate(date)} · édition du ${ed}`;
  $('#feed').setAttribute('aria-busy', 'true');
  try {
    renderFeed(await getJSON(`data/${date}-${ed}.json`));
  } catch {
    $('#feed').innerHTML = '<p class="empty">Impossible de charger cette édition. Vérifie ta connexion.</p>';
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderCalendar() {
  const byDate = {};
  editions.forEach(e => (byDate[e.date] ||= []).push(e.edition));
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 30);
  const pad = (start.getDay() + 6) % 7; // lundi = 0
  let html = '<span></span>'.repeat(pad);
  for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    const iso = d.toLocaleDateString('sv-SE'); // AAAA-MM-JJ en heure locale
    const eds = byDate[iso];
    html += eds
      ? `<button data-d="${iso}" ${current?.date === iso ? 'aria-current="date"' : ''}>${d.getDate()}<span class="dots">${eds.includes('matin') ? '<i class="dot m"></i>' : ''}${eds.includes('soir') ? '<i class="dot s"></i>' : ''}</span></button>`
      : `<span>${d.getDate()}</span>`;
  }
  $('#calGrid').innerHTML = html;
}

// ---------- events ----------
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  theme = b.dataset.t; renderChips();
  getJSON(`data/${current.date}-${current.edition}.json`).then(d => { renderFeed(d); window.scrollTo({ top: 0, behavior: 'smooth' }); });
});
document.querySelector('.seg').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b && !b.disabled) show(current.date, b.dataset.ed);
});
$('#calBtn').onclick = () => { renderCalendar(); $('#cal').showModal(); };
$('#calClose').onclick = () => $('#cal').close();
$('#cal').addEventListener('click', e => {
  if (e.target === $('#cal')) return $('#cal').close();
  const b = e.target.closest('button[data-d]');
  if (b) { $('#cal').close(); show(b.dataset.d, current.edition); }
});

(async function init() {
  renderChips();
  try {
    editions = (await getJSON('data/index.json')).editions;
  } catch {
    $('#feed').innerHTML = '<p class="empty">Pas encore d\'édition publiée.</p>'; return;
  }
  const [hd, he] = location.hash.slice(1).split('/');
  const first = editions[0];
  show(editions.some(e => e.date === hd) ? hd : first.date, he || first.edition);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
