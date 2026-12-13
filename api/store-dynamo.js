'use strict';
/**
 * The editor's notebook in DynamoDB (one small table, see infra/editor.tf). Same behaviour as
 * store-memory.js. The AWS SDK comes with the Lambda Node.js runtime, so nothing is bundled.
 *
 * Items are flat: text, numbers and true/false only.
 */
function toAttr(v) {
  if (typeof v === 'string') return { S: v };
  if (typeof v === 'number') return { N: String(v) };
  if (typeof v === 'boolean') return { BOOL: v };
  if (v === null) return { NULL: true };
  return { S: JSON.stringify(v) };
}
function fromAttr(a) {
  if ('S' in a) return a.S;
  if ('N' in a) return Number(a.N);
  if ('BOOL' in a) return a.BOOL;
  return null;
}
const marshall = (item) => Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toAttr(v)]));
const unmarshall = (rec) => (rec ? Object.fromEntries(Object.entries(rec).map(([k, a]) => [k, fromAttr(a)])) : null);

/**
 * sdk: the @aws-sdk/client-dynamodb module (or a stand-in in tests); client: a DynamoDBClient.
 */
function createDynamoStore({ table, client, sdk, now = () => Date.now() }) {
  const { GetItemCommand, PutItemCommand, UpdateItemCommand, DeleteItemCommand, ScanCommand } = sdk;
  const nowSec = () => Math.floor(now() / 1000);
  const alive = (it) => it && !(it.ttl && it.ttl <= nowSec());
  const conditionFailed = (err) => err && (err.name === 'ConditionalCheckFailedException' || err.__type === 'ConditionalCheckFailedException');

  return {
    async get(pk) {
      const r = await client.send(new GetItemCommand({ TableName: table, Key: { pk: { S: pk } }, ConsistentRead: true }));
      const it = unmarshall(r.Item);
      return alive(it) ? it : null;
    },
    async put(item, { onlyIfNew = false } = {}) {
      try {
        await client.send(new PutItemCommand({
          TableName: table,
          Item: marshall(item),
          ...(onlyIfNew ? {
            ConditionExpression: 'attribute_not_exists(pk) OR (attribute_exists(#ttl) AND #ttl <= :now)',
            ExpressionAttributeNames: { '#ttl': 'ttl' },
            ExpressionAttributeValues: { ':now': { N: String(nowSec()) } },
          } : {}),
        }));
        return true;
      } catch (err) {
        if (onlyIfNew && conditionFailed(err)) return false;
        throw err;
      }
    },
    async update(pk, fields, { onlyIf } = {}) {
      // Like store-memory.js: an item past its time counts as gone, even before DynamoDB deletes it.
      const names = { '#ttl': 'ttl' };
      const values = { ':now': { N: String(nowSec()) } };
      const conds = ['attribute_exists(pk)', '(attribute_not_exists(#ttl) OR #ttl > :now)'];
      const sets = Object.keys(fields).map((k, i) => { names[`#f${i}`] = k; values[`:f${i}`] = toAttr(fields[k]); return `#f${i} = :f${i}`; });
      Object.entries(onlyIf || {}).forEach(([k, v], i) => {
        names[`#c${i}`] = k;
        if (v === undefined) conds.push(`attribute_not_exists(#c${i})`);
        else { values[`:c${i}`] = toAttr(v); conds.push(`#c${i} = :c${i}`); }
      });
      try {
        await client.send(new UpdateItemCommand({
          TableName: table, Key: { pk: { S: pk } }, UpdateExpression: `SET ${sets.join(', ')}`,
          ConditionExpression: conds.join(' AND '), ExpressionAttributeNames: names, ExpressionAttributeValues: values,
        }));
        return true;
      } catch (err) {
        if (conditionFailed(err)) return false;
        throw err;
      }
    },
    async remove(pk) {
      const r = await client.send(new DeleteItemCommand({ TableName: table, Key: { pk: { S: pk } }, ReturnValues: 'ALL_OLD' }));
      const it = unmarshall(r.Attributes);
      return alive(it) ? it : null;
    },
    async list(prefix) {
      const out = [];
      let start;
      do {
        const r = await client.send(new ScanCommand({
          TableName: table, ExclusiveStartKey: start, ConsistentRead: true,
          FilterExpression: 'begins_with(pk, :p)', ExpressionAttributeValues: { ':p': { S: prefix } },
        }));
        (r.Items || []).map(unmarshall).filter(alive).forEach((it) => out.push(it));
        start = r.LastEvaluatedKey;
      } while (start);
      return out;
    },
  };
}

module.exports = { createDynamoStore, marshall, unmarshall };
