/*
 * Announcements: the shared rules.
 *
 * One file, used in three places, so they can never disagree:
 *   1. the website build (build.js), which turns content/announcements/*.md into pages;
 *   2. the Pastor's editor in the browser (/editor/), whose preview is drawn by this same code,
 *      so what he sees before publishing is exactly what visitors will see;
 *   3. the editor's server (api/, on AWS Lambda), which checks everything again before saving it.
 *
 * Plain JavaScript with no dependencies, so it runs in Node and in the browser
 * (where it is available as window.GoshenAnnouncements).
 *
 * The message the Pastor types is PLAIN TEXT, not HTML or markdown: what he types is what shows.
 * A blank line starts a new paragraph. Like WhatsApp, *stars* make words bold, _underscores_ make
 * them italic and ~tildes~ strike them through. Web addresses, emails and Nigerian phone numbers
 * become tappable links. Everything else is shown exactly as typed (and made safe first).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GoshenAnnouncements = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var LIMITS = {
    titleMax: 100,      // letters in the heading
    titleAdvice: 60,    // longer headings wrap onto many lines on a phone
    messageMax: 5000,   // letters in the message
    photosMax: 8,       // photos in one announcement
    altMax: 200,        // letters in a photo description
    showMaxDays: 730,   // "show until" can be at most two years ahead
    foldAt: 420,        // letters shown in lists before the rest folds behind "Read more"
    newDays: 3,         // an announcement is labelled "New" for this many days
    homeItems: 3        // announcements shown on the home page
  };

  /* ───────────────────────── Safe text ───────────────────────── */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Remove half-characters (lone surrogates) that some pasted text contains. */
  function wellFormed(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xDC00 && d <= 0xDFFF) { out += s[i] + s[i + 1]; i++; }
      } else if (!(c >= 0xDC00 && c <= 0xDFFF)) {
        out += s[i];
      }
    }
    return out;
  }

  /**
   * Tidy text typed or pasted on a phone: unify line endings, remove invisible control
   * characters (including ones that can reverse text direction), and odd spaces.
   */
  function cleanText(value, multiline) {
    var s = wellFormed(String(value === null || value === undefined ? '' : value));
    if (s.normalize) s = s.normalize('NFC');
    s = s.replace(/\r\n?/g, '\n').replace(/[\u2028\u2029]/g, '\n').replace(/\t/g, ' ')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
      .replace(/[\u200B\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/g, '')
      .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ');
    if (!multiline) return s.replace(/\s+/g, ' ').trim();
    s = s.split('\n').map(function (line) { return line.replace(/ {2,}/g, ' ').trim(); }).join('\n');
    return s.replace(/\n{3,}/g, '\n\n').trim();
  }
  function cleanTitle(value) { return cleanText(value, false); }
  function cleanMessage(value) { return cleanText(value, true); }

  /** Length in letters as a person counts them (an emoji is one, not two). */
  function letters(s) { return Array.from ? Array.from(s).length : s.length; }

  /* ───────────────────────── Message formatting ───────────────────────── */

  var PH = '\u0000'; // placeholder marker: cleanText removes \u0000 from typed text, so it can't clash

  var LINK_RE = new RegExp([
    '((?:https?:\\/\\/|www\\.)[^\\s<>"]+)',                                                  // 1 web address
    '([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,})',                // 2 email
    '((?:\\+?234|0)[ -]?[789][01]\\d(?:[ -]?\\d){7})',                                      // 3 Nigerian mobile
    '((?:[A-Za-z0-9-]+\\.)+(?:com\\.ng|org\\.ng|gov\\.ng|edu\\.ng|com|org|net|ng|church|info|uk|tv)' +
      '(?![A-Za-z0-9-])(?:\\/[^\\s<>"]*)?)'                                                  // 4 bare domain
  ].join('|'), 'g');

  /** Trailing full stops, commas and unmatched brackets belong to the sentence, not the link. */
  function trimLink(m) {
    var trail = '';
    for (;;) {
      var last = m.charAt(m.length - 1);
      if (/[.,;:!?'"*_~]/.test(last)) { trail = last + trail; m = m.slice(0, -1); continue; }
      if (last === ')' && (m.split('(').length - 1) < (m.split(')').length - 1)) { trail = last + trail; m = m.slice(0, -1); continue; }
      if (last === ']' && m.indexOf('[') === -1) { trail = last + trail; m = m.slice(0, -1); continue; }
      return { link: m, trail: trail };
    }
  }

  function linkHtml(href, label, external) {
    return '<a href="' + escapeHtml(href) + '"' + (external ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + escapeHtml(label) + '</a>';
  }

  /** *bold*, _italic_ and ~struck~ as in WhatsApp, applied to already-escaped text. */
  function emphasis(s) {
    var pre = '(^|[\\s>(\\[{"\'\u201C\u2018.,;:!?/-])';
    var post = '(?=$|[\\s<)\\]}"\'\u201D\u2019.,;:!?&/-])';
    return s
      .replace(new RegExp(pre + '\\*(?=[^\\s*])([^*\\n]*?[^\\s*])\\*' + post, 'g'), '$1<strong>$2</strong>')
      .replace(new RegExp(pre + '_(?=[^\\s_])([^_\\n]*?[^\\s_])_' + post, 'g'), '$1<em>$2</em>')
      .replace(new RegExp(pre + '~(?=[^\\s~])([^~\\n]*?[^\\s~])~' + post, 'g'), '$1<del>$2</del>');
  }

  /** One line of the message → safe HTML with links and emphasis. */
  function inline(line) {
    var links = [];
    var text = line.replace(LINK_RE, function (m, url, email, phone, domain, offset, str) {
      if (phone) {
        var before = str.charAt(offset - 1);
        var after = str.charAt(offset + m.length);
        var digits = m.replace(/\D/g, '');
        var ok = (digits.length === 11 && digits.charAt(0) === '0') || (digits.length === 13 && digits.slice(0, 3) === '234');
        if (!ok || /[\d+]/.test(before) || /\d/.test(after)) return m;
        links.push(linkHtml('tel:+234' + digits.slice(-10), m, false));
        return PH + (links.length - 1) + PH;
      }
      if (email) {
        links.push(linkHtml('mailto:' + email, email, false));
        return PH + (links.length - 1) + PH;
      }
      var t = trimLink(m);
      var site = t.link.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
      if (!/^[A-Za-z0-9]/.test(site) || (domain && /^[.-]/.test(t.link))) return m; // 'http://' alone is not a link
      var href = /^https?:\/\//i.test(t.link) ? t.link : 'https://' + t.link;
      links.push(linkHtml(href, t.link, true));
      return PH + (links.length - 1) + PH + t.trail;
    });
    return emphasis(escapeHtml(text)).replace(/\u0000(\d+)\u0000/g, function (_, i) { return links[Number(i)]; });
  }

  /** The whole message → paragraphs of safe HTML. */
  function formatMessage(value) {
    var clean = cleanMessage(value);
    if (!clean) return '';
    return clean.split(/\n{2,}/).map(function (p) {
      return '<p>' + p.split('\n').map(inline).join('<br>') + '</p>';
    }).join('\n');
  }

  /** The message without WhatsApp markers, on one line (for link previews and short summaries). */
  function plainText(value) {
    return cleanMessage(value)
      .replace(/(^|[^A-Za-z0-9])([*_~])(?=[^\s*_~])([^*_~\n]*?[^\s*_~])\2(?=$|[^A-Za-z0-9])/g, '$1$3')
      .replace(/\s+/g, ' ').trim();
  }

  /** A short summary: whole words, ending in "…" if it was cut. */
  function excerpt(value, max) {
    var t = plainText(value);
    if (letters(t) <= max) return t;
    var cut = Array.from ? Array.from(t).slice(0, max).join('') : t.slice(0, max);
    var space = cut.lastIndexOf(' ');
    if (space > max * 0.6) cut = cut.slice(0, space);
    return cut.replace(/[\s,.;:!?(\-]+$/, '') + '\u2026';
  }

  /**
   * For lists: split a long message into what's always shown and what folds behind "Read more".
   * Cuts at a paragraph if possible, otherwise at a line break or the end of a sentence.
   */
  function foldMessage(value, limit) {
    var paras = cleanMessage(value).split(/\n{2,}/).filter(Boolean);
    var lead = [];
    var used = 0;
    var i = 0;
    while (i < paras.length && (lead.length === 0 || used + paras[i].length <= limit)) {
      lead.push(paras[i]);
      used += paras[i].length;
      i++;
    }
    var rest = paras.slice(i);
    if (lead.length === 1 && lead[0].length > limit * 1.6) {
      var first = lead[0];
      var at = -1;
      var lo = Math.floor(limit * 0.5);
      var hi = Math.floor(limit * 1.25);
      var nl = first.lastIndexOf('\n', hi);
      if (nl >= lo) at = nl + 1;
      if (at < 0) {
        var re = /[.!?]["'\u201D\u2019)]?\s/g;
        var m;
        while ((m = re.exec(first)) && m.index < hi) if (m.index >= lo) at = m.index + m[0].length;
      }
      if (at < 0) { var sp = first.lastIndexOf(' ', limit); if (sp >= lo) at = sp + 1; }
      if (at > 0) {
        rest.unshift(first.slice(at).trim());
        lead = [first.slice(0, at).trim()];
      }
    }
    var restText = rest.join('\n\n');
    if (restText.length < 120) return { lead: paras.join('\n\n'), more: '' };
    return { lead: lead.join('\n\n'), more: restText };
  }

  /* ───────────────────────── Names, dates and status ───────────────────────── */

  /** "Crossover Night: 31st Dec!" → "crossover-night-31st-dec". Yoruba marks are dropped (ọ → o). */
  function slugify(title) {
    var s = String(title || '');
    if (s.normalize) s = s.normalize('NFD');
    s = s.replace(/[\u0300-\u036F]/g, '').toLowerCase().replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (s.length > 50) {
      s = s.slice(0, 50);
      var cut = s.lastIndexOf('-');
      if (cut > 20) s = s.slice(0, cut);
      s = s.replace(/-+$/, '');
    }
    return s || 'announcement';
  }

  var ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  function isValidId(id) { return typeof id === 'string' && id.length <= 90 && ID_RE.test(id); }

  /** Where a photo is kept, inside content/images. The name carries part of its fingerprint. */
  function photoFile(id, sha) { return 'announcements/' + id + '-' + String(sha).slice(0, 8) + '.jpg'; }

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function isValidDate(value) {
    if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
    var p = value.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }

  /** Today in Lagos (West Africa Time is UTC+1 all year: Nigeria has no summer time). */
  function todayInLagos(now) {
    var t = (now instanceof Date ? now : new Date()).getTime();
    return new Date(t + 3600000).toISOString().slice(0, 10);
  }

  function addDays(date, n) {
    var p = date.split('-').map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }

  function daysBetween(a, b) {
    var pa = a.split('-').map(Number);
    var pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /** "2026-12-20" → "Sunday 20 December 2026" */
  function formatLong(date) {
    var p = date.split('-').map(Number);
    var weekday = DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()];
    return weekday + ' ' + p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0];
  }

  /** "2026-12-20" → "20 December" (with the year if it isn't this year). */
  function formatShort(date, today) {
    var p = date.split('-').map(Number);
    var s = p[2] + ' ' + MONTHS[p[1] - 1];
    return today && today.slice(0, 4) === date.slice(0, 4) ? s : s + ' ' + p[0];
  }

  /**
   * hidden    = taken off the website
   * scheduled = posted date is still in the future (only when David sets it by hand)
   * finished  = its "show until" date has passed: it moves to "Earlier announcements"
   * current   = on the website now
   */
  function statusOf(a, today) {
    if (a.hidden) return 'hidden';
    if (a.posted && a.posted > today) return 'scheduled';
    if (a.showUntil && a.showUntil < today) return 'finished';
    return 'current';
  }

  function isNew(a, today) {
    var age = daysBetween(a.posted, today);
    return age >= 0 && age < LIMITS.newDays;
  }

  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  /** On the website: "keep at the top" first, then newest first. */
  function sortCurrent(list) {
    return list.slice().sort(function (a, b) {
      return ((b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)) || cmp(b.posted, a.posted) || cmp(b.id, a.id);
    });
  }

  /** Earlier announcements: the most recently finished first. */
  function sortFinished(list) {
    return list.slice().sort(function (a, b) {
      return cmp(b.showUntil || '', a.showUntil || '') || cmp(b.posted, a.posted) || cmp(b.id, a.id);
    });
  }

  /* ───────────────────────── Checking ───────────────────────── */

  /**
   * Checks an announcement as typed in the editor (also run again by the server).
   * Returns the tidied values and a list of problems in plain English.
   * opts.today (required); opts.allowPastShowUntil: true when editing one whose date has already passed.
   */
  function checkInput(input, opts) {
    var today = opts.today;
    var problems = [];
    var title = cleanTitle(input && input.title);
    var message = cleanMessage(input && input.message);
    var photos = input && Array.isArray(input.photos) ? input.photos : [];
    if (!title) problems.push({ field: 'title', message: 'Please write a short heading for the announcement.' });
    else if (letters(title) > LIMITS.titleMax) problems.push({ field: 'title', message: 'The heading is too long. Please keep it under ' + LIMITS.titleMax + ' letters (it has ' + letters(title) + ').' });
    if (letters(message) > LIMITS.messageMax) problems.push({ field: 'message', message: 'The message is too long for one announcement (' + letters(message) + ' letters). Please keep it under ' + LIMITS.messageMax + '.' });
    if (!message && photos.length === 0) problems.push({ field: 'message', message: 'Please write a message, or add a photo.' });
    if (photos.length > LIMITS.photosMax) problems.push({ field: 'photos', message: 'Please use no more than ' + LIMITS.photosMax + ' photos in one announcement.' });
    var showUntil = input && input.showUntil !== undefined && input.showUntil !== null && input.showUntil !== '' ? String(input.showUntil) : null;
    if (showUntil !== null) {
      if (!isValidDate(showUntil)) problems.push({ field: 'showUntil', message: 'Please choose the date again: that one isn\'t a real date.' });
      else if (showUntil < today && !opts.allowPastShowUntil) problems.push({ field: 'showUntil', message: 'That date has already passed. Please choose today or a later date.' });
      else if (showUntil > addDays(today, LIMITS.showMaxDays)) problems.push({ field: 'showUntil', message: 'That date is too far ahead. Please choose a date within two years.' });
    }
    return {
      problems: problems,
      value: { title: title, message: message, showUntil: showUntil, pinned: !!(input && input.pinned === true), photos: photos }
    };
  }

  /**
   * Checks an announcement read from a content file (by the build and the server).
   * data = the front matter, message = the text below it. Returns a list of problems.
   */
  function checkStored(data, message) {
    var problems = [];
    var d = data || {};
    if (typeof d.title !== 'string' || !cleanTitle(d.title)) problems.push('"title" is missing');
    else if (letters(cleanTitle(d.title)) > LIMITS.titleMax) problems.push('"title" is longer than ' + LIMITS.titleMax + ' letters');
    if (!isValidDate(d.posted)) problems.push('"posted" must be a date in quotes, like "2026-12-20"');
    if (d.updated !== undefined && !isValidDate(d.updated)) problems.push('"updated" must be a date in quotes, like "2026-12-21"');
    if (d.showUntil !== undefined && d.showUntil !== null && d.showUntil !== '') {
      if (!isValidDate(d.showUntil)) problems.push('"showUntil" must be a date in quotes, like "2027-01-17" (or leave it out to show it until it is taken down)');
      else if (isValidDate(d.posted) && d.showUntil < d.posted) problems.push('"showUntil" is before "posted"');
    }
    ['pinned', 'hidden'].forEach(function (k) {
      if (d[k] !== undefined && typeof d[k] !== 'boolean') problems.push('"' + k + '" must be true or false');
    });
    var photos = d.photos === undefined || d.photos === null ? [] : d.photos;
    if (!Array.isArray(photos)) problems.push('"photos" must be a list');
    else {
      if (photos.length > LIMITS.photosMax) problems.push('has more than ' + LIMITS.photosMax + ' photos');
      photos.forEach(function (p, i) {
        if (!p || typeof p.file !== 'string' || !/^announcements\/[a-z0-9][a-z0-9-]*\.(jpe?g|png|webp)$/.test(p.file)) {
          problems.push('photo ' + (i + 1) + ': "file" must look like announcements/2026-12-20-name.jpg');
        }
        if (p && p.alt !== undefined && typeof p.alt !== 'string') problems.push('photo ' + (i + 1) + ': "alt" must be text');
      });
    }
    var text = cleanMessage(message);
    if (letters(text) > LIMITS.messageMax) problems.push('the message is longer than ' + LIMITS.messageMax + ' letters');
    if (!text && (!Array.isArray(photos) || photos.length === 0)) problems.push('has no message and no photos');
    return problems;
  }

  /**
   * Bank account numbers (10 digits, Nigeria's NUBAN format) in a message that are not the
   * church's own. The editor asks the Pastor to double-check these, and David's email flags them.
   */
  function otherAccountNumbers(message, official) {
    var found = [];
    var re = /(^|[^\d+])(\d{10})(?!\d)/g;
    var m;
    var text = cleanMessage(message).replace(/(\d)[ -](?=\d)/g, '$1'); // "2048 207 618" counts too
    while ((m = re.exec(text))) {
      if (m[2] !== String(official || '') && found.indexOf(m[2]) === -1 && !/^0[789][01]/.test(m[2])) found.push(m[2]);
    }
    return found;
  }

  /* ───────────────────────── Photo layout ───────────────────────── */

  // Tile shapes for photo grids (width x height). The closest to the photos' own shapes is used,
  // so as little as possible is trimmed off. Tapping a photo always shows the whole picture.
  var TILE_SHAPES = [[3, 4], [4, 5], [1, 1], [4, 3], [3, 2]];

  function ratioOf(p) { return p && p.width > 0 && p.height > 0 ? p.width / p.height : 1; }

  function nearestShape(r) {
    var best = TILE_SHAPES[0];
    TILE_SHAPES.forEach(function (s) {
      if (Math.abs(Math.log(r) - Math.log(s[0] / s[1])) < Math.abs(Math.log(r) - Math.log(best[0] / best[1]))) best = s;
    });
    return best;
  }

  /**
   * How a set of photos is laid out. Decided from the photos' shapes, never by hand:
   *   one   - the whole photo (a very tall one shows its top part, with "Tap to see the whole picture")
   *   two   - side by side
   *   three - the first one large, two side by side underneath
   *   four  - two by two
   *   many  - two by two, the last tile saying "+3" (all of them on the announcement's own page)
   */
  function albumLayout(photos) {
    var n = photos.length;
    if (!n) return null;
    var ratios = photos.map(ratioOf);
    if (n === 1) return { kind: 'one', tall: ratios[0] < 0.56, wide: ratios[0] > 2.4 };
    var grid = n === 3 ? ratios.slice(1) : ratios.slice(0, 4);
    var mean = Math.exp(grid.reduce(function (s, r) { return s + Math.log(r); }, 0) / grid.length);
    var shape = nearestShape(mean);
    var lead = n === 3 ? (ratios[0] < 0.8 ? 'tall' : ratios[0] > 2 ? 'wide' : 'natural') : null;
    return { kind: n === 2 ? 'two' : n === 3 ? 'three' : n === 4 ? 'four' : 'many', shape: shape[0] + 'x' + shape[1], lead: lead };
  }

  /**
   * The photos as HTML.
   * photos: [{ src, srcset, width, height, full, alt }]  (src/full are ready-made addresses)
   * opts.mode: 'compact' (lists: at most four tiles) or 'full' (the announcement's own page: all of them)
   * opts.moreHref: where the "+3" tile goes when JavaScript isn't running (the announcement's own page)
   */
  function renderAlbum(photos, opts) {
    var o = opts || {};
    var layout = albumLayout(photos);
    if (!layout) return '';
    var n = photos.length;
    var visible = o.mode === 'full' || n <= 4 ? n : 4;
    var cls = ['album', 'album--' + layout.kind];
    if (layout.shape) cls.push('album--' + layout.shape);
    if (layout.tall) cls.push('album--tall');
    if (layout.wide) cls.push('album--wide');
    if (layout.lead) cls.push('album--lead-' + layout.lead);
    if (o.mode === 'full' && n > 4) cls.push('album--all');
    var big = '(max-width: 820px) 92vw, 760px';
    var tile = '(max-width: 600px) 46vw, 380px';
    var items = photos.map(function (p, i) {
      var alt = p.alt || '';
      var hiddenItem = i >= visible;
      var more = i === visible - 1 && n > visible ? n - visible : 0;
      var img = '<img src="' + escapeHtml(p.src) + '"' +
        (p.srcset ? ' srcset="' + escapeHtml(p.srcset) + '" sizes="' + (n === 1 || (n === 3 && i === 0) ? big : tile) + '"' : '') +
        ' width="' + p.width + '" height="' + p.height + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async">';
      var href = more && o.moreHref ? o.moreHref : p.full;
      return '<a class="album__item' + (more ? ' album__item--more' : '') + '" href="' + escapeHtml(href) + '" data-zoom data-full="' + escapeHtml(p.full) +
        '" data-caption="' + escapeHtml(alt) + '"' + (hiddenItem ? ' hidden' : '') + '>' +
        (hiddenItem ? '<span class="sr">' + escapeHtml(alt || 'Photo') + '</span>' : img) +
        (more ? '<span class="album__more" aria-hidden="true">+' + more + '</span><span class="sr">, and ' + more + ' more photo' + (more === 1 ? '' : 's') + '</span>' : '') +
        (layout.tall ? '<span class="album__whole">Tap to see the whole picture</span>' : '') +
        '</a>';
    });
    return '<div class="' + cls.join(' ') + '" data-album>' + items.join('') + '</div>';
  }

  /* ───────────────────────── Announcement HTML ───────────────────────── */

  /**
   * One announcement, as shown on the Announcements page, on its own page, and in the editor's preview.
   * a: { id, title, message, posted, updated, showUntil, pinned, hidden, photos: [photo info as for renderAlbum] }
   * opts: { mode: 'list' | 'page', today, href (its own page), shareUrl (full web address), heading: 'h2' | 'h3' }
   */
  function renderAnnouncement(a, opts) {
    var o = opts || {};
    var status = statusOf(a, o.today);
    var tags = [];
    if (a.pinned && status === 'current') tags.push('<span class="ann__tag ann__tag--top">Important</span>');
    if (status === 'current' && isNew(a, o.today)) tags.push('<span class="ann__tag ann__tag--new" data-new-until="' + addDays(a.posted, LIMITS.newDays - 1) + '">New</span>');
    var updated = a.updated && a.updated > a.posted ? ' <span class="ann__updated">Updated ' + escapeHtml(formatShort(a.updated, a.posted)) + '</span>' : '';
    var meta = '<p class="ann__meta">' + tags.join('') + '<time datetime="' + a.posted + '">' + escapeHtml(formatLong(a.posted)) + '</time>' + updated + '</p>';
    var heading = o.heading || 'h3';
    var title = o.mode === 'page' ? '' : '<' + heading + ' class="ann__title">' +
      (o.href ? '<a href="' + escapeHtml(o.href) + '">' + escapeHtml(a.title) + '</a>' : escapeHtml(a.title)) + '</' + heading + '>';
    var fold = o.mode === 'page' ? { lead: a.message, more: '' } : foldMessage(a.message, LIMITS.foldAt);
    var text = fold.lead ? '<div class="ann__text">' + formatMessage(fold.lead) +
      (fold.more ? '<details class="ann__more"><summary><span>Read more</span></summary>' + formatMessage(fold.more) + '</details>' : '') +
      '</div>' : '';
    var photos = a.photos && a.photos.length ? renderAlbum(a.photos, { mode: o.mode === 'page' ? 'full' : 'compact', moreHref: o.href }) : '';
    var share = o.shareUrl ? '<div class="ann__share">' +
      '<a class="btn btn--whatsapp btn--sm" href="https://wa.me/?text=' + encodeURIComponent(a.title + ' ' + o.shareUrl) + '" target="_blank" rel="noopener noreferrer">' + (o.icons && o.icons.whatsapp || '') + '<span>Share on WhatsApp</span></a>' +
      '<button class="btn btn--ghost btn--sm" type="button" data-copy="' + escapeHtml(o.shareUrl) + '">' + (o.icons && o.icons.copy || '') + '<span>Copy link</span></button>' +
      '</div>' : '';
    var finished = status === 'finished' && o.mode === 'page'
      ? '<p class="ann__old">This announcement is from ' + escapeHtml(formatLong(a.posted)) + '. It may be out of date.</p>' : '';
    return '<article class="ann ann--' + status + (a.pinned ? ' ann--pinned' : '') + (o.mode === 'page' ? ' ann--page' : '') + '" id="' + escapeHtml(a.id) + '" data-until="' + escapeHtml(a.showUntil || '') + '" data-posted="' + escapeHtml(a.posted) + '">' +
      finished + '<header class="ann__head">' + meta + title + '</header>' + text + photos + share + '</article>';
  }

  /** A short line for the home page: small photo, date, title and the first words. */
  function renderHomeItem(a, opts) {
    var o = opts || {};
    var thumb = o.thumb
      ? '<img src="' + escapeHtml(o.thumb.src) + '"' + (o.thumb.srcset ? ' srcset="' + escapeHtml(o.thumb.srcset) + '" sizes="96px"' : '') +
        ' width="' + o.thumb.width + '" height="' + o.thumb.height + '" alt="" loading="lazy" decoding="async">'
      : (o.icons && o.icons.megaphone || '');
    var tags = (a.pinned ? '<span class="ann__tag ann__tag--top">Important</span>' : '') +
      (isNew(a, o.today) ? '<span class="ann__tag ann__tag--new" data-new-until="' + addDays(a.posted, LIMITS.newDays - 1) + '">New</span>' : '');
    var words = excerpt(a.message, 110);
    return '<li class="ann-item" data-until="' + escapeHtml(a.showUntil || '') + '" data-posted="' + escapeHtml(a.posted) + '">' +
      '<a class="ann-item__link" href="' + escapeHtml(o.href || '#') + '">' +
      '<span class="ann-item__thumb' + (o.thumb ? '' : ' ann-item__thumb--icon') + '">' + thumb + '</span>' +
      '<span class="ann-item__body"><span class="ann-item__meta">' + tags + '<time datetime="' + a.posted + '">' + escapeHtml(formatShort(a.posted, o.today)) + '</time></span>' +
      '<strong class="ann-item__title">' + escapeHtml(a.title) + '</strong>' +
      (words ? '<span class="ann-item__words">' + escapeHtml(words) + '</span>' : '') +
      '</span></a></li>';
  }

  return {
    LIMITS: LIMITS,
    escapeHtml: escapeHtml,
    cleanTitle: cleanTitle,
    cleanMessage: cleanMessage,
    letters: letters,
    formatMessage: formatMessage,
    plainText: plainText,
    excerpt: excerpt,
    foldMessage: foldMessage,
    slugify: slugify,
    isValidId: isValidId,
    photoFile: photoFile,
    isValidDate: isValidDate,
    todayInLagos: todayInLagos,
    addDays: addDays,
    daysBetween: daysBetween,
    formatLong: formatLong,
    formatShort: formatShort,
    statusOf: statusOf,
    isNew: isNew,
    sortCurrent: sortCurrent,
    sortFinished: sortFinished,
    checkInput: checkInput,
    checkStored: checkStored,
    otherAccountNumbers: otherAccountNumbers,
    albumLayout: albumLayout,
    renderAlbum: renderAlbum,
    renderAnnouncement: renderAnnouncement,
    renderHomeItem: renderHomeItem
  };
}));
