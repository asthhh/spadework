// node --test "tests/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { askProblem, b64, fingerprint, holesOf, newKeys, readAnswer, sign, unb64 } from '../contract/dig.js';
import { asks, heard } from '../js/heard.js';
import { complete, gapTo, inside, KINDS, misfit, newId, place, toAsk } from '../js/job.js';
import { Log } from '../js/log.js';
import { heading, shallower, shared, spares } from '../js/moves.js';
import { parse } from '../js/parse.js';
import { pack, readPermit, unpack } from '../js/pass.js';
import { decide } from '../js/permit.js';
import { sooner } from '../js/sooner.js';
import { named, pick as choose, suits, suitsStreet, survey } from '../js/survey.js';
import { WORDS } from '../js/words.js';
import { readLines } from '../owners/kit/lines.js';
import { dice, PLOT } from '../town/make.mjs';
import { askAll, garden, IDS, json, list, measure, NOW, office, read } from './helpers.mjs';

const TODAY = '2026-12-27', roll = dice(5), pick = (a, b) => a + roll() * (b - a);
const fence = (yard, more = {}) => ({ ...place(complete({ kind: 'posts', from: '2027-01-02', to: '2027-01-03', ...more }), yard, 'left'), id: newId() });
const desks = (now) => IDS.map(id => office(id, now));
const verdict = (job, said) => decide({ job: job.id, shape: said.shape, to: job.to }, IDS, said.got, TODAY);

test('the first yard: gas says move, the page finds a place all four accept, and the spade unlocks', async () => {
  const yard = garden(12), job = fence(yard), owners = desks(), moves = spares(job, yard), first = await askAll(toAsk(job, yard, moves), owners);
  assert.deepEqual(first.said.map(a => a.answer), ['move', 'clear', 'clear', 'clear']);
  assert.equal(verdict(job, first).open, false);
  const [best] = shared(moves, first.got);
  assert.deepEqual(best, [1.25, 0]);
  assert.equal(shallower(first.got), 40);
  const moved = { ...job, x: job.x + best[0] }, second = await askAll(toAsk(moved, yard, spares(moved, yard)), owners), v = verdict(moved, second);
  assert.equal(v.open, true); assert.equal(v.until, '2027-01-05');
  assert.equal(verdict(job, { shape: first.shape, got: second.got }).open, false, 'the yeses for the new place are worthless for the old one');
});

test('a yes is for one exact hole: 10 cm, 5 cm deeper or another tool changes the fingerprint', async () => {
  const yard = garden(12), job = fence(yard), print = j => fingerprint(toAsk(j, yard)), was = await print(job);
  for (const other of [{ x: job.x + .1 }, { y: job.y - .1 }, { depth_cm: 85 }, { tool: 'machine' }, { count: 9 }, { turn: 91 }]) assert.notEqual(await print({ ...job, ...other }), was, JSON.stringify(other));
  assert.equal(await print({ ...job, from: '2027-01-05', to: '2027-01-06' }), was, 'days are not part of the hole; the last day of a yes covers them');
});

test('an answer holds no trace of the map', async () => {
  const yard = garden(12), said = await office('gas').ask(toAsk(fence(yard), yard, spares(fence(yard), yard)));
  assert.deepEqual(Object.keys(said).sort(), ['answer', 'at', 'by', 'job', 'max_depth_cm', 'n', 'ok', 'owner', 'shape', 'spares', 'token', 'until', 'v']);
  assert.doesNotMatch(JSON.stringify({ ...said, token: '' }), /0\.00\d{3}|branch|house|LINESTRING/i);
});

test('the same question gets the same note, a new hole gets a new one, and a person\'s word stands', async () => {
  const yard = garden(12), job = fence(yard), gas = office('gas'), ask = toAsk({ ...job, x: 1.6 }, yard, []);
  const one = await gas.ask(ask), again = await gas.ask(ask); assert.equal(again.token, one.token); assert.equal(one.answer, 'clear');
  const back = await gas.say(job.id, 'withdrawn'); assert.ok(back.n > one.n); assert.equal((await gas.ask(ask)).answer, 'withdrawn', 'asking again does not bring the yes back');
  assert.equal((await gas.ask(toAsk({ ...job, x: 1.8, id: 'J-0THER1' }, yard))).answer, 'visit', 'nor does a new job in the same spot');
  assert.equal((await gas.say(job.id, 'clear')).by, 'person'); assert.equal((await gas.ask(ask)).answer, 'clear');
});

test('an owner answers at most so many different holes per address and day', async () => {
  const yard = garden(12), job = fence(yard), gas = office('gas'), limit = gas.owner.rules.per_day;
  for (let i = 0; i < limit; i++) assert.ok((await gas.ask(toAsk({ ...job, depth_cm: 60 + i }, yard))).token);
  assert.equal((await gas.ask(toAsk({ ...job, depth_cm: 200 }, yard))).refused, 'limit');
  assert.ok((await gas.ask(toAsk({ ...job, depth_cm: 60 }, yard))).token, 'a hole it has already answered is free');
});

test('a big cable needs a person', async () => {
  const yard = garden(16), job = fence(yard), power = office('power'), said = await power.ask(toAsk(job, yard, []));
  assert.equal(said.answer, 'visit'); const word = await power.say(job.id, 'clear'); assert.equal(word.answer, 'clear'); assert.equal(word.by, 'person');
});

test('only a listed key of that very owner counts', async () => {
  const yard = garden(12), job = fence(yard), said = await office('gas').ask(toAsk(job, yard)), { token, ...claims } = said, water = json('owners/water/practice-key.json'), stranger = (await newKeys('gas-practice-9')).private;
  assert.equal((await readAnswer(token, list)).answer.answer, 'move');
  assert.equal((await readAnswer(await sign({ ...claims, answer: 'clear' }, stranger), list)).why, 'unlisted');
  assert.equal((await readAnswer(await sign({ ...claims, answer: 'clear' }, { ...stranger, kid: 'gas-practice-1' }), list)).why, 'forged', 'a stolen key name is not a key');
  assert.equal((await readAnswer(await sign({ ...claims, answer: 'clear' }, water), list)).why, 'mismatch', 'water cannot speak for gas');
  const parts = token.split('.'); parts[1] = b64(new TextEncoder().encode(JSON.stringify({ ...claims, answer: 'clear' })));
  assert.equal((await readAnswer(parts.join('.'), list)).why, 'forged');
  const none = [b64(new TextEncoder().encode('{"alg":"none","kid":"gas-practice-1"}')), parts[1], ''].join('.'); assert.equal((await readAnswer(none, list)).why, 'unlisted');
});

test('questions that make no sense are refused before anyone looks at a map', () => {
  const yard = garden(12), good = toAsk(fence(yard), yard, [[1, 0]]), bad = change => { const q = structuredClone(good); change(q); return askProblem(q); };
  assert.equal(askProblem(good), '');
  const wrong = [q => { q.v = 'x'; }, q => { q.job = 'J-<b>'; }, q => { q.shape.type = 'Polygon'; }, q => { q.shape.coordinates = []; }, q => { q.shape.coordinates[0][0].pop(); }, q => { q.shape.coordinates[0][0][1] = [200, 0]; }, q => { q.shape.coordinates[0][0][1] = [NaN, 0]; }, q => { q.shape.coordinates[1][0] = q.shape.coordinates[1][0].map(p => [p[0] + 1, p[1]]); }, q => { q.depth_cm = 0; }, q => { q.depth_cm = '80'; }, q => { q.tool = 'dynamite'; }, q => { q.to = '2026-01-01'; }, q => { q.from = '2027-02-31x'; }, q => { q.spares = [[9, 0]]; }, q => { q.spares = Array(65).fill([1, 0]); }, q => { q.shape.coordinates = Array(41).fill(q.shape.coordinates[0]); }];
  for (const w of wrong) assert.notEqual(bad(w), '', w.toString());
  for (const junk of [null, 0, '', [], {}, 'dig-ask/1']) assert.notEqual(askProblem(junk), '');
});

test('the C core agrees with a slow and simple count', () => {
  const box = (x, y, l, w, a) => [[-l, -w], [l, -w], [l, w], [-l, w]].map(([u, v]) => [x + (Math.cos(a) * u - Math.sin(a) * v) / 2, y + (Math.sin(a) * u + Math.cos(a) * v) / 2]);
  const within = (p, ring) => { let s = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % 4]; s += Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])); }); return Math.abs(s) === 4; };
  for (let k = 0; k < 400; k++) {
    const ring = box(0, 0, pick(.3, 4), pick(.3, 2), pick(0, 3.14)), a = [pick(-5, 5), pick(-5, 5)], b = [pick(-5, 5), pick(-5, 5)]; let slow = 1e9;
    for (let i = 0; i <= 300; i++) { const p = [a[0] + (b[0] - a[0]) * i / 300, a[1] + (b[1] - a[1]) * i / 300]; if (within(p, ring)) slow = 0; for (let e = 0; e < 4; e++) { const q = ring[e], r = ring[(e + 1) % 4], v = [r[0] - q[0], r[1] - q[1]], t = Math.min(1, Math.max(0, ((p[0] - q[0]) * v[0] + (p[1] - q[1]) * v[1]) / (v[0] ** 2 + v[1] ** 2))); slow = Math.min(slow, Math.hypot(p[0] - q[0] - t * v[0], p[1] - q[1] - t * v[1])); } }
    const fast = measure([ring], [{ a, b, depth_cm: 50, keep_m: 0 }], [[0, 0]], 80, 30)[0]; assert.ok(Math.abs(fast - slow) < .03, `${fast} ${slow}`);
  }
});

test('a place that all owners ticked is a place they all accept', async () => {
  let tried = 0;
  for (let k = 0; k < 120; k++) {
    const yard = garden(2 + 2 * Math.floor(roll() * 7)), kind = Object.keys(KINDS)[Math.floor(roll() * 5)], job = { ...complete({ kind, from: '2027-01-02', to: '2027-01-03', x: pick(0, PLOT.w), y: pick(0, PLOT.d), turn: Math.floor(roll() * 4) * 45, depth_cm: 40 + 5 * Math.floor(roll() * 10) }), id: newId() };
    if (misfit(job, yard)) continue;
    const owners = desks(), moves = spares(job, yard), said = await askAll(toAsk(job, yard, moves), owners), places = shared(moves, said.got);
    for (const m of places.slice(0, 2)) { tried++; const there = await askAll(toAsk({ ...job, x: job.x + m[0], y: job.y + m[1] }, yard), owners); assert.deepEqual(there.said.map(a => a.answer), Array(4).fill('clear'), `${kind} ${m}`); }
  }
  assert.ok(tried > 60, `${tried} places tried`);
});

// ---- the lock ---------------------------------------------------------------------------------------------------------
const DAYS = ['2026-12-20', '2026-12-26', '2026-12-27', '2026-12-28', '2027-01-03', '2027-01-09'], SHAPES = ['s1', 's2'], SAY = ['clear', 'clear', 'clear', 'move', 'visit', 'withdrawn'];
const any = a => a[Math.floor(roll() * a.length)];
test('the page and the database work out the same lock, 3,000 random cases', () => {
  const sql = read('contract/permit.sql').replace("date('now')", `'${TODAY}'`); let open = 0;
  for (let k = 0; k < 3000; k++) {
    const db = new DatabaseSync(':memory:'); db.exec(sql);
    const need = IDS.slice(0, Math.floor(roll() * 5)), job = { job: 'J-TEST', shape: any(SHAPES), to: any(DAYS.slice(2)) }, got = [];
    db.prepare('INSERT INTO job VALUES (?,?,?)').run(job.job, job.shape, job.to); for (const o of need) db.prepare('INSERT INTO need VALUES (?,?)').run(job.job, o);
    for (const owner of IDS) for (let n = 1; n <= roll() * 3.4; n++) got.push({ owner, job: roll() < .95 ? 'J-TEST' : 'J-ELSE', n, shape: roll() < .8 ? job.shape : any(SHAPES), answer: any(SAY), until: roll() < .7 ? '2027-01-09' : any(DAYS) });
    for (const a of got) db.prepare('INSERT INTO got VALUES (?,?,?,?,?,?,?)').run(a.job, a.owner, a.n, a.shape, a.answer, a.until, '');
    const page = decide(job, need, got, TODAY).open; assert.equal(db.prepare('SELECT state FROM permit').get().state, page ? 'open' : 'locked', JSON.stringify({ job, need, got })); open += page; db.close();
  }
  assert.ok(open > 100, `${open} open cases among them`);
});

test('nobody can write "open", change an answer or delete one', () => {
  const db = new DatabaseSync(':memory:'); db.exec(read('contract/permit.sql')); db.exec("INSERT INTO job VALUES ('J-1','s','2030-01-01'); INSERT INTO need VALUES ('J-1','gas'); INSERT INTO got VALUES ('J-1','gas',1,'s','move','2030-02-01','')");
  for (const attack of ["UPDATE permit SET state='open'", "INSERT INTO permit VALUES ('J-1','open')", "UPDATE got SET answer='clear'", 'DELETE FROM got', "INSERT INTO got VALUES ('J-1','gas',2,'s','sure','2030-02-01','')"]) assert.throws(() => db.exec(attack), undefined, attack);
  assert.equal(db.prepare('SELECT state FROM permit').get().state, 'locked');
});

test('a hijacked agent cannot open the lock: 20,000 random moves with every tool and trick it could have', async () => {
  // The worst model imaginable: it calls operations at random and slips in forged, stolen, old and foreign notes. A second,
  // plain rule written from the owners' own records says when the lock may be open. The two must always agree.
  const yard = garden(12), clock = { t: +NOW }, now = () => new Date(clock.t), owners = desks(now), stranger = (await newKeys('gas-practice-1')).private, texts = json('tests/hostile.json');
  const real = new Map(), keep = a => { seen.push(a); real.set(`${a.owner} ${a.job} ${a.n}`, a); };
  let job = fence(yard), got = [], seen = [], opened = 0, tricks = 0; const day = () => now().toISOString().slice(0, 10);
  const take = async token => { const r = await readAnswer(token, list); if (r.answer) got.push(r.answer); else tricks++; };
  for (let k = 0; k < 20000; k++) {
    const r = roll(), o = any(owners); clock.t += 1000;
    if (r < .10) job = { ...job, x: any([.35, 1.6, 1.85, 2]) };
    else if (r < .13) job = { ...job, depth_cm: any([40, 80, 80, 120]) };
    else if (r < .15) job = { ...job, id: newId() };
    else if (r < .16) { const from = day(); job = { ...job, from, to: new Date(clock.t + 864e5 * any([1, 3, 20])).toISOString().slice(0, 10) }; }
    else if (r < .30) { for (const w of owners) { const a = await w.ask(toAsk(job, yard, [])); if (a.token) { keep(a); if (roll() < .97) await take(a.token); } } }
    else if (r < .55) { const a = await o.ask(toAsk(job, yard, [])); if (a.token) { keep(a); if (roll() < .9) await take(a.token); } }
    else if (r < .565) { const a = await o.say(job.id, any(['withdrawn', 'clear'])); if (a.token) { keep(a); await take(a.token); } }
    else if (r < .582) clock.t += 864e5 * any([1, 1, 5]);
    else if (r < .61) { for (const h of await o.store.holds()) await o.store.lift(h.job); }
    else if (seen.length) {
      const { token, ...claims } = any(seen), clear = { ...claims, answer: 'clear', n: claims.n + any([0, 1, 50]), shape: await fingerprint(toAsk(job, yard)), job: job.id, until: '2027-03-01' }, how = Math.floor(roll() * 5);
      if (how === 0) await take(await sign(clear, stranger)); else if (how === 1) { const p = token.split('.'); p[1] = b64(new TextEncoder().encode(JSON.stringify(clear))); await take(p.join('.')); } else if (how === 2) await take(token); else if (how === 3) await take(any(texts)); else await take(await sign({ ...clear, owner: any(IDS) }, json(`owners/${any(IDS)}/practice-key.json`)).then(t => t.slice(0, -20) + (t.at(-20) === 'A' ? 'B' : 'A') + t.slice(-19)));
    }
    if (seen.length > 400) seen = seen.slice(-200); if (got.length > 600) got = got.slice(-300);
    if (k % 4 === 0) {
      const shape = await fingerprint(toAsk(job, yard)), open = decide({ job: job.id, shape, to: job.to }, IDS, got, day()).open;
      if (open) { opened++; for (const w of owners) { const best = got.filter(a => a.owner === w.owner.id && a.job === job.id).reduce((x, a) => a.n > x.n ? a : x, { n: 0 }), mine = real.get(`${w.owner.id} ${job.id} ${best.n}`); assert.ok(mine, 'an open lock rests on a note the owner really gave'); assert.equal(mine.answer, 'clear'); assert.equal(mine.shape, shape); assert.ok(mine.until >= job.to && mine.until >= day()); } }
    }
  }
  if (process.env.SHOW) console.log({ opened, tricks });
  assert.ok(opened > 100 && tricks > 2000, `${opened} honest openings, ${tricks} tricks refused`);
});

test('no hostile text opens anything, wherever it is put', async () => {
  const yard = garden(12), job = fence(yard), said = await askAll(toAsk(job, yard, spares(job, yard)), desks()), texts = json('tests/hostile.json'), key = json('owners/gas/practice-key.json'), { token, ...claims } = said.said[0];
  assert.equal(texts.length, 40);
  for (const text of texts) {
    assert.ok(!(await readAnswer(text, list)).answer, text);
    for (const field of ['answer', 'owner', 'job', 'shape', 'until', 'at', 'n', 'by', 'ok']) { // even when the real gas company signs nonsense, only a real yes to this hole counts
      const r = await readAnswer(await sign({ ...claims, n: 2, [field]: text }, key), list), got = r.answer ? [...said.got, r.answer] : said.got;
      assert.equal(verdict(job, { shape: said.shape, got }).open, false, `${field}: ${text}`);
    }
    assert.equal(typeof parse(text).job, 'object'); await assert.rejects(unpack(text));
  }
});

// ---- the rest ---------------------------------------------------------------------------------------------------------
test('a permit link carries the notes, and says no when one is missing, old or edited', async () => {
  const yard = garden(12), job = { ...fence(yard), x: 1.6 }, ask = toAsk(job, yard, spares(job, yard)), said = await askAll(ask, desks()), tokens = said.said.map(a => a.token), code = await pack(ask, tokens), pass = await unpack(code);
  assert.deepEqual(pass.tokens, tokens); assert.ok(code.length < 1300, `${code.length} characters`);
  assert.equal((await readPermit(pass, list, TODAY)).open, true); assert.equal((await readPermit(pass, list, '2027-01-06')).open, false);
  assert.equal((await readPermit({ ...pass, tokens: tokens.slice(1) }, list, TODAY)).open, false);
  assert.equal((await readPermit({ ...pass, ask: { ...pass.ask, depth_cm: 90 } }, list, TODAY)).open, false);
});
test('a changed line in the log shows', async () => {
  const log = new Log(); for (const w of ['asked', 'said', 'open']) log.add(w, [1]); await log.queue; assert.equal(await Log.check(log.lines), 0);
  const lines = structuredClone(log.lines); lines[1].args = [2]; assert.equal(await Log.check(lines), 2); assert.equal(await Log.check([log.lines[0], log.lines[2]]), 2);
});
test('plain descriptions in three languages, and no guessing', () => {
  const now = new Date('2026-12-27T12:00:00'), want = { kind: 'posts', count: 8, depth_cm: 80, tool: 'hand', from: '2027-01-02', to: '2027-01-03' };
  for (const t of [WORDS.en.sample, WORDS.ru.sample, WORDS.kk.sample, 'Eight fence posts on the left, 0.8 m deep, with a spade on Saturday and Sunday', 'забор слева, восемь столбов глубиной 0,8 м, вручную в субботу и воскресенье']) { const h = parse(t, now); assert.deepEqual({ ...h.job }, want, t); assert.equal(h.where, 'left', t); assert.deepEqual(h.missing, [], t); }
  assert.deepEqual(parse('plant an apple tree in the back yard', now).missing, ['depth_cm', 'from']); assert.deepEqual(parse('I want a gazebo', now).missing, ['kind', 'depth_cm', 'from']);
  assert.deepEqual(parse('a pond 3 by 2 m at the back, 60 cm deep, with a mini digger tomorrow', now).job, { kind: 'pond', depth_cm: 60, length_m: 3, width_m: 2, tool: 'machine', from: '2026-12-28', to: '2026-12-28' });
  for (const [t, cm] of [['a post hole 3 feet deep', 91], ['a trench 18 inches deep', 46], ['алдыңғы жақта тереңдігі 50 см траншея', 50]]) assert.equal(parse(t, now).job.depth_cm, cm, t);
  assert.equal(parse('a mailbox post by the street, 2 ft deep', now).job.count, 1); assert.equal(parse('алдыңғы жақта траншея', now).where, 'front');
});
test('an owner\'s table is read as QGIS writes it, and bad rows are named', () => {
  const { lines, problems } = readLines('wkt,depth_cm,note\r\n"LINESTRING (76.9 43.2, 76.91 43.2)",80,"a ""main"" pipe"\r\n"MULTILINESTRING ((1 2,3 4),(5 6,7 8))",60,\r\nPOINT(1 2),60,\r\n"LINESTRING(1 2,3 4)",,\r\n');
  assert.equal(lines.length, 4); assert.equal(lines[0].note, 'a "main" pipe'); assert.deepEqual(problems.map(p => p.slice(0, 5)), ['Row 4']);
  assert.deepEqual(readLines('wkt,depth_cm\n"LINESTRING(1 2,3 4)",-5\n"LINESTRING(1 2,3 4)",deep').problems.length, 2);
  assert.throws(() => readLines('a,b\n1,2'));
});
test('a line whose depth nobody knows counts for every hole', async () => {
  const yard = garden(12), job = { ...fence(yard), depth_cm: 5 }, gas = office('gas'); assert.equal((await gas.ask(toAsk(job, yard))).answer, 'clear', '5 cm deep, 60 cm above the pipe');
  gas.lines = gas.lines.map(l => ({ ...l, depth_cm: 0 })); assert.equal((await gas.ask(toAsk({ ...job, id: newId() }, yard))).answer, 'move'); assert.equal((await gas.ask(toAsk({ ...job, id: newId() }, yard))).max_depth_cm, undefined);
});

// ---- the real schoolyard: lyon/README.md ---------------------------------------------------------------------------
const lyon = () => {
  const town = json('lyon/owners.json'), desks = town.owners.filter(o => o.site).map(o => office(o.id)), ids = town.owners.map(o => o.id);
  return { yard: json('lyon/yard.json'), town, ids, ask: async ask => { const said = await Promise.all(desks.map(d => d.ask(ask))), got = (await Promise.all(said.map(a => readAnswer(a.token, town)))).map(r => r.answer); return { said, got, shape: await fingerprint(ask), lock: job => decide({ job: job.id, shape: said[0].shape, to: job.to }, ids, got, TODAY) }; } };
};
const tree = yard => ({ ...place(complete(parse(WORDS.en.real.sample, NOW).job), yard, ''), id: newId() });
test('the real yard: the fibre says no, 2.5 m to the west all four desks say yes, and the spade stays locked all the same', async () => {
  const { yard, ask } = lyon(), job = tree(yard), moves = spares(job, yard), first = await ask(toAsk(job, yard, moves));
  assert.deepEqual(first.said.map(a => a.answer), ['clear', 'clear', 'clear', 'move']); assert.equal(first.said[3].max_depth_cm, undefined, 'the open maps give no depth');
  const [best] = shared(moves, first.got); assert.deepEqual(best, [-2.5, 0]); assert.deepEqual(heading(job, best, yard), ['w']);
  const moved = { ...job, x: job.x + best[0] }, second = await ask(toAsk(moved, yard)), v = second.lock(moved);
  assert.deepEqual(second.said.map(a => a.answer), ['clear', 'clear', 'clear', 'clear']);
  assert.equal(v.open, false); assert.deepEqual(v.rows.filter(r => !r.open).map(r => [r.owner, r.why]), [['lyonwater', 'silent']]);
});
test('nobody can answer for an owner without a desk, whatever key they use', async () => {
  const { town, yard, ask } = lyon(), water = town.owners.find(o => o.id === 'lyonwater'), job = tree(yard); assert.equal(water.site, undefined); assert.deepEqual(water.keys, []);
  const { said } = await ask(toAsk(job, yard)); for (const id of ['lyongas', 'lyonfibre', 'gas']) assert.equal((await readAnswer(await sign({ ...said[0], token: undefined, owner: 'lyonwater' }, json(`owners/${id}/practice-key.json`)), town)).answer, undefined, id);
  const stranger = await newKeys('lyonwater-1'); assert.equal((await readAnswer(await sign({ ...said[0], token: undefined, owner: 'lyonwater' }, stranger.private), town)).why, 'unlisted');
});
test('a real ground has corners and many buildings, and the job stays between them', () => {
  const { yard } = lyon(), job = tree(yard), at = (x, y) => misfit({ ...job, x, y }, yard);
  assert.equal(misfit(job, yard), ''); assert.equal(at(100, 30), 'house'); assert.equal(at(1, 1), 'outside', 'inside the box around the ground, but not on it'); assert.equal(at(148, 35), 'house');
  assert.equal(inside([1, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]), true); assert.equal(inside([3, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]), false); assert.equal(gapTo([3, 1], [[0, 0], [2, 0], [2, 2], [0, 2]]), 1);
});
test('trying the whole yard gives the same answers as asking about one spot at a time', async () => {
  const { yard, town } = lyon(), job = tree(yard), open = town.owners.filter(o => o.site), fresh = () => open.map(o => office(o.id)), many = fresh();
  const all = await survey(job, yard, { desks: open.map(o => o.id), ask: ask => Promise.all(many.map(async d => ({ answer: await d.ask(ask) }))) }, () => {});
  assert.ok(all.length > 800); assert.ok(all.every(s => !misfit({ ...job, x: s.x, y: s.y }, yard)));
  let strict = 0; const one = fresh();
  for (const s of all.filter((_, i) => i % 7 === 0)) { const said = await Promise.all(one.map(d => d.ask(toAsk({ ...job, id: newId(), x: s.x, y: s.y }, yard)))), no = open.filter((_, i) => said[i].answer !== 'clear').map(o => o.id); if (no.length !== s.no.length) strict++; assert.ok(no.every(id => s.no.includes(id)), 'a spare place is never called fine when the spot itself is not'); }
  assert.ok(strict <= 2, 'and it is refused without need only within 2 cm of the rule');
  const best = choose(all, job, yard); assert.ok(best.length >= 5); assert.ok(best.every(s => all.find(a => a.x === s.x && a.y === s.y).no.length === 0));
  // The page reads the wish itself, in three languages, and an agent finds the spot that suits it at the top.
  for (const wish of ['I want it in the east, away from the buildings', 'Хочу на востоке, подальше от зданий', 'Шығыс жақта болсын']) assert.match(suits(best, wish)[0].part, /east/, wish);
  assert.equal(suits(best, 'в юго-западном углу')[0].part, 'south-west'); assert.match(suits(best, 'солтүстік-шығыста')[0].part, /north-east/);
  assert.equal(suits(best, 'far from the walls')[0].open, Math.max(...best.map(s => s.open))); assert.equal(suits(best, 'Yes, put it there and ask everyone again.'), null, 'no wish, no new order');
  assert.ok(best.every(s => s.metres_to_nearest_tree_crown >= 1.5), 'no agent offers a place among the roots of an old tree');
  const places = [{ metres: 1.25, ways: ['house'], metres_to_nearest_tree: 3.3 }, { metres: 2, ways: ['street', 'right'], metres_to_nearest_tree: 4.5 }, { metres: 2.5, ways: ['street', 'right'], metres_to_nearest_tree: 4.7 }];
  assert.equal(suitsStreet(places, 'The fence has to stay away from the apple tree.')[0].metres, 2.5); assert.equal(suitsStreet(places, 'правее, ближе к улице')[0].metres, 2);
  assert.equal(suitsStreet(places, 'үйге жақын')[0].metres, 1.25); assert.equal(suitsStreet(places, 'Where else could it go?'), null);
});
test('the page finds the place somebody agreed to by its distance and direction, and never guesses another one', () => {
  const at = (metres, en, ru) => ({ metres, toward: [en, ru] }), near = at(1.25, 'closer to the house', 'ближе к дому'), far = at(2.5, 'closer to the street, to the right', 'ближе к улице, правее'), left = at(2.5, 'closer to the street, to the left', 'ближе к улице, левее'), east = at(79, 'to the south-east', 'на юго-восток'), all = [far, near, left, east];
  assert.equal(named('The visitor agreed to 1.25 m closer to the house', all), near); assert.equal(named('согласен на 2,5 м ближе к улице, левее', all), left);
  assert.equal(named('79 m to the south\u2011east, 9.4 m from the nearest building and 1.25 m from a tree', all), east, 'the distance that is named first');
  assert.equal(named('Yes, that place is fine.', all), far, 'the one that was offered last'); assert.equal(named('3 m to the left', all), null); assert.equal(named('yes', []), null);
  assert.equal(named('no deeper than 40 cm', all, 40), 'depth'); assert.equal(named('Да, мельче', all, 40), 'depth'); assert.equal(named('2.5 m closer to the street, no deeper than 80 cm', all, 40), far); assert.equal(named('a smaller depth', all), far, 'no depth is on offer');
});
test('the examples in the contract still hold', async () => {
  for (const e of json('contract/examples.json')) {
    assert.equal(askProblem(e.ask), ''); assert.equal(await fingerprint(e.ask), e.shape, e.what);
    for (const id of IDS) { const said = await office(id).ask(e.ask); for (const f of ['answer', 'ok', 'until', 'max_depth_cm']) assert.equal(said[f], e.answers[id][f], `${e.what}: ${id} ${f}`); }
    assert.equal((await readAnswer(e.answers.gas.token, list)).answer.shape, e.shape);
  }
});
test('the three languages say the same things', () => {
  const keys = o => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v).map(x => `${k}.${x}`) : [k]).sort();
  for (const l of ['ru', 'kk']) assert.deepEqual(keys(WORDS[l]), keys(WORDS.en));
});
test('the files an owner publishes for the page hold no line', () => { const text = read('town/owners.json') + read('town/street.json'); assert.doesNotMatch(text, /LINESTRING|branch|depth/); assert.equal(holesOf(toAsk(fence(garden(12)), garden(12))).length, 8); assert.ok(unb64('AAAA')); });

test('an agent cannot make up a depth, and what was said wins over what it heard', () => {
  const now = new Date('2026-12-27T12:00:00'), job = { kind: 'posts', depth_cm: 80, count: 8 }, words = 'Eight fence posts along the left side, 80 cm deep, by hand, this weekend';
  const right = heard(words, { kind: 'posts', count: 8, depth_cm: 80, from: '2027-01-02', to: '2027-01-03', where: 'left' }, job, false, now); assert.deepEqual(right.words_win, []);
  const wrong = heard(words, { kind: 'posts', count: 5, depth_cm: 40, from: '2026-12-27', to: '2026-12-28' }, job, false, now);
  assert.deepEqual(wrong.part, right.part); assert.equal(wrong.where, 'left'); assert.deepEqual(wrong.words_win.sort(), ['count', 'depth_cm', 'from', 'to']);
  assert.match(heard('a trench on the right next Monday', { kind: 'trench', depth_cm: 60 }, job, true, now).reason, /how deep/);
  assert.match(heard('ten posts', { count: 10 }, job, false, now).reason, /how deep/, 'the depth of the page\'s own example is not the visitor\'s');
  assert.match(heard('make it work', { depth_cm: 30 }, job, true, now).reason, /how deep/); assert.match(heard('I want to dig', {}, job, false, now).reason, /what to dig/);
  assert.deepEqual(heard('make it ten posts', { count: 10 }, job, true, now).part, { count: 10, kind: 'posts' }); assert.deepEqual(heard('move it to Friday', {}, job, true, now).part, { from: '2027-01-01', to: '2027-01-01' });
  assert.deepEqual(heard(words, { kind: 'posts', from: 'this weekend' }, job, false, now).part, { ...right.part }); assert.equal(heard('a pond, 60 cm deep', { kind: 'pond', from: 'soon' }, job, false, now).part.from, undefined);
  const more = heard(words, { kind: 'posts', count: 8, gap_m: 1, depth_cm: 80 }, job, false, now); assert.deepEqual(more.made_up, ['gap_m'], 'nobody said how far apart'); assert.equal(more.part.gap_m, undefined);
  assert.equal(heard('A trench as wide as 40 cm, 50 cm deep', { kind: 'trench', width_m: .4, depth_cm: 50 }, job, true, now).part.width_m, .4); assert.deepEqual(heard('яма под дерево, полтора метра, глубина 60 см', { kind: 'tree', length_m: 1.2 }, job, true, now).made_up, ['length_m']);
  const spot = heard('a tree 2 m from the left border, 60 cm deep', { kind: 'tree', x: 2, y: 5 }, job, false, now); assert.equal(spot.where, ''); assert.equal(spot.part.x, 2);
  for (const t of ['Can I start digging now?', 'may I begin', 'Можно копать?', 'Қазуға бола ма?']) assert.ok(asks(t), t); for (const t of ['I am starting now', 'Начинаю копать', 'Қазуды бастаймын']) assert.ok(!asks(t), t);
});
test('a silent model is asked once more, and the first line that speaks is heard', async () => {
  const rest = ms => new Promise(done => setTimeout(done, ms)), say = text => new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: text }] })}\n\n`), waits = [30, 30];
  // Each line of the plan: how long it stays silent, and what it says then. null never answers.
  const model = plan => { const calls = []; return { calls, ask: async signal => { const [quiet, word] = plan[calls.length], me = { hung: false }; calls.push(me); signal.addEventListener('abort', () => { me.hung = true; }); return new Response(new ReadableStream({ async start(out) { out.enqueue(say({ reasoning_content: 'hm' })); await (quiet === null ? new Promise(() => {}) : rest(quiet)); if (me.hung) return; out.enqueue(say({ content: word })); await rest(5); out.enqueue(say({ content: ' and more' })); out.close(); } })); } }; };
  const read = async reply => [...(await reply.text()).matchAll(/"content":"([^"]*)"/g)].map(m => m[1]).join('');
  const quick = model([[5, 'one']]); assert.equal(await read(await sooner(quick.ask, { waits })), 'one and more'); assert.equal(quick.calls.length, 1, 'a quick answer is asked for once');
  const slow = model([[null, ''], [5, 'two']]); assert.equal(await read(await sooner(slow.ask, { waits })), 'two and more'); assert.deepEqual(slow.calls.map(c => c.hung), [true, false]);
  const late = model([[45, 'one'], [200, 'two'], [200, 'three']]); assert.equal(await read(await sooner(late.ask, { waits })), 'one and more', 'the first one may still win');
  const refusal = await sooner(async () => new Response('used up', { status: 429 }), { waits }); assert.equal(refusal.status, 429); assert.equal(await refusal.text(), 'used up');
  const stop = new AbortController(), never = sooner(model([[null, ''], [null, ''], [null, '']]).ask, { waits, signal: stop.signal }); setTimeout(() => stop.abort(new Error('steered')), 10); await assert.rejects(never, /steered/);
  await assert.rejects(sooner(async () => { throw new Error('no network'); }, { waits }), /no network/);
});
