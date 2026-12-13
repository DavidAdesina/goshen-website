'use strict';
/**
 * The editor's small notebook (who may post, setup links, photos waiting to be used),
 * kept in memory. Used by the automatic tests and the demo. The live site uses DynamoDB
 * (store-dynamo.js), which behaves the same way.
 *
 * Items: { pk: 'key#...' | 'invite#...' | 'photo#...' | 'lock#...' | 'config#...', ..., ttl?: seconds since 1970 }
 * An item whose ttl has passed counts as gone.
 */
function createMemoryStore({ now = () => Date.now() } = {}) {
  const items = new Map();
  const alive = (it) => it && !(it.ttl && it.ttl * 1000 <= now());
  const copy = (it) => (it ? JSON.parse(JSON.stringify(it)) : null);
  return {
    async get(pk) { const it = items.get(pk); return alive(it) ? copy(it) : null; },
    /** Save an item. onlyIfNew: refuse (return false) if a live item with this pk exists. */
    async put(item, { onlyIfNew = false } = {}) {
      if (onlyIfNew && alive(items.get(item.pk))) return false;
      items.set(item.pk, copy(item));
      return true;
    },
    /** Change some fields. onlyIf(item) must be true for the change to happen. */
    async update(pk, fields, { onlyIf } = {}) {
      const it = items.get(pk);
      if (!alive(it)) return false;
      if (onlyIf && !Object.entries(onlyIf).every(([k, v]) => (v === undefined ? it[k] === undefined : it[k] === v))) return false;
      Object.assign(it, copy(fields));
      return true;
    },
    async remove(pk) { const it = items.get(pk); items.delete(pk); return alive(it) ? copy(it) : null; },
    async list(prefix) { return [...items.values()].filter((it) => it.pk.startsWith(prefix) && alive(it)).map(copy); },
    _dump() { return [...items.values()].map(copy); },
    _clear() { items.clear(); },
  };
}

module.exports = { createMemoryStore };
