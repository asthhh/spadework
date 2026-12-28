// Where in the whole yard would every desk say yes? One question holds a hole and up to 48 more places around it, so all
// of a schoolyard takes some fifty questions to each desk. No desk sends its map: each one ticks places, and here the
// ticks are laid on top of each other. Enough ticks would draw a map, though, so a real owner allows few questions a day.
import { cm, gapTo, misfit, newId, toAsk } from './job.js';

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

// A handful of the good spots, for an agent to choose from: the nearest one, and the most open one in each part of the yard.
export function pick(spots, job, yard) {
  const open = s => cm(Math.min(...[...yard.houses, ...yard.outline].map(r => gapTo([s.x, s.y], r)))), walls = s => cm(Math.min(...yard.houses.map(r => gapTo([s.x, s.y], r)))), away = s => Math.hypot(s.x - job.x, s.y - job.y);
  const fine = spots.filter(s => !s.no.length).map(s => ({ x: s.x, y: s.y, open: open(s), metres_to_nearest_building: walls(s), part: [s.y > yard.d / 2 ? 'north' : 'south', s.x < yard.w / 3 ? 'west' : s.x > 2 * yard.w / 3 ? 'east' : ''].filter(Boolean).join('-') }));
  const best = new Map(); for (const s of fine) if (!best.has(s.part) || s.open > best.get(s.part).open) best.set(s.part, s);
  const nearest = [...fine].sort((a, b) => away(a) - away(b))[0];
  return nearest ? [nearest, ...[...best.values()].filter(s => s !== nearest).sort((a, b) => b.open - a.open)] : [];
}
