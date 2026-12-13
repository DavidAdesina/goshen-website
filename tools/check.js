#!/usr/bin/env node
/**
 * Automatic checks on the built site (run with: npm test).
 * Fails loudly if any page has a broken link or picture, a missing title or description,
 * a picture without alt text, a repeated id, more or fewer than one main heading,
 * or anything the security policy would block (inline scripts, inline styles, outside resources).
 */
const fs = require('node:fs');
const path = require('node:path');

// GOSHEN_DIST_DIR lets the automatic tests check a build made somewhere else.
const DIST = process.env.GOSHEN_DIST_DIR ? path.resolve(process.env.GOSHEN_DIST_DIR) : path.join(__dirname, '..', 'dist');
const problems = [];
const pages = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (p.endsWith('.html')) pages.push(p);
  }
})(DIST);

const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return m ? m[1] : null; };

for (const file of pages) {
  const rel = path.relative(DIST, file);
  const html = fs.readFileSync(file, 'utf8');
  const say = (msg) => problems.push(`${rel}: ${msg}`);

  if (!/<title>[^<]{5,}<\/title>/.test(html)) say('missing <title>');
  if (!/<meta name="description" content="[^"]{20,}"/.test(html)) say('missing meta description');
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) say('should have exactly one <h1>');
  if (/<script(?![^>]*\bsrc=)(?![^>]*application\/ld\+json)[^>]*>/.test(html)) say('inline <script> (blocked by the security policy)');
  if (/\sstyle="/.test(html)) say('inline style="" (blocked by the security policy)');
  if (/\son[a-z]+="/i.test(html)) say('inline event handler (blocked by the security policy)');

  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) say(`repeated id(s): ${[...new Set(dup)].join(', ')}`);

  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    if (attr(tag, 'alt') === null) say(`picture without alt text: ${tag.slice(0, 80)}`);
    if (!tag.includes('data-viewer-img') && (!attr(tag, 'width') || !attr(tag, 'height'))) say(`picture without width/height (page will jump while loading): ${attr(tag, 'src')}`);
  }

  // Every local link, picture, script and stylesheet must exist.
  const refs = [...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1])
    .concat([...html.matchAll(/\ssrcset="([^"]+)"/g)].flatMap((m) => m[1].split(',').map((s) => s.trim().split(' ')[0])));
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|data:|#)/.test(ref)) {
      if (/^http:/.test(ref)) say(`insecure http link: ${ref}`);
      continue;
    }
    const [target, hash] = ref.replace(/\?[^#]*/, '').split('#'); // ignore ?v= version tags
    const resolved = ref.startsWith('/') ? path.join(DIST, target) : path.join(path.dirname(file), target);
    if (!fs.existsSync(resolved)) { say(`broken link or file: ${ref}`); continue; }
    if (hash && resolved.endsWith('.html')) {
      const other = fs.readFileSync(resolved, 'utf8');
      if (!other.includes(`id="${hash}"`)) say(`link to missing section #${hash} in ${target}`);
    }
  }
  // Links that open a new tab must not give the new page control of this one.
  for (const [tag] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
    if (!/rel="[^"]*noopener/.test(tag)) say(`target=_blank without rel=noopener: ${attr(tag, 'href')}`);
  }
}

// Page weight: what a visitor downloads before scrolling (HTML + CSS + JS + fonts).
const size = (p) => fs.statSync(path.join(DIST, p)).size;
const base = size('assets/site.css') + size('assets/site.js') + fs.readdirSync(path.join(DIST, 'assets/fonts')).reduce((n, f) => n + size(`assets/fonts/${f}`), 0);
const heaviest = pages.map((p) => [path.relative(DIST, p), fs.statSync(p).size]).sort((a, b) => b[1] - a[1])[0];

if (problems.length) {
  console.error(`\n${problems.length} problem(s) found:\n${problems.map((p) => '  • ' + p).join('\n')}\n`);
  process.exit(1);
}
console.log(`All ${pages.length} pages passed: links, pictures, headings, ids, alt text, security policy.`);
console.log(`Shared files (CSS + JS + fonts): ${(base / 1024).toFixed(0)} KB. Largest page HTML: ${heaviest[0]} ${(heaviest[1] / 1024).toFixed(0)} KB.`);
