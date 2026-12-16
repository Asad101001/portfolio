/* All UI interactions — Section Nav, Keyboard, Arsenal Grid */
'use strict';

// Progressive dynamic hydration of Hero Matrix 3D art to never block FCP/LCP or inflate TBT
function loadHeroMatrix() {
  if (window._heroMatrixLoaded) return;
  window._heroMatrixLoaded = true;
  import('./matrix-hero.js')
    .then((mod) => {
      if (mod && mod.initHeroMatrix) mod.initHeroMatrix();
    })
    .catch((err) => console.warn('Hero matrix deferred init:', err));
}

// Hydrate on idle or immediately on first user touch/scroll/pointer
if ('requestIdleCallback' in window) {
  requestIdleCallback(loadHeroMatrix, { timeout: 1600 });
} else {
  setTimeout(loadHeroMatrix, 1200);
}
window.addEventListener('pointermove', loadHeroMatrix, { passive: true, once: true });
window.addEventListener('touchstart', loadHeroMatrix, { passive: true, once: true });
window.addEventListener('scroll', loadHeroMatrix, { passive: true, once: true });

// Ensure smoothTransition helper exists as a fallback
// window.smoothTransition is handled by animations.js

/* ── Shooting Stars (desktop only, low freq) ─────────────── */
(function () {
  if (window._isMobile) return;
  function spawn() {
    var el = document.createElement('div');
    el.className = 'shooting-star';
    el.style.top  = (Math.random() * 45) + '%';
    el.style.left = (25 + Math.random() * 65) + '%';
    el.style.animationDuration = (1.5 + Math.random() * 1.5) + 's';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3000);
  }
  // Only spawn occasionally — no performance impact
  setInterval(function () {
    if (Math.random() < 0.2 && !document.hidden) spawn();
  }, 12000);
  setTimeout(spawn, 3500);
})();

/* â”€â”€ Global mouse tracking removed — body::before is now a static CSS gradient.
   The cursor-glow follower below handles interactive mouse feedback instead. */


/* ── Cursor Glow (Follower) ─────────────────────────────── */
(function () {
  var el = document.getElementById('cursor-glow');
  if (!el || window._isMobile) return;
  var tx = window.innerWidth / 2, ty = window.innerHeight / 2;
  var cx = tx, cy = ty, moved = false;
  var animating = false;
  document.addEventListener('mousemove', function (e) {
    tx = e.clientX; ty = e.clientY; moved = true;
    if (!animating) {
      animating = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  function update() {
    cx += (tx - cx) * 0.1; cy += (ty - cy) * 0.1;
    el.style.transform = 'translate3d(' + (cx - 250).toFixed(0) + 'px,' + (cy - 250).toFixed(0) + 'px,0)';
    if (Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2) {
      requestAnimationFrame(update);
    } else {
      animating = false;
    }
  }
})();

/* ── Sections & Navigation ─────────────────────────────── */
(function () {
  var sections = ['hero', 'projects', 'about', 'tech', 'credentials', 'education', 'contact'];
  var NAV_PARENT = { tech: 'about', education: 'credentials' };
  var icons = {
    hero:          '<svg viewBox="0 0 24 24"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    projects:      '<svg viewBox="0 0 24 24"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/></svg>',
    about:         '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>',
    credentials:   '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
    education:     '<svg viewBox="0 0 24 24"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    contact:       '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    tech:          '<svg viewBox="0 0 24 24"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>'
  };
  var labels = { hero:'Home', projects:'Work', about:'About', tech:'Arsenal', credentials:'Credentials', education:'Education', contact:'Contact' };
  
  var nav = document.getElementById('section-dots') || document.createElement('div');
  nav.id = 'section-dots';
  if (!nav.parentNode) document.body.appendChild(nav);
  nav.innerHTML = '';
  var dotEls = [];
  sections.forEach(function (id) {
    var btn = document.createElement('button');
    btn.className = 'section-dot';
    btn.setAttribute('data-section', id);
    btn.setAttribute('data-label', labels[id]);
    btn.setAttribute('aria-label', labels[id] + ' section');
    btn.innerHTML = icons[id];
    btn.onclick = function (e) {
      e.preventDefault();
      if (typeof window.smoothScrollTo === 'function') {
        window.smoothScrollTo('#' + id, -30);
      } else if (window.lenis) {
        window.lenis.scrollTo('#' + id, { offset: -30, duration: 1.05 });
      } else {
        var el = document.getElementById(id);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    };
    nav.appendChild(btn);
    dotEls.push(btn);
  });

  function updateDots(i) {
    dotEls.forEach(function (d, j) { 
      d.classList.toggle('active', j === i); 
      d.classList.toggle('nearby', Math.abs(j - i) === 1); 
    });
  }

  /* ── Resume Dual Action: View in New Tab + Instantaneous Download ── */
  function handleResumeAction(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    
    var viewUrl = 'https://drive.google.com/file/d/1gvB1-w130_q4dpVpGDjcB8WKm5Kd4qkq/view';
    var downloadUrl = 'https://drive.google.com/uc?export=download&id=1gvB1-w130_q4dpVpGDjcB8WKm5Kd4qkq';
    
    // 1. Open Google Drive preview in a new tab immediately (within direct user gesture)
    try {
      var previewWin = window.open(viewUrl, '_blank', 'noopener,noreferrer');
      if (!previewWin || previewWin.closed || typeof previewWin.closed === 'undefined') {
        window.location.href = viewUrl;
      }
    } catch(err) {
      window.location.href = viewUrl;
    }

    // 2. Instantaneously trigger direct file download
    try {
      var dlFrame = document.getElementById('resume-dl-iframe');
      if (!dlFrame) {
        dlFrame = document.createElement('iframe');
        dlFrame.id = 'resume-dl-iframe';
        dlFrame.style.cssText = 'position:fixed;width:1px;height:1px;top:-9999px;left:-9999px;opacity:0.01;pointer-events:none;border:none;';
        dlFrame.setAttribute('aria-hidden', 'true');
        document.body.appendChild(dlFrame);
      }
      dlFrame.src = downloadUrl;

      // Secondary trigger via hidden download link
      var dlLink = document.createElement('a');
      dlLink.href = downloadUrl;
      dlLink.download = 'Muhammad_Asad_Khan_Resume.pdf';
      dlLink.target = '_self';
      dlLink.style.display = 'none';
      document.body.appendChild(dlLink);
      dlLink.click();
      setTimeout(function() { dlLink.remove(); }, 1200);
    } catch(err) {
      console.warn('Direct download trigger error:', err);
    }

    if (typeof window.showToast === 'function') {
      window.showToast('Opening PDF preview & downloading Resume...');
    }
  }
  window.handleResumeAction = handleResumeAction;

  // Bind resume action to all resume buttons across the app
  document.querySelectorAll('.resume-btn, .mbn-cta, .nav-cta, [data-action="resume"]').forEach(function(btn) {
    btn.addEventListener('click', handleResumeAction);
  });

  /* ── Dynamic Viewport-Relative Active Section Detection ─── */
  var lastActiveSection = '';
  var navLinksCache = null;
  var mbnItemsCache = null;

  function getActiveSectionId() {
    var certsDrawer = document.getElementById('certs-drawer');
    if (certsDrawer && certsDrawer.classList.contains('open')) {
      return 'credentials';
    }

    var scrollY = window.scrollY || window.pageYOffset || 0;
    if (scrollY < 120) return 'hero';

    var docH = document.documentElement.scrollHeight || document.body.scrollHeight || 0;
    var winH = window.innerHeight || 800;
    if (scrollY + winH >= docH - 80) return sections[sections.length - 1];

    var focalLine = winH * 0.38;
    var current = 'hero';
    for (var i = 0; i < sections.length; i++) {
      var id = sections[i];
      var el = document.getElementById(id);
      if (!el) continue;
      var rect = el.getBoundingClientRect();
      if (rect.top <= focalLine) {
        current = id;
      }
    }
    return current;
  }

  var indicatorTicking = false;
  function updateAllIndicators() {
    if (indicatorTicking) return;
    indicatorTicking = true;
    requestAnimationFrame(function() {
      indicatorTicking = false;
      var activeSection = getActiveSectionId();
      if (activeSection === lastActiveSection) return;
      lastActiveSection = activeSection;

      var navSection = NAV_PARENT[activeSection] || activeSection;
      var isCerts = (navSection === 'certifications' || navSection === 'credentials');

      /* Desktop side dots */
      var idx = sections.indexOf(activeSection);
      if (idx !== -1) updateDots(idx);

      /* Determine target navigation link */
      var targetHref = '#' + navSection;

      /* Desktop top-nav link highlights */
      if (!navLinksCache) navLinksCache = document.querySelectorAll('.nav-links a');
      navLinksCache.forEach(function(link) {
        var href = link.getAttribute('href') || '';
        if (isCerts) {
          link.classList.toggle('active', href === '#credentials' || href === '#certifications');
        } else {
          link.classList.toggle('active', href === targetHref);
        }
      });

      /* Mobile bottom nav highlights */
      if (!mbnItemsCache) mbnItemsCache = document.querySelectorAll('.mbn-item');
      mbnItemsCache.forEach(function(item) {
        if (item.classList.contains('mbn-cta') || item.classList.contains('resume-btn') || item.getAttribute('data-action') === 'resume') {
          return;
        }
        var href = item.getAttribute('href') || '';
        if (isCerts) {
          item.classList.toggle('active', href === '#credentials' || href === '#certifications');
        } else {
          item.classList.toggle('active', href === targetHref);
        }
      });
    });
  }
  window._updateAllIndicators = updateAllIndicators;

  /* Hook into scroll & resize with throttling */
  window.addEventListener('scroll', updateAllIndicators, { passive: true });
  window.addEventListener('resize', updateAllIndicators, { passive: true });
  setTimeout(updateAllIndicators, 150);

  /* Mobile bottom nav interactions: click routing, spring bounce & haptic */
  document.querySelectorAll('.mbn-item').forEach(function(item) {
    item.addEventListener('click', function(e) {
      if (navigator.vibrate) {
        try { navigator.vibrate(8); } catch(_) {}
      }
      var el = this;
      el.style.transition = 'transform 0.1s cubic-bezier(0.34,1.56,0.64,1)';
      el.style.transform  = 'scale(0.82)';
      setTimeout(function() {
        el.style.transform = 'scale(1.08)';
        setTimeout(function() {
          el.style.transform = '';
          el.style.transition = '';
        }, 200);
      }, 80);

      var href = el.getAttribute('href') || '';
      var isResume = el.classList.contains('resume-btn') || 
                     el.classList.contains('mbn-cta') || 
                     el.getAttribute('data-action') === 'resume' || 
                     href.indexOf('drive.google.com') !== -1;

      if (isResume) {
        e.preventDefault();
        handleResumeAction(e);
        return;
      }

      if (href === '#certifications' || el.getAttribute('data-action') === 'certs') {
        e.preventDefault();
        e.stopImmediatePropagation();
        var drawer = document.getElementById('certs-drawer');
        if (drawer) {
          if (drawer.classList.contains('open')) {
            if (window._closeCertsDrawer) window._closeCertsDrawer();
            else drawer.classList.remove('open');
          } else {
            if (window._openCertsDrawer) window._openCertsDrawer();
            else drawer.classList.add('open');
          }
          updateAllIndicators();
        }
        return;
      }

      if (href.charAt(0) === '#') {
        e.preventDefault();
        var drawer = document.getElementById('certs-drawer');
        if (drawer && drawer.classList.contains('open')) {
          if (window._closeCertsDrawer) window._closeCertsDrawer();
          else drawer.classList.remove('open');
        }

        var target = document.querySelector(href);
        if (target) {
          if (typeof window.smoothScrollTo === 'function') {
            window.smoothScrollTo(target, -30);
          } else if (window.lenis) {
            window.lenis.scrollTo(target, { offset: -30, duration: 1.05 });
          } else {
            target.scrollIntoView({ behavior: 'smooth' });
          }
        }
        setTimeout(updateAllIndicators, 60);
      }
    });
  });

  window.addEventListener('keydown', function(e) {
    if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (t && t.closest && t.closest('[role="dialog"], .modal, #certs-drawer')) return;
    if (document.body.style.overflow === 'hidden') return;
    var drawer = document.getElementById('certs-drawer');
    if (drawer && drawer.classList.contains('open')) return;

    var down = e.key === 'PageDown';
    var vh   = window.innerHeight || 800;
    var y    = window.scrollY || window.pageYOffset || 0;
    var maxY = Math.max(0, (document.documentElement.scrollHeight || 0) - vh);
    var step = Math.round(vh * 0.88);

    var starts = [];
    sections.forEach(function(id) {
      var el = document.getElementById(id);
      if (el) starts.push(Math.max(0, Math.round(el.getBoundingClientRect().top + y - 30)));
    });

    var target;
    if (down) {
      var next = null;
      for (var i = 0; i < starts.length; i++) { if (starts[i] > y + 8) { next = starts[i]; break; } }
      target = Math.min(y + step, next === null ? maxY : next, maxY);
    } else {
      var prev = 0;
      for (var k = starts.length - 1; k >= 0; k--) { if (starts[k] < y - 8) { prev = starts[k]; break; } }
      target = Math.max(y - step, prev, 0);
    }

    if (Math.abs(target - y) < 2) return;
    e.preventDefault();
    window.scrollTo({ top: target, behavior: 'smooth' });
  });
})();

/* ── Typewriter ─────────────────────────────────────────── */
(function () {
  var el = document.getElementById('typewriter');
  if (!el) return;
  var phrases = ['Cloud & Networking enthusiast','Python + Data Science learner','Building AI / LLM pipelines','AWS architecture explorer','Breaking things since 2024...','Always learning. Always shipping.'];
  var pi = 0, ci = 0, del = false;
  function tick() {
    var cur = phrases[pi];
    if (!del) {
      el.textContent = cur.slice(0, ++ci);
      if (ci === cur.length) { del = true; setTimeout(tick, 1900); return; }
      setTimeout(tick, 58);
    } else {
      el.textContent = cur.slice(0, --ci);
      if (ci === 0) { del = false; pi = (pi + 1) % phrases.length; setTimeout(tick, 350); return; }
      setTimeout(tick, 30);
    }
  }
  tick();
})();

/* ── Progressive Reveal & Counters ────────────────────────── */
(function () {
  document.querySelectorAll('.terminal-body .t-line').forEach((line, i) => {
    setTimeout(() => line.classList.add('t-visible'), 50 + i * 120);
  });

  var counters = [{ id: 'cnt-projects', target: 4 }, { id: 'cnt-certs', target: 8 }, { id: 'cnt-tech', target: 20 }];
  function animOne(el, target) {
    if (el._done) return; el._done = true;
    var start = performance.now(), dur = 1400;
    function step(now) {
      var p = Math.min((now - start) / dur, 1), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.floor(e * target) + '+';
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var about = document.getElementById('about');
  if (about && window.IntersectionObserver) {
    new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) counters.forEach(c => { var el = document.getElementById(c.id); if (el) animOne(el, c.target); });
    }, { threshold: 0.05 }).observe(about);
  }
})();

/* ── Certifications Drawer ───────────────────────────────── */
(function () {
  var drawer = document.getElementById('certs-drawer'), backdrop = document.getElementById('certs-backdrop'), closeBtn = document.getElementById('certs-close');
  if (!drawer) return;
  function open(targetCertId)  { 
    drawer.classList.add('open'); 
    drawer.style.visibility = 'visible';
    drawer.style.pointerEvents = 'all';
    document.body.style.overflow = 'hidden'; 
    if (typeof window._updateAllIndicators === 'function') window._updateAllIndicators();

    if (targetCertId) {
      setTimeout(function() {
        var card = document.getElementById(targetCertId);
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.remove('highlight-target-cert');
          requestAnimationFrame(function() {
            card.classList.add('highlight-target-cert');
          });
          setTimeout(function() {
            card.classList.remove('highlight-target-cert');
          }, 3500);
        }
      }, 300);
    }
  }
  function close() { 
    drawer.classList.remove('open'); 
    drawer.style.visibility = '';
    drawer.style.pointerEvents = '';
    document.body.style.overflow = ''; 
    if (typeof window._updateAllIndicators === 'function') window._updateAllIndicators();
  }
  window._openCertsDrawer = open;
  window._closeCertsDrawer = close;

  // Bind click to open drawer on all cert triggers across desktop top-nav, hero stats, etc.
  document.querySelectorAll('a[href="#certifications"]:not(.mbn-item), [data-action="certs"]:not(.mbn-item), [data-drawer="certs"]:not(.mbn-item)').forEach(function(el) {
    el.addEventListener('click', function(e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var targetCertId = el.getAttribute('data-target-cert') || null;
      if (drawer.classList.contains('open')) {
        if (targetCertId) {
          var card = document.getElementById(targetCertId);
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.remove('highlight-target-cert');
            requestAnimationFrame(function() {
              card.classList.add('highlight-target-cert');
            });
            setTimeout(function() { card.classList.remove('highlight-target-cert'); }, 3500);
          }
        } else {
          close();
        }
      } else {
        open(targetCertId);
      }
    });
  });

  // Handle direct hash navigation to #certifications
  if (window.location.hash === '#certifications') {
    setTimeout(open, 250);
  }
  
  // Close on other nav links click
  document.querySelectorAll('.nav-links a:not([href="#certifications"]), .mobile-bottom-nav a:not([href="#certifications"])').forEach(a => {
    a.addEventListener('click', () => {
      if (drawer.classList.contains('open')) close();
    });
  });

  if (backdrop) backdrop.addEventListener('click', close);
  if (closeBtn) closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
})();

/* ── Nav & UI Interactions ─────────────────────────────── */
(function () {
  var navEl = document.querySelector('nav');
  if (navEl) {
    var lastHideY = 0;
    window._scrollTasks.push(() => {
      // On mobile, the bottom nav is inside <nav> — never hide the nav shell
      // The CSS hides .nav-inner on mobile, so we only need this on desktop
      if (window.innerWidth <= 768) {
        navEl.classList.remove('nav-hidden'); // keep visible so bottom nav shows
        return;
      }
      if (window._scrollY > 90 && window._scrollDir > 0 && window._scrollY - lastHideY > 8) navEl.classList.add('nav-hidden');
      else if (window._scrollDir < 0 || window._scrollY < 90) { navEl.classList.remove('nav-hidden'); lastHideY = window._scrollY; }
    });
  }

  var btt = document.getElementById('back-to-top'), ring = document.getElementById('scroll-ring');
  if (btt) {
    var CIRC = 119.4;
    var showRing = ring && !window._isMobile;
    window._scrollTasks.push(() => {
      var visible = window._scrollY > 400;
      if (btt.classList.contains('visible') !== visible) {
        btt.classList.toggle('visible', visible);
      }
      if (showRing && window._docH > 0) {
        ring.style.strokeDashoffset = (CIRC * (1 - Math.min(1, window._scrollY / window._docH))).toFixed(1);
      }
    });
    btt.addEventListener('click', () => {
      if (!window._isMobile && typeof window.smoothScrollTo === 'function') window.smoothScrollTo(0);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  document.addEventListener('click', e => {
    var t = e.target.closest('.btn-primary,.btn-secondary,.btn-linkedin,.social-card,.magnetic');
    if (!t) return;
    var rect = t.getBoundingClientRect(), s = Math.max(rect.width, rect.height), r = document.createElement('span');
    r.className = 'ripple';
    r.style.cssText = 'width:' + s + 'px;height:' + s + 'px;left:' + (e.clientX - rect.left - s/2) + 'px;top:' + (e.clientY - rect.top - s/2) + 'px';
    if (getComputedStyle(t).position === 'static') t.style.position = 'relative';
    t.appendChild(r); r.addEventListener('animationend', () => r.remove());
  });
})();

/* ── Rotating Widget Logic ─────────────────────────────── */
(function () {
  function initRotation(widgetId, dotsId, interval) {
    var widget = document.getElementById(widgetId), dotsWrap = document.getElementById(dotsId);
    if (!widget || !dotsWrap) return;
    
    var items = widget.querySelectorAll('.rotating-item'), dots = dotsWrap.querySelectorAll('.r-dot'), current = 0, timer, animTimer;
    
    function show(idx) {
      if (idx === current) return;
      var inI = items[idx], outI = items[current];
      if (!inI || !outI) return;
      
      clearTimeout(animTimer);
      
      // Clean up any lingering states from previous animations
      items.forEach(item => {
        if (item !== inI && item !== outI) {
          item.classList.remove('exit-up', 'active');
        }
      });

      // Update dots immediately for snappiness
      dots.forEach(d => d.classList.remove('active')); 
      if (dots[idx]) dots[idx].classList.add('active');

      // Start transition
      outI.classList.add('exit-up');
      outI.classList.remove('active');
      
      // Tiny delay for the new item to enter makes it feel more "liquid"
      animTimer = setTimeout(() => {
        inI.classList.remove('exit-up'); // CRITICAL: prevent invisible content bug
        inI.classList.add('active');
      }, 40);

      // Clean up the exit class after transition to reset state
      setTimeout(() => {
        if (!outI.classList.contains('active')) outI.classList.remove('exit-up');
      }, 450);

      current = idx;
      
      if (widgetId === 'rotating-widget') {
         if (items[idx] && (items[idx].classList.contains('barca-slot') || idx === 3)) { dotsWrap.classList.add('barca-active'); widget.classList.add('football-active'); }
         else { dotsWrap.classList.remove('barca-active'); widget.classList.remove('football-active'); }
      }
    }
    
    function start() { clearInterval(timer); timer = setInterval(() => show((current + 1) % items.length), interval || 4500); }
    dots.forEach(dot => dot.addEventListener('click', () => { show(parseInt(dot.getAttribute('data-i') || dot.getAttribute('data-index'), 10)); start(); }));
    start();
  }

  // Hero Activity Hub (4 items: Book, Movie, TV Series, Football)
  initRotation('rotating-widget', 'rotating-dots', 5000);
  
  // Socials "The Big 3" (4 items: Films, Series, Players, Artists)
  initRotation('big3-social-widget', 'big3-social-dots', 6000);
})();

/* ── Email & Utils ──────────────────────────────────────── */
(function () {
  document.querySelectorAll('a[href^="mailto:"]').forEach(link => {
    link.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      var email = this.href.replace('mailto:', '');
      navigator.clipboard.writeText(email).then(() => window.showToast('ðŸ“§ Email copied to clipboard!'));
    });
  });

  window.showToast = function (msg, dur) {
    var el = document.getElementById('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), dur || 2500);
  }
})();

/* ── Section Reveal Stagger & Inter-Section Transitions ─────── */
(function () {
  var staggerParents = document.querySelectorAll(
    '.case-studies-list, .about-skills-grid, .arsenal-grid, .education-staircase, .social-platforms-row, .social-split-grid, .projects-grid, .working-on-grid, .social-cards-grid, .demo-grid, .about-stats-col'
  );
  staggerParents.forEach(p => Array.prototype.forEach.call(p.children, c => c.classList.add('s-child')));
  document.querySelectorAll('.credentials-table-wrap, .github-heatmap-card, .social-fullwidth-wrap').forEach(el => {
    el.classList.add('s-child');
  });

  if (!window.IntersectionObserver) {
    document.querySelectorAll('.section-in, .section-divider').forEach(s => s.classList.add('in-view'));
    return;
  }
  var obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in-view');
        e.target.querySelectorAll('.acard').forEach((c, i) => {
          if (!c.classList.contains('in-view')) {
            setTimeout(() => c.classList.add('in-view'), Math.min(i, 10) * 28);
          }
        });
        obs.unobserve(e.target);
      }
    });
  }, { threshold: 0.02, rootMargin: '0px 0px 45px 0px' });

  document.querySelectorAll('.section-in, .section-divider, .proj-tags').forEach(s => obs.observe(s));
})();


  /* --- Arsenal: Reveal + Slot Wrapper + Touch Expansion --- */
  (function() {
    var grid = document.getElementById('arsenal-grid');
    if (!grid) return;
    var domains = grid.querySelectorAll('.arsenal-domain');

    // Wrap each .acard in a fixed-footprint .acard-slot so expansion
    // never triggers flex-wrap line breaks or cursor-bounce flickering.
    grid.querySelectorAll('.arsenal-row > .acard').forEach((card) => {
      if (card.parentElement && card.parentElement.classList.contains('acard-slot')) return;
      var slot = document.createElement('span');
      slot.className = 'acard-slot';
      card.parentNode.insertBefore(slot, card);
      slot.appendChild(card);
    });

    function updateSlotDirection(slot) {
      if (!slot) return;
      var row = slot.closest('.arsenal-row');
      if (!row) return;
      var card = slot.querySelector('.acard');
      var needed = (card && card.classList.contains('aws-merged')) ? 340 : 170;
      var slotRect = slot.getBoundingClientRect();
      var rowRect = row.getBoundingClientRect();
      var spaceRight = rowRect.right - slotRect.left;
      var spaceLeft = slotRect.right - rowRect.left;
      if (spaceRight < needed && spaceLeft > spaceRight) {
        slot.classList.add('expand-left');
      } else {
        slot.classList.remove('expand-left');
      }
    }

    grid.addEventListener('pointerenter', (e) => {
      var slot = e.target.closest && e.target.closest('.acard-slot');
      if (slot) updateSlotDirection(slot);
    }, true);

    grid.addEventListener('focusin', (e) => {
      var slot = e.target.closest && e.target.closest('.acard-slot');
      if (slot) updateSlotDirection(slot);
    });
    
    // Reveal Observer
    var dObs = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('in-view');
          e.target.querySelectorAll('.acard').forEach((c, i) => setTimeout(() => c.classList.add('in-view'), i * 35));
          dObs.unobserve(e.target);
        }
      });
    }, { threshold: 0.1 });
    domains.forEach(d => dObs.observe(d));

    // Mobile Expansion Toggle (Touch devices)
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
      grid.addEventListener('touchstart', (e) => {
        const card = e.target.closest('.acard');
        if (card) {
          const slot = card.closest('.acard-slot');
          if (slot) updateSlotDirection(slot);
          // If already expanded, let it be (standard tap behavior)
          // If not, expand it and collapse others in the same row
          const row = card.closest('.arsenal-row');
          if (row) {
            row.querySelectorAll('.acard').forEach(c => {
              if (c !== card) {
                c.classList.remove('manual-expand');
                if (c.parentElement && c.parentElement.classList.contains('acard-slot')) {
                  c.parentElement.classList.remove('is-expanded');
                }
              }
            });
          }
          const expanded = card.classList.toggle('manual-expand');
          if (slot) slot.classList.toggle('is-expanded', expanded);
          e.stopPropagation(); // prevent global collapse
        }
      }, { passive: true });

      // Global collapse when touching away
      document.addEventListener('touchstart', (e) => {
        if (!e.target.closest('.acard')) {
          grid.querySelectorAll('.acard.manual-expand').forEach(c => {
            c.classList.remove('manual-expand');
            if (c.parentElement && c.parentElement.classList.contains('acard-slot')) {
              c.parentElement.classList.remove('is-expanded');
            }
          });
        }
      }, { passive: true });
    }
  })();

  /* ── Core Focus Areas (Consolidated into About section) ──── */
