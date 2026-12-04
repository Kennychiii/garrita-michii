// API falsa en memoria para probar la máquina sin servidor (?mock=1). Sigue las mismas reglas.
const START = '2026-12-04', END = '2026-12-24';
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
function prizes() {
  const p = [];
  for (let i = 1; i <= 45; i++) {
    const kind = i <= 25 ? 'cumplido' : i <= 35 ? 'cancion' : 'vale';
    p.push({ id: i, kind, rarity: kind === 'vale' ? 'rara' : 'comun',
      title: kind === 'cumplido' ? `Cumplido #${i}` : kind === 'cancion' ? `Canción de prueba ${i} — Artista` : `Vale por algo bonito #${i} 🍓`,
      body: 'Texto de prueba para ver cómo se acomoda una tarjeta con un mensaje largo de varias líneas, como los de verdad.',
      label: kind === 'cancion' ? 'La ternura' : null, youtube_id: kind === 'cancion' ? 'dQw4w9WgXcQ' : null });
  }
  p.push({ id: 100, kind: 'legendaria', rarity: 'legendaria', title: 'La cápsula legendaria', body: null, label: null, youtube_id: null });
  return p;
}
export function createMockApi({ today = START, successRoll = Math.random, failPlay = false } = {}) {
  const all = prizes(); let used = 0; const wins = []; let answer = null; let video = null; let id = 0;
  const avail = () => today < START ? 0 : Math.max(0, 3 * (days(START, today < END ? today : END) + 1) - used);
  const won = pid => wins.some(w => w.prize.id === pid);
  const pub = p => ({ ...p, body: p.kind === 'legendaria' ? null : p.body, youtube_id: p.kind === 'legendaria' ? null : p.youtube_id });
  const delay = v => new Promise(r => setTimeout(() => r(structuredClone(v)), 60));
  return {
    async getState() { return delay({ ok: true, today, tokens: avail(), legend_day: today >= END, legend_won: won(100), answered: answer, total: 45,
      collection: wins.map(w => ({ ...pub(w.prize), won_at: w.won_at })) }); },
    async play() {
      if (failPlay) { await delay(0); throw new Error('network'); }
      const a = avail(); if (a <= 0) return delay({ ok: false, reason: 'no_tokens', tokens: 0 });
      used++;
      const forced = today >= END && !won(100);
      if (!forced && successRoll() >= 0.6) return delay({ ok: true, success: false, tokens: a - 1 });
      let pick = forced ? all.find(p => p.id === 100) : (today >= '2026-12-23' && !won(25)) ? all.find(p => p.id === 25) : null;
      if (!pick) { const pool = all.filter(p => p.id !== 25 && p.id !== 100 && !won(p.id)); pick = pool[Math.floor(Math.random() * pool.length)]; }
      if (!pick) return delay({ ok: true, success: true, reason: 'all_collected', tokens: a - 1 });
      const w = { id: ++id, prize: pick, won_at: new Date().toISOString(), redeemed: false }; wins.push(w);
      return delay({ ok: true, success: true, tokens: a - 1, prize: { ...pub(pick), won_at: w.won_at } });
    },
    async unlock(code, key) {
      if (today < END) return delay({ ok: false, reason: 'not_yet' });
      if (!won(100)) return delay({ ok: false, reason: 'not_won' });
      if (key !== 'prueba') return delay({ ok: false, reason: 'wrong_key' });
      return delay({ ok: true, video_url: video || 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    },
    async sendAnswer(code, c) { answer = c; return delay({ ok: true }); },
    async adminState(k) { if (k === 'bad') return delay({ ok: false, reason: 'forbidden' });
      return delay({ ok: true, today, players: [{ code: 'mock', tokens: avail(), tokens_used: used }],
        wins: wins.map(w => ({ id: w.id, code: 'mock', prize_id: w.prize.id, title: w.prize.title, kind: w.prize.kind, won_at: w.won_at, redeemed: w.redeemed })),
        plays: [], answer: answer && { choice: answer, answered_at: new Date().toISOString() }, video_url: video }); },
    async adminSetVideo(k, url) { if (!/^https:\/\//.test(url)) return delay({ ok: false, reason: 'invalid_url' }); video = url; return delay({ ok: true }); },
    async adminSetRedeemed(k, wid, v) { const w = wins.find(x => x.id === wid); if (w) w.redeemed = v; return delay({ ok: !!w }); },
    _debugWin(n) { for (let i = 0; i < n; i++) { const pool = all.filter(p => p.id < 100 && p.id !== 25 && !won(p.id)); const p = pool[i % pool.length]; wins.push({ id: ++id, prize: p, won_at: new Date().toISOString(), redeemed: false }); } },
  };
}
