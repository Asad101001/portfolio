/* ── Shared Configuration & Utilities ── */
import { CONFIG, escHtml } from './config.js';
export { CONFIG, escHtml };

/* ══════════════════════════════════════════════════════════
   IMAGE / DATA UTILITY HELPERS — FIXED VERSION
   ══════════════════════════════════════════════════════════ */

function _toHttpsUrl(url) {
  if (!url || typeof url !== 'string') return null;
  return url.replace(/^http:\/\//i, 'https://');
}

/**
 * TVmaze — free, no key, CORS-safe.
 * Falls back to iTunes TV show search for better coverage.
 */
function _tvmazePoster(title) {
  // 1. Clean title: remove EVERYTHING after ' s\d+' or ' Season \d+'
  // We use split and then take the first part to be extra safe
  var clean = title.replace(/\s[sS]\d+.*/g, '')
                   .replace(/\sSeason\s\d+.*/gi, '')
                   .replace(/[:\-]/g, ' ')
                   .replace(/\s+/g, ' ')
                   .trim();

  var search = function(term) {
    return fetch('https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(term))
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        return d && d.image ? _toHttpsUrl(d.image.medium || d.image.original || null) : null;
      })
      .then(function(url) {
        if (url) return url;
        // iTunes TV fallback — free, CORS-safe, no key
        return fetch(
          'https://itunes.apple.com/search?term=' + encodeURIComponent(term) +
          '&media=tvShow&entity=tvSeason&limit=1'
        )
          .then(function(r) { return r.ok ? r.json() : null; })
          .then(function(d) {
            if (d && d.results && d.results[0] && d.results[0].artworkUrl100) {
              return _toHttpsUrl(d.results[0].artworkUrl100.replace('100x100bb', '600x600bb'));
            }
            return null;
          })
          .catch(function() { return null; });
      })
      .catch(function() { return null; });
  };

  return search(clean).then(function(res) {
    if (res) return res;
    // Fallback: If 3+ words, try first 2
    var parts = clean.split(' ');
    if (parts.length > 2) {
      return search(parts.slice(0, 2).join(' '));
    }
    return null;
  });
}

/**
 * Universal date parser with UTC normalization for date strings lacking timezone.
 */
function parseUniversalDate(dateStr) {
  if (!dateStr) return null;
  if (typeof dateStr === 'number') return new Date(dateStr);
  var s = String(dateStr).trim();
  // If string is YYYY-MM-DD HH:MM:SS without timezone (e.g. from rss2json), parse as UTC
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(s)) {
    s = s.replace(' ', 'T') + 'Z';
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    var parts = s.split('-');
    return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  }
  var d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Universal time ago helper.
 */
function timeAgo(dateStr) {
  if (!dateStr) return '';
  var date = parseUniversalDate(dateStr);
  if (!date) return '';
  var diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 0)     return 'just now';
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 86400 * 2) return 'yesterday';
  if (diff < 86400 * 10) return Math.floor(diff / 86400) + 'd ago';
  if (diff < 86400 * 30) return Math.floor(diff / (86400 * 7)) + 'w ago';
  return Math.floor(diff / (86400 * 30)) + 'mo ago';
}


/**
 * FIXED: Movie poster via Wikipedia Rest API (primary) + iTunes fallback.
 * Wikipedia is excellent for finding high-quality "main" images for films.
 */
function _moviePoster(title) {
  var rawSlug = title.replace(/ /g, '_');
  var clean = title.replace(/[:\-]/g, ' ').replace(/\s+/g, ' ').trim();
  var wikiSlug = clean.replace(/ /g, '_');

  var wikiFetch = fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(rawSlug))
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(d) {
      return (d && d.thumbnail && d.thumbnail.source) ? _toHttpsUrl(d.thumbnail.source) : null;
    });

  var itunesFetch = function(term) {
    return fetch('https://itunes.apple.com/search?term=' + encodeURIComponent(term) + '&media=movie&limit=1')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        if (d && d.results && d.results[0] && d.results[0].artworkUrl100) {
          return _toHttpsUrl(d.results[0].artworkUrl100.replace('100x100bb', '600x600bb'));
        }
        return null;
      });
  };

  return wikiFetch.then(function(res) {
    if (res) return res;

    // Try cleaned wiki slug (stripped colons/dashes)
    return fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(wikiSlug))
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) { return (d && d.thumbnail && d.thumbnail.source) ? _toHttpsUrl(d.thumbnail.source) : null; })
      .then(function(resC) {
        if (resC) return resC;
        
        // Fallback 1: Try stripping anything in parentheses or after colon
        var simpler = clean.replace(/\(.*\)/, '').replace(/:.*/, '').trim();
        if (simpler && simpler !== clean) {
           return fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(simpler.replace(/ /g, '_')))
             .then(function(r){ return r.ok ? r.json() : null; })
             .then(function(d){ return (d && d.thumbnail && d.thumbnail.source) ? _toHttpsUrl(d.thumbnail.source) : null; })
             .then(function(resS) {
                if (resS) return resS;
                return itunesFetch(clean);
             });
        }

        return itunesFetch(clean).then(function(res2) {
          if (res2) return res2;
          var parts = clean.split(' ');
          if (parts.length > 2) return itunesFetch(parts.slice(0, 2).join(' '));
          return null;
        });
      });
  }).catch(function() { return null; });
}


function _artistImage(name) {
  if (!name) return Promise.resolve(null);

  // 1. Spotify / Deezer / iTunes via serverless API
  return fetch('/api/search-artist?name=' + encodeURIComponent(name))
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(data) {
      if (data && data.image) return data.image;

      // 2. Direct client-side iTunes fallback (CORS enabled)
      return fetch('https://itunes.apple.com/search?term=' + encodeURIComponent(name) + '&entity=album&limit=5')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(itunes) {
          if (itunes && itunes.results && itunes.results.length) {
            var target = name.trim().toLowerCase();
            var match = itunes.results.find(function(it) {
              var n = (it.artistName || '').trim().toLowerCase();
              return n === target || n.indexOf(target) !== -1 || target.indexOf(n) !== -1;
            }) || itunes.results[0];
            if (match && match.artworkUrl100) {
              return match.artworkUrl100.replace('100x100bb.jpg', '600x600bb.jpg');
            }
          }

          // 3. Wikipedia summary fallback
          return fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(name))
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(wiki) {
              return (wiki && wiki.thumbnail && wiki.thumbnail.source) ? wiki.thumbnail.source : null;
            })
            .catch(function() { return null; });
        })
        .catch(function() { return null; });
    })
    .catch(function() { return null; });
}

/**
 * Footballer headshot: local verified photo first, then TheSportsDB + Wikipedia fallback.
 */
function _sportsdbPlayer(pObj) {
  if (pObj && pObj.image) return Promise.resolve(pObj.image);
  var name = typeof pObj === 'string' ? pObj : pObj.name;
  var wikiQ = (typeof pObj === 'object' && pObj.wikiQuery) ? pObj.wikiQuery : name.replace(/ /g, '_');

  // Try TheSportsDB first
  return fetch('https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=' + encodeURIComponent(name))
    .then(function(r) { return r.ok ? r.json() : null; })
    .then(function(d) {
      var p = d && d.player && d.player[0];
      if (p && (p.strCutout || p.strThumb || p.strRender)) {
        return p.strCutout || p.strThumb || p.strRender;
      }
      // Wikipedia Rest Summary fallback
      return fetch('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(wikiQ))
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d2) {
          return (d2 && d2.thumbnail && d2.thumbnail.source) ? _toHttpsUrl(d2.thumbnail.source) : null;
        });
    })
    .catch(function() { return null; });
}

/**
 * Parse a Letterboxd RSS title into clean title + star string.
 */
function _parseLetterboxd(rawTitle) {
  var ratingMatch = rawTitle.match(/\s*[-–]\s*(★+½?)\s*$/);
  var starsStr = ratingMatch ? ratingMatch[1] : '';
  var title = rawTitle
    .replace(/\s*[-–]\s*★.*$/, '')
    .replace(/,\s*\d{4}\s*$/, '')
    .split('...')[0]
    .trim();
  return { title: title || rawTitle.split('...')[0].trim(), starsStr: starsStr };
}

/**
 * Build HTML for a 5-star display.
 */
function _starsHTML(starsStr) {
  if (!starsStr) return '';
  var full = (starsStr.match(/★/g) || []).length;
  var half = starsStr.indexOf('½') !== -1;
  var out  = '<span class="star-rating">';
  for (var i = 0; i < 5; i++) {
    if (i < full) {
      out += '<span class="star-filled">★</span>';
    } else if (i === full && half) {
      out += '<span class="star-half">½</span>';
      half = false;
    } else {
      out += '<span class="star-empty">★</span>';
    }
  }
  return out + '</span>';
}


/* ── GitHub Live Commit Tracker ─────────────────────────────── */
(function() {
  var commitLine = document.getElementById('git-commit-line');
  if (!commitLine) return;

  var REPO       = 'Asad101001/portfolio-v2';
  var GITHUB_API = 'https://api.github.com/repos/' + REPO + '/commits/main';

  function fetch(url, options) { return window.fetch(url, options); }

  fetch(GITHUB_API, { headers: { 'Accept': 'application/vnd.github.v3+json' } })
    .then(function(r) {
      if (!r.ok) throw new Error('GitHub API ' + r.status);
      return r.json();
    })
    .then(function(data) {
      var sha  = (data.sha || '').slice(0, 7);
      var msg  = (data.commit && data.commit.message ? data.commit.message : '').split('\n')[0].slice(0, 52);
      var when = data.commit && data.commit.author ? timeAgo(data.commit.author.date) : '';
      commitLine.textContent = sha + ' ' + msg + (when ? ' (' + when + ')' : '');
      commitLine.style.opacity = '1';
    })
    .catch(function() {
      commitLine.textContent = 'a1b2c3d feat: portfolio - latest build';
      commitLine.style.opacity = '0.55';
    });
})();


/* ── Currently Into - Dynamic Card ─────────────────────────── */
(function () {

  /* ── Book Cover via Open Library Search ── */
  var readingCover       = document.getElementById('reading-cover');
  var readingPlaceholder = document.getElementById('reading-placeholder');
  var readingTitle       = document.getElementById('reading-title');

  if (readingCover && CONFIG.currently.reading) {
    function fetchBook(query) {
      fetch('https://openlibrary.org/search.json?q=' + encodeURIComponent(query) + '&limit=5')
        .then(function(r) { return r.json(); })
        .then(function(data) {
          if (data.docs && data.docs.length) {
            var doc = data.docs.find(function(d) { return d.cover_i; }) || data.docs[0];
            if (doc) {
              if (doc.cover_i) {
                var url = 'https://covers.openlibrary.org/b/id/' + doc.cover_i + '-L.jpg';
                readingCover.src = url;
                readingCover.onerror = function() {
                  readingCover.style.display = 'none';
                  if (readingPlaceholder) readingPlaceholder.style.display = 'flex';
                };
                readingCover.style.display = 'block';
                if (readingPlaceholder) readingPlaceholder.style.display = 'none';
              }
              if (readingTitle) {
                readingTitle.textContent = doc.title + (doc.author_name ? ' - ' + doc.author_name[0] : '');
              }
            }
          } else if (query !== CONFIG.currently.reading.split(' ')[0]) {
            fetchBook(CONFIG.currently.reading.split(' ')[0]);
          }
        })
        .catch(function() {
          if (readingPlaceholder) readingPlaceholder.style.display = 'flex';
        });
    }
    fetchBook(CONFIG.currently.reading);
  }

  /* ── Media Hub: Movies (Letterboxd RSS) — with star ratings ── */
  var moviePoster      = document.getElementById('watching-poster');
  var moviePlaceholder = document.getElementById('watching-placeholder');
  var movieTitle       = document.getElementById('movie-title');

  if (moviePoster) {
    var LB_USER = CONFIG.usernames.letterboxd;

    /**
     * Parse Letterboxd RSS XML string directly (no third-party JSON API dependency).
     */
    function _parseLbRssXml(xmlStr) {
      try {
        var parser = new DOMParser();
        var doc    = parser.parseFromString(xmlStr, 'text/xml');
        var items  = doc.querySelectorAll('item');
        if (!items || !items.length) return null;
        var item = items[0];
        var title       = item.querySelector('title')    ? item.querySelector('title').textContent    : '';
        var link        = item.querySelector('link')     ? item.querySelector('link').textContent.trim() : '';
        var pubDate     = item.querySelector('pubDate')  ? item.querySelector('pubDate').textContent  : '';
        var wEl = item.getElementsByTagName('letterboxd:watchedDate')[0] || item.querySelector('watchedDate');
        var watchedDate = wEl ? wEl.textContent.trim() : '';
        var description = item.querySelector('description') ? item.querySelector('description').textContent : '';
        // Extract thumbnail from <description> HTML
        var imgMatch = description.match(/<img[^>]+src=["']([^"']+)["']/i);
        var thumbnail = imgMatch ? imgMatch[1] : '';
        return { title: title, link: link, pubDate: pubDate, watchedDate: watchedDate, thumbnail: thumbnail, description: description };
      } catch (e) {
        return null;
      }
    }

    /**
     * Try multiple RSS fetch strategies in order with 5-minute TTL caching.
     * Returns a Promise resolving to { title, pubDate, watchedDate, thumbnail } or null.
     */
    function _fetchLbRss() {
      var rssUrl = 'https://letterboxd.com/' + LB_USER + '/rss/';
      sessionStorage.removeItem('asad_lb_cache');
      sessionStorage.removeItem('asad_lb_cache_v2');
      var cache = sessionStorage.getItem('asad_lb_cache_v3');
      if (cache) {
        try {
          var parsedCache = JSON.parse(cache);
          if (parsedCache && parsedCache.timestamp && (Date.now() - parsedCache.timestamp < 300000)) {
            return Promise.resolve(parsedCache.data);
          }
        } catch(e) {}
      }

      function _saveCache(data) {
        if (data) {
          try {
            sessionStorage.setItem('asad_lb_cache_v3', JSON.stringify({ timestamp: Date.now(), data: data }));
          } catch(_) {}
        }
        return data;
      }

      // Strategy 1: Local Vercel Serverless Function (Most Reliable)
      return fetch('/api/letterboxd?user=' + encodeURIComponent(LB_USER))
        .then(function(r) { return r.ok ? r.text() : null; })
        .then(function(xml) {
          if (!xml) return null;
          var parsed = _parseLbRssXml(xml);
          return _saveCache(parsed);
        })
        .catch(function() { return null; })
        // Strategy 2: codetabs.com CORS proxy (Reliable public proxy)
        .then(function(res) {
          if (res) return res;
          return fetch('https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(rssUrl))
            .then(function(r) { return r.ok ? r.text() : null; })
            .then(function(xml) {
              if (!xml) return null;
              var parsed = _parseLbRssXml(xml);
              return _saveCache(parsed);
            })
            .catch(function() { return null; });
        })
        // Strategy 3: allorigins.win RAW proxy
        .then(function(res) {
          if (res) return res;
          return fetch('https://api.allorigins.win/raw?url=' + encodeURIComponent(rssUrl))
            .then(function(r) { return r.ok ? r.text() : null; })
            .then(function(xml) {
              if (!xml) return null;
              var parsed = _parseLbRssXml(xml);
              return _saveCache(parsed);
            })
            .catch(function() { return null; });
        })
        // Strategy 4: rss2json.com (fallback when others fail)
        .then(function(res) {
          if (res) return res;
          var jsonUrl = 'https://api.rss2json.com/v1/api.json?rss_url=' +
                        encodeURIComponent(rssUrl) + '&_t=' + Date.now();
          return fetch(jsonUrl)
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) {
              if (data && data.items && data.items.length) {
                var item = data.items[0];
                var thumb = item.thumbnail || '';
                if (!thumb) {
                  var src = (item.description || '') + (item.content || '');
                  var m   = src.match(/src=["']([^"']+)["']/i);
                  if (m) thumb = m[1];
                }
                var rawPub = item.pubDate || item.pubdate || '';
                // Ensure rss2json pubDate has timezone context
                if (rawPub && /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(rawPub.trim())) {
                  rawPub = rawPub.trim().replace(' ', 'T') + 'Z';
                }
                var result = { title: item.title, link: item.link || '', pubDate: rawPub, thumbnail: thumb };
                return _saveCache(result);
              }
              return null;
            })
            .catch(function() { return null; });
        });
    }

    function fetchMovie() {
      _fetchLbRss()
        .then(function(latest) {
          if (!latest) throw new Error('No items');

          var url = latest.thumbnail || '';
          if (!url && latest.description) {
            var m = latest.description.match(/src=["']([^"']+)["']/i);
            if (m) url = m[1];
          }

          // Try to get a better poster via Wikipedia / iTunes if thumbnail is missing/small
          var posterPromise = url
            ? Promise.resolve(url)
            : (latest.title ? _moviePoster(_parseLetterboxd(latest.title).title) : Promise.resolve(null));

          posterPromise.then(function(finalUrl) {
            if (finalUrl) {
              moviePoster.src = finalUrl;
              moviePoster.onerror = function() {
                moviePoster.style.display = 'none';
                if (moviePlaceholder) moviePlaceholder.style.display = 'flex';
              };
              moviePoster.style.display = 'block';
              if (moviePlaceholder) moviePlaceholder.style.display = 'none';
            }
          });

          if (movieTitle && latest.title) {
            var parsed = _parseLetterboxd(latest.title);
            // Make title a clickable Letterboxd link
            var filmUrl = latest.link || ('https://letterboxd.com/search/' + encodeURIComponent(parsed.title) + '/');
            movieTitle.innerHTML = '<a href="' + filmUrl + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="Open on Letterboxd">' + parsed.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';

            var starsEl = document.getElementById('movie-rating-stars');
            if (!starsEl) {
              starsEl = document.createElement('span');
              starsEl.id = 'movie-rating-stars';
              if (movieTitle.parentNode) {
                movieTitle.parentNode.insertBefore(starsEl, movieTitle.nextSibling);
              }
            }
            starsEl.innerHTML = _starsHTML(parsed.starsStr);
            var movieYearEl = document.getElementById('movie-year');
            if (movieYearEl) {
              movieYearEl.style.display = 'none';
              movieYearEl.textContent = '';
            }

            var pubDate = latest.pubDate;
            var watchedDate = latest.watchedDate;
            var timeLabel = '';

            if (watchedDate) {
              var now = new Date();
              var todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
              var yestDate = new Date(now.getTime() - 86400000);
              var yestStr = yestDate.getFullYear() + '-' + String(yestDate.getMonth() + 1).padStart(2, '0') + '-' + String(yestDate.getDate()).padStart(2, '0');

              if (watchedDate === todayStr) {
                timeLabel = pubDate ? timeAgo(pubDate) : 'today';
              } else if (watchedDate === yestStr) {
                timeLabel = 'yesterday';
              } else {
                timeLabel = timeAgo(watchedDate);
              }
            } else if (pubDate) {
              timeLabel = timeAgo(pubDate);
            }

            if (timeLabel) {
              var timeEl = document.getElementById('movie-logged-time');
              if (!timeEl) {
                timeEl = document.createElement('span');
                timeEl.id = 'movie-logged-time';
                timeEl.className = 'movie-timeline-label';
                if (starsEl) starsEl.appendChild(timeEl);
              }
              timeEl.textContent = ' \u2022 ' + timeLabel;
              starsEl.style.display = 'inline-flex';
              starsEl.style.alignItems = 'center';
            }
          }
        })
        .catch(function() {
          if (moviePlaceholder) moviePlaceholder.style.display = 'flex';
          // Show the title at minimum from config if everything fails
          if (movieTitle) movieTitle.textContent = 'Visit Letterboxd';
        });
    }
    fetchMovie();
    setInterval(fetchMovie, 60000 * 15);
  }

  /* ── Media Hub: TV Tracking (Trakt) ── */
  var tvPoster      = document.getElementById('tv-tracking-poster');
  var tvPlaceholder = document.getElementById('tv-tracking-placeholder');
  var tvTitle       = document.getElementById('tv-tracking-title');
  var tvStatus      = document.getElementById('tv-tracking-status');

  if (tvTitle) {
    function _renderTvFallback() {
      var tvConf = CONFIG.currently.tv;
      if (!tvConf || !tvConf.title) {
        if (tvTitle && CONFIG.currently.series.length) {
          var pick = CONFIG.currently.series[Math.floor(Math.random() * CONFIG.currently.series.length)];
          tvTitle.textContent = pick;
          _tvmazePoster(pick).then(function(posterUrl) {
            if (posterUrl && tvPoster) {
              tvPoster.src = posterUrl;
              tvPoster.onerror = function() {
                tvPoster.style.display = 'none';
                if (tvPlaceholder) tvPlaceholder.style.display = 'flex';
              };
              tvPoster.style.display = 'block';
              if (tvPlaceholder) tvPlaceholder.style.display = 'none';
            }
          });
        }
        if (tvStatus) tvStatus.textContent = 'Currently Watching Series/TV Show';
        return;
      }

      // Format title and add smaller season/episode subtitle
      if (tvTitle) {
        var showSearchUrl = 'https://www.imdb.com/find/?q=' + encodeURIComponent(tvConf.title) + '&s=tt';
        tvTitle.innerHTML = '<a href="' + showSearchUrl + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="View on IMDb">' + tvConf.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';
      }
      
      var metaEl = document.getElementById('tv-tracking-meta');
      if (!metaEl) {
        metaEl = document.createElement('div');
        metaEl.id = 'tv-tracking-meta';
        metaEl.style.fontSize = '0.75rem';
        metaEl.style.opacity = '0.7';
        metaEl.style.marginTop = '2px';
        metaEl.style.color = 'var(--cyan)';
        if (tvTitle && tvTitle.parentNode) {
          tvTitle.parentNode.insertBefore(metaEl, tvTitle.nextSibling);
        }
      }
      if (tvConf.season != null && tvConf.episode != null) {
        metaEl.textContent = 'Season ' + tvConf.season + ' \u2022 Episode ' + tvConf.episode;
        metaEl.style.display = 'block';
      } else {
        metaEl.style.display = 'none';
      }

      // Format status + timeago
      if (tvStatus) {
        var statusText = tvConf.watching ? 'Currently Watching' : 'Last Watched';
        if (tvConf.lastWatched) {
          statusText += ' \u2022 ' + timeAgo(tvConf.lastWatched);
        }
        tvStatus.textContent = statusText;
      }

      // Fetch from TVmaze (keyless, CORS-safe) for poster and season-based progress
      var tvmazeUrl = 'https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(tvConf.title) + '&embed=episodes';
      fetch(tvmazeUrl)
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(showData) {
          if (!showData) return;
          
          var imgUrl = showData.image ? (showData.image.medium || showData.image.original) : null;
          if (imgUrl && tvPoster) {
            tvPoster.src = imgUrl;
            tvPoster.onerror = function() {
              tvPoster.style.display = 'none';
              if (tvPlaceholder) tvPlaceholder.style.display = 'flex';
            };
            tvPoster.style.display = 'block';
            if (tvPlaceholder) tvPlaceholder.style.display = 'none';
          }

          var imdbUrl = (showData.externals && showData.externals.imdb)
            ? ('https://www.imdb.com/title/' + showData.externals.imdb + '/')
            : ('https://www.imdb.com/find/?q=' + encodeURIComponent(tvConf.title) + '&s=tt');
          if (tvTitle) {
            tvTitle.innerHTML = '<a href="' + imdbUrl + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="View on IMDb">' + tvConf.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';
          }
          
          var episodes = (showData._embedded && showData._embedded.episodes) || [];
          var seasonEpisodes = episodes.filter(function(e) { return e.season === tvConf.season; });
          var progressWrap = document.getElementById('tv-progress-wrap');
          var progressFill = document.getElementById('tv-progress-fill');
          // Only mark completed if the show itself has ended/been cancelled
          var showEnded = showData.status && (showData.status === 'Ended' || showData.status === 'Canceled');
          
          if (progressWrap && progressFill) {
            if (seasonEpisodes.length > 0 && tvConf.episode != null) {
              var percent = Math.round((tvConf.episode / seasonEpisodes.length) * 100);
              progressWrap.style.display = 'block';
              progressFill.style.transform = 'scaleX(' + (percent / 100) + ')';
              progressFill.style.width = '100%';
              
              var existingStamp = document.getElementById('tv-completed-stamp');
              if (percent === 100 && showEnded) {
                if (!existingStamp) {
                  existingStamp = document.createElement('div');
                  existingStamp.id = 'tv-completed-stamp';
                  existingStamp.className = 'completed-stamp hero-stamp';
                  existingStamp.textContent = 'COMPLETED';
                  if (tvPoster && tvPoster.parentNode) {
                    tvPoster.parentNode.appendChild(existingStamp);
                  }
                }
              } else {
                if (existingStamp) existingStamp.remove();
              }
            } else {
              progressWrap.style.display = 'none';
              var existingStamp = document.getElementById('tv-completed-stamp');
              if (existingStamp) existingStamp.remove();
            }
          }
        })
        .catch(function() {
          if (tvPlaceholder) tvPlaceholder.style.display = 'flex';
        });
    }

    function fetchTV() {
      fetch('/api/current-show?_t=' + Date.now())
        .then(function(r) { return r.json(); })
        .then(function(data) {
          if (!data || data.watching === null || data.watching === undefined || !data.title) {
            _renderTvFallback();
            return;
          }

          if (tvStatus) {
            var statusText = data.watching ? 'Currently Watching' : 'Last Watched';
            if (data.date) {
              statusText += ' \u2022 ' + timeAgo(data.date);
            }
            tvStatus.textContent = statusText;
          }

          if (tvTitle) {
            var showUrl = (data.imdb ? ('https://www.imdb.com/title/' + data.imdb + '/') : ('https://www.imdb.com/find/?q=' + encodeURIComponent(data.title) + '&s=tt'));
            tvTitle.innerHTML = '<a href="' + showUrl + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="View on IMDb">' + data.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';
          }
          
          var metaEl = document.getElementById('tv-tracking-meta');
          if (!metaEl) {
            metaEl = document.createElement('div');
            metaEl.id = 'tv-tracking-meta';
            metaEl.style.fontSize = '0.75rem';
            metaEl.style.opacity = '0.7';
            metaEl.style.marginTop = '2px';
            metaEl.style.color = 'var(--cyan)';
            if (tvTitle && tvTitle.parentNode) {
              tvTitle.parentNode.insertBefore(metaEl, tvTitle.nextSibling);
            }
          }
          if (data.season != null && data.episode != null) {
            metaEl.textContent = 'Season ' + data.season + ' \u2022 Episode ' + data.episode;
            metaEl.style.display = 'block';
          } else {
            metaEl.style.display = 'none';
          }

          var progressWrap = document.getElementById('tv-progress-wrap');
          var progressFill = document.getElementById('tv-progress-fill');
          // data.showEnded is passed from the API; only stamp if show is truly over
          if (progressWrap && progressFill) {
            if (data.progress != null) {
              progressWrap.style.display = 'block';
              progressFill.style.transform = 'scaleX(' + (data.progress / 100) + ')';
              progressFill.style.width   = '100%';
              
              var existingStamp = document.getElementById('tv-completed-stamp');
              if (data.progress === 100 && data.showEnded === true) {
                if (!existingStamp) {
                  existingStamp = document.createElement('div');
                  existingStamp.id = 'tv-completed-stamp';
                  existingStamp.className = 'completed-stamp hero-stamp';
                  existingStamp.textContent = 'COMPLETED';
                  if (tvPoster && tvPoster.parentNode) {
                    tvPoster.parentNode.appendChild(existingStamp);
                  }
                }
              } else {
                if (existingStamp) existingStamp.remove();
              }
            } else {
              progressWrap.style.display = 'none';
              var existingStamp = document.getElementById('tv-completed-stamp');
              if (existingStamp) existingStamp.remove();
            }
          }

          if (data.poster && tvPoster) {
            tvPoster.src = data.poster;
            tvPoster.style.display = 'block';
            if (tvPlaceholder) tvPlaceholder.style.display = 'none';
          } else if (data.title) {
            _tvmazePoster(data.title).then(function(posterUrl) {
              if (posterUrl && tvPoster) {
                tvPoster.src = posterUrl;
                tvPoster.style.display = 'block';
                if (tvPlaceholder) tvPlaceholder.style.display = 'none';
              }
            });
          }
        })
        .catch(function() {
          _renderTvFallback();
        });
    }
    fetchTV();
    setInterval(fetchTV, 60000 * 30);
  }

  /* ── FC Barcelona Scorecard ── */
  var barcaItem = document.querySelector('.rotating-item.barca-slot') || document.querySelector('.rotating-item[data-index="3"]');
  if (barcaItem) barcaItem.classList.add('barca-slot');
  if (!barcaItem) return;

  var BARCA_ID = '83';

  function dateRange(daysBack) {
    var d = new Date(), today = d.toISOString().split('T')[0].replace(/-/g,'');
    d.setDate(d.getDate() - daysBack);
    var from = d.toISOString().split('T')[0].replace(/-/g,'');
    return from + '-' + today;
  }



  function fetchESPN(league) {
    var ts = Date.now();
    return fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/' + league + '/scoreboard?_t=' + ts)
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(d){ return d.events || []; })
      .catch(function(){ return []; });
  }

  function fetchESPNSchedule() {
    var ts = Date.now();
    return fetch('https://site.api.espn.com/apis/site/v2/sports/soccer/all/teams/' + BARCA_ID + '/schedule?_t=' + ts)
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(d){ return d.events || []; })
      .catch(function(){ return []; });
  }

  function mergeEvents(arrays) {
    var seen = {}, out = [];
    arrays.forEach(function(arr){
      (arr || []).forEach(function(ev){
        if (ev && ev.id && !seen[ev.id]) { seen[ev.id] = true; out.push(ev); }
      });
    });
    return out;
  }

  function _shortName(fullName) {
    if (!fullName) return '';
    // For names like "R. Lewandowski" keep as-is, otherwise take last word
    var parts = fullName.split(' ');
    if (parts.length === 1) return fullName;
    // If first part is initial (single char or with dot), return as-is shortened
    if (parts[0].length <= 2) return parts[parts.length - 1];
    // Otherwise return just the last name
    return parts[parts.length - 1];
  }

  function fetchScorers(eventId, leagueSlug) {
    var url = 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + (leagueSlug || 'all') + '/summary?event=' + eventId;
    return fetch(url)
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(data){
        var scorerMap = {};
        var redCardMap = {};
        var plays = data.scoringPlays || data.keyEvents || [];

        plays.forEach(function(play){
          var typeText = (play.type && play.type.text || play.type && play.type.name || '').toLowerCase();
          var typeType = (play.type && play.type.type || '').toLowerCase();
          var typeId   = play.type && String(play.type.id || '');
          var teamId   = play.team && String(play.team.id || play.team || '');
          if (!teamId) return;

          var isScoringPlay = play.scoringPlay === true;
          var isGoal = isScoringPlay || typeText.indexOf('goal') !== -1 || typeType.indexOf('goal') !== -1 || typeText.indexOf('penalty - scored') !== -1 || typeType.indexOf('penalty---scored') !== -1;

          if (isGoal) {
            var athlete = play.participants && play.participants[0] && play.participants[0].athlete;
            var rawName = athlete && (athlete.shortName || athlete.displayName);
            if (!rawName && play.text) {
              rawName = play.text.split('(')[0].trim();
            }
            if (!rawName) return;
            var name = _shortName(rawName);
            var clock = play.clock && play.clock.displayValue || play.period && play.period.displayValue || '';
            var cleanClock = clock.replace(/'/g, '');
            var isPenalty = (typeText.indexOf('penalty') !== -1 || typeType.indexOf('penalty') !== -1) && typeText.indexOf('goal') === -1;
            var entry = name + (cleanClock ? ' ' + cleanClock + "'" : '') + (isPenalty ? ' (P)' : '');
            if (!scorerMap[teamId]) scorerMap[teamId] = [];
            if (scorerMap[teamId].indexOf(entry) === -1) scorerMap[teamId].push(entry);
          }

          var isRedCard = typeType === 'red-card' || typeId === '95' || typeText === 'red card' || typeText === 'red-card';
          if (isRedCard) {
            redCardMap[teamId] = (redCardMap[teamId] || 0) + 1;
          }
        });

        return { scorers: scorerMap, redCards: redCardMap };
      })
      .catch(function(){ return { scorers: {}, redCards: {} }; });
  }

  function leagueSlugFromEvent(ev) {
    var slug = (ev.season && ev.season.slug) || (ev.league && ev.league.slug) || '';
    if (slug.indexOf('copa') !== -1 || slug.indexOf('cdreina') !== -1) return 'esp.copa_del_rey';
    if (slug.indexOf('champion') !== -1 || slug.indexOf('ucl') !== -1)  return 'uefa.champions';
    if (slug.indexOf('europa') !== -1)                                   return 'uefa.europa';
    if (slug.indexOf('supercopa') !== -1)                                return 'esp.super_cup';
    if (slug.indexOf('friendly') !== -1)                                 return 'club.friendly';
    return 'esp.1';
  }

  function formatTeam(team) {
    if (!team) return '???';
    var name = team.shortDisplayName || team.displayName || team.name || '';
    if (name.length > 11) return team.abbreviation || name.slice(0, 3).toUpperCase();
    return name;
  }

  function getMatchTimeframe(matchDate, state) {
    if (!matchDate) return '';
    const d = new Date(matchDate);
    const now = new Date();
    
    // Reset hours to compare dates only
    const dStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const nStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffDays = Math.round((nStart - dStart) / (1000 * 60 * 60 * 24));
    
    if (state === 'in') return 'Live Now';
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return '1d ago';
    if (diffDays === -1) return 'Tomorrow';
    if (diffDays > 1 && diffDays < 7) return diffDays + 'd ago';
    if (diffDays >= 7) return Math.floor(diffDays/7) + 'w ago';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  var LEAGUE_LOGOS = {
    'esp.1':           { name: 'LaLiga',                logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/15.png' },
    'uefa.champions':  { name: 'UEFA Champions League', logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2.png' },
    'esp.copa_del_rey':{ name: 'Copa del Rey',          logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/80.png' },
    'esp.super_cup':   { name: 'Supercopa de España',   logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/431.png' },
    'uefa.europa':     { name: 'UEFA Europa League',    logo: 'https://a.espncdn.com/i/leaguelogos/soccer/500/2310.png' },
    'club.friendly':   { name: 'Club Friendly',         logo: '' }
  };

  function getCompetitionInfo(ev, comp) {
    var slug = ev ? leagueSlugFromEvent(ev) : 'esp.1';
    var meta = LEAGUE_LOGOS[slug] || { name: 'Football', logo: '' };
    var apiLogo = ev && ev.league && ev.league.logos && ev.league.logos[0] && ev.league.logos[0].href;
    var apiName = ev && ev.league && ev.league.name;
    var isGeneric = !apiName || apiName.toLowerCase() === 'football' || apiName.toLowerCase() === 'soccer';
    return {
      slug: slug,
      name: isGeneric ? meta.name : apiName,
      logo: apiLogo || meta.logo
    };
  }

  function compactEventList(entries, maxVisible) {
    var list = Array.isArray(entries) ? entries.filter(Boolean) : [];
    if (!list.length) return '';
    var cap = maxVisible || 2;
    if (list.length > 2 && list.slice(0, 3).join(', ').length <= 36) {
      cap = Math.min(3, cap);
    } else if (list.length > 1 && list.slice(0, 2).join(', ').length > 34) {
      cap = 1;
    }
    if (list.length <= cap) return list.join(', ');
    var overflow = list.length - cap;
    return list.slice(0, cap).join(', ') + ' +' + overflow;
  }

  function getScoreValue(competitor) {
    if (!competitor) return 0;
    if (competitor.score === undefined || competitor.score === null) return 0;
    if (typeof competitor.score === 'object') {
      return competitor.score.value !== undefined ? competitor.score.value : (parseInt(competitor.score.displayValue) || 0);
    }
    return parseInt(competitor.score) || 0;
  }

  function getScoreDisplay(competitor) {
    if (!competitor) return '-';
    if (competitor.score === undefined || competitor.score === null) return '-';
    if (typeof competitor.score === 'object') {
      return competitor.score.displayValue !== undefined ? competitor.score.displayValue : (competitor.score.value !== undefined ? String(competitor.score.value) : '-');
    }
    return String(competitor.score);
  }

  function setBarcaDisplay(data) {
    var barca        = data.barca;
    var opp          = data.opp;
    var isLive       = data.isLive;
    var state        = data.state;
    var matchDate    = data.date;
    var barcaIsHost  = data.barcaIsHost;
    var barcaScorers = data.barcaScorers || [];
    var oppScorers   = data.oppScorers   || [];
    var barcaRedCards = data.barcaRedCards || 0;
    var oppRedCards   = data.oppRedCards   || 0;

    var barcaScore = getScoreValue(barca);
    var oppScore   = getScoreValue(opp);
    var resultBadgeClass = '';
    var resultBadgeText = '';
    
    if (state === 'post') {
      if (barcaScore > oppScore) {
        resultBadgeClass = 'barca-win';
        resultBadgeText = '<span class="result-dot"></span>WIN';
      } else if (barcaScore < oppScore) {
        resultBadgeClass = 'barca-loss';
        resultBadgeText = '<span class="result-dot"></span>LOSS';
      } else {
        resultBadgeClass = 'barca-draw';
        resultBadgeText = '<span class="result-dot"></span>DRAW';
      }
    } else if (state === 'in') {
      resultBadgeClass = 'barca-live-dot';
      resultBadgeText = '<span class="result-dot"></span>LIVE';
    } else if (state === 'pre') {
      resultBadgeClass = 'barca-upcoming';
      resultBadgeText = '<span class="result-dot"></span>NEXT';
    }

    var barcaLogo = '/images/fcb-logo.webp';
    var oppLogo   = (opp && opp.team && opp.team.logos && opp.team.logos[0] && opp.team.logos[0].href)
                 || (opp && opp.team && opp.team.logo)
                 || 'https://a.espncdn.com/i/teamlogos/soccer/500/default.webp';

    var barcaName   = 'FC Barcelona';
    var oppNameFull = (opp && opp.team && formatTeam(opp.team)) || '---';
    
    // Row 1: Home Team, Row 2: Away Team
    var team1 = barcaIsHost ? barcaName : oppNameFull;
    var team2 = !barcaIsHost ? barcaName : oppNameFull;
    var logo1 = barcaIsHost ? barcaLogo : oppLogo;
    var logo2 = !barcaIsHost ? barcaLogo : oppLogo;
    var score1 = barcaIsHost ? getScoreDisplay(barca) : getScoreDisplay(opp);
    var score2 = !barcaIsHost ? getScoreDisplay(barca) : getScoreDisplay(opp);
    
    // Compact scorer list with +N overflow indicator so details never clip mid-name
    var s1 = compactEventList(barcaIsHost ? barcaScorers : oppScorers, 3);
    var s2 = compactEventList(!barcaIsHost ? barcaScorers : oppScorers, 3);
    var red1 = barcaIsHost ? barcaRedCards : oppRedCards;
    var red2 = !barcaIsHost ? barcaRedCards : oppRedCards;
    
    try {
      localStorage.setItem('barca_match_cache', JSON.stringify(data));
    } catch (e) {}

    var timeframe = getMatchTimeframe(matchDate, state);
    var ev = data.event;
    var comp2 = data.comp;
    var compInfo = getCompetitionInfo(ev, comp2);

    // Extract clean round/matchday or leg info (never random ESPN note prose)
    var roundLabel = '';
    if (ev) {
      var evName = ev.name || ev.shortName || '';
      var roundMatch = evName.match(/round\s*(\d+)/i) || evName.match(/matchday\s*(\d+)/i) || evName.match(/jornada\s*(\d+)/i);
      if (roundMatch) roundLabel = 'MD ' + roundMatch[1];
      if (!roundLabel && comp2 && comp2.notes && comp2.notes.length) {
        var noteText = comp2.notes[0].text || '';
        var noteRound = noteText.match(/(round\s*of\s*\d+|quarter-?finals?|semi-?finals?|final|matchday\s*\d+|group\s*[a-z])/i);
        if (noteRound) roundLabel = noteRound[1].toUpperCase();
      }
    }

    var aggregateLabel = '';
    if (comp2 && comp2.series) {
      var seriesSum = comp2.series.summary || comp2.series.text || '';
      if (seriesSum) aggregateLabel = 'Agg ' + seriesSum;
    }
    if (comp2 && comp2.type && comp2.type.name) {
      var cTypeName = comp2.type.name.toLowerCase();
      if (cTypeName.indexOf('1st') !== -1 || cTypeName.indexOf('first') !== -1) aggregateLabel = (aggregateLabel ? aggregateLabel + ' · ' : '') + '1st Leg';
      else if (cTypeName.indexOf('2nd') !== -1 || cTypeName.indexOf('second') !== -1) aggregateLabel = (aggregateLabel ? aggregateLabel + ' · ' : '') + '2nd Leg';
    }

    var statusObj = ev && (ev.status || (comp2 && comp2.status));
    var liveClock = statusObj && (statusObj.displayClock || (statusObj.type && statusObj.type.shortDetail)) || '';
    var headerLabel = 'MATCHDAY';
    if (state === 'in') {
      headerLabel = (liveClock && !/live/i.test(liveClock)) ? ('IN PLAY · ' + liveClock.toUpperCase()) : 'MATCH IN PLAY';
    } else if (state === 'post') {
      headerLabel = 'FULL TIME';
    } else if (state === 'pre') {
      var koTime = '';
      if (matchDate) {
        try {
          koTime = new Date(matchDate).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
        } catch (_) {}
      }
      headerLabel = koTime ? ('KICKOFF · ' + koTime) : 'UPCOMING FIXTURE';
    }

    if (state === 'in' || timeframe === 'Today') timeframe = '';

    var subInfoParts = [];
    if (roundLabel) subInfoParts.push(roundLabel);
    if (timeframe) subInfoParts.push(timeframe);
    if (aggregateLabel) subInfoParts.push(aggregateLabel);
    var subInfoLine = subInfoParts.join(' · ');

    var compLogoHtml = compInfo.logo
      ? '<img src="' + compInfo.logo + '" class="barca-comp-logo" alt="' + escHtml(compInfo.name) + '" title="' + escHtml(compInfo.name) + '" loading="lazy" decoding="async">'
      : '<span class="barca-comp-fallback" title="' + escHtml(compInfo.name) + '">' + escHtml(compInfo.name.slice(0, 3).toUpperCase()) + '</span>';

    var resultBadgeHtml = resultBadgeClass
      ? '<span class="barca-result-pill ' + resultBadgeClass + '">' + resultBadgeText + '</span>'
      : '';
    
    // Identity column layout: competition logo + dynamic headline on left, emphasized status tag on right
    barcaItem.innerHTML =
      '<div class="barca-scorecard-wrap">' +
        '<div class="barca-content-layout-hybrid">' +
          '<div class="barca-identity-side">' +
            '<div class="barca-logo-wrap">' +
              '<img src="' + barcaLogo + '" class="barca-main-logo" alt="FC Barcelona">' +
            '</div>' +
            '<div class="barca-name-stack">' +
               '<span class="barca-name-pink">FC Barcelona</span>' +
               '<span class="barca-slogan-cyan">MÉS QUE UN CLUB</span>' +
               '<span class="barca-supporter-badge">SUPPORTING</span>' +
             '</div>' +
          '</div>' +
          '<div class="barca-score-rows-side">' +
            '<div class="barca-top-row">' +
              '<div class="barca-top-left">' +
                compLogoHtml +
                '<span class="rotating-label currently-into-label">' + headerLabel + '</span>' +
                (subInfoLine ? '<span class="match-timeframe">' + subInfoLine + '</span>' : '') +
              '</div>' +
              resultBadgeHtml +
            '</div>' +
            '<div class="score-row-mini is-home-row is-host">' +
              '<div class="score-team-info">' +
                '<img src="' + logo1 + '" class="tiny-logo" alt="' + team1 + '">' +
                '<span class="score-team-abbr">' + team1 + ' <span class="host-pill" title="Home Team">H</span></span>' +
              '</div>' +
              (s1 ? '<span class="score-row-scorer">' + s1 + '</span>' : '') +
              (red1 ? '<span class="score-row-card" title="Red cards"><span class="red-card-box"></span>' + (red1 > 1 ? ' x' + red1 : '') + '</span>' : '') +
              '<span class="score-num">' + (state === 'pre' ? '-' : score1) + '</span>' +
            '</div>' +
            '<div class="score-row-mini">' +
              '<div class="score-team-info">' +
                '<img src="' + logo2 + '" class="tiny-logo" alt="' + team2 + '">' +
                '<span class="score-team-abbr">' + team2 + '</span>' +
              '</div>' +
              (s2 ? '<span class="score-row-scorer">' + s2 + '</span>' : '') +
              (red2 ? '<span class="score-row-card" title="Red cards"><span class="red-card-box"></span>' + (red2 > 1 ? ' x' + red2 : '') + '</span>' : '') +
              '<span class="score-num">' + (state === 'pre' ? '-' : score2) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var oldBadge = barcaItem.querySelector('.barca-live-badge');
    if (oldBadge) oldBadge.remove();
    if (isLive) {
      barcaItem.classList.add('barca-live');
    } else {
      barcaItem.classList.remove('barca-live');
    }
  }

  function fetchBarca() {
    try {
      var cached = localStorage.getItem('barca_match_cache');
      if (cached) setBarcaDisplay(JSON.parse(cached));
    } catch (e) {}

    Promise.allSettled([
      fetchESPNSchedule(),
      fetchESPN('esp.1'),
      fetchESPN('uefa.champions'),
      fetchESPN('esp.copa_del_rey'),
      fetchESPN('esp.super_cup'),
      fetchESPN('club.friendly')
    ]).then(function(results) {
      var allEvents = mergeEvents(
        results
          .filter(function(r){ return r.status === 'fulfilled'; })
          .map(function(r){ return r.value; })
      );
      
      return allEvents.filter(function(ev) {
        return ev.competitions && ev.competitions[0] &&
          ev.competitions[0].competitors &&
          ev.competitions[0].competitors.some(function(c){ return String(c.team.id) === BARCA_ID; });
      });
    }).then(function(barcaMatches) {
      if (!barcaMatches || !barcaMatches.length) {
        _renderBarcaOffseason();
        return;
      }
      
      var now = new Date();

      // 1. Find if there is any live match
      var liveMatch = barcaMatches.find(function(ev) {
        var statusObj = ev.status || (ev.competitions && ev.competitions[0] && ev.competitions[0].status);
        return statusObj && statusObj.type && statusObj.type.state === 'in';
      });

      var ev;
      if (liveMatch) {
        ev = liveMatch;
      } else {
        // 2. Separate completed matches vs upcoming matches
        var completed = barcaMatches.filter(function(e) {
          var statusObj = e.status || (e.competitions && e.competitions[0] && e.competitions[0].status);
          var st = statusObj && statusObj.type && statusObj.type.state;
          return st === 'post' || new Date(e.date) <= now;
        }).sort(function(a, b) {
          return new Date(b.date) - new Date(a.date); // Most recent completed match first
        });

        if (completed.length > 0) {
          ev = completed[0];
        } else {
          // Upcoming match sorted by soonest date
          barcaMatches.sort(function(a, b) {
            return new Date(a.date) - new Date(b.date);
          });
          ev = barcaMatches[0];
        }
      }

      var comp = ev.competitions[0];
      var barca = comp.competitors.find(function(c){ return String(c.team.id) === BARCA_ID; });
      var opp   = comp.competitors.find(function(c){ return String(c.team.id) !== BARCA_ID; });
      
      var statusObj = ev.status || comp.status;
      var state = (statusObj && statusObj.type && statusObj.type.state) || 'pre';
      var slug  = leagueSlugFromEvent(ev);

      var scorerPromise = (state === 'post' || state === 'in')
        ? fetchScorers(ev.id, slug)
        : Promise.resolve({ scorers: {}, redCards: {} });

      scorerPromise.then(function(res){
        setBarcaDisplay({
          barca:        barca,
          opp:          opp,
          isLive:       state === 'in',
          state:        state,
          date:         ev.date,
          barcaIsHost:  barca.homeAway === 'home',
          barcaScorers: (res.scorers && res.scorers[BARCA_ID]) || [],
          oppScorers:   opp ? ((res.scorers && res.scorers[String(opp.team.id)]) || []) : [],
          barcaRedCards: (res.redCards && res.redCards[BARCA_ID]) || 0,
          oppRedCards: opp ? ((res.redCards && res.redCards[String(opp.team.id)]) || 0) : 0,
          event:        ev,
          comp:         comp
        });
      });
    }).catch(function(e){
      console.warn('[Barca] fetch error:', e);
      _renderBarcaOffseason();
    });
  }

  /** Render an offseason / no-match fallback card so the widget is never stuck on "Loading scores..." */
  function _renderBarcaOffseason() {
    if (!barcaItem) return;
    var barcaLogo = '/images/fcb-logo.webp';
    // Determine approximate La Liga season start (mid-August)
    var now = new Date();
    var seasonYear = now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear();
    var seasonLabel = 'Season starts Aug ' + seasonYear;

    barcaItem.innerHTML =
      '<div class="barca-scorecard-wrap barca-offseason">' +
        '<div class="barca-top-row">' +
          '<span class="rotating-label currently-into-label">Watching Football</span>' +
        '</div>' +
        '<div class="barca-content-layout-hybrid">' +
          '<div class="barca-identity-side">' +
            '<div class="barca-logo-wrap">' +
              '<img src="' + barcaLogo + '" class="barca-main-logo" alt="FC Barcelona">' +
            '</div>' +
            '<div class="barca-name-stack">' +
              '<span class="barca-name-pink">FC Barcelona</span>' +
              '<span class="barca-slogan-cyan">MÉS QUE UN CLUB</span>' +
              '<span class="barca-supporter-badge">SUPPORTING</span>' +
            '</div>' +
          '</div>' +
          '<div class="barca-score-rows-side" style="display:flex;flex-direction:column;justify-content:center;align-items:center;gap:6px;">' +
            '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24m5.66 0 4.24-4.24m0 14.14-4.24-4.24m-5.66 0-4.24 4.24"/></svg>' +
            '<span style="color:var(--text-secondary,#a1a1aa);font-size:0.78rem;text-align:center;">No upcoming matches</span>' +
            '<span style="color:var(--cyan,#10b981);font-size:0.68rem;opacity:0.7;">' + seasonLabel + '</span>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  fetchBarca();
  setInterval(fetchBarca, 3600000);
})();


/* ── Last.fm Recently Played ────────────────────────────── */
(function () {
  var container = document.getElementById('lastfm-tracks');
  if (!container) return;
  var USER    = CONFIG.usernames.lastfm;
  var API_KEY = 'eccfb681fcf620a63fcb300d526544ba';
  var LIMIT   = 4;
  var POLL_MS = 30000;
  var lastSig = '';
  function buildUrl() {
    return 'https://ws.audioscrobbler.com/2.0/?method=user.getrecenttracks&user=' + encodeURIComponent(USER) + '&api_key=' + API_KEY + '&format=json&limit=' + LIMIT + '&_t=' + Date.now();
  }
  function signature(tracks) {
    return (tracks || []).slice(0, 4).map(function(t) {
      return [t.name, t.artist && t.artist['#text'], t.date && t.date.uts, t['@attr'] && t['@attr'].nowplaying].join('|');
    }).join('~');
  }
  function refreshTimes() {
    var els = container.querySelectorAll('.lastfm-track-time[data-ts]');
    for (var i = 0; i < els.length; i++) els[i].textContent = timeAgo(els[i].getAttribute('data-ts'));
  }

  function timeAgo(ts) {
    if (!ts) return '';
    var diff = Math.floor(Date.now() / 1000) - parseInt(ts, 10);
    if (diff < 60)    return 'just now';
    if (diff < 3600)  return Math.floor(diff / 60)  + 'm ago';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
    if (diff < 86400 * 10) return Math.floor(diff / 86400) + 'd ago';
    if (diff < 86400 * 30) return Math.floor(diff / (86400 * 7)) + 'w ago';
    return Math.floor(diff / (86400 * 30)) + 'mo ago';
  }

  function render(tracks) {
    container.innerHTML = '';
    var displayTracks = (tracks || []).slice(0, 4);
    displayTracks.forEach(function(t) {
      var nowPlaying = t['@attr'] && t['@attr'].nowplaying === 'true';
      var art = '';
      if (t.image) {
        for (var si = t.image.length - 1; si >= 0; si--) {
          if (t.image[si]['#text'] && t.image[si]['#text'].indexOf('2a96cbd8b46e442fc41c2b86b821562f') === -1) {
            art = t.image[si]['#text']; break;
          }
        }
      }
      var ts = t.date && t.date.uts ? t.date.uts : null;
      var a  = document.createElement('a');
      a.className = 'lastfm-track'; a.href = t.url || '#'; a.target = '_blank'; a.rel = 'noopener noreferrer';
      
      var imgContainer = document.createElement('div');
      imgContainer.className = 'lastfm-track-art-wrap';
      
      if (art) {
        imgContainer.innerHTML = '<img class="lastfm-track-art" src="' + escHtml(art) + '" alt="" decoding="async" />';
      } else {
        imgContainer.innerHTML = '<div class="lastfm-track-art lastfm-track-art--placeholder"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div>';
        // Fallback to Spotify API for artist picture
        _artistImage(t.artist && t.artist['#text'] ? t.artist['#text'] : '').then(function(u) {
            if (!u) return;
            var img = document.createElement('img');
            img.className = 'lastfm-track-art';
            img.src = u;
            img.alt = '';
            img.onerror = function() {
              img.src = 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Crect%20width%3D%22100%25%22%20height%3D%22100%25%22%20fill%3D%22%23222%22%2F%3E%3Ctext%20x%3D%2250%22%20y%3D%2255%22%20font-family%3D%22sans-serif%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20fill%3D%22%23444%22%3E%F0%9F%8E%B5%3C%2Ftext%3E%3C%2Fsvg%3E';
            };
            imgContainer.innerHTML = '';
            imgContainer.appendChild(img);
        }).catch(function(){});
      }

      var timeHTML = nowPlaying
        ? '<span class="lastfm-now-playing"><span class="lastfm-eq"><span></span><span></span><span></span><span></span></span>&nbsp;now</span>'
        : '<span class="lastfm-track-time" data-ts="' + (ts || '') + '">' + timeAgo(ts) + '</span>';
      
      a.appendChild(imgContainer);
      var info = document.createElement('div');
      info.className = 'lastfm-track-info';
      info.innerHTML = '<div class="lastfm-track-name">' + escHtml(t.name || '') + '</div>' +
          '<div class="lastfm-track-artist">' + escHtml(t.artist && t.artist['#text'] ? t.artist['#text'] : '') + '</div>';
      a.appendChild(info);
      a.insertAdjacentHTML('beforeend', timeHTML);

      container.appendChild(a);
    });
  }

  container.innerHTML = '<div class="lastfm-tracks lastfm-skeleton-grid">' +
    '<div class="lastfm-track" style="pointer-events:none;"><div class="skeleton-box" style="width:38px;height:38px;border-radius:6px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="skeleton-box" style="width:75%;height:12px;"></div><div class="skeleton-box" style="width:50%;height:10px;"></div></div></div>' +
    '<div class="lastfm-track" style="pointer-events:none;"><div class="skeleton-box" style="width:38px;height:38px;border-radius:6px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="skeleton-box" style="width:70%;height:12px;"></div><div class="skeleton-box" style="width:45%;height:10px;"></div></div></div>' +
    '<div class="lastfm-track" style="pointer-events:none;"><div class="skeleton-box" style="width:38px;height:38px;border-radius:6px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="skeleton-box" style="width:80%;height:12px;"></div><div class="skeleton-box" style="width:55%;height:10px;"></div></div></div>' +
    '<div class="lastfm-track" style="pointer-events:none;"><div class="skeleton-box" style="width:38px;height:38px;border-radius:6px;flex-shrink:0;"></div><div style="flex:1;display:flex;flex-direction:column;gap:6px;"><div class="skeleton-box" style="width:65%;height:12px;"></div><div class="skeleton-box" style="width:40%;height:10px;"></div></div></div>' +
  '</div>';

  try { localStorage.removeItem('asad_lastfm_cache'); } catch (e) {}
  var CACHE_KEY = 'asad_lastfm_cache_v2';
  var CACHE_TTL_MS = 15 * 60 * 1000;
  var cached = null;
  try { cached = localStorage.getItem(CACHE_KEY); } catch (e) {}
  if (cached) {
    try {
      var parsedCache = JSON.parse(cached);
      if (parsedCache && parsedCache.ts && (Date.now() - parsedCache.ts < CACHE_TTL_MS) && Array.isArray(parsedCache.tracks) && parsedCache.tracks.length) {
        lastSig = signature(parsedCache.tracks);
        render(parsedCache.tracks);
      }
    } catch (e) {}
  }

  function applyTracks(trackList) {
    if (!trackList || !trackList.length) return false;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), tracks: trackList })); } catch (e) {}
    var sig = signature(trackList);
    if (sig !== lastSig) { lastSig = sig; render(trackList); } else { refreshTimes(); }
    return true;
  }

  function loadFromSpotifyFallback() {
    return fetch('/api/spotify?type=recent&_t=' + Date.now(), { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(data) {
        var items = data && data.tracks;
        if (!items || !items.length) return false;
        var mapped = items.slice(0, 4).map(function(t) {
          var uts = t.playedAt ? String(Math.floor(new Date(t.playedAt).getTime() / 1000)) : '';
          return {
            name: t.name || '',
            artist: { '#text': t.artist || '' },
            url: t.url || 'https://open.spotify.com/',
            image: t.albumArt ? [{ '#text': t.albumArt }] : [],
            date: uts ? { uts: uts } : null,
            '@attr': t.nowPlaying ? { nowplaying: 'true' } : undefined
          };
        });
        return applyTracks(mapped);
      })
      .catch(function() { return false; });
  }

  function loadDirect() {
    return fetch(buildUrl(), { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(data) {
        if (data && data.error) throw new Error(data.message || 'Last.fm error');
        var tracks = data && data.recenttracks && data.recenttracks.track;
        if (!tracks || !tracks.length) throw new Error('No Last.fm tracks');
        return Array.isArray(tracks) ? tracks : [tracks];
      });
  }

  function loadViaProxy() {
    return fetch('/api/lastfm?type=recent&limit=' + LIMIT + '&_t=' + Date.now(), { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(d) {
        if (d && d.ok) {
          if (!d.tracks || !d.tracks.length) throw new Error('No Last.fm tracks');
          return d.tracks;
        }
        if (d && d.code) {
          console.warn('Last.fm:', d.message, d.hint || '');
          var e = new Error(d.message);
          e.final = true;
          throw e;
        }
        throw new Error('Last.fm proxy unavailable');
      })
      .catch(function(err) {
        if (err && err.final) throw err;
        return loadDirect();
      });
  }

  function load() {
    loadViaProxy()
      .then(function(trackList) { applyTracks(trackList); })
      .catch(function() {
        loadFromSpotifyFallback().then(function(ok) {
          if (!ok && !lastSig) {
            container.innerHTML = '<p class="lastfm-error">Could not load scrobbles.</p>';
          }
        });
      });
  }

  load();
  setInterval(function() { if (!document.hidden) load(); }, POLL_MS);
  document.addEventListener('visibilitychange', function() { if (!document.hidden) load(); });
})();


/* ── Visitor XP ─────────────────────────────────────────── */
(function () {
  var bar     = document.getElementById('xp-bar');
  var badge   = document.getElementById('xp-level-badge');
  var countEl = document.getElementById('xp-count-label');
  var nextEl  = document.getElementById('xp-next');
  if (!bar || !badge) return;
  var XP_PER_VISIT = 35, XP_PER_LEVEL = 100;
  var visits = parseInt(localStorage.getItem('asad_portfolio_visit_count') || '0', 10);
  if (!sessionStorage.getItem('asad_portfolio_visited_v2')) {
    visits++;
    localStorage.setItem('asad_portfolio_visit_count', visits);
    sessionStorage.setItem('asad_portfolio_visited_v2', '1');
  }
  var totalXP = visits * XP_PER_VISIT;
  var level   = Math.floor(totalXP / XP_PER_LEVEL) + 1;
  var xpInLvl = totalXP % XP_PER_LEVEL;
  var pct     = Math.min((xpInLvl / XP_PER_LEVEL) * 100, 100);
  if (countEl) countEl.innerHTML = 'Visit <strong>#' + visits + '</strong> on this device';
  if (badge)   badge.textContent = 'Lv.' + level;
  if (nextEl)  nextEl.textContent = (XP_PER_LEVEL - xpInLvl) + ' XP → Lv.' + (level + 1);
  setTimeout(function() { bar.style.width = pct + '%'; }, 600);
})();


/* ── GitHub Contribution Heatmap removed ─────────────────── */


/* ── Coding Clock (PKT) & Weather ───────────────────────── */
(function () {
  var display  = document.getElementById('clock-display');
  var status   = document.getElementById('clock-status');
  var barsEl   = document.getElementById('clock-bars');
  var arc      = document.getElementById('clock-arc');
  var hourText = document.getElementById('clock-hour-text');
  var currentTemp = '';
  var currentIcon = '';
  if (!display) return;
  
  var CIRC = 188.5;
  var zones = [
    { start: 0,  end: 6,  label: 'Asleep (offline)',        color: '#a855f7' },
    { start: 6,  end: 9,  label: 'Morning routine',         color: '#f97316' },
    { start: 9,  end: 13, label: 'Peak engineering hours',  color: '#22c55e' },
    { start: 13, end: 15, label: 'Break / recharge',        color: '#10b981' },
    { start: 15, end: 19, label: 'Deep work & systems',     color: '#22c55e' },
    { start: 19, end: 22, label: 'Side projects / research',color: '#a855f7' },
    { start: 22, end: 24, label: 'Late night development',  color: '#f97316' }
  ];

  function getWeatherIcon(code) {
    if (code === 0) return 'Clear';
    if (code >= 1 && code <= 3) return 'Cloudy';
    if (code === 45 || code === 48) return 'Fog';
    if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'Rain';
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Snow';
    if (code >= 95 && code <= 99) return 'Storm';
    return 'Fair';
  }

  function fetchWeather() {
    // Hardcoded to Karachi coords
    fetch('https://api.open-meteo.com/v1/forecast?latitude=24.8608&longitude=67.0104&current_weather=true')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        if (data && data.current_weather) {
          currentTemp = Math.round(data.current_weather.temperature) + '°C';
          currentIcon = getWeatherIcon(data.current_weather.weathercode);
          tick(); // Update UI immediately
        }
      })
      .catch(function(e) { console.warn('Weather fetch failed', e); });
  }

  function tick() {
    var now  = new Date();
    var utc  = now.getTime() + now.getTimezoneOffset() * 60000;
    var pkt  = new Date(utc + 5 * 3600000);
    var h    = pkt.getHours(), m = pkt.getMinutes();
    var ampm = h >= 12 ? 'PM' : 'AM';
    var h12  = h % 12 || 12;
    if (display) display.textContent = h12 + ':' + String(m).padStart(2,'0') + ' ' + ampm;
    var dayPct = (h + m / 60) / 24;
    if (arc) arc.style.strokeDashoffset = (CIRC * (1 - dayPct)).toFixed(2);
    if (hourText) hourText.textContent = h12;
    var zone = zones.find(function(z) { return h >= z.start && h < z.end; }) || zones[0];
    
    if (status) {
        var weatherStr = currentTemp ? ' • ' + currentTemp + ' ' + currentIcon : '';
        status.textContent = zone.label + weatherStr;
    }
    
    if (arc)    arc.style.stroke   = zone.color;
    if (barsEl) Array.prototype.forEach.call(barsEl.children, function(seg, i) {
      seg.classList.toggle('active', i <= Math.floor(h / 4));
    });
  }
  
  tick(); 
  setInterval(tick, 10000); // 10 sec tick
  fetchWeather();
  setInterval(fetchWeather, 30 * 60 * 1000); // Update weather every 30 mins
})();


/* ── Spotify Now Playing ────────────────────────────────── */
(function () {
  var wrap         = document.getElementById('spotify-track-wrap');
  var dotEl        = document.getElementById('spotify-live-dot');
  var spotifyWidget = document.getElementById('spotify-widget');
  var lastfmWidget  = document.querySelector('.lastfm-widget');
  if (spotifyWidget) spotifyWidget.classList.add('liquid-glass');
  if (lastfmWidget)  lastfmWidget.classList.add('liquid-glass');
  if (!wrap) return;
  var ENDPOINT = '/api/spotify';

  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  var DEFAULT_SPOTIFY_TRACK = {
    name: "Right Now (feat. Pi'erre Bourne)",
    artist: "Playboi Carti, Pi'erre Bourne",
    album: "Die Lit",
    albumArt: "/images/spotify/die_lit.jpg",
    url: "https://open.spotify.com/track/4jV6C898wVdC0c4kH1Jz42",
    duration: 207000,
    progress: 8000
  };

  function render(data) {
    wrap.innerHTML = '';
    var hasLiveTrack = data && data.track;
    var t = hasLiveTrack ? data.track : DEFAULT_SPOTIFY_TRACK;
    var isPlaying = hasLiveTrack ? !!data.isPlaying : false;
    var pct = t.duration > 0 ? Math.min((t.progress / t.duration) * 100, 100) : 0;

    if (dotEl) {
      dotEl.style.background = isPlaying ? '#1DB954' : '#F59E0B';
      dotEl.style.boxShadow  = isPlaying ? '0 0 12px #1DB954' : '0 0 8px rgba(245,158,11,0.5)';
    }

    var artInner = t.albumArt
      ? '<img class="spotify-art-expanded" src="' + t.albumArt + '" alt="' + escHtml(t.name) + '" crossorigin="anonymous" />'
      : '<div class="spotify-art-expanded spotify-art--empty-expanded"><svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="#1DB954"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg></div>';

    var eqOrPause = isPlaying
      ? '<div class="spotify-eq"><span></span><span></span><span></span><span></span><span></span></div>'
      : '';

    var shuffleIcon = '<svg class="spotify-controls-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>';
    var prevIcon    = '<svg class="spotify-controls-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>';
    var playIcon    = isPlaying
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
      : '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
    var playBtnClass = isPlaying ? 'spotify-play-btn' : 'spotify-play-btn paused-state';
    var nextIcon     = '<svg class="spotify-controls-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>';
    var repeatIcon   = '<svg class="spotify-controls-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>';

    var controlsHTML = '<div class="spotify-controls-expanded">' + shuffleIcon + prevIcon +
      '<div class="' + playBtnClass + '">' + playIcon + '</div>' + nextIcon + repeatIcon + '</div>';
    var progressHTML = '<div class="spotify-bar-expanded"><div class="spotify-bar-fill-expanded" style="width:' + pct.toFixed(1) + '%"></div></div>';

    var a = document.createElement('a');
    a.href      = t.url || 'https://open.spotify.com/';
    a.target    = '_blank';
    a.rel       = 'noopener noreferrer';
    a.className = 'spotify-track-expanded';
    a.innerHTML =
      '<div class="spotify-art-wrap-expanded">' + artInner + '</div>' +
      '<div class="spotify-info-expanded">' +
        '<div class="spotify-row-expanded"><div class="spotify-title-expanded">' + escHtml(t.name) + '</div>' + eqOrPause + '</div>' +
        '<div class="spotify-artist-expanded">' + escHtml(t.artist) + '</div>' +
      '</div>' +
      '<div class="spotify-progress-wrap-expanded">' +
        '<div class="spotify-times-expanded"><span>' + fmtTime(t.progress) + '</span><span>' + fmtTime(t.duration) + '</span></div>' +
        progressHTML +
      '</div>' + controlsHTML;
    wrap.appendChild(a);
  }

  function load() {
    fetch(ENDPOINT)
      .then(function(r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(data) {
        localStorage.setItem('asad_spotify_cache', JSON.stringify(data));
        render(data);
      })
      .catch(function() {
        var cached = localStorage.getItem('asad_spotify_cache');
        if (cached) { try { render(JSON.parse(cached)); return; } catch(e) {} }
        render({ track: DEFAULT_SPOTIFY_TRACK, isPlaying: false });
      });
  }

  var cached = localStorage.getItem('asad_spotify_cache');
  if (cached) { try { render(JSON.parse(cached)); } catch(e) {} } else { render({ track: DEFAULT_SPOTIFY_TRACK, isPlaying: false }); }

  load();
  setInterval(load, 30000);
})();


/* ── Git Logic Jumper Game (CS Theme) ───────────────────── */
(function () {
  var canvas  = document.getElementById('game-canvas');
  var scoreEl = document.getElementById('game-score');
  var overlay = document.getElementById('game-overlay');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var game = {
    score: 0, speed: 3.2, active: true,
    player: { y: 61, vy: 0, jumping: false },
    obstacles: []
  };

  function jump() {
    if (!game.player.jumping && game.active) { game.player.vy = -8.5; game.player.jumping = true; }
    else if (!game.active) { reset(); }
  }

  window.addEventListener('keydown', function(e) { if (e.code === 'Space') { e.preventDefault(); jump(); } });
  canvas.addEventListener('mousedown', function(e) { e.preventDefault(); jump(); });
  canvas.addEventListener('touchstart', function(e) { e.preventDefault(); jump(); });

  function reset() {
    game = { score: 0, speed: 3.2, active: true, player: { y: 61, vy: 0, jumping: false }, obstacles: [] };
    if (scoreEl) scoreEl.textContent = '0 Commits [initial commit]';
    overlay.style.opacity = '0';
  }

  function loop() {
    if (!game.active) { requestAnimationFrame(loop); return; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(34,197,94,0.12)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(0, 75); ctx.lineTo(400, 75);
    for (var x = 0; x < 400; x += 20) { ctx.moveTo(x, 75); ctx.lineTo(x - 8, 80); }
    ctx.stroke();

    game.player.vy += 0.52; game.player.y += game.player.vy;
    if (game.player.y > 61) { game.player.y = 61; game.player.vy = 0; game.player.jumping = false; }

    ctx.fillStyle = '#22c55e'; ctx.shadowBlur = 8; ctx.shadowColor = '#22c55e';
    ctx.fillRect(30, game.player.y, 14, 14); ctx.shadowBlur = 0;
    ctx.fillStyle = '#000'; ctx.font = '7px monospace'; ctx.fillText('git', 31, game.player.y + 10);

    if (Math.random() < 0.016 && (game.obstacles.length === 0 || game.obstacles[game.obstacles.length-1].x < 240)) {
      game.obstacles.push({ x: 400, w: 12 + Math.random() * 12, h: 8 + Math.random() * 8 });
    }

    for (var i = game.obstacles.length - 1; i >= 0; i--) {
      var o = game.obstacles[i];
      o.x -= game.speed;
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(o.x, 75 - o.h, o.w, o.h);
      ctx.fillStyle = '#fff'; ctx.font = '7px monospace';
      ctx.fillText('!', o.x + o.w/2 - 2, 75 - o.h + 8);

      if (o.x < 44 && o.x + o.w > 30 && game.player.y + 14 > 75 - o.h) {
        game.active = false; overlay.style.opacity = '1';
      }
      if (o.x < -o.w) {
        game.obstacles.splice(i, 1); game.score++;
        if (scoreEl) {
          var msgs = ['init', 'fix', 'feat', 'docs', 'refactor', 'style', 'test', 'chore'];
          scoreEl.textContent = game.score + ' Commits [' + msgs[Math.floor(game.score / 5) % msgs.length] + ']';
        }
        game.speed += 0.035;
      }
    }
    requestAnimationFrame(loop);
  }
  loop();
})();


/* ── LinkedIn Post Snippet ───────────────────────────────── */
(function () {
  const snippet = document.getElementById('li-post-snippet');
  if (!snippet) return;

  function timeAgo(iso) {
    if (!iso) return 'recently';
    const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diff < 60)     return 'just now';
    if (diff < 3600)   return Math.floor(diff / 60) + 'm ago';
    if (diff < 86400)  return Math.floor(diff / 3600) + 'h ago';
    if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  function render(data) {
    if (!data) return;
    const profile   = data.profile || {};
    const timeEl     = snippet.querySelector('.li-post-time');
    const textEl     = snippet.querySelector('.li-post-text');
    const linkEl     = snippet.querySelector('.li-post-link');
    const dotEl      = document.querySelector('.li-live-dot');
    const avatarWrap = snippet.querySelector('.li-avatar-wrap');
    const nameEl     = snippet.querySelector('.li-profile-name');
    const headlineEl = snippet.querySelector('.li-profile-headline');

    if (timeEl) timeEl.textContent = timeAgo(data.date);
    if (textEl) {
      const text = (data.text || '').slice(0, 160);
      textEl.textContent = '\u201c' + text + (data.text && data.text.length > 160 ? '\u2026' : '') + '\u201d';
    }
    if (linkEl) linkEl.href = data.url || 'https://www.linkedin.com/in/muhammadasadk/';
    if (dotEl) {
      const isRecent = data.date && (Date.now() - new Date(data.date).getTime()) < 7 * 86400 * 1000;
      dotEl.style.background = isRecent ? '#22c55e' : 'rgba(255,255,255,0.2)';
      dotEl.style.boxShadow  = isRecent ? '0 0 6px #22c55e' : 'none';
    }
    if (nameEl && profile.name) nameEl.textContent = profile.name;
    if (headlineEl && profile.headline) headlineEl.textContent = profile.headline;
    if (avatarWrap && profile.photo) {
      avatarWrap.innerHTML = '';
      const photoUrl = (typeof profile.photo === 'string' && profile.photo.includes('media.licdn.com'))
        ? 'https://github.com/Asad101001.png'
        : profile.photo;
      const img = document.createElement('img');
      img.src = photoUrl;
      img.alt = profile.name || 'Profile';
      img.width = 28;
      img.height = 28;
      img.style.cssText = 'width:28px;height:28px;border-radius:50%;object-fit:cover;border:1px solid rgba(255,255,255,0.1);';
      img.onerror = function() {
        avatarWrap.innerHTML = '';
        const initials = (profile.name || 'MA').split(' ').map(w => w[0]).slice(0,2).join('').toUpperCase();
        avatarWrap.style.cssText = 'width:28px;height:28px;border-radius:50%;background:#0077b5;font-size:10px;display:flex;align-items:center;justify-content:center;font-weight:bold;color:#fff;flex-shrink:0;';
        avatarWrap.textContent = initials;
      };
      avatarWrap.appendChild(img);
    }
  }

  const cached = localStorage.getItem('asad_li_post_cache');
  if (cached) { try { render(JSON.parse(cached)); } catch(e) {} }

  fetch('/api/linkedin-post?v=' + Date.now())
    .then(r => r.json())
    .then(data => {
      if (data && data.text) {
        localStorage.setItem('asad_li_post_cache', JSON.stringify(data));
        render(data);
      }
    })
    .catch(() => {});
})();


/* ══════════════════════════════════════════════════════════
   SOCIALS: MEDIA WATCHLIST + PLAYER HEADSHOTS + ARTISTS
   ══════════════════════════════════════════════════════════ */
(function () {
  var artistsEl    = document.getElementById('big3-artists');
  var playersEl    = document.getElementById('big3-players');
  var watchlistEl  = document.getElementById('big3-watchlist');
  var seriesEl     = document.getElementById('big3-series');
  var headshotsWrap = document.getElementById('player-headshots-wrap');

  if (!artistsEl) return;

  /* ── FOOTBALLER HEADSHOTS — TheSportsDB + Wikipedia fallback ── */
  if (playersEl && CONFIG.big3.players) {
    // Re-order for Podium: index 1 (Silver), 0 (Gold), 2 (Bronze)
    var podiumOrder = [
      CONFIG.big3.players[1], 
      CONFIG.big3.players[0], 
      CONFIG.big3.players[2]
    ].filter(Boolean);

    playersEl.textContent = CONFIG.big3.players.map(function(p) { return p.name; }).join(', ');

    var headshotsEl = headshotsWrap || document.getElementById('player-headshots-wrap');
    if (headshotsEl) {
      headshotsEl.innerHTML = '';
      podiumOrder.forEach(function(p, i) {
        if (!p) return;

        // Correct medal based on original index: p[0]=gold, p[1]=silver, p[2]=bronze
        var originalIdx = CONFIG.big3.players.indexOf(p);
        var rankClass  = ['medal-gold', 'medal-silver', 'medal-bronze'][originalIdx] || '';
        var rankText   = ['1st', '2nd', '3rd'][originalIdx] || '';

        var wrap = document.createElement('div');
        wrap.className = 'footballer-card ' + rankClass;
        wrap.title     = (rankText ? rankText + ' · ' : '') + p.name;

        var podiumWrap = document.createElement('div');
        podiumWrap.className = 'podium-avatar-wrap';

        var avatarEl = document.createElement('div');
        avatarEl.className   = 'footballer-emoji-avatar';
        avatarEl.textContent = p.fallback || (p.shortName ? p.shortName.slice(0, 2) : 'FB');
        podiumWrap.appendChild(avatarEl);

        if (rankText) {
          var badgeEl = document.createElement('span');
          badgeEl.className = 'podium-rank-badge';
          badgeEl.textContent = rankText;
          badgeEl.setAttribute('aria-hidden', 'true');
          podiumWrap.appendChild(badgeEl);
        }

        // FIXED: TheSportsDB + Wikipedia fallback with direct object pass
        _sportsdbPlayer(p).then(function(imgUrl) {
          if (imgUrl && avatarEl.parentNode) {
            var img = document.createElement('img');
            img.className = 'footballer-headshot-img';
            img.alt       = p.name;
            img.loading   = 'lazy';
            img.width     = originalIdx === 0 ? 76 : originalIdx === 1 ? 64 : 58;
            img.height    = originalIdx === 0 ? 76 : originalIdx === 1 ? 64 : 58;
            img.src       = imgUrl;
            img.onerror   = function() { this.style.display = 'none'; };
            avatarEl.parentNode.replaceChild(img, avatarEl);
          }
        }).catch(function() {});



        var nameLabel = document.createElement('span');
        nameLabel.className   = 'footballer-name-label';
        nameLabel.textContent = p.shortName || p.name.split(' ')[0].toUpperCase();

        wrap.appendChild(podiumWrap);
        wrap.appendChild(nameLabel);
        headshotsEl.appendChild(wrap);
      });
    }
  }

  /* ── TOP WEEKLY ARTISTS ── */
  var USER       = CONFIG.usernames.lastfm;
  var API_KEY    = 'eccfb681fcf620a63fcb300d526544ba';
  var PERIODS    = [
    { key: '7day',    label: 'Top Artists This Week' },
    { key: '1month',  label: 'Top Artists This Month' },
    { key: 'overall', label: 'Top Artists All Time' }
  ];
  var REFRESH_MS = 15 * 60 * 1000;
  var artistThumbsEl = document.getElementById('big3-artist-thumbs');
  var artistLabelEl  = artistsEl.parentNode ? artistsEl.parentNode.querySelector('.rotating-label') : null;
  var COLLAB_RE      = /,|feat\.|ft\.|\s+&\s+|\s+x\s+|\s+×\s+|presents?/i;

  function _primaryArtist(rawName) {
    if (!rawName) return '';
    return rawName
      .split(/\s*,\s*/)[0]
      .split(/\s+&\s+/)[0]
      .split(/\s+x\s+/i)[0]
      .split(/\s+×\s+/)[0]
      .split(/\s+(?:ft\.?|feat\.?|with|presents?)\s+/i)[0]
      .trim();
  }

  function _pickTop3(list) {
    var seen = {};
    var out  = [];
    function push(name, playcount, image) {
      var key = (name || '').toLowerCase();
      if (!key || seen[key] || out.length >= 3) return;
      seen[key] = true;
      out.push({ name: name, playcount: playcount, image: image || '' });
    }
    list.forEach(function(a) {
      if (a && a.name && !COLLAB_RE.test(a.name)) push(a.name, a.playcount, a.image);
    });
    if (out.length < 3) {
      list.forEach(function(a) {
        if (a && a.name && COLLAB_RE.test(a.name)) push(_primaryArtist(a.name), a.playcount, a.image);
      });
    }
    return out;
  }

  function _fetchTopArtistsDirect(period) {
    var url = 'https://ws.audioscrobbler.com/2.0/?method=user.gettopartists&user=' + encodeURIComponent(USER) +
              '&api_key=' + API_KEY + '&format=json&period=' + period + '&limit=15&_t=' + Date.now();
    return fetch(url, { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(data) {
        if (data.error) throw new Error(data.message || 'Last.fm error');
        var raw = data.topartists && data.topartists.artist;
        if (!raw) return [];
        return _pickTop3(Array.isArray(raw) ? raw : [raw]);
      });
  }

  function _fetchTopArtists(period) {
    return fetch('/api/lastfm?type=top-artists&period=' + period + '&_t=' + Date.now(), { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(d) {
        if (d && d.ok) return _pickTop3(d.artists || []);
        if (d && d.code) {
          console.warn('Last.fm:', d.message, d.hint || '');
          var e = new Error(d.message);
          e.final = true;
          throw e;
        }
        throw new Error('Last.fm proxy unavailable');
      })
      .catch(function(err) {
        if (err && err.final) throw err;
        return _fetchTopArtistsDirect(period);
      });
  }

  function _fetchSpotifyTopArtists() {
    return fetch('/api/spotify?type=top-artists&_t=' + Date.now(), { cache: 'no-store' })
      .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(data) {
        var raw = data && data.artists;
        if (!raw || !raw.length) throw new Error('No Spotify artists');
        return _pickTop3(raw);
      });
  }

  function _renderArtists(top3, label) {
    artistsEl.textContent = top3.map(function(a, idx) { return (idx + 1) + '. ' + a.name; }).join(' · ');
    if (artistLabelEl) artistLabelEl.textContent = label;
    if (!artistThumbsEl) return;

    artistThumbsEl.innerHTML = '';
    top3.forEach(function(a) {
      var wrap = document.createElement('div');
      wrap.className = 'artist-thumb-card';
      wrap.title     = a.name;

      var emojiEl = document.createElement('div');
      emojiEl.className   = 'artist-thumb-emoji';
      emojiEl.textContent = '\ud83c\udfb5';
      wrap.appendChild(emojiEl);
      artistThumbsEl.appendChild(wrap);

      var imgPromise = a.image ? Promise.resolve(a.image) : _artistImage(a.name);
      imgPromise.then(function(imgUrl) {
        if (!imgUrl || !emojiEl.parentNode) return;
        var img = document.createElement('img');
        img.className = 'artist-thumb-img';
        img.alt       = a.name;
        img.decoding  = 'async';
        img.referrerPolicy = 'no-referrer';
        img.onload    = function() { if (emojiEl.parentNode) emojiEl.parentNode.replaceChild(img, emojiEl); };
        img.onerror   = function() { img.remove(); };
        img.src       = imgUrl;
      });
    });
  }

  function _loadArtists(i) {
    var period = PERIODS[i];
    return _fetchTopArtists(period.key).then(function(top3) {
      if (top3.length < 3 && i < PERIODS.length - 1) return _loadArtists(i + 1);
      if (!top3.length) throw new Error('No artists for any period');
      _renderArtists(top3, period.label);
    });
  }

  function fetchArtists() {
    _loadArtists(0).catch(function() {
      return _fetchSpotifyTopArtists().then(function(top3) {
        _renderArtists(top3, 'Top Artists This Week');
      });
    }).catch(function(err) {
      console.warn('Top artists failed:', err.message);
      if (artistsEl.textContent.indexOf('1. ') === 0) return;
      artistsEl.textContent = 'Could not load artists';
      if (artistThumbsEl) artistThumbsEl.innerHTML = '<div class="currently-into-thumb-placeholder">\ud83c\udfb5</div>';
    });
  }
  fetchArtists();
  setInterval(function() { if (!document.hidden) fetchArtists(); }, REFRESH_MS);

  /* ── WATCHLIST (Dynamic provider API + local fallback) ── */
  function mergeWatchlistItems(dynamicItems, fallbackItems) {
    var out = [];
    var seen = {};

    (dynamicItems || []).forEach(function(item) {
      var key = (item && item.title ? item.title : '').toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(item);
    });

    (fallbackItems || []).forEach(function(item) {
      var normalized = typeof item === 'string' ? { title: item } : item;
      var key = (normalized && normalized.title ? normalized.title : '').toLowerCase();
      if (!key || seen[key]) return;
      seen[key] = true;
      out.push(normalized);
    });

    return out;
  }

  function compactTitles(items, maxVisible) {
    var titles = (items || []).map(function(i) { return i && i.title; }).filter(Boolean);
    if (!titles.length) return 'No items synced';
    if (titles.length <= maxVisible) return titles.join(', ');
    return titles.slice(0, maxVisible).join(', ') + ' +' + (titles.length - maxVisible);
  }

  function renderSeries(seriesItems) {
    if (!seriesEl) return;

    // Render series titles as clickable IMDb links
    var titles = (seriesItems || []).slice(0, 4).map(function(i) { return i && i.title; }).filter(Boolean);
    var overflow = seriesItems && seriesItems.length > 4 ? ' +' + (seriesItems.length - 4) : '';
    if (!titles.length) {
      seriesEl.textContent = 'No items synced';
    } else {
      seriesEl.innerHTML = (seriesItems || []).slice(0, 4).map(function(s) {
        var t = s && s.title ? s.title : '';
        if (!t) return '';
        var href = (s && s.imdb)
          ? ('https://www.imdb.com/title/' + s.imdb + '/')
          : ('https://www.imdb.com/find/?q=' + encodeURIComponent(t) + '&s=tt');
        return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="View on IMDb">' + t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';
      }).filter(Boolean).join(', ') + overflow;
    }

    var seriesThumbsEl = document.getElementById('big3-series-thumbs');
    if (!seriesThumbsEl) return;

    seriesThumbsEl.innerHTML = '';
    seriesItems.slice(0, 3).forEach(function(s) {
      var wrap = document.createElement('div');
      wrap.className = 'media-thumb-card';
      wrap.title = s.title;
      wrap.innerHTML = '<div class="media-thumb-emoji"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2"><rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg></div>';

      var directPoster = s.poster || null;
      var searchStr = s.searchQuery || s.title;
      var posterPromise = directPoster ? Promise.resolve(directPoster) : _tvmazePoster(searchStr);
      posterPromise.then(function(url) {
        if (url && url !== 'null' && url !== 'undefined' && /^https?:|^data:|^\/[^/]/.test(url) && wrap.parentNode) {
          var img = document.createElement('img');
          img.className = 'media-thumb-img';
          img.src = url;
          img.alt = s.title;
          img.loading = 'lazy';
          img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
          
          var emoji = wrap.querySelector('.media-thumb-emoji');
          img.onerror = function() {
            this.remove();
            if (!wrap.querySelector('.media-thumb-emoji')) {
              var fb = document.createElement('div');
              fb.className = 'media-thumb-emoji';
              fb.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2"><rect width="20" height="15" x="2" y="7" rx="2" ry="2"/><polyline points="17 2 12 7 7 2"/></svg>';
              wrap.insertBefore(fb, wrap.firstChild);
            }
          };
          if (emoji) emoji.remove();
          
          wrap.insertBefore(img, wrap.firstChild);
        }
      }).catch(function() {});

      if (s.progress != null) {
        var barCont = document.createElement('div');
        barCont.className = 'media-thumb-progress-cont';
        barCont.innerHTML = '<div class="media-thumb-progress-fill" style="width:' + s.progress + '%"></div>';
        wrap.appendChild(barCont);

        if (s.progress === 100) {
          var stamp = document.createElement('div');
          stamp.className = 'completed-stamp';
          stamp.textContent = 'COMPLETED';
          wrap.appendChild(stamp);
        }
      }

      seriesThumbsEl.appendChild(wrap);
    });
  }

  function renderMovies(movieItems) {
    if (!watchlistEl) return;

    var seen = {};
    var uniqueItems = [];
    (movieItems || []).forEach(function(m) {
      var k = (m && (m.title || m.name) ? (m.title || m.name) : '').toLowerCase();
      if (k && !seen[k]) {
        seen[k] = true;
        uniqueItems.push(m);
      }
    });
    // Backfill from CONFIG.big3.watchlist if fewer than 3
    (CONFIG.big3.watchlist || []).forEach(function(m) {
      if (uniqueItems.length >= 3) return;
      var k = (m && m.title ? m.title : '').toLowerCase();
      if (k && !seen[k]) {
        seen[k] = true;
        uniqueItems.push(m);
      }
    });

    var items = uniqueItems.slice(0, 3);
    if (!items.length) {
      items = [
        { title: 'Dune: Part Two', searchQuery: 'Dune: Part Two' },
        { title: 'The Batman Part II', searchQuery: 'The Batman Part II' },
        { title: 'Blade Runner 2049', searchQuery: 'Blade Runner 2049' }
      ];
    }

    // Render each movie title as a clickable Letterboxd search link
    watchlistEl.innerHTML = items.map(function(m) {
      var t = m.title || m.name || '';
      var href = 'https://letterboxd.com/search/' + encodeURIComponent(t) + '/';
      return '<a href="' + href + '" target="_blank" rel="noopener noreferrer" style="color:inherit;text-decoration:underline;text-decoration-color:rgba(245,158,11,0.4);text-underline-offset:2px;" title="Search on Letterboxd">' + t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</a>';
    }).join(', ');

    var movieThumbsEl = document.getElementById('big3-movie-thumbs');
    if (!movieThumbsEl) return;

    movieThumbsEl.innerHTML = '';
    items.forEach(function(m) {
      var wrap = document.createElement('div');
      wrap.className = 'media-thumb-card';
      wrap.title = m.title;
      wrap.innerHTML = '<div class="media-thumb-emoji"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2"><rect width="20" height="20" x="2" y="2" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="2" y1="7" x2="7" y2="7"/><line x1="2" y1="17" x2="7" y2="17"/><line x1="17" y1="17" x2="22" y2="17"/><line x1="17" y1="7" x2="22" y2="7"/></svg></div>';

      var directPoster = m.poster || m.fallback || null;
      var searchStr = m.searchQuery || m.title;
      var posterPromise = directPoster ? Promise.resolve(directPoster) : _moviePoster(searchStr);
      posterPromise.then(function(url) {
        if (url && url !== 'null' && url !== 'undefined' && /^https?:|^data:|^\/[^/]/.test(url) && wrap.parentNode) {
          var img = document.createElement('img');
          img.className = 'media-thumb-img';
          img.src = url;
          img.alt = m.title;
          img.loading = 'lazy';
          img.style.cssText = 'width:100%;height:100%;object-fit:cover;';
          
          var emoji = wrap.querySelector('.media-thumb-emoji');
          img.onerror = function() {
            this.remove();
            if (!wrap.querySelector('.media-thumb-emoji')) {
              var fb = document.createElement('div');
              fb.className = 'media-thumb-emoji';
              fb.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2"><rect width="20" height="20" x="2" y="2" rx="2.18" ry="2.18"/><line x1="7" y1="2" x2="7" y2="22"/><line x1="17" y1="2" x2="17" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/></svg>';
              wrap.insertBefore(fb, wrap.firstChild);
            }
          };
          if (emoji) emoji.remove();
          
          wrap.insertBefore(img, wrap.firstChild);
        }
      }).catch(function() {});

      movieThumbsEl.appendChild(wrap);
    });
  }

  function fetchWatchlist() {
    fetch('/api/watchlist?source=simkl')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(data) {
        if (!data) throw new Error('Empty payload');
        
        var shows = data.shows || [];
        var movies = data.movies || [];
        
        var mergedSeries = mergeWatchlistItems(shows, CONFIG.big3.seriesWatchlist || []);
        var mergedMovies = mergeWatchlistItems(movies, CONFIG.big3.watchlist || []);
        
        renderSeries(mergedSeries);
        renderMovies(mergedMovies);
      })
      .catch(function() {
        renderSeries(CONFIG.big3.seriesWatchlist || []);
        renderMovies(CONFIG.big3.watchlist || []);
      });
  }
  fetchWatchlist();
})();