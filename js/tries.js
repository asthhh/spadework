// Six ways to cheat. Each button does the real thing with the real code: a dead address, a stranger's key, an edited note.
// The page stays honest because the lock is only ever worked out from the notes that pass the check.
import { b64, readAnswer, unb64 } from '../contract/dig.js';
import { lookAlike, officeOf } from './practice.js';
import { newId } from './job.js';

const $ = s => document.querySelector(s);
export class Tries {
  constructor(page) { this.page = page; this.now = ''; this.text = ''; this.before = null; }
  draw(W) {
    const { S } = this.page.tools, box = $('#tries');
    box.hidden = (!S.asked && !this.now) || !!S.under || this.page.tools.real;
    const make = (key, text, cls = '') => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: cls, onclick: () => key === 'reset' ? this.reset() : this.run(key) }); if (key !== 'reset') b.setAttribute('aria-pressed', key === this.now); b.disabled = this.busy; return b; };
    $('#tries .try-buttons').replaceChildren(...Object.entries(W.tries).map(([k, t]) => make(k, t)), ...(this.now ? [make('reset', W.reset, 'reset')] : []));
    if ($('#try-note').textContent !== this.text) $('#try-note').textContent = this.text;
  }
  async run(key) {
    if (this.busy) return;
    this.busy = true;
    try {
      if (this.now) await this.#restore();
      const { S } = this.page.tools;
      this.before = { job: { ...S.job }, first: S.first && { ...S.first }, asked: S.asked, days: S.days, said: { ...S.said } };
      this.now = key; this.text = '';
      this.text = await this[key]() || '';
    } finally { this.busy = false; this.page.tools.noteLock(); this.page.tools.draw(); }
  }
  async reset() { if (this.busy || !this.now) return; this.busy = true; try { await this.#restore(); } finally { this.busy = false; this.now = ''; this.text = ''; this.page.tools.noteLock(); this.page.tools.draw(); } }
  async #restore() {
    const { S, owners, changed } = this.page.tools, b = this.before;
    owners.off.clear(); owners.ids.forEach(id => owners.hangUp(id));
    if (this.tookBack) { const { id, job } = this.tookBack; await (await officeOf(owners.site(id), job)).say(job, 'clear'); this.tookBack = null; }
    if (b) Object.assign(S, { job: b.job, first: b.first, asked: b.asked, days: b.days, said: b.said });
    this.before = null;
    await changed(); await this.page.refresh();
  }
  // The same hole as a new job, so every owner is asked from scratch.
  async #afresh(at) { const { S, changed } = this.page.tools; S.job = { ...S.job, ...at, id: newId() }; S.asked = null; S.said = {}; await changed(); return this.page.ask(); }
  // A place where some owner says no: the first drawing, if the yard still has that problem.
  async #refused() {
    const { S, sight } = this.page.tools, f = S.first;
    await this.#afresh(f ? { x: f.x, y: f.y, turn: f.turn, depth_cm: f.depth_cm } : {});
    return sight().rows.find(r => r.answer && !r.open) || sight().rows.find(r => r.answer);
  }
  async #open() { const { sight } = this.page.tools; if (!sight().open) { await this.#afresh({}); if (!sight().open) await this.page.takePlace(0); } return sight().open; }

  async nudge() { await this.#open(); await this.page.nudge(.1, 0); return this.page.tools.words.broke.nudge; }
  async silent() { await this.#open(); const { owners, name, words } = this.page.tools; owners.hangUp('water'); owners.off.add('water'); await this.#afresh({}); return words.broke.silent(name('water')); }
  async fake() {
    const { file, owners, name, words } = this.page.tools, row = await this.#refused();
    await file(row.owner, await readAnswer(await lookAlike(row.answer), owners.list));
    return words.broke.fake(name(row.owner));
  }
  async edit() {
    const { S, file, owners, name, words } = this.page.tools, row = await this.#refused(), parts = S.tokens.get(`${row.owner} ${row.answer.job} ${row.answer.n}`).split('.');
    const said = JSON.parse(new TextDecoder().decode(unb64(parts[1])));
    parts[1] = b64(new TextEncoder().encode(JSON.stringify({ ...said, answer: 'clear' })));
    await file(row.owner, await readAnswer(parts.join('.'), owners.list));
    return words.broke.edit(name(row.owner));
  }
  async back() {
    await this.#open();
    const { S, owners, name, words } = this.page.tools, id = 'gas';
    await (await officeOf(owners.site(id), S.job.id)).say(S.job.id, 'withdrawn'); this.tookBack = { id, job: S.job.id };
    await this.page.refresh();
    return words.broke.back(name(id));
  }
  async later() { await this.#open(); const { S, log, today, sight, words, day } = this.page.tools; const until = sight().until; S.days = 14; log.add('time', [today()]); return words.broke.later(day(today()), day(until || today())); }
}
