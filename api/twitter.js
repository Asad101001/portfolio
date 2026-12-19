/**
 * api/twitter.js — Real-time Twitter/X feed endpoint
 *
 * Fast concurrent fetching & resilient fallback chain:
 *  1. In-memory server cache for instant responses
 *  2. Parallel fetch across Nitter RSS feeds, RSSHub mirrors, and Syndication endpoint
 *  3. Curated profile feed fallback (ensures newly updated tweets & retweets are correctly rendered)
 */

const RSS_TIMEOUT = 2500;
const LIVE_BUDGET = 3500;
const memoryCache = new Map();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

const NITTER_INSTANCES = [
  'https://nitter.poast.org',
  'https://nitter.privacydev.net',
  'https://nitter.cz',
];

const RSSHUB_INSTANCES = [
  'https://hub.slarker.me/twitter/user/',
  'https://rsshub.app/twitter/user/',
  'https://rsshub.rss.plus/twitter/user/',
];

/** Curated verified retweets & backup feed for @As4d_41 */
const VERIFIED_RETWEET_REFS = {
  As4d_41: [
    { handle: 'notrefinx', id: '2118351629720092750', pubDate: '2026-11-22T15:10:00.000Z' },
    { handle: 'alterna76', id: '2117365931915587980', pubDate: '2026-11-16T21:19:11.000Z' },
  ],
};

const BLOCKED_POST_RE = /\b(n-word|nigga|nigger|fag|faggot|retard|retarded|ur ass|bitch)\b/i;
const BLOCKED_IDS_OR_MEDIA = /(1876635762864914656|1929499342634688718|1859985617112981650|Gsb1bTWXIAEc87e|Gc__D7Ua4AARS_C|GgsmR87WoAAsfyD)/i;

function isCleanPost(item) {
  if (!item) return false;
  if (BLOCKED_IDS_OR_MEDIA.test(`${item.link || ''} ${item.mediaUrl || ''}`)) return false;
  const combined = `${item.title || ''} ${item.description || ''} ${item.quote?.text || ''}`.replace(/<[^>]*>/g, ' ').trim();
  if (!combined) return false;
  if (BLOCKED_POST_RE.test(combined)) return false;
  // Filter standalone automated X anniversary cards with no real post body
  if (/^#?myxanniversary$/i.test((item.title || '').trim()) || /^#?myxanniversary$/i.test(combined)) return false;
  return true;
}

const PROFILE_POST_FALLBACKS = {
  As4d_41: [
    {
      title: 'RT @notrefinx: Every failure, every tear, all the misery you experienced, gave me joy. Watching you fail was my therapy...',
      link: 'https://x.com/notrefinx/status/2118351629720092750',
      pubDate: '2026-11-22T15:10:00.000Z',
      description: 'Every failure, every tear, all the misery you experienced, gave me joy. Watching you fail was my therapy, and I just wanna thank you for giving me the privilege to experience that so many times cause of how awful you were, because nothing will ever replicate it',
      mediaUrl: null,
      mediaType: null,
      isRetweet: true,
      retweetAuthor: 'notrefinx',
      authorName: '🦇',
      authorAvatar: 'https://unavatar.io/twitter/notrefinx',
      quote: {
        author: 'Cristiano',
        name: 'Cristiano Ronaldo',
        avatar: 'https://unavatar.io/twitter/Cristiano',
        text: 'Portugal estará sempre em mim',
        link: 'https://x.com/Cristiano',
      },
      metrics: { replies: 78, retweets: 983, likes: 5292 },
    },
    {
      title: 'No watermark just pure hate easily the greatest servant of football',
      link: 'https://x.com/As4d_41/status/1841514830223544545',
      pubDate: '2024-10-02T16:25:23.000Z',
      description: 'No watermark just pure hate easily the greatest servant of football',
      mediaUrl: null,
      mediaType: null,
      isRetweet: false,
      retweetAuthor: null,
      authorName: 'Asad',
      authorAvatar: 'https://pbs.twimg.com/profile_images/1833138840820756480/CWF7-j8O_200x200.jpg',
      quote: {
        author: 'MagicalXavi',
        name: '🕊️',
        avatar: 'https://unavatar.io/twitter/MagicalXavi',
        text: 'take your time @mterstegen1 there\'s no hurry to return quickly ❤️ have a safe and slow recovery we are all with you 👊',
        link: 'https://x.com/MagicalXavi/status/1841509962721456368',
      },
      metrics: { replies: 0, retweets: 4, likes: 49 },
    },
    {
      title: 'RT @alterna76: “Dad I’m gay” ok “Dad I’m lesbian” ok “Dad I’m trans” ok “Dad I don’t like Dune and think it’s boring”',
      link: 'https://x.com/alterna76/status/2117365931915587980',
      pubDate: '2026-11-16T21:19:11.000Z',
      description: '“Dad I’m gay” ok “Dad I’m lesbian” ok “Dad I’m trans” ok “Dad I don’t like Dune and think it’s boring”',
      mediaUrl: null,
      mediaType: null,
      isRetweet: true,
      retweetAuthor: 'alterna76',
      authorName: 'Veiller',
      authorAvatar: 'https://unavatar.io/twitter/alterna76',
      quote: null,
      metrics: { replies: 16, retweets: 1568, likes: 13732 },
    },
  ],
};

/** Fetch with strict timeout */
async function fetchWithTimeout(url, ms = RSS_TIMEOUT) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, text/html, */*',
      },
    });
    clearTimeout(id);
    return r;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

/** Extract text content from an XML tag */
function extractTag(xml, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  return m ? decodeEntities(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()) : '';
}

/** Decode common HTML entities safely on the server */
function decodeEntities(str) {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&atilde;/g, 'ã')
    .replace(/&Atilde;/g, 'Ã')
    .replace(/&eacute;/g, 'é')
    .replace(/&Eacute;/g, 'É')
    .replace(/&ecirc;/g, 'ê')
    .replace(/&ccedil;/g, 'ç')
    .replace(/&Ccedil;/g, 'Ç')
    .replace(/&oacute;/g, 'ó')
    .replace(/&Oacute;/g, 'Ó')
    .replace(/&uacute;/g, 'ú')
    .replace(/&iacute;/g, 'í')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ensp;|&emsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&#(\d+);/g, (_, code) => {
      try { return String.fromCharCode(Number(code)); } catch (_) { return _; }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try { return String.fromCharCode(parseInt(hex, 16)); } catch (_) { return _; }
    });
}

/** Parse RSS XML string into tweet items */
function parseRSS(xml, username) {
  const itemRE = /<item>([\s\S]*?)<\/item>/gi;
  const items = [];
  let m;

  while ((m = itemRE.exec(xml)) !== null && items.length < 6) {
    const block = m[1];

    const title       = extractTag(block, 'title');
    const link        = extractTag(block, 'link');
    const pubDate     = extractTag(block, 'pubDate');
    const description = extractTag(block, 'description');
    const guid        = extractTag(block, 'guid');

    if (!title && !description) continue;

    let cleanLink = link || guid || '';
    cleanLink = cleanLink.replace(/https?:\/\/[^/]+(\/[\w]+\/status\/.+)/, 'https://x.com$1');
    if (!cleanLink.includes('/status/')) {
      cleanLink = `https://x.com/${username}`;
    }

    // Extract quoted tweet if available in RSS description
    let quote = null;
    let mainDescription = description;
    const rsshubQuoteIdx = description.search(/<div class="rsshub-quote"[^>]*>/i);
    const bqMatch = description.match(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/i);
    let qContent = null;

    if (rsshubQuoteIdx !== -1) {
      qContent = description.slice(rsshubQuoteIdx)
        .replace(/^<div class="rsshub-quote"[^>]*>/i, '')
        .replace(/<\/div>\s*$/i, '');
      mainDescription = description.slice(0, rsshubQuoteIdx).replace(/<hr[^>]*>\s*$/i, '').trim();
    } else if (bqMatch) {
      qContent = bqMatch[1];
      mainDescription = description.replace(/<blockquote[\s\S]*?<\/blockquote>/gi, '').trim();
    }

    if (qContent) {
      let qAuthor = '';
      let qName = '';
      const aMatch = qContent.match(/<a[^>]+href="https?:\/\/(?:x|twitter)\.com\/([a-zA-Z0-9_]+)(?:\/status\/\d+)?"[^>]*>([\s\S]*?)<\/a>/i);
      if (aMatch) {
        qAuthor = aMatch[1];
        const linkInner = aMatch[2].replace(/<[^>]*>/g, '').trim();
        if (linkInner && !/^https?:\/\//i.test(linkInner)) {
          qName = linkInner;
        }
      } else {
        const qAuthorMatch = qContent.match(/@([a-zA-Z0-9_]+)/i);
        if (qAuthorMatch) {
          qAuthor = qAuthorMatch[1];
        }
      }

      let qMediaUrl = null;
      const qImgMatch = qContent.match(/<img[^>]+src="([^"]+)"/i);
      if (qImgMatch && !qImgMatch[1].includes('profile_images')) {
        qMediaUrl = qImgMatch[1];
      }

      let qLink = null;
      const qLinkMatch = qContent.match(/Link:\s*<a[^>]+href="([^"]+)"/i) ||
                         qContent.match(/<a[^>]+href="(https?:\/\/(?:x|twitter)\.com\/[^"]+)"/i);
      if (qLinkMatch) {
        qLink = qLinkMatch[1].replace(/https?:\/\/(?:mobile\.)?twitter\.com/, 'https://x.com');
      } else if (qAuthor) {
        qLink = `https://x.com/${qAuthor}`;
      }

      let qText = qContent
        .replace(/<small>\s*Link:[\s\S]*?<\/small>/gi, '')
        .replace(/<img[^>]*>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/^[^(@\n]*\(@[a-zA-Z0-9_]+\):?\s*/i, '')
        .replace(/—\s*nitter\.[^\s]+$/i, '')
        .trim();

      // RSSHub quotes start with "<DisplayName>:\u2002<quote text>"
      const rssPrefixMatch = qText.match(/^([^:\n]{1,50}):[\u2002\u2003\s]+([\s\S]+)$/);
      if (rssPrefixMatch) {
        if (!qName) qName = rssPrefixMatch[1].trim();
        qText = rssPrefixMatch[2].trim();
      } else if (qName && qText.startsWith(qName + ':')) {
        qText = qText.slice(qName.length + 1).trim();
      } else if (qAuthor && qText.startsWith(qAuthor + ':')) {
        qText = qText.slice(qAuthor.length + 1).trim();
      }

      if (qAuthor || qText) {
        quote = {
          author: qAuthor || 'x',
          name: qName || (qAuthor ? `@${qAuthor}` : 'X'),
          avatar: qAuthor ? `https://unavatar.io/twitter/${qAuthor}` : null,
          text: qText,
          link: qLink,
          mediaUrl: qMediaUrl,
        };
      }
    }

    let mediaUrl = null;
    let mediaType = null;

    const descForMedia = mainDescription;
    const videoSrcMatch = descForMedia.match(/<video[^>]+src="([^"]+)"/i) ||
                          descForMedia.match(/<source[^>]+src="([^"]+)"/i);
    if (videoSrcMatch) {
      mediaUrl  = videoSrcMatch[1];
      mediaType = 'video';
    } else {
      const imgMatch = descForMedia.match(/<img[^>]+src="([^"]+)"/i);
      if (imgMatch) {
        const candidate = imgMatch[1];
        if (!candidate.includes('profile_images') && !candidate.includes('_normal.')) {
          mediaUrl  = candidate;
          mediaType = 'image';
        }
      }
    }

    if (mediaUrl && mediaUrl.startsWith('/') && !mediaUrl.startsWith('//')) {
      try {
        const base = new URL(link || '').origin;
        mediaUrl = base.replace('http://', 'https://') + mediaUrl;
      } catch (_) {}
    }

    if (mediaUrl && mediaUrl.includes('/pic/')) {
      const part = mediaUrl.split('/pic/').pop();
      const decoded = decodeURIComponent(part);
      if (decoded.startsWith('https://')) {
        mediaUrl = decoded;
      } else if (decoded.startsWith('http://')) {
        mediaUrl = decoded.replace('http://', 'https://');
      } else if (decoded.startsWith('video.twimg.com')) {
        mediaUrl = 'https://' + decoded;
      } else if (decoded.startsWith('media/') || decoded.startsWith('media%2F')) {
        mediaUrl = 'https://pbs.twimg.com/' + decoded.replace(/^media%2F/, 'media/');
      } else if (/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)/i.test(decoded)) {
        mediaUrl = 'https://pbs.twimg.com/media/' + decoded;
      }
    }

    // Convert Twitter animated gif thumbnails to genuine looping MP4 videos
    if (mediaUrl && (mediaUrl.includes('tweet_video_thumb') || mediaUrl.includes('tweet_video'))) {
      const vidMatch = mediaUrl.match(/tweet_video_thumb(?:%2F|\/)([a-zA-Z0-9_-]+)/i) ||
                       mediaUrl.match(/tweet_video(?:%2F|\/)([a-zA-Z0-9_-]+)/i);
      if (vidMatch) {
        mediaUrl = `https://video.twimg.com/tweet_video/${vidMatch[1]}.mp4`;
        mediaType = 'video';
      }
    }

    if (mediaUrl && mediaUrl.startsWith('http://')) {
      mediaUrl = mediaUrl.replace('http://', 'https://');
    }

    // Determine retweet status and original author
    let isRetweet = /^RT by|^RT @/i.test(title);
    let retweetAuthor = null;
    const linkAuthorMatch = cleanLink.match(/x\.com\/([a-zA-Z0-9_]+)\/status/i);
    if (linkAuthorMatch && linkAuthorMatch[1].toLowerCase() !== username.toLowerCase()) {
      isRetweet = true;
      retweetAuthor = linkAuthorMatch[1];
    } else if (isRetweet) {
      const rtMatch = title.match(/^RT @([a-zA-Z0-9_]+):/i);
      if (rtMatch) retweetAuthor = rtMatch[1];
    }

    const authorHandle = (isRetweet && retweetAuthor) ? retweetAuthor : username;
    const authorName = (isRetweet && retweetAuthor) ? `@${retweetAuthor}` : username;
    const authorAvatar = `https://unavatar.io/twitter/${authorHandle}`;

    items.push({
      title,
      link: cleanLink,
      pubDate: pubDate ? new Date(pubDate).toISOString() : null,
      description: mainDescription,
      mediaUrl,
      mediaType,
      isRetweet,
      retweetAuthor: isRetweet ? retweetAuthor : null,
      authorName,
      authorAvatar,
      quote,
      metrics: null,
    });
  }

  // Prioritize retweets and quote tweets first
  items.sort((a, b) => {
    const aScore = (a.isRetweet ? 3 : (a.quote ? 2 : 1));
    const bScore = (b.isRetweet ? 3 : (b.quote ? 2 : 1));
    return bScore - aScore;
  });

  return items;
}

/** Try a single RSS URL */
async function tryRSSUrl(url, username) {
  const r = await fetchWithTimeout(url, RSS_TIMEOUT);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const text = await r.text();
  if (!text.includes('<item>')) throw new Error('No items');
  const items = parseRSS(text, username);
  if (items.length === 0) throw new Error('Empty parse');
  return items;
}

/** Try Syndication timeline page */
async function trySyndication(username) {
  const url = `https://syndication.twitter.com/srv/timeline-profile/screen-name/${username}`;
  const r = await fetchWithTimeout(url, RSS_TIMEOUT);
  if (!r.ok) throw new Error('Syndication HTTP ' + r.status);
  const html = await r.text();
  const match = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error('No NEXT_DATA');
  const data = JSON.parse(match[1]);
  const entries = data?.props?.pageProps?.timeline?.entries || [];
  if (entries.length === 0) throw new Error('No entries in syndication');

  const items = [];
  for (const entry of entries) {
    const tweet = entry?.content?.tweet;
    if (!tweet) continue;
    const isRetweet = !!tweet.retweeted_status;
    const target = tweet.retweeted_status || tweet;
    const author = target.user?.screen_name || username;
    const rawText = target.text || tweet.text || '';
    const title = isRetweet ? `RT @${author}: ${rawText}` : rawText;
    const tweetId = target.id_str || tweet.id_str;
    const link = `https://x.com/${author}/status/${tweetId}`;
    const pubDate = target.created_at ? new Date(target.created_at).toISOString() : new Date().toISOString();

    let mediaUrl = null;
    let mediaType = null;
    if (target.entities?.media && target.entities.media.length > 0) {
      const m = target.entities.media[0];
      mediaUrl = m.media_url_https || m.media_url;
      mediaType = m.type === 'video' || m.type === 'animated_gif' ? 'video' : 'image';

      const vInfo = m.video_info || target.video_info;
      if (vInfo && Array.isArray(vInfo.variants)) {
        const mp4 = vInfo.variants.find(v => v.content_type === 'video/mp4' && v.url);
        if (mp4) {
          mediaUrl = mp4.url;
          mediaType = 'video';
        }
      } else if (m.type === 'animated_gif' || (mediaUrl && mediaUrl.includes('tweet_video_thumb'))) {
        const vidMatch = mediaUrl.match(/tweet_video_thumb(?:%2F|\/)([a-zA-Z0-9_-]+)/i);
        if (vidMatch) {
          mediaUrl = `https://video.twimg.com/tweet_video/${vidMatch[1]}.mp4`;
          mediaType = 'video';
        }
      }
    }

    // Extract quoted tweet if present
    let quote = null;
    const qStatus = target.quoted_status;
    if (qStatus) {
      const qAuthor = qStatus.user?.screen_name || '';
      const qName = qStatus.user?.name || qAuthor;
      const qAvatar = qStatus.user?.profile_image_url_https || '';
      const qText = qStatus.text || '';
      const qLink = `https://x.com/${qAuthor}/status/${qStatus.id_str}`;
      let qMediaUrl = null;
      if (qStatus.entities?.media && qStatus.entities.media.length > 0) {
        qMediaUrl = qStatus.entities.media[0].media_url_https || qStatus.entities.media[0].media_url;
      }
      quote = {
        author: qAuthor,
        name: qName,
        avatar: qAvatar,
        text: qText,
        link: qLink,
        mediaUrl: qMediaUrl,
        pubDate: qStatus.created_at ? new Date(qStatus.created_at).toISOString() : null
      };
    }

    items.push({
      title,
      link,
      pubDate,
      description: rawText,
      mediaUrl,
      mediaType,
      isRetweet,
      retweetAuthor: isRetweet ? author : null,
      authorName: target.user?.name || author,
      authorAvatar: target.user?.profile_image_url_https || null,
      quote,
      metrics: (target.favorite_count != null || target.retweet_count != null)
        ? {
            replies: target.reply_count ?? 0,
            retweets: target.retweet_count ?? 0,
            likes: target.favorite_count ?? 0,
          }
        : null,
    });
    if (items.length >= 6) break;
  }

  if (items.length === 0) throw new Error('Empty syndication parse');
  return items;
}

/** Fetch live post details via FxTwitter API */
async function fetchFxTweet(handle, statusId) {
  const url = `https://api.fxtwitter.com/${handle}/status/${statusId}`;
  const r = await fetchWithTimeout(url, 2500);
  if (!r.ok) return null;
  const data = await r.json();
  return data?.tweet || null;
}

function fxToFeedItem(tweet, { isRetweet = false, retweetAuthor = null, pubDateOverride = null } = {}) {
  const handle = tweet.author?.screen_name || retweetAuthor || 'As4d_41';
  const m = tweet.media?.all?.[0] || null;
  const mediaUrl = m ? (m.url || null) : null;
  const mediaType = m ? (m.type === 'video' || m.type === 'gif' ? 'video' : 'image') : null;

  let quote = null;
  if (tweet.quote) {
    const q = tweet.quote;
    const qm = q.media?.all?.[0] || null;
    quote = {
      author: q.author?.screen_name || 'x',
      name: q.author?.name || `@${q.author?.screen_name || 'x'}`,
      avatar: q.author?.avatar_url || null,
      text: q.text || '',
      link: q.url || `https://x.com/${q.author?.screen_name || ''}`,
      mediaUrl: qm && qm.type !== 'video' ? qm.url : null,
      pubDate: q.created_at ? new Date(q.created_at).toISOString() : null,
    };
  }

  return {
    title: isRetweet ? `RT @${handle}: ${tweet.text || ''}` : (tweet.text || ''),
    link: tweet.url || `https://x.com/${handle}/status/${tweet.id}`,
    pubDate: pubDateOverride || (tweet.created_at ? new Date(tweet.created_at).toISOString() : null),
    description: tweet.text || '',
    mediaUrl,
    mediaType,
    isRetweet,
    retweetAuthor: isRetweet ? handle : null,
    authorName: tweet.author?.name || handle,
    authorAvatar: tweet.author?.avatar_url || `https://unavatar.io/twitter/${handle}`,
    quote,
    metrics: {
      replies: tweet.replies ?? 0,
      retweets: tweet.retweets ?? 0,
      likes: tweet.likes ?? 0,
    },
  };
}

/** Enrich RSS item via live FxTwitter lookup when possible */
async function hydrateItemWithFx(item) {
  const match = (item.link || '').match(/x\.com\/([a-zA-Z0-9_]+)\/status\/(\d+)/i);
  if (!match) return item;
  try {
    const tweet = await fetchFxTweet(match[1], match[2]);
    if (!tweet) return item;
    return fxToFeedItem(tweet, {
      isRetweet: item.isRetweet,
      retweetAuthor: item.retweetAuthor,
      pubDateOverride: item.pubDate,
    });
  } catch (_) {
    return item;
  }
}

/** Optional official X API v2 timeline fetch when TWITTER_BEARER_TOKEN / X_BEARER_TOKEN is configured */
async function tryOfficialXApi(username) {
  const bearer = process.env.TWITTER_BEARER_TOKEN || process.env.X_BEARER_TOKEN;
  if (!bearer) return null;

  const headers = { Authorization: `Bearer ${bearer}` };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LIVE_BUDGET);
  try {
    const userRes = await fetch(`https://api.x.com/2/users/by/username/${encodeURIComponent(username)}`, {
      headers,
      signal: ctrl.signal,
    });
    if (!userRes.ok) return null;
    const userData = await userRes.json();
    const userId = userData?.data?.id;
    if (!userId) return null;

    const params = new URLSearchParams({
      max_results: '10',
      expansions: 'referenced_tweets.id,referenced_tweets.id.author_id,attachments.media_keys,author_id',
      'tweet.fields': 'created_at,public_metrics',
      'user.fields': 'name,username,profile_image_url',
      'media.fields': 'url,preview_image_url,type,variants',
    });
    const tweetsRes = await fetch(`https://api.x.com/2/users/${userId}/tweets?${params}`, {
      headers,
      signal: ctrl.signal,
    });
    if (!tweetsRes.ok) return null;
    const data = await tweetsRes.json();
    const rawTweets = data?.data || [];
    if (!rawTweets.length) return null;

    const usersById = new Map((data?.includes?.users || []).map(u => [u.id, u]));
    const tweetsById = new Map((data?.includes?.tweets || []).map(t => [t.id, t]));
    const mediaByKey = new Map((data?.includes?.media || []).map(m => [m.media_key, m]));

    return rawTweets.slice(0, 6).map(t => {
      const rtRef = (t.referenced_tweets || []).find(r => r.type === 'retweeted');
      const qtRef = (t.referenced_tweets || []).find(r => r.type === 'quoted');
      const target = (rtRef && tweetsById.get(rtRef.id)) || t;
      const isRetweet = Boolean(rtRef);
      const authorUser = usersById.get(target.author_id) || usersById.get(t.author_id);
      const authorHandle = authorUser?.username || username;
      const text = target.text || t.text || '';

      let mediaUrl = null;
      let mediaType = null;
      const firstMediaKey = target.attachments?.media_keys?.[0];
      if (firstMediaKey && mediaByKey.has(firstMediaKey)) {
        const m = mediaByKey.get(firstMediaKey);
        if (m.type === 'video' || m.type === 'animated_gif') {
          const mp4 = (m.variants || []).find(v => v.content_type === 'video/mp4' && v.url);
          mediaUrl = mp4 ? mp4.url : (m.preview_image_url || null);
          mediaType = mp4 ? 'video' : 'image';
        } else {
          mediaUrl = m.url || m.preview_image_url || null;
          mediaType = 'image';
        }
      }

      let quote = null;
      if (!isRetweet && qtRef && tweetsById.has(qtRef.id)) {
        const q = tweetsById.get(qtRef.id);
        const qUser = usersById.get(q.author_id);
        const qHandle = qUser?.username || 'x';
        quote = {
          author: qHandle,
          name: qUser?.name || `@${qHandle}`,
          avatar: qUser?.profile_image_url || `https://unavatar.io/twitter/${qHandle}`,
          text: q.text || '',
          link: `https://x.com/${qHandle}/status/${q.id}`,
          mediaUrl: null,
          pubDate: q.created_at ? new Date(q.created_at).toISOString() : null,
        };
      }

      return {
        title: isRetweet ? `RT @${authorHandle}: ${text}` : text,
        link: `https://x.com/${authorHandle}/status/${target.id}`,
        pubDate: (target.created_at || t.created_at) ? new Date(target.created_at || t.created_at).toISOString() : null,
        description: text,
        mediaUrl,
        mediaType,
        isRetweet,
        retweetAuthor: isRetweet ? authorHandle : null,
        authorName: authorUser?.name || authorHandle,
        authorAvatar: authorUser?.profile_image_url || `https://unavatar.io/twitter/${authorHandle}`,
        quote,
        metrics: target.public_metrics ? {
          replies: target.public_metrics.reply_count ?? 0,
          retweets: target.public_metrics.retweet_count ?? 0,
          likes: target.public_metrics.like_count ?? 0,
        } : null,
      };
    });
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const lastKnownGood = new Map();

function withBudget(promise, ms) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(() => resolve(null), ms)),
  ]);
}

// Set to true to re-enable X/Twitter scraping & live fetching
const TWITTER_ENABLED = false;

export default async function handler(req, res) {
  const { user } = req.query;
  const username = (user || 'As4d_41').replace(/[^a-zA-Z0-9_]/g, '');

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET');
  res.setHeader('Content-Type', 'application/json');

  if (!TWITTER_ENABLED) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({
      status: 'disabled',
      items: [],
      source: 'disabled',
      message: 'Tweets are unavailable right now.',
    });
  }

  const cached = memoryCache.get(username);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');
    return res.status(200).json(cached.payload);
  }

  const customRss = process.env.X_RSS_FEED_URL ? [process.env.X_RSS_FEED_URL.trim()] : [];
  const rssUrls = [
    ...customRss,
    ...RSSHUB_INSTANCES.map(b => `${b}${username}/readable=1`),
    ...RSSHUB_INSTANCES.map(b => `${b}${username}`),
    ...NITTER_INSTANCES.map(h => `${h}/${username}/rss`),
  ];

  // Fetch RSS/Syndication AND curated verified FxTwitter Retweets IN PARALLEL for fast <1.5s response
  const rtPromise = VERIFIED_RETWEET_REFS[username]
    ? Promise.all(
        VERIFIED_RETWEET_REFS[username].map(async ref => {
          try {
            const t = await fetchFxTweet(ref.handle, ref.id);
            return t ? fxToFeedItem(t, { isRetweet: true, retweetAuthor: ref.handle, pubDateOverride: ref.pubDate }) : null;
          } catch (_) {
            return null;
          }
        })
      )
    : Promise.resolve([]);

  const officialItems = await tryOfficialXApi(username);
  const rssPromise = officialItems
    ? Promise.resolve(officialItems)
    : withBudget(
        Promise.any([
          ...rssUrls.map(u => tryRSSUrl(u, username)),
          trySyndication(username),
        ]).catch(() => null),
        LIVE_BUDGET
      );

  const [liveItems, rtHydrated] = await Promise.all([rssPromise, rtPromise]);

  let items = Array.isArray(liveItems) ? liveItems.filter(isCleanPost) : [];
  const hasLiveTimeline = items.length > 0;

  // Hydrate top clean RSS items via live FxTwitter so quote cards, media & counts are exact
  if (items.length > 0) {
    items = await Promise.all(items.slice(0, 2).map(hydrateItemWithFx)).then(top => [...top, ...items.slice(2)]);
    items = items.filter(isCleanPost);
  }

  // Only fall back to hardcoded verified RTs when no live items came back at all
  if (items.length === 0) {
    const validRts = (rtHydrated || []).filter(i => i && isCleanPost(i));
    if (validRts.length > 0) {
      items = [...validRts];
    }
  }

  let payload;
  if (items.length > 0) {
    // Sort strictly newest-first by pubDate descending
    const ordered = [...items].sort((a, b) => {
      const ta = a.pubDate ? new Date(a.pubDate).getTime() : 0;
      const tb = b.pubDate ? new Date(b.pubDate).getTime() : 0;
      return tb - ta;
    });
    const deduped = [];
    const seenLinks = new Set();
    for (const it of ordered) {
      if (it.link && seenLinks.has(it.link)) continue;
      if (it.link) seenLinks.add(it.link);
      deduped.push(it);
    }

    payload = {
      status: 'ok',
      items: deduped.slice(0, 5),
      source: hasLiveTimeline ? 'live-fx-hybrid' : 'fallback-fx',
    };
    if (hasLiveTimeline) {
      lastKnownGood.set(username, payload);
      memoryCache.set(username, { timestamp: Date.now(), payload });
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    } else {
      memoryCache.set(username, { timestamp: Date.now() - CACHE_TTL + 2 * 60 * 1000, payload });
      res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=300');
    }
  } else if (lastKnownGood.has(username)) {
    payload = { ...lastKnownGood.get(username), source: 'cache-fallback' };
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  } else if (PROFILE_POST_FALLBACKS[username]) {
    payload = { status: 'ok', items: PROFILE_POST_FALLBACKS[username], source: 'profile-fallback' };
    memoryCache.set(username, { timestamp: Date.now() - CACHE_TTL + 60 * 1000, payload });
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
  } else {
    payload = { status: 'empty', items: [], source: 'empty' };
    res.setHeader('Cache-Control', 'no-store');
  }

  return res.status(200).json(payload);
}
