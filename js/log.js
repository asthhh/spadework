// The log of one visit. Every line holds the fingerprint of the line before it, so a changed or missing line shows.
import { sha } from '../contract/dig.js';
export class Log {
  constructor(changed) { this.lines = []; this.changed = changed; this.queue = Promise.resolve(); }
  add(what, args = [], data = undefined) {
    const line = { n: this.lines.length + 1, at: new Date().toISOString(), what, args, ...(data === undefined ? {} : { data }) };
    this.lines.push(line);
    this.queue = this.queue.then(async () => { line.before = this.lines[line.n - 2]?.print || ''; line.print = (await Log.print(line)).slice(0, 22); this.changed?.(); });
    return this.queue;
  }
  static print({ n, at, what, args, data, before }) { return sha(JSON.stringify([n, at, what, args, data ?? null, before])); }
  // 0 when every line is as it was written, else the number of the first line that is not.
  static async check(lines) {
    for (const [i, line] of lines.entries()) if (line.n !== i + 1 || line.before !== (lines[i - 1]?.print || '') || line.print !== (await Log.print(line)).slice(0, 22)) return i + 1;
    return 0;
  }
}
