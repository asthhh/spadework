// The page: one yard, one job, its owners' signed answers. Buttons, the keyboard and the agents all call the operations
// at the bottom of this file, so everybody lives by the same rules. No operation can unlock anything: the lock is
// worked out from the answers by permit.js each time the page draws itself.
import { fingerprint, shapeText, holesOf } from '../contract/dig.js';
import { plusDays } from '../owners/kit/answer.js';
import { Owners } from './ask.js';
import { Garden } from './garden.js';
import { complete, holes, keepIn, KINDS, misfit, newId, place, cm, toAsk } from './job.js';
import { asks, heard } from './heard.js';
import { Log } from './log.js';
import { pack } from './pass.js';
import { heading, shallower, shared, spares } from './moves.js';
import { parse } from './parse.js';
import { decide } from './permit.js';
import { padlock } from './padlock.js';
import { sideView } from './side.js';
import { dayText, LANGS, WORDS } from './words.js';
import { linesUnder } from './practice.js';
import { near } from './near.js';
import { Tries } from './tries.js';

const $ = s => document.querySelector(s), base = new URL('../', import.meta.url).href;
// The owners answer from their own servers. ?owners=here practises with copies of the four in this browser instead.
const HERE = new URLSearchParams(location.search).get('owners') === 'here', townList = `town/owners${HERE ? '-here' : ''}.json`;
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n; };
const S = { lang: 'en', got: [], tokens: new Map(), said: {}, waiting: new Set(), shape: '', asked: null, first: null, days: 0, started: false, under: null, version: 0, touched: 0, deep: false };
let W = WORDS.en, garden, owners, street, tries;
const log = new Log(() => drawLog());

const today = () => plusDays(new Date().toISOString().slice(0, 10), S.days);
const name = id => owners.list.owners.find(o => o.id === id).name[S.lang], day = d => dayText(S.lang, d);
const sight = () => decide({ job: S.job.id, shape: S.shape, to: S.job.to }, owners.ids, S.got, today());
// Every question carries the same list of nearby places, worked out from the job, so an answer always fits its question.
const nearby = () => spares(S.job, S.yard), question = (moves = []) => toAsk(S.job, S.yard, moves);

function yardAt(number) {
  const i = street.plots.findIndex(p => p.number === number), p = street.plots[i], shift = q => ({ ...q, x: cm(q.x - p.x) });
  const kx = 111319.458, neighbours = street.plots.filter((q, k) => Math.abs(k - i) === 1).map(q => ({ house: shift(q.house), door: q.door - p.x }));
  return { number, origin: [street.origin[0] + p.x / kx, street.origin[1]], w: street.plot.w, d: street.plot.d, house: shift(p.house), door: p.door - p.x, trees: p.trees.map(shift), neighbours };
}

// ---- words about the job ----------------------------------------------------------------------------------------------
const what = j => j.kind === 'posts' ? W.posts(j.count) : `${W[j.kind]} ${W.size(j.length_m, j.width_m)}`;
const allOf = j => [what(j), W.deep(j.depth_cm), W[j.tool]].join(', ');
const days = j => j.from === j.to ? day(j.from) : `${day(j.from)} – ${day(j.to)}`;
const wayOf = move => heading(S.job, move, S.yard).map(w => W.toward[w]).join(', ');
const metres = move => cm(Math.round(Math.hypot(...move) * 20) / 20);

// The best way out of a no: a place all owners ticked, or a depth all of them accept.
function plan() {
  const p = sight();
  if (p.open || !S.asked || S.asked.shape !== S.shape || S.waiting.size) return null;
  const answers = p.rows.map(r => r.answer).filter(a => a?.shape === S.shape);
  if (answers.length < owners.ids.length) return { silent: p.rows.filter(r => r.why === 'silent').map(r => r.owner) };
  const visit = p.rows.find(r => r.why === 'visit' || r.why === 'withdrawn');
  if (visit) return { visit: visit.owner };
  const places = shared(nearby(), answers);
  return { move: places[0] || null, places, depth_cm: shallower(answers) };
}

// ---- drawing ----------------------------------------------------------------------------------------------------------
function draw() {
  const p = sight(), way = plan(), late = S.started && !p.open;
  document.documentElement.lang = S.lang;
  garden.draw(S.job, { open: p.open, label: `${what(S.job)}. ${W.deep(S.job.depth_cm)}`, move: way?.move, moveLabel: way?.move ? W.metresTo(metres(way.move), wayOf(way.move)) : '' });
  const box = $('.lock-side'); box.classList.toggle('is-open', p.open); box.classList.toggle('is-stop', late);
  const yes = p.rows.filter(r => r.open).length, bad = p.rows.find(r => !r.open);
  $('#state').textContent = late ? W.stop : S.started ? W.started : p.open ? W.unlocked(day(p.until)) : W.locked;
  $('#state-note').textContent = late ? W.stopNote(name(bad.owner)) : S.started ? W.startedNote : p.open ? W.only(allOf(S.job)) : !S.asked ? W.none : W.yes(yes, p.rows.length);
  const last = $('#lock-line');   // under the newest answer in the chat, so no model has the last word
  if (last) { last.className = late ? 'is-stop' : p.open ? 'is-open' : ''; last.textContent = [$('#state'), $('#state-note')].map(n => n.textContent.replace(/\.$/, '')).join('. ') + '.'; }
  $('#owners').replaceChildren(...p.rows.map(row));
  drawNext(p, way);
  drawFacts(); drawSlip(p); tries.draw(W);
}
const whyOf = r => S.waiting.has(r.owner) ? 'wait' : S.said[r.owner]?.refused || (r.why === 'silent' && !S.asked ? 'new' : r.why);
const tells = r => W.why[whyOf(r)](r.answer ? day(r.answer.until) : '');
function row(r) {
  const why = whyOf(r);
  const li = el('li', { className: `${r.owner} ${r.open ? 'yes' : why === 'wait' ? 'wait' : why === 'new' || why === 'moved' ? '' : 'no'}` });
  li.append(padlock(r.owner), el('b', { textContent: name(r.owner) }), el('span', { textContent: tells(r) }));
  return li;
}
function drawNext(p, way) {
  const go = (text, act, cls = 'main') => { const b = el('button', { type: 'button', className: cls, textContent: text }); b.dataset.do = act; return b; }, line = (text, cls = '') => el('p', { textContent: text, className: cls }), wrong = misfit(S.job, S.yard);
  let parts;
  if (S.waiting.size) { const b = go(W.asking + '…', ''); b.disabled = true; parts = [b]; }
  else if (S.started) parts = [!p.open && line(W.stopNote(name(p.rows.find(r => !r.open).owner)), 'lead'), go(W.stopIt, 'done')];
  else if (p.open) parts = [go(S.under ? W.hide : W.see, 'reveal', 'main go'), el('div', { className: 'pair' }, el('a', { className: 'also', target: '_blank', textContent: W.gate, href: S.pass || '#' }), go(W.start, 'start', 'also')), el('small', { textContent: W.openNote })];
  else if (wrong) parts = [line(W.misfit[wrong], 'lead')];
  else if (way?.visit) parts = [line(W.person(name(way.visit)), 'lead'), el('a', { href: owners.desk(way.visit, S.job.id, S.lang), target: '_blank', className: 'also', textContent: W.desk(name(way.visit)) })];
  else if (way && !way.silent) parts = [
    way.move ? line(W.fits(metres(way.move), wayOf(way.move)), 'lead') : line(W.noPlace, 'lead'),
    way.move && go(W.moveIt, 'take', 'main go'), way.depth_cm && go(W.shallow(way.depth_cm), 'shallow', way.move ? 'also' : 'main go')];
  else if (way?.silent.length === owners.ids.length && !HERE) parts = [go(W.again, 'ask'), line(W.allQuiet), el('a', { className: 'also', href: `?owners=here&lang=${S.lang}`, textContent: W.practiseHere })];
  else parts = [go(S.asked ? W.again : W.ask(owners.ids.length), 'ask'), el('small', { textContent: W.askNote })];
  $('#next').replaceChildren(...parts.filter(Boolean));
}
function drawFacts() {
  const box = $('#facts'), j = S.job, sum = box.querySelector('summary'), form = box.querySelector('.facts-form');
  sum.replaceChildren(el('b', { textContent: `${allOf(j)}, ${days(j)}` }), ' ', el('u', { textContent: W.change }));
  if (form.contains(document.activeElement)) return;
  const pick = (key, options, value) => el('select', { name: key }, ...options.map(([v, t]) => el('option', { value: v, textContent: t, selected: String(v) === String(value) }))), num = (key, value, min, max, step) => el('input', { type: 'number', name: key, value, min, max, step });
  const field = (label, control) => el('label', {}, label, control), turn = el('button', { type: 'button', textContent: W.turn }); turn.dataset.do = 'turn';
  form.replaceChildren(field(W.kind, pick('kind', Object.keys(KINDS).map(k => [k, k === 'posts' ? W.count : W[k]]), j.kind)),
    ...(j.kind === 'posts' ? [field(W.count, num('count', j.count, 1, 24, 1)), field('↔ m', num('gap_m', j.gap_m, .6, 6, .1))] : [field('↔ m', num('length_m', j.length_m, .2, 25, .1)), field('↕ m', num('width_m', j.width_m, .15, 12, .1))]),
    field(`${W.depth}, cm`, num('depth_cm', j.depth_cm, 5, 600, 5)), field(W.tool, pick('tool', [['hand', W.hand], ['machine', W.machine]], j.tool)),
    field(W.from, el('input', { type: 'date', name: 'from', value: j.from })), field(W.to, el('input', { type: 'date', name: 'to', value: j.to, min: j.from })), turn);
}
function drawSlip(p) {
  const last = [...p.rows].map(r => r.answer).filter(Boolean).sort((a, b) => a.at < b.at ? 1 : -1), a = last.find(x => x.answer !== 'clear') || last[0], box = $('#slip');
  if (!a) { box.replaceChildren(el('p', { textContent: W.logEmpty })); return; }
  const ok = [...(a.ok || '')], lines = [[W.slip.owner, name(a.owner)], [W.slip.job, a.job], [W.slip.shape, a.shape], [W.slip.answer, W.says[a.answer]], ok.length && [W.slip.ok, W.of(ok.filter(c => c === '1').length, ok.length)], [W.slip.until, day(a.until)], [W.slip.n, `${day(a.at.slice(0, 10))}, ${a.at.slice(11, 19)} UTC`], [W.slip.by, W.by[a.by] || ''], [W.slip.sig, `${S.tokens.get(`${a.owner} ${a.job} ${a.n}`)?.split('.')[2].slice(0, 28)}… ${W.sigOk}`]];
  box.replaceChildren(el('dl', {}, ...lines.filter(Boolean).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
}
function drawLog(wrong = 0) {
  const say = l => {
    const a = l.args.map((x, i) => l.what === 'said' && i === 1 ? W.says[x] : l.what === 'refused' && i === 1 ? W.bad[x] : owners.ids.includes(x) ? name(x) : /^\d{4}-\d\d-\d\d$/.test(x) ? day(x) : x);
    return W.log[l.what](...(l.what === 'drew' ? [allOf(l.data)] : a));
  };
  const box = $('#log');
  box.replaceChildren(...(log.lines.length ? log.lines.map(l => el('li', { className: l.n === wrong ? 'wrong' : '' }, el('i', { textContent: l.n }), say(l), el('code', { textContent: (l.print || '').slice(0, 7) }))) : [el('li', { className: 'empty', textContent: W.logEmpty })]));
  box.scrollTop = box.scrollHeight;
}
function texts() {
  W = WORDS[S.lang];
  for (const n of document.querySelectorAll('[data-w]')) n.textContent = n.dataset.w.split('.').reduce((o, k) => o[k], W);
  const say = $('#words'), typed = say.value; say.placeholder = W.sample;
  say.rows = 2; say.value = W.sample; if (say.scrollHeight > say.clientHeight + 2) say.rows = 3; say.value = typed;
  $('.langs').replaceChildren(...Object.entries(LANGS).map(([code, text]) => { const b = el('button', { type: 'button', textContent: text, lang: code }); b.dataset.lang = code; b.setAttribute('aria-pressed', code === S.lang); return b; }));
  $('#which').replaceChildren(...street.plots.map(p => el('option', { value: p.number, textContent: p.number === 16 ? `16 (${W.bigCable})` : p.number, selected: p.number === S.yard.number })));
  const fact = ([big, text, source, url]) => el('li', {}, el('b', { textContent: big }), el('span', { textContent: text }), url && el('a', { href: url, textContent: source }));
  $('#why').replaceChildren(...W.facts.map(fact)); $('#numbers').replaceChildren(...W.numbers.map(fact)); $('#cannot').replaceChildren(...W.cannot.map(t => el('li', { textContent: t })));
  $('#sayings').replaceChildren(...W.sayings.map(t => el('button', { type: 'button', textContent: t, onclick: () => { const box = $('#ns-input'); if (window.spadeworkAssistant?.ready) window.spadeworkAssistant.say(t); else if (box) { box.value = t; $('#agent-app details.ns-settings, #agent-app details')?.setAttribute('open', ''); box.focus(); } } })));
  $('#desks').replaceChildren(...owners.ids.map(id => { const a = el('a', { href: owners.desk(id, S.job.id, S.lang), target: '_blank' }, el('b', { textContent: name(id) }), el('span', { textContent: W.deskLink })); a.style.setProperty('--c', `var(--${id})`); return el('li', {}, a); }));
}

// The whole page in a few sentences, for agents. A small model passes these on better than it reads a table.
function inShort(p, way) {
  const no = S.asked ? p.rows.filter(r => !r.open).map(r => `${name(r.owner)}: ${tells(r)}`) : [];
  return [`${what(S.job)}, ${W.deep(S.job.depth_cm)}, ${W[S.job.tool]}, ${days(S.job)}.`, `${S.started ? W.started : p.open ? W.unlocked(day(p.until)) : W.locked}.`, S.asked ? W.yes(p.rows.length - no.length, p.rows.length) : W.none, ...no,
    way?.move ? W.fits(metres(way.move), wayOf(way.move)) : '', way?.depth_cm ? `${W.shallow(way.depth_cm)}.` : '', way && !way.move && !way.silent && !way.visit ? W.noPlace : ''].filter(Boolean).join(' ');
}

// The ways out of a no: the nearest places that all owners accept, the ones farthest from the trees, a smaller depth.
function waysOut(way) {
  const all = (way.places || []).map((m, i) => ({ place: i, metres: metres(m), direction: wayOf(m), metres_to_nearest_tree: treeGap(m) })), by = [...all].sort((a, b) => b.metres_to_nearest_tree - a.metres_to_nearest_tree), far = by[0];
  const say = p => `place ${p.place}, ${W.metresTo(p.metres, p.direction)}, ${p.metres_to_nearest_tree} m from the nearest tree`;
  return {
    in_short: [all[0] && `Nearest: ${say(all[0])}.`, far && far !== all[0] && `Farthest from the trees: ${say(far)}.`, all[0] && `The job is ${treeGap([0, 0])} m from the nearest tree now.`, way.depth_cm && `${W.shallow(way.depth_cm)}.`].filter(Boolean).join(' ') || null,
    places_all_owners_accept: all.filter(p => p.place < 5 || by.indexOf(p) < 3), or_no_deeper_than_cm: way.depth_cm ?? null, waiting_for_a_person_of: way.visit ?? null, no_answer_from: way.silent ?? [],
  };
}

// ---- operations: buttons and agents call these ------------------------------------------------------------------------
async function changed(note) {
  S.version++; S.touched = Date.now(); S.shape = ''; if (S.under) Page.reveal(false);
  draw();
  const text = shapeText(question()), print = await fingerprint(question());
  if (text === shapeText(question())) { S.shape = print; draw(); }
  if (note) log.add(...note);
}
async function file(id, result) {
  S.waiting.delete(id); delete S.said[id]; S.touched = Date.now();
  if (result.answer) {
    const key = `${id} ${result.answer.job} ${result.answer.n}`;
    if (!S.got.some(a => a.owner === id && a.job === result.answer.job && a.n === result.answer.n)) { S.version++; S.got.push(result.answer); log.add('said', [id, result.answer.answer], result.token); }
    S.tokens.set(key, result.token);
  } else if (result.why) log.add('refused', [id, result.why]);
  else if (result.refused) S.said[id] = result;
  else log.add('silent', [id]);
  draw();
}
let wasOpen = false;
async function noteLock() {
  const p = sight();
  if (p.open) { S.pass = `${base}gate.html#p=${await pack(question(), p.rows.map(r => S.tokens.get(`${r.owner} ${r.answer.job} ${r.answer.n}`)))}&l=${S.lang}${HERE ? '&o=here' : ''}`; draw(); }
  if (p.open !== wasOpen) { wasOpen = p.open; log.add(p.open ? 'open' : 'shut', p.open ? [p.until] : []); }
}

export const Page = {
  // What an agent may know: the job, each owner's answer, the lock, and the ways out. Never a map.
  state() {
    const p = sight(), way = plan(), j = S.job;
    return {
      in_short: inShort(p, way), lock: p.open ? 'open' : 'locked', open_until: p.until, digging: S.started, version: S.version, today: today(), weekday: new Date(`${today()}T12:00:00Z`).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' }),
      job: { ...j, metres_to_nearest_tree: treeGap([0, 0]), note: 'x and y are metres from the front left corner of the yard, y away from the street' }, fits: misfit(j, S.yard) || 'yes',
      yard: { number: S.yard.number, width_m: S.yard.w, length_m: S.yard.d, house: S.yard.house, trees: S.yard.trees },
      owners: p.rows.map(r => ({ id: r.owner, name: name(r.owner), says_yes: r.open, state: !S.asked && r.why === 'silent' ? 'not asked' : S.said[r.owner]?.refused || r.why || 'clear', until: r.answer?.until ?? null, site: owners.site(r.owner) })),
      ways_out: way ? waysOut(way) : null,
    };
  },
  question: () => question(nearby()),
  // Draws or changes the job. Every change makes the old answers worthless, because they were for another hole.
  async set(part, where = '') {
    if (S.started) return { ok: false, reason: 'You are already digging. Press Done first.' };
    if (part.kind && !KINDS[part.kind]) return { ok: false, reason: `Known jobs: ${Object.keys(KINDS).join(', ')}.` };
    const fresh = part.kind && part.kind !== S.job.kind, next = complete(part, S.job);
    if (next.to < today()) return { ok: false, reason: `Today is ${today()}. Choose days from today on.` };
    if (part.depth_cm) S.deep = true;
    S.job = { ...keepIn(where ? place({ ...next }, S.yard, where) : fresh && part.x === undefined ? place(next, S.yard, next.kind === 'posts' ? 'left' : 'back') : next, S.yard), id: fresh ? newId() : S.job.id };
    if (fresh) forget();
    await changed(['drew', [], { ...S.job }]);
    const wrong = misfit(S.job, S.yard);
    return wrong ? { ok: false, reason: W.misfit[wrong], job: S.job } : { ok: true, job: S.job, next: 'Ask the owners. Nothing is allowed yet.' };
  },
  // The same for an agent. The page reads the visitor's words too: what was said wins, and nobody makes up a depth.
  async draw(words, part) {
    const h = heard(words, part, S.job, S.deep, new Date(`${today()}T12:00:00`));
    if (h.reason) return { ok: false, reason: h.reason };
    const done = await Page.set(h.part, h.where);
    return h.words_win.length ? { ...done, taken_from_the_words: h.words_win } : done;
  },
  async say(text) {
    const read = parse(text, new Date(`${today()}T12:00:00`)), note = $('#say-note');
    note.className = '';
    if (!(read.job.kind && read.job.depth_cm) && window.spadeworkAssistant?.ready) { note.textContent = W.handed; window.spadeworkAssistant.say(text); return { ok: true }; }
    if (!read.job.kind) { note.textContent = W.unknown; note.className = 'ask'; return { ok: false, reason: 'kind' }; }
    if (!read.job.depth_cm) { note.textContent = W.needDepth; note.className = 'ask'; return { ok: false, reason: 'depth' }; }
    const done = await Page.set(read.job, read.where);
    note.textContent = done.ok ? W.drawn : done.reason; note.className = done.ok ? '' : 'ask';
    return done;
  },
  yard(number) {
    if (S.started) return { ok: false, reason: 'You are already digging.' };
    S.yard = yardAt(number); S.job = { ...place(S.job, S.yard, 'left'), id: newId() }; forget();
    garden.show(S.yard, S.yard.neighbours); texts();
    return changed(['drew', [], { ...S.job }]).then(() => ({ ok: true, yard: number }));
  },
  // Sends the outline, depth, tool and days to every owner on the town's list, and files what comes back.
  async ask() {
    const fits = Page.checkAsk();
    if (!fits.ok) return fits;
    if (S.waiting.size) return { ok: false, reason: 'The owners are being asked right now.' };
    const ask = question(nearby()), shape = await fingerprint(ask);
    S.shape = shape; S.asked = { shape }; S.first ||= { ...S.job }; S.said = {}; S.waiting = new Set(owners.ids);
    log.add('asked', [owners.ids.length], { job: ask.job, shape }); draw();
    await owners.ask(ask, file);
    noteLock(); draw();
    return { ok: true, ...Page.state() };
  },
  // Files signed answers that agents brought back from owners' own agents. Same check, same rule.
  async takeIn(tokens, read) {
    S.asked ||= { shape: S.shape }; S.first ||= { ...S.job };
    for (const [id, token] of Object.entries(tokens)) { const r = await read(token); await file(id, r.answer && r.owner !== id ? { why: 'mismatch' } : r); }
    await noteLock(); draw();
  },
  async goTo(i = 0) {
    const move = plan()?.places?.[i], moved = move && W.metresTo(metres(move), wayOf(move));
    if (!move) return { ok: false, reason: 'There is no such place. Read the yard again.' };
    S.job = { ...S.job, x: cm(S.job.x + move[0]), y: cm(S.job.y + move[1]) };
    await changed(['moved']);
    return { ok: true, moved, job: S.job, next: 'Ask the owners again. The old answers were for the old holes.' };
  },
  async takePlace(i = 0) { const moved = await Page.goTo(i); return moved.ok ? Page.ask() : moved; },
  async goShallow() { const d = plan()?.depth_cm; if (!d) return { ok: false, reason: 'No depth suits all owners here.' }; S.job.depth_cm = d; await changed(['drew', [], { ...S.job }]); return { ok: true, job: S.job, next: 'Ask the owners again. The old answers were for the deeper holes.' }; },
  async shallower() { const done = await Page.goShallow(); return done.ok ? Page.ask() : done; },
  async nudge(dx, dy) { S.job = keepIn({ ...S.job, x: S.job.x + dx, y: S.job.y + dy }, S.yard); await changed(['moved']); noteLock(); return { ok: true }; },
  async turn() { S.job = keepIn({ ...S.job, turn: (S.job.turn + 45) % 180 }, S.yard); await changed(['moved']); noteLock(); return { ok: true }; },
  // Only an open lock lets anyone start, and only for the hole the caller saw.
  checkStart(version, words = '') {
    const p = sight();
    if (asks(words)) return { ok: false, reason: 'That is a question, not a start, so nothing was written down. Do not call this again. Say who said yes, for which job and until when.' };
    if (S.started) return { ok: false, reason: 'You have started already.' };
    if (!p.open) return { ok: false, reason: 'The spade is locked. Not every owner has said yes to this exact hole.' };
    if (version !== undefined && version !== S.version) return { ok: false, reason: 'The job changed since you looked. Read the state again.' };
    return { ok: true, details: { 'Job': allOf(S.job), 'Said yes': p.rows.map(r => name(r.owner)).join(', '), 'Until': day(p.until), 'First hole': 'With hand tools, whatever anyone says' }, until: p.until };
  },
  // again: a person may ask the same question twice. An agent gets the answers it already has.
  checkAsk(again = true) {
    const wrong = misfit(S.job, S.yard);
    if (!again && S.asked?.shape === S.shape && owners.ids.every(id => S.got.some(a => a.owner === id && a.shape === S.shape && a.job === S.job.id))) return { ok: false, reason: 'All owners have answered about exactly this hole, and it has not changed. Tell the visitor what they said, from read_yard. Ask again after it was moved or changed.' };
    if (wrong) return { ok: false, reason: W.misfit[wrong] };
    if (S.started) return { ok: false, reason: 'You are already digging.' };
    return { ok: true, details: { 'Job': allOf(S.job), 'Days': days(S.job), 'Goes to': owners.ids.map(name).join(', ') } };
  },
  start(version, words) { const c = Page.checkStart(version, words); if (!c.ok) return c; S.started = true; log.add('started', [], { job: S.job.id, shape: S.shape }); draw(); return { ok: true, digging: allOf(S.job), until: c.until }; },
  done() { S.started = false; log.add('done'); draw(); return { ok: true }; },
  // Has any owner changed its mind? watch() below looks again by itself. One look at a time: a call that comes while one
  // is under way gets the next one.
  refresh() {
    if (looks.now) return looks.next ||= looks.now.then(() => { looks.next = null; return Page.refresh(); });
    return looks.now = Page.look().finally(() => { looks.now = null; });
  },
  async look() {
    if (!S.asked || S.waiting.size || document.hidden) return;
    const before = S.got.length, had = new Set(S.got.filter(a => a.job === S.job.id && !owners.off.has(a.owner)).map(a => a.owner));
    await Promise.all([...had].map(async id => { const r = await owners.latest(id, S.job.id); if (r.answer && !S.got.some(a => a.owner === id && a.job === r.answer.job && a.n >= r.answer.n)) await file(id, r); }));
    if (S.got.length !== before) { noteLock(); draw(); }
  },
  async reveal(on = !S.under) {
    if (!on) { S.under = null; garden.reveal(null); $('#side').hidden = true; draw(); return { ok: true }; }
    if (!sight().open && !S.started) return { ok: false, reason: 'Only after every owner said yes.' };
    const lines = await linesUnder(Object.fromEntries(owners.ids.map(id => [id, owners.site(id)])), S.yard, S.job.id), first = S.first || S.job, rings = holes(first), touch = near();
    const hit = l => rings.map((h, i) => touch([h], l.path.slice(1).map((b, k) => ({ a: l.path[k], b, depth_cm: l.depth_cm, keep_m: .03 })), [[0, 0]], first.depth_cm, 0)[0] < 0 ? i : -1).filter(i => i >= 0);
    const found = lines.map(l => ({ ...l, hits: hit(l) })).sort((a, b) => b.hits.length - a.hits.length), worst = found[0], hits = [...new Set(found.flatMap(l => l.hits))];
    S.under = found; garden.reveal(found, rings, hits); draw();
    const moved = shapeText(toAsk(first, S.yard)) !== shapeText(question());
    sideView($('#side'), { first, now: moved ? S.job : null, lines: found, hits, words: W, name, caption: !hits.length ? W.underNone : rings.length > 1 ? W.under(W.Line[worst.owner], worst.hits.length, rings.length) : W.underOne(W.line[worst.owner]) });
    return { ok: true, hits: hits.length };
  },
  async checkLog() { await log.queue; const n = await Log.check(log.lines); drawLog(n); $('#log-note').textContent = n ? W.logBad(n) : W.logGood(log.lines.length); return n; },
  saveLog() { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(log.lines, null, 1)], { type: 'application/json' })), download: `spadework-${S.job.id}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); },
  language(lang) { S.lang = WORDS[lang] ? lang : 'en'; try { localStorage.setItem('spadework.lang', S.lang); } catch { /* it is only a preference */ } texts(); drawLog(); draw(); },
  tools: { get S() { return S; }, get owners() { return owners; }, log, draw, file, changed, noteLock, today, sight, name, begin: () => { begin(); forget(); return changed(); }, get words() { return W; }, day },
};
function forget() { S.asked = null; S.first = null; S.said = {}; S.waiting = new Set(); wasOpen = false; if (S.under) Page.reveal(false); }
const treeGap = m => { const c = holes({ ...S.job, x: S.job.x + m[0], y: S.job.y + m[1] }).flat(); return S.yard.trees.length ? cm(Math.max(0, Math.min(...S.yard.trees.flatMap(t => c.map(([x, y]) => Math.hypot(x - t.x, y - t.y) - t.r))))) : null; };

// Looks again every few seconds after anything happened, while someone digs or while a person is on the way, and once a
// minute when all is quiet.
const looks = { now: null, next: null };
let looked = 0, looking = false;
async function watch() {
  const now = Date.now(), pause = now - S.touched < 9e4 ? 5e3 : S.started || sight().rows.some(r => r.why === 'visit') ? 1e4 : 6e4;
  if (looking || now - Math.max(looked, S.touched) < pause) return;
  looking = true; looked = now;
  try { await Page.refresh(); } finally { looking = false; }
}

// ---- start ------------------------------------------------------------------------------------------------------------
// The page's own example, as a visitor finds it: nobody has said a depth, and nobody has been asked.
function begin() { S.job = { ...place(complete(parse(WORDS.en.sample, new Date(`${today()}T12:00:00`)).job), S.yard, 'left'), id: newId() }; S.deep = S.started = false; }
async function start() {
  const load = async f => (await fetch(new URL(f, base))).json(), [list, town] = await Promise.all([load(townList), load('town/street.json')]);
  street = town; owners = new Owners(list, base); tries = new Tries(Page);
  try { S.lang = localStorage.getItem('spadework.lang') || ''; } catch { /* no storage, no preference */ }
  if (!WORDS[S.lang]) S.lang = (navigator.languages || []).map(l => l.slice(0, 2)).find(l => WORDS[l]) || 'en';
  const ask = new URLSearchParams(location.search).get('lang'); if (WORDS[ask]) S.lang = ask;
  S.yard = yardAt(12);
  begin();
  garden = new Garden($('#garden'), { onMove: at => { Object.assign(S.job, at); S.shape = ''; draw(); }, onDrop: () => changed(['moved']).then(noteLock), onTurn: () => Page.turn() });
  garden.job = S.job; garden.extra = {}; garden.show(S.yard, S.yard.neighbours); texts();
  document.addEventListener('click', e => {
    const act = e.target.closest('[data-do]')?.dataset.do, lang = e.target.closest('[data-lang]')?.dataset.lang;
    if (lang) Page.language(lang);
    if (act) ({ ask: Page.ask, take: () => Page.takePlace(0), shallow: Page.shallower, reveal: () => Page.reveal(), start: () => Page.start(), done: Page.done, turn: Page.turn, checkLog: Page.checkLog, saveLog: Page.saveLog })[act]?.();
  });
  $('#say').addEventListener('submit', e => { e.preventDefault(); Page.say($('#words').value.trim() || W.sample); });
  $('#words').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#say').requestSubmit(); } });
  $('#facts').addEventListener('change', e => { const { name: key, value } = e.target; if (key) Page.set({ [key]: ['kind', 'tool', 'from', 'to'].includes(key) ? value : Number(value) }); });
  $('#which').addEventListener('change', e => Page.yard(Number(e.target.value)));
  setInterval(watch, 2500); addEventListener('focus', Page.refresh); addEventListener('storage', Page.refresh);
  await changed(); drawLog();
}
await start();
