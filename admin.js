import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { createApi, resolvePlayerCode } from './api.js';
import { createMockApi } from './mock-api.js';
import { el } from './ui.js';

const params = new URLSearchParams(location.search);
const mock = params.has('mock');
const api = mock ? createMockApi() : createApi({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
if (mock) api._debugWin(4);
const k = resolvePlayerCode(location.search, localStorage, 'k', 'gm_admin');
const $ = id => document.getElementById(id);
const fmt = iso => new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Monterrey', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const icon = kind => ({ cumplido: '💌', cancion: '🎵', vale: '🎟️', legendaria: '🌈' }[kind] || '');

async function load() {
  if (!k) { $('msg').textContent = 'Link incorrecto'; return; }
  let s;
  try { s = await api.adminState(k); } catch { $('msg').textContent = 'No me pude conectar. Recarga la página.'; return; }
  if (!s.ok) { $('msg').textContent = 'Link incorrecto'; return; }
  $('msg').textContent = `Hoy es ${s.today} (hora de Monterrey)`;
  $('content').hidden = false;
  const p = s.players[0] || { tokens: 0, tokens_used: 0 };
  $('sTokens').textContent = p.tokens; $('sUsed').textContent = p.tokens_used;
  $('sWins').textContent = s.wins.length;
  $('sVales').textContent = s.wins.filter(w => w.kind === 'vale' && !w.redeemed).length;
  $('answer').replaceChildren(s.answer
    ? el('p', { class: 'ok', text: (s.answer.choice === 'si' ? '¡Dijo que SÍ! 💗 ' : 'Respondió: ' + s.answer.choice + ' ') + '(' + fmt(s.answer.answered_at) + ')' })
    : el('p', { class: 'muted', text: 'Todavía no responde.' }));
  if (s.video_url && document.activeElement !== $('video')) $('video').value = s.video_url;
  $('wins').replaceChildren(...s.wins.map(w => {
    const cb = el('input', { type: 'checkbox', 'aria-label': 'Marcar como cobrado: ' + w.title });
    cb.checked = w.redeemed;
    cb.onchange = async () => { cb.disabled = true; try { await api.adminSetRedeemed(k, w.id, cb.checked); } finally { cb.disabled = false; load(); } };
    return el('tr', {}, el('td', { text: fmt(w.won_at) }), el('td', { text: icon(w.kind) + ' ' + w.title }), el('td', {}, w.kind === 'vale' ? cb : el('span', { class: 'muted', text: '—' })));
  }));
  if (!s.wins.length) $('wins').append(el('tr', {}, el('td', { colspan: 3, class: 'muted', text: 'Aún no gana nada.' })));
  $('plays').replaceChildren(...s.plays.slice(0, 60).map(x => el('tr', {}, el('td', { text: fmt(x.played_at) }), el('td', { text: x.success ? '✅ ' + (x.title || 'éxito') : '❌ se resbaló' }))));
  if (!s.plays.length) $('plays').append(el('tr', {}, el('td', { colspan: 2, class: 'muted', text: 'Aún no juega.' })));
}

// Botón para regalarle 3 fichas (se crea aquí para que solo haya que subir este archivo)
async function addTokens() {
  if (api.adminAddTokens) return api.adminAddTokens(k, 3);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_add_tokens`, { method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_k: k, p_amount: 3 }) });
  if (!res.ok) throw new Error('http');
  return res.json();
}
{
  const giftMsg = el('p', { id: 'giftMsg', role: 'status' });
  const gift = el('button', { id: 'gift', class: 'btn primary', type: 'button', text: 'Regalarle 3 fichas 🎁' });
  gift.onclick = async () => {
    gift.disabled = true; giftMsg.textContent = '';
    try {
      const r = await addTokens();
      giftMsg.textContent = r.ok ? `Listo ✅ Ahora tiene ${r.tokens} fichas. Las verá al abrir o volver a la página.` : 'No se pudo (link incorrecto).';
      giftMsg.className = r.ok ? 'ok' : '';
      await load();
    } catch { giftMsg.textContent = 'No me pude conectar.'; }
    setTimeout(() => { gift.disabled = false; }, 1500);
  };
  const box = el('div', { class: 'box', style: 'margin-top:14px' },
    el('p', { class: 'muted', text: 'Cada clic le suma 3 fichas extra que no caducan.' }), gift, giftMsg);
  document.querySelector('.stats').after(box);
}

$('saveVideo').onclick = async () => {
  const url = $('video').value.trim();
  $('videoMsg').textContent = '';
  try {
    const r = await api.adminSetVideo(k, url);
    $('videoMsg').textContent = r.ok ? 'Guardado ✅' : 'El link debe empezar con https://';
    $('videoMsg').className = r.ok ? 'ok' : '';
  } catch { $('videoMsg').textContent = 'No me pude conectar.'; }
};
if (k && !mock) history.replaceState(null, '', location.pathname + '?k=' + encodeURIComponent(k));
load();
