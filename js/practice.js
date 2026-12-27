// Things only a practice town can do: play the person at an owner's desk, and lift the lawn to show the pipes.
import { Office } from '../owners/kit/office.js';
import { BrowserStore } from '../owners/kit/browser-store.js';
import { readLines } from '../owners/kit/lines.js';
import { near } from './near.js';
import { around, newKeys, sign } from '../contract/dig.js';

const text = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.text(); };
export async function officeOf(site) {
  const [owner, lines, key] = await Promise.all(['owner.json', 'lines.csv', 'practice-key.json'].map(f => text(new URL(f, site))));
  const known = JSON.parse(owner);
  return new Office({ owner: known, lines: readLines(lines).lines, key: JSON.parse(key), store: new BrowserStore(known.id), measure: near() });
}
// Every owner's lines near one yard, in the yard's metres. For the reveal.
export async function linesUnder(sites, yard) {
  const { flat } = around(yard.origin), all = await Promise.all(Object.entries(sites).map(async ([owner, site]) => readLines(await text(new URL('lines.csv', site))).lines.map(l => ({ owner, depth_cm: l.depth_cm, path: l.path.map(flat) }))));
  return all.flat().filter(l => l.path.some(([x, y]) => x > -12 && x < yard.w + 12 && y > -9 && y < yard.d + 6) || l.path[0][0] * l.path.at(-1)[0] < 0);
}
// A note from a site that only looks like the owner: right name, right words, its own key.
export async function lookAlike(answer) {
  const stranger = await newKeys(`${answer.owner}-permits-24h`);
  return sign({ ...answer, answer: 'clear', n: answer.n + 1, max_depth_cm: undefined }, stranger.private);
}
