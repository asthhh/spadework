// 20,000 holes in a made-up town of 800 yards, asked and answered by the very code the site runs.
//   node eval/holes.mjs [holes] [seed]        writes eval/holes.json
// It shows that the way of asking works. It is no forecast of accidents: town, holes and lateness are invented.
import { writeFileSync } from 'node:fs';
import { around, holesOf } from '../contract/dig.js';
import { complete, holes, misfit, toAsk } from '../js/job.js';
import { shallower, shared, spares } from '../js/moves.js';
import { near } from '../js/near.js';
import { judge } from '../owners/kit/answer.js';
import { json, IDS } from '../tests/helpers.mjs';
import { dice, makeStreet, ORIGIN, PLOT } from '../town/make.mjs';

const N = Number(process.argv[2]) || 20000, seed = Number(process.argv[3]) || 1, roll = dice(seed), pick = (a, b) => a + roll() * (b - a);
const street = makeStreet(800, roll), { back } = around(ORIGIN), measure = near(), owners = Object.fromEntries(IDS.map(id => [id, json(`owners/${id}/owner.json`)]));
const maps = Object.fromEntries(IDS.map(id => [id, street.lines[id].map(l => ({ ...l, path: l.path.map(back), from: Math.min(...l.path.map(p => p[0])), to: Math.max(...l.path.map(p => p[0])) }))]));
const local = (id, x) => maps[id].filter(l => l.to > x - 40 && l.from < x + PLOT.w + 40);
const gauss = () => Math.sqrt(-2 * Math.log(roll() + 1e-12)) * Math.cos(2 * Math.PI * roll());

function yardOf(p) { return { origin: back([p.x, 0]), w: PLOT.w, d: PLOT.d, house: { ...p.house, x: p.house.x - p.x }, trees: [] }; }
function draw(yard) {
  const t = roll(), kind = t < .35 ? 'posts' : t < .6 ? 'tree' : t < .78 ? 'trench' : t < .92 ? 'hole' : 'pond', size = { posts: { count: Math.round(pick(4, 11)) }, tree: {}, trench: { length_m: pick(3, 10) }, hole: { length_m: pick(1, 4), width_m: pick(1, 3) }, pond: { length_m: pick(2, 5), width_m: pick(1.5, 3) } }[kind];
  for (;;) {
    const side = roll(), job = { ...complete({ kind, ...size, depth_cm: Math.round({ posts: pick(60, 90), tree: pick(45, 80), trench: pick(45, 80), hole: pick(30, 80), pond: pick(50, 120) }[kind] / 5) * 5, tool: roll() < .7 ? 'hand' : 'machine', from: '2027-01-02', to: '2027-01-03' }), id: 'J-TEST' };
    if (kind === 'posts') Object.assign(job, side < .4 ? { turn: 90, x: roll() < .5 ? .35 : PLOT.w - .35, y: pick(9, 21) } : side < .8 ? { turn: 0, x: pick(8, 14), y: .35 } : { turn: 0, x: pick(8, 14), y: PLOT.d - .35 });
    else Object.assign(job, { turn: roll() < .5 ? 0 : 90, x: pick(0, PLOT.w), y: pick(0, PLOT.d) });
    if (!misfit(job, yard)) return job;
  }
}
// Does the hole itself go through a line? A pipe is taken as 3 cm around its middle.
function hits(ask, lines) {
  const { flat } = around(holesOf(ask)[0][0]), rings = holesOf(ask).map(r => r.map(flat));
  const parts = lines.flatMap(l => { const p = l.path.map(flat); return p.slice(1).map((b, i) => ({ a: p[i], b, depth_cm: l.depth_cm, keep_m: .03 })); });
  return measure(rings, parts, [[0, 0]], ask.depth_cm, 0)[0] < 0;
}
const count = { holes: N, blind: 0, late: 0, lateAny: 0, refused: 0, movedOk: 0, depthOk: 0, stuck: 0, open: 0, openHits: 0, badMove: 0, move_m: 0, tooClose: Object.fromEntries(IDS.map(i => [i, 0])) }, opened = [];
const start = Date.now();
for (let i = 0; i < N; i++) {
  const p = street.plots[Math.floor(roll() * street.plots.length)], yard = yardOf(p), job = draw(yard), around1 = Object.fromEntries(IDS.map(id => [id, local(id, p.x)])), all = IDS.flatMap(id => around1[id]);
  const say = (j, moves) => { const ask = toAsk(j, yard, moves); return IDS.map(id => ({ ask, ...judge(ask, owners[id], around1[id], measure, { today: '2026-12-27' }) })); };
  const moves = spares(job, yard), said = say(job, moves), ask = said[0].ask, blind = hits(ask, all);
  if (blind) count.blind++;
  // What if silence counted as a yes, and each owner were late one time in ten?
  const quiet = IDS.map(() => roll() < .1);
  if (quiet.some(Boolean)) count.lateAny++;
  if (blind && said.every((a, k) => quiet[k] || a.answer === 'clear')) count.late++;
  let final = job;
  const no = said.filter(a => a.answer !== 'clear');
  if (no.length) {
    count.refused++; no.forEach(a => count.tooClose[a.owner]++);
    const best = shared(moves, said)[0], depth = shallower(said);
    if (best) { count.movedOk++; count.move_m += Math.hypot(...best); final = { ...job, x: job.x + best[0], y: job.y + best[1] }; } else if (depth) { count.depthOk++; final = { ...job, depth_cm: depth }; } else { count.stuck++; final = null; }
    if (final && !say(final, []).every(a => a.answer === 'clear')) { count.badMove++; final = null; }
  }
  if (final) { const done = toAsk(final, yard); count.open++; if (hits(done, all)) count.openHits++; opened.push([done, all]); }
}
// The owners' maps are never exact. Shift every real line away from its map and look again at the holes that were allowed.
const wrong = {};
for (const error of [.1, .2, .3, .5]) {
  let bad = 0;
  for (const [ask, lines] of opened) { const { back: to, flat } = around(holesOf(ask)[0][0]); if (hits(ask, lines.map(l => { const s = [gauss() * error, gauss() * error]; return { ...l, path: l.path.map(q => { const [x, y] = flat(q); return to([x + s[0], y + s[1]]); }) }; }))) bad++; }
  wrong[`${error} m`] = bad;
}
const pct = (a, b = N) => +(100 * a / b).toFixed(2), result = {
  holes: N, seed, yards: street.plots.length, lines: IDS.reduce((s, id) => s + maps[id].length, 0),
  digging_without_asking_hits_a_line_pct: pct(count.blind),
  taking_silence_as_yes_when_owners_are_late_1_in_10_still_hits_1_in: Math.round(N / count.late),
  some_owner_late_pct: pct(count.lateAny),
  refused_as_drawn_pct: pct(count.refused), refused_by_pct: Object.fromEntries(IDS.map(i => [i, pct(count.tooClose[i])])),
  refused_then_saved_by_one_round_and_a_move_up_to_3_m_pct: pct(count.movedOk, count.refused), mean_move_m: +(count.move_m / count.movedOk).toFixed(2),
  refused_then_saved_only_by_digging_shallower_pct: pct(count.depthOk, count.refused), refused_and_stuck_pct: pct(count.stuck, count.refused),
  moves_the_owners_took_back_in_the_second_round: count.badMove, unlocked: count.open, unlocked_and_hit_a_line_on_the_map: count.openHits,
  unlocked_but_hit_because_the_map_was_off_by_1_sigma_pct: Object.fromEntries(Object.entries(wrong).map(([k, v]) => [k, pct(v, opened.length)])),
};
console.log(result, `${((Date.now() - start) / 1000).toFixed(0)} s`);
if (N >= 20000 && seed === 1) writeFileSync(new URL('holes.json', import.meta.url), JSON.stringify(result, null, 1) + '\n');
