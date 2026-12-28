// Runs the site on this computer: node tools/serve.mjs [port] [list]. Then open http://localhost:8080/spadework/
// list stands in for town/owners.json, to try owners' servers on this computer too.
// Every file goes out with the header that lets other agent sites read it, as GitHub Pages does.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)), port = Number(process.argv[2]) || 8080, list = process.argv[3];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.csv': 'text/csv', '.wasm': 'application/wasm' };
createServer(async (req, res) => {
  const head = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!path.startsWith('/spadework/')) { res.writeHead(302, { ...head, Location: '/spadework/' }).end(); return; }
    let file = list && path === '/spadework/town/owners.json' ? list : root + path.slice('/spadework/'.length);
    if ((await stat(file)).isDirectory()) { if (!path.endsWith('/')) { res.writeHead(301, { ...head, Location: `${path}/` }).end(); return; } file += '/index.html'; }
    const body = await readFile(file);
    res.writeHead(200, { ...head, 'Content-Type': `${TYPES[extname(file)] || 'application/octet-stream'}; charset=utf-8` }).end(body);
  } catch { res.writeHead(404, { ...head, 'Content-Type': 'text/plain' }).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/spadework/`));
