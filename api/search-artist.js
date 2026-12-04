const CLIENT_ID     = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;
let REFRESH_TOKEN = process.env.SPOTIFY_REFRESH_TOKEN;

const TOKEN_URL  = 'https://accounts.spotify.com/api/token';
const SEARCH_URL = 'https://api.spotify.com/v1/search';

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
    REFRESH_TOKEN = null;
    delete process.env.SPOTIFY_REFRESH_TOKEN;
    console.error('Spotify Refresh Token expired (invalid_grant). Token discarded. Please re-authenticate.');
    throw new Error('invalid_grant');
  }
  return data;
}

function pickMatchingArtist(items, targetName, nameProp = 'name') {
  if (!items || !items.length) return null;
  const target = (targetName || '').trim().toLowerCase();

  // 1. Exact match (case-insensitive)
  const exact = items.find(it => (it[nameProp] || '').trim().toLowerCase() === target);
  if (exact) return exact;

  // 2. Starts with target or target starts with name
  const starts = items.find(it => {
    const n = (it[nameProp] || '').trim().toLowerCase();
    return n.startsWith(target) || target.startsWith(n);
  });
  if (starts) return starts;

  // 3. Contains target
  const contains = items.find(it => {
    const n = (it[nameProp] || '').trim().toLowerCase();
    return n.includes(target) || target.includes(n);
  });
  if (contains) return contains;

  // 4. Default to top search result from provider
  return items[0];
}

function sendImage(res, payload) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=43200');
  return res.json(payload);
}

function isRealDeezerImage(url) {
  return Boolean(url) && !/\/artist\/\//.test(url) && !/\/images\/artist\/?$/.test(url);
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  const { name } = req.query;
  if (!name) return res.status(400).json({ error: 'Query parameter "name" is required' });

  // 1. Try Spotify Search API
  try {
    if (CLIENT_ID && CLIENT_SECRET && REFRESH_TOKEN) {
      const { access_token } = await getAccessToken();
      const searchRes = await fetch(`${SEARCH_URL}?q=${encodeURIComponent(name)}&type=artist&limit=5&market=US`, {
        headers: { Authorization: `Bearer ${access_token}` },
      });

      if (searchRes.ok) {
        const data = await searchRes.json();
        const items = data.artists?.items || [];
        const artist = pickMatchingArtist(items, name, 'name');

        if (artist && artist.images && artist.images.length > 0) {
          return sendImage(res, {
            name:  artist.name,
            image: artist.images[0].url
          });
        }
      }
    }
  } catch (e) {
    console.warn('Spotify API failed, falling back to Deezer', e.message);
  }

  // 2. Fallback to Deezer API
  try {
    const dzRes = await fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(name)}&limit=5`);
    if (dzRes.ok) {
      const dzData = await dzRes.json();
      const dzItems = dzData.data || [];
      const artist = pickMatchingArtist(dzItems, name, 'name');

      const dzImage = artist && [artist.picture_xl, artist.picture_big, artist.picture_medium, artist.picture].find(isRealDeezerImage);
      if (dzImage) {
        return sendImage(res, { name: artist.name, image: dzImage });
      }
    }
  } catch (e) {
    console.warn('Deezer API failed, falling back to iTunes', e.message);
  }

  // 3. Fallback to iTunes / Apple Music Artwork
  try {
    const itunesRes = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=album&limit=5`);
    if (itunesRes.ok) {
      const itunesData = await itunesRes.json();
      const itunesItems = itunesData.results || [];
      const match = pickMatchingArtist(itunesItems, name, 'artistName');

      if (match && match.artworkUrl100) {
        return sendImage(res, {
          name: match.artistName,
          image: match.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg')
        });
      }
    }
  } catch (e) {
    console.warn('iTunes API fallback failed', e.message);
  }

  // 4. Complete failure
  return res.json({ image: null });
}
