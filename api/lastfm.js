const API_KEY = process.env.LASTFM_API_KEY || 'eccfb681fcf620a63fcb300d526544ba';
const DEFAULT_USER = 'Asad991';
const BASE = 'https://ws.audioscrobbler.com/2.0/';
const TIMEOUT_MS = 6000;
const PERIODS = new Set(['7day', '1month', '3month', '6month', '12month', 'overall']);

const HINTS = {
  6: 'Last.fm user not found. Check the username in js/modules/config.js.',
  10: 'Invalid Last.fm API key. Create a key at last.fm/api/account/create and set LASTFM_API_KEY in Vercel.',
  17: 'This Last.fm profile hides recent listening. Turn off "Hide recent listening information" in Last.fm privacy settings.',
  26: 'Last.fm API key was suspended.',
  29: 'Last.fm rate limit exceeded. Try again shortly.',
};

async function callLastfm(params) {
  const url = new URL(BASE);
  Object.entries({ ...params, api_key: API_KEY, format: 'json' }).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'portfolio-lastfm-proxy/1.0' } });
    const data = await r.json().catch(() => null);
    if (!data) return { ok: false, code: r.status, message: 'Invalid response from Last.fm', hint: null };
    if (data.error) return { ok: false, code: data.error, message: data.message || 'Last.fm error', hint: HINTS[data.error] || null };
    return { ok: true, data };
  } catch (e) {
    return { ok: false, code: 0, message: e.name === 'AbortError' ? 'Last.fm timed out' : 'Could not reach Last.fm', hint: null };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json');

  const type = String(req.query?.type || 'recent').toLowerCase();
  const rawUser = String(req.query?.user || DEFAULT_USER);
  const user = /^[A-Za-z][A-Za-z0-9_-]{1,14}$/.test(rawUser) ? rawUser : DEFAULT_USER;

  let result;
  if (type === 'recent') {
    const limit = Math.min(10, Math.max(1, parseInt(req.query?.limit, 10) || 4));
    result = await callLastfm({ method: 'user.getrecenttracks', user, limit });
    if (result.ok) {
      const raw = result.data?.recenttracks?.track;
      const tracks = !raw ? [] : Array.isArray(raw) ? raw : [raw];
      res.setHeader('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');
      return res.status(200).json({ ok: true, user, tracks });
    }
  } else if (type === 'top-artists') {
    const period = PERIODS.has(String(req.query?.period)) ? String(req.query.period) : '7day';
    result = await callLastfm({ method: 'user.gettopartists', user, period, limit: 15 });
    if (result.ok) {
      const raw = result.data?.topartists?.artist;
      const list = !raw ? [] : Array.isArray(raw) ? raw : [raw];
      const artists = list.map(a => ({ name: a.name, playcount: a.playcount }));
      res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');
      return res.status(200).json({ ok: true, user, period, artists });
    }
  } else {
    return res.status(400).json({ ok: false, message: 'Unknown type. Use type=recent or type=top-artists.' });
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({ ok: false, user, code: result.code, message: result.message, hint: result.hint });
}
