/* ── Shared Configuration & Utilities ── */
export const CONFIG = {
  usernames: {
    letterboxd: 'asad_k',
    lastfm: 'Asad991',
    github: 'Asad101001',
    twitter: 'As4d_41'
  },
  currently: {
    reading: '1984 George Orwell',
    tv: {
      title: 'House of the Dragon',
      season: 3,
      episode: 8,
      watching: false,
      lastWatched: '2026-08-18T05:06:00.000Z'
    },
    series: ['House of the Dragon', 'Off Campus', 'Adults', 'Widow\'s Bay', 'Euphoria', 'The Great', 'Shrinking', 'Batman: The Animated Series', 'Dark', 'Lost']
  },
  big3: {
    players: [
      { name: 'Lamine Yamal', shortName: 'LAMINE', fallback: '19', image: '/images/footballers/lamine_barca.webp' },
      { name: 'Pedri',        shortName: 'PEDRI',  fallback: '8',  image: '/images/footballers/pedri_barca.webp' },
      { name: 'Désiré Doué',  shortName: 'DOUÉ',   fallback: '14', image: '/images/footballers/doue.webp' }
    ],
    watchlist: [
      { title: 'Dune: Part Two', searchQuery: 'Dune: Part Two' },
      { title: 'The Batman Part II', searchQuery: 'The Batman Part II' },
      { title: 'Blade Runner 2049', searchQuery: 'Blade Runner 2049' }
    ],
    seriesWatchlist: [
      { title: 'Lost' },
      { title: 'Dark' },
      { title: 'Cape Fear' },
      { title: 'The Wire' }
    ]
  }
};

/**
 * Simple HTML escaping to prevent XSS.
 */
export function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
