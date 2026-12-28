// A digging job in one garden, in metres from the garden's front left corner: x to the right, y away from the street.
import { ASK, around } from '../contract/dig.js';

export const KINDS = {
  posts: { count: 8, gap_m: 2.4, width_m: 0.4, depth_cm: 80, turn: 90 },
  tree: { length_m: 1, width_m: 1, depth_cm: 60, round: true },
  trench: { length_m: 6, width_m: 0.4, depth_cm: 60, turn: 90 },
  pond: { length_m: 3, width_m: 2, depth_cm: 60, round: true },
  hole: { length_m: 1, width_m: 1, depth_cm: 50 },
};
const between = (v, a, b) => Math.min(Math.max(v, a), b);
// A job number: six characters for this browser, three for the job. It is all an owner ever learns about who asks, and
// the practice servers use the first part to give every visitor a street of their own.
let mine = '';
const some = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b % 32]).join('');
export function newId() {
  if (!mine) { mine = some(6); try { const kept = localStorage.getItem('spadework.me'); if (/^[0-9A-Z]{6}$/.test(kept)) mine = kept; else localStorage.setItem('spadework.me', mine); } catch { /* a new one per visit, then */ } }
  return `J-${mine}${some(3)}`;
}

// Fills the gaps of a described job from its kind, and keeps every number in a sensible range.
export function complete(part, base = {}) {
  const kind = KINDS[part.kind] ? part.kind : base.kind || 'posts', from = kind === base.kind ? base : {};
  const job = { x: 0, y: 0, turn: 0, tool: 'hand', ...KINDS[kind], ...from, tool: base.tool || 'hand', from: base.from, to: base.to, ...strip(part), kind };
  delete job.round;
  if (kind === 'posts') { job.count = Math.round(between(job.count, 1, 24)); job.gap_m = between(job.gap_m, 0.6, 6); job.width_m = between(job.width_m, 0.15, 1); delete job.length_m; }
  else { job.length_m = between(job.length_m, 0.2, 25); job.width_m = between(job.width_m, 0.15, 12); delete job.count; delete job.gap_m; }
  job.depth_cm = Math.round(between(job.depth_cm, 5, 600));
  if (job.to < job.from) job.to = job.from;
  return job;
}
const strip = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));

// The holes as rings of corners. A row of posts is a row of small holes, not one long trench.
export function holes(job) {
  const a = job.turn * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), at = (u, v) => [job.x + c * u - s * v, job.y + s * u + c * v];
  const box = (u, l, w) => [[-l, -w], [l, -w], [l, w], [-l, w]].map(([p, q]) => at(u + p / 2, q / 2));
  if (job.kind === 'posts') return Array.from({ length: job.count }, (_, i) => box((i - (job.count - 1) / 2) * job.gap_m, job.width_m, job.width_m));
  if (KINDS[job.kind].round) return [Array.from({ length: 16 }, (_, i) => at(job.length_m / 2 * Math.cos(i * Math.PI / 8), job.width_m / 2 * Math.sin(i * Math.PI / 8)))];
  return [box(0, job.length_m, job.width_m)];
}

// Why a job does not fit in this garden: 'outside', 'house', or '' when it fits. A practice yard is one rectangle with one
// house. A real ground (yard.outline) has corners where it has them, and as many buildings as it has.
export function misfit(job, yard) {
  const corners = holes(job).flat(), h = yard.house;
  const sides = holes(job).flatMap(ring => ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]; return [0, .25, .5, .75].map(t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }));
  if (yard.outline) return sides.some(p => !yard.outline.some(r => inside(p, r))) ? 'outside' : sides.some(p => yard.houses.some(r => inside(p, r))) ? 'house' : '';
  if (corners.some(([x, y]) => x < -0.01 || y < -0.01 || x > yard.w + 0.01 || y > yard.d + 0.01)) return 'outside';
  const solid = job.kind === 'posts' ? corners : sides;
  return solid.some(([x, y]) => x > h.x && x < h.x + h.w && y > h.y && y < h.y + h.d) ? 'house' : '';
}
export function inside([x, y], ring) {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = [ring[i], ring[j]]; if (a[1] > y !== b[1] > y && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) is = !is; }
  return is;
}
// Metres from a point to the nearest side of a ring.
export const gapTo = ([x, y], ring) => Math.min(...ring.map((a, i) => { const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); }));
// Metres from a point to the nearest tree crown that the photo of a real ground shows (lyon/crowns.py): a mark is a square metre.
export function crownGap([x, y], crowns) {
  let far = Infinity;
  crowns.forEach((row, j) => { for (let i = row.indexOf('#'); i >= 0; i = row.indexOf('#', i + 1)) far = Math.min(far, Math.hypot(Math.max(i - x, x - i - 1, 0), Math.max(j - y, y - j - 1, 0))); });
  return far;
}
// Pushes a dragged job back inside the fence line of the garden. The house stays the visitor's problem: misfit() says so.
export function keepIn(job, yard) {
  const xs = holes(job).flat().map(p => p[0]), ys = holes(job).flat().map(p => p[1]);
  const push = (lo, hi, max) => lo < 0 ? -lo : hi > max ? max - hi : 0;
  return { ...job, x: cm(job.x + push(Math.min(...xs), Math.max(...xs), yard.w)), y: cm(job.y + push(Math.min(...ys), Math.max(...ys), yard.d)) };
}
export const cm = v => Math.round(v * 100) / 100;

// The question every owner gets. Nothing about the person who digs is in it.
export function toAsk(job, yard, spares = []) {
  const { back } = around(yard.origin), ring = hole => { const r = hole.map(back); return [[...r, r[0]]]; };
  return { v: ASK, job: job.id, shape: { type: 'MultiPolygon', coordinates: holes(job).map(ring) }, depth_cm: job.depth_cm, tool: job.tool, from: job.from, to: job.to, spares };
}

// A place in the garden for words such as "along the left side".
export function place(job, yard, where) {
  if (yard.spots) { const [x, y] = yard.spots[where] || yard.start; return keepIn({ ...job, turn: 0, x, y }, yard); }
  const row = job.kind === 'posts' || job.kind === 'trench', long = job.kind === 'posts' ? (job.count - 1) * job.gap_m + job.width_m : job.length_m, off = Math.max(job.width_m / 2, 0.15) + 0.15;
  const h = yard.house, middleY = Math.min(long / 2 + 1.8, yard.d / 2), side = { left: off, right: yard.w - off };
  if (row && side[where] !== undefined) return keepIn({ ...job, turn: 90, x: side[where], y: middleY }, yard);
  if (row) return keepIn({ ...job, turn: 0, x: yard.w / 2, y: where === 'back' ? yard.d - off : off }, yard);
  const spots = { left: [h.x / 2, 6], right: [Math.min(h.x + h.w + 1.6, yard.w - 1.4), 5], front: [h.x / 2 + 1, h.y / 2], back: [yard.w / 2, yard.d - 5] };
  const [x, y] = spots[where] || spots.back;
  return keepIn({ ...job, turn: 0, x, y }, yard);
}
