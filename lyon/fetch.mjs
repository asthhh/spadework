// Downloads the real part: every primary school ground in greater Lyon, the buildings on it, and the buried lines that
// four network owners publish as open data. lyon/README.md names the sources and their licences.
//   node lyon/fetch.mjs out [id of the ground for the page]
// Writes out/schools.json (every ground, in centimetres from its own corner), out/yard.json and out/yard.jpg (one ground).
import { mkdirSync, writeFileSync } from 'node:fs';
import { around } from '../contract/dig.js';

const [out = 'out', PAGE = 'SURFACTI0000000228321961'] = process.argv.slice(2), AREA = [4.68, 45.55, 5.05, 45.93], NEAR = 14;
const IGN = 'https://data.geopf.fr/wfs/ows', CITY = 'https://data.grandlyon.com/geoserver/metropole-de-lyon/ows', PHOTO = 'https://imagerie.data.grandlyon.com/all/wms';
const GRDF = 'https://opendata.grdf.fr/api/explore/v2.1/catalog/datasets/cartographie-du-reseau-grdf-en-service', ENEDIS = 'https://opendata.enedis.fr/data-fair/api/v1/datasets/';
const CABLES = { low: 't8t1f6gz4u4jupflxkob-yj2', medium: 'dld8womlmzxpcox425-7yhma' };
mkdirSync(out, { recursive: true });

const rest = ms => new Promise(done => setTimeout(done, ms));
async function get(url, as = 'json', tries = 7) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(300e3), headers: { 'User-Agent': 'spadework (github.com/asthhh/spadework)' } });
      if (r.ok) return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer());
      throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    } catch (e) { if (i + 1 >= tries) throw new Error(`${url.slice(0, 160)}: ${e.message}`); await rest(1500 * 2 ** i); }
  }
}
const wfs = (base, type, more) => get(`${base}?${new URLSearchParams({ service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: type, outputFormat: 'application/json', srsName: 'EPSG:4326', ...more })}`);
const linesOf = f => !f.geometry ? [] : f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
const ringsOf = f => !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map(p => p[0]);
const boxOf = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
const wider = ([x0, y0, x1, y1], m) => { const { back } = around([x0, y0]), far = around([x1, y1]); return [...back([-m, -m]), ...far.back([m, m])]; };

// ---- the grounds ----------------------------------------------------------------------------------------------------
const towns = new Set((await get('https://geo.api.gouv.fr/epcis/200046977/communes?fields=code')).map(c => c.code));
const inCity = code => towns.has(code) || (code?.startsWith('6938') && towns.has('69123'));   // the nine districts of Lyon have codes of their own
let grounds = [];
for (let start = 0; ; start += 1000) {
  const page = await wfs(IGN, 'BDTOPO_V3:zone_d_activite_ou_d_interet', { count: 1000, startIndex: start, sortBy: 'cleabs', cql_filter: `BBOX(geometrie,${AREA},'EPSG:4326') AND nature='Enseignement primaire' AND fictif=false` });
  grounds.push(...page.features);
  if (page.features.length < 1000) break;
}
console.log(grounds.length, 'grounds in the box');
grounds = grounds.filter(f => inCity(f.properties.insee_commune) && /service/i.test(f.properties.etat_de_l_objet || 'En service'));
console.log(grounds.length, 'in greater Lyon');

// ---- lines that come as one file ------------------------------------------------------------------------------------
const whole = { gas: (await get(`${GRDF}/exports/geojson?${new URLSearchParams({ where: `in_bbox(geo_shape,${AREA[1]},${AREA[0]},${AREA[3]},${AREA[2]})`, limit: -1 })}`)).features };
console.log('gas', whole.gas.length);
for (const [owner, type] of [['heat', 'nrj_energie.rcu_canalisation'], ['fibre', 'tel_telecom.fibre_rip_thd']]) {
  whole[owner] = (await wfs(CITY, `metropole-de-lyon:${type}`, { count: 200000 })).features;
  console.log(owner, whole[owner].length, JSON.stringify(whole[owner][0].properties));
}
const boxed = Object.fromEntries(Object.entries(whole).map(([owner, all]) => [owner, all.flatMap(f => linesOf(f).map(path => ({ path: path.map(p => p.slice(0, 2)), box: boxOf(path), note: owner === 'heat' ? `${f.properties.type} ${f.properties.sens}` : '' })))]));
const within = (all, [x0, y0, x1, y1]) => all.filter(l => l.box[2] > x0 && l.box[0] < x1 && l.box[3] > y0 && l.box[1] < y1);

// ---- each ground ----------------------------------------------------------------------------------------------------
const cm = v => Math.round(v * 100);
// Keeps the stretches of a line that come within reach of the ground.
function cut(path, [x0, y0, x1, y1]) {
  const parts = []; let run = null;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]], near = Math.min(a[0], b[0]) < x1 && Math.max(a[0], b[0]) > x0 && Math.min(a[1], b[1]) < y1 && Math.max(a[1], b[1]) > y0;
    if (!near) { run = null; continue; }
    if (!run) parts.push(run = [a]);
    run.push(b);
  }
  return parts;
}
async function survey(f) {
  const outline = ringsOf(f), box = boxOf(outline.flat()), wide = wider(box, NEAR), origin = box.slice(0, 2).map(v => Math.round(v * 1e7) / 1e7), { flat } = around(origin);
  const size = flat(box.slice(2)), reach = [-NEAR, -NEAR, size[0] + NEAR, size[1] + NEAR], metres = path => cut(path.map(p => flat(p)), reach).map(part => part.map(p => p.map(cm)));
  const [houses, low, medium] = await Promise.all([
    wfs(IGN, 'BDTOPO_V3:batiment', { count: 1000, bbox: `${wider(box, 3)},EPSG:4326` }),
    ...Object.values(CABLES).map(id => get(`${ENEDIS}${id}/lines?${new URLSearchParams({ bbox: wide, size: 1000, format: 'geojson' })}`)),
  ]);
  const cable = (set, note) => set.features.flatMap(linesOf).flatMap(metres).map(path => ({ path, note }));
  return {
    id: f.properties.cleabs, town: f.properties.insee_commune, origin, outline: outline.map(r => r.map(p => flat(p).map(cm))),
    houses: houses.features.filter(h => h.properties.etat_de_l_objet !== 'En projet' && h.properties.etat_de_l_objet !== 'En ruine').flatMap(ringsOf).map(r => r.map(p => flat(p).map(cm))),
    lines: { ...Object.fromEntries(Object.entries(boxed).map(([owner, all]) => [owner, within(all, wide).flatMap(l => metres(l.path).map(path => l.note ? { path, note: l.note } : { path }))])), power: [...cable(low, 'low voltage'), ...cable(medium, 'medium voltage')] },
  };
}
const done = [], queue = [...grounds]; let failed = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const f = queue.shift();
    try { done.push(await survey(f)); } catch (e) { failed++; console.log('left out', f.properties.cleabs, e.message); }
    if (done.length % 50 === 0) console.log(done.length, 'of', grounds.length);
  }
}));
done.sort((a, b) => a.id < b.id ? -1 : 1);
const made = new Date().toISOString().slice(0, 10);
writeFileSync(`${out}/schools.json`, JSON.stringify({ v: 'spadework-lyon/1', made, grounds: done }));
console.log(done.length, 'grounds,', failed, 'left out', Object.fromEntries(['gas', 'power', 'heat', 'fibre'].map(o => [o, done.reduce((s, g) => s + g.lines[o].length, 0)])));

// ---- the ground on the page: also a photo from above, and what the city's survey sees on the surface -------------------
const f = grounds.find(g => g.properties.cleabs === PAGE), ground = done.find(g => g.id === PAGE), box = boxOf(ringsOf(f).flat());
const covers = {};
for (const [what, type] of [['points', 'pub_pcrs.affleurantpointpcrs'], ['plates', 'pub_pcrs.affleurantenveloppepcrs'], ['trees', 'pub_pcrs.arbrepcrs']]) {
  const [x0, y0, x1, y1] = wider(box, 30), { flat } = around(ground.origin);
  const set = await get(`${CITY}?${new URLSearchParams({ SERVICE: 'WFS', VERSION: '2.0.0', REQUEST: 'GetFeature', typename: `metropole-de-lyon:${type}`, outputFormat: 'application/json', SRSNAME: 'EPSG:4326', count: 5000, bbox: `${y0},${x0},${y1},${x1},urn:ogc:def:crs:EPSG::4326` })}`);
  covers[what] = set.features.map(q => { const g = q.geometry, pts = g.type === 'Point' ? [g.coordinates] : g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0], c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]); return { at: flat(c).map(cm), net: q.properties.idnaturereseau, kind: q.properties.idnatureaffleurant || q.properties.reference, seen: q.properties.dateleve }; });
}
const photoOf = async (file, frame, px) => {
  const { flat } = around(ground.origin), from = flat(frame.slice(0, 2)), to = flat(frame.slice(2)), W = Math.round((to[0] - from[0]) / px), H = Math.round((to[1] - from[1]) / px);
  writeFileSync(`${out}/${file}`, await get(`${PHOTO}?${new URLSearchParams({ SERVICE: 'WMS', VERSION: '1.3.0', REQUEST: 'GetMap', LAYERS: 'ortho_latest', STYLES: '', CRS: 'EPSG:4326', BBOX: `${frame[1]},${frame[0]},${frame[3]},${frame[2]}`, WIDTH: W, HEIGHT: H, FORMAT: 'image/jpeg' })}`, 'bytes'));
  console.log(file, W, H); return { px: [W, H], from, to };
};
// The ground at 5 cm to a pixel, and the streets around it at 20 cm, for a tall screen that shows the whole of it.
const { back } = around(ground.origin), photo = await photoOf('yard.jpg', wider(box, 22), .05), streets = await photoOf('around.jpg', [...back([-74, -92]), ...back([230, 172])], .2);
writeFileSync(`${out}/yard.json`, JSON.stringify({ ...ground, made, covers, photo, around: streets }));
