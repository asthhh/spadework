// Turns an owner's folder (owner.json, lines.csv, optional practice-key.json) into SQL for its database:
//   node owners/kit/server/fill.mjs gas > gas.sql     then     npx wrangler d1 execute spadework --file gas.sql
import { existsSync, readFileSync } from 'node:fs';
import { readLines } from '../lines.js';
const text = v => `'${String(v).replaceAll("'", "''")}'`;
for (const id of process.argv.slice(2)) {
  const at = f => new URL(`../../${id}/${f}`, import.meta.url), { lines, problems } = readLines(readFileSync(at('lines.csv'), 'utf8'));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  const key = existsSync(at('practice-key.json')) ? JSON.stringify(JSON.parse(readFileSync(at('practice-key.json'), 'utf8'))) : ''; // no key here: the server makes its own on the first request
  console.log(`DELETE FROM line WHERE owner = ${text(id)};\nINSERT OR REPLACE INTO me VALUES (${text(id)}, ${text(JSON.stringify(JSON.parse(readFileSync(at('owner.json'), 'utf8'))))}, ${text(key)});`);
  for (const l of lines) console.log(`INSERT INTO line VALUES (${text(id)}, ${text(`LINESTRING(${l.path.map(p => p.map(v => v.toFixed(7)).join(' ')).join(', ')})`)}, ${l.depth_cm}, '${l.person ? 'yes' : 'no'}', ${text(l.note)});`);
}
