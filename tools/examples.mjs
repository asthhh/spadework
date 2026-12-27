// Writes contract/examples.json: questions with the fingerprints and notes they must give. For anyone writing the
// contract in another language. node tools/examples.mjs
import { writeFileSync } from 'node:fs';
import { fingerprint, sha, shapeText, sparesText } from '../contract/dig.js';
import { complete, place, toAsk } from '../js/job.js';
import { spares } from '../js/moves.js';
import { garden, IDS, office } from '../tests/helpers.mjs';
const yard = garden(12), base = { from: '2027-01-02', to: '2027-01-03' }, out = [];
const jobs = [['Eight fence posts on the left border', { ...place(complete({ kind: 'posts', ...base }), yard, 'left'), id: 'J-EXAMP1' }], ['The same posts 1.25 m to the right', { ...place(complete({ kind: 'posts', ...base }), yard, 'left'), x: 1.6, id: 'J-EXAMP1' }], ['A round pond by machine', { ...complete({ kind: 'pond', tool: 'machine', ...base, x: 11, y: 24 }), id: 'J-EXAMP2' }]];
for (const [what, job] of jobs) {
  const ask = toAsk(job, yard, spares(job, yard)), answers = {};
  for (const id of IDS) { const { token, ...a } = await office(id).ask(ask); answers[id] = { answer: a.answer, ok: a.ok, until: a.until, ...(a.max_depth_cm ? { max_depth_cm: a.max_depth_cm } : {}), ...(id === 'gas' ? { token } : {}) }; }
  out.push({ what, ask, shape_text: shapeText(ask), shape: await fingerprint(ask), spares: (await sha(sparesText(ask))).slice(0, 16), asked_on: '2026-12-27', answers });
}
writeFileSync(new URL('../contract/examples.json', import.meta.url), JSON.stringify(out, null, 1) + '\n'); console.log(out.length, 'examples');
