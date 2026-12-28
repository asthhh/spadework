// Where else could the hole go? The page sends every owner the same list of nearby places with the question. Each owner
// ticks the ones that are fine for its own lines, and the page keeps the places that all of them ticked.
// One round of questions, and still nobody has said where a line is.
import { cm, misfit } from './job.js';

const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
export function spares(job, yard) {
  const out = [];
  for (const far of STEPS) for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, move = [cm(far * Math.cos(a)), cm(far * Math.sin(a))];
    if (!misfit({ ...job, x: job.x + move[0], y: job.y + move[1] }, yard)) out.push(move);
  }
  return out;
}

// The places every owner ticked, nearest first, straight moves before slanted ones.
export function shared(moves, answers) {
  const far = m => Math.hypot(...m), slant = m => Number(Math.abs(m[0]) > .01 && Math.abs(m[1]) > .01);
  return moves.filter((_, i) => answers.length && answers.every(a => a.ok?.[i] === '1')).sort((a, b) => far(a) - far(b) || slant(a) - slant(b));
}

// The deepest hole all owners accept where it is now, or null when some owner needs something else.
export function shallower(answers) {
  const no = answers.filter(a => a.answer !== 'clear');
  return no.length && no.every(a => a.answer === 'move' && a.max_depth_cm) ? Math.min(...no.map(a => a.max_depth_cm)) : null;
}

// Which way a move goes, for a person standing in the garden: towards the house, the street, the back, left or right.
// On a real ground the photo has north at the top, so there the answer is a point of the compass.
export function heading(job, [dx, dy], yard) {
  if (yard.outline) return [['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]];
  const h = yard.house, to = [Math.min(Math.max(job.x, h.x), h.x + h.w) - job.x, Math.min(Math.max(job.y, h.y), h.y + h.d) - job.y];
  const turn = (a, b) => (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b) || 1);
  if (Math.hypot(...to) > .5 && turn(to, [dx, dy]) > .9) return ['house'];
  const out = [];
  if (Math.abs(dy) > .01) out.push(dy > 0 ? 'back' : 'street');
  if (Math.abs(dx) > .01) out.push(dx > 0 ? 'right' : 'left');
  return out;
}
