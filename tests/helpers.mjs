// Shared by the tests and the big check: the four practice owners, run in Node with the files the site serves.
import { readFileSync } from 'node:fs';
import { near } from '../js/near.js';
import { readLines } from '../owners/kit/lines.js';
import { Office } from '../owners/kit/office.js';
import { BrowserStore } from '../owners/kit/browser-store.js';
import { fingerprint, readAnswer } from '../contract/dig.js';
import { PLOT } from '../town/make.mjs';

export const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
export const json = path => JSON.parse(read(path));
export const IDS = ['gas', 'water', 'power', 'fibre'];
export const list = json('town/owners-here.json');
export const measure = near();
export const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
export const NOW = new Date('2026-12-27T10:00:00Z');

export function office(id, now = () => NOW, store = new BrowserStore(id, box())) {
  return new Office({ owner: json(`owners/${id}/owner.json`), lines: readLines(read(`owners/${id}/lines.csv`)).lines, key: json(`owners/${id}/practice-key.json`), store, measure, now });
}
export function garden(number) {
  const street = json('town/street.json'), p = street.plots.find(q => q.number === number);
  return { origin: [street.origin[0] + p.x / 111319.458, street.origin[1]], w: PLOT.w, d: PLOT.d, house: { ...p.house, x: p.house.x - p.x }, trees: p.trees.map(t => ({ ...t, x: t.x - p.x })) };
}
export async function askAll(ask, offices) {
  const said = await Promise.all(offices.map(o => o.ask(ask)));
  const read = await Promise.all(said.filter(a => a.token).map(a => readAnswer(a.token, list)));
  return { shape: await fingerprint(ask), said, got: read.filter(r => r.answer).map(r => r.answer), refused: read.filter(r => !r.answer) };
}
