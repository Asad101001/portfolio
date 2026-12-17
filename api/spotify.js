const CLIENT_ID     = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
let REFRESH_TOKEN = process.env.SPOTIFY_REFRESH_TOKEN;

const TOKEN_URL       = 'https://accounts.spotify.com/api/token';
const NOW_PLAYING_URL = 'https://api.spotify.com/v1/me/player/currently-playing';
const RECENT_URL      = 'https://api.spotify.com/v1/me/player/recently-played?limit=1';
const RECENT_LIST_URL = 'https://api.spotify.com/v1/me/player/recently-played?limit=10';
const TOP_ARTISTS_URL = 'https://api.spotify.com/v1/me/top/artists?time_range=short_term&limit=15';
const RECENT_FOR_ARTISTS_URL = 'https://api.spotify.com/v1/me/player/recently-played?limit=50';

async function getAccessToken() {
  if (!REFRESH_TOKEN) {
    throw new Error('No refresh token available');
  }
  const basic = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type:    'refresh_token',
      refresh_token: REFRESH_TOKEN,
    }),
  });
  const data = await res.json();
  if (data.error === 'invalid_grant') {
    console.error('Spotify Refresh Token expired (invalid_grant). Please re-authenticate.');
    throw new Error('invalid_grant');
  }
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Spotify token HTTP ${res.status}`);
  }
  return data;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  const type = String(req.query?.type || '').toLowerCase();

  // Graceful fallback for local development or when credentials are not yet configured
  if (!CLIENT_ID || !CLIENT_SECRET || !REFRESH_TOKEN) {
    if (type === 'recent') {
      return res.status(200).json({ tracks: [], source: 'unconfigured' });
    }
    if (type === 'top-artists') {
      return res.status(200).json({ artists: [], source: 'unconfigured' });
    }
    return res.status(200).json({
      isPlaying: false,
      track: {
        name: "Right Now (feat. Pi'erre Bourne)",
        artist: "Playboi Carti, Pi'erre Bourne",
        album: "Die Lit",
        albumArt: "/images/spotify/die_lit.jpg",
        url: "https://open.spotify.com/track/4jV6C898wVdC0c4kH1Jz42",
        duration: 207000,
        progress: 8000
      }
    });
  }

  try {
    const { access_token } = await getAccessToken();

    if (type === 'recent') {
      const [nowRes, recentRes] = await Promise.all([
        fetch(NOW_PLAYING_URL, { headers: { Authorization: `Bearer ${access_token}` } }),
        fetch(RECENT_LIST_URL, { headers: { Authorization: `Bearer ${access_token}` } }),
      ]);

      const tracks = [];
      const seen = new Set();

      if (nowRes.status === 200) {
        try {
          const nowData = await nowRes.json();
          const t = nowData?.item;
          if (t && nowData.is_playing) {
            const artistStr = (t.artists || []).map(a => a.name).join(', ');
            seen.add(`${t.name}::${artistStr}`.toLowerCase());
            tracks.push({
              name: t.name,
              artist: artistStr,
              album: t.album?.name || '',
              albumArt: t.album?.images?.[0]?.url || '',
              url: t.external_urls?.spotify || 'https://open.spotify.com/',
              nowPlaying: true,
              playedAt: new Date().toISOString(),
            });
          }
        } catch (_) {}
      }

      if (recentRes.ok) {
        const recentData = await recentRes.json();
        for (const item of (recentData.items || [])) {
          if (tracks.length >= 4) break;
          const t = item?.track;
          if (!t) continue;
          const artistStr = (t.artists || []).map(a => a.name).join(', ');
          const key = `${t.name}::${artistStr}`.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          tracks.push({
            name: t.name,
            artist: artistStr,
            album: t.album?.name || '',
            albumArt: t.album?.images?.[0]?.url || '',
            url: t.external_urls?.spotify || 'https://open.spotify.com/',
            nowPlaying: false,
            playedAt: item.played_at || null,
          });
        }
      }

      return res.json({ tracks: tracks.slice(0, 4), source: 'spotify-recent' });
    }

    if (type === 'top-artists') {
      const topRes = await fetch(TOP_ARTISTS_URL, {
        headers: { Authorization: `Bearer ${access_token}` },
      });

      if (topRes.ok) {
        const topData = await topRes.json();
        const items = Array.isArray(topData.items) ? topData.items : [];
        if (items.length > 0) {
          return res.json({
            artists: items.map(a => ({
              name: a.name,
              playcount: a.popularity || 0,
              image: a.images?.[0]?.url || '',
              url: a.external_urls?.spotify || '',
            })),
            source: 'spotify-top',
          });
        }
      }

      // Fallback when user-top-read scope is absent: aggregate from recently played tracks
      const recentRes = await fetch(RECENT_FOR_ARTISTS_URL, {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (recentRes.ok) {
        const recentData = await recentRes.json();
        const counts = new Map();
        for (const item of (recentData.items || [])) {
          const primary = item?.track?.artists?.[0];
          if (!primary?.name) continue;
          const key = primary.name.toLowerCase();
          const prev = counts.get(key);
          if (prev) {
            prev.playcount += 1;
          } else {
            counts.set(key, {
              name: primary.name,
              playcount: 1,
              image: item.track?.album?.images?.[0]?.url || '',
              url: primary.external_urls?.spotify || '',
            });
          }
        }
        const sorted = Array.from(counts.values()).sort((a, b) => b.playcount - a.playcount);
        return res.json({ artists: sorted, source: 'spotify-recent-artists' });
      }

      return res.json({ artists: [], source: 'spotify-empty' });
    }

    const nowRes = await fetch(NOW_PLAYING_URL, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (nowRes.status === 204 || nowRes.status > 400) {
      const recentRes = await fetch(RECENT_URL, {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      const recentData = await recentRes.json();
      const track = recentData.items?.[0]?.track;
      if (!track) return res.json({ isPlaying: false, track: null });
      return res.json({
        isPlaying: false,
        track: {
          name:     track.name,
          artist:   track.artists.map(a => a.name).join(', '),
          album:    track.album.name,
          albumArt: track.album.images[0]?.url,
          url:      track.external_urls.spotify,
          duration: track.duration_ms,
          progress: 0,
        }
      });
    }
    const data  = await nowRes.json();
    const track = data.item;
    return res.json({
      isPlaying: data.is_playing,
      track: {
        name:     track.name,
        artist:   track.artists.map(a => a.name).join(', '),
        album:    track.album.name,
        albumArt: track.album.images[0]?.url,
        url:      track.external_urls.spotify,
        duration: track.duration_ms,
        progress: data.progress_ms,
      }
    });
  } catch(e) {
    const isExpired = e.message === 'invalid_grant';
    if (isExpired) {
      if (type === 'recent') {
        return res.status(200).json({ tracks: [], source: 'token_expired', error: 'Spotify refresh token expired (invalid_grant)' });
      }
      if (type === 'top-artists') {
        return res.status(200).json({ artists: [], source: 'token_expired', error: 'Spotify refresh token expired (invalid_grant)' });
      }
    }
    return res.status(isExpired ? 401 : 500).json({ error: 'Spotify API error', source: isExpired ? 'token_expired' : 'error', detail: e.message });
  }
}