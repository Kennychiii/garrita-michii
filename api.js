export class ApiError extends Error {}

export function resolvePlayerCode(search, storage, param = 'm', key = 'gm_code') {
  const v = new URLSearchParams(search).get(param);
  if (v) { try { storage.setItem(key, v); } catch {} return v; }
  try { return storage.getItem(key); } catch { return null; }
}

export function createApi({ url, anonKey, fetchImpl = (...a) => fetch(...a) }) {
  async function rpc(name, body) {
    let res;
    try {
      res = await fetchImpl(`${url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (e) { throw new ApiError('network'); }
    if (!res.ok) throw new ApiError('http ' + res.status);
    return res.json();
  }
  return {
    getState: code => rpc('get_state', { p_code: code }),
    play: code => rpc('play', { p_code: code }),
    unlock: (code, key) => rpc('unlock', { p_code: code, p_key: key }),
    sendAnswer: (code, choice) => rpc('send_answer', { p_code: code, p_choice: choice }),
    adminState: k => rpc('admin_state', { p_k: k }),
    adminSetVideo: (k, url) => rpc('admin_set_video', { p_k: k, p_url: url }),
    adminSetRedeemed: (k, winId, v) => rpc('admin_set_redeemed', { p_k: k, p_win_id: winId, p_redeemed: v }),
  };
}
