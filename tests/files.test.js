'use strict';
/**
 * Announcement files (api/files.js): what the editor's server writes must read back exactly the
 * same, both in the server and in the website build (which reads them with gray-matter).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const matter = require('gray-matter');
const yaml = require('js-yaml');
const files = require('../api/files');
const core = require('../src/lib/announcements-core');
const { contentVersion } = require('../src/lib/content');

const U = (...codes) => String.fromCodePoint(...codes);
const buildRead = (text) => matter(text, { engines: { yaml: (s) => yaml.load(s) } });   // as src/lib/content.js

const sample = {
  title: 'Thanksgiving service this Sunday', posted: '2026-12-13', showUntil: '2026-12-27', pinned: true,
  photos: [{ file: 'announcements/2026-12-13-thanksgiving-service-1a2b3c4d.jpg', alt: 'The choir' }],
  by: 'Pastor', ref: 'abcdefgh12', message: 'Come and give thanks.',
};

test('the file looks as described in content/announcements/README.md', () => {
  assert.equal(files.toFile(sample), [
    '---',
    'title: "Thanksgiving service this Sunday"',
    'posted: "2026-12-13"',
    'showUntil: "2026-12-27"',
    'pinned: true',
    'photos:',
    '  - file: "announcements/2026-12-13-thanksgiving-service-1a2b3c4d.jpg"',
    '    alt: "The choir"',
    'by: "Pastor"',
    'ref: "abcdefgh12"',
    '---',
    '',
    'Come and give thanks.',
    '',
  ].join('\n'));
  assert.equal(files.toFile({ title: 'Photos only', posted: '2026-12-13', photos: [{ file: 'announcements/x-1.jpg' }], message: '' }),
    '---\ntitle: "Photos only"\nposted: "2026-12-13"\nphotos:\n  - file: "announcements/x-1.jpg"\n---\n');
});

const TRICKY_TITLES = [
  'He said "Come": #1 - yes', 'yes', 'no', 'null', '~', '123', '0x1F', '1e3', '2026-12-13', '- starts with a dash',
  '[brackets]', '{braces}', '& anchor', '*alias', '!tag', '%percent', '@at', '`backtick`', '| pipe', '> more than',
  'back\\slash', "it's", '---', '...', `${U(0x1ECC)}d${U(0xFA)}n Tuntun ${U(0x1F64F)}`, `line${U(0x2028)}separator`, `next${U(0x85)}line`,
];

const TRICKY_MESSAGES = [
  'Plain message.',
  '---\nA line of dashes above\n---\nand below',
  '--- starts with dashes',
  'title: "not really front matter"\nposted: "1999-01-01"',
  '# Not a heading\n\n* not a list\n\n> not a quote',
  `<b>html</b> & ${U(0x1F64F)}\n\nSecond paragraph`,
  '...',
  '',
];

test('anything typed reads back exactly, in the server and in the website build', () => {
  for (const title of TRICKY_TITLES) {
    for (const message of TRICKY_MESSAGES) {
      const a = { ...sample, title, message, photos: message ? [] : sample.photos, pinned: false };
      const text = files.toFile(a);
      const { item, problems } = files.parseFile('2026-12-13-x', text);
      assert.deepEqual(problems, [], `${JSON.stringify(title)} / ${JSON.stringify(message)}`);
      assert.equal(item.title, core.cleanTitle(title));
      const raw = yaml.load(files.splitFile(text).front);
      assert.equal(raw.title, title, `title ${JSON.stringify(title)}`);
      assert.equal(item.message, message, `message ${JSON.stringify(message)}`);
      const built = buildRead(text);
      assert.deepEqual(built.data, raw, `the build reads the same details for ${JSON.stringify(title)}`);
      assert.equal(built.content.trim(), message, `the build reads the same message for ${JSON.stringify(message)}`);
    }
  }
});

test('files edited on Windows (CRLF line endings, a BOM) still read the same', () => {
  const text = files.toFile(sample);
  const windows = `\uFEFF${text.replace(/\n/g, '\r\n')}`;
  assert.deepEqual(files.parseFile('2026-12-13-x', windows), files.parseFile('2026-12-13-x', text));
  assert.equal(buildRead(windows).content.trim(), 'Come and give thanks.');
  assert.equal(files.versionOf(windows.slice(1)), files.versionOf(text));
});

test('the editor and the build give a file the same fingerprint', () => {
  for (const text of [files.toFile(sample), files.toFile(sample).replace(/\n/g, '\r\n'), 'x', '']) {
    assert.equal(files.versionOf(text), contentVersion(text));
  }
  assert.match(files.versionOf('x'), /^[0-9a-f]{12}$/);
});

test('git\'s own fingerprint for a file is worked out correctly', () => {
  for (const data of [Buffer.from('hello\n'), Buffer.from([0, 255, 1, 128, 10, 13]), Buffer.alloc(0), files.toFile(sample)]) {
    const r = spawnSync('git', ['hash-object', '--stdin'], { input: data });
    assert.equal(files.gitBlobSha(data), String(r.stdout).trim());
  }
});

test('YAML special characters are always escaped', () => {
  assert.equal(files.quote('a"b\\c'), '"a\\"b\\\\c"');
  assert.equal(files.quote(`a${U(0x2028)}b${U(0x2029)}c${U(0x85)}d`), '"a\\u2028b\\u2029c\\u0085d"');
  assert.equal(files.quote('tab\there'), '"tab\\there"');
});

test('files broken by hand are reported, not guessed at', () => {
  const p = (text, id = '2026-12-13-x') => files.parseFile(id, text);
  assert.equal(p('no front matter').item, null);
  assert.match(p('no front matter').problems[0], /must start with a --- line/);
  assert.equal(p('---\ntitle: "x"\nno closing line').item, null);
  assert.match(p('---\ntitle: "unclosed\n---\nx').problems[0], /could not be read/);
  assert.match(p('---\n- a list\n---\nx').problems[0], /not in the right form/);
  assert.match(p('---\ntitle: "x"\nposted: "2026-12-13"\npinned: yes\n---\nx').problems.join(), /"pinned" must be true or false/);
  assert.match(p(files.toFile(sample), 'Bad Name').problems.join(), /file name must be lowercase/);
  const unquoted = p('---\ntitle: x\nposted: 2026-12-13\n---\nHello');
  assert.deepEqual(unquoted.problems, [], 'an unquoted date is read as text, the same as the build');
  assert.equal(unquoted.item.posted, '2026-12-13');
});

test('unknown details in a file are ignored, and odd photo entries do not crash anything', () => {
  const { item, problems } = files.parseFile('2026-12-13-x', '---\ntitle: "x"\nposted: "2026-12-13"\ncolour: red\nphotos:\n  - null\n  - file: "announcements/a-1.jpg"\n    alt: 5\n---\nHi');
  assert.match(problems.join(), /"alt" must be text/);
  assert.deepEqual(item.photos, [{ file: 'announcements/a-1.jpg', alt: '5' }]);
});
