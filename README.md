```
    _    ____    _    ____  
   / \  / ___|  / \  |  _ \ 
  / _ \ \___ \ / _ \ | | | |
 / ___ \ ___) / ___ \| |_| |
/_/   \_\____/_/   \_\____/ 
   P O R T F O L I O
```

<div align="center">

**`muhammadasad-portfolio.vercel.app`**

[![Vercel](https://img.shields.io/badge/Deployed%20on-Vercel-black?style=flat-square&logo=vercel)](https://muhammadasad-portfolio.vercel.app)
[![Vanilla JS](https://img.shields.io/badge/Vanilla-JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Vite](https://img.shields.io/badge/Build-Vite%208-646CFF?style=flat-square&logo=vite)](https://vite.dev)
[![License](https://img.shields.io/badge/License-ISC-00ff41?style=flat-square)](#)

*CS Student · UBIT, University of Karachi '28 · Python · AWS · AI/ML*

</div>

---

```
asad@2006:~/portfolio$ cat OVERVIEW.md
```

A performance-obsessed personal portfolio with live data widgets, sharp-edged neo-brutalist paper editorial styling (`0px` outer card borders), runtime themes, Vercel serverless functions, and a single master `requestAnimationFrame` loop. **Deliberately vanilla** — no React, no Vue, no overhead.

---

## `$ ls -la`

```
portfolio/
|
+-- api/                        <-- Vercel serverless functions (ESM)
|   +-- spotify.js              <-- OAuth refresh -> Now Playing, Recent & Top Artists
|   +-- spotify-svg.js          <-- Dynamic Spotify SVG card renderer
|   +-- search-artist.js        <-- Spotify API artist search with caching
|   +-- current-show.js         <-- Trakt watching -> TMDB -> TVmaze poster chain
|   +-- watchlist.js            <-- Trakt watchlist -> poster resolution
|   +-- letterboxd.js           <-- Letterboxd RSS proxy
|   +-- twitter.js              <-- X API v2 / optional X_RSS_FEED_URL / RSS / FxTwitter
|   +-- linkedin-post.js        <-- Upstash Redis KV: GET (public) / POST
|   \-- icon.js                 <-- Icon proxy helper
|
+-- components/                 <-- HTML partials (inlined at build)
|   +-- loading-screen.html     <-- 3D CSS cube intro animation
|   +-- nav.html                <-- Fixed nav + mobile drawer
|   +-- hero.html               <-- Main hero card, kinetic canvas, terminal, clock
|   +-- about.html              <-- Stats, WIP cards, GitHub heatmap
|   +-- projects.html           <-- 4 featured cards + 4-col Additional Projects grid
|   +-- experience.html         <-- Experience & humor accordion
|   +-- tech-stack.html         <-- Arsenal grid (Web, Mobile, Cloud, AI/ML)
|   +-- education.html          <-- Staggered timeline
|   +-- contact.html            <-- Social links, Spotify, Barca, Trackers, X feed
|   \-- overlays.html           <-- Cursor glow, toast, certs drawer
|
+-- css/
|   +-- style.css               <-- Master stylesheet (@import chain)
|   +-- base.css                <-- Variables, resets, typography
|   +-- themes.css              <-- Theme definitions
|   +-- modules.css             <-- Barrel file for component modules
|   +-- modules/                <-- hero, arsenal, projects, barca, twitter, scroll-morph, etc.
|   +-- mobile.css              <-- Mobile overrides + sharp 0px outer card edges
|   +-- desktop.css             <-- Desktop-only enhancements
|   \-- perf.css                <-- PERFORMANCE OVERRIDES (must be last)
|
+-- js/
|   +-- app.js                  <-- Global state + master rAF loop
|   +-- projects.js             <-- Subpage interaction script
|   \-- modules/
|       +-- loader.js           <-- 3D intro + particle system
|       +-- canvas.js           <-- Star/nebula canvas (30fps capped)
|       +-- matrix-hero.js      <-- Hero kinetic 3D visual
|       +-- animations.js       <-- Magnetic effects, parallax
|       +-- ui.js               <-- Nav, typewriter, counters, Arsenal interactions
|       +-- terminal.js         <-- Interactive CLI (`project retenera`, etc.)
|       +-- widgets.js          <-- Live data widgets (Spotify, Barca, GitHub, etc.)
|       +-- twitter.js          <-- X feed renderer (honest dates, non-EN translate gate)
|       +-- theme.js            <-- Runtime theme engine
|       +-- mobile.js           <-- Touch feedback logic
|       \-- desktop.js          <-- Smooth scrolling + desktop polish
|
+-- projects/                   <-- 8 project case-study pages (01/08 - 08/08)
|   +-- asaaniyat.html          <-- 01/08 Featured: Voice-first AI marketplace
|   +-- legaleaseai.html        <-- 02/08 Featured: AI Urdu legal analyzer & RAG
|   +-- pollpulse.html          <-- 03/08 Featured: Real-time AWS polling platform
|   +-- retenera.html           <-- 04/08 Featured (In Progress): Study engine monorepo
|   +-- mogscope.html           <-- 05/08 Additional: 68-point facial landmark analyzer
|   +-- devpulse.html           <-- 06/08 Additional: Git telemetry & workload analyzer
|   +-- ubit-gpa-calculator.html<-- 07/08 Additional: UBIT GPA & batch results portal
|   \-- wc-simulator.html       <-- 08/08 Additional: C++/Raylib binary-tree simulator
|
+-- public/                     <-- Static assets (WebP/MP4 optimized), sitemap.xml, llms.txt
+-- demo.html                   <-- Video/demo viewer (noindex, nofollow)
+-- 404.html                    <-- Interactive kernel-panic 404 page
+-- vite.config.js              <-- Multi-page Vite 8 build config
\-- vercel.json                 <-- Security headers (CSP, COOP, XFO, HSTS) & caching
```

---

## `$ cat ARCHITECTURE.md`

### The rAF Loop

Everything per-frame runs through **one** loop, registered in `app.js`:

```
window._scrollTasks = []   <-- modules push tasks onto this array
          |
          v
requestAnimationFrame(loop)
    +-- update window._lerpY   (lerp factor: 0.068)
    +-- run canvas.js draw()   (star field, 30fps gated)
    +-- run animations.js      (parallax, hero shrink)
    +-- run ui.js tasks        (nav hide/show, back-to-top ring)
    \-- run cursor glow        (smooth follower)
```

### Performance & Security Contract

| Rule | How it's enforced |
|------|-------------------|
| No `backdrop-filter` on cards | `css/perf.css` overrides `none !important` site-wide |
| No `getBoundingClientRect` in loops | Use `IntersectionObserver` instead |
| No lerp scroll on mobile | `window._isMobile` guard in `app.js` |
| Sharp `0px` outer edges | Consistent on both desktop & mobile; rounded corners on inner media/avatars |
| Optimized project media | WebP previews (`~13–43 KB`), H.264 `faststart` MP4 demos |
| Social preview cards | Raster `1200×630` `og:image` (`retenera-og.png`, `.webp` on other projects) |
| Active security headers | `vercel.json` serves CSP (`frame-ancestors 'none'`), COOP, XFO, HSTS, `nosniff`, `Permissions-Policy` (no legacy `routes` override) |
| Scoped immutable caching | 1-year `immutable` strictly on hashed `/assets/*` & fonts; `must-revalidate` on unhashed `/css/themes/*` |
| True HTTP 404s | Native Vercel `404.html` serving (no soft-404 rewrite catch-all) |

---

## `$ cat WIDGETS.md`

```
Live widgets (js/modules/widgets.js + js/modules/twitter.js)
+-- GitHub Commit Line        -> api.github.com (Live repo status)
+-- Book Cover                -> openlibrary.org (Currently reading)
+-- Letterboxd Last Watched   -> /api/letterboxd (RSS proxy)
+-- TV Tracking               -> /api/current-show -> Trakt -> TMDB -> TVmaze
+-- Barca Scorecard           -> site.api.espn.com (Live match data + comp logos)
+-- Recent Scrobbles & Top    -> /api/spotify?type=recent & ?type=top-artists
+-- Spotify Now Playing       -> /api/spotify (OAuth-secured)
+-- Latest from X             -> /api/twitter (X API v2 / X_RSS_FEED_URL / RSS / FxTwitter, newest-first)
+-- LinkedIn Latest Post      -> /api/linkedin-post (Upstash Redis KV)
+-- Visitor XP System         -> localStorage visit persistence
+-- GitHub Heatmap            -> github-contributions-api (Live activity)
+-- Coding Clock (PKT)        -> Zone-aware status strings
\-- Big 3 Social Widget       -> TheSportsDB + iTunes + Wikipedia
```

---

## `$ cat SETUP.md`

### Prerequisites

- **Node.js `>= 20.19.0` or `>= 22.12.0`** (Vite 8 requirement)
- Vercel CLI (optional, for local serverless API testing)

### Local Development

```bash
git clone https://github.com/Asad101001/portfolio.git
cd portfolio
npm install
npm run dev          # -> http://localhost:5173
npm run build        # -> builds theme CSS + dist/
```

API functions require environment variables locally. Use `vercel dev` for full API testing.

### Environment Variables

```env
# Spotify (OAuth: Now Playing, Recent Scrobbles, Top Artists)
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REFRESH_TOKEN=...

# Trakt + TMDB
TRAKT_CLIENT_ID=...
TRAKT_USERNAME=...
TMDB_API_KEY=...

# LinkedIn post storage (Upstash Redis)
UPSTASH_REDIS_REST_URL=...
UPSTASH_REDIS_REST_TOKEN=...
LINKEDIN_POST_SECRET=...

# X / Twitter (optional — both free RSS and official v2 supported)
X_RSS_FEED_URL=...        # Free RSS bridge URL (RSS.app / public RSSHub)
X_BEARER_TOKEN=...        # Optional official X API v2 bearer token
```

---

## `$ cat GOTCHAS.md`

```diff
- DON'T add backdrop-filter to glass cards
  Caused ~50x scroll slowdown. Removed from all cards in perf.css.

- DON'T mix legacy "routes" with "headers" in vercel.json
  Vercel ignores the headers block when "routes" is present. Keep "headers" clean
  and let Vercel serve 404.html natively for true HTTP 404 responses.

- DON'T use SVG files for og:image / twitter:image
  X, LinkedIn, WhatsApp, and Discord ignore SVG previews. Keep raster PNG/WebP
  (e.g. retenera-og.png) for meta tags even if rendering an SVG inline.

- DON'T re-add api/lastfm.js
  Last.fm returned Pro-only error 33. Recent scrobbles & top artists run on Spotify.

- DON'T call getBoundingClientRect() inside scroll listeners or rAF
  Forces synchronous layout recalc. Use IntersectionObserver instead.

! X/Twitter feed reliability
  Unauthenticated syndication/Nitter omits fresh retweets and returns older posts
  out of order. Set X_RSS_FEED_URL (free) or X_BEARER_TOKEN for fresh results;
  api/twitter.js sorts strictly newest-first and reserves hardcoded fallbacks
  strictly for total live outages.
```

---

## `$ cat CONTEXT.md`

### Social Handles Reference

| Platform | Handle / Link |
|----------|---------------|
| **GitHub** | [Asad101001](https://github.com/Asad101001) |
| **LinkedIn** | [muhammadasadk](https://www.linkedin.com/in/muhammadasadk/) |
| **Email** | muhammadasadk42@gmail.com |
| **Discord** | asad101001 |
| **Instagram** | @muhammadasad.k_ |
| **Medium** | @muhammadasadk42 |
| **Trakt** | as4d |
| **Letterboxd** | [asad_k](https://letterboxd.com/asad_k/) |
| **Simkl** | [8343435](https://simkl.com/8343435) |
| **Twitter/X** | [As4d_41](https://x.com/As4d_41) |

---

<div align="center">

```
asad@2006:~/portfolio$ █
```

[![GitHub](https://img.shields.io/badge/GitHub-Asad101001-181717?style=flat-square&logo=github)](https://github.com/Asad101001)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-muhammadasadk-0077B5?style=flat-square&logo=linkedin)](https://www.linkedin.com/in/muhammadasadk/)
[![Portfolio](https://img.shields.io/badge/Portfolio-Live-00ff41?style=flat-square)](https://muhammadasad-portfolio.vercel.app)

*Build broken things. Understand why they broke. Spend ages unbreaking them.*

</div>
