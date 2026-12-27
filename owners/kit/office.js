// An owner's office: it answers questions, signs the answers, keeps every one of them, and lets a person step in.
// The store is the only part that differs between a practice page (the browser) and a real server (SQL).
import { ANSWER, fingerprint, middle, sha, sign, sparesText } from '../../contract/dig.js';
import { judge, plusDays } from './answer.js';

// Questions about one address are counted together. Four digits are a square of 11 metres.
export const placeOf = ask => middle(ask).map(v => v.toFixed(4)).join(',');

export class Office {
  constructor({ owner, lines, key, store, measure, now = () => new Date() }) { Object.assign(this, { owner, lines, key, store, measure, now }); }
  today() { return this.now().toISOString().slice(0, 10); }

  // The answer to a question: {token, ...claims}, or {refused, say} when the question itself is no good.
  async ask(ask, who = '') {
    const said = judge(ask, this.owner, this.lines, this.measure, { today: this.today(), holds: await this.store.holds() });
    if (said.refused) return said;
    const shape = await fingerprint(ask), spares = (await sha(sparesText(ask))).slice(0, 16), last = await this.store.last(ask.job);
    // The same question gets the same answer, not a new one. What a person said stands until that person changes it.
    const stands = last?.by === 'person' ? last.answer === 'withdrawn' || last.until >= ask.to : last?.spares === spares && last.answer === said.answer && last.until >= said.until;
    if (last?.shape === shape && last.until >= this.today() && stands) return last;
    const place = placeOf(ask), day = this.today();
    if (await this.store.shapesAsked(place, day, shape) >= this.owner.rules.per_day) return { refused: 'limit', say: `That is ${this.owner.rules.per_day} different holes at one address today. Ask again tomorrow, or call us.` };
    return this.#give({ ...said, shape, spares, by: 'map' }, ask, { place, day, who });
  }

  // Would a change to the hole get a yes? Counts as a question, but nothing is signed.
  async whatIf(ask, change) {
    const other = { ...ask, ...change, spares: [] };
    const said = judge(other, this.owner, this.lines, this.measure, { today: this.today(), holds: await this.store.holds() });
    return said.refused ? said : { answer: said.answer, max_depth_cm: said.max_depth_cm };
  }

  latest(job) { return this.store.last(job); }

  // A person at the owner's desk decides: 'clear' after marking the ground, or 'withdrawn' to take a yes back.
  async say(job, answer) {
    const ask = await this.store.question(job);
    if (!ask) return { refused: 'question', say: 'Nobody has asked about this job yet.' };
    const at = middle(ask);
    if (answer === 'withdrawn') await this.store.hold({ at, radius_m: 15, job }); else await this.store.lift(job);
    const until = [plusDays(ask.to, 2), plusDays(this.today(), this.owner.rules.days)].sort()[0];
    return this.#give({ v: ANSWER, owner: this.owner.id, job, answer, ok: '', until, shape: await fingerprint(ask), spares: '', by: 'person' }, ask, { place: placeOf(ask), day: this.today(), who: 'our desk' });
  }

  async #give(claims, ask, seen) {
    // n only ever goes up, so the newest answer wins. It follows the clock: an owner that lost its log still counts on from here.
    const answer = { ...claims, n: Math.max(((await this.store.last(ask.job))?.n || 0) + 1, this.now().getTime()), at: this.now().toISOString() };
    const row = { ...answer, token: await sign(answer, this.key) };
    await this.store.add(row, ask, seen);
    return row;
  }
}
