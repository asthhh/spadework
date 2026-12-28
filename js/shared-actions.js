// Two checks that this page and any other agent site can use: is a permit still good, and who has to be asked here.
// A digger rental can refuse the keys, and a landscaper's site can ask the owners itself.
import { holesOf } from '../contract/dig.js';
import { readPermit, unpack } from './pass.js';

const root = new URL('../', import.meta.url), today = () => new Date().toISOString().slice(0, 10);
const list = async (of = 'town') => (await fetch(new URL(`${of}/owners.json`, root))).json();
const SAYS = { '': 'yes', silent: 'no answer in this permit', move: 'too close, move it', visit: 'a person has to come first', withdrawn: 'took its yes back', moved: 'its yes is for another hole', expired: 'its yes ran out', short: 'its yes ends before the job does' };

export const SHARED = [
  { name: 'check_permit', effect: 'read',
    description: 'Check a Spadework permit link: is this exact hole unlocked today? Every signature is checked again against the town\'s own list of owners. Only state "open" means that all owners said yes. Changes nothing.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['permit'], properties: { permit: { type: 'string', maxLength: 20000, description: 'The permit link, or the part after #p=.' } } },
    execute: async ({ permit }) => {
      const owners = await list(), name = id => owners.owners.find(o => o.id === id)?.name.en || id;
      let pass; try { pass = await unpack((/[#&]p=([\w-]+)/.exec(permit) || [, permit])[1]); } catch { return { ok: false, reason: 'This is not a permit link.' }; }
      const p = await readPermit(pass, owners, today());
      return p.problem ? { ok: false, reason: p.problem } : { ok: true, state: p.open ? 'open' : 'locked', until: p.until, today: today(), job: { id: p.ask.job, holes: holesOf(p.ask).length, depth_cm: p.ask.depth_cm, tool: p.ask.tool, from: p.ask.from, to: p.ask.to }, owners: p.rows.map(r => ({ name: name(r.owner), says: SAYS[r.why] })) };
    } },
  { name: 'owners_here', effect: 'read',
    description: 'Which owners of buried lines must say yes at a place, with the site and agent network of each, so another site can ask them itself. Changes nothing.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['longitude', 'latitude'], properties: { longitude: { type: 'number', minimum: -180, maximum: 180 }, latitude: { type: 'number', minimum: -85, maximum: 85 } } },
    execute: async ({ longitude, latitude }) => {
      const at = ({ area: [a, b] }) => longitude >= a[0] && longitude <= b[0] && latitude >= a[1] && latitude <= b[1];
      const town = await list(), lists = [town, await list('lyon')], found = lists.find(l => l.owners.some(at)), here = found?.owners.filter(at) || [];
      return here.length ? { ok: true, town: found.town, note: found.note, owners: here.map(o => o.site ? { name: o.name.en, network: new URL(o.network, new URL(o.site, root)).href } : { name: o.name.en, network: null, note: 'has no desk, so nobody can say yes for it' }) } : { ok: false, reason: `Nobody on this list covers that place. The list covers ${town.town}, longitude 0.0009 to 0.0028 and latitude 0.0008 to 0.0014. It is a practice town. A second list covers one real schoolyard near Lyon with stand-ins. For a real hole, call the owners or your national dig line.` };
    } },
];
