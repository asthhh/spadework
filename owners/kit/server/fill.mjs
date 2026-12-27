// Turns an owner's folder (owner.json, lines.csv) into SQL for its database. The key is not in it: the server makes its own.
//   cat owners/kit/server/schema.sql > heat.sql && node owners/kit/server/fill.mjs heat >> heat.sql
//   npx wrangler d1 execute town-heat --remote --config owners/heat/wrangler.toml --file heat.sql
import { readFileSync } from 'node:fs';
import { readLines } from '../lines.js';
const text = v => `'${String(v).replaceAll("'", "''")}'`;
for (const id of process.argv.slice(2)) {
  const at = f => new URL(`../../${id}/${f}`, import.meta.url), { lines, problems } = readLines(readFileSync(at('lines.csv'), 'utf8'));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log(`DELETE FROM line WHERE owner = ${text(id)};\nINSERT INTO me VALUES (${text(id)}, ${text(JSON.stringify(JSON.parse(readFileSync(at('owner.json'), 'utf8'))))}, '') ON CONFLICT (owner) DO UPDATE SET settings = excluded.settings;`);
  for (const l of lines) console.log(`INSERT INTO line VALUES (${text(id)}, ${text(`LINESTRING(${l.path.map(p => p.map(v => v.toFixed(7)).join(' ')).join(', ')})`)}, ${l.depth_cm}, '${l.person ? 'yes' : 'no'}', ${text(l.note)});`);
}
