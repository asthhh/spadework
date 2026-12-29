// The page: one yard, one job, its owners' signed answers. Buttons, the keyboard and the agents all call the operations
// at the bottom of this file, so everybody lives by the same rules. No operation can unlock anything: the lock is
// worked out from the answers by permit.js each time the page draws itself.
import { fingerprint, shapeText, holesOf } from '../contract/dig.js';
import { plusDays } from '../owners/kit/answer.js';
import { Owners } from './ask.js';
import { Garden } from './garden.js';
import { complete, crownGap, holes, keepIn, KINDS, misfit, newId, place, cm, toAsk } from './job.js';
import { asks, heard } from './heard.js';
import { Log } from './log.js';
import { pack } from './pass.js';
import { heading, shallower, shared, spares } from './moves.js';
import { parse } from './parse.js';
import { decide } from './permit.js';
import { padlock } from './padlock.js';
import { sideView } from './side.js';
import { named, pick, sort, suits, suitsStreet, survey } from './survey.js';
import { dayText, LANGS, WORDS } from './words.js';
import { linesUnder } from './practice.js';
import { near } from './near.js';
import { Tries } from './tries.js';
import { hang } from './wall.js';

const $ = s => document.querySelector(s), base = new URL('../', import.meta.url).href;
// The owners answer from their own servers. ?owners=here practises with copies of the four in this browser instead.
const HERE = new URLSearchParams(location.search).get('owners') === 'here';
// Two places: a practice street, and one real schoolyard where stand-ins answer from open maps (lyon/README.md).
const PLACES = { town: [`town/owners${HERE ? '-here' : ''}.json`, 'town/street.json'], lyon: ['lyon/owners.json', 'lyon/yard.json'] }, places = {};
const load = async f => (await fetch(new URL(f, base))).json();
const placeOf = async id => { if (!places[id]) { const [list, ground] = await Promise.all(PLACES[id].map(load)); places[id] ||= { owners: new Owners(list, base), ground }; } return places[id]; };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n; };
const S = { lang: 'en', got: [], tokens: new Map(), said: {}, waiting: new Set(), shape: '', asked: null, first: null, days: 0, started: false, under: null, version: 0, touched: 0, deep: false, at: 'town', voice: {} };
let W = WORDS.en, garden, owners, street, tries, wall;
const log = new Log(() => drawLog());

const today = () => plusDays(new Date().toISOString().slice(0, 10), S.days);
// An owner by its id, wherever it is: the log remembers both places.
const known = id => Object.values(places).map(p => p.owners.one(id)).find(Boolean), name = id => known(id).name[S.lang], day = d => dayText(S.lang, d);
const real = () => S.at === 'lyon';
// The page's words in another language for a moment: an agent answers in the visitor's, whatever the page shows.
const inTongue = (lang, read) => { const was = [S.lang, W]; if (WORDS[lang]) [S.lang, W] = [lang, WORDS[lang]]; try { return read(); } finally { [S.lang, W] = was; } };
const sight = () => decide({ job: S.job.id, shape: S.shape, to: S.job.to }, owners.ids, S.got, today());
// Every question carries the same list of nearby places, worked out from the job, so an answer always fits its question.
const nearby = () => spares(S.job, S.yard), question = (moves = []) => toAsk(S.job, S.yard, moves);

function yardAt(number) {
  if (real()) return { ...street, number, trees: [], neighbours: [] };
  const i = street.plots.findIndex(p => p.number === number), p = street.plots[i], shift = q => ({ ...q, x: cm(q.x - p.x) });
  const kx = 111319.458, neighbours = street.plots.filter((q, k) => Math.abs(k - i) === 1).map(q => ({ house: shift(q.house), door: q.door - p.x }));
  return { number, origin: [street.origin[0] + p.x / kx, street.origin[1]], w: street.plot.w, d: street.plot.d, house: shift(p.house), door: p.door - p.x, trees: p.trees.map(shift), neighbours };
}

// ---- words about the job ----------------------------------------------------------------------------------------------
const what = j => j.kind === 'posts' ? W.posts(j.count) : `${W[j.kind]} ${W.size(j.length_m, j.width_m)}`;
const allOf = j => [what(j), W.deep(j.depth_cm), W[j.tool]].join(', ');
const days = j => j.from === j.to ? day(j.from) : `${day(j.from)} – ${day(j.to)}`;
const wayOf = move => heading(S.job, move, S.yard).map(w => W.toward[w]).join(', ');
const metres = move => { const far = Math.hypot(...move); return far < 10 ? cm(Math.round(far * 20) / 20) : Math.round(far); };

// The best way out of a no: a place all owners ticked, or a depth all of them accept.
function plan() {
  const p = sight();
  if (p.open || !S.asked || S.asked.shape !== S.shape || S.waiting.size) return null;
  const desks = p.rows.filter(r => owners.desks.includes(r.owner)), answers = desks.map(r => r.answer).filter(a => a?.shape === S.shape);
  if (desks.some(r => r.why === 'expired')) return null;                                    // too old to go by: ask again
  if (answers.length < desks.length) return { silent: desks.filter(r => r.why === 'silent').map(r => r.owner) };
  if (desks.every(r => r.open)) return { no_desk: p.rows.filter(r => !r.open).map(r => r.owner) };   // every desk said yes, and somebody has none
  const visit = p.rows.find(r => r.why === 'visit' || r.why === 'withdrawn');
  if (visit) return { visit: visit.owner };
  const places = shared(nearby(), answers);
  return { move: places[0] || null, places, depth_cm: shallower(answers) };
}

// ---- drawing ----------------------------------------------------------------------------------------------------------
function draw() {
  const p = sight(), way = plan(), late = S.started && !p.open, aim = S.offer?.move || way?.move;   // the place an agent offers, or the nearest one
  document.documentElement.lang = S.lang;
  garden.draw(S.job, { open: p.open, label: `${what(S.job)}. ${W.deep(S.job.depth_cm)}`, move: aim, moveLabel: aim ? W.metresTo(metres(aim), wayOf(aim)) : '' });
  const box = $('.lock-side'); box.classList.toggle('is-open', p.open); box.classList.toggle('is-stop', late);
  const yes = p.rows.filter(r => r.open).length, bad = p.rows.find(r => !r.open);
  $('#state').textContent = late ? W.stop : S.started ? W.started : p.open ? W.unlocked(day(p.until)) : W.locked;
  $('#state-note').textContent = late ? W.stopNote(name(bad.owner)) : S.started ? W.startedNote : p.open ? W.only(allOf(S.job)) : !S.asked ? W.none : W.yes(yes, p.rows.length);
  const last = $('#lock-line');   // under the newest answer in the chat, so no model has the last word
  if (last) { last.className = late ? 'is-stop' : p.open ? 'is-open' : ''; last.textContent = [$('#state'), $('#state-note')].map(n => n.textContent.replace(/\.$/, '')).join('. ') + '.'; }
  $('#owners').replaceChildren(...p.rows.map(row));
  drawNext(p, way);
  drawFacts(); drawSlip(p); tries.draw(W); drawRoom();
}
// Where in the whole yard could it go? Only the real yard asks that: its maps are open, so nobody's secret is at stake.
function drawRoom() {
  const box = $('#room'), R = W.real, r = S.room, fits = r?.spots.filter(s => !s.no.length).length; box.hidden = !real();
  if (!real()) return;
  $('#room-note').textContent = !r ? R.roomNote : r.busy ? R.roomBusy(r.spots.length) : R.roomDone(fits, r.spots.length);
  const b = el('button', { type: 'button', textContent: r && !r.busy ? R.roomClear : R.roomAsk, disabled: !!r?.busy }); b.dataset.do = r && !r.busy ? 'clearRoom' : 'room';
  box.querySelector('.try-buttons').replaceChildren(b);
}
// The first sentences of what an agent said, as many as fit beside a padlock.
const brief = t => { let out = ''; for (const s of t.match(/[^.!?]+[.!?]+(\s|$)|\S.*$/g) || []) { if (out && (out + s).length > 220) break; out += s; } return out.trim(); };
const whyOf = r => !owners.one(r.owner).site ? 'nodesk' : S.waiting.has(r.owner) ? 'wait' : S.said[r.owner]?.refused || (r.why === 'silent' && !S.asked ? 'new' : r.why);
const tells = r => ((real() && W.real.why[whyOf(r)]) || W.why[whyOf(r)])(r.answer ? day(r.answer.until) : '');
function row(r) {
  const why = whyOf(r);
  const kind = owners.kind(r.owner), li = el('li', { className: `${kind} ${r.open ? 'yes' : why === 'wait' ? 'wait' : why === 'new' || why === 'moved' || (why === 'nodesk' && !S.asked) ? '' : 'no'}` });
  li.append(padlock(kind), el('b', { textContent: name(r.owner) }), el('span', { textContent: tells(r) }));
  // Its own agent can say more. What it says stands here as words only: the lock never reads them.
  const said = S.voice[r.owner];
  if (said?.shape === S.shape && S.shape) li.append(el('q', { className: 'voice', textContent: brief(said.text) || W.agentLooks }));
  else if (!r.open && ['move', 'visit', 'withdrawn', 'limit'].includes(why)) { const b = el('button', { type: 'button', className: 'why', textContent: W.askWhy }); b.dataset.why = r.owner; li.append(b); }
  return li;
}
function drawNext(p, way) {
  const go = (text, act, cls = 'main') => { const b = el('button', { type: 'button', className: cls, textContent: text }); b.dataset.do = act; return b; }, line = (text, cls = '') => el('p', { textContent: text, className: cls }), wrong = misfit(S.job, S.yard);
  let parts;
  if (S.waiting.size) { const b = go(W.asking + '…', ''); b.disabled = true; parts = [b]; }
  else if (S.started) parts = [!p.open && line(W.stopNote(name(p.rows.find(r => !r.open).owner)), 'lead'), go(W.stopIt, 'done')];
  else if (p.open) { const next = el('button', { type: 'button', className: 'also', textContent: W.real.next }); next.dataset.at = 'lyon'; parts = [go(S.under ? W.hide : W.see, 'reveal', 'main go'), el('div', { className: 'pair' }, el('a', { className: 'also', target: '_blank', textContent: W.gate, href: S.pass || '#' }), go(W.start, 'start', 'also')), el('small', { textContent: W.openNote }), next]; }
  else if (wrong) parts = [line(W.misfit[wrong], 'lead')];
  else if (S.offer) parts = [line(W.fits(metres(S.offer.move), wayOf(S.offer.move)), 'lead'), go(W.moveIt, 'take', 'main go'), real() && go(S.under ? W.real.hide : W.real.see, 'reveal', 'also')];
  else if (way?.visit) parts = [line(W.person(name(way.visit)), 'lead'), el('a', { href: owners.desk(way.visit, S.job.id, S.lang), target: '_blank', className: 'also', textContent: W.desk(name(way.visit)) })];
  else if (way?.no_desk) parts = [line(W.real.four, 'lead'), go(S.under ? W.real.hide : W.real.see, 'reveal', 'main go'), el('a', { className: 'also', href: '#owners-kit', textContent: W.real.join })];
  else if (way && !way.silent) parts = [
    way.move ? line(W.fits(metres(way.move), wayOf(way.move)), 'lead') : line(W.noPlace, 'lead'),
    way.move && go(W.moveIt, 'take', 'main go'), way.depth_cm && go(W.shallow(way.depth_cm), 'shallow', way.move ? 'also' : 'main go'), real() && go(S.under ? W.real.hide : W.real.see, 'reveal', 'also')];
  else if (way?.silent.length === owners.desks.length && !HERE && !real()) parts = [go(W.again, 'ask'), line(W.allQuiet), el('a', { className: 'also', href: `?owners=here&lang=${S.lang}`, textContent: W.practiseHere })];
  else parts = [go(S.asked ? W.again : W.ask(owners.desks.length), 'ask'), el('small', { textContent: real() ? W.real.askNote : W.askNote })];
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
    const a = l.args.map((x, i) => l.what === 'said' && i === 1 ? W.says[x] : l.what === 'refused' && i === 1 ? W.bad[x] : known(x) ? name(x) : /^\d{4}-\d\d-\d\d$/.test(x) ? day(x) : x);
    return W.log[l.what](...(l.what === 'drew' ? [allOf(l.data)] : a));
  };
  const box = $('#log');
  box.replaceChildren(...(log.lines.length ? log.lines.map(l => el('li', { className: l.n === wrong ? 'wrong' : '' }, el('i', { textContent: l.n }), say(l), el('code', { textContent: (l.print || '').slice(0, 7) }))) : [el('li', { className: 'empty', textContent: W.logEmpty })]));
  box.scrollTop = box.scrollHeight;
}
function texts() {
  W = WORDS[S.lang];
  for (const n of document.querySelectorAll('[data-w]')) n.textContent = n.dataset.w.split('.').reduce((o, k) => o[k], W);
  const say = $('#words'), typed = say.value, sample = real() ? W.real.sample : W.sample; say.placeholder = sample;
  say.rows = 2; say.value = sample; if (say.scrollHeight > say.clientHeight + 2) say.rows = 3; say.value = typed;
  $('.langs').replaceChildren(...Object.entries(LANGS).map(([code, text]) => { const b = el('button', { type: 'button', textContent: text, lang: code }); b.dataset.lang = code; b.setAttribute('aria-pressed', code === S.lang); return b; }));
  $('.places').replaceChildren(...Object.entries(W.real.places).map(([id, text]) => { const b = el('button', { type: 'button', textContent: text }); b.dataset.at = id; b.setAttribute('aria-pressed', id === S.at); return b; }));
  $('.yard-top label').hidden = real(); $('#place-note').textContent = real() ? W.real.note : W.practice; $('#own-text').textContent = (real() ? W.real : W).ownText; $('#sources').hidden = !real(); $('#sources summary').textContent = W.real.sources;
  if (real()) $('#sources p').textContent = W.real.made(day(street.made));
  else $('#which').replaceChildren(...street.plots.map(p => el('option', { value: p.number, textContent: p.number === 16 ? `16 (${W.bigCable})` : p.number, selected: p.number === S.yard.number })));
  const fact = ([big, text, source, url]) => el('li', {}, el('b', { textContent: big }), el('span', { textContent: text }), url && el('a', { href: url, textContent: source }));
  $('#why').replaceChildren(...W.facts.map(fact)); $('#yards-numbers').replaceChildren(...W.numbers.slice(0, 3).map(fact)); $('#numbers').replaceChildren(...W.numbers.slice(3).map(fact)); $('#cannot').replaceChildren(...W.cannot.map(t => el('li', { textContent: t })));
  $('#sayings').replaceChildren(...(real() ? W.real.sayings : W.sayings).map(t => el('button', { type: 'button', textContent: t, onclick: () => talk(t) })));
  $('#desks').replaceChildren(...owners.desks.map(id => { const a = el('a', { href: owners.desk(id, S.job.id, S.lang), target: '_blank' }, el('b', { textContent: name(id) }), el('span', { textContent: W.deskLink })); a.style.setProperty('--c', `var(--${owners.kind(id)})`); return el('li', {}, a); }));
  $('#wall-key').replaceChildren(...['gas', 'power', 'heat', 'fibre'].map(kind => el('li', { className: kind, textContent: W.real.wall[kind] }))); $('#wall canvas').setAttribute('aria-label', W.real.wall.text); wall?.();
  drawWho(); document.dispatchEvent(new Event('spadework:words'));      // site.js speaks to the visitor too
}

// Hands a sentence to the agents, as if the visitor had typed it. Without a key it waits in the field.
function talk(text) {
  if (window.spadeworkAssistant?.ready) return window.spadeworkAssistant.say(text);
  const box = $('#ns-input'); if (!box) return;
  box.value = text; $('#agent-app details.ns-settings')?.setAttribute('open', ''); box.focus();
}
// Who talks to whom. The names are the agents' real names, and each owner's agent stands at its real address.
function drawWho() {
  const agent = (id, does) => el('li', {}, el('b', { textContent: id }), el('span', { textContent: does })), far = id => { const li = agent(owners.one(id).network, W.who.desk); li.append(el('small', { textContent: new URL(owners.site(id)).href.replace(/^https?:\/\/|\/$/g, '') })); li.style.setProperty('--c', `var(--${owners.kind(id)})`); return li; };
  $('#who-is-who').replaceChildren(el('ul', { className: 'near' }, agent('front_desk', W.who.front), agent('job_clerk', W.who.clerk), agent('mover', W.who.mover)), el('div', { className: 'wires' }, el('span', { textContent: W.who.out }), el('i', { className: 'to' }), el('i', { className: 'fro' }), el('span', { textContent: W.who.back })), el('ul', { className: 'far' }, ...owners.desks.map(far)));
}

// The whole page in a few sentences, for agents. A small model passes these on better than it reads a table.
function inShort(p, way) {
  const no = S.asked ? p.rows.filter(r => !r.open).map(r => `${name(r.owner)}: ${tells(r)}`) : [], yes = p.rows.filter(r => r.open).map(r => name(r.owner)), aim = S.offer?.move || way?.move;   // the arrow on the yard
  return [`${what(S.job)}, ${W.deep(S.job.depth_cm)}, ${W[S.job.tool]}, ${days(S.job)}.`, `${S.started ? W.started : p.open ? W.unlocked(day(p.until)) : W.locked}.`, S.asked ? W.yes(yes.length, p.rows.length).replace(/\.$/, yes.length ? `: ${yes.join(', ')}.` : '.') : W.none, ...no,
    aim ? W.fits(metres(aim), wayOf(aim)) : '', way?.depth_cm ? `${W.shallow(way.depth_cm)}.` : '', way?.no_desk ? W.real.four : way && !aim && !way.silent && !way.visit ? W.noPlace : ''].filter(Boolean).join(' ');
}

// A spot from the whole-yard try, as an agent reads it.
function offer(s) {
  const move = [s.x - S.job.x, s.y - S.job.y];
  return { place: 100 + S.room.best.indexOf(s), part_of_the_yard: s.part, metres: metres(move), direction: wayOf(move), metres_to_nearest_building: s.metres_to_nearest_building, metres_to_nearest_tree_crown: s.metres_to_nearest_tree_crown };
}
const sayOffer = p => `${p.metres ? W.metresTo(p.metres, p.direction) : 'where the job stands now'}, in the ${p.part_of_the_yard} part, ${p.metres_to_nearest_building} m from the nearest building and ${p.metres_to_nearest_tree_crown} m from the nearest tree crown`;

const forAgent = ({ place, ...p }) => p;            // the page's own numbers would only end up in a sentence for the visitor
// What an agent offers stands on the yard as an arrow, and the green button takes it.
function show(place, move) { S.offer = { place, move }; queueMicrotask(draw); }

// The practice street's maps are private. There an agent chooses among the places around the hole that every owner ticked.
function streetOffer(wish) {
  const way = plan();
  if (!way?.places?.length) return { ok: false, reason: !S.asked ? 'Ask the owners first. Each of them ticks the nearby places that suit its lines.' : sight().open ? 'All owners have said yes to this place. Nothing has to move.' : `There is no place within 3 m that suits all owners.${way?.depth_cm ? ` They would accept a hole no deeper than ${way.depth_cm} cm here.` : ''}` };
  const all = way.places.map((m, i) => ({ place: i, metres: metres(m), direction: wayOf(m), ways: heading(S.job, m, S.yard), metres_to_nearest_tree: treeGap(m) })), best = suitsStreet(all, wish);
  const list = (best || all).slice(0, 5).map(({ ways, ...p }) => p), tell = p => `${W.metresTo(p.metres, p.direction)}, ${p.metres_to_nearest_tree} m from the nearest tree`;
  show(list[0].place, way.places[list[0].place]);
  return { ok: true, in_short: `${best ? 'Best for this wish' : 'Nearest'}: ${tell(list[0])}.${list[1] ? ` Next: ${tell(list[1])}.` : ''} The job is ${treeGap([0, 0])} m from the nearest tree now.`, places_all_owners_accept: list.map(forAgent), next: 'Offer the first one: its metres and direction, and how far the nearest tree is there. Nothing has moved yet.' };
}

// The ways out of a no: the nearest places that all owners accept, the ones farthest from the trees, a smaller depth.
function waysOut(way) {
  const all = (way.places || []).map((m, i) => ({ place: i, metres: metres(m), direction: wayOf(m), metres_to_nearest_tree: treeGap(m) })), by = [...all].sort((a, b) => b.metres_to_nearest_tree - a.metres_to_nearest_tree), far = by[0];
  const say = p => `${W.metresTo(p.metres, p.direction)}, ${p.metres_to_nearest_tree} m from the nearest tree`;
  return {
    in_short: [all[0] && `Nearest: ${say(all[0])}.`, far && far !== all[0] && `Farthest from the trees: ${say(far)}.`, all[0] && `The job is ${treeGap([0, 0])} m from the nearest tree now.`, way.depth_cm && `${W.shallow(way.depth_cm)}.`].filter(Boolean).join(' ') || null,
    places_all_owners_accept: all.filter(p => p.place < 5 || by.indexOf(p) < 3).map(forAgent), or_no_deeper_than_cm: way.depth_cm ?? null, waiting_for_a_person_of: way.visit ?? null, no_answer_from: way.silent ?? [], ...(way.no_desk ? { no_desk_and_no_way_to_a_yes: way.no_desk.map(name) } : {}),
  };
}

// ---- operations: buttons and agents call these ------------------------------------------------------------------------
async function changed(note) {
  S.version++; S.touched = Date.now(); S.shape = ''; S.offer = null; if (S.under) Page.reveal(false);
  if (S.room && !S.room.busy && S.room.sort !== sort(S.job)) Page.clearRoom();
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
  state: (lang = S.lang) => inTongue(lang, () => {
    const p = sight(), way = plan(), j = S.job;
    return {
      in_short: inShort(p, way), lock: p.open ? 'open' : 'locked', open_until: p.until, digging: S.started, version: S.version, today: today(), weekday: new Date(`${today()}T12:00:00Z`).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' }),
      job: { ...j, metres_to_nearest_tree: treeGap([0, 0]), note: real() ? 'x and y are metres east and north of the south-west corner of the ground' : 'x and y are metres from the front left corner of the yard, y away from the street' }, fits: misfit(j, S.yard) || 'yes',
      yard: real() ? { place: 'a real schoolyard in greater Lyon', width_m: S.yard.w, length_m: S.yard.d, note: 'The place and the lines are real. The four desks are stand-ins that answer from open maps, and the water network has none, so this spade never unlocks. Digging there needs the companies themselves.' }
        : { place: 'a practice street, all invented', number: S.yard.number, width_m: S.yard.w, length_m: S.yard.d, house: S.yard.house, trees: S.yard.trees },
      owners: p.rows.map(r => {
        const it = owners.one(r.owner), here = { id: r.owner, name: name(r.owner), says_yes: r.open };
        return it.site ? { ...here, state: !S.asked && r.why === 'silent' ? 'not asked' : S.said[r.owner]?.refused || r.why || 'clear', until: r.answer?.until ?? null, ask_why: real() ? `spadework_owners_${it.id}_${it.network}` : it.network, site: owners.site(r.owner) } : { ...here, state: 'has no desk, so nobody can ask it here' };
      }),
      ways_out: way ? waysOut(way) : null, ...(S.room?.best ? { places_from_search_yard: S.room.best.map(offer).filter(p => p.metres).map(forAgent) } : {}),
    };
  }),
  question: () => question(nearby()),
  // The drawn job in one line, for the agent that drew it to pass on.
  told: (lang = S.lang) => inTongue(lang, () => `${what(S.job)}, ${W.deep(S.job.depth_cm)}, ${W[S.job.tool]}, ${days(S.job)}`),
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
    return { ...done, ...(h.words_win.length ? { taken_from_the_words: h.words_win } : {}), ...(h.made_up.length ? { left_out_because_nobody_said_it: h.made_up } : {}) };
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
  // Goes to the practice street or to the real yard. Each has its own owners, and an answer from one means nothing in the other.
  async visit(at) {
    if (S.started) return { ok: false, reason: 'You are already digging.' };
    if (at === S.at || S.waiting.size) return { ok: true, at: S.at };
    await tries.reset(); const p = await placeOf(at);
    S.at = at; owners = p.owners; street = p.ground; S.room = null; forget(); $('#words').value = ''; $('#say-note').textContent = '';
    S.yard = yardAt(real() ? 'lyon' : 12); begin();
    garden.job = S.job; garden.show(S.yard, S.yard.neighbours); texts();
    const to = new URL(location.href); if (real()) to.searchParams.set('at', at); else to.searchParams.delete('at'); history.replaceState(null, '', to);
    await changed(); return { ok: true, at };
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
    S.shape = shape; S.asked = { shape }; S.first ||= { ...S.job }; S.said = {}; S.waiting = new Set(owners.desks);
    log.add('asked', [owners.desks.length], { job: ask.job, shape }); draw();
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
  async goTo(i = 0, lang = S.lang) {
    const spot = S.room?.best?.[i - 100], move = spot ? [spot.x - S.job.x, spot.y - S.job.y] : plan()?.places?.[i], moved = move && inTongue(lang, () => W.metresTo(metres(move), wayOf(move)));
    if (!move) return { ok: false, reason: 'There is no such place. Read the yard again.' };
    S.job = { ...S.job, x: cm(S.job.x + move[0]), y: cm(S.job.y + move[1]) };
    await changed(['moved']);
    return { ok: true, moved, job: S.job, next: 'Ask the owners again. The old answers were for the old holes.' };
  },
  // Takes the way out that somebody agreed to: the place or the depth that the words name, else the place the arrow shows.
  async agree(words, lang = S.lang) {
    const way = plan(), codes = Object.keys(LANGS), toward = m => codes.map(l => heading(S.job, m, S.yard).map(w => WORDS[l].toward[w]).join(', '));
    const all = [...(way?.places || []).map((m, i) => [i, m]), ...(S.room?.best || []).map((s, i) => [100 + i, [s.x - S.job.x, s.y - S.job.y]])].map(([place, m]) => ({ place, metres: metres(m), toward: toward(m) })).filter(p => p.metres).sort((a, b) => (b.place === S.offer?.place) - (a.place === S.offer?.place));
    const hit = named(words, all, way?.depth_cm);
    if (!hit) return { ok: false, reason: all.length ? `No place that all owners accept is that far away. Known places: ${inTongue(lang, () => all.slice(0, 5).map(p => W.metresTo(p.metres, p.toward[codes.indexOf(lang)])).join('; '))}.` : sight().open ? 'All owners have said yes to this place already. Nothing has to move.' : 'There is no place to move to yet. Ask the owners first, or call search_yard.' };
    return hit === 'depth' ? Page.goShallow() : Page.goTo(hit.place, lang);
  },
  // Tries a spot every two metres with every desk, and paints what they say.
  async room() {
    if (!real() || S.started) return { ok: false, reason: 'Only the real yard has open maps, so only there every spot may be tried.' };
    if (S.room?.busy) return { ok: false, reason: 'The yard is being tried right now.' };
    if (S.room?.sort !== sort(S.job)) {
      const r = S.room = { sort: sort(S.job), spots: [], busy: true }, kind = spots => spots.map(s => ({ ...s, kind: s.no.length ? owners.kind(s.no[0]) : '' }));
      garden.dots(null); draw();
      await survey(S.job, S.yard, owners, found => { if (S.room !== r) return; r.spots.push(...found); garden.dots(kind(found)); drawRoom(); });
      if (S.room !== r) return { ok: false, reason: 'The job changed meanwhile.' };
      r.busy = false; draw();
    }
    return { ok: true, spots: S.room.spots.length, fits: S.room.spots.filter(s => !s.no.length).length };
  },
  // The same for an agent: a handful of good spots, the one that suits the wish first.
  async search(wish = '', lang = S.lang) {
    if (!real()) return inTongue(lang, () => streetOffer(wish));
    const found = await Page.room(); if (!found.ok) return found;
    S.room.best ||= pick(S.room.spots, S.job, S.yard);
    return inTongue(lang, () => {
      const best = suits(S.room.best, wish), list = (best || S.room.best).map(offer);
      const first = list[0] && S.room.best[list[0].place - 100]; if (first && list[0].metres) show(list[0].place, [first.x - S.job.x, first.y - S.job.y]);
      return { ok: true, in_short: `${found.fits} of ${found.spots} spots would get a yes from every desk.${list[0] ? ` ${best ? 'Best for this wish' : 'Nearest'}: ${sayOffer(list[0])}.` : ''}${list[1] ? ` ${best ? 'Next' : 'Most open'}: ${sayOffer(list[1])}.` : ''}`, places_all_desks_accept: list.map(forAgent), next: list[0] && !list[0].metres ? 'The job stands in the best spot already. Say so, and how far the buildings and the tree crowns are.' : 'Offer the first one: its metres and direction, the part of the yard, and how far the buildings and the tree crowns are. Nothing has moved yet.' };
    });
  },
  clearRoom() { S.room = S.offer = null; garden.dots(null); draw(); },
  async putAt({ x, y }) { if (S.started) return; S.job = { ...S.job, x: cm(x), y: cm(y) }; await changed(['moved']); return Page.ask(); },
  async takePlace(i = 0) { const moved = await Page.goTo(i); return moved.ok ? Page.ask() : moved; },
  async goShallow() { const d = plan()?.depth_cm; if (!d) return { ok: false, reason: 'No depth suits all owners here.' }; S.job.depth_cm = d; await changed(['drew', [], { ...S.job }]); return { ok: true, moved: W.deep(d), job: S.job, next: 'Ask the owners again. The old answers were for the deeper holes.' }; },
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
    if (!again && S.asked?.shape === S.shape && owners.desks.every(id => S.got.some(a => a.owner === id && a.shape === S.shape && a.job === S.job.id))) return { ok: false, reason: 'All owners have answered about exactly this hole, and it has not changed. Tell the visitor what they said, from read_yard. Ask again after it was moved or changed.' };
    if (wrong) return { ok: false, reason: W.misfit[wrong] };
    if (S.started) return { ok: false, reason: 'You are already digging.' };
    return { ok: true, details: { 'Job': allOf(S.job), 'Days': days(S.job), 'Goes to': owners.desks.map(name).join(', ') + (real() ? ' (stand-ins that answer from open maps)' : '') } };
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
    if (real() ? !S.asked : !sight().open && !S.started) return { ok: false, reason: real() ? 'Ask first, then look.' : 'Only after every owner said yes.' };
    const lines = (await linesUnder(Object.fromEntries(owners.desks.map(id => [id, owners.site(id)])), S.yard, S.job.id)).map(l => ({ ...l, kind: owners.kind(l.owner) })), first = S.first || S.job, rings = holes(first), touch = near();
    const hit = l => rings.map((h, i) => touch([h], l.path.slice(1).map((b, k) => ({ a: l.path[k], b, depth_cm: l.depth_cm, keep_m: .03 })), [[0, 0]], first.depth_cm, 0)[0] < 0 ? i : -1).filter(i => i >= 0);
    const found = lines.map(l => ({ ...l, hits: hit(l) })).sort((a, b) => b.hits.length - a.hits.length), worst = found[0], hits = [...new Set(found.flatMap(l => l.hits))];
    S.under = found; garden.reveal(found, rings, hits); draw();
    if (real()) { $('#side').hidden = false; $('#side svg').replaceChildren(); $('#side figcaption').textContent = `${hits.length ? W.real.hit(W.Line[worst.kind]) : W.real.miss} ${W.real.covers(S.yard.covers.length)}`; return { ok: true, hits: hits.length }; }
    const moved = shapeText(toAsk(first, S.yard)) !== shapeText(question());
    sideView($('#side'), { first, now: moved ? S.job : null, lines: found, hits, words: W, name, caption: !hits.length ? W.underNone : rings.length > 1 ? W.under(W.Line[worst.kind], worst.hits.length, rings.length) : W.underOne(W.line[worst.kind]) });
    return { ok: true, hits: hits.length };
  },
  // An owner's own agent was called, and later it said something. Only the runtime's trace calls this, and it opens nothing.
  voice(network, text) {
    const id = owners.ids.find(i => owners.one(i).network === network);
    if (id) { S.voice[id] = { shape: S.shape, text: text.replace(/\s+/g, ' ').trim() }; draw(); }
  },
  async checkLog() { await log.queue; const n = await Log.check(log.lines); drawLog(n); $('#log-note').textContent = n ? W.logBad(n) : W.logGood(log.lines.length); return n; },
  saveLog() { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(log.lines, null, 1)], { type: 'application/json' })), download: `spadework-${S.job.id}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e3); },
  language(lang) { S.lang = WORDS[lang] ? lang : 'en'; try { localStorage.setItem('spadework.lang', S.lang); } catch { /* it is only a preference */ } texts(); drawLog(); draw(); },
  tools: { get S() { return S; }, get owners() { return owners; }, get real() { return real(); }, log, draw, file, changed, noteLock, today, sight, name, begin: () => { begin(); forget(); return changed(); }, get words() { return W; }, day },
};
function forget() { S.asked = null; S.first = null; S.offer = null; S.said = {}; S.waiting = new Set(); wasOpen = false; if (S.under) Page.reveal(false); }
const treeGap = m => {
  const c = holes({ ...S.job, x: S.job.x + m[0], y: S.job.y + m[1] }).flat();
  if (real()) return Math.round(Math.min(...c.map(p => crownGap(p, S.yard.crowns))) * 10) / 10;
  return S.yard.trees.length ? cm(Math.max(0, Math.min(...S.yard.trees.flatMap(t => c.map(([x, y]) => Math.hypot(x - t.x, y - t.y) - t.r))))) : null;
};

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
function begin() { S.job = { ...place(complete(parse(real() ? WORDS.en.real.sample : WORDS.en.sample, new Date(`${today()}T12:00:00`)).job), S.yard, real() ? '' : 'left'), id: newId() }; S.deep = S.started = false; }
async function start() {
  const from = new URLSearchParams(location.search);
  S.at = from.get('at') === 'lyon' ? 'lyon' : 'town'; ({ owners, ground: street } = await placeOf(S.at)); tries = new Tries(Page);
  try { S.lang = localStorage.getItem('spadework.lang') || ''; } catch { /* no storage, no preference */ }
  if (!WORDS[S.lang]) S.lang = (navigator.languages || []).map(l => l.slice(0, 2)).find(l => WORDS[l]) || 'en';
  const ask = from.get('lang'); if (WORDS[ask]) S.lang = ask;
  S.yard = yardAt(real() ? 'lyon' : 12);
  begin();
  garden = new Garden($('#garden'), { onMove: at => { Object.assign(S.job, at); S.shape = ''; draw(); }, onDrop: () => changed(['moved']).then(noteLock), onTurn: () => Page.turn(), onPick: at => Page.putAt(at) });
  garden.job = S.job; garden.extra = {}; garden.show(S.yard, S.yard.neighbours); texts();
  document.addEventListener('click', e => {
    const why = e.target.closest('[data-why]')?.dataset.why; if (why) talk((real() ? W.real : W).whyNo(name(why)));
    const act = e.target.closest('[data-do]')?.dataset.do, lang = e.target.closest('[data-lang]')?.dataset.lang, at = e.target.closest('[data-at]')?.dataset.at;
    if (lang) Page.language(lang);
    if (at) { Page.visit(at); scrollTo({ top: 0, behavior: 'smooth' }); }
    if (act) ({ ask: Page.ask, take: () => Page.takePlace(S.offer?.place ?? 0), shallow: Page.shallower, reveal: () => Page.reveal(), start: () => Page.start(), done: Page.done, turn: Page.turn, checkLog: Page.checkLog, saveLog: Page.saveLog, room: Page.room, clearRoom: Page.clearRoom })[act]?.();
  });
  // The photo of the real yard is close to a megabyte, so it is fetched when somebody is about to look at it.
  $('.places').addEventListener('pointerover', () => { if (!places.lyon) placeOf('lyon').then(p => { new Image().src = new URL(p.ground.photo.src, base); }); }, { once: true });
  $('#say').addEventListener('submit', e => { e.preventDefault(); Page.say($('#words').value.trim() || $('#words').placeholder); });
  $('#words').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#say').requestSubmit(); } });
  $('#facts').addEventListener('change', e => { const { name: key, value } = e.target; if (key) Page.set({ [key]: ['kind', 'tool', 'from', 'to'].includes(key) ? value : Number(value) }); });
  $('#which').addEventListener('change', e => Page.yard(Number(e.target.value)));
  wall = hang($('#wall'), new URL('lyon/', base), () => W.real.wall);
  setInterval(watch, 2500); addEventListener('focus', Page.refresh); addEventListener('storage', Page.refresh);
  await changed(); drawLog();
}
await start();
