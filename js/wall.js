// All 476 school grounds of the count in eval/schools.mjs, side by side, each with the lines that four networks publish.
// The data is fetched when somebody scrolls there. Point at a ground to read what lies inside it, click to go closer.
import { inside } from './job.js';

const LINES = { gas: '#ffd200', power: '#e8392f', heat: '#a855d8', fibre: '#ff8124' }, OURS = 'SURFACTI0000000228321961', AROUND = 1400;
const clamp = v => Math.min(Math.max(v, 0), 1), ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

export class Wall {
  // grounds: from lyon/schools.json.gz, in centimetres from their own corner. Ours comes to stand in the middle.
  constructor(canvas, grounds) {
    Object.assign(this, { canvas, pen: canvas.getContext('2d'), z: 1 });
    this.all = grounds.map(g => { const p = g.outline.flat(); return { ...g, w: Math.max(...p.map(q => q[0])), h: Math.max(...p.map(q => q[1])) }; });
  }
  // px: how wide the picture is on the page. Narrow screens get half the columns.
  size(px, sharp = 1) {
    this.cols = px < 640 ? 17 : 34; this.rows = Math.ceil(this.all.length / this.cols);
    this.cw = px / this.cols; this.ch = this.cw * 1.36; this.W = px; this.H = Math.round(this.ch * this.rows); this.sharp = sharp;
    this.canvas.width = Math.round(px * sharp); this.canvas.height = Math.round(this.H * sharp);
    const now = this.all.findIndex(g => g.id === OURS), mid = (this.rows >> 1) * this.cols + (this.cols >> 1);
    [this.all[now], this.all[mid]] = [this.all[mid], this.all[now]]; this.at ??= mid; this.still = null;
  }
  // Which ground is under a point of the picture? Only when the whole wall is in view.
  find(x, y) { const i = Math.floor(y / this.ch) * this.cols + Math.floor(x / this.cw); return x >= 0 && x < this.W ? this.all[i] ? i : -1 : -1; }

  // z: 1 sees the whole wall, 0 stands in front of the ground this.at.
  draw(z = this.z, mark = -1) {
    this.z = z; const { pen: g, cols, cw, ch, W, H, sharp } = this, { w, h } = this.all[this.at], k = this.#scale(this.all[this.at]), near = Math.max(1.01, Math.min(W / (w + 2 * AROUND), H / (h + 2 * AROUND)) / k), s = near ** (1 - z), q = (1 - 1 / s) / (1 - 1 / near);
    const cx = W / 2 + ((this.at % cols + .5) * cw - W / 2) * q, cy = H / 2 + ((Math.floor(this.at / cols) + .5) * ch - H / 2) * q;
    if (z === 1 && this.still) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.still, 0, 0); }
    else {
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#24170f'; g.fillRect(0, 0, W * sharp, H * sharp);
      this.all.forEach((one, i) => {
        const x = ((i % cols + .5) * cw - cx) * s + W / 2, y = ((Math.floor(i / cols) + .5) * ch - cy) * s + H / 2;
        if (x < -cw * s / 2 || x > W + cw * s / 2 || y < -ch * s / 2 || y > H + ch * s / 2) return;
        g.setTransform(sharp * s, 0, 0, sharp * s, x * sharp, y * sharp); this.#ground(one, sharp * s);
      });
      if (z === 1) { this.still = document.createElement('canvas'); this.still.width = this.canvas.width; this.still.height = this.canvas.height; this.still.getContext('2d').drawImage(this.canvas, 0, 0); }
    }
    if (mark >= 0 && z === 1) { g.setTransform(sharp, 0, 0, sharp, 0, 0); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.strokeRect((mark % cols) * cw + 1, Math.floor(mark / cols) * ch + 1, cw - 2, ch - 2); }
  }
  // How large a ground is in its cell on the wall: pixels to a centimetre.
  #scale(one) { return Math.min(this.cw * .93 / (one.w + 2 * AROUND), this.ch * .95 / (one.h + 2 * AROUND)); }
  #ground(one, px) {
    const g = this.pen, k = this.#scale(one), dot = 1 / (k * px), w = this.cw * .93, h = this.ch * .95;
    const trace = (points, close) => { g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, -y) : g.moveTo(x, -y)); if (close) g.closePath(); };
    g.save(); g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip(); g.scale(k, k); g.translate(-one.w / 2, one.h / 2); g.lineJoin = 'round';
    g.fillStyle = '#d8cfbd'; for (const r of one.outline) { trace(r, true); g.fill(); }
    g.fillStyle = '#a65d3d'; for (const r of one.houses) { trace(r, true); g.fill(); }
    for (const [ink, thick, thin] of [['#1c110a', 230, 4], [null, 130, 2]]) for (const [kind, color] of Object.entries(LINES)) { g.strokeStyle = ink || color; g.lineWidth = Math.max(thick, thin * dot); for (const l of one.lines[kind]) { trace(l.path); g.stroke(); } }
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(50, dot); for (const r of one.outline) { trace(r, true); g.stroke(); }
    g.restore();
  }
  fly(to, ms, told = () => {}) {
    cancelAnimationFrame(this.flight); const from = this.z, t0 = performance.now();
    if (!ms || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.draw(to); return told(); }
    const step = now => { const t = clamp((now - t0) / ms); this.draw(t < 1 ? from + (to - from) * ease(t) : to); if (t < 1) this.flight = requestAnimationFrame(step); else told(); };
    step(t0);
  }
  // Metres of each network's lines inside one ground, a step of half a metre at a time.
  metres(one) {
    return Object.keys(LINES).map(kind => [kind, Math.round(one.lines[kind].reduce((sum, { path }) => sum + path.slice(1).reduce((s, b, i) => {
      const a = path[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(long / 50)); let in_ = 0;
      for (let k = 0; k < n; k++) { const t = (k + .5) / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (one.outline.some(r => inside(p, r))) in_++; }
      return s + long * in_ / n;
    }, 0), 0) / 100)]).filter(([, m]) => m > 1);
  }
}

// Puts the wall on the page: box holds a canvas and a line of text. folder holds the grounds and the names of the towns.
// words() gives the page's words in the language of the moment.
export function hang(box, folder, words) {
  const canvas = box.querySelector('canvas'), note = box.querySelector('figcaption'); let wall, towns, mark = -1;
  const tell = () => {
    const w = words(); if (!wall) { note.textContent = w.wait; return; }
    const one = wall.z < 1 ? wall.all[wall.at] : wall.all[mark];
    note.textContent = one ? `${towns[one.town] || one.town}: ${wall.metres(one).map(([kind, m]) => `${w[kind]} ${m} ${w.m}`).join(', ') || w.nothing}. ${wall.z < 1 ? w.out : ''}` : w.hint;
  };
  const fit = () => { if (!wall || !box.clientWidth || Math.round(box.clientWidth) === wall.W) return; mark = -1; wall.size(Math.round(box.clientWidth), Math.min(devicePixelRatio || 1, 2)); wall.draw(wall.z < 1 ? 0 : 1); };
  const show = async () => {
    const [zipped, names] = await Promise.all(['schools.json.gz', 'towns.json'].map(f => fetch(new URL(f, folder)))); if (!zipped.ok) throw new Error('no grounds');
    towns = await names.json(); wall = new Wall(canvas, (await new Response(zipped.body.pipeThrough(new DecompressionStream('gzip'))).json()).grounds);
    box.classList.add('ready'); fit(); wall.draw(0); tell(); wall.fly(1, 2600, tell); new ResizeObserver(fit).observe(box);
  };
  new IntersectionObserver((seen, eye) => { if (seen.some(s => s.isIntersecting)) { eye.disconnect(); show().catch(() => { box.hidden = true; }); } }, { rootMargin: '-25% 0px' }).observe(box);
  const at = e => { const r = canvas.getBoundingClientRect(); return wall.find((e.clientX - r.left) * wall.W / r.width, (e.clientY - r.top) * wall.H / r.height); };
  canvas.addEventListener('pointermove', e => { if (!wall || wall.z < 1) return; const now = at(e); if (now !== mark) { mark = now; wall.draw(1, mark); tell(); } });
  canvas.addEventListener('pointerleave', () => { if (!wall || wall.z < 1) return; mark = -1; wall.draw(1); tell(); });
  canvas.addEventListener('click', e => { if (!wall) return; if (wall.z < 1) return wall.fly(1, 900, tell); const now = at(e); if (now < 0) return; wall.at = now; mark = -1; wall.fly(0, 900, tell); });
  canvas.addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -wall?.cols, ArrowDown: wall?.cols }[e.key]; if (!wall || !(by || e.key === 'Enter')) return;
    e.preventDefault(); if (e.key === 'Enter') { if (wall.z < 1) wall.fly(1, 900, tell); else { wall.at = mark >= 0 ? mark : wall.at; wall.fly(0, 900, tell); } return; }
    const next = (mark < 0 ? wall.at : mark) + by; if (wall.z === 1 && wall.all[next]) { mark = next; wall.draw(1, mark); tell(); }
  });
  tell(); return tell;
}
