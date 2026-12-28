// Asks every owner at once, each on its own site, through the action bridge that agent sites use to call each other.
// An owner that is slow, down or broken simply stays silent. Silence is never a yes.
import { ActionBridgeClient } from '../runtime/action-transport.js';
import { readAnswer } from '../contract/dig.js';

export class Owners {
  constructor(list, base, wait = 7000) { Object.assign(this, { list, base, wait, open: new Map(), off: new Set(), turn: {}, lines: {}, drop: {} }); }
  get ids() { return this.list.owners.map(o => o.id); }
  one(id) { return this.list.owners.find(o => o.id === id); }
  // What runs in this owner's lines: gas, water, power, heat or fibre. It picks the colour and the sign on the padlock.
  kind(id) { return this.one(id).kind || id; }
  // An owner may be on the list without a desk. It is counted all the same, and nobody else can say yes for it.
  get desks() { return this.ids.filter(id => this.one(id).site); }
  site(id) { return new URL(this.one(id).site, this.base).href; }
  // The page of this owner's desk, for a person there. The job number lets the desk find the question.
  desk(id, job, lang) { return `${this.site(id)}?job=${job}&l=${lang}`; }

  // Sends the question to all owners that have a desk. Calls told(id, result) as each answers: {answer, token} when a listed key signed it,
  // {why} when the note is no good, {refused, say} when the owner will not answer, {silent} when nothing came back.
  ask(question, told) {
    return Promise.all(this.desks.map(async id => { const result = await this.#call(id, 'check_shape', {}, { dig_ask: question }); await told(id, result); return result; }));
  }
  // The newest note an owner has for a job. A yes that was taken back shows up here.
  latest(id, job) { return this.#call(id, 'latest_answer', { job }, {}); }

  // One question at a time per owner: a bridge refuses a second one while it is still busy with the first.
  #call(id, name, args, slyData) {
    const next = () => this.#ask(id, name, args, slyData);
    return this.turn[id] = (this.turn[id] || Promise.resolve()).then(next, next);
  }
  async #ask(id, name, args, slyData) {
    if (name === 'latest_answer' && this.off.has(id)) return { silent: true };
    try {
      const hungUp = new Promise((_, no) => { this.drop[id] = () => no(new Error('hung up')); });
      const said = await within(this.off.has(id) ? 2500 : this.wait, Promise.race([hungUp, this.#line(id).then(line => line.request('execute', { name, args, slyData, requestId: crypto.randomUUID() }))]));
      const token = said?.sly_data?.[`${id}_answer`];
      if (!token) return said?.refused ? { refused: said.refused, say: said.say } : { silent: true };
      const read = await readAnswer(token, this.list);
      return read.answer && read.owner !== id ? { why: 'mismatch' } : read;
    } catch { this.hangUp(id); return { silent: true }; }
  }
  async #line(id) {
    const away = this.off.has(id);                                       // the practice switch: this address answers nothing
    if (this.open.has(id) && !away) return this.open.get(id);
    const line = new ActionBridgeClient(new URL(`${away ? 'switched-off/' : ''}bridge/action-bridge.html`, this.site(id)).href, id);
    const ready = line.connect().then(() => line);
    ready.catch(() => {});
    this.open.set(id, ready); this.lines[id] = line;
    return ready;
  }
  // Whoever still waits on this line is told at once, so the next question does not queue behind a dead one.
  hangUp(id) { this.lines[id]?.dispose(); delete this.lines[id]; this.open.delete(id); this.drop[id]?.(); }
}
const within = (ms, work) => { let timer; return Promise.race([work, new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer')), ms); })]).finally(() => clearTimeout(timer)); };
