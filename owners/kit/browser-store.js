// The practice store: an owner's answers kept in this browser. A real owner uses server/ instead, where they are in SQL.
const KEEP = 80;
export class BrowserStore {
  constructor(id, box = safeBox()) { this.name = `spadework.owner.${id}`; this.box = box; }
  #read() { try { return JSON.parse(this.box.getItem(this.name)) || {}; } catch { return {}; } }
  #write(change) {
    const all = { answers: [], questions: {}, seen: {}, holds: [], ...this.#read() };
    change(all);
    all.answers = all.answers.slice(-KEEP);
    const jobs = new Set(all.answers.map(a => a.job));
    for (const job of Object.keys(all.questions)) if (!jobs.has(job)) delete all.questions[job];
    try { this.box.setItem(this.name, JSON.stringify(all)); } catch { /* a full or closed store loses the log, never opens a lock */ }
  }
  async last(job) { return (this.#read().answers || []).filter(a => a.job === job).at(-1); }
  async question(job) { return this.#read().questions?.[job]; }
  async holds() { return this.#read().holds || []; }
  async hold(place) { this.#write(all => all.holds.push(place)); }
  async lift(job) { this.#write(all => { all.holds = all.holds.filter(h => h.job !== job); }); }
  async shapesAsked(place, day, except) { return (this.#read().seen?.[`${day} ${place}`] || []).filter(s => s !== except).length; }
  async add(row, ask, { place, day, who }) {
    this.#write(all => {
      all.answers.push({ ...row, who }); all.questions[row.job] = ask;
      const key = `${day} ${place}`;
      for (const old of Object.keys(all.seen)) if (!old.startsWith(day)) delete all.seen[old];
      all.seen[key] = [...new Set([...(all.seen[key] || []), row.shape])];
    });
  }
  all() { return this.#read(); }
  clear() { try { this.box.removeItem(this.name); } catch { /* nothing to clear */ } }
}
function safeBox() {
  try { localStorage.setItem('spadework.test', '1'); localStorage.removeItem('spadework.test'); return localStorage; } catch {
    const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  }
}
