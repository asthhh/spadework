// The servers' own code, run in Node: the same worker.js that Cloudflare runs, with SQLite in the place of D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { fingerprint, readAnswer } from '../contract/dig.js';
import { complete, KINDS, misfit, newId, place, toAsk } from '../js/job.js';
import { spares } from '../js/moves.js';
import { dice, PLOT } from '../town/make.mjs';
import { garden, IDS, office, read } from './helpers.mjs';

const text = url => readFileSync(new URL(url), 'utf8'), asModule = source => ({ format: 'module', shortCircuit: true, source });
registerHooks({ load(url, context, next) { // what wrangler does with these files when it packs a server
  if (/\.(sql|csv)$/.test(url)) return asModule(`export default ${JSON.stringify(text(url))}`);
  if (url.endsWith('owner.json')) return asModule(`export default ${text(url)}`);
  if (url.endsWith('.wasm')) return asModule(`export default new WebAssembly.Module(Buffer.from('${readFileSync(new URL(url)).toString('base64')}', 'base64'))`);
  return next(url, context);
} });
function d1() {
  const db = new DatabaseSync(':memory:'), make = (sql, v = []) => ({ bind: (...values) => make(sql, values), now: () => /^\s*SELECT/.test(sql) ? { results: db.prepare(sql).all(...v) } : { results: [], meta: db.prepare(sql).run(...v) }, first: async () => db.prepare(sql).get(...v) ?? null, all: async () => ({ results: db.prepare(sql).all(...v) }), run: async () => db.prepare(sql).run(...v) });
  return { db, prepare: sql => make(sql), batch: async list => { db.exec('BEGIN'); try { const all = list.map(s => s.now()); db.exec('COMMIT'); return all; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), roll = dice(11), pick = (a, b) => a + roll() * (b - a);
const fence = (more = {}) => toAsk({ ...place(complete({ kind: 'posts', from: day(1), to: day(2) }), garden(12), 'left'), id: newId(), ...more }, garden(12));
// One owner's server with a database of its own. seen keeps every word it sent out.
async function server(id, DB = d1()) {
  const { default: worker } = await import(`../owners/${id}/server.js?${Math.random()}`), env = { DB, DESK_CODE: 'practice' }, seen = [];
  const send = async (path, body, code) => { const r = await worker.fetch(new Request(`https://town.example/${path}`, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body), headers: code ? { Authorization: `Bearer ${code}` } : {} }), env), said = await r.text(); if (path !== 'desk') seen.push(said); return { status: r.status, cors: r.headers.get('Access-Control-Allow-Origin'), ...JSON.parse(said) }; };
  return { send, seen, DB };
}

test('each owner\'s server answers 150 random holes like the kit, and its map and key stay inside', async () => {
  for (const id of IDS) {
    const { send, seen, DB } = await server(id), kit = office(id, () => new Date()), key = await send('key'), list = { owners: [{ id, keys: [key] }] };
    for (let k = 0; k < 150;) {
      const yard = garden(2 + 2 * Math.floor(roll() * 8)), job = { ...complete({ kind: Object.keys(KINDS)[Math.floor(roll() * 5)], from: day(0), to: day(Math.floor(roll() * 20)), x: pick(0, PLOT.w), y: pick(0, PLOT.d), turn: Math.floor(roll() * 180), depth_cm: 20 + 5 * Math.floor(roll() * 24), tool: roll() < .6 ? 'hand' : 'machine' }), id: newId() };
      if (misfit(job, yard)) continue;
      const ask = toAsk(job, yard, spares(job, yard)), theirs = await send('ask', ask), ours = await kit.ask(ask); k++;
      for (const f of ['refused', 'answer', 'ok', 'until', 'shape', 'max_depth_cm']) assert.equal(theirs[f] ?? null, ours[f] ?? null, `${id} ${f}`);
      if (theirs.token) assert.equal((await readAnswer(theirs.token, list)).answer?.shape, await fingerprint(ask));
    }
    const corners = read(`owners/${id}/lines.csv`).split('\n').slice(1).flatMap(r => /\((.*)\)/.exec(r)?.[1].split(', ') || []), out = seen.join('\n');
    assert.ok(corners.length > 10 && !corners.some(c => out.includes(c)), 'no corner of the map came out');
    assert.ok(!out.includes(JSON.parse(DB.db.prepare('SELECT key FROM me').get().key).d), 'the private key did not come out');
  }
});

test('the desk and a person\'s word want the desk code', async () => {
  const { send } = await server('gas'), ask = fence(); await send('ask', ask);
  for (const code of [undefined, 'Practice', '']) for (const path of ['desk', 'say']) assert.equal((await send(path, { job: ask.job, answer: 'clear' }, code)).status, 401);
  const desk = await send('desk', { job: ask.job }, 'practice'); assert.equal(desk.asked.length, 1); assert.ok(desk.lines.length > 5);
  const { default: real } = await import('../owners/kit/server/worker.js'), empty = d1();
  assert.equal((await real.fetch(new Request('https://town.example/ask', { method: 'POST', body: '{}' }), { DB: empty })).status, 503, 'a real owner without a map answers nothing');
});

test('every visitor of the practice town has a street of their own', async () => {
  const { send } = await server('water'), mine = fence(), other = { ...fence(), job: 'J-ZZZZZZ001' }, again = { ...fence(), job: newId() };
  assert.equal((await send('ask', mine)).answer, 'clear'); assert.equal((await send('say', { job: mine.job, answer: 'withdrawn' }, 'practice')).answer, 'withdrawn');
  assert.equal((await send('ask', other)).answer, 'clear', 'a stranger is not touched'); assert.equal((await send('ask', again)).answer, 'visit', 'my next job there waits for a person');
  assert.equal((await send('desk', { job: other.job }, 'practice')).asked.length, 1);
});

test('five first questions at once make one key and one map, and a restart keeps both', async () => {
  const DB = d1(), a = await server('power', DB), keys = await Promise.all(Array.from({ length: 5 }, () => a.send('key'))), b = await server('power', DB), ask = fence();
  assert.equal(new Set([...keys, await b.send('key')].map(k => k.x)).size, 1);
  assert.equal(DB.db.prepare('SELECT count(*) AS c FROM line').get().c, office('power').lines.length);
  const said = await a.send('ask', ask); assert.equal((await b.send('latest', { job: ask.job })).token, said.token);
  assert.throws(() => DB.db.exec("UPDATE answered SET answer = 'clear'")); assert.throws(() => DB.db.exec('DELETE FROM answered'));
});

test('an owner\'s site goes out without its map and its key', () => {
  for (const id of IDS) {
    execFileSync(process.execPath, [new URL('../owners/kit/pack.mjs', import.meta.url).pathname, id, '--desk-code', 'practice']);
    const dist = new URL(`../owners/${id}/dist/`, import.meta.url), files = readdirSync(dist, { recursive: true }).filter(f => /\.(js|json|html|hocon|csv|css)$/.test(f) && !f.startsWith('runtime')), key = JSON.parse(read(`owners/${id}/practice-key.json`)).d;
    assert.ok(files.includes('index.html') && files.includes('bridge/action-bridge.html') && files.includes(`${id}_desk.network.json`)); assert.ok(!files.some(f => /csv|key|server|office|answer/.test(f)), files.join(' '));
    for (const f of files) { const t = readFileSync(new URL(f, dist), 'utf8'); assert.ok(!/LINESTRING\s*\(\d/.test(t) && !t.includes(key), f); }
  }
});

test('the lent model: only for this site, only so many a day, and plain words when the day is used up', async () => {
  assert.equal(/LENT_MODEL = "(.+)"/.exec(read('site.js'))[1].toLowerCase(), /MODELS = "(\S+)/.exec(read('model/wrangler.toml'))[1].split('/').pop(), 'the page names the model that the server lends');
  const { default: model } = await import('../model/worker.js'), DB = d1(), asked = [], env = { DB, MODELS: 'm n', SITES: 'https://a.example https://b.example', PER_DAY: '3', AI: { run: async (name, body) => { assert.equal(name, 'm', 'a model that is not on the list is not used'); asked.push(body); if (body.messages[0].content === 'full') throw new Error('4006: you have used up your daily free allocation of 10,000 neurons'); return { choices: [] }; } } };
  const send = (body, from = 'https://b.example', ip = '1.1.1.1') => model.fetch(new Request('https://model.example/v1/chat/completions', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { Origin: from, 'CF-Connecting-IP': ip, Authorization: 'Bearer visitor-key' } }), env), hello = { messages: [{ role: 'user', content: 'hello' }], max_tokens: 9e9, model: 'expensive' };
  assert.equal((await send(hello, 'https://evil.example')).status, 403); assert.equal((await send('{')).status, 400); assert.equal((await send({ messages: [{ role: 'user', content: 'x'.repeat(2e5) }] })).status, 413); assert.equal(asked.length, 0);
  const first = await send(hello); assert.equal(first.status, 200); assert.equal(first.headers.get('Access-Control-Allow-Origin'), 'https://b.example'); assert.equal(asked[0].max_tokens, 4000); assert.ok(!JSON.stringify(asked).includes('visitor-key'));
  await send(hello); await send(hello); const late = await send(hello); assert.equal(late.status, 429); assert.match(late.headers.get('Content-Type'), /^text\/plain/); assert.match(await late.text(), /add your own AI key/); assert.equal(asked.length, 3);
  assert.equal((await send(hello, undefined, '2.2.2.2')).status, 200, 'another visitor still can'); assert.equal((await send({ messages: [{ role: 'user', content: 'full' }] }, undefined, '3.3.3.3')).status, 429);
  assert.ok(!JSON.stringify(DB.db.prepare('SELECT * FROM used').all()).includes('1.1.1.1'), 'addresses are not kept');
});

test('the lent model: a retired one is replaced, and one that thinks but says nothing is asked again', async () => {
  const { default: model } = await import('../model/worker.js'), asked = [], sse = (...events) => new Blob([events.map(e => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('')]).stream(), part = delta => ({ choices: [{ index: 0, delta }] });
  let plan; const env = { DB: d1(), MODELS: 'old new', SITES: 'https://a.example', PER_DAY: '99', AI: { run: async (name, body) => { asked.push({ name, ...body }); return plan(name, body); } } };
  const send = async messages => { asked.length = 0; const r = await model.fetch(new Request('https://model.example/v1/chat/completions', { method: 'POST', body: JSON.stringify({ messages, stream: true }), headers: { Origin: 'https://a.example', 'CF-Connecting-IP': '1.1.1.1' } }), env); return { status: r.status, text: await r.text() }; };
  const said = text => [...text.matchAll(/^data: (\{.*\})$/gm)].map(m => JSON.parse(m[1]).choices[0].delta), talk = [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'f', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 'c', content: '{}' }];
  plan = name => { if (name === 'old') throw new Error('5028: old was deprecated'); return sse(part({ reasoning_content: 'hm' }), part({ content: 'Hello' }), '[DONE]'); };
  let r = await send(talk); assert.deepEqual(asked.map(a => a.name), ['old', 'new']); assert.deepEqual(asked[1].messages.map(m => m.content), ['hi', '', '{}']); assert.equal(said(r.text).map(d => d.content || '').join(''), 'Hello'); assert.equal(r.text.match(/\[DONE\]/g).length, 1);
  plan = (_, body) => body.stream ? sse(part({ reasoning_content: 'I should look.' }), part({ content: '' }), '[DONE]') : { choices: [{ message: { content: '', tool_calls: [{ id: 'd', type: 'function', function: { name: 'look', arguments: '{}' } }] } }] };
  r = await send(talk); assert.equal(asked.length, 2); assert.equal(asked[1].chat_template_kwargs.enable_thinking, false); assert.equal(said(r.text).at(-1).tool_calls[0].function.name, 'look'); assert.ok(r.text.trimEnd().endsWith('[DONE]'));
  plan = () => { throw new Error('busy'); }; r = await send(talk); assert.equal(r.status, 502); assert.match(r.text, /\(busy\)/);
});
