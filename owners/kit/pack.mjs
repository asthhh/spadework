// Gathers an owner's site into owners/<id>/dist, the way its own server sends it out. Wrangler runs this before a deploy.
//   node owners/kit/pack.mjs gas [--desk-code practice] [--yard https://asthhh.github.io/spadework/]
// The map and the key are left out: on this site only the server decides.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url)), [id, ...rest] = process.argv.slice(2), option = name => rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined;
if (!id || !existsSync(join(root, 'owners', id, 'owner.json'))) { console.error('Usage: node owners/kit/pack.mjs <owner id>'); process.exit(1); }
const own = `owners/${id}/`, out = join(root, own, 'dist');
// The owner's folder becomes the root of its site. Shared files keep their names: ../kit/ and ../../js/ then lead to /kit/ and /js/.
const placeOf = file => file.startsWith(own) ? file.slice(own.length) : file.replace(/^owners\/kit\//, 'kit/');
const done = new Set(), put = file => { const to = join(out, placeOf(file)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to, { recursive: true }); };
function follow(file) { // a module and everything it imports by name; what it loads only on demand stays behind
  if (done.has(file)) return;
  if (!file.startsWith('owners/') && /owners\//.test(readFileSync(join(root, file), 'utf8').match(/^import .*$/gm)?.join('') || '')) throw new Error(`${file} imports from owners/, which has another place on an owner's site.`);
  done.add(file); put(file);
  for (const [, , next] of readFileSync(join(root, file), 'utf8').matchAll(/^\s*(import|export)\s[^'"]*?['"](\.[^'"]+)['"]/gm)) follow(posix.join(posix.dirname(file), next));
}
rmSync(out, { recursive: true, force: true });
for (const f of ['index.html', 'agent-manifest.json', 'agent-mcp.json', 'links.json', `${id}_desk.hocon`, `${id}_desk.network.json`, 'bridge/action-bridge.html', 'bridge/agent-manifest.json']) if (existsSync(join(root, own, f))) put(own + f);
for (const f of ['runtime', 'fonts', 'favicon.svg', 'css/page.css', 'owners/kit/desk.css', 'town/street.json']) if (existsSync(join(root, f))) put(f);
for (const f of ['owners/kit/desk.js', `${own}site-actions.js`, `${own}bridge/bridge-actions.js`]) follow(f);
const owner = JSON.parse(readFileSync(join(root, own, 'owner.json'), 'utf8'));
writeFileSync(join(out, 'owner.json'), JSON.stringify({ ...owner, server: './', practice: option('--desk-code'), yard: option('--yard') }, null, 1) + '\n');
writeFileSync(join(out, '_headers'), '/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=300\n  X-Content-Type-Options: nosniff\n');
console.log(`${own}dist: ${done.size} modules, no map, no key`);
