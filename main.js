import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { createApi, resolvePlayerCode } from './api.js';
import { createMockApi } from './mock-api.js';
import { Machine } from './machine.js';
import { sound } from './sound.js';
import * as C from './copy.js';
import { toast, showWelcome, showCapsuleOpen, showPrize, renderCollection, showLegendLocked, showVideo, showQuestion, showYesThanks, closeModal } from './ui.js';

const params = new URLSearchParams(location.search);
const mock = params.has('mock');
const api = mock
  ? createMockApi({ today: params.get('mockday') || '2026-12-04', failPlay: params.has('mockfail') })
  : createApi({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
if (mock && params.get('mockwins')) api._debugWin(Number(params.get('mockwins')));
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let state = null, machine = null, code = null;

function showOnly(id) { for (const s of ['nocode', 'game']) $(s).hidden = s !== id; }

function render() {
  $('tokens').textContent = state.tokens;
  $('grab').disabled = machine?.busy || false;
  $('legendBanner').hidden = !(state.legend_day && !state.legend_won);
  $('legendBanner').textContent = C.LEGEND_DAY;
  machine.setSleeping(state.tokens <= 0);
  machine.setLegendDay(state.legend_day && !state.legend_won);
  if (state.legend_won) machine.setLegendWon();
  renderCollection(state, { onOpen: showPrize, onLegend: openLegend });
}

async function refresh() {
  const s = await api.getState(code);
  if (!s.ok) { noCode(); return false; }
  state = s; render(); return true;
}

function noCode() { $('nocodeText').textContent = C.NO_CODE; showOnly('nocode'); }

async function onGrab() {
  if (!state || machine.busy) return;
  const overLegend = machine.isOverLegend();
  if (overLegend && !state.legend_day) { sound.fail(); toast(C.LEGEND_NOT_YET); machine.shake(); return; }
  if (state.tokens <= 0) { machine.setSleeping(true); toast(C.NO_TOKENS, 5000); return; }

  $('grab').disabled = true;
  const coin = $('coin'); coin.classList.remove('drop'); void coin.offsetWidth; coin.classList.add('drop');
  sound.coin();
  state.tokens -= 1; $('tokens').textContent = state.tokens;
  await machine.insertCoin();
  if (state.legend_day && !state.legend_won) machine.forceLegend = true;
  sound.claw();
  let result;
  try {
    result = await machine.grab(() => api.play(code));
  } catch (e) {
    toast(C.NET_ERROR, 4500);
    await refresh().catch(() => {});
    $('grab').disabled = false;
    return;
  }
  if (!result.ok) {
    if (result.reason === 'no_tokens') toast(C.NO_TOKENS, 5000);
    else if (result.reason === 'unknown_player') noCode();
  } else if (!result.success) {
    sound.fail(); toast(C.pickFail());
  } else if (result.prize) {
    if (result.prize.kind === 'legendaria') { sound.legend(); await refresh(); openLegend(); $('grab').disabled = false; return; }
    sound.win();
    await showCapsuleOpen(result.prize);
  } else if (result.reason === 'all_collected') {
    toast(C.ALL_COLLECTED);
  }
  await refresh().catch(() => toast(C.NET_ERROR));
  $('grab').disabled = false;
}

function openLegend() {
  if (state.answered === 'si') { showYesThanks(); return; }
  showLegendLocked(async key => {
    const r = await api.unlock(code, key);
    if (r.ok) { closeModal(); showVideo(r.video_url, () => showQuestion(onYes)); }
    return r;
  });
}

async function onYes() {
  try { await api.sendAnswer(code, 'si'); } catch {}
  state.answered = 'si';
  sound.legend();
  showYesThanks();
  render();
}

function bindControls() {
  const rail = $('rail');
  rail.addEventListener('input', () => machine.setRail(rail.value / 1000));
  let hold = null;
  const nudge = d => { if (machine.busy) return; rail.value = Math.max(0, Math.min(1000, Number(rail.value) + d)); machine.setRail(rail.value / 1000); };
  for (const [id, d] of [['left', -18], ['right', 18]]) {
    const b = $(id);
    const stop = () => { clearInterval(hold); hold = null; };
    b.addEventListener('pointerdown', e => { e.preventDefault(); nudge(d); sound.move(); stop(); hold = setInterval(() => nudge(d), 30); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge(d * 3); } });
  }
  document.addEventListener('keydown', e => {
    if (!$('modal').hidden || e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') { nudge(-30); e.preventDefault(); }
    if (e.key === 'ArrowRight') { nudge(30); e.preventDefault(); }
    if (e.key === ' ' && e.target === document.body) { e.preventDefault(); onGrab(); }
  });
  $('grab').addEventListener('click', onGrab);
  $('mute').addEventListener('click', () => { const m = sound.toggle(); $('mute').textContent = m ? '🔇' : '🔊'; $('mute').setAttribute('aria-label', m ? 'Activar sonidos' : 'Silenciar sonidos'); });
  $('mute').textContent = sound.muted ? '🔇' : '🔊';
  $('tabCollection').addEventListener('click', () => $('collection').classList.add('open'));
  $('closeCollection').addEventListener('click', () => $('collection').classList.remove('open'));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => machine.resize(), 80); });
  // al volver a la pestaña (por ejemplo, al día siguiente) se actualizan las fichas
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !machine.busy) refresh().catch(() => {}); });
}

async function init() {
  code = resolvePlayerCode(location.search, localStorage);
  if (!code) { noCode(); return; }
  showOnly('game');
  machine = new Machine($('cabinet'), { reducedMotion: reduced });
  machine.start();
  if (mock) window.__machine = machine;
  bindControls();
  machine.setRail(.5);
  try {
    if (!(await refresh())) return;
  } catch { toast(C.NET_ERROR, 6000); return; }
  let welcomed = false; try { welcomed = localStorage.getItem('gm_welcomed') === '1'; } catch {}
  if (!welcomed) showWelcome(() => { try { localStorage.setItem('gm_welcomed', '1'); } catch {} });
  if (location.search.includes('m=') && !mock) history.replaceState(null, '', location.pathname + '?m=' + encodeURIComponent(code));
}

init();
