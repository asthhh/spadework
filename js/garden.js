// Draws the garden from above. World units are metres, x right and y away from the street; screen() turns them into pixels.
// Nothing here knows about pipes: the reveal layer gets its lines from the owners after the lock has opened.
import { dice } from '../town/dice.js';
import { holes, cm, keepIn } from './job.js';

const NS = 'http://www.w3.org/2000/svg';
export const node = (tag, attrs = {}, parent = null, text = null) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
  if (text !== null) n.textContent = text;
  parent?.append(n);
  return n;
};
const path = pts => 'M' + pts.map(p => p.map(v => +v.toFixed(3)).join(' ')).join('L');
const ring = pts => path(pts) + 'Z';
const rect = (x, y, w, h) => ring([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

export class Garden {
  constructor(svg, { onMove, onDrop, onTurn }) {
    Object.assign(this, { svg, onMove, onDrop, onTurn });
    this.world = node('g', { class: 'world' }, svg);
    this.scene = node('g', {}, this.world); this.under = node('g', { class: 'under' }, this.world);
    this.houses = node('g', { class: 'houses' }, this.world); this.trees = node('g', {}, this.world); this.marks = node('g', { class: 'marks' }, this.world);
    this.notes = node('g', { class: 'notes' }, svg);
    this.view = { s: 30, tx: 0, ty: 0 };
    new ResizeObserver(() => this.fit()).observe(svg);
    this.#dragging();
  }

  // ---- the picture ---------------------------------------------------------------------------------------------------
  show(yard, neighbours) {
    this.yard = yard;
    this.scene.replaceChildren(); this.houses.replaceChildren(); this.trees.replaceChildren(); this.under.replaceChildren();
    const g = this.scene, roll = dice(yard.number * 97), { w, d } = yard;
    node('rect', { x: -40, y: -20, width: 100, height: 80, class: 'grass-far' }, g);
    for (let i = 0; i < 20; i++) node('rect', { x: i * w / 20, y: 0, width: w / 20 + .01, height: d, class: i % 2 ? 'mown-a' : 'mown-b' }, g);
    for (let i = 0; i < 260; i++) { const x = roll() * w, y = roll() * d, l = .1 + roll() * .12; node('path', { d: `M${x} ${y}q.03 ${l} ${(roll() - .5) * .14} ${l * 1.5}`, class: 'blade' }, g); }
    // the street
    node('rect', { x: -40, y: -20, width: 100, height: 17.4, class: 'road' }, g);
    node('rect', { x: -40, y: -2.6, width: 100, height: 2.6, class: 'pavement' }, g);
    for (let x = -40; x < 60; x += 1.3) node('path', { d: `M${x} -2.45V0`, class: 'joint' }, g);
    node('path', { d: 'M-40 -1.25H60', class: 'joint' }, g);
    node('rect', { x: -40, y: -2.75, width: 100, height: .18, class: 'kerb' }, g);
    node('path', { d: 'M-40 -6.4H60', class: 'lane' }, g);
    // neighbours and this house
    for (const n of neighbours) this.#house(this.houses, n.house, n.door, false);
    this.#house(this.houses, yard.house, yard.door, true);
    node('path', { d: `M${w} .4V${d}`, class: 'hedge' }, g);
    for (let y = .6; y < d; y += .42) node('circle', { cx: w + (roll() - .5) * .3, cy: y, r: .26 + roll() * .1, class: roll() < .5 ? 'leaf-a' : 'leaf-b' }, g);
    node('path', { d: `M0 0V${d}`, class: 'border-line' }, g);
    for (const y of [0, d / 3, 2 * d / 3, d]) node('circle', { cx: 0, cy: y, r: .13, class: 'stone' }, g);
    // a bed of vegetables behind the house, and flowers in front of it
    const bed = { x: 1.4, y: d - 6.2, w: 4.4, h: 3 };
    node('path', { d: rect(bed.x, bed.y, bed.w, bed.h), class: 'soil-bed' }, g);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) node('circle', { cx: bed.x + .4 + k * .45, cy: bed.y + .35 + i * .58, r: .13 + roll() * .06, class: i % 2 ? 'cabbage' : 'carrot' }, g);
    for (let i = 0; i < 34; i++) { const x = yard.house.x + .3 + roll() * (yard.house.w - .6); if (Math.abs(x - yard.door) > .9) node('circle', { cx: x, cy: yard.house.y - .25 - roll() * .55, r: .1 + roll() * .07, class: `flower-${i % 3}` }, g); }
    for (const t of yard.trees) this.#tree(t, roll);
    this.#cat(g, yard.house.x - 2.1, yard.house.y + 3.2);
    this.fit();
  }

  #house(g, h, door, main) {
    const { x, y, w, d } = h, over = .35, X = x - over, Y = y - over, W = w + 2 * over, D = d + 2 * over, r = D * .42;
    node('path', { d: ring([[X, Y], [X + 1.5, Y + 1.7], [X + W + 1.5, Y + 1.7], [X + W + 1.5, Y + D + 1.7], [X + 1.5, Y + D + 1.7], [X, Y + D]]), class: 'shade' }, g);
    if (door) for (let i = 0, y0 = 0; y0 < y - .5; i++, y0 += .78) node('rect', { x: door - .5 + (i % 2 ? .05 : -.05), y: y0 + .06, width: 1, height: .64, rx: .1, class: 'slab' }, g);
    const A = [X, Y], B = [X + W, Y], C = [X + W, Y + D], E = [X, Y + D], L = [X + r, Y + D / 2], R = [X + W - r, Y + D / 2], tone = main ? '' : ' quiet';
    node('path', { d: ring([A, B, R, L]), class: 'roof-s' + tone }, g); node('path', { d: ring([E, C, R, L]), class: 'roof-n' + tone }, g);
    node('path', { d: ring([A, L, E]), class: 'roof-w' + tone }, g); node('path', { d: ring([B, R, C]), class: 'roof-e' + tone }, g);
    for (let k = 1; k < 9; k++) { const t = k / 9; node('path', { d: path([[X + r * t, Y + D / 2 * t], [X + W - r * t, Y + D / 2 * t]]) + path([[X + r * t, Y + D - D / 2 * t], [X + W - r * t, Y + D - D / 2 * t]]), class: 'tiles' }, g); }
    node('path', { d: path([A, L, R, B]) + path([E, L]) + path([C, R]), class: 'ridge' }, g);
    node('rect', { x: X + W * .68, y: Y + D * .58, width: .8, height: .8, class: 'chimney' }, g); node('rect', { x: X + W * .68 + .2, y: Y + D * .58 + .2, width: .4, height: .4, class: 'flue' }, g);
    node('rect', { x: X + W * .36, y: Y + D * .2, width: 1, height: 1.2, class: 'skylight' }, g);
    if (door) node('rect', { x: door - .85, y: Y - .5, width: 1.7, height: .75, rx: .08, class: 'porch' }, g);
  }
  #tree(t, roll) {
    const g = this.trees, blob = (cx, cy, r, cls) => { const n = 9, pts = Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, k = r * (.86 + roll() * .26); return [cx + k * Math.cos(a), cy + k * Math.sin(a)]; }); node('path', { d: smooth(pts), class: cls }, g); };
    blob(t.x + t.r * .45, t.y + t.r * .5, t.r, 'shade'); blob(t.x, t.y, t.r, 'crown-a'); blob(t.x - t.r * .12, t.y - t.r * .1, t.r * .74, 'crown-b'); blob(t.x - t.r * .22, t.y - t.r * .22, t.r * .42, 'crown-c');
    if (t.r > 1.7) for (let i = 0; i < 9; i++) { const a = roll() * 6.28, k = t.r * (.2 + roll() * .62); node('circle', { cx: t.x + k * Math.cos(a), cy: t.y + k * Math.sin(a), r: .11, class: 'apple' }, g); }
  }
  #cat(g, x, y) {
    const c = node('g', { class: 'cat', transform: `translate(${x} ${y}) rotate(35)` }, g);
    node('path', { d: 'M-.32 0C-.6 .1 -.72 .32 -.6 .5', class: 'tail' }, c); node('ellipse', { rx: .34, ry: .18 }, c); node('circle', { cx: .38, cy: .02, r: .13 }, c);
    node('path', { d: 'M.36 .13l.1 .1l.04 -.12zM.36 -.09l.1 -.1l.04 .12z' }, c);
  }

  // ---- the hole ------------------------------------------------------------------------------------------------------
  draw(job, { ghost = null, open = false, label = '', move = null, moveLabel = '' } = {}) {
    this.job = job; this.extra = { ghost, open, label, move, moveLabel };
    const g = this.marks; g.replaceChildren(); this.notes.replaceChildren();
    g.setAttribute('class', 'marks' + (open ? ' open' : ''));
    if (move) {
      const at = holes({ ...job, x: job.x + move[0], y: job.y + move[1] });
      for (const h of at) node('path', { d: ring(h), class: 'could-be' }, g);
    }
    const drag = this.handle = node('g', { class: 'job', tabindex: 0, role: 'application', 'aria-label': label }, g), all = holes(job);
    const centre = h => [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length];
    if (all.length > 1) node('path', { d: path(all.map(centre)), class: 'string' }, drag);
    const shake = dice(all.length * 7 + 3);
    for (const h of all) { node('path', { d: ring(h), class: 'grab' }, drag); node('path', { d: ring(h), class: 'pit' }, drag); node('path', { d: sprayed(h, shake), class: 'paint' }, drag); }
    this.#note(job, label, move, moveLabel);
    drag.addEventListener('keydown', e => this.#key(e));
  }
  #note(job, label, move, moveLabel) {
    const box = this.box(job), side = box.x1 < this.yard.w / 2;
    if (move) {
      const from = this.screen([box.x1 > box.x0 ? (move[0] >= 0 ? box.x1 : box.x0) : job.x, job.y]), to = this.screen([(move[0] >= 0 ? box.x1 : box.x0) + move[0], job.y + move[1]]);
      node('path', { d: `M${from}L${to}`, class: 'arrow', 'marker-end': 'url(#tip)' }, this.notes);
      const mid = [Math.max(from[0], to[0]) + 14, (from[1] + to[1]) / 2 + 5];
      this.#tag(mid, moveLabel, 'move-tag');
    }
  }
  #tag([x, y], text, cls) {
    const t = node('text', { x, y, class: cls }, this.notes, text), b = t.getBBox();
    this.notes.insertBefore(node('rect', { x: b.x - 9, y: b.y - 5, width: b.width + 18, height: b.height + 9, rx: 5, class: cls + '-box' }), t);
  }
  box(job) { const p = holes(job).flat(); return { x0: Math.min(...p.map(q => q[0])), x1: Math.max(...p.map(q => q[0])), y0: Math.min(...p.map(q => q[1])), y1: Math.max(...p.map(q => q[1])) }; }

  // ---- the reveal ----------------------------------------------------------------------------------------------------
  // lines: [{owner, depth_cm, path}], hits: rings of the first drawing that would have gone through a line.
  reveal(lines, first, hits) {
    this.under.replaceChildren();
    this.svg.classList.toggle('revealed', !!lines);
    if (!lines) return;
    node('rect', { x: 0, y: 0, width: this.yard.w, height: this.yard.d, class: 'opened' }, this.under);
    for (const l of lines) { node('path', { d: path(l.path), class: `pipe-edge ${l.owner}` }, this.under); node('path', { d: path(l.path), class: `pipe ${l.owner}`, pathLength: 1 }, this.under); }
    for (const [i, h] of first.entries()) node('path', { d: ring(h), class: 'first' + (hits.includes(i) ? ' hit' : '') }, this.under);
    this.fit();
  }

  // ---- the view ------------------------------------------------------------------------------------------------------
  screen([x, y]) { const v = this.view; return [v.tx + x * v.s, v.ty - y * v.s]; }
  metres(px, py) { const v = this.view, r = this.svg.getBoundingClientRect(); return [(px - r.left - v.tx) / v.s, (v.ty - (py - r.top)) / v.s]; }
  fit() {
    if (!this.yard) return;
    const W = this.svg.clientWidth || 800, H = this.svg.clientHeight || 600, s = Math.min(Math.max(W / 25, W < 480 ? 20 : 27), 44);
    const seeX = W / s, seeY = H / s, b = this.job ? this.box(this.job) : { x0: 0, x1: 8, y0: 0, y1: 17 };
    const start = (lo, hi, see, home, a, z) => { let v = home; if (hi + 2.4 > v + see) v = hi + 2.4 - see; if (lo - 2.4 < v) v = lo - 2.4; return Math.min(Math.max(v, a), Math.max(z - see, a)); };
    const x = start(b.x0, b.x1, seeX, -1.5, -3, this.yard.w + 3), y = start(b.y0, b.y1, seeY, -4, -7, this.yard.d + 1.5);
    this.view = { s, tx: -x * s, ty: H + y * s };
    this.world.setAttribute('transform', `matrix(${s} 0 0 ${-s} ${this.view.tx} ${this.view.ty})`);
    if (this.job) { this.notes.replaceChildren(); this.#note(this.job, this.extra.label, this.extra.move, this.extra.moveLabel); }
  }

  #dragging() {
    let grab = null;
    this.svg.addEventListener('pointerdown', e => {
      if (!e.target.closest('.job') || e.button) return;
      e.preventDefault(); this.svg.setPointerCapture(e.pointerId); this.handle.focus({ preventScroll: true });
      const [x, y] = this.metres(e.clientX, e.clientY); grab = { dx: this.job.x - x, dy: this.job.y - y, moved: false };
      this.svg.classList.add('dragging');
    });
    this.svg.addEventListener('pointermove', e => {
      if (!grab) return;
      const [x, y] = this.metres(e.clientX, e.clientY), next = keepIn({ ...this.job, x: cm(Math.round((x + grab.dx) * 20) / 20), y: cm(Math.round((y + grab.dy) * 20) / 20) }, this.yard);
      if (next.x === this.job.x && next.y === this.job.y) return;
      grab.moved = true; this.onMove({ x: next.x, y: next.y });
    });
    const drop = () => { if (!grab) return; const moved = grab.moved; grab = null; this.svg.classList.remove('dragging'); if (moved) { this.fit(); this.onDrop(); } };
    this.svg.addEventListener('pointerup', drop); this.svg.addEventListener('pointercancel', drop);
  }
  #key(e) {
    const step = e.shiftKey ? 1 : .1, by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (by) { e.preventDefault(); const n = keepIn({ ...this.job, x: this.job.x + by[0], y: this.job.y + by[1] }, this.yard); this.onMove({ x: n.x, y: n.y }); this.onDrop(); this.handle.focus({ preventScroll: true }); }
    else if (e.key.toLowerCase() === 'r') { e.preventDefault(); this.onTurn(); this.handle.focus({ preventScroll: true }); }
  }
}
// White paint by hand: each side a little crooked and a little too long.
function sprayed(h, roll) {
  const off = k => (roll() - .5) * k;
  return h.map((a, i) => {
    const b = h[(i + 1) % h.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], over = h.length > 6 ? 0 : .1 + roll() * .08;
    const out = [u[1] * .07, -u[0] * .07], p = [a[0] - u[0] * over + out[0] + off(.05), a[1] - u[1] * over + out[1] + off(.05)], q = [b[0] + u[0] * over + out[0] + off(.05), b[1] + u[1] * over + out[1] + off(.05)];
    return `M${p.map(v => v.toFixed(3)).join(' ')}Q${((p[0] + q[0]) / 2 + off(.06)).toFixed(3)} ${((p[1] + q[1]) / 2 + off(.06)).toFixed(3)} ${q.map(v => v.toFixed(3)).join(' ')}`;
  }).join('');
}
// A closed curve through points, for tree crowns.
function smooth(p) {
  const n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = q => q.map(v => v.toFixed(2)).join(' ');
  let d = `M${f(mid(p[n - 1], p[0]))}`;
  for (let i = 0; i < n; i++) d += `Q${f(p[i])} ${f(mid(p[i], p[(i + 1) % n]))}`;
  return d + 'Z';
}
