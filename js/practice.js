// The owner's side, as its desk page and the practice buttons see it. A company with a server is asked over the network
// and wants its desk code. A practice company without one lives in this browser, where its map and key are plain files.
import { around, newKeys, sign } from '../contract/dig.js';

const text = async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} answered ${r.status}`); return r.text(); };
// Gives {owner, lines, asked(), say(job, answer)}, and forget() where the questions are in this browser.
export async function officeOf(site, job = '', code) {
  const owner = JSON.parse(await text(new URL('owner.json', site)));
  return owner.server ? overThere(owner, new URL(owner.server, site), job, code ?? owner.practice) : here(owner, site);
}
async function overThere(owner, api, job, code) {
  const post = async (path, body) => {
    const r = await fetch(new URL(path, api), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}` }, body: JSON.stringify(body) }), said = await r.json();
    if (!r.ok) throw Object.assign(new Error(said.say), { status: r.status });
    return said;
  };
  let first = await post('desk', { job });
  return { owner, lines: first.lines, say: (id, answer) => post('say', { job: id, answer }), asked: async () => { const said = first || await post('desk', { job }); first = null; return said.asked; } };
}
async function here(owner, site) {
  const [{ Office }, { BrowserStore }, { readLines }, { near }, table, key] = await Promise.all([import('../owners/kit/office.js'), import('../owners/kit/browser-store.js'), import('../owners/kit/lines.js'), import('./near.js'), ...['lines.csv', 'practice-key.json'].map(f => text(new URL(f, site)))]);
  const { lines } = readLines(table), store = new BrowserStore(owner.id), office = new Office({ owner, lines, key: JSON.parse(key), store, measure: near() });
  return { owner, lines, say: (id, answer) => office.say(id, answer), forget: () => store.clear(), asked: async () => {
    const { answers = [], questions = {} } = store.all(), newest = new Map(answers.map(a => [a.job, a]));
    return [...newest.values()].filter(a => questions[a.job]).map(a => ({ ...a, ask: questions[a.job] }));
  } };
}
// Every owner's lines near one yard, in the yard's metres. For the reveal: a practice town may show everything, and in the
// real yard the lines come from maps that are open anyway. A real owner's desk never hands out its lines.
export async function linesUnder(sites, yard, job) {
  const { flat } = around(yard.origin), all = await Promise.all(Object.entries(sites).map(async ([owner, site]) => (await officeOf(site, job)).lines.map(l => ({ owner, depth_cm: l.depth_cm, path: l.path.map(flat) }))));
  return all.flat().filter(l => l.path.some(([x, y]) => x > -12 && x < yard.w + 12 && y > -9 && y < yard.d + 6) || l.path[0][0] * l.path.at(-1)[0] < 0);
}
// A note from a site that only looks like the owner: right name, right words, its own key.
export async function lookAlike(answer) {
  const stranger = await newKeys(`${answer.owner}-permits-24h`);
  return sign({ ...answer, answer: 'clear', n: answer.n + 1, max_depth_cm: undefined }, stranger.private);
}
