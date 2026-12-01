/* PropertyGuru Oracle — site behaviour (no dependencies). */
(function () {
  'use strict';
  var ROOT = window.PG_ROOT || '';
  var body = document.body;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ----- Navigation drawer ----- */
  var toggle = document.querySelector('.nav-toggle');
  function setNav(open) {
    body.classList.toggle('nav-open', open);
    if (toggle) toggle.setAttribute('aria-expanded', String(open));
  }
  if (toggle) {
    toggle.addEventListener('click', function () {
      setNav(!body.classList.contains('nav-open'));
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && body.classList.contains('nav-open')) {
      setNav(false);
      if (toggle) toggle.focus();
    }
  });
  document.addEventListener('click', function (e) {
    if (body.classList.contains('nav-open') && !e.target.closest('.sidebar') && !e.target.closest('.nav-toggle')) setNav(false);
  });
  var cur = document.querySelector('.navlist a[aria-current="page"]');
  var sb = document.querySelector('.sidebar');
  if (cur && sb) sb.scrollTop = Math.max(0, cur.offsetTop - 220);

  /* ----- Table of contents scroll-spy ----- */
  var tocLinks = [].slice.call(document.querySelectorAll('.toc a[href^="#"]'));
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var map = {};
    tocLinks.forEach(function (a) {
      map[a.getAttribute('href').slice(1)] = a;
    });
    var obs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && map[en.target.id]) {
            tocLinks.forEach(function (l) {
              l.classList.remove('is-active');
            });
            map[en.target.id].classList.add('is-active');
          }
        });
      },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    tocLinks.forEach(function (a) {
      var el = document.getElementById(a.getAttribute('href').slice(1));
      if (el) obs.observe(el);
    });
  }

  /* ----- Glossary popovers ----- */
  var glossary = null;
  var glossaryLoading = false;
  var glossaryWaiters = [];
  function loadGlossary(cb) {
    if (window.PG_GLOSSARY) return cb(window.PG_GLOSSARY);
    glossaryWaiters.push(cb);
    if (glossaryLoading) return;
    glossaryLoading = true;
    var s = document.createElement('script');
    s.src = ROOT + 'assets/js/glossary.js';
    s.onload = function () {
      glossary = window.PG_GLOSSARY || {};
      glossaryWaiters.splice(0).forEach(function (f) {
        f(glossary);
      });
    };
    s.onerror = function () {
      glossaryWaiters = [];
    };
    document.head.appendChild(s);
  }
  var pop = null;
  var popFor = null;
  function hidePop() {
    if (pop) {
      pop.remove();
      pop = null;
      popFor = null;
    }
  }
  function showPop(el) {
    loadGlossary(function (G) {
      var t = G[el.getAttribute('data-term')];
      if (!t) return;
      hidePop();
      pop = document.createElement('div');
      pop.className = 'gl-pop';
      pop.setAttribute('role', 'tooltip');
      var others = t.o && t.o.length ? '<span class="why">Same letters, other meanings: ' + t.o.map(function (x) { return '<a href="' + ROOT + esc(x.u) + '">' + esc(x.t) + '</a>'; }).join(' · ') + '</span>' : '';
      pop.innerHTML = '<b>' + esc(t.t) + '</b>' + esc(t.d) + (t.w ? '<span class="why">Why it matters: ' + esc(t.w) + '</span>' : '') + others + '<a href="' + ROOT + (t.u ? esc(t.u) : 'glossary/index.html#' + esc(t.s)) + '">' + (t.l ? esc(t.l) : 'Open in glossary →') + '</a>';
      document.body.appendChild(pop);
      popFor = el;
      var r = el.getBoundingClientRect();
      var w = pop.offsetWidth;
      var left = Math.min(Math.max(8, r.left + window.scrollX), window.scrollX + document.documentElement.clientWidth - w - 8);
      pop.style.left = left + 'px';
      pop.style.top = r.bottom + window.scrollY + 8 + 'px';
    });
  }
  document.addEventListener('mouseover', function (e) {
    var el = e.target.closest && e.target.closest('abbr.gl');
    if (el && el !== popFor) showPop(el);
  });
  document.addEventListener('focusin', function (e) {
    var el = e.target.closest && e.target.closest('abbr.gl');
    if (el) showPop(el);
  });
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('abbr.gl');
    if (el) showPop(el);
    else if (!e.target.closest('.gl-pop')) hidePop();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') hidePop();
  });
  document.addEventListener('mouseout', function (e) {
    var el = e.target.closest && e.target.closest('abbr.gl');
    if (el && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.gl-pop'))) {
      setTimeout(function () {
        if (pop && !pop.matches(':hover') && document.activeElement !== el) hidePop();
      }, 250);
    }
  });

  /* ----- Scrollable tables and figures are keyboard-focusable ----- */
  function markScrollables() {
    [].forEach.call(document.querySelectorAll('.table-wrap, .figure__body'), function (el) {
      if (el.scrollWidth > el.clientWidth + 1) {
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
      }
    });
  }
  window.PGMarkScrollables = markScrollables;
  markScrollables();
  window.addEventListener('resize', markScrollables);

  /* ----- Enlarge infographics (full-size view in a dialog) ----- */
  var figSvgs = [].slice.call(document.querySelectorAll('.figure[id^="fig-"] .figure__body > svg'));
  if (figSvgs.length) {
    var dlg = document.createElement('dialog');
    dlg.className = 'lightbox';
    dlg.setAttribute('aria-label', 'Enlarged infographic');
    dlg.innerHTML = '<div class="lightbox__bar"><span class="lightbox__title"></span><button type="button" class="btn btn--ghost btn--sm lightbox__close">Close</button></div><div class="lightbox__body" tabindex="0"></div>';
    document.body.appendChild(dlg);
    var lbBody = dlg.querySelector('.lightbox__body');
    var lbTitle = dlg.querySelector('.lightbox__title');
    var lastFocus = null;
    var openZoom = function (svg) {
      var clone = svg.cloneNode(true);
      var vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
      clone.removeAttribute('width');
      clone.removeAttribute('height');
      clone.style.width = '100%';
      clone.style.maxWidth = (vb[2] || 1200) + 'px';
      clone.style.minWidth = Math.min(vb[2] || 1200, 900) + 'px';
      var t = svg.querySelector('title');
      clone.removeAttribute('aria-labelledby');
      clone.setAttribute('aria-label', t ? t.textContent : 'Infographic');
      [].forEach.call(clone.querySelectorAll('title[id], desc[id]'), function (n) {
        n.removeAttribute('id');
      });
      lbBody.innerHTML = '';
      lbBody.appendChild(clone);
      lbTitle.textContent = t ? t.textContent : 'Infographic';
      lastFocus = document.activeElement;
      if (dlg.showModal) dlg.showModal();
      else dlg.setAttribute('open', '');
      lbBody.scrollTop = 0;
      lbBody.focus();
    };
    dlg.querySelector('.lightbox__close').addEventListener('click', function () {
      if (dlg.close) dlg.close();
      else dlg.removeAttribute('open');
    });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg && dlg.close) dlg.close();
    });
    dlg.addEventListener('close', function () {
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    });
    figSvgs.forEach(function (svg) {
      var fig = svg.closest('.figure');
      var actions = fig && fig.querySelector('figcaption .actions');
      if (actions) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--ghost btn--sm';
        btn.textContent = 'Enlarge';
        btn.setAttribute('aria-label', 'Enlarge this infographic');
        btn.addEventListener('click', function () {
          openZoom(svg);
        });
        actions.insertBefore(btn, actions.firstChild);
      }
      svg.style.cursor = 'zoom-in';
      svg.addEventListener('click', function () {
        openZoom(svg);
      });
    });
  }

  /* ----- Generic client filter helper (used on glossary, personas, competitors) ----- */
  window.PGFilter = function (opts) {
    var input = document.querySelector(opts.input);
    var items = [].slice.call(document.querySelectorAll(opts.items));
    var chips = [].slice.call(document.querySelectorAll(opts.chips || '.filter-chip'));
    var counter = opts.counter ? document.querySelector(opts.counter) : null;
    var active = {};
    function apply() {
      var q = input ? input.value.trim().toLowerCase() : '';
      var shown = 0;
      items.forEach(function (it) {
        var ok = !q || (it.getAttribute('data-text') || it.textContent).toLowerCase().indexOf(q) !== -1;
        Object.keys(active).forEach(function (k) {
          if (!ok) return;
          var vals = (it.getAttribute('data-' + k) || '').split(' ');
          if (active[k] && vals.indexOf(active[k]) === -1) ok = false;
        });
        it.hidden = !ok;
        if (ok) shown++;
      });
      if (counter) counter.textContent = shown + ' shown';
      if (opts.onApply) opts.onApply(shown);
    }
    if (input) input.addEventListener('input', apply);
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        var k = c.getAttribute('data-filter');
        var v = c.getAttribute('data-value');
        var group = chips.filter(function (x) {
          return x.getAttribute('data-filter') === k;
        });
        var wasOn = c.getAttribute('aria-pressed') === 'true';
        group.forEach(function (x) {
          x.setAttribute('aria-pressed', 'false');
        });
        if (!wasOn && v) {
          c.setAttribute('aria-pressed', 'true');
          active[k] = v;
        } else {
          active[k] = '';
        }
        apply();
      });
    });
    apply();
  };
})();
