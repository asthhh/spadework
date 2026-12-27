// Does an owner's server speak the contract? Works for any server in any language:
//   node contract/check-owner.mjs http://127.0.0.1:8787/gas/            checks form, signature and manners
//   node contract/check-owner.mjs http://127.0.0.1:8787/gas/ gas 300    also compares 300 answers with the kit's own, for a practice map
//   DESK_CODE=... in front                                              also plays the person at the desk
import { readFileSync } from 'node:fs';
import { askProblem, fingerprint, readAnswer } from './dig.js';
import { complete, KINDS, misfit, newId, place, toAsk } from '../js/job.js';
import { spares } from '../js/moves.js';
import { dice, PLOT } from '../town/make.mjs';
import { garden, office } from '../tests/helpers.mjs';

const [base, practice, many = 300] = process.argv.slice(2);
if (!base) { console.error('Usage: node contract/check-owner.mjs <owner url> [practice owner id] [how many]'); process.exit(1); }
const at = path => new URL(path, base.endsWith('/') ? base : `${base}/`), post = async (path, body, raw = JSON.stringify(body)) => { const r = await fetch(at(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw }); const text = await r.text(); seen.push(text); return { status: r.status, cors: r.headers.get('access-control-allow-origin'), body: JSON.parse(text) }; };
const seen = [], failed = [], ok = (good, what) => { console.log(`${good ? 'ok  ' : 'FAIL'} ${what}`); if (!good) failed.push(what); };
const roll = dice(Date.now() % 1e6), pick = (a, b) => a + roll() * (b - a), today = new Date().toISOString().slice(0, 10), later = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

const key = await (await fetch(at('key'))).json(), list = { owners: [{ id: practice || at('.').pathname.split('/').filter(Boolean).pop(), keys: [key] }] };
ok(key.kty === 'EC' && key.crv === 'P-256' && !key.d, 'gives its public key and nothing more');
const yard = garden(12), job = { ...place(complete({ kind: 'posts', from: today, to: later(2) }), yard, 'left'), id: newId() }, ask = toAsk(job, yard, spares(job, yard));
const one = await post('ask', ask), read = await readAnswer(one.body.token, list);
ok(one.cors === '*', 'other sites may read its answers');
ok(!!read.answer, `its note is signed with that key${read.why ? ` (${read.why})` : ''}`);
ok(read.answer?.job === ask.job && read.answer?.shape === await fingerprint(ask), 'the note names this job and this exact hole');
ok(read.answer?.until >= today, 'the note has a last day');
ok((await post('ask', ask)).body.token === one.body.token, 'the same question gets the same note');
ok((await post('latest', { job: ask.job })).body.token === one.body.token, 'the newest note can be fetched again');
const deeper = await post('ask', { ...ask, depth_cm: ask.depth_cm + 5 }); ok((await readAnswer(deeper.body.token, list)).answer?.n > read.answer?.n, 'a changed hole gets a newer note');
const bad = [{}, { ...ask, v: 'x' }, { ...ask, depth_cm: 0 }, { ...ask, tool: 'dynamite' }, { ...ask, to: '2020-01-01', from: '2020-01-01' }, { ...ask, shape: { type: 'MultiPolygon', coordinates: [] } }, { ...ask, shape: { type: 'Point', coordinates: [0, 0] } }, { ...ask, job: "J-1'; DROP TABLE answered; --" }, { ...ask, spares: [[99, 0]] }];
let refused = 0; for (const b of bad) if (!(await post('ask', b)).body.token) refused++;
ok(refused === bad.length, `${refused} of ${bad.length} senseless questions are refused`);
ok((await post('ask', null, '{not json')).status >= 400, 'broken JSON is refused'); ok((await post('ask', null, JSON.stringify({ ...ask, note: 'x'.repeat(50000) }))).status >= 400, 'a question of 50 KB is refused');
ok((await post('say', { job: ask.job, answer: 'clear' })).status === 401, 'nobody without the desk code may speak for a person'); ok((await post('desk', { job: ask.job })).status === 401, 'nobody without it sees the map or the questions');

if (process.env.DESK_CODE) {
  const say = async (id, answer) => { const r = await fetch(at('say'), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DESK_CODE}` }, body: JSON.stringify({ job: id, answer }) }); return r.json(); };
  const desk = await (await fetch(at('desk'), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DESK_CODE}` }, body: JSON.stringify({ job: ask.job }) })).json(); ok(desk.lines?.length > 0 && desk.lines[0].path[0].length === 2 && desk.asked?.some(a => a.job === ask.job && !askProblem(a.ask)), 'the desk sees its map and who asked what');
  const spot = { ...ask, job: newId() }; await post('ask', spot);
  const back = await say(spot.job, 'withdrawn'); ok(back.answer === 'withdrawn' && (await readAnswer(back.token, list)).answer?.by === 'person', 'a person can take a yes back, and it is signed');
  ok((await post('ask', spot)).body.answer === 'withdrawn', 'asking again does not bring it back'); ok((await post('ask', { ...spot, job: newId() })).body.answer === 'visit', 'a new job in the same spot waits for a person too');
  ok((await say(spot.job, 'clear')).answer === 'clear' && (await post('latest', { job: spot.job })).body.by === 'person', 'the person can give the yes again');
}
if (practice) {
  const kit = office(practice, () => new Date()), differ = []; let clear = 0;
  for (let k = 0; k < Number(many);) {
    const y = garden(2 + 2 * Math.floor(roll() * 8)), j = { ...complete({ kind: Object.keys(KINDS)[Math.floor(roll() * 5)], from: today, to: later(Math.floor(roll() * 20)), x: pick(0, PLOT.w), y: pick(0, PLOT.d), turn: Math.floor(roll() * 180), depth_cm: 20 + 5 * Math.floor(roll() * 24), tool: roll() < .6 ? 'hand' : 'machine' }), id: newId() };
    if (misfit(j, y)) continue;
    const q = toAsk(j, y, spares(j, y)); if (askProblem(q)) continue;
    k++; const [theirs, ours] = [(await post('ask', q)).body, await kit.ask(q)]; if (theirs.refused === 'limit' || ours.refused === 'limit') continue; if (ours.refused || theirs.refused) { if (ours.refused !== theirs.refused) differ.push({ q, ours, theirs }); continue; }
    const same = ['answer', 'ok', 'until', 'shape', 'spares', 'max_depth_cm', 'by'].every(f => (theirs[f] ?? null) === (ours[f] ?? null)); if (!same) differ.push({ q, ours, theirs }); clear += ours.answer === 'clear';
  }
  ok(!differ.length, `${many} random holes get the same answers as from the kit (${clear} clear)`);
  if (differ.length) console.log(differ.length, JSON.stringify(differ[0], (k, v) => k === 'token' ? undefined : v).slice(0, 1500));
  const map = readFileSync(new URL(`../owners/${practice}/lines.csv`, import.meta.url), 'utf8').split('\n').slice(1).flatMap(r => /\((.*)\)/.exec(r)?.[1].split(', ') || []);
  ok(!map.some(p => seen.some(t => t.includes(p))), 'no answer holds a corner of the private map');
}
console.log(failed.length ? `${failed.length} failed` : 'All fine.'); process.exit(failed.length ? 1 : 0);
