// Makes the practice town: houses, trees and buried lines, all invented. `node town/make.mjs` writes the street on the
// page and each owner's map. The big check (eval/) imports the same functions and makes a town of 800 gardens.
import { writeFileSync, mkdirSync } from 'node:fs';
import { around } from '../contract/dig.js';
import { dice } from './dice.js';
export { dice };

export const PLOT = { w: 22, d: 30 };
export const ORIGIN = [0.001, 0.001];          // Null Island: 0 N 0 E is open sea, so nobody can take this street for a real one
const ROAD = { gas: 5, water: 6.2, power: 1.1, fibre: 0.6 };          // metres from the gardens to each main
const DEPTH = { gas: 90, water: 180, power: 70, fibre: 40 };


// One side of a street: `count` gardens side by side, each 22 x 30 m, the street along y = 0.
export function makeStreet(count, roll) {
  const pick = (a, b) => a + roll() * (b - a), cm = (a, b) => Math.round(pick(a, b) / 5) * 5;
  const plots = [], lines = { gas: [], water: [], power: [], fibre: [] };
  const add = (owner, path, depth_cm, note) => lines[owner].push({ path, depth_cm, note });
  const long = count * PLOT.w;
  for (const owner of Object.keys(lines)) add(owner, [[-6, -ROAD[owner]], [long + 6, -ROAD[owner]]], DEPTH[owner], 'main');
  for (let i = 0; i < count; i++) {
    const x = i * PLOT.w, house = { x: x + pick(6.5, 8), y: pick(8, 10), w: pick(10, 12), d: pick(9, 11) };
    const trees = Array.from({ length: 2 + (roll() < .5) }, () => ({ x: x + pick(2, 20), y: pick(21.5, 28), r: pick(1.1, 1.9) }));
    plots.push({ number: 2 * (i + 1), x, house, door: x + pick(11, 13), trees });
    const into = (owner, at, depth_cm) => add(owner, [[at, -ROAD[owner]], [at + pick(-.5, .5), house.y / 2], [at, house.y]], depth_cm, 'to the house');
    into('gas', house.x + pick(1, 3), cm(65, 85));
    into('water', house.x + pick(3.5, 5.5), cm(155, 180));
    into('power', house.x + pick(6, 7.5), cm(50, 65));
    into('fibre', house.x + pick(8, 9.7), cm(30, 45));
    if (roll() < .25) { const y = pick(21, 28); add(roll() < .6 ? 'power' : 'fibre', [[house.x + pick(1, 9), house.y + house.d], [x + pick(2, 20), y]], cm(35, 55), 'to a shed'); }
    if (roll() < .3) add('water', [[house.x + pick(1, 9), house.y + house.d], [x + pick(2, 20), pick(21, 27)]], cm(40, 70), 'to a garden tap');
    if (roll() < .12) { const y = pick(20, 29); add(roll() < .5 ? 'power' : 'fibre', [[x, y], [x + PLOT.w, y + pick(-1, 1)]], cm(45, 70), 'across the back gardens'); }
    if (roll() < .15) { const s = pick(1, 5), near = pick(.1, 1.2); add('gas', [[x + near + .6, -ROAD.gas], [x + near, s], [x + near - .3, s + pick(3, 7)], [x - 3, s + 9]], cm(60, 80), 'old branch to the neighbour'); }
  }
  return { plots, lines };
}

// The street on the page. Its gardens are rolled like all others; number 12 is laid out by hand for the first visit,
// and number 16 has a big cable that only a person may answer for.
export function pageStreet() {
  const roll = dice(2027), street = makeStreet(8, roll);
  const at = 5 * PLOT.w, mine = l => l.path.some(([x, y]) => y >= 0 && x >= at - 3.2 && x < at + PLOT.w);
  for (const owner of Object.keys(street.lines)) street.lines[owner] = street.lines[owner].filter(l => l.note === 'main' || !mine(l));
  const put = (owner, path, depth_cm, note) => street.lines[owner].push({ path: path.map(([x, y]) => [x + at, y]), depth_cm, note });
  street.plots[5] = { number: 12, x: at, house: { x: at + 8, y: 8.6, w: 11, d: 10 }, door: at + 13.2, trees: [{ x: at + 4.6, y: 23.4, r: 1.9 }, { x: at + 15.4, y: 25.2, r: 1.5 }, { x: at + 19.6, y: 4.6, r: 1.3 }] };
  put('gas', [[.95, -5], [.55, 2], [.33, 6.9], [-.7, 9.4], [-3, 10.6]], 70, 'old branch to the neighbour');
  put('gas', [[10, -5], [10.2, 4], [10, 8.6]], 75, 'to the house');
  put('water', [[11.6, -6.2], [11.6, 8.6]], 170, 'to the house');
  put('water', [[8, 17], [5.6, 19.6]], 60, 'to the garden tap');
  put('power', [[17.4, -1.1], [17.2, 8.6]], 60, 'to the house');
  put('power', [[14.5, 18.6], [18.6, 26]], 45, 'to a shed');
  put('fibre', [[4.1, -.6], [3.3, 2.2], [3.15, 11.5], [8, 12.4]], 35, 'to the house');
  const corner = 7 * PLOT.w;
  street.lines.power.push({ path: [[corner + .8, -9], [corner + 2.2, 8], [corner + 1.4, 34]], depth_cm: 120, person: true, note: 'big cable' });
  return street;
}

// An owner's map as a table: one line per row, its path as WKT in longitude and latitude. QGIS and other map programs save this format.
export function toCsv(lines) {
  const { back } = around(ORIGIN);
  return 'wkt,depth_cm,person,note\n' + lines.map(l => `"LINESTRING(${l.path.map(p => back(p).map(v => v.toFixed(7)).join(' ')).join(', ')})",${l.depth_cm},${l.person ? 'yes' : 'no'},"${l.note}"`).join('\n') + '\n';
}

if (process.argv[1]?.endsWith('make.mjs')) {
  const street = pageStreet(), here = new URL('../', import.meta.url);
  const round = v => JSON.parse(JSON.stringify(v, (k, n) => typeof n === 'number' ? Math.round(n * 100) / 100 : n));
  writeFileSync(new URL('town/street.json', here), JSON.stringify({ name: 'Buoy Lane, Null Island', origin: ORIGIN, plot: PLOT, plots: round(street.plots) }, null, 1) + '\n');
  for (const [owner, lines] of Object.entries(street.lines)) {
    mkdirSync(new URL(`owners/${owner}/`, here), { recursive: true });
    writeFileSync(new URL(`owners/${owner}/lines.csv`, here), toCsv(lines));
    console.log(owner, lines.length, 'lines');
  }
}
