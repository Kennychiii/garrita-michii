// Pantallas, ventanas, tarjetas y colección. Todo el texto que viene del servidor se pone con textContent.
import { WELCOME, KIND_LABEL, LEGEND_LOCKED, QUESTION, WRONG_KEY, MACHINE_NAME } from './copy.js';

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return n;
}

let toastTimer;
export function toast(text, ms = 3200) {
  const t = document.getElementById('toast');
  t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

let lastFocus = null, closeHandler = null;
export function openModal(content, { onClose, dismissable = true } = {}) {
  const modal = document.getElementById('modal'), box = modal.querySelector('.modal-box');
  lastFocus = document.activeElement;
  box.replaceChildren(...[content].flat());
  modal.hidden = false;
  box.focus();
  closeHandler = onClose || null;
  modal.onclick = e => { if (dismissable && e.target === modal) closeModal(); };
  modal.onkeydown = e => { if (dismissable && e.key === 'Escape') closeModal(); };
  return box;
}
export function closeModal() {
  const modal = document.getElementById('modal');
  if (modal.hidden) return;
  modal.hidden = true;
  modal.querySelector('.modal-box').replaceChildren();
  const cb = closeHandler; closeHandler = null;
  if (lastFocus && lastFocus.focus) lastFocus.focus();
  if (cb) cb();
}

export function showWelcome(onStart) {
  const btn = el('button', { class: 'btn primary', type: 'button', text: 'Empezar a jugar' });
  const box = openModal(el('div', { class: 'welcome' }, WELCOME.map(p => el('p', { text: p })), el('div', { class: 'modal-actions' }, btn)),
    { onClose: onStart });
  btn.onclick = closeModal;
  return box;
}

export function youtubeId(id) { return typeof id === 'string' && /^[\w-]{11}$/.test(id) ? id : null; }

export function toEmbed(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return null;
  let m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&playsinline=1`;
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  return null;
}

function videoFrame(src, title) {
  return el('div', { class: 'video' }, el('iframe', {
    src, title, loading: 'lazy', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true,
    referrerpolicy: 'strict-origin-when-cross-origin',
  }));
}

export function prizeCard(prize) {
  const card = el('div', { class: `card ${prize.rarity}` },
    el('p', { class: 'kind', text: KIND_LABEL[prize.kind] || '' }),
    el('h3', { text: prize.title }));
  if (prize.label) card.append(el('p', { class: 'song-label', text: prize.label }));
  if (prize.body) card.append(el('p', { text: prize.body }));
  const yt = youtubeId(prize.youtube_id);
  if (yt) {
    card.append(videoFrame(`https://www.youtube-nocookie.com/embed/${yt}?rel=0&playsinline=1`, prize.title));
    card.append(el('p', { class: 'yt-link' }, el('a', { href: `https://www.youtube.com/watch?v=${yt}`, target: '_blank', rel: 'noopener', text: 'Abrir en YouTube' })));
  }
  return card;
}

function capColor(prize) { return prize.rarity === 'rara' ? '#F4C95D' : prize.rarity === 'legendaria' ? 'linear-gradient(90deg,#ffd1e3,#fff2b8,#c8f0de,#cfe5ff,#e6d2ff)' : '#C9E4F6'; }

function prizeActions(prize) {
  const actions = el('div', { class: 'modal-actions' });
  if (prize.kind === 'vale') {
    actions.append(el('button', { class: 'btn', type: 'button', text: 'Guardar cupón', onclick: () => downloadCoupon(prize) }));
  }
  actions.append(el('button', { class: 'btn primary', type: 'button', text: 'Cerrar', onclick: closeModal }));
  return actions;
}

export function showCapsuleOpen(prize) {
  return new Promise(resolve => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cap = el('div', { class: 'capsule-open' }, el('div', { class: 'cap', style: `--cap-color:${capColor(prize)}` },
      el('div', { class: 'half top' }), el('div', { class: 'half bottom' })));
    const box = openModal(el('div', {}, el('h2', { text: '¡Ganaste una cápsula!' }), cap), { onClose: resolve, dismissable: false });
    setTimeout(() => {
      box.replaceChildren(el('h2', { text: prize.rarity === 'rara' ? '✨ ¡Cápsula dorada! ✨' : '¡Ganaste una cápsula!' }), prizeCard(prize), prizeActions(prize));
      const modal = document.getElementById('modal');
      modal.onclick = e => { if (e.target === modal) closeModal(); };
      modal.onkeydown = e => { if (e.key === 'Escape') closeModal(); };
    }, reduced ? 50 : 1300);
  });
}

export function showPrize(prize) { openModal([prizeCard(prize), prizeActions(prize)]); }

export function renderCollection(state, { onOpen, onLegend }) {
  const grid = document.getElementById('grid'), legendSlot = document.getElementById('legendSlot');
  const total = state.total || 45;
  const items = state.collection.filter(p => p.kind !== 'legendaria');
  const icon = p => p.kind === 'cancion' ? '🎵' : p.kind === 'vale' ? '🎟️' : '💌';
  grid.replaceChildren(
    ...items.map(p => el('button', { class: `slot ${p.rarity}`, type: 'button', onclick: () => onOpen(p), 'aria-label': p.title },
      el('span', { class: 'ico', text: icon(p) }), el('span', { text: p.kind === 'cumplido' ? p.title : p.title.split(' — ')[0] }))),
    ...Array.from({ length: Math.max(0, total - items.length) }, () => el('div', { class: 'slot empty', 'aria-hidden': 'true', text: '?' })));
  const won = state.legend_won;
  legendSlot.replaceChildren(el('button', { class: 'legend-card', type: 'button', disabled: !won, onclick: won ? onLegend : null },
    el('span', { class: 'ico', text: won ? '🌈' : '🔒' }),
    el('span', {}, 'La cápsula legendaria',
      el('small', { text: won ? (state.answered === 'si' ? 'La abrimos juntos 💗' : 'Toca para abrirla… con él') : state.legend_day ? 'Hoy es el día ✨' : 'Se ve desde aquí, pero todavía no es tiempo' }))));
  document.getElementById('count').textContent = `${items.length}/${total}`;
}

export function showLegendLocked(tryKey) {
  const input = el('input', { type: 'password', autocomplete: 'off', placeholder: 'Llave', 'aria-label': 'Llave de la cápsula legendaria' });
  const msg = el('p', { class: 'key-msg', role: 'alert' });
  const btn = el('button', { class: 'btn primary', type: 'button', text: 'Abrir' });
  const submit = async () => {
    btn.disabled = true; msg.textContent = '';
    try {
      const r = await tryKey(input.value);
      if (r && r.ok) return;
      msg.textContent = r?.reason === 'no_video' ? 'El video todavía no está listo 🎬' : r?.reason === 'not_yet' ? 'Todavía no es tiempo… 💫' : WRONG_KEY;
    } catch { msg.textContent = 'No me pude conectar, inténtalo otra vez'; }
    btn.disabled = false; input.select();
  };
  btn.onclick = submit;
  input.onkeydown = e => { if (e.key === 'Enter') submit(); };
  openModal(el('div', {},
    el('div', { class: 'card legendaria' }, el('p', { class: 'kind', text: 'Legendaria' }), el('h3', { text: 'La cápsula legendaria' }), el('p', { text: LEGEND_LOCKED })),
    el('div', { class: 'key-row' }, input, btn), msg));
  setTimeout(() => input.focus(), 50);
}

export function showVideo(url, onDone) {
  const src = toEmbed(url);
  const content = [el('h2', { text: 'Para ti, Michell 💗' })];
  if (src) content.push(videoFrame(src, 'Video para Michell'));
  else if (typeof url === 'string' && url.startsWith('https://')) content.push(el('p', {}, el('a', { href: url, target: '_blank', rel: 'noopener', text: 'Abrir el video' })));
  content.push(el('div', { class: 'modal-actions' }, el('button', { class: 'btn primary', type: 'button', text: 'Ya lo vimos 💗', onclick: () => { closeModal(); onDone(); } })));
  openModal(el('div', {}, content), { dismissable: false });
}

export function showQuestion(onYes) {
  const yes = el('button', { class: 'btn primary yes', type: 'button', text: 'Sí 💗' });
  const no = el('button', { class: 'btn no', type: 'button', text: 'No' });
  const area = el('div', { class: 'answers' }, yes, no);
  const flee = e => {
    if (e) e.preventDefault();
    const w = area.clientWidth - no.offsetWidth, h = area.clientHeight - no.offsetHeight;
    no.style.transform = 'none';
    no.style.left = `${Math.max(0, Math.random() * w)}px`;
    no.style.top = `${Math.max(0, Math.random() * h)}px`;
  };
  ['pointerenter', 'pointerdown', 'touchstart', 'focus', 'click'].forEach(ev => no.addEventListener(ev, flee, { passive: false }));
  yes.onclick = () => { closeModal(); onYes(); };
  openModal(el('div', { class: 'question' }, el('h2', { text: QUESTION }), area), { dismissable: false });
}

export function showYesThanks() {
  confetti();
  openModal(el('div', { class: 'question' }, el('h2', { text: '💗💗💗' }), el('p', { text: 'Gracias por darme otra oportunidad, nanai. Te amo.' }),
    el('div', { class: 'modal-actions' }, el('button', { class: 'btn primary', type: 'button', text: 'Cerrar', onclick: closeModal }))));
}

export function confetti(ms = 4000) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('confetti'), c = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const ch = ['💗', '💕', '✨', '🌸', '🎀'];
  const ps = Array.from({ length: 70 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height, v: 2 + Math.random() * 3, s: 16 + Math.random() * 16, k: ch[Math.floor(Math.random() * ch.length)], w: Math.random() * 6 }));
  const start = performance.now();
  (function f(now) {
    c.clearRect(0, 0, cv.width, cv.height);
    for (const p of ps) { p.y += p.v; p.x += Math.sin((now / 400) + p.w); c.font = `${p.s}px serif`; c.fillText(p.k, p.x, p.y); }
    if (now - start < ms) requestAnimationFrame(f); else c.clearRect(0, 0, cv.width, cv.height);
  })(start);
}

// ----- cupón descargable -----
function wrap(c, text, x, y, maxW, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y); line = w; y += lh; } else line = test;
  }
  if (line) c.fillText(line, x, y);
  return y;
}
export function couponPng(prize) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, '#FBD5E4'); g.addColorStop(.5, '#FFF2C4'); g.addColorStop(1, '#D9C8F2');
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1350);
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect ? c.roundRect(90, 150, 900, 1050, 60) : c.rect(90, 150, 900, 1050); c.fill();
  c.setLineDash([22, 18]); c.lineWidth = 8; c.strokeStyle = '#F4C95D'; c.stroke(); c.setLineDash([]);
  c.fillStyle = '#5B3A5E'; c.textAlign = 'center';
  c.font = '700 54px Fredoka, sans-serif'; c.fillText('🎟️ Vale canjeable', 540, 300);
  c.font = '700 76px Fredoka, sans-serif'; const y = wrap(c, prize.title, 540, 470, 780, 92);
  c.font = '600 46px Nunito, sans-serif'; wrap(c, prize.body || '', 540, y + 130, 760, 64);
  c.font = '600 38px Nunito, sans-serif'; c.fillStyle = '#8A6A8C';
  c.fillText('Válido para Michell ♡ · de Kendrick', 540, 1090);
  c.font = '700 44px Fredoka, sans-serif'; c.fillStyle = '#E8546B'; c.fillText(MACHINE_NAME, 540, 1280);
  return new Promise(res => cv.toBlob(res, 'image/png'));
}
export async function downloadCoupon(prize) {
  const blob = await couponPng(prize);
  if (!blob) return;
  const name = 'cupon-' + prize.title.replace(/^Vale por /, '').normalize('NFD').replace(/[^\w ]/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.png';
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: prize.title }); return; } catch { /* sigue con la descarga */ }
  }
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
