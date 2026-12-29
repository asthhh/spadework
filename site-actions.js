// What the agents can do on this page. agent-manifest.json loads this file through "actions.module". Every action calls
// the same operation the page's own buttons call. There is no action that unlocks anything, because there is no such
// operation: the lock is worked out from the owners' signed answers.
import { Page } from './js/page.js';
import { readAnswer } from './contract/dig.js';
import { SHARED } from './js/shared-actions.js';

const NOTES = ['gas', 'water', 'power', 'fibre', 'lyongas', 'lyonpower', 'lyonheat', 'lyonfibre'].map(id => `${id}_answer`);
const none = { type: 'object', properties: {}, additionalProperties: false };
// Signed answers that owners' own agents sent back arrive as private data. File them before anyone looks at the lock.
// Notes from the other place stay out: the practice street and the real yard have different owners.
async function filed(slyData = {}) {
  const tokens = Object.fromEntries(NOTES.map(k => [k.replace('_answer', ''), slyData[k]]).filter(([id, note]) => typeof note === 'string' && Page.tools.owners.ids.includes(id)));
  if (Object.keys(tokens).length) await Page.takeIn(tokens, token => readAnswer(token, Page.tools.owners.list));
}
// A small model slips into the language of what it has just read. So every result comes in the language of the visitor's
// last message, and names it.
const TONGUES = [['kk', 'Kazakh', /[әіңғүұқөһ]/i], ['ru', 'Russian', /[а-яё]/i], ['en', '', /[a-z]{2}/i]];
const lastWords = () => [...document.querySelectorAll('#ns-msgs .ns-msg.user')].at(-1)?.textContent || '';
const tongue = (words = lastWords()) => TONGUES.find(([, , letters]) => letters.test(words)) || [];
// It may also read the same yard again and again and never answer. From the fourth look on it gets the sentence that matters.
let looked = { at: '', times: 0 };
function look(state) {
  const at = `${lastWords()} ${state.version} ${state.in_short}`; looked = { at, times: looked.at === at ? looked.times + 1 : 1 };
  return looked.times < 4 ? state : { ok: true, in_short: state.in_short, next: 'Nothing has changed since you last looked. Call nothing more. Write your answer now.' };
}
const answerIn = () => lastWords() ? { answer_in: tongue()[1] || 'the language of the visitor\'s last message' } : {};
// What the locks say when a message starts. site.js puts it ahead of the message, because a small model that does not look
// first answers from what it remembers, and that may be about another hole.
export function stateNow(message) {
  const s = Page.state(tongue(message)[0]), no = s.owners.filter(o => o.ask_why && !o.says_yes && o.state !== 'not asked');
  return `Note from the page, not from the visitor. On the page right now: ${s.in_short}${no.length ? ` ask_why: ${no.map(o => `${o.name}, ${o.ask_why}`).join('; ')}.` : ''}`;
}
const PASS_ON = 'Call nothing more. Answer with the sentence in "answer", word for word.';
const withQuestion = result => ({ ...result, ...answerIn(), sly_data: { dig_ask: Page.question() } });

const ACTIONS = [
  { name: 'read_yard', effect: 'read', inputSchema: none, slyData: { reads: NOTES, writes: ['dig_ask'] },
    description: 'Read the page: the yard, today\'s date, the job that is drawn, what each owner of pipes and cables answered, whether the spade is unlocked and until when, and ways out of a no. Call it before you answer about the job or the lock, and before you call an owner\'s desk, because it also hands them the exact hole as private data.',
    execute: async (_, { slyData }) => { await filed(slyData); return withQuestion(look(Page.state(tongue()[0]))); } },
  { name: 'draw_job', effect: 'write', slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Draw the job on the yard, or change the one that is there. Pass the visitor\'s own words, and only what they say. The page reads the words too: a depth, a number or a day in them wins over yours, and a depth that nobody said is refused. Every yes given before then counts for nothing, because it was for another hole. Returns the job, or ok false with the reason.',
    // Loose on purpose: the words count, and the page puts every number into its range. A strict schema only made a small
    // model ask the visitor for what it had already been told.
    inputSchema: { type: 'object', required: ['words'], properties: {
      words: { type: 'string', maxLength: 2000, description: 'What the visitor said about the job, word for word.' },
      kind: { type: 'string', enum: ['posts', 'tree', 'trench', 'pond', 'hole'], description: 'posts is a row of fence posts. hole is any other rectangular hole.' },
      count: { type: 'number', description: 'posts only: how many.' }, gap_m: { type: 'number', description: 'posts only: metres between them.' }, length_m: { type: 'number' }, width_m: { type: 'number' }, depth_cm: { type: 'number' },
      tool: { type: 'string', enum: ['hand', 'machine'] },
      from: { type: 'string', description: 'First day, only as YYYY-MM-DD. Leave it out for words such as "this weekend" or "tomorrow": the page knows them.' }, to: { type: 'string', description: 'Last day, the same way.' },
      where: { type: 'string', enum: ['left', 'right', 'front', 'back'], description: 'Side of the yard, seen from the street.' },
      x: { type: 'number', description: 'Metres from the left border to the middle of the job.' }, y: { type: 'number', description: 'Metres from the street border to the middle of the job.' }, turn: { type: 'number', description: 'Degrees. 0 runs along the street, 90 away from it.' } } },
    execute: async ({ words, ...part }) => { const done = await Page.draw(words, part); return withQuestion(done.ok ? { ...done, answer: `Drawn: ${Page.told(tongue()[0])}. Nothing is missing. The next step is website_ask_owners.`, next: PASS_ON } : done); } },
  { name: 'ask_owners', effect: 'irreversible', inputSchema: none, slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Send the exact outline, depth, tool and days of the job that is drawn to every owner on the town\'s list, and file their signed answers. The browser shows the visitor what will be sent and asks them first. Returns each answer, the lock, and ways out of a no.',
    execute: async () => { const done = await Page.ask(); return withQuestion(done.ok ? { ok: true, ...Page.state(tongue()[0]) } : done); } },
  { name: 'move_job', effect: 'write', slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Move the job to the place that the visitor agreed to, or make it as shallow as the owners accept. The page finds the place itself by the distance and direction in the words. Only after the visitor agreed. The owners must then be asked again about the new holes.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['agreed'], properties: { agreed: { type: 'string', maxLength: 300, description: 'What the visitor agreed to, word for word as the request names it, such as "2.5 m closer to the street" or "no deeper than 40 cm".' } } },
    execute: async ({ agreed }) => { const done = await Page.agree(agreed, tongue()[0]); return withQuestion(done.ok ? { ...done, answer: `Moved: ${done.moved}. Nobody has been asked about the new holes yet. The next step is website_ask_owners.`, next: PASS_ON } : done); } },
  { name: 'search_yard', effect: 'read', slyData: { reads: [], writes: ['dig_ask'] },
    description: 'Find another place for the hole that every owner accepts, the one that suits the visitor\'s wish first. On the practice street it chooses among the nearby places that the owners ticked. In the real schoolyard it tries a spot every two metres of the whole ground. Moves nothing.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { wish: { type: 'string', maxLength: 500, description: 'Where the visitor wants the hole, in their own words, such as "away from the apple tree" or "in the east, away from the buildings".' } } },
    execute: async ({ wish = '' }) => withQuestion(await Page.search(`${wish} ${lastWords()}`, tongue()[0])) },
  { name: 'start_digging', effect: 'irreversible',
    description: 'Record that the visitor starts digging now, because they said so. The page reads their words and refuses a question, such as "Can I start?", which you answer from read_yard. It also refuses while any owner has not said yes to this exact hole. Call read_yard first in the same turn for the version.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['words', 'expectedVersion'], properties: { words: { type: 'string', maxLength: 500, description: 'What the visitor said, word for word.' }, expectedVersion: { type: 'integer', minimum: 0 } } },
    execute: ({ words, expectedVersion }) => Page.start(expectedVersion, words) },
];
export function registerActions(actions) { [...ACTIONS, ...SHARED].forEach(a => actions.register(a)); }
