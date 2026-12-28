// What an agent passes on is held against what the visitor said. The page reads the same words itself, without a model.
// A depth, a number or a day that was said wins over the agent's, a depth that nobody said is not accepted, and a size
// that nobody said is left out. So "job_clerk cannot choose a depth" is a rule of the page, not a wish in a prompt.
import { numbersIn, parse } from './parse.js';

const given = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// words: the visitor's own. part: what the agent made of them. job: the one that is drawn. deep: did the visitor ever say
// how deep it goes? Gives {part, where, words_win, made_up} for the drawing, or {reason} for the agent.
export function heard(words, part, job, deep, now = new Date()) {
  const { where, ...told } = given(part);
  for (const k of ['from', 'to']) if (!/^\d{4}-\d\d-\d\d$/.test(told[k])) delete told[k];   // "this weekend" is for the page to work out
  const { job: said, where: side } = parse(String(words), now), kind = told.kind || said.kind, other = Boolean(kind) && kind !== job.kind;
  if (!kind && !deep) return { reason: 'The visitor has not said what to dig: posts, a tree, a trench, a pond or a hole. Ask that.' };
  if (!said.depth_cm && (other || !deep || (told.depth_cm && told.depth_cm !== job.depth_cm))) return { reason: 'The visitor\'s words hold no depth. Ask how deep, in centimetres. Never choose it.' };
  const spoken = numbersIn(words), made_up = ['count', 'gap_m', 'length_m', 'width_m'].filter(k => told[k] !== undefined && said[k] === undefined && ![1, 100, 1000].some(unit => spoken.has(Math.round(told[k] * unit * 1000) / 1000)));
  for (const k of made_up) delete told[k];
  const { kind: _, tool, ...numbers } = said, spot = told.x !== undefined || told.y !== undefined;
  const words_win = Object.keys(numbers).filter(k => told[k] !== undefined && told[k] !== numbers[k]);
  return { part: given({ tool, ...told, ...numbers, kind }), where: where || (spot ? '' : side), words_win, made_up };
}

// "Can I start digging now?" is a question. "I am starting now" is not. An agent may not take the first for the second.
export const asks = words => /[?？]|\b(can|may|could|should|shall|am) (i|we)\b|\bis it\b|можно|могу|пора ли|бола (ма|ала)|болады ма|аламын ба|аламыз ба/i.test(String(words));
