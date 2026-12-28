// The same way of asking on real ground: every primary school ground in greater Lyon, and the lines that the gas, power,
// heat and fibre networks publish there. For each ground, trees are tried on random spots of open ground.
//   node eval/schools.mjs [trees per ground] [seed]        writes eval/schools.json
// The lines are the open maps of December 2026 (lyon/README.md). They show mains, not every branch, and no water at all.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { around, holesOf } from '../contract/dig.js';
import { complete, gapTo, misfit, toAsk } from '../js/job.js';
import { shared, spares } from '../js/moves.js';
import { near } from '../js/near.js';
import { judge } from '../owners/kit/answer.js';
import { dice } from '../town/dice.js';

const K = Number(process.argv[2]) || 500, seed = Number(process.argv[3]) || 1, measure = near(), IDS = ['gas', 'power', 'heat', 'fibre'];
const RULES = { hand_m: .5, machine_m: 1.5, map_error_m: 1.5, over_cm: 30, person_m: 3, days: 14, per_day: 1e9, tell_depth: false };
const data = JSON.parse(gunzipSync(readFileSync(new URL('../lyon/schools.json.gz', import.meta.url)))), m = p => p.map(v => v / 100);
const WALL = 2;                                                            // metres between a tree and a building
const bounds = r => [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))];
// Does the pit itself lie over a line on the map?
function over(ask, lines) {
  const { flat } = around(holesOf(ask)[0][0]), ring = holesOf(ask)[0].map(flat);
  const parts = lines.flatMap(l => { const p = l.path.map(flat); return p.slice(1).map((b, i) => ({ a: p[i], b, depth_cm: 0, keep_m: .03 })); }).filter(l => Math.min(l.a[0], l.b[0]) < 9 && Math.max(l.a[0], l.b[0]) > -9 && Math.min(l.a[1], l.b[1]) < 9 && Math.max(l.a[1], l.b[1]) > -9);
  return parts.length > 0 && measure([ring], parts, [[0, 0]], ask.depth_cm, 0)[0] < 0;
}

const zero = () => Object.fromEntries(IDS.map(id => [id, 0]));
function survey(map_error_m) {
  const roll = dice(seed), rules = { ...RULES, map_error_m }, c = { trees: 0, over: 0, no: 0, saved: 0, move_m: 0, by: zero(), alone: zero(), grounds: zero(), owners: [0, 0, 0, 0, 0] };
  for (const g of data.grounds) {
    const outline = g.outline.map(r => r.map(m)), houses = g.houses.map(r => r.map(m)), [x0, y0, x1, y1] = bounds(outline.flat()), { back } = around(g.origin);
    const yard = { origin: g.origin, w: x1, d: y1, outline, houses }, lines = Object.fromEntries(IDS.map(id => [id, g.lines[id].map(l => ({ path: l.path.map(p => back(m(p))), depth_cm: 0 }))]));
    const open = job => !misfit(job, yard) && houses.every(h => gapTo([job.x, job.y], h) > WALL), present = new Set();
    for (let k = 0, tries = 0; k < K && tries < K * 60; tries++) {
      const job = { ...complete({ kind: 'tree', length_m: 1.5, width_m: 1.5, depth_cm: 80, tool: 'hand', from: '2027-02-06', to: '2027-02-06' }), x: x0 + roll() * (x1 - x0), y: y0 + roll() * (y1 - y0), id: 'J-TEST' };
      if (!open(job)) continue;
      k++; c.trees++;
      const say = moves => { const ask = toAsk(job, yard, moves); return IDS.map(id => ({ ask, ...judge(ask, { id, rules }, lines[id], measure, { today: '2026-12-29' }) })); }, no = say([]).filter(a => a.answer !== 'clear');
      if (!no.length) continue;
      c.no++; no.forEach(a => { c.by[a.owner]++; present.add(a.owner); });
      if (no.length === 1) c.alone[no[0].owner]++;
      if (over(no[0].ask, IDS.flatMap(id => lines[id]))) c.over++;
      const moves = spares(job, yard).filter(([dx, dy]) => open({ ...job, x: job.x + dx, y: job.y + dy })), best = shared(moves, say(moves))[0];
      if (best) { c.saved++; c.move_m += Math.hypot(...best); }
    }
    c.owners[present.size]++; present.forEach(id => c.grounds[id]++);
  }
  const pct = (a, b) => +(100 * a / b).toFixed(1), each = o => Object.fromEntries(IDS.map(id => [id, pct(o[id], c.no)]));
  return {
    trees: c.trees, some_owner_says_no: c.no, some_owner_says_no_pct: pct(c.no, c.trees), pit_right_over_a_line_pct: pct(c.over, c.trees),
    of_these_exactly_one_owner_says_no_pct: pct(IDS.reduce((s, id) => s + c.alone[id], 0), c.no), of_these_says_no_pct: each(c.by),
    of_these_missed_when_only_this_owner_is_asked_pct: Object.fromEntries(IDS.map(id => [id, pct(c.no - c.by[id], c.no)])),
    of_these_missed_when_everyone_but_this_owner_is_asked_pct: each(c.alone),
    of_these_saved_by_one_round_and_a_move_up_to_3_m_pct: pct(c.saved, c.no), mean_move_m: +(c.move_m / c.saved).toFixed(2),
    grounds_where_this_many_owners_say_no_somewhere: Object.fromEntries(c.owners.map((n, i) => [i, n])), grounds_where_this_owner_says_no_somewhere: c.grounds,
  };
}
const started = Date.now(), result = { grounds: data.grounds.length, open_maps_of: data.made, trees_per_ground: K, seed, room_m: RULES.hand_m, map_off_by_1_5_m: survey(1.5), map_off_by_0_5_m: survey(.5) };
console.log(JSON.stringify(result, null, 1), `${((Date.now() - started) / 1000).toFixed(0)} s`);
if (K >= 500 && seed === 1) writeFileSync(new URL('schools.json', import.meta.url), JSON.stringify(result, null, 1) + '\n');
