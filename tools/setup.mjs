// Writes each practice owner's settings and the town's two lists of owners.
//   node tools/setup.mjs                                        town/owners-here.json: the copies in a visitor's browser
//   node tools/setup.mjs town/owners.json gas=https://... ...   asks each owner's server for its public key and lists it
// The keys of the copies are public on purpose: these four companies do not exist. A server makes its own and keeps it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { newKeys, OWNERS } from '../contract/dig.js';
const root = new URL('../', import.meta.url), put = (path, data) => writeFileSync(new URL(path, root), JSON.stringify(data, null, 1) + '\n');
const every = { over_cm: 30, person_m: 3, days: 14, per_day: 30, tell_depth: true };
const COMPANIES = [
  { id: 'gas', name: { en: 'Town Gas', ru: 'Горгаз', kk: 'Қала газы' }, rules: { hand_m: 0.6, machine_m: 1.5, map_error_m: 0.15, ...every } },
  { id: 'water', name: { en: 'Town Water', ru: 'Водоканал', kk: 'Су арнасы' }, rules: { hand_m: 0.5, machine_m: 1, map_error_m: 0.2, ...every } },
  { id: 'power', name: { en: 'Town Power', ru: 'Горэлектросеть', kk: 'Қала электр желісі' }, rules: { hand_m: 0.6, machine_m: 1.5, map_error_m: 0.1, ...every } },
  { id: 'fibre', name: { en: 'Town Fibre', ru: 'Городская связь', kk: 'Қала байланысы' }, rules: { hand_m: 0.3, machine_m: 0.6, map_error_m: 0.1, ...every } },
];
const [file = 'town/owners-here.json', ...given] = process.argv.slice(2), servers = Object.fromEntries(given.map(g => [g.slice(0, g.indexOf('=')), g.slice(g.indexOf('=') + 1)])), owners = [];
for (const c of COMPANIES) {
  put(`owners/${c.id}/owner.json`, c);
  const own = new URL(`owners/${c.id}/practice-key.json`, root);
  if (!existsSync(own)) put(`owners/${c.id}/practice-key.json`, (await newKeys(`${c.id}-practice-1`)).private);
  const { kid, kty, crv, x, y } = servers[c.id] ? await (await fetch(new URL('key', servers[c.id]))).json() : JSON.parse(readFileSync(own, 'utf8'));
  owners.push({ id: c.id, name: c.name, site: servers[c.id] || `./owners/${c.id}/`, network: `${c.id}_desk`, area: [[0.0009, 0.0008], [0.0028, 0.0014]], keys: [{ kid, kty, crv, x, y }] });
}
put(file, { v: OWNERS, town: 'Buoy Lane, Null Island', note: 'A practice town. The four companies, their lines and their keys are invented.', owners });
console.log(owners.map(o => `${o.id} ${o.site} ${o.keys[0].kid}`).join('\n'));
