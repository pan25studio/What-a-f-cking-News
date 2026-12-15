let THEMES = {}, ORDER = [], GROUP = {}, CATALOG = null;
const PREFS_KEY = 'lefil-prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)); } catch { return null; } };
let prefs = loadPrefs();
const savePrefs = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {} }; // stockage parfois indisponible (aperçu Claude, navigation privée)
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
const fmt = n => String(n).replace('.', ',');

let editions = [], current = null, theme = 'mine', lastData = null, READERS = {};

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
  const words = (it.body || []).join(' ').split(/\s+/).length;
  return Math.max(1, Math.round(words / 200));
}

const PEOPLE = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="7" cy="7" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M1.8 16.5c.6-2.8 2.7-4.3 5.2-4.3s4.6 1.5 5.2 4.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="14" cy="7.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M14.5 12.3c2 .2 3.4 1.6 3.8 4.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const STAR = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" fill="currentColor"/></svg>';
const FLAME = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M10.6 1.5c.4 3-1.7 4.3-2.8 6-.7-1-1-2-1-3-2 1.8-3.3 4.2-3.3 6.8 0 3.8 2.9 6.7 6.5 6.7s6.5-2.9 6.5-6.7c0-4.4-3.2-7.6-5.9-9.8zm-.6 14.7c-1.6 0-2.8-1.2-2.8-2.8 0-1.8 1.4-2.9 2.5-4.3.3 1.1 1 1.8 1.8 2.5.8.6 1.3 1.2 1.3 1.8 0 1.6-1.2 2.8-2.8 2.8z" fill="currentColor"/></svg>';
const SPARK = '<svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true"><path d="M10 1.5l1.9 5.1 5.1 1.9-5.1 1.9L10 15.5l-1.9-5.1L3 8.5l5.1-1.9zM16 13l.8 2.2 2.2.8-2.2.8L16 19l-.8-2.2-2.2-.8 2.2-.8z" fill="currentColor"/></svg>';
const readersBtn = t => {
  const n = READERS[t]?.length;
  return n ? `<button class="readers" data-r="${esc(t)}" aria-haspopup="dialog" aria-label="${n} lecteur${n > 1 ? 's' : ''}, voir qui">${PEOPLE}${n}</button>` : '';
};

function card(it, i) {
  const host = it.media_url ? new URL(it.media_url).hostname.replace(/^www\./, '') : '';
  const im = it.image, ch = it.chart && CHARTS[it.chart.kind] ? it.chart : null;
  const ext = (u, label) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener">${label}</a>`;
  return `<section class="slide"><article class="card" style="--i:${i};--c:var(--g${GROUP[it.theme] ?? 0})" data-theme="${esc(it.theme)}">
    <div class="head${im ? ' hero' : ''}">
      ${im ? `<img src="${safeUrl(im.url)}" alt="${esc(im.alt)}" loading="lazy" decoding="async" onerror="this.closest('.head').classList.remove('hero');this.remove()">` : ''}
      <div class="meta"><span class="cat">${esc(THEMES[it.theme] || it.theme)}</span>${readersBtn(it.theme)}${it.theme === prefs?.gold ? `<span class="badge gold" title="Ta catégorie d'or" aria-label="Ta catégorie d'or">${STAR}</span>` : it.common ? `<span class="badge une" title="À la une pour tous" aria-label="À la une pour tous">${FLAME}</span>` : ''}</div>
      <h2>${esc(it.title)}</h2>
    </div>
    <p class="credit-line"><span class="ai" title="Texte rédigé par une IA à partir des sources citées">${SPARK}Rédigé par IA</span>${im ? ` · Photo : ${ext(im.credit_url, esc(im.credit))}${im.credit === im.source_name ? '' : ' · ' + esc(im.source_name)}` : ''}</p>
    <div class="body">
      ${it.subtitle ? `<h3>${esc(it.subtitle)}</h3>` : ''}
      <p class="sum">${esc(it.body[0])}</p>
      <div class="more" id="more-${i}">${it.body.slice(1).map(p => `<p>${esc(p)}</p>`).join('')}</div>
      <div class="info">
        <div class="fig"><b>${esc(it.figure.value)}</b><span>${esc(it.figure.label)}</span>${ext(it.figure.source.url, 'Source : ' + esc(it.figure.source.name))}</div>
      </div>
      <div class="more">
        ${ch ? `<div class="info chart"><p class="chart-cap">${esc(ch.caption)}</p>${CHARTS[ch.kind](ch)}</div>` : ''}
        ${it.media_url ? `<div class="links">${ext(it.media_url, 'Voir les photos sur ' + esc(host) + ' ↗').replace('<a ', '<a class="pill" ')}</div>` : ''}
        <div class="src"><h4>Sources</h4><ul>${(it.sources || []).map(x => `<li>${ext(x.url, esc(x.name))}</li>`).join('')}</ul>
        ${ch ? '<p class="credit">Graphique réalisé à partir des données des sources citées.</p>' : ''}</div>
      </div>
      <button class="toggle" aria-expanded="false" aria-controls="more-${i}"><span class="open-l">Lire la suite · ${readTime(it)} min</span><span class="close-l">Réduire</span></button>
    </div>
  </article>${i === 0 ? '<p class="hint" aria-hidden="true">Glisse vers le haut pour la suite</p>' : ''}</section>`;
}

function renderChips() {
  const all = [['mine', 'Pour moi'], ['all', "Toute l'édition"]];
  $('#chips').innerHTML = all.map(([k, v]) => `<button data-t="${k}" aria-pressed="${k === theme}">${v}</button>`).join('');
}

// Catégorie d'or toujours en premier, puis Good News ; décès du jour à la fin ; le reste dans l'ordre du catalogue.
const rank = t => t === prefs?.gold ? -2 : t === 'good-news' ? -1 : t === 'deces' ? 1e3 : ORDER.indexOf(t);

function renderFeed(data) {
  lastData = data;
  const items = data.items
    .filter(it => theme === 'all' || (theme === 'mine' ? it.theme === prefs?.gold || it.common : it.theme === theme))
    .sort((a, b) => rank(a.theme) - rank(b.theme));
  const feed = $('#feed');
  feed.innerHTML = items.length ? items.map(card).join('') + endSlide()
    : `<p class="empty">Rien dans tes catégories pour cette édition.<br>Chaque matin à 6h30, tu reçois ta catégorie d'or et 4 catégories « À la une », tirées au sort parmi les 5 plus suivies.<br><button class="pill" data-show-all>Voir toute l'édition</button></p>`;
  feed.setAttribute('aria-busy', 'false');
  feed.scrollTop = 0;
  watchSlides();
}

// Dernière carte : fin de l'édition, accès au classement et mentions.
const endSlide = () => `<section class="slide"><div class="card end">
  <div class="end-check" aria-hidden="true">✓</div>
  <h2>C'est tout pour aujourd'hui</h2>
  <p>Prochaine édition demain à 6h30.</p>
  ${theme === 'mine' ? '<button class="pill" data-show-all>Voir toute l\'édition</button>' : ''}
  <button class="pill" data-rank>Voir le classement des catégories</button>
  <p class="end-legal">Textes rédigés par une IA (Claude) à partir des sources citées, sans relecture humaine avant publication. Photos sous licence libre, créditées sur chaque news. <a href="mentions-legales.html">Mentions légales</a></p>
</div></section>`;

// Points de progression à droite (une carte = un écran, façon TikTok).
let slideObs;
function watchSlides() {
  const slides = [...document.querySelectorAll('#feed .slide')];
  $('#dots').innerHTML = slides.length > 1 ? slides.map(() => '<i></i>').join('') : '';
  slideObs?.disconnect();
  slideObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const n = slides.indexOf(e.target);
    [...$('#dots').children].forEach((d, k) => d.classList.toggle('on', k === n));
    if (n > 0) try { localStorage.setItem('wafn-swiped', '1'); document.body.classList.add('swiped'); } catch {}
  }), { root: $('#feed'), threshold: .6 });
  slides.forEach(s => slideObs.observe(s));
}

// Classement des catégories suivies (celles à 0 lecteur n'apparaissent pas) : top 5 en avant, puis le reste.
function renderRank() {
  const rows = Object.entries(READERS).map(([t, names]) => [t, names.length]).filter(([t, n]) => n > 0 && THEMES[t])
    .sort((a, b) => b[1] - a[1] || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  const max = rows[0]?.[1] || 1;
  let place = 0;
  const ranked = rows.map(([t, n], k) => { if (k === 0 || n !== rows[k - 1][1]) place = k + 1; return { t, n, place }; }); // ex aequo = même place
  const row = ({ t, n, place }, top) => `<button class="rk${top ? ' top' : ''}" data-r="${esc(t)}" style="--c:var(--g${GROUP[t] ?? 0});--w:${Math.round(n / max * 100)}%"
    aria-label="${place}e : ${esc(THEMES[t])}, ${n} lecteur${n > 1 ? 's' : ''}. Voir qui">
    <span class="rk-n${top && place <= 3 ? ' m' + place : ''}">${place}</span>
    <span class="rk-name">${esc(THEMES[t])}${top ? `<small>${esc(CATALOG.groups[GROUP[t]]?.name || '')}</small>` : ''}</span>
    <span class="rk-c">${PEOPLE}${n}</span></button>`;
  $('#rankList').innerHTML = !ranked.length ? '<p class="empty">Personne n\'a encore choisi de catégorie.</p>'
    : `<div class="rk-top">${ranked.slice(0, 5).map(r => row(r, true)).join('')}</div>`
      + (ranked.length > 5 ? `<h3 class="rk-h">Les autres</h3><div class="rk-rest">${ranked.slice(5).map(r => row(r, false)).join('')}</div>` : '');
}
function openRank() { renderRank(); $('#rankDlg').showModal(); }

function longDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

async function show(date, ed) {
  const avail = editions.filter(e => e.date === date).map(e => e.edition);
  if (!avail.length) return;
  if (!avail.includes(ed)) ed = avail.includes('soir') ? 'soir' : avail[0];
  current = { date, edition: ed };
  history.replaceState(null, '', `#${date}/${ed}`);
  $('#dateline').textContent = longDate(date);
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
      ? `<button data-d="${iso}" ${current?.date === iso ? 'aria-current="date"' : ''}>${d.getDate()}</button>`
      : `<span>${d.getDate()}</span>`;
  }
  $('#calGrid').innerHTML = html;
}

// ---------- events ----------
$('#chips').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  theme = b.dataset.t; renderChips();
  renderFeed(lastData); window.scrollTo({ top: 0, behavior: 'smooth' });
});
// ---------- notifications ----------
function info(title, text, ask = false) {
  $('#infoTitle').textContent = title; $('#infoText').textContent = text; $('#infoActions').hidden = !ask;
  if (!$('#infoDlg').open) $('#infoDlg').showModal();
}
$('#infoYes').onclick = () => enablePush();
$('#infoNo').onclick = () => $('#infoDlg').close();
$('#infoClose').onclick = () => $('#infoDlg').close();
$('#infoDlg').addEventListener('click', e => { if (e.target === $('#infoDlg')) $('#infoDlg').close(); });
const b64ToBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0));
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
async function paintBell() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const on = !!(await reg?.pushManager?.getSubscription());
  $('#bellBtn').classList.toggle('on', on);
  return on;
}
$('#bellBtn').onclick = () => enablePush();
async function enablePush() {
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) {
    return info('Notifications', /iPhone|iPad/.test(navigator.userAgent) && !standalone()
      ? "Ajoute d'abord l'app à ton écran d'accueil (bouton Partager → « Sur l'écran d'accueil »), ouvre-la depuis l'icône, puis touche à nouveau la cloche."
      : "Ton navigateur ne permet pas les notifications. Essaie depuis l'app installée sur l'écran d'accueil.");
  }
  if (await paintBell()) return info('Notifications activées', 'Tu reçois une notification chaque matin dès que tes news sont prêtes. Pour les couper : Réglages du téléphone → Notifications → What a f*cking-News.');
  try {
    if (await Notification.requestPermission() !== 'granted') return info('Notifications refusées', 'Tu peux les autoriser plus tard dans les réglages du téléphone, rubrique Notifications.');
    const reg = await navigator.serviceWorker.ready;
    const { pub } = await getJSON('api/push');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(pub) });
    const r = await fetch('api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub) });
    if (!r.ok) throw new Error(r.status);
    await paintBell();
    info('C\'est noté !', 'Tu recevras une notification chaque matin vers 6h30, dès que tes news sont prêtes.');
  } catch { info('Oups', "L'activation n'a pas marché. Réessaie depuis l'app installée sur l'écran d'accueil."); }
}

// ---------- suppression de ses données ----------
$('#pkDelete').onclick = async () => {
  if (!prefs) return;
  try { await fetch('api/prefs?id=' + encodeURIComponent(prefs.id), { method: 'DELETE' }); } catch {}
  try { localStorage.removeItem(PREFS_KEY); } catch {}
  location.reload();
};

$('#readersClose').onclick = () => $('#readersDlg').close();
$('#readersDlg').addEventListener('click', e => { if (e.target === $('#readersDlg')) $('#readersDlg').close(); });
function showReaders(t) {
  const names = READERS[t] || [];
  $('#readersTitle').textContent = `${names.length} lecteur${names.length > 1 ? 's' : ''} · ${THEMES[t] || t}`;
  $('#readersList').innerHTML = names.map(n => `<li>${esc(n)}${n === prefs?.name ? ' <span>(toi)</span>' : ''}</li>`).join('');
  $('#readersDlg').showModal();
}
$('#calBtn').onclick = () => { renderCalendar(); $('#cal').showModal(); };
$('#calClose').onclick = () => $('#cal').close();
$('#cal').addEventListener('click', e => {
  if (e.target === $('#cal')) return $('#cal').close();
  const b = e.target.closest('button[data-d]');
  if (b) { $('#cal').close(); show(b.dataset.d, current.edition); }
});

// ---------- choix des catégories ----------
function renderPicker() {
  const sel = new Set(prefs?.cats || []);
  $('#pkName').value = prefs?.name || '';
  $('#pkGroups').innerHTML = CATALOG.groups.map((g, gi) => `<section style="--c:var(--g${gi})"><h3>${esc(g.name)}</h3><div class="pills">${
    g.cats.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${sel.has(c.id)}">${esc(c.name)}<span class="cnt"></span></button>`).join('')}</div></section>`).join('');
  paintCounts();
  updatePicker();
}
// petit chiffre sur chaque catégorie de l'écran de choix : combien de lecteurs la suivent déjà
function paintCounts() {
  for (const b of document.querySelectorAll('#pkGroups button[data-c]')) {
    const n = READERS[b.dataset.c]?.length || 0;
    const s = b.querySelector('.cnt');
    s.textContent = n || ''; s.title = n ? `${n} lecteur${n > 1 ? 's' : ''}` : '';
  }
}
function updatePicker() {
  const chosen = [...document.querySelectorAll('#pkGroups [aria-pressed=true]')].map(b => b.dataset.c);
  const n = chosen.length, g = $('#pkGold'), keep = g.value || prefs?.gold || '';
  g.innerHTML = n ? '<option value="">Choisis-la ici</option>' + chosen.map(c => `<option value="${c}">${esc(THEMES[c])}</option>`).join('')
    : '<option value="">Coche tes catégories ↓</option>';
  g.value = chosen.includes(keep) ? keep : '';
  const pinOk = /^\d{4}$/.test($('#pkPin').value) || (prefs?.hasPin && !$('#pkPin').value);
  const ok = n >= CATALOG.min && n <= CATALOG.max && $('#pkName').value.trim() && g.value && pinOk;
  $('#pkCount').textContent = !pinOk && n >= CATALOG.min && g.value ? 'Choisis ton code à 4 chiffres en haut' : n < CATALOG.min ? `${n}/${CATALOG.max} · encore ${CATALOG.min - n}` : !g.value ? "Choisis ta catégorie d'or en haut" : `${n}/${CATALOG.max} catégories`;
  $('#pkSave').disabled = !ok;
  for (const b of document.querySelectorAll('#pkGroups [aria-pressed=false]')) b.disabled = n >= CATALOG.max;
}
async function syncPrefs() {
  try {
    const r = await fetch('api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(prefs) });
    prefs.synced = r.ok;
    if (r.status === 400 && (await r.json()).needPin) askPin(); // ancien profil sans code
  } catch { prefs.synced = false; } // hors ligne : on réessaie au prochain lancement
  savePrefs();
}
$('#pkGroups').addEventListener('click', e => {
  const b = e.target.closest('button[data-c]'); if (!b) return;
  b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); updatePicker();
});
$('#pkName').addEventListener('input', updatePicker);
$('#pkPin').addEventListener('input', () => { $('#pkPin').value = $('#pkPin').value.replace(/\D/g, ''); updatePicker(); });
const pkMsg = t => { $('#pkMsg').textContent = t; $('#pkMsg').hidden = !t; if (t) $('#pkMsg').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
function openPicker(msg = '') {
  renderPicker(); $('#pkDelete').hidden = !prefs; $('#pkPin').value = '';
  $('#pkPin').placeholder = prefs?.hasPin ? '•••• (inchangé)' : '••••';
  $('#pkLogin').hidden = !!prefs?.hasPin; pkMsg(msg); updatePicker();
  if (!$('#picker').open) $('#picker').showModal();
}
const askPin = () => openPicker('Nouveau : choisis un code à 4 chiffres. Avec ton pseudo, il te permet de retrouver ton profil sur un autre téléphone.');
$('#pkLogin').onclick = async () => {
  const name = $('#pkName').value.trim(), pin = $('#pkPin').value;
  if (!name || !/^\d{4}$/.test(pin)) return pkMsg('Tape ton pseudo et ton code à 4 chiffres, puis appuie ici.');
  let r;
  try { r = await fetch('api/prefs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, pin }) }); }
  catch { return pkMsg('Pas de connexion. Réessaie.'); }
  const v = await r.json();
  if (!r.ok) return pkMsg(v.error);
  const firstTime = !prefs;
  prefs = { ...v, synced: true }; savePrefs();
  $('#picker').close(); theme = 'mine'; renderChips(); if (lastData) renderFeed(lastData);
  if (firstTime) setTimeout(() => info('Une notif chaque matin ?', 'Reçois « Tes news du jour sont prêtes » vers 6h30, dès que ton édition est publiée. Tu pourras les couper quand tu veux.', true), 500);
};
$('#pkGold').addEventListener('change', updatePicker);
$('#pkSave').onclick = async () => {
  const cats = [...document.querySelectorAll('#pkGroups [aria-pressed=true]')].map(b => b.dataset.c);
  const firstTime = !prefs;
  const next = { id: prefs?.id || crypto.randomUUID(), name: $('#pkName').value.trim(), cats, gold: $('#pkGold').value };
  const pin = $('#pkPin').value;
  $('#pkSave').disabled = true;
  let r = null, v = {};
  try { r = await fetch('api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...next, pin }) }); v = await r.json(); } catch {}
  $('#pkSave').disabled = false;
  if (r?.status === 409) return pkMsg("Ce pseudo est déjà pris. Si c'est toi (sur un autre téléphone), tape ton code et appuie sur « Me connecter » ci-dessous. Sinon, choisis un autre pseudo.");
  if (r && !r.ok) return pkMsg(v.error || 'Erreur, réessaie.');
  if (!r && firstTime) return pkMsg('Pas de connexion : il en faut une pour créer ton profil.');
  prefs = { ...next, hasPin: v.hasPin ?? prefs?.hasPin, synced: !!r?.ok }; // hors ligne : réessayé au prochain lancement
  savePrefs();
  $('#picker').close(); theme = 'mine'; renderChips(); if (lastData) renderFeed(lastData);
  if (firstTime) setTimeout(() => info('Une notif chaque matin ?', 'Reçois « Tes news du jour sont prêtes » vers 6h30, dès que ton édition est publiée. Tu pourras les couper quand tu veux.', true), 500);
  getJSON('api/readers').then(x => { READERS = x; if (lastData) renderFeed(lastData); }).catch(() => {});
};
$('#pkShare').onclick = () => navigator.share
  ? navigator.share({ title: 'What a f*cking-News', text: "L'actu du jour, matin et soir, sur les sujets que tu choisis.", url: location.origin + location.pathname }).catch(() => {})
  : navigator.clipboard?.writeText(location.origin + location.pathname).then(() => { $('#pkShare').textContent = 'Lien copié'; });
$('#prefsBtn').onclick = () => openPicker();
$('#rankBtn').onclick = openRank;
$('#rankClose').onclick = () => $('#rankDlg').close();
$('#rankDlg').addEventListener('click', e => {
  if (e.target === $('#rankDlg')) return $('#rankDlg').close();
  const r = e.target.closest('.rk'); if (r) showReaders(r.dataset.r);
});
try { if (localStorage.getItem('wafn-swiped')) document.body.classList.add('swiped'); } catch {}
$('#picker').addEventListener('cancel', e => { if (!prefs) e.preventDefault(); }); // premier lancement : choix obligatoire
$('#feed').addEventListener('click', e => {
  if (e.target.closest('[data-show-all]')) { theme = 'all'; renderChips(); renderFeed(lastData); }
  if (e.target.closest('[data-rank]')) return openRank();
  const r = e.target.closest('.readers');
  if (r) return showReaders(r.dataset.r);
  const t = e.target.closest('.toggle');
  if (t) {
    const card = t.closest('.card'), open = card.classList.toggle('open');
    t.setAttribute('aria-expanded', open);
    if (!open) card.scrollTo({ top: 0, behavior: 'smooth' }); // en refermant, on revient au début de la carte
  }
});

// fin de l'écran d'accueil : on laisse l'animation se jouer, puis fondu
const SPLASH_MS = matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 1900;
setTimeout(() => { const s = $('#splash'); s.classList.add('out'); setTimeout(() => s.remove(), 500); }, SPLASH_MS);

(async function init() {
  CATALOG = await getJSON('categories.json');
  ORDER = CATALOG.groups.flatMap(g => g.cats.map(c => c.id));
  THEMES = Object.fromEntries(CATALOG.groups.flatMap(g => g.cats.map(c => [c.id, c.name])));
  GROUP = Object.fromEntries(CATALOG.groups.flatMap((g, gi) => g.cats.map(c => [c.id, gi])));
  renderChips();
  getJSON('api/readers').then(r => { READERS = r; paintCounts(); if (lastData) renderFeed(lastData); }).catch(() => {}); // aperçu Claude : pas d'API, pas de compteur
  if (prefs) { // profil effacé côté serveur (remise à zéro, suppression) : on repart de l'inscription
    try { const r = await fetch('api/prefs?id=' + prefs.id); if (r.status === 404) { prefs = null; try { localStorage.removeItem('lefil-prefs'); } catch {} } } catch {}
  }
  if (prefs) fetch('api/admin?check&id=' + prefs.id).then(r => { $('#adminBtn').hidden = !r.ok; }).catch(() => {}); // bouton admin : seulement si le serveur reconnaît le profil Louis
  if (!prefs) setTimeout(() => openPicker(), SPLASH_MS); // après l'écran d'accueil
  else if (!prefs.hasPin) setTimeout(() => syncPrefs().then(() => { if (!prefs.hasPin && !$('#picker').open) askPin(); }), SPLASH_MS);
  else if (!prefs.synced) syncPrefs();
  navigator.serviceWorker?.register('sw.js').then(paintBell).catch(() => {}); // refusé dans l'aperçu Claude : sans conséquence
  let loadedAt = '';
  try { const ix = await getJSON('data/index.json'); editions = ix.editions; loadedAt = ix.updated; } catch { editions = []; }
  // l'app reste en mémoire sur iPhone : au retour (ex. après la notif), on recharge si une édition est sortie entre-temps
  // signe de vie pour le compteur « en ligne » de la page admin : au retour dans l'app, puis toutes les 2 min
  const ping = () => prefs && document.visibilityState === 'visible' && fetch('api/prefs?id=' + prefs.id).catch(() => {});
  setInterval(ping, 120000);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    ping();
    try { if ((await getJSON('data/index.json')).updated !== loadedAt) location.reload(); } catch {}
  });
  if (!editions.length) { $('#feed').innerHTML = '<p class="empty">Pas encore d\'édition.<br>Tes premières news arrivent bientôt, puis chaque matin à 6h30.</p>'; return; }
  const [hd, he] = location.hash.slice(1).split('/');
  const first = editions[0];
  show(editions.some(e => e.date === hd) ? hd : first.date, he || first.edition);
})();
