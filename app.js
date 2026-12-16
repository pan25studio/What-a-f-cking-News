let THEMES = {}, ORDER = [], GROUP = {}, CATALOG = null;
const PREFS_KEY = 'lefil-prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)); } catch { return null; } };
let prefs = loadPrefs();
const savePrefs = () => {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch {} // stockage parfois indisponible (aperçu Claude, navigation privée)
  const b = document.getElementById('meBtn'); if (b) b.textContent = prefs ? prefs.name.trim().slice(0, 1).toUpperCase() : '?';
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
const fmt = n => String(n).replace('.', ',');

let N = 0, editions = [], current = null, theme = 'mine', lastData = null, READERS = {};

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

// Le texte entrecoupé des encadrés (chiffre clé, graphique, deux points de vue), répartis entre les paragraphes plutôt qu'empilés à la fin.
function flow(paras, boxes) {
  boxes = boxes.filter(Boolean);
  const at = boxes.map((_, k) => Math.max(1, Math.round((k + 1) * paras.length / (boxes.length + 1)))); // après quel paragraphe
  let out = '';
  paras.forEach((p, n) => { out += `<p>${esc(p)}</p>`; boxes.forEach((b, k) => { if (at[k] === n + 1) out += b; }); });
  boxes.forEach((b, k) => { if (at[k] > paras.length) out += b; });
  return out || boxes.join('');
}

function card(it, i) {
  const host = it.media_url ? new URL(it.media_url).hostname.replace(/^www\./, '') : '';
  const im = it.image, ch = it.chart && CHARTS[it.chart.kind] ? it.chart : null;
  const ext = (u, label) => `<a href="${safeUrl(u)}" target="_blank" rel="noopener">${label}</a>`;
  return `<section class="slide"><article class="card open" style="--i:${i};--p:var(--g${GROUP[it.theme] ?? 0})" data-theme="${esc(it.theme)}">
    <div class="head${im ? ' hero' : ''}">
      ${im ? `<img src="${safeUrl(im.url)}" alt="${esc(im.alt)}" loading="lazy" decoding="async" onerror="if(!this.dataset.retry){this.dataset.retry=1;setTimeout(()=>this.src=this.src,2500)}else{this.closest('.head').classList.remove('hero');this.remove()}">` : ''}
      <div class="meta"><span class="cat">${esc(THEMES[it.theme] || it.theme)}</span>${readersBtn(it.theme)}<span class="read-by" role="img" data-s="${esc(it.theme)}"></span>${it.theme === prefs?.gold ? `<span class="badge gold" title="Ta catégorie d'or" aria-label="Ta catégorie d'or">${STAR}</span>` : it.common ? `<span class="badge une" title="À la une pour tous" aria-label="À la une pour tous">${FLAME}</span>` : ''}</div>
      <h2>${esc(it.title)}</h2>
      <button class="like" data-like="${esc(it.theme)}" aria-pressed="false" aria-label="J'aime"><span class="hrt" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 20.5s-7.5-4.35-9.5-9.2C1.2 8 3.3 4.5 6.9 4.5c2.1 0 3.9 1.2 5.1 3 1.2-1.8 3-3 5.1-3 3.6 0 5.7 3.5 4.4 6.8-2 4.85-9.5 9.2-9.5 9.2z"/></svg></span><b></b></button>
    </div>
    <p class="credit-line"><span class="ai" title="Texte rédigé par une IA à partir des sources citées">${SPARK}Rédigé par IA</span>${im ? ` · Photo : ${ext(im.credit_url, esc(im.credit))}${im.credit === im.source_name ? '' : ' · ' + esc(im.source_name)}` : ''}</p>
    <div class="body">
      <div class="info key"><div class="fig"><b>${esc(it.figure.value)}</b><span>${esc(it.figure.label)}</span>${ext(it.figure.source.url, 'Source : ' + esc(it.figure.source.name))}</div></div>
      ${it.subtitle ? `<h3>${esc(it.subtitle)}</h3>` : ''}
      ${it.bullets?.length ? `<ul class="bullets">${it.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
      <p class="sum">${esc(it.body[0])}</p>
      ${it.sources?.length ? `<p class="src-line"><span>Sources</span>${it.sources.slice(0, 3).map(x => ext(x.url, esc(x.name))).join('')}</p>` : ''}
      <div class="more">${flow(it.body.slice(1), [
        ch && `<div class="info chart"><p class="chart-cap">${esc(ch.caption)}</p>${CHARTS[ch.kind](ch)}</div>`,
        it.views?.length === 2 && `<div class="views"><h4>Deux points de vue</h4>${it.views.map(v => `<div><b>${esc(v.who)}</b><p>${esc(v.text)}</p></div>`).join('')}</div>`])}
        ${it.media_url ? `<div class="links">${ext(it.media_url, 'Voir les photos sur ' + esc(host) + ' ↗').replace('<a ', '<a class="pill" ')}</div>` : ''}
        <div class="src"><h4>Sources</h4><ul>${(it.sources || []).map(x => `<li>${ext(x.url, esc(x.name))}</li>`).join('')}</ul>
        ${ch ? '<p class="credit">Graphique réalisé à partir des données des sources citées.</p>' : ''}</div>
      </div>
      <div class="social" data-s="${esc(it.theme)}"></div>
    </div>
  </article>${i === 0 ? '<p class="hint" aria-hidden="true">Glisse vers la gauche pour la news suivante</p>' : ''}</section>`;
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
  N = items.length;
  feed.innerHTML = items.length ? items.map(card).join('') + endSlide()
    : `<p class="empty">Rien dans tes catégories pour cette édition.<br>Chaque matin à 6h30, tu reçois ta catégorie d'or et 4 catégories « À la une », tirées au sort parmi les 5 plus suivies.<br><button class="pill" data-show-all>Voir toute l'édition</button></p>`;
  feed.setAttribute('aria-busy', 'false');
  feed.scrollLeft = 0;
  watchSlides(); paintSocial();
  data.items.forEach(it => { if (it.image?.url) new Image().src = it.image.url; }); // passe par le service worker : photos dispo hors ligne
  document.querySelectorAll('#feed .card[data-theme]').forEach(c => { const im = c.querySelector('.head img'); if (im) tint(c, im.getAttribute('src')); });
}

// Dernière carte : fin de l'édition, accès au classement et mentions.
const endSlide = () => `<section class="slide"><div class="card end">
  <div class="end-check" aria-hidden="true">✓</div>
  <h2>C'est tout pour aujourd'hui</h2>
  <p>Prochaine édition demain à 6h30.</p>
  ${theme === 'mine' ? '<button class="pill" data-show-all>Voir toute l\'édition</button>' : ''}
  <button class="pill" data-go="usView">Entre nous : réactions, paris, classement</button>
  <p class="end-legal">Textes rédigés par une IA (Claude) à partir des sources citées, sans relecture humaine avant publication. Photos sous licence libre, créditées sur chaque news. <a href="mentions-legales.html">Mentions légales</a></p>
</div></section>`;

// Points de progression à droite (une carte = un écran, façon TikTok).
let slideObs;
function watchSlides() {
  const slides = [...document.querySelectorAll('#feed .slide')];
  $('#dots').innerHTML = slides.length > 1 ? slides.map(() => '<i></i>').join('') : '';
  slideObs?.disconnect();
  slideObs = new IntersectionObserver(es => es.forEach(e => {
    if (e.intersectionRatio < .6) return; // la carte qui sort (encore à moitié visible) ne reprend pas la main
    const n = slides.indexOf(e.target);
    if (e.target.classList.contains('active')) return;
    [...$('#dots').children].forEach((d, k) => d.classList.toggle('on', k <= n));
    slides.forEach((s, k) => s.classList.toggle('active', k === n));
    countUp(e.target.querySelector('.fig b'));
    if (n > 0) try { localStorage.setItem('wafn-swiped', '1'); document.body.classList.add('swiped'); } catch {}
    const t = e.target.querySelector('.card[data-theme]')?.dataset.theme;
    if (t) setTimeout(() => { if (slides[n]?.isConnected && Math.abs(slides[n].getBoundingClientRect().left - $('#feed').getBoundingClientRect().left) < 40) markRead(t); }, 2000);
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


function longDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

async function show(date, ed, focus) {
  const avail = editions.filter(e => e.date === date).map(e => e.edition);
  if (!avail.length) return;
  if (!avail.includes(ed)) ed = avail.includes('soir') ? 'soir' : avail[0];
  current = { date, edition: ed };
  history.replaceState(null, '', `#${date}/${ed}`);
  $('#dateline').textContent = longDate(date);
  $('#feed').setAttribute('aria-busy', 'true');
  try {
    renderFeed(await getJSON(`data/${date}-${ed}.json`));
    loadSocial();
    const sl = focus && [...document.querySelectorAll('#feed .card')].find(c => c.dataset.theme === focus);
    if (sl) sl.closest('.slide').scrollIntoView();
    else if (focus && theme !== 'all') { theme = 'all'; renderChips(); renderFeed(lastData); [...document.querySelectorAll('#feed .card')].find(c => c.dataset.theme === focus)?.closest('.slide').scrollIntoView(); }
  } catch {
    $('#feed').innerHTML = '<p class="empty">Impossible de charger cette édition. Vérifie ta connexion.</p>';
  }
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
  $('#bellState').textContent = on ? 'Activées' : 'Désactivées';
  if (on && prefs && !paintBell.linked) { // anciens abonnements : on les relie au profil pour « Envoie à… »
    paintBell.linked = true;
    fetch('api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...(await reg.pushManager.getSubscription()).toJSON(), uid: prefs.id }) }).catch(() => {});
  }
  return on;
}
$('#bellBtn').onclick = () => enablePush();
async function enablePush() {
  if (!('PushManager' in window) || !('serviceWorker' in navigator)) {
    return info('Notifications', /iPhone|iPad/.test(navigator.userAgent) && !standalone()
      ? "Ajoute d'abord l'app à ton écran d'accueil (bouton Partager → « Sur l'écran d'accueil »), ouvre-la depuis l'icône, puis touche à nouveau la cloche."
      : "Ton navigateur ne permet pas les notifications. Essaie depuis l'app installée sur l'écran d'accueil.");
  }
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const where = ios ? 'Ouvre Réglages → Notifications → What a f*cking-News, puis active « Autoriser les notifications ».'
    : "Appuie longuement sur l'icône de l'app → Infos sur l'appli → Notifications, puis active-les.";
  if (!('Notification' in window)) return info('Notifications', "Ajoute d'abord l'app à ton écran d'accueil, ouvre-la depuis l'icône, puis touche à nouveau ce bouton.");
  // une page web ne peut pas ouvrir les Réglages du téléphone : si l'accès a été refusé une fois, seul ce chemin le rétablit
  if (Notification.permission === 'denied') return info('Notifications bloquées', where);
  try {
    // demandé tout de suite, dans le geste : sur iPhone, la moindre attente avant fait échouer la demande sans rien afficher
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return info('Notifications refusées', where);
    if (await paintBell()) return info('Notifications activées', 'Tu reçois une notification chaque matin dès que tes news sont prêtes. Pour les couper : ' + where.replace('active « Autoriser les notifications »', 'désactive-les').replace('puis active-les', 'puis coupe-les'));
    const reg = await navigator.serviceWorker.ready;
    const { pub } = await getJSON('api/push');
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(pub) });
    const r = await fetch('api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...sub.toJSON(), uid: prefs?.id }) });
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
$('#calGrid').addEventListener('click', e => {
  const b = e.target.closest('button[data-d]');
  if (b) { go('feed'); show(b.dataset.d, current.edition); }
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
$('#shareBtn').onclick = $('#pkShare').onclick = () => navigator.share
  ? navigator.share({ title: 'What a f*cking-News', text: "L'actu du jour, matin et soir, sur les sujets que tu choisis.", url: location.origin + location.pathname }).catch(() => {})
  : navigator.clipboard?.writeText(location.origin + location.pathname).then(() => { $('#pkShare').textContent = 'Lien copié'; });
$('#prefsBtn').onclick = () => { $('#meDlg').close(); openPicker(); };
$('#meBtn').onclick = () => { $('#meCats').textContent = prefs ? `${prefs.cats.length} choisies` : ''; paintBell(); paintSound(); $('#meDlg').showModal(); };
$('#streak').onclick = () => info(`Série : ${SOCIAL.streak} jour${SOCIAL.streak > 1 ? 's' : ''} 🔥`, "Chaque jour où tu lis au moins une news, ta série augmente. Un jour manqué par semaine est pardonné.");
$('#soundBtn').onclick = () => { try { localStorage.getItem('wafn-mute') ? localStorage.removeItem('wafn-mute') : localStorage.setItem('wafn-mute', '1'); } catch {} paintSound(); sfx('like'); };
const paintSound = () => { let m = false; try { m = !!localStorage.getItem('wafn-mute'); } catch {} $('#soundState').textContent = m ? 'Coupés' : 'Activés'; };
$('#meClose').onclick = () => $('#meDlg').close();
$('#sendClose').onclick = () => $('#sendDlg').close();
$('#emojiClose').onclick = () => $('#emojiDlg').close();
for (const d of ['#meDlg', '#sendDlg', '#emojiDlg']) $(d).addEventListener('click', e => { if (e.target === $(d)) $(d).close(); });
$('#tabbar').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (b) { go(b.dataset.v); } });
$('#usView').addEventListener('click', e => {
  const r = e.target.closest('.rk'); if (r) return showReaders(r.dataset.r);
  const v = e.target.closest('[data-bet]'); if (v) return bet(v.dataset.bet, +v.dataset.opt);
  const o = e.target.closest('[data-open]'); if (o) { const [d, t] = o.dataset.open.split('/'); go('feed'); show(d, 'matin', t); }
});

try { if (localStorage.getItem('wafn-swiped')) document.body.classList.add('swiped'); } catch {}
$('#picker').addEventListener('cancel', e => { if (!prefs) e.preventDefault(); }); // premier lancement : choix obligatoire
$('#feed').addEventListener('click', e => {
  if (e.target.closest('[data-show-all]')) { theme = 'all'; renderChips(); renderFeed(lastData); }
  const g = e.target.closest('[data-go]'); if (g) return go(g.dataset.go);
  const lk = e.target.closest('[data-like]'); if (lk) return like(lk.dataset.like, lk);
  const rb = e.target.closest('[data-react]'); if (rb) { burst(rb, rb.dataset.react); return react(rb.closest('.social').dataset.s, rb.dataset.react); }
  const ra = e.target.closest('[data-react-add]'); if (ra) return openEmoji(ra.closest('.social').dataset.s);
  const hd = e.target.closest('.head');
  if (hd && !e.target.closest('button,a')) { // double-tap sur la photo : ❤️
    const now = Date.now(), t = hd.closest('.card').dataset.theme;
    if (now - (hd._tap || 0) < 350) {
      hd._tap = 0;
      if (!(SOCIAL.likes?.[t] || []).includes(prefs?.name)) like(t, hd.querySelector('.like'));
      hd.insertAdjacentHTML('beforeend', '<span class="heart" aria-hidden="true"></span>');
      setTimeout(() => hd.querySelector('.heart')?.remove(), 1000);
    } else hd._tap = now;
  }
  const sb = e.target.closest('[data-send]'); if (sb) return openSend(sb.dataset.send);
  const r = e.target.closest('.readers');
  if (r) return showReaders(r.dataset.r);
});

// fin de l'écran d'accueil : on laisse l'animation se jouer, puis fondu
// ---------- couleur de la photo ----------
// La carte prend la couleur dominante (la plus vive, pas la moyenne) de sa photo ; sans CORS, on garde la couleur de la catégorie.
function tint(card, url) {
  const im = new Image(); im.crossOrigin = 'anonymous';
  im.onload = () => {
    try {
      const c = document.createElement('canvas'), W = c.width = 32, H = c.height = 32, x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0, W, H);
      const px = x.getImageData(0, 0, W, H).data, box = {};
      for (let i = 0; i < px.length; i += 4) {
        const [r, g, b] = [px[i], px[i + 1], px[i + 2]], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx < 25 || mn > 235) continue; // ni noir ni blanc
        const k = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5), sat = mx ? (mx - mn) / mx : 0;
        const o = box[k] ||= { n: 0, r: 0, g: 0, b: 0, s: 0 };
        o.n++; o.r += r; o.g += g; o.b += b; o.s += sat;
      }
      const best = Object.values(box).sort((a, b) => b.n * (.25 + b.s / b.n) - a.n * (.25 + a.s / a.n))[0];
      if (best) card.style.setProperty('--p', `rgb(${best.r / best.n | 0},${best.g / best.n | 0},${best.b / best.n | 0})`);
    } catch {} // image sans autorisation CORS : couleur de la catégorie
  };
  im.src = url;
}

// ---------- petits sons ----------
// Bruitages fournis par Louis (sfx/), joués par Web Audio : sans délai, et la hauteur varie selon l'emoji.
let AC; const BUF = {};
const FILES = ['like', 'react', 'off', 'send', 'streak', 'toggle', 'tab'];
const RATE = { '😮': 1.12, '😂': 1.25, '🤔': .9, '😡': .8 }; // même « pop », une hauteur par réaction
function audio() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  FILES.forEach(n => fetch(`sfx/${n}.mp3`).then(r => r.arrayBuffer()).then(b => AC.decodeAudioData(b)).then(d => { BUF[n] = d; }).catch(() => {}));
}
function sfx(kind) { // coupables dans le profil
  try {
    if (localStorage.getItem('wafn-mute')) return;
    audio(); if (AC.state === 'suspended') AC.resume();
    const name = BUF[kind] ? kind : 'react', buf = BUF[name]; if (!buf) return; // pas encore chargé : silence
    const src = AC.createBufferSource(), g = AC.createGain();
    src.buffer = buf; src.playbackRate.value = name === 'react' ? (RATE[kind] || 1.05) : 1;
    g.gain.value = .2; // très discret
    src.connect(g).connect(AC.destination); src.start();
  } catch {}
}
addEventListener('pointerdown', audio, { once: true }); // charge les sons au premier geste (iPhone n'autorise pas avant)

// ---------- petites animations ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function burst(el, emoji, n = 5) { // l'emoji jaillit du bouton
  if (calm) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const p = document.createElement('span');
    p.className = 'fly'; p.textContent = emoji;
    p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${(Math.random() - .5) * 120}px;--dy:${-60 - Math.random() * 90}px;--r:${(Math.random() - .5) * 70}deg;animation-delay:${i * 40}ms`;
    document.body.appendChild(p); setTimeout(() => p.remove(), 1100);
  }
}
function countUp(b) { // le chiffre clé défile jusqu'à sa valeur
  if (!b || calm) return;
  const orig = b.dataset.orig ||= b.textContent; // rejoué à chaque retour sur la carte
  const m = orig.match(/^(\D*)(\d[\d.,]*(?:\s\d{3})*)(.*)$/); // « 1 200 € », « 2,32 M », « 13 sur 14 »
  if (!m) return;
  const end = parseFloat(m[2].replace(/\s/g, '').replace(',', '.')); if (!isFinite(end)) return;
  const run = b.dataset.run = (+b.dataset.run || 0) + 1; // un nouveau passage annule le précédent
  const dec = (m[2].split(/[.,]/)[1] || '').length;
  b.textContent = orig; b.style.minWidth = b.style.minHeight = ''; // la place du chiffre final est gardée : rien ne bouge autour
  const r = b.getBoundingClientRect(); b.style.minWidth = r.width + 'px'; b.style.minHeight = r.height + 'px';
  b.textContent = m[1] + (0).toFixed(dec).replace('.', ',') + m[3]; // part de zéro…
  setTimeout(() => { if (+b.dataset.run !== run) return; // …et défile une fois les textes affichés
    const t0 = performance.now();
    const step = t => { if (+b.dataset.run !== run) return; const k = Math.min(1, (t - t0) / 900), v = end * (1 - Math.pow(1 - k, 3));
      b.textContent = k < 1 ? m[1] + v.toFixed(dec).replace('.', ',') + m[3] : orig; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, 500);
}

// ---------- hors ligne ----------
const paintOnline = () => { $('#offline').hidden = navigator.onLine; };
addEventListener('online', paintOnline); addEventListener('offline', paintOnline);

// ---------- onglets ----------
function go(v) {
  for (const id of ['feed', 'usView', 'archView']) { $('#' + id).hidden = id !== v; if (id === v) { $('#' + id).classList.remove('enter'); void $('#' + id).offsetWidth; $('#' + id).classList.add('enter'); } }
  $('#segRow').hidden = $('#dots').hidden = v !== 'feed';
  document.querySelectorAll('#tabbar button').forEach(b => b.toggleAttribute('aria-current', b.dataset.v === v));
  document.querySelector('#tabbar [aria-current]')?.setAttribute('aria-current', 'page');
  if (v === 'archView') renderCalendar();
  if (v === 'usView') { $('#usBadge').hidden = true; try { localStorage.setItem('wafn-inbox-seen', SOCIAL.inbox[0]?.at || ''); } catch {} renderUs(); }
}

// ---------- entre nous : réactions, « lu par », envoi, paris, dimanche ----------
const REACTS = ['😮', '😂', '🤔', '😡'];
let SOCIAL = { reacts: {}, reads: {}, bets: {}, inbox: [] }, RECENT = null;
const initials = n => esc(String(n).trim().slice(0, 2));
async function recentEditions() { // les 10 dernières éditions, pour les paris et leurs résultats
  if (!RECENT) RECENT = (await Promise.all(editions.slice(0, 10).map(e => getJSON(`data/${e.date}-${e.edition}.json`).catch(() => null)))).filter(Boolean);
  return RECENT;
}
async function loadSocial() {
  if (!current) return;
  const bets = (await recentEditions()).filter(e => e.bet).map(e => e.bet.id).join(',');
  try {
    SOCIAL = await getJSON(`api/social?d=${current.date}&bets=${bets}${prefs ? '&id=' + prefs.id : ''}`);
    let seen = ''; try { seen = localStorage.getItem('wafn-inbox-seen') || ''; } catch {}
    $('#usBadge').hidden = !(SOCIAL.inbox[0] && SOCIAL.inbox[0].at > seen);
    paintStreak();
  } catch {}
  paintSocial(); if (!$('#usView').hidden) renderUs();
}
function paintSocial() {
  document.querySelectorAll('#feed .read-by').forEach(el => {
    const reads = SOCIAL.reads[el.dataset.s] || [];
    el.setAttribute('aria-label', 'Lu par ' + (reads.join(', ') || 'personne pour l\'instant'));
    el.innerHTML = reads.slice(0, 3).map(n => `<i>${initials(n)}</i>`).join('') + (reads.length > 3 ? `<i>+${reads.length - 3}</i>` : '');
  });
  document.querySelectorAll('#feed .like').forEach(el => {
    const l = SOCIAL.likes?.[el.dataset.like] || [];
    el.setAttribute('aria-pressed', !!prefs && l.includes(prefs.name));
    el.querySelector('b').textContent = l.length || '';
    el.setAttribute('aria-label', `J'aime${l.length ? ' · ' + l.length + ' : ' + l.join(', ') : ''}`);
  });
  document.querySelectorAll('#feed .social').forEach(el => {
    const t = el.dataset.s, r = SOCIAL.reacts[t] || {}, reads = SOCIAL.reads[t] || [], mine = prefs && r[prefs.name];
    const n = Object.keys(r).length, top = [...new Set(Object.values(r))].slice(0, 3).join(''); // un seul bouton : les emojis des proches + le total
    el.innerHTML = `<button class="react-btn${mine ? ' on' : ''}" data-react-add aria-haspopup="dialog" aria-label="Réagir${n ? ' · ' + n + ' réaction' + (n > 1 ? 's' : '') : ''}"><span class="em">${top || '🙂'}</span><span class="lbl">${n || 'Réagir'}</span></button>
    <button class="send-btn" data-send="${esc(t)}" aria-label="Envoyer cette news à un proche"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 3.5 10 14M20.5 3.5l-6.5 17-4-6.5-6.5-4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button>`;
  });
}
const isEmoji = x => x.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x) && !/[\p{L}\p{N}<>&"']/u.test(x);
function openEmoji(t) {
  const r = SOCIAL.reacts[t] || {}, mine = prefs && r[prefs.name];
  const all = [...REACTS, ...new Set(Object.values(r).filter(x => !REACTS.includes(x)))]; // les 4 proposés + ceux choisis par les proches
  $('#emojiGrid').innerHTML = all.map(x => { const who = Object.keys(r).filter(n => r[n] === x);
    return `<button type="button" data-pick="${x}" aria-pressed="${mine === x}" aria-label="${x}${who.length ? ' : ' + esc(who.join(', ')) : ''}">${x}${who.length ? `<b>${who.length}</b>` : ''}</button>`; }).join('');
  $('#emojiGrid').onclick = e => { const b = e.target.closest('[data-pick]'); if (b) { $('#emojiDlg').close(); react(t, b.dataset.pick); } };
  $('#emojiIn').value = ''; $('#emojiErr').hidden = true; $('#emojiDlg').showModal();
  $('#emojiForm').onsubmit = e => {
    e.preventDefault();
    const x = $('#emojiIn').value.trim();
    if (!isEmoji(x)) { $('#emojiErr').hidden = false; return; }
    $('#emojiDlg').close(); react(t, x);
  };
}
async function post(body) {
  if (!prefs) { openPicker('Crée ton profil pour réagir avec tes proches.'); return null; }
  try { const r = await fetch('api/social', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: prefs.id, ...body }) }); return r.ok ? r.json() : null; } catch { return null; }
}
async function like(t, btn) {
  if (!prefs) return post({});
  const l = (SOCIAL.likes ||= {})[t] ||= [], i = l.indexOf(prefs.name), on = i < 0;
  if (on) l.push(prefs.name); else l.splice(i, 1);
  paintSocial(); sfx(on ? 'like' : 'off');
  if (on && btn) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); burst(btn, '❤️', 6); }
  const res = await post({ d: current.date, theme: t, like: true });
  if (res) { SOCIAL.likes = res.likes; paintSocial(); }
}
async function react(t, x) {
  sfx((SOCIAL.reacts[t] || {})[prefs?.name] === x ? 'off' : x);
  const r = SOCIAL.reacts[t] ||= {}; // affichage immédiat, le serveur confirme ensuite
  if (r[prefs?.name] === x) delete r[prefs.name]; else if (prefs) r[prefs.name] = x;
  paintSocial();
  const btn = document.querySelector(`#feed .slide.active .social[data-s="${CSS.escape(t)}"] .react-btn`);
  if (btn && r[prefs?.name] === x) burst(btn, x, 6); // l'emoji jaillit du bouton
  const res = await post({ d: current.date, theme: t, react: x });
  if (res) { SOCIAL.reacts = res.reacts; SOCIAL.reads = res.reads; paintSocial(); }
}
const readDone = new Set();
function markRead(t) { // une news vue 2 secondes compte comme lue
  const k = current.date + t; if (readDone.has(k) || !prefs) return; readDone.add(k);
  post({ d: current.date, theme: t, read: true }).then(res => { if (res) { SOCIAL.reads = res.reads; if (res.streak !== undefined) SOCIAL.streak = res.streak; paintSocial(); paintStreak(); } });
}
function openSend(t) {
  const it = lastData.items.find(x => x.theme === t);
  const names = [...new Set(Object.values(READERS).flat())].filter(n => n !== prefs?.name).sort((a, b) => a.localeCompare(b, 'fr'));
  $('#sendWhat').textContent = it?.title || '';
  $('#sendList').innerHTML = names.length ? names.map(n => `<button class="row" data-to="${esc(n)}"><i class="av">${initials(n)}</i><span>${esc(n)}</span><small></small></button>`).join('')
    : '<p class="empty">Personne d\'autre n\'utilise l\'app pour l\'instant. Invite un proche depuis ton profil.</p>';
  $('#sendList').onclick = async e => {
    const b = e.target.closest('[data-to]'); if (!b) return;
    b.disabled = true; b.querySelector('small').textContent = 'Envoi…';
    const res = await post({ to: b.dataset.to, d: current.date, theme: t, title: it?.title || '' });
    b.querySelector('small').textContent = res ? (res.pushed ? 'Envoyé ✓' : 'Envoyé ✓ (sans notif)') : 'Échec';
    if (res) { b.classList.add('sent'); sfx('send'); }
  };
  $('#sendDlg').showModal();
}
function paintStreak() {
  const n = SOCIAL.streak || 0;
  if (n > (paintStreak.last ?? n)) { const s = $('#streak'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }
  paintStreak.last = n;
  $('#streak').hidden = !n;
  $('#streak').innerHTML = `<i class="flame" aria-hidden="true">🔥</i>${n}`;
  $('#streak').setAttribute('aria-label', `Série : ${n} jour${n > 1 ? 's' : ''} d'affilée`);
}
async function bet(id, opt) {
  const res = await post({ bet: id, opt });
  if (res) { SOCIAL.bets[id] = res; renderUs(); }
}
async function renderUs() {
  const eds = await recentEditions(), today = new Date().toLocaleDateString('sv-SE');
  const results = Object.fromEntries(eds.flatMap(e => (e.bet_results || []).map(r => [r.id, r])));
  const bets = eds.filter(e => e.bet).map(e => e.bet);
  const talk = eds.find(e => e.talk)?.talk;
  const card = (title, body) => `<section class="us-card"><h3>${title}</h3>${body}</section>`;
  const betHtml = b => {
    const votes = SOCIAL.bets[b.id] || {}, mine = prefs && votes[prefs.name], res = results[b.id];
    const who = o => Object.keys(votes).filter(n => votes[n] === o);
    return `<div class="bet"><p class="bet-q">${esc(b.question)}</p><div class="bet-opts">${b.options.map((o, k) => `<button data-bet="${esc(b.id)}" data-opt="${k}" aria-pressed="${mine === k}" ${res ? 'disabled' : ''} class="${res ? (res.answer === k ? 'win' : 'lose') : ''}"><span>${esc(o)}</span>${mine !== undefined || res ? `<small>${who(k).map(esc).join(', ') || '—'}</small>` : ''}</button>`).join('')}</div>
      <p class="bet-meta">${res ? esc(res.explain || '') : mine !== undefined ? `Réponse le ${longDate(b.resolves)}` : 'Vote pour voir ce que les autres ont choisi'}</p></div>`;
  };
  const open = bets.filter(b => !results[b.id]), done = bets.filter(b => results[b.id]).slice(0, 3);
  const won = bets.filter(b => results[b.id] && prefs && SOCIAL.bets[b.id]?.[prefs.name] === results[b.id].answer).length;
  const played = bets.filter(b => results[b.id] && prefs && SOCIAL.bets[b.id]?.[prefs.name] !== undefined).length;
  const w = SOCIAL.week, stat = (n, l) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`;
  $('#usView').innerHTML =
    (w ? card('Ta semaine', `<div class="stats">${stat('🔥 ' + (SOCIAL.streak || 0), 'jours d\'affilée')}${stat(w.reads, 'news lues')}${stat(w.reacts, 'réactions')}${stat(played ? `${won}/${played}` : '–', 'paris gagnés')}</div>`) : '')
    + (SOCIAL.inbox.length ? card('On t\'a envoyé', SOCIAL.inbox.slice(0, 8).map(m => `<button class="row" data-open="${esc(m.d)}/${esc(m.theme)}"><i class="av">${initials(m.from)}</i><span>${esc(m.title)}<small class="sub">${esc(m.from)} · ${longDate(m.d)}</small></span>${''}</button>`).join('')) : '')
    + (talk ? card('À en parler ce dimanche', `<button class="talk" data-open="${esc(talk.d)}/${esc(talk.theme)}"><b>${esc(talk.title)}</b><span>${esc(talk.why || '')}</span></button><ol class="talk-q">${(talk.questions || []).map(q => `<li>${esc(q)}</li>`).join('')}</ol>`) : '')
    + card('Tu paries ?', open.length ? open.map(betHtml).join('') : '<p class="muted">Pas de pari en cours. Il y en aura un dès qu\'un événement s\'y prête.</p>')
    + (done.length ? card('Résultats des paris', done.map(betHtml).join('')) : '')
    + card('Classement des catégories', '<p class="muted">Les plus suivies par les lecteurs. Les 5 premières ont le plus de chances de sortir à la une.</p><div id="rankList"></div>');
  renderRank();
}

const SPLASH_MS = matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 1900;
setTimeout(() => { const s = $('#splash'); s.classList.add('out'); setTimeout(() => s.remove(), 500); }, SPLASH_MS);

(async function init() {
  CATALOG = await getJSON('categories.json');
  ORDER = CATALOG.groups.flatMap(g => g.cats.map(c => c.id));
  THEMES = Object.fromEntries(CATALOG.groups.flatMap(g => g.cats.map(c => [c.id, c.name])));
  GROUP = Object.fromEntries(CATALOG.groups.flatMap((g, gi) => g.cats.map(c => [c.id, gi])));
  renderChips(); paintOnline();
  $('#meBtn').textContent = prefs ? prefs.name.trim().slice(0, 1).toUpperCase() : '?';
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
  const [hd, he, hf] = location.hash.slice(1).split('/');
  const first = editions[0];
  show(editions.some(e => e.date === hd) ? hd : first.date, he || first.edition, hf);
})();
