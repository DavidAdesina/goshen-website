/*
 * Goshen Bible Life: the website's behaviour.
 *
 * The site works without this file: every link, button and form still does
 * its job. This file adds the extras: the phone menu, the picture viewer,
 * copy buttons, the "next service" countdown, gentle animations, and moving
 * past events out of "Coming up".
 *
 * Each feature is started separately inside safe(), so a problem in one
 * never stops the others.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function safe(name, fn) {
    try { fn(); } catch (err) { if (window.console) console.warn('[goshen] ' + name + ' skipped:', err); }
  }
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  /* Today's date and time in Lagos (the church's time zone), whatever the visitor's own clock says. */
  function lagosNow() {
    var fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit',
      weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    var p = {};
    fmt.formatToParts(new Date()).forEach(function (part) { p[part.type] = part.value; });
    var days = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    return {
      date: p.year + '-' + p.month + '-' + p.day,
      day: days[p.weekday],
      minutes: Number(p.hour) * 60 + Number(p.minute)
    };
  }

  /* ── Phone menu ── */
  safe('menu', function () {
    var btn = $('[data-menu-btn]');
    var nav = $('#site-nav');
    if (!btn || !nav) return;
    btn.hidden = false;
    function setOpen(open) {
      root.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.querySelector('span').textContent = open ? 'Close' : 'Menu';
      if (open) { var first = nav.querySelector('a'); if (first) first.focus(); }
    }
    btn.addEventListener('click', function () { setOpen(!root.classList.contains('menu-open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('menu-open')) { setOpen(false); btn.focus(); }
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 1240) setOpen(false); });
  });

  /* ── Sections fade in as they scroll into view (only those not already on screen) ── */
  safe('reveal', function () {
    if (reducedMotion || !('IntersectionObserver' in window)) return;
    var items = $all('[data-reveal]').filter(function (el) { return el.getBoundingClientRect().top > window.innerHeight; });
    if (!items.length) return;
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('reveal-in');
        entry.target.classList.remove('reveal-wait');
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { el.classList.add('reveal-wait'); revealObserver.observe(el); });
    // Safety net: never leave anything hidden (e.g. when jumping straight to a #link or printing).
    window.addEventListener('hashchange', function () { items.forEach(function (el) { el.classList.add('reveal-in'); }); });
    window.addEventListener('beforeprint', function () { items.forEach(function (el) { el.classList.add('reveal-in'); }); });
  });

  /* ── Scene: pause animation off screen, gentle depth on scroll, load the light effects ── */
  safe('scene', function () {
    var hero = $('.hero');
    if (!hero) return;
    if ('IntersectionObserver' in window) {
      var sceneObserver = new IntersectionObserver(function (entries) {
        hero.classList.toggle('is-paused', !entries[0].isIntersecting);
      });
      sceneObserver.observe(hero);
    }
    if (reducedMotion) return;

    var layers = $all('.layer', hero);
    var wide = window.matchMedia('(min-width: 701px)');
    if (layers.length) {
      var ticking = false;
      var apply = function () {
        ticking = false;
        var y = wide.matches ? Math.min(window.scrollY, 900) : 0;
        layers.forEach(function (layer) {
          var depth = parseFloat(layer.getAttribute('data-depth')) || 0;
          layer.style.transform = 'translateY(' + (y * depth * 0.5).toFixed(1) + 'px)';
        });
      };
      window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(apply); } }, { passive: true });
    }

    var connection = navigator.connection || {};
    if ($('[data-fx]') && !connection.saveData) {
      var me = document.currentScript || $('script[src*="site.js"]');
      var s = document.createElement('script');
      s.src = me.src.replace(/site\.js(\?.*)?$/, 'effects.js$1'); // same version tag as site.js
      s.defer = true;
      document.head.appendChild(s);
    }
  });

  /* ── "Next service" countdown on the home page ── */
  safe('next-service', function () {
    var box = $('[data-next-service]');
    var cards = $all('.time-card[data-start]');
    if (!box || !cards.length) return;
    var ONGOING = 120; // treat a service as "on now" for its first 2 hours

    function update() {
      var now = lagosNow();
      var best = null;
      cards.forEach(function (card) {
        var start = card.getAttribute('data-start').split(':');
        if (start.length !== 2) return;
        var startMin = Number(start[0]) * 60 + Number(start[1]);
        var diff = (Number(card.getAttribute('data-day')) - now.day) * 1440 + startMin - now.minutes;
        if (diff < -ONGOING) diff += 7 * 1440;
        if (!best || diff < best.diff) best = { card: card, diff: diff };
      });
      cards.forEach(function (c) { c.classList.remove('is-next'); });
      if (!best) return;
      best.card.classList.add('is-next');
      var name = best.card.getAttribute('data-name');
      var text;
      if (best.diff <= 0) {
        text = '<b>On now:</b> ' + escapeText(name);
      } else {
        var d = Math.floor(best.diff / 1440), h = Math.floor((best.diff % 1440) / 60), m = best.diff % 60;
        var when = d > 0 ? d + (d === 1 ? ' day ' : ' days ') + h + ' hr' : (h > 0 ? h + ' hr ' + m + ' min' : m + ' min');
        text = '<b>Next:</b> ' + escapeText(name) + ' in ' + when;
      }
      box.innerHTML = text;
      box.hidden = false;
    }
    update();
    setInterval(update, 60000);
  });

  function escapeText(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /* ── Move events that have finished from "Coming up" to "Past programmes" ── */
  safe('events', function () {
    var upcoming = $('[data-upcoming]');
    var past = $('[data-past]');
    if (!upcoming || !past) return;
    var today = lagosNow().date;
    $all('.event[data-end]', upcoming).reverse().forEach(function (card) {
      var end = card.getAttribute('data-end');
      if (end && end < today) past.insertBefore(card, past.firstChild);
    });
    var empty = $('[data-empty]');
    if (empty) empty.hidden = upcoming.children.length > 0;
  });

  /* ── Announcements whose "show until" date has passed: take them off the lists by themselves ──
     (The site is also rebuilt every night, but this means an old notice never lingers in the meantime.) */
  safe('announcements', function () {
    var today = lagosNow().date;
    var earlier = $('[data-ann-earlier]');
    $all('[data-until]').forEach(function (el) {
      var until = el.getAttribute('data-until');
      if (!until || until >= today) return;
      if (el.classList.contains('ann') && el.closest('[data-ann-current]')) {
        var title = $('.ann__title', el);
        var time = $('time', el);
        if (earlier && title) {
          var li = document.createElement('li');
          var a = document.createElement('a');
          var strong = document.createElement('strong');
          var span = document.createElement('span');
          var link = $('a', title);
          a.href = link ? link.getAttribute('href') : '#' + el.id;
          strong.textContent = title.textContent;
          span.textContent = time ? time.textContent : '';
          a.appendChild(strong); a.appendChild(span); li.appendChild(a);
          earlier.insertBefore(li, earlier.firstChild);
        }
        el.parentNode.removeChild(el);
      } else if (el.classList.contains('ann')) {
        // On the announcement's own page: keep it, but say it may be out of date.
        if (!$('.ann__old', el)) {
          var note = document.createElement('p');
          note.className = 'ann__old';
          note.textContent = 'This announcement may be out of date.';
          el.insertBefore(note, el.firstChild);
        }
      } else {
        el.hidden = true; // the home page list and the banner link
      }
    });
    $all('[data-new-until]').forEach(function (tag) {
      if (tag.getAttribute('data-new-until') >= today) return;
      var old = tag.getAttribute('data-old-text');
      if (old) tag.textContent = old; else tag.parentNode.removeChild(tag);
    });
    var list = $('[data-ann-list]');
    if (list && !$all('.ann-item', list).some(function (li) { return !li.hidden; })) $('[data-ann-band]').hidden = true;
    var current = $('[data-ann-current]');
    var empty = $('[data-ann-empty]');
    if (current && empty) empty.hidden = $all('.ann', current).length > 0;
    var earlierBand = $('[data-ann-earlier-band]');
    if (earlierBand && earlier && earlier.children.length) earlierBand.hidden = false;
  });

  /* ── Picture viewer: tap a flyer to see it full size; swipe between an announcement's photos ── */
  safe('viewer', function () {
    var dialog = $('[data-viewer]');
    if (!dialog || typeof dialog.showModal !== 'function') return; // old browsers just open the picture
    var img = $('[data-viewer-img]', dialog);
    var caption = $('[data-viewer-caption]', dialog);
    var nav = $('[data-viewer-nav]', dialog);
    var count = $('[data-viewer-count]', dialog);
    var lastLink = null;
    var items = [];
    var index = 0;
    function show(i) {
      index = (i + items.length) % items.length;
      var link = items[index];
      img.src = link.getAttribute('data-full') || link.getAttribute('href');
      img.alt = link.getAttribute('data-caption') || '';
      caption.textContent = link.getAttribute('data-caption') || '';
      if (nav) {
        nav.hidden = items.length < 2;
        count.textContent = (index + 1) + ' of ' + items.length;
      }
    }
    document.addEventListener('click', function (e) {
      var link = e.target.closest('[data-zoom]');
      if (!link) return;
      e.preventDefault();
      lastLink = link;
      var album = link.closest('[data-album]');
      items = album ? $all('[data-zoom]', album) : [link];
      show(items.indexOf(link));
      dialog.showModal();
    });
    function close() { dialog.close(); }
    $('[data-viewer-close]', dialog).addEventListener('click', close);
    if (nav) {
      $('[data-viewer-prev]', nav).addEventListener('click', function () { show(index - 1); });
      $('[data-viewer-next]', nav).addEventListener('click', function () { show(index + 1); });
    }
    dialog.addEventListener('keydown', function (e) {
      if (items.length < 2) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
    });
    var startX = null;
    img.addEventListener('pointerdown', function (e) { startX = e.clientX; });
    img.addEventListener('pointerup', function (e) {
      if (startX === null || items.length < 2) return;
      var dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1));
    });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });
    dialog.addEventListener('close', function () { img.removeAttribute('src'); if (lastLink) lastLink.focus(); });
  });

  /* ── Copy buttons (bank account number, page link) ── */
  function copyText(text, button) {
    var label = button.querySelector('span');
    var original = label ? label.textContent : '';
    function done(message) {
      if (label) label.textContent = message;
      button.classList.add('is-done');
      setTimeout(function () { if (label) label.textContent = original; button.classList.remove('is-done'); }, 2200);
    }
    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.className = 'sr';
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(area);
      done(ok ? 'Copied' : 'Press and hold to copy');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done('Copied'); }, fallback);
    } else {
      fallback();
    }
  }
  safe('copy', function () {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-copy], [data-copy-url]');
      if (!btn) return;
      copyText(btn.hasAttribute('data-copy-url') ? window.location.href.split('#')[0] : btn.getAttribute('data-copy'), btn);
    });
  });

  /* ── Share on WhatsApp: use this page's real address ── */
  safe('share', function () {
    if (!/^https?:/.test(window.location.protocol)) return;
    $all('[data-share]').forEach(function (bar) {
      var link = $('[data-share-wa]', bar);
      var text = (bar.getAttribute('data-title') || document.title) + ' ' + window.location.href.split('#')[0];
      if (link) link.href = 'https://wa.me/?text=' + encodeURIComponent(text);
    });
  });

  /* ── Prayer request: build the WhatsApp message as the visitor types ── */
  safe('prayer-form', function () {
    var form = $('[data-prayer-form]');
    if (!form) return;
    var number = form.getAttribute('data-number');
    var send = $('[data-prayer-send]', form);
    var request = $('#pr-request', form);
    var nameField = $('#pr-name', form);
    var error = $('#pr-error', form);

    function message() {
      var contact = $('input[name="contact"]:checked', form);
      var lines = ['Prayer request (from the website)'];
      if (nameField.value.trim()) lines.push('Name: ' + nameField.value.trim());
      lines.push('', request.value.trim(), '', 'Contact me: ' + (contact ? contact.value : 'Yes'));
      return lines.join('\n');
    }
    function update() {
      send.href = 'https://wa.me/' + number + '?text=' + encodeURIComponent(message());
      if (request.value.trim()) { error.hidden = true; request.classList.remove('is-invalid'); request.removeAttribute('aria-invalid'); }
    }
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', function (e) { e.preventDefault(); send.click(); });
    send.addEventListener('click', function (e) {
      if (!request.value.trim()) {
        e.preventDefault();
        error.hidden = false;
        request.classList.add('is-invalid');
        request.setAttribute('aria-invalid', 'true');
        request.focus();
      }
    });
    update();
  });
})();
