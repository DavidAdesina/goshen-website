#!/usr/bin/env node
/**
 * Looking after the announcements editor from David's computer.
 *
 *   node tools/editor-admin.mjs invite "Pastor"            a setup link for a phone (works once, for 7 days)
 *   node tools/editor-admin.mjs invite "David" --admin     ...for a phone that may also add and remove people
 *   node tools/editor-admin.mjs people                     phones that can post, and unused setup links
 *   node tools/editor-admin.mjs remove <id>                stop a phone posting (or cancel a setup link)
 *   node tools/editor-admin.mjs help-number 4477...        the WhatsApp number on the editor's Help screen
 *   node tools/editor-admin.mjs github-key <app id> <installation id> <private-key.pem>
 *                                                          store the GitHub App's details (once)
 *   node tools/editor-admin.mjs check                      is everything set up and answering?
 *
 * Needs the AWS CLI signed in to the Goshen account (aws login --profile goshen) and Terraform
 * (for the names of the table and setting). It refuses to run against any other AWS account.
 * Usually people are added and removed in the editor itself (People), from David's phone; this is
 * for the very first phone, and for when no phone is at hand.
 */
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROFILE = 'goshen';
const ACCOUNT_ID = '481764314957';
const REGION = 'eu-west-2';
const SITE = 'https://goshenbiblelifeinternational.com';
const AWS = ['--profile', PROFILE, '--region', REGION, '--output', 'json'];

function stop(msg) { console.error(`\nSTOPPED: ${msg}`); process.exit(1); }

function run(cmd, args, { input, quiet = false } = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', input });
  if (r.error) stop(`Could not run "${cmd}": ${r.error.message}. Is it installed?`);
  if (r.status !== 0) {
    if (quiet) return null;
    stop(`"${cmd} ${args.slice(0, 2).join(' ')}" failed:\n${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout;
}

const aws = (...args) => { const out = run('aws', [...args, ...AWS]); return out && out.trim() ? JSON.parse(out) : {}; };
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const nowSec = () => Math.floor(Date.now() / 1000);

function attr(v) {
  if (typeof v === 'number') return { N: String(v) };
  if (typeof v === 'boolean') return { BOOL: v };
  return { S: String(v) };
}
const marshall = (item) => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, attr(v)]));
const plain = (rec) => Object.fromEntries(Object.entries(rec).map(([k, a]) => [k, 'S' in a ? a.S : 'N' in a ? Number(a.N) : 'BOOL' in a ? a.BOOL : null]));

let names = null;
function setUp() {
  const who = aws('sts', 'get-caller-identity');
  if (who.Account !== ACCOUNT_ID) stop(`The "${PROFILE}" profile is account ${who.Account}, not Goshen's ${ACCOUNT_ID}.`);
  const out = JSON.parse(run('terraform', [`-chdir=${path.join(ROOT, 'infra')}`, 'output', '-json']));
  names = { table: out.editor_table?.value, param: out.editor_github_app_parameter?.value };
  if (!names.table || !names.param) stop('The editor is not set up in AWS yet (no editor_table output). Run terraform apply in infra/ first.');
}

function scan(prefix) {
  const items = [];
  let start;
  do {
    const r = aws('dynamodb', 'scan', '--table-name', names.table, '--consistent-read',
      '--filter-expression', 'begins_with(pk, :p)', '--expression-attribute-values', JSON.stringify({ ':p': { S: prefix } }),
      ...(start ? ['--starting-token', start] : []));
    (r.Items || []).map(plain).filter((it) => !it.ttl || it.ttl > nowSec()).forEach((it) => items.push(it));
    start = r.NextToken;
  } while (start);
  return items;
}

const commands = {
  invite(args) {
    const name = args.filter((a) => !a.startsWith('--')).join(' ').replace(/\s+/g, ' ').trim();
    if (!name || name.length > 40) stop('Write who the link is for, up to 40 letters, e.g.: invite "Pastor"');
    const role = args.includes('--admin') ? 'admin' : 'poster';
    setUp();
    const code = randomBytes(24).toString('base64url');
    const ttl = nowSec() + 7 * 86400;
    aws('dynamodb', 'put-item', '--table-name', names.table, '--item', JSON.stringify(marshall({
      pk: `invite#${sha256(code)}`, id: randomBytes(6).toString('base64url'), name, role, by: 'David (computer)', created: new Date().toISOString(), ttl,
    })));
    const link = `${SITE}/editor#setup=${code}`;
    console.log(`\nSetup link for ${name} (${role === 'admin' ? 'can post and add people' : 'can post announcements'}).`);
    console.log(`It works once, on one phone, until ${new Date(ttl * 1000).toUTCString()}.\n`);
    console.log(link);
    console.log('\nA message you can paste into WhatsApp:\n');
    console.log(`Here is your link for posting announcements on the church website. Open it on your phone, in Chrome or Samsung Internet, and follow the steps. Please don't share it: it works once only.\n\n${link}\n`);
  },

  people() {
    setUp();
    const phones = scan('key#').sort((a, b) => String(a.added).localeCompare(String(b.added)));
    const links = scan('invite#').filter((i) => !i.usedBy);
    console.log(`\nPhones that can post (${phones.length}):`);
    phones.forEach((p) => console.log(`  ${p.id}  ${p.name}${p.role === 'admin' ? ' (can add people)' : ''}, ${p.device}, set up ${String(p.added).slice(0, 10)}, last used ${String(p.lastUsed).slice(0, 10)}`));
    console.log(`\nSetup links not used yet (${links.length}):`);
    links.forEach((i) => console.log(`  ${i.id}  ${i.name}, made ${String(i.created).slice(0, 10)}, works until ${new Date(i.ttl * 1000).toISOString().slice(0, 10)}`));
    console.log('\nTo stop a phone posting, or cancel a link: node tools/editor-admin.mjs remove <id>\n');
  },

  remove([id]) {
    if (!id) stop('Which one? Give the id shown by: node tools/editor-admin.mjs people');
    setUp();
    const found = [...scan('key#'), ...scan('invite#')].find((x) => x.id === id);
    if (!found) stop(`Nothing with id ${id}. See: node tools/editor-admin.mjs people`);
    aws('dynamodb', 'delete-item', '--table-name', names.table, '--key', JSON.stringify({ pk: { S: found.pk } }));
    console.log(found.pk.startsWith('key#') ? `\n${found.name}'s phone (${found.device}) can no longer post.\n` : `\nThe setup link for ${found.name} is cancelled.\n`);
  },

  'help-number'([number, ...rest]) {
    const digits = String(number || '').replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) stop('Give the WhatsApp number with its country code and no +, e.g. 2348031234567');
    setUp();
    const name = rest.join(' ').trim() || 'David';
    aws('dynamodb', 'put-item', '--table-name', names.table, '--item', JSON.stringify(marshall({ pk: 'config#help', name, whatsapp: digits })));
    console.log(`\nThe editor's Help screen now offers "WhatsApp ${name}" (${digits}).\n`);
  },

  'github-key'([appId, installationId, keyFile]) {
    if (!/^\d+$/.test(String(appId)) || !/^\d+$/.test(String(installationId)) || !keyFile) {
      stop('Usage: github-key <app id> <installation id> <private-key.pem>  (see infra/README.md, "The announcements editor")');
    }
    const privateKey = readFileSync(keyFile, 'utf8');
    if (!/-----BEGIN (RSA )?PRIVATE KEY-----/.test(privateKey)) stop(`${keyFile} is not a private key (.pem) file.`);
    setUp();
    // Passed in a private temporary file (deleted straight away), so the key never appears in the
    // list of running programs.
    const dir = mkdtempSync(path.join(os.tmpdir(), 'goshen-key-'));
    const file = path.join(dir, 'parameter.json');
    try {
      writeFileSync(file, JSON.stringify({ Name: names.param, Type: 'SecureString', Overwrite: true, Value: JSON.stringify({ appId, installationId, privateKey }) }), { mode: 0o600 });
      run('aws', ['ssm', 'put-parameter', '--cli-input-json', `file://${file}`, ...AWS]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    console.log('\nStored. The editor\'s server will use it from its next start (within a few minutes).');
    console.log(`You can now delete ${keyFile} from this computer (GitHub can make a new one if ever needed).\n`);
  },

  async check() {
    setUp();
    const param = aws('ssm', 'get-parameter', '--name', names.param, '--with-decryption');
    let app = null;
    try { app = JSON.parse(param.Parameter.Value); } catch { app = null; }
    console.log(`\nGitHub App details: ${app && app.privateKey ? `stored (app ${app.appId}, installation ${app.installationId})` : 'NOT SET YET (run github-key)'}`);
    const phones = scan('key#');
    console.log(`Phones that can post: ${phones.length}${phones.some((p) => p.role === 'admin') ? '' : ' (none can add people yet: invite one with --admin)'}`);
    const help = scan('config#help')[0];
    console.log(`Help number: ${help ? `${help.name} ${help.whatsapp}` : 'not set (run help-number)'}`);
    try {
      const res = await fetch(`${SITE}/api/editor/health`, { signal: AbortSignal.timeout(20000) });
      const body = await res.json().catch(() => null);
      console.log(`The editor's server: ${res.ok && body && body.ok ? `answering (today in Lagos is ${body.today})` : `NOT answering properly (${res.status})`}`);
    } catch (err) {
      console.log(`The editor's server: could not be reached (${err.message})`);
    }
    console.log('');
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!commands[cmd]) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 12).join('\n').replace(/^ ?\*\/?/gm, ''));
  process.exit(cmd ? 1 : 0);
}
await commands[cmd](args);
