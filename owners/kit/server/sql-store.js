// The owner's log in SQL, behind the same few methods as browser-store.js. db is a Cloudflare D1 binding, or anything
// with prepare(sql).bind(...).first() / .all() / .run().
export class SqlStore {
  constructor(db, owner) { this.db = db; this.owner = owner; }
  #q(sql, ...values) { return this.db.prepare(sql).bind(...values); }
  #last(job) { return this.#q('SELECT * FROM answered WHERE owner = ? AND job = ? ORDER BY n DESC LIMIT 1', this.owner, job); }
  #holds() { return this.#q('SELECT job, lon, lat, radius_m FROM held WHERE owner = ?', this.owner); }
  #shapes(place, day, except) { return this.#q('SELECT count(DISTINCT shape) AS c FROM answered WHERE owner = ? AND place = ? AND day = ? AND shape <> ?', this.owner, place, day, except); }
  // Everything one question is about to read, in one trip: the database may be on another continent.
  async look(job, place, day, shape) {
    const [last, holds, shapes] = await this.db.batch([this.#last(job), this.#holds(), this.#shapes(place, day, shape)]);
    this.seen = { last: last.results[0], holds: holds.results, shapes: shapes.results[0].c };
  }
  async last(job) {
    const r = this.seen ? this.seen.last : await this.#last(job).first();
    if (!r) return undefined;
    const { decided, ask, place, day, who, max_depth_cm, ...row } = r;          // eslint-disable-line no-unused-vars
    return { ...row, by: decided, ...(max_depth_cm === null ? {} : { max_depth_cm }) };
  }
  // For the owner's own desk: the newest answer for each job, with the question it was given to.
  async newest(many) {
    const { results } = await this.#q('SELECT * FROM answered AS a WHERE owner = ? AND n = (SELECT max(n) FROM answered WHERE owner = a.owner AND job = a.job) ORDER BY at DESC LIMIT ?', this.owner, many).all();
    return results.map(r => ({ job: r.job, answer: r.answer, until: r.until, by: r.decided, at: r.at, ask: JSON.parse(r.ask) }));
  }
  async question(job) { const r = await this.#q('SELECT ask FROM answered WHERE owner = ? AND job = ? ORDER BY n DESC LIMIT 1', this.owner, job).first(); return r ? JSON.parse(r.ask) : undefined; }
  async holds() { return (this.seen?.holds || (await this.#holds().all()).results).map(h => ({ job: h.job, at: [h.lon, h.lat], radius_m: h.radius_m })); }
  async hold({ at, radius_m, job }) { await this.#q('INSERT OR REPLACE INTO held VALUES (?, ?, ?, ?, ?)', this.owner, job, at[0], at[1], radius_m).run(); }
  async lift(job) { await this.#q('DELETE FROM held WHERE owner = ? AND job = ?', this.owner, job).run(); }
  async shapesAsked(place, day, except) { return this.seen ? this.seen.shapes : (await this.#shapes(place, day, except).first()).c; }
  async add(a, ask, { place, day, who }) {
    await this.#q('INSERT INTO answered (owner, job, n, shape, spares, answer, ok, max_depth_cm, until, decided, at, token, ask, place, day, who) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      this.owner, a.job, a.n, a.shape, a.spares, a.answer, a.ok, a.max_depth_cm ?? null, a.until, a.by, a.at, a.token, JSON.stringify(ask), place, day, who).run();
  }
}
