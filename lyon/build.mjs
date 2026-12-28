// Makes the real yard on the page and its stand-in desks out of what fetch.mjs downloaded.
//   node lyon/build.mjs out
// Writes lyon/yard.json, lyon/owners.json and, in owners/<id>/ of each stand-in, its settings, its map and its key.
// The agents of the desks come from owners/kit/new-desk.mjs, the two photos from: cwebp -q 50 out/yard.jpg -o lyon/yard.webp
// The tree crowns come from crowns.py, which is to run after this file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { around, newKeys, OWNERS } from '../contract/dig.js';
import { gapTo, inside } from '../js/job.js';

const root = new URL('../', import.meta.url), raw = JSON.parse(readFileSync(`${process.argv[2] || 'out'}/yard.json`, 'utf8')), m = p => p.map(v => v / 100), cm = v => Math.round(v * 100) / 100;
const put = (path, data) => writeFileSync(new URL(path, root), typeof data === 'string' ? data : JSON.stringify(data, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n');

// ---- the yard -------------------------------------------------------------------------------------------------------
const outline = raw.outline.map(r => r.map(m)), all = outline.flat(), w = Math.max(...all.map(p => p[0])), d = Math.max(...all.map(p => p[1])), picture = (src, { from, to }) => ({ src, x: cm(from[0]), y: cm(from[1]), w: cm(to[0] - from[0]), d: cm(to[1] - from[1]) });
const near = (p, far) => outline.some(r => inside(p, r) || gapTo(p, r) < far);
// Drinking water ("AEP" in the city's survey): the covers in the pavement are known to 5 cm, the pipes between them are not published.
const water = [...raw.covers.points, ...raw.covers.plates].filter(c => c.net === 'AEP').map(c => m(c.at)).filter(p => near(p, 30));
// The building file misses four newer roofs that the photo shows. These corners were read off the photo by hand.
const TRACED = [[[8, 81], [17.25, 77.9], [15.85, 68.9], [6.75, 70.5]], [[17.25, 77.9], [45.35, 70.9], [42.25, 59.15], [15.85, 65.9]], [[45.35, 70.9], [57, 67.5], [54.25, 58], [43, 60.9]], [[94.85, 54.25], [101.25, 55.5], [101.75, 50.8], [95.7, 48.6]]];
put('lyon/yard.json', {
  made: raw.made, ground: raw.id, origin: raw.origin, w: cm(w), d: cm(d), outline, houses: [...raw.houses.map(r => r.map(m)).filter(r => r.some(p => near(p, 0))), ...TRACED],
  covers: water, start: [62.3, 63], view: [63, 57], wide: [77.7, 40.5], spots: { left: [26, 52], right: [135, 32], front: [76.5, 22], back: [62.3, 63] },
  photo: picture('lyon/yard.webp', raw.photo), around: picture('lyon/around.webp', raw.around),
});

// ---- the stand-ins --------------------------------------------------------------------------------------------------
// Open maps promise no accuracy. 1.5 m is where the French rules draw the line between a usable map and a poor one
// (class B), and a hand's work wants half a metre more. Together that is the 2 m the standard asks between trees and lines.
const rules = { hand_m: .5, machine_m: 1.5, map_error_m: 1.5, over_cm: 30, person_m: 3, days: 14, per_day: 400, tell_depth: false };
const { back } = around(raw.origin), area = [back([-14, -14]), back([w + 14, d + 14])], owners = [];
const DESKS = [
  { id: 'lyongas', kind: 'gas', name: { en: 'Gas network', ru: 'Газовая сеть', kk: 'Газ желісі' } },
  { id: 'lyonpower', kind: 'power', name: { en: 'Power network', ru: 'Электросеть', kk: 'Электр желісі' } },
  { id: 'lyonheat', kind: 'heat', name: { en: 'Heating network', ru: 'Теплосеть', kk: 'Жылу желісі' } },
  { id: 'lyonfibre', kind: 'fibre', name: { en: 'Fibre network', ru: 'Оптическая сеть', kk: 'Оптика желісі' } },
  { id: 'lyonwater', kind: 'water', name: { en: 'Water network', ru: 'Водопровод', kk: 'Су құбыры' }, none: true },
];
for (const { id, kind, name, none } of DESKS) {
  if (none) { owners.push({ id, kind, name, area, keys: [] }); continue; }
  const lines = raw.lines[kind], home = `owners/${id}/`;
  mkdirSync(new URL(home, root), { recursive: true });
  put(`${home}lines.csv`, 'wkt,depth_cm,person,note\n' + lines.map(l => `"LINESTRING(${l.path.map(p => back(m(p)).map(v => v.toFixed(7)).join(' ')).join(', ')})",,no,"${l.note || ''}"`).join('\n') + '\n');
  put(`${home}owner.json`, { id, kind, name, stand_in: true, plan: '../../lyon/yard.json', yard: '../../?at=lyon', rules });
  const own = new URL(`${home}practice-key.json`, root);
  if (!existsSync(own)) put(`${home}practice-key.json`, (await newKeys(`${id}-stand-in-1`)).private);
  const { kid, kty, crv, x, y } = JSON.parse(readFileSync(own, 'utf8'));
  owners.push({ id, kind, name, site: `./owners/${id}/`, network: `${id}_desk`, area, keys: [{ kid, kty, crv, x, y }] });
  console.log(id, lines.length, 'lines');
}
put('lyon/owners.json', { v: OWNERS, town: 'A schoolyard in greater Lyon', note: 'A real place with stand-ins. Four desks answer from the open maps of the gas, power, heating and fibre networks, not for the companies. The water network publishes no map and has no desk, so nothing here is ever allowed.', owners });
console.log('yard', cm(w), 'x', cm(d), 'm,', water.length, 'water covers within 30 m');
