// A permit that fits in a link: the question and the owners' signed notes, packed. Whoever opens it checks the
// signatures again, so the link itself does not have to be trusted.
import { b64, fingerprint, readAnswer, unb64, askProblem } from '../contract/dig.js';
import { decide } from './permit.js';

const flow = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const text = part => new TextDecoder().decode(unb64(part));
export async function pack(ask, tokens) {
  const { spares, ...hole } = ask;                                                       // eslint-disable-line no-unused-vars
  const notes = tokens.map(t => { const [head, body, sig] = t.split('.'); return [text(head), text(body), sig]; });
  return b64(await flow(new TextEncoder().encode(JSON.stringify({ v: 'dig-permit/1', ask: hole, notes })), new CompressionStream('deflate-raw')));
}
export async function unpack(code) {
  if (typeof code !== 'string' || code.length > 20000) throw new Error('This is not a permit.');
  const raw = await flow(unb64(code), new DecompressionStream('deflate-raw')), it = JSON.parse(new TextDecoder().decode(raw));
  const enc = s => b64(new TextEncoder().encode(s));
  if (it.v !== 'dig-permit/1' || !Array.isArray(it.notes) || it.notes.length > 40) throw new Error('This is not a permit.');
  return { ask: it.ask, tokens: it.notes.map(([head, body, sig]) => `${enc(head)}.${enc(body)}.${sig}`) };
}
// Reads a permit from scratch: is this exact hole unlocked today? list is the town's own list of owners, never the permit's.
export async function readPermit({ ask, tokens }, list, today, more = []) {
  const problem = askProblem({ ...ask, spares: [] });
  if (problem) return { open: false, problem, rows: [] };
  const read = await Promise.all([...tokens, ...more].map(t => readAnswer(t, list)));
  const view = decide({ job: ask.job, shape: await fingerprint(ask), to: ask.to }, list.owners.map(o => o.id), read.filter(r => r.answer).map(r => r.answer), today);
  return { ...view, ask, refused: read.filter(r => !r.answer).map(r => r.why), started: ask.from <= today };
}
