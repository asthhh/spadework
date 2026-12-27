// What the agents can do on this page. agent-manifest.json loads this file through "actions.module". Every action calls
// the same operation the page's own buttons call. There is no action that unlocks anything, because there is no such
// operation: the lock is worked out from the owners' signed answers.
import { Page } from './js/page.js';
import { readAnswer } from './contract/dig.js';
import { SHARED } from './js/shared-actions.js';

const NOTES = ['gas_answer', 'water_answer', 'power_answer', 'fibre_answer'];
const none = { type: 'object', properties: {}, additionalProperties: false };
// Signed answers that owners' own agents sent back arrive as private data. File them before anyone looks at the lock.
async function filed(slyData = {}) {
  const tokens = Object.fromEntries(NOTES.filter(k => typeof slyData[k] === 'string').map(k => [k.replace('_answer', ''), slyData[k]]));
  if (Object.keys(tokens).length) await Page.take_in(tokens, token => readAnswer(token, Page.tools.owners.list));
}
const withQuestion = result => ({ ...result, sly_data: { dig_ask: Page.question() } });

const ACTIONS = [
  { name: 'read_yard', effect: 'read', inputSchema: none, slyData: { reads: NOTES, writes: ['dig_ask'] },
    description: 'Read the page: the yard, today\'s date, the job that is drawn, what each owner of pipes and cables answered, whether the spade is unlocked and until when, and ways out of a no. Call it before you answer about the job or the lock, and before you call an owner\'s desk, because it also hands them the exact hole as private data.',
    execute: async (_, { slyData }) => { await filed(slyData); return withQuestion(Page.state()); } },
  { name: 'draw_job', effect: 'write', slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Draw the job on the yard, or change the one that is there. It replaces the drawing, and every yes given before counts for nothing, because it was for another hole. Pass only what the visitor said. Returns the job, or ok false with the reason.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      kind: { type: 'string', enum: ['posts', 'tree', 'trench', 'pond', 'hole'], description: 'posts is a row of fence posts. hole is any other rectangular hole.' },
      count: { type: 'integer', minimum: 1, maximum: 24, description: 'posts only: how many.' }, gap_m: { type: 'number', minimum: 0.6, maximum: 6, description: 'posts only: metres between them.' },
      length_m: { type: 'number', minimum: 0.2, maximum: 25 }, width_m: { type: 'number', minimum: 0.15, maximum: 12 },
      depth_cm: { type: 'integer', minimum: 5, maximum: 600, description: 'From the visitor. Never choose it yourself.' }, tool: { type: 'string', enum: ['hand', 'machine'] },
      from: { type: 'string', format: 'date' }, to: { type: 'string', format: 'date' },
      where: { type: 'string', enum: ['left', 'right', 'front', 'back'], description: 'Side of the yard, seen from the street.' },
      x: { type: 'number', description: 'Metres from the left border to the middle of the job.' }, y: { type: 'number', description: 'Metres from the street border to the middle of the job.' }, turn: { type: 'integer', minimum: 0, maximum: 179, description: 'Degrees. 0 runs along the street, 90 away from it.' } } },
    execute: async ({ where, ...part }) => withQuestion(await Page.set(part, where)) },
  { name: 'ask_owners', effect: 'irreversible', inputSchema: none, slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Send the exact outline, depth, tool and days of the job that is drawn to every owner on the town\'s list, and file their signed answers. The browser shows the visitor what will be sent and asks them first. Returns each answer, the lock, and ways out of a no.',
    execute: async () => withQuestion(await Page.ask()) },
  { name: 'move_job', effect: 'write', slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Move the job to one of the places from ways_out that all owners accept. Only after the visitor agreed to that place. The owners must then be asked again about the new holes.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['place'], properties: { place: { type: 'integer', minimum: 0, maximum: 63, description: 'The place\'s number in ways_out.' } } },
    execute: async ({ place }) => withQuestion(await Page.goTo(place)) },
  { name: 'start_digging', effect: 'irreversible',
    description: 'Record that the visitor starts digging now. The page refuses while any owner has not said yes to this exact hole. Only when the visitor says they are starting. Call read_yard first in the same turn for the version.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['expectedVersion'], properties: { expectedVersion: { type: 'integer', minimum: 0 } } },
    execute: ({ expectedVersion }) => Page.start(expectedVersion) },
];
export function registerActions(actions) { [...ACTIONS, ...SHARED].forEach(a => actions.register(a)); }
