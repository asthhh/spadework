// What an owner says to one question. This runs on the owner's side and is the only code that sees the owner's map.
// Out goes one word, a last day, and which of the asker's spare places are fine. Never where a line is.
import { ANSWER, askProblem, around, holesOf, middle } from '../../contract/dig.js';

export const plusDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const enough = room => Math.round(room * 1000) >= 0;                      // to the millimetre, the same in every language

// rules: hand_m and machine_m are the room this owner wants, map_error_m how far its map may be off, over_cm how much
// ground must stay above a deeper line, person_m the room around a line only a person may answer for, days how long a yes lives.
export function judge(ask, { id, rules }, lines, measure, { today, holds = [] }) {
  const problem = askProblem(ask) || (ask.to < today ? 'These days are over. Choose new ones.' : '');
  if (problem) return { refused: 'question', say: problem };
  const centre = middle(ask), { flat } = around(centre);
  const holes = holesOf(ask).map(ring => ring.map(flat)), moves = [[0, 0], ...(ask.spares || [])];
  const pieces = person => lines.filter(l => !!l.person === person).flatMap(l => {
    const path = l.path.map(flat);
    return path.slice(1).map((b, i) => ({ a: path[i], b, depth_cm: l.depth_cm, keep_m: person ? rules.person_m : rules[`${ask.tool}_m`] + rules.map_error_m }));
  }).filter(nearby);
  const ours = pieces(false), big = pieces(true);
  const held = holds.some(h => Math.hypot(...flat(h.at)) < h.radius_m);
  const room = depth => measure(holes, ours, moves, depth, rules.over_cm);
  const guarded = big.length ? measure(holes, big, moves, 1e5, 0) : moves.map(() => 1);
  // A spare place needs 2 cm more than the hole itself, so that rounding its corners later cannot turn a tick into a no.
  const fine = room(ask.depth_cm).map((r, i) => enough(r - (i ? .02 : 0)) && enough(guarded[i] - (i ? .02 : 0)) && !held);
  const answer = fine[0] ? 'clear' : held || !enough(guarded[0]) ? 'visit' : 'move';
  const out = { v: ANSWER, owner: id, job: ask.job, answer, ok: fine.slice(1).map(Number).join(''), until: [plusDays(ask.to, 2), plusDays(today, rules.days)].sort()[0] };
  if (answer === 'move' && rules.tell_depth) {                           // would the same hole be fine if it were shallower?
    const here = depth => measure(holes, ours, [[0, 0]], depth, rules.over_cm)[0];
    for (let depth = Math.ceil(ask.depth_cm / 5) * 5 - 5; depth >= 15; depth -= 5) if (enough(here(depth))) { out.max_depth_cm = depth; break; }
  }
  return out;
}
const nearby = l => Math.min(l.a[0], l.b[0]) < 90 && Math.max(l.a[0], l.b[0]) > -90 && Math.min(l.a[1], l.b[1]) < 90 && Math.max(l.a[1], l.b[1]) > -90;
