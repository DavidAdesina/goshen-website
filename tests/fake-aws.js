'use strict';
/**
 * Stand-ins for the parts of the AWS SDK the editor's server uses (DynamoDB, SNS, SSM), so the
 * tests never touch AWS. The DynamoDB one understands exactly the condition expressions that
 * api/store-dynamo.js sends, and pages its scans two items at a time to test paging.
 */

class Command { constructor(input) { this.input = input; } }

function conditionFailed() {
  const err = new Error('The conditional request failed');
  err.name = 'ConditionalCheckFailedException';
  return err;
}

const plain = (a) => (a === undefined ? undefined : 'S' in a ? a.S : 'N' in a ? Number(a.N) : 'BOOL' in a ? a.BOOL : null);

/** Evaluates: attribute_exists(x), attribute_not_exists(x), x = :v, x <= :v, x > :v, begins_with(x, :v), AND, OR, ( ). */
function evaluate(expr, item, names = {}, values = {}) {
  const tokens = expr.match(/\(|\)|,|<=|>|=|[A-Za-z_]+\(|[#:]?[A-Za-z0-9_]+/g);
  let i = 0;
  const name = (t) => names[t] || t;
  const value = (t) => (t.startsWith(':') ? plain(values[t]) : plain(item && item[name(t)]));
  function primary() {
    const t = tokens[i++];
    if (t === '(') { const v = or(); i++; return v; }
    if (t === 'attribute_exists(' || t === 'attribute_not_exists(') {
      const field = name(tokens[i++]); i++;
      const has = !!item && item[field] !== undefined;
      return t === 'attribute_exists(' ? has : !has;
    }
    if (t === 'begins_with(') {
      const a = value(tokens[i++]); i++;
      const b = value(tokens[i++]); i++;
      return typeof a === 'string' && a.startsWith(b);
    }
    const op = tokens[i++];
    const right = tokens[i++];
    const a = value(t);
    const b = value(right);
    if (op === '=') return a === b;
    if (op === '<=') return a !== undefined && a !== null && a <= b;
    if (op === '>') return a !== undefined && a !== null && a > b;
    throw new Error(`fake DynamoDB: unknown operator ${op} in ${expr}`);
  }
  function and() { let v = primary(); while (tokens[i] === 'AND') { i++; const w = primary(); v = v && w; } return v; }
  function or() { let v = and(); while (tokens[i] === 'OR') { i++; const w = and(); v = v || w; } return v; }
  const result = or();
  if (i !== tokens.length) throw new Error(`fake DynamoDB: could not read ${expr}`);
  return result;
}

function fakeDynamo({ pageSize = 2 } = {}) {
  const sdk = {
    GetItemCommand: class extends Command {}, PutItemCommand: class extends Command {}, UpdateItemCommand: class extends Command {},
    DeleteItemCommand: class extends Command {}, ScanCommand: class extends Command {},
    DynamoDBClient: class { send(cmd) { return client.send(cmd); } },
  };
  const table = new Map();
  const copy = (x) => (x ? JSON.parse(JSON.stringify(x)) : x);
  const client = {
    table,
    calls: [],
    async send(cmd) {
      const q = cmd.input;
      this.calls.push({ type: cmd.constructor.name, input: q });
      if (cmd instanceof sdk.GetItemCommand) return { Item: copy(table.get(q.Key.pk.S)) };
      if (cmd instanceof sdk.PutItemCommand) {
        const old = table.get(q.Item.pk.S);
        if (q.ConditionExpression && !evaluate(q.ConditionExpression, old, q.ExpressionAttributeNames, q.ExpressionAttributeValues)) throw conditionFailed();
        table.set(q.Item.pk.S, copy(q.Item));
        return {};
      }
      if (cmd instanceof sdk.UpdateItemCommand) {
        const old = table.get(q.Key.pk.S);
        if (q.ConditionExpression && !evaluate(q.ConditionExpression, old, q.ExpressionAttributeNames, q.ExpressionAttributeValues)) throw conditionFailed();
        const next = copy(old) || { pk: q.Key.pk };
        q.UpdateExpression.replace(/^SET /, '').split(', ').forEach((part) => {
          const [n, v] = part.split(' = ');
          next[q.ExpressionAttributeNames[n]] = q.ExpressionAttributeValues[v];
        });
        table.set(q.Key.pk.S, next);
        return {};
      }
      if (cmd instanceof sdk.DeleteItemCommand) {
        const old = table.get(q.Key.pk.S);
        table.delete(q.Key.pk.S);
        return q.ReturnValues === 'ALL_OLD' && old ? { Attributes: copy(old) } : {};
      }
      if (cmd instanceof sdk.ScanCommand) {
        const keys = [...table.keys()].sort();
        const from = q.ExclusiveStartKey ? keys.indexOf(q.ExclusiveStartKey.pk.S) + 1 : 0;
        const page = keys.slice(from, from + pageSize);
        const Items = page.map((k) => table.get(k)).filter((it) => !q.FilterExpression || evaluate(q.FilterExpression, it, q.ExpressionAttributeNames, q.ExpressionAttributeValues));
        return { Items: copy(Items), ...(from + pageSize < keys.length ? { LastEvaluatedKey: { pk: { S: page[page.length - 1] } } } : {}) };
      }
      throw new Error(`fake DynamoDB: ${cmd.constructor.name} is not supported`);
    },
  };
  return { sdk, client };
}

function fakeSns() {
  const published = [];
  const sdk = {
    PublishCommand: class extends Command {},
    SNSClient: class { async send(cmd) { published.push(cmd.input); return { MessageId: String(published.length) }; } },
  };
  return { sdk, published };
}

function fakeSsm(parameters) {
  const sdk = {
    GetParameterCommand: class extends Command {},
    SSMClient: class {
      async send(cmd) {
        if (!(cmd.input.Name in parameters)) { const err = new Error('ParameterNotFound'); err.name = 'ParameterNotFound'; throw err; }
        return { Parameter: { Name: cmd.input.Name, Value: parameters[cmd.input.Name] } };
      }
    },
  };
  return { sdk };
}

module.exports = { fakeDynamo, fakeSns, fakeSsm, evaluate };
