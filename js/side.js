// The ground cut open along the line that was drawn first: holes, the pipes they would have met, and how deep.
import { node } from './garden.js';
import { holes } from './job.js';

export function sideView(box, { first, now, lines, hits, words, caption }) {
  box.hidden = false; box.querySelector('figcaption').textContent = `${caption} ${words.onlyHere}`;
  const svg = box.querySelector('svg'); svg.replaceChildren();
  const W = svg.clientWidth || 700, H = svg.clientHeight || 150, a = first.turn * Math.PI / 180, u = [Math.cos(a), Math.sin(a)], v = [-u[1], u[0]], top = 26;
  const along = p => (p[0] - first.x) * u[0] + (p[1] - first.y) * u[1], off = p => (p[0] - first.x) * v[0] + (p[1] - first.y) * v[1];
  const cut = holes(first).map(h => { const t = h.map(along), o = h.map(off); return { t0: Math.min(...t), t1: Math.max(...t), o0: Math.min(...o), o1: Math.max(...o) }; });
  const t0 = Math.min(...cut.map(c => c.t0)) - 1.6, t1 = Math.max(...cut.map(c => c.t1)) + 1.6, wide = Math.max(...cut.map(c => c.o1)) + .35, thin = Math.min(...cut.map(c => c.o0)) - .35;
  const seen = lines.map(l => ({ ...l, runs: runs(l.path.map(p => [along(p), off(p)]), thin, wide).filter(r => r[1] > t0 && r[0] < t1) })).filter(l => l.runs.length && l.depth_cm < 130);
  const deep = Math.max(first.depth_cm, ...seen.map(l => l.depth_cm)) + 25, X = t => (t - t0) / (t1 - t0) * W, Y = d => top + d / deep * (H - top - 4);
  svg.setAttribute('aria-label', caption);
  node('rect', { x: 0, y: top, width: W, height: H - top, class: 'cut-soil' }, svg); node('rect', { x: 0, y: top - 5, width: W, height: 9, class: 'cut-grass' }, svg);
  for (const [i, c] of cut.entries()) node('path', { d: `M${X(c.t0)} ${top - 5}V${Y(first.depth_cm)}H${X(c.t1)}V${top - 5}`, class: 'cut-hole' + (hits.includes(i) ? ' hit' : '') }, svg);
  const tags = [];
  for (const l of seen) for (const [r0, r1] of l.runs) {
    const x0 = X(Math.max(r0, t0)), x1 = X(Math.min(r1, t1)), y = Y(l.depth_cm);
    node('path', { d: `M${x0} ${y}H${Math.max(x1, x0 + .1)}`, class: `cut-edge` }, svg); node('path', { d: `M${x0} ${y}H${Math.max(x1, x0 + .1)}`, class: `cut-pipe ${l.owner}` }, svg);
    tags.push({ x: (x0 + x1) / 2, y, text: words.at(words.Line[l.owner], l.depth_cm) });
  }
  for (const t of tags) { const n = node('text', { x: 0, y: t.y - 13, class: 'cut-tag' }, svg, t.text), w = n.getBBox().width; n.setAttribute('x', Math.min(Math.max(t.x - w / 2, 4), W - w - 4)); }
  node('text', { x: 4, y: 14, class: 'cut-note' }, svg, `${words.side}. ${words.deep(first.depth_cm)}.`);
}
// The stretches of a line that run within reach of the cut, as [from, to] along it.
function runs(p, lo, hi) {
  const out = [];
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]]; let s = 0, e = 1; const d = b[1] - a[1];
    if (Math.abs(d) < 1e-9) { if (a[1] < lo || a[1] > hi) continue; } else { const q = [(lo - a[1]) / d, (hi - a[1]) / d].sort((m, n) => m - n); s = Math.max(0, q[0]); e = Math.min(1, q[1]); if (s >= e) continue; }
    const t = [s, e].map(k => a[0] + (b[0] - a[0]) * k).sort((m, n) => m - n), last = out.at(-1);
    if (last && t[0] <= last[1] + .01 && t[1] >= last[0] - .01) { last[0] = Math.min(last[0], t[0]); last[1] = Math.max(last[1], t[1]); } else out.push(t);
  }
  return out;
}
