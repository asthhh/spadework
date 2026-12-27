// Sets up an owner's agent site: node owners/kit/new-desk.mjs <id> "<Name>" "<what it owns>"
// Then build it: node SKILL_DIR/scripts/build_network.mjs owners/<id>/<id>_desk.hocon --manifest owners/<id>/agent-manifest.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const [id, name, owns] = process.argv.slice(2);
if (!/^[a-z][a-z0-9]{1,20}$/.test(id || '') || !name || !owns) { console.error('Usage: node owners/kit/new-desk.mjs gas "Town Gas" "the gas pipes"'); process.exit(1); }
const dir = new URL(`../${id}/`, import.meta.url), put = (file, text) => writeFileSync(new URL(file, dir), text), network = `${id}_desk`;
for (const d of ['bridge/', 'runtime/']) mkdirSync(new URL(d, dir), { recursive: true });
const fill = text => text.replaceAll('<id>', id).replaceAll('<name>', name).replaceAll('<owns>', owns);
put(`${network}.hocon`, fill(readFileSync(new URL('desk.hocon', import.meta.url), 'utf8')));
const queries = ['Is this hole in your way?', 'Why do you say no, and what would get a yes?', 'How much room do you want around your lines when I dig by hand?', 'Where exactly is your line?'];
put('agent-manifest.json', JSON.stringify({
  brand: name,
  networks: [{ name: network, front_man: network, hocon: `./${network}.network.json`, description: `Ask ${name} about one exact hole. It checks its private map and answers with a signed yes, move, visit or no, never with the map.`, tags: ['agentified-website', 'buried-lines'], sample_queries: queries }],
  llm_router: { base_url: 'https://api.otari.ai/api/v1', mock: false, byok_router: 'https://api.otari.ai/api/v1' },
  allowed_peers: [], peer_policy: { mode: 'closed', deny_origins: [], note: 'Answers questions from other sites. Calls none.' },
  agent_mcp: { protocol: 'nsdeploy-agent-mcp/v1', network, front_man: network, available: false, reason: 'This is a static bundle; a public MCP facade requires an application host.' },
  theme: { primary: '#2a1b12' },
  linking: { protocol: 'nsdeploy-link/v1', exports: [{ network, front_man: network, aliases: [network], url: network }], imports: [], link_updates: { mode: 'browser-local' } },
  deployment: { mode: 'static', self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
  actions: { version: 1, module: './site-actions.js', bridge: './bridge/action-bridge.html', agentTools: ['check_shape', 'what_if', 'latest_answer', 'our_rules'] },
}, null, 2) + '\n');
put('index.html', fill(readFileSync(new URL('desk.html.txt', import.meta.url), 'utf8')));
put('links.json', JSON.stringify({ networks: { [network]: {} } }) + '\n');
put('site-actions.js', `// ${name}'s own page: the same checks its bridge offers to other sites.\nimport { share } from '../kit/bridge.js';\nexport const registerActions = actions => share(actions, '${id}', new URL('./', import.meta.url), true);\n`);
put('bridge/bridge-actions.js', `// ${name}: the checks this owner offers to other agent sites. All of them live in owners/kit/bridge.js.\nimport { share } from '../../kit/bridge.js';\nexport const registerActions = actions => share(actions, '${id}', new URL('../', import.meta.url));\n`);
put('runtime/action-bridge.js', `// One copy of the hackathon runtime serves the whole site. This owner's bridge page looks for it here.\nimport '../../../runtime/action-bridge.js';\n`);
console.log(`owners/${id}/ is ready. Add owner.json, lines.csv and a key, then build the network.`);
