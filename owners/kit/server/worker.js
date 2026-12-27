// An owner's server on Cloudflare Workers, free tier. The map and the key live in the database behind it. What comes out
// is one signed word per question. Routes, all POST with JSON, under /<owner>/:
//   ask        a dig-ask/1 question        -> the signed answer
//   what-if    {ask, change}               -> what a smaller depth or another tool would get, unsigned
//   latest     {job}                       -> the newest answer for a job
//   say        {job, answer}               -> a person decides; needs "Authorization: Bearer <DESK_CODE>"
// GET /<owner>/key gives the public key to hand to the town.
import core from '../../../core/near.wasm';
import { newKeys } from '../../../contract/dig.js';
import { near } from '../../../js/near.js';
import { readLines } from '../lines.js';
import { Office } from '../office.js';
import { SqlStore } from './sql-store.js';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const offices = new Map();

async function officeOf(id, db) {
  if (offices.has(id)) return offices.get(id);
  const me = await db.prepare('SELECT settings, key FROM me WHERE owner = ?').bind(id).first();
  if (!me) return null;
  let key = me.key && JSON.parse(me.key);
  if (!key) { key = (await newKeys(`${id}-${Date.now().toString(36)}`)).private; await db.prepare("UPDATE me SET key = ? WHERE owner = ? AND key = ''").bind(JSON.stringify(key), id).run(); key = JSON.parse((await db.prepare('SELECT key FROM me WHERE owner = ?').bind(id).first()).key); }
  const { results } = await db.prepare('SELECT wkt, depth_cm, person, note FROM line WHERE owner = ?').bind(id).all(), quote = v => `"${String(v).replaceAll('"', '""')}"`;
  const { lines } = readLines(['wkt,depth_cm,person,note', ...results.map(l => [l.wkt, l.depth_cm, l.person, l.note].map(quote).join(','))].join('\n'));
  const office = new Office({ owner: JSON.parse(me.settings), lines, key, store: new SqlStore(db, id), measure: near(core) });
  offices.set(id, office);
  return office;
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const [, id, act] = new URL(request.url).pathname.split('/'), office = id && await officeOf(id, env.DB);
    if (!office) return json({ refused: 'question', say: 'No such owner here.' }, 404);
    if (request.method === 'GET' && act === 'key') { const { kid, kty, crv, x, y } = office.key; return json({ kid, kty, crv, x, y }); }
    if (request.method !== 'POST') return json({ refused: 'question', say: 'Send a question with POST.' }, 405);
    const text = await request.text();
    if (text.length > 40000) return json({ refused: 'question', say: 'This question is too long.' }, 413);
    let body; try { body = JSON.parse(text); } catch { return json({ refused: 'question', say: 'Send JSON.' }, 400); }
    if (act === 'ask') return json(await office.ask(body, request.headers.get('Origin') || 'direct'));
    if (act === 'what-if') { const { depth_cm, tool } = body?.change || {}; return json(await office.whatIf(body?.ask, { ...(depth_cm === undefined ? {} : { depth_cm }), ...(tool === undefined ? {} : { tool }) })); }
    if (act === 'latest') return json(typeof body?.job === 'string' ? await office.latest(body.job) || {} : {});
    if (act === 'say') {
      if (!env.DESK_CODE || request.headers.get('Authorization') !== `Bearer ${env.DESK_CODE}`) return json({ refused: 'desk', say: 'Only our own desk may do this.' }, 401);
      return json(['clear', 'withdrawn'].includes(body?.answer) ? await office.say(String(body.job), body.answer) : { refused: 'question', say: 'Say clear or withdrawn.' });
    }
    return json({ refused: 'question', say: 'Unknown route.' }, 404);
  },
};
