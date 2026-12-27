// One owner's side on Cloudflare Workers, free to start: its site, its private map, its key and its log at one address.
// Wrangler sends out the static site ([assets] in wrangler.toml). This code answers the rest, POST with JSON:
//   ask        a dig-ask/1 question        -> the signed answer
//   what-if    {ask, change}               -> what a smaller depth or another tool would get, unsigned
//   latest     {job}                       -> the newest answer for a job
//   say        {job, answer}               -> a person decides              these two need the header
//   desk       {job}                       -> the map and the questions     Authorization: Bearer <DESK_CODE>
// GET key gives the public key to hand to the town. The map and the key live in the database. Only "desk" shows the map,
// and nothing ever shows the key.
import core from '../../../core/near.wasm';
import schema from './schema.sql';
import { askProblem, fingerprint, newKeys, sha } from '../../../contract/dig.js';
import { near } from '../../../js/near.js';
import { readLines } from '../lines.js';
import { Office, placeOf } from '../office.js';
import { SqlStore } from './sql-store.js';

const OPEN = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...OPEN, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const no = (status, say, refused = 'question') => json({ refused, say }, status);
const ACTS = ['ask', 'what-if', 'latest', 'say', 'desk'], wkt = path => `LINESTRING(${path.map(p => p.map(v => v.toFixed(7)).join(' ')).join(', ')})`;

// practice: {settings, map} of an invented company. It fills its own empty database, and every visitor gets a street of
// their own, told apart by the first eight characters of the job number. What one visitor does at a desk reaches no other.
export function serve(practice) {
  let owner;
  const open = db => owner ||= load(db, practice).catch(e => { owner = null; throw e; });
  return { async fetch(request, env) {
    const { pathname } = new URL(request.url), act = pathname.split('/').pop(), wantsKey = request.method === 'GET' && act === 'key';
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN });
    if (pathname === '/' && env.SITE) return env.SITE.fetch(new URL('/index.html', request.url));
    if (!wantsKey && !ACTS.includes(act)) return no(404, 'There is nothing at this address.');
    if (!wantsKey && request.method !== 'POST') return no(405, 'Send a question with POST.');
    const it = await open(env.DB);
    if (!it) return no(503, 'This owner has not loaded its map yet.');
    if (wantsKey) { const { kid, kty, crv, x, y } = it.key; return json({ kid, kty, crv, x, y }); }

    const text = await request.text();
    if (text.length > 40000) return no(413, 'This question is too long.');
    let body; try { body = JSON.parse(text); } catch { return no(400, 'Send JSON.'); }
    if (!body || typeof body !== 'object') return no(400, 'Send JSON.');
    if (act === 'say' || act === 'desk') { const [given, code] = await Promise.all([request.headers.get('Authorization') || '', `Bearer ${env.DESK_CODE || crypto.randomUUID()}`].map(sha)); if (given !== code) return no(401, 'Only our own desk may do this.', 'desk'); }

    const job = String((act === 'what-if' ? body.ask?.job : body.job) || ''), store = new SqlStore(env.DB, practice ? `${it.owner.id} ${job.slice(0, 8)}` : it.owner.id), office = new Office({ ...it, store });
    if (act === 'ask') {
      if (!askProblem(body)) await store.look(job, placeOf(body), office.today(), await fingerprint(body));
      return json(await office.ask(body, request.headers.get('Origin') || 'direct'));
    }
    if (act === 'what-if') { const { depth_cm, tool } = body.change || {}; return json(await office.whatIf(body.ask, { ...(depth_cm === undefined ? {} : { depth_cm }), ...(tool === undefined ? {} : { tool }) })); }
    if (act === 'latest') return json(await office.latest(job) || {});
    if (act === 'desk') return json({ lines: it.lines.map(({ path, depth_cm, person }) => ({ path, depth_cm, person })), asked: await store.newest(40) });
    return json(['clear', 'withdrawn'].includes(body.answer) ? await office.say(job, body.answer) : { refused: 'question', say: 'Say clear or withdrawn.' });
  } };
}
export default serve();

// The owner as its database knows it: settings, lines and key. A key is made here on the first question and never leaves.
async function load(db, practice) {
  const q = (sql, ...values) => db.prepare(sql).bind(...values);
  let row, rows;
  const me = async () => { [row, rows] = await db.batch([db.prepare('SELECT * FROM me LIMIT 1'), db.prepare('SELECT wkt, depth_cm, person, note FROM line')]).then(([a, b]) => [a.results[0], b.results], () => []); };
  await me();
  if (practice) {
    const { id } = practice.settings, settings = JSON.stringify({ ...practice.settings, map: (await sha(practice.map)).slice(0, 12) });
    if (row?.settings !== settings) {
      await db.batch([...schema.replace(/^--.*$/gm, '').split(/;\s*\n/).filter(s => s.trim()).map(s => db.prepare(s)), q('DELETE FROM line WHERE owner = ?', id),
        ...readLines(practice.map).lines.map(l => q('INSERT INTO line VALUES (?, ?, ?, ?, ?)', id, wkt(l.path), l.depth_cm, l.person ? 'yes' : 'no', l.note)),
        q("INSERT INTO me VALUES (?, ?, '') ON CONFLICT (owner) DO UPDATE SET settings = excluded.settings", id, settings)]);
      await me();
    }
  }
  if (!row) return null;
  if (!row.key) { await q("UPDATE me SET key = ? WHERE owner = ? AND key = ''", JSON.stringify((await newKeys(`${row.owner}-${Date.now().toString(36)}`)).private), row.owner).run(); await me(); }
  const cell = v => `"${String(v).replaceAll('"', '""')}"`;
  const { lines } = readLines(['wkt,depth_cm,person,note', ...rows.map(l => [l.wkt, l.depth_cm, l.person, l.note].map(cell).join(','))].join('\n'));
  return { owner: JSON.parse(row.settings), lines, key: JSON.parse(row.key), measure: near(core) };
}
