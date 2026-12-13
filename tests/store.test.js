'use strict';
/**
 * The editor's small notebook (who may post, setup links, photos waiting to be used). The live
 * site keeps it in DynamoDB (api/store-dynamo.js); the demo and tests keep it in memory
 * (api/store-memory.js). Both must behave the same, so the same checks run on both.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryStore } = require('../api/store-memory');
const { createDynamoStore, marshall, unmarshall } = require('../api/store-dynamo');
const { fakeDynamo, evaluate } = require('./fake-aws');

const START = Date.parse('2026-12-13T09:00:00Z');
const sec = (ms) => Math.floor(ms / 1000);

const kinds = {
  memory: (now) => createMemoryStore({ now }),
  dynamo: (now) => { const { sdk, client } = fakeDynamo(); return createDynamoStore({ table: 'editor', client, sdk, now }); },
};

for (const [kind, make] of Object.entries(kinds)) {
  test(`${kind}: saving, reading and removing`, async () => {
    let now = START;
    const s = make(() => now);
    assert.equal(await s.get('key#nobody'), null);
    assert.equal(await s.put({ pk: 'key#a', name: 'Pastor', role: 'poster', count: 3, admin: false }), true);
    assert.deepEqual(await s.get('key#a'), { pk: 'key#a', name: 'Pastor', role: 'poster', count: 3, admin: false });
    assert.deepEqual(await s.remove('key#a'), { pk: 'key#a', name: 'Pastor', role: 'poster', count: 3, admin: false });
    assert.equal(await s.get('key#a'), null);
    assert.equal(await s.remove('key#a'), null);
  });

  test(`${kind}: "only if new" protects against two saves at once`, async () => {
    let now = START;
    const s = make(() => now);
    assert.equal(await s.put({ pk: 'lock#r1', ttl: sec(now) + 120 }, { onlyIfNew: true }), true);
    assert.equal(await s.put({ pk: 'lock#r1', ttl: sec(now) + 120 }, { onlyIfNew: true }), false);
    now += 121e3;
    assert.equal(await s.put({ pk: 'lock#r1', ttl: sec(now) + 120 }, { onlyIfNew: true }), true, 'an old lock left behind does not block for ever');
  });

  test(`${kind}: items past their time count as gone (DynamoDB deletes them only later)`, async () => {
    let now = START;
    const s = make(() => now);
    await s.put({ pk: 'invite#x', name: 'Secretary', ttl: sec(now) + 60 });
    await s.put({ pk: 'invite#y', name: 'Choir', ttl: sec(now) + 600 });
    await s.put({ pk: 'key#z', name: 'Pastor' });
    assert.equal((await s.list('invite#')).length, 2);
    now += 61e3;
    assert.equal(await s.get('invite#x'), null);
    assert.deepEqual((await s.list('invite#')).map((i) => i.name), ['Choir']);
    assert.equal(await s.update('invite#x', { usedBy: 'k' }), false);
    assert.equal(await s.remove('invite#x'), null);
    assert.deepEqual((await s.list('key#')).map((i) => i.name), ['Pastor']);
  });

  test(`${kind}: changing an item only if it is still as expected`, async () => {
    const s = make(() => START);
    assert.equal(await s.update('invite#none', { usedBy: 'a' }), false, 'nothing to change');
    await s.put({ pk: 'invite#c', name: 'Secretary' });
    assert.equal(await s.update('invite#c', { usedBy: 'a', usedAt: 'today' }, { onlyIf: { usedBy: undefined } }), true);
    assert.equal(await s.update('invite#c', { usedBy: 'b' }, { onlyIf: { usedBy: undefined } }), false, 'a setup link is claimed once');
    assert.equal((await s.get('invite#c')).usedBy, 'a');
    assert.equal(await s.update('invite#c', { name: 'Church secretary' }, { onlyIf: { usedBy: 'a' } }), true);
    assert.equal((await s.get('invite#c')).name, 'Church secretary');
  });

  test(`${kind}: listing by kind, across many items`, async () => {
    const s = make(() => START);
    for (let i = 0; i < 7; i++) await s.put({ pk: `key#${i}`, n: i });
    for (let i = 0; i < 4; i++) await s.put({ pk: `photo#${i}`, n: i });
    assert.deepEqual((await s.list('key#')).map((i) => i.n).sort(), [0, 1, 2, 3, 4, 5, 6]);
    assert.equal((await s.list('photo#')).length, 4);
    assert.deepEqual(await s.list('nothing#'), []);
  });

  test(`${kind}: what is read back is a copy, not the saved item itself`, async () => {
    const s = make(() => START);
    await s.put({ pk: 'key#c', name: 'Pastor' });
    const a = await s.get('key#c');
    a.name = 'Changed';
    assert.equal((await s.get('key#c')).name, 'Pastor');
  });
}

test('DynamoDB values are converted both ways', () => {
  const item = { pk: 'key#1', name: 'Pastor', n: 5, yes: true, none: null, skipped: undefined };
  assert.deepEqual(marshall(item), { pk: { S: 'key#1' }, name: { S: 'Pastor' }, n: { N: '5' }, yes: { BOOL: true }, none: { NULL: true } });
  assert.deepEqual(unmarshall(marshall(item)), { pk: 'key#1', name: 'Pastor', n: 5, yes: true, none: null });
  assert.equal(unmarshall(undefined), null);
});

test('DynamoDB errors other than "condition failed" are not hidden', async () => {
  const { sdk } = fakeDynamo();
  const client = { async send() { const e = new Error('Throughput exceeded'); e.name = 'ProvisionedThroughputExceededException'; throw e; } };
  const s = createDynamoStore({ table: 'editor', client, sdk });
  await assert.rejects(s.put({ pk: 'x' }, { onlyIfNew: true }), /Throughput/);
  await assert.rejects(s.update('x', { a: 1 }), /Throughput/);
});

test('the stand-in DynamoDB reads conditions correctly', () => {
  const item = { pk: { S: 'lock#1' }, ttl: { N: '100' } };
  const names = { '#ttl': 'ttl' };
  const expr = 'attribute_not_exists(pk) OR (attribute_exists(#ttl) AND #ttl <= :now)';
  assert.equal(evaluate(expr, undefined, names, { ':now': { N: '50' } }), true);
  assert.equal(evaluate(expr, item, names, { ':now': { N: '50' } }), false);
  assert.equal(evaluate(expr, item, names, { ':now': { N: '100' } }), true);
  assert.equal(evaluate('begins_with(pk, :p)', item, {}, { ':p': { S: 'lock#' } }), true);
});
