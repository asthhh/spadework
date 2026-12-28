// Understands a short description of a job without any AI model, in English, Russian and Kazakh. It never guesses a
// missing number: what it did not hear stays empty, and the page asks for it.
const KIND = [
  ['posts', /\bposts?\b|\bfence|забор|столб|қоршау|бағана/i],
  ['trench', /trench|ditch|\bcable\b|\bpipe\b|\bdrain|транше|канав|кабел|труб|(^|\s)ор\s|арық|құбыр/i],
  ['tree', /\btrees?\b|sapling|\bbush|shrub|hedge|дерев|яблон|саженец|саженц|куст|ағаш|көшет|бұта/i],
  ['pond', /\bpond|\bpool|пруд|бассейн|тоған/i],
  ['hole', /\bholes?\b|\bpit\b|\bshed\b|яма|яму|ямы|сарай|шұңқыр/i],
];
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, один: 1, одну: 1, одно: 1, два: 2, две: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, двенадцать: 12, бір: 1, екі: 2, үш: 3, төрт: 4, бес: 5, алты: 6, жеті: 7, сегіз: 8, тоғыз: 9, он: 10 };
const PLACE = [['left', /\bleft|слева|лев(ой|ом|ую|ого)|сол жақ/i], ['right', /\bright|справа|прав(ой|ом|ую|ого)|оң жақ/i], ['back', /\bback|\brear|сзади|задн|позади|артқы|артында/i], ['front', /\bfront|\bstreet|улиц|перед|көше|алды[нң]/i]];
const DAYS = [/\bsun(day)?\b|воскресень|жексенбі/i, /\bmon(day)?\b|понедельник|дүйсенбі/i, /\btue(sday)?\b|вторник|сейсенбі/i, /\bwed(nesday)?\b|сред[уаы]|сәрсенбі/i, /\bthu(rsday)?\b|четверг|бейсенбі/i, /\bfri(day)?\b|пятниц|жұма/i, /\bsat(urday)?\b|суббот|(^|\s)сенбі/i];
const N = '(\\d+(?:[.,]\\d+)?)', UNIT = '(cm|mm|m|см|мм|м|metres?|meters?|centimet(?:re|er)s?|метр\\p{L}*|сантиметр\\p{L}*|feet|foot|ft|inch(?:es)?)';
const cm = v => Math.round(v * 100) / 100, metres = (n, unit) => { const v = Number(String(n).replace(',', '.')); return /^(cm|centi|см|санти)/i.test(unit) ? v / 100 : /^(mm|мм)/i.test(unit) ? v / 1000 : /^f/i.test(unit) ? v * .3048 : /^in/i.test(unit) ? v * .0254 : v; };
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), ahead = (day, n) => { const d = new Date(day); d.setDate(d.getDate() + n); return d; };

export function parse(text, now = new Date()) {
  let t = ` ${text} `.replace(/\s+/g, ' ');
  t = t.replace(/\p{L}+/gu, w => NUMBER[w.toLowerCase()] ?? w);
  const has = re => re.test(t), job = {}, take = (...patterns) => { for (const p of patterns) { const m = new RegExp(p, 'iu').exec(t); if (m) return m; } return null; };
  job.kind = KIND.find(([, re]) => has(re))?.[0];
  const deep = take(`${N}\\s*${UNIT}\\s*(?:deep|in depth|глуб|терең)`, `(?:deep|depth(?: of)?|глубин\\p{L}*|на глубину|тереңдігі)\\s*(?:is|of|до|—|-|:)?\\s*${N}\\s*${UNIT}`);
  if (deep) job.depth_cm = Math.round(metres(deep[1], deep[2]) * 100);
  const count = take('(\\d+)\\s*(?:\\p{L}+\\s+)?(?:posts?|holes?|столб|ям|бағана|шұңқыр)');
  if (count && job.kind === 'posts') job.count = Number(count[1]);
  else if (job.kind === 'posts' && has(/\ba (\p{L}+ )?post\b/iu)) job.count = 1;
  const gap = take(`(?:every|apart|spaced|через|каждые|әр)\\s*${N}\\s*${UNIT}`, `${N}\\s*${UNIT}\\s*apart`);
  if (gap && job.kind === 'posts') job.gap_m = cm(metres(gap[1], gap[2]));
  const by = take(`${N}\\s*(?:${UNIT})?\\s*(?:by|x|×|х|на)\\s*${N}\\s*${UNIT}`);
  if (by && job.kind !== 'posts') { job.length_m = cm(metres(by[1], by[2] || by[4])); job.width_m = cm(metres(by[3], by[4])); }
  const long = take(`${N}\\s*${UNIT}\\s*(?:long|в длину)`, `(?:длиной|длина|ұзындығы|length)\\s*(?:of)?\\s*${N}\\s*${UNIT}`);
  if (long && job.kind !== 'posts') job.length_m = cm(metres(long[1], long[2]));
  if (has(/digger|excavator|machine|auger|mechanical|экскаватор|техник|бурил|буром|мини-?экск|машинамен/i)) job.tool = 'machine';
  else if (has(/by hand|\bspade|\bshovel|hand tools|вручную|лопат|руками|күрек|қолмен/i)) job.tool = 'hand';
  const when = dates(t, now);
  return { job: { ...job, ...when }, where: PLACE.find(([, re]) => has(re))?.[0] || '', missing: [!job.kind && 'kind', !job.depth_cm && 'depth_cm', !when.from && 'from'].filter(Boolean) };
}

function dates(t, now) {
  const exact = [...t.matchAll(/\b(\d{4}-\d\d-\d\d)\b/g)].map(m => m[1]);
  if (exact.length) return { from: exact[0], to: exact.at(-1) };
  const next = (day, from = now) => ahead(from, (day - from.getDay() + 7) % 7 || 7), one = d => ({ from: iso(d), to: iso(d) });
  if (/week-?end|выходн|демалыс/i.test(t)) { const sat = now.getDay() === 6 ? now : next(6); return { from: iso(sat), to: iso(ahead(sat, 1)) }; }
  if (/day after tomorrow|послезавтра|бүрсігүні/i.test(t)) return one(ahead(now, 2));
  if (/tomorrow|завтра|ертең/i.test(t)) return one(ahead(now, 1));
  if (/\btoday|сегодня|бүгін/i.test(t)) return one(now);
  const named = DAYS.flatMap((re, i) => { const m = re.exec(t); return m ? [[m.index, i]] : []; }).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  if (named.length) { const from = next(named[0]); return { from: iso(from), to: iso(named.length > 1 ? next(named.at(-1), ahead(from, -1)) : from) }; }
  return {};
}

// Every number in a sentence, spelled-out ones too. An agent may pass on only numbers that were said.
export const numbersIn = text => new Set((String(text).replace(/\p{L}+/gu, w => ` ${NUMBER[w.toLowerCase()] ?? ' '} `).match(/\d+(?:[.,]\d+)?/g) || []).map(n => Number(n.replace(',', '.'))));
