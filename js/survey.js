// Where in the whole yard would every desk say yes? One question holds a hole and up to 48 more places around it, so all
// of a schoolyard takes some fifty questions to each desk. No desk sends its map: each one ticks places, and here the
// ticks are laid on top of each other. Enough ticks would draw a map, though, so a real owner allows few questions a day.
import { crownGap, gapTo, misfit, newId, toAsk } from './job.js';

const REACH = [-6, -4, -2, 0, 2, 4, 6], BLOCK = 14;                        // a spot every 2 m, 49 spots to a question
// What the answers depend on. Another size, depth or tool needs new questions, another place does not.
export const sort = job => [job.kind, job.count, job.gap_m, job.length_m, job.width_m, job.depth_cm, job.tool, job.turn].join(' ');

// told(spots) after each round, with {x, y, no: ids of the desks that did not say yes}. Gives all of them at the end.
export async function survey(job, yard, owners, told) {
  const id = newId(), all = [], rounds = [];
  for (let y = BLOCK / 2; y < yard.d + BLOCK / 2; y += BLOCK) for (let x = BLOCK / 2; x < yard.w + BLOCK / 2; x += BLOCK) {
    const spots = REACH.flatMap(dy => REACH.map(dx => [dx, dy])).filter(([dx, dy]) => !misfit({ ...job, x: x + dx, y: y + dy }, yard));
    if (spots.length) rounds.push({ x, y, spots });
  }
  await Promise.all(rounds.map(async ({ x, y, spots }) => {
    const around = spots.filter(([dx, dy]) => dx || dy), said = await owners.ask(toAsk({ ...job, id, x, y }, yard, around), () => {});
    const yes = (r, i) => i < 0 ? r.answer?.answer === 'clear' : r.answer?.ok?.[i] === '1';
    const found = spots.map(m => ({ x: x + m[0], y: y + m[1], no: owners.desks.filter((_, k) => !yes(said[k], around.indexOf(m))) }));
    all.push(...found); told(found);
  }));
  return all;
}

// A handful of the good spots, for an agent to choose from: the nearest one, and in each part of the yard the one with the
// most room to the buildings, the fence and the tree crowns. Every desk may say yes to a spot under an old tree, but no
// agent offers it: the roots are there.
export function pick(spots, job, yard) {
  const gap = (s, rings) => Math.min(...rings.map(r => gapTo([s.x, s.y], r))), away = s => Math.hypot(s.x - job.x, s.y - job.y), short = v => Math.round(v * 10) / 10;
  const fine = spots.filter(s => !s.no.length).flatMap(s => {
    const walls = gap(s, yard.houses), crown = crownGap([s.x, s.y], yard.crowns || []); if (crown < 1.5) return [];
    return [{ x: s.x, y: s.y, open: Math.min(walls, crown, gap(s, yard.outline)), metres_to_nearest_building: short(walls), metres_to_nearest_tree_crown: short(crown), part: [s.y > yard.d / 2 ? 'north' : 'south', s.x < yard.w / 3 ? 'west' : s.x > 2 * yard.w / 3 ? 'east' : ''].filter(Boolean).join('-') }];
  });
  const best = new Map(); for (const s of fine) if (!best.has(s.part) || s.open > best.get(s.part).open) best.set(s.part, s);
  const nearest = [...fine].sort((a, b) => away(a) - away(b))[0];
  return nearest ? [nearest, ...[...best.values()].filter(s => s !== nearest).sort((a, b) => b.open - a.open)] : [];
}
// The page reads the wish itself, in three languages, and puts the spots that suit it first. A small model that only got
// the list took the nearest one, whatever the visitor had asked for.
const SIDES = [['north', /\bnorth|север|солтүстік/i], ['south', /\bsouth|(^|[^а-яё])юг|южн|оңтүстік/i], ['east', /\b(north|south)?[- ]?east|восто[кч]|шығыс/i], ['west', /\b(north|south)?[- ]?west|запад|батыс/i]];
const ROOM = /\bopen\b|away from|far from|further from|farther from|\bmiddle|\bcent(re|er)|подальше|далеко от|дальше от|простор|открыт|середин|алыс|ашық жер|орта/i;
const wants = (list, wish) => list.filter(([, re]) => re.test(wish)).map(([side]) => side);
export function suits(best, wish = '') {
  const sides = wants(SIDES, wish), hits = s => sides.filter(side => s.part.includes(side)).length;
  if (!sides.length && !ROOM.test(wish)) return null;
  return [...best].sort((a, b) => hits(b) - hits(a) || b.open - a.open);
}
// The same on the practice street, where only the places around the hole are known: the ones that every owner ticked.
const WAYS = [['left', /\bleft|слева|лев(ой|ом|ую|ого|ее)|влево|сол жақ|солға/i], ['right', /\bright|справа|прав(ой|ом|ую|ого|ее)|вправо|оң жақ|оңға/i], ['street', /\bstreet|\bfront|улиц|көше/i], ['back', /\bback\b|\brear|сзади|задн|вглубь|артқы|артына/i], ['house', /\bhouse|(^|[^а-яё])дом|үй(ге|дің)/i]];
const TREES = /\btrees?\b|\broots?\b|apple|дерев|яблон|корн|ағаш|тамыр/i;
export function suitsStreet(places, wish = '') {
  const ways = wants(WAYS, wish), trees = TREES.test(wish), hits = p => ways.filter(way => p.ways.includes(way)).length;
  if (!ways.length && !trees) return null;
  return [...places].sort((a, b) => hits(b) - hits(a) || (trees ? b.metres_to_nearest_tree - a.metres_to_nearest_tree : 0) || a.metres - b.metres);
}
// Which way out did somebody agree to? The words name a place by its distance and direction, or the smaller depth. places
// are {metres, toward: its direction in every language}, the one offered last first, and that one is meant when the words
// name none. Gives the place, 'depth', or null when they name a distance that no place has.
export function named(words, places, depth) {
  const text = String(words).replace(/(\d),(\d)/g, '$1.$2').replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2010-\u2015]/g, '-');
  const said = [...text.matchAll(/(\d+(?:\.\d+)?) ?(?:m|м)(?:et(?:re|er)s?|етр[а-яё]*)?(?![a-zа-яё])/gi)].map(m => Number(m[1]));
  if (!said.length) return depth && (new RegExp(`(^|\\D)${depth} ?(cm|см)`, 'i').test(text) || /shallow|deeper|depth|мельче|глуб|тереңд/i.test(text)) ? 'depth' : places[0] || null;
  const same = p => Math.max(0, ...p.toward.filter(way => text.includes(way)).map(way => way.length));
  return places.filter(p => said.includes(p.metres)).sort((a, b) => said.indexOf(a.metres) - said.indexOf(b.metres) || same(b) - same(a))[0] || null;
}
