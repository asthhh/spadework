// The permit page. It trusts nothing in the link but the signatures, and works the lock out again for today.
import { around, holesOf, middle } from '../contract/dig.js';
import { Owners } from './ask.js';
import { node } from './garden.js';
import { padlock } from './padlock.js';
import { readPermit, unpack } from './pass.js';
import { dayText, WORDS } from './words.js';
import { correction, generate } from './vendor/lean-qr.mjs';

const T = {
  en: { open: d => `Open until ${d}`, shut: 'Locked', none: 'No permit in this link.', openText: 'Every owner of a line under this yard said yes to exactly these holes.', shutText: 'Do not dig. Not every owner has said yes to exactly these holes.', job: 'The job', holes: 'Holes', depth: 'Depth', days: 'Days', id: 'Job', place: 'Middle', owners: 'The owners', only: 'These holes only. Move one by a palm, dig deeper or change the tool, and this permit is worth nothing.', first: 'Dig the first hole with hand tools, whatever anyone says.', checked: t => `Signatures checked on this device at ${t}.`, live: 'All owners were asked again just now: nothing changed.', changed: o => `${o} has changed its answer since this permit was made.`, quiet: o => `Could not reach ${o} just now. What you see is their last signed word.`, scan: 'Scan to check this permit on your own phone.', print: 'Print it', copy: 'Copy the link', copied: 'Copied', by: { map: 'answered from its map', person: 'answered by a person' } },
  ru: { open: d => `Открыто до ${d}`, shut: 'Закрыто', none: 'В этой ссылке нет разрешения.', openText: 'Каждый владелец линий под этим двором сказал «да» именно про эти ямы.', shutText: 'Не копайте. Не все владельцы сказали «да» именно про эти ямы.', job: 'Работа', holes: 'Ям', depth: 'Глубина', days: 'Дни', id: 'Номер', place: 'Середина', owners: 'Владельцы', only: 'Только эти ямы. Сдвиньте одну на ладонь, копните глубже или смените инструмент, и разрешение ничего не значит.', first: 'Первую яму копайте лопатой, что бы вам ни говорили.', checked: t => `Подписи проверены на этом устройстве в ${t}.`, live: 'Всех владельцев только что спросили снова: ничего не изменилось.', changed: o => `${o}: ответ изменился после того, как сделали это разрешение.`, quiet: o => `Сейчас не удалось связаться: ${o}. Здесь их последнее подписанное слово.`, scan: 'Отсканируйте, чтобы проверить разрешение на своём телефоне.', print: 'Напечатать', copy: 'Скопировать ссылку', copied: 'Скопировано', by: { map: 'ответ по карте', person: 'ответил человек' } },
  kk: { open: d => `${d} дейін ашық`, shut: 'Жабық', none: 'Бұл сілтемеде рұқсат жоқ.', openText: 'Осы ауланың астындағы желілердің барлық иесі дәл осы шұңқырларға «иә» деді.', shutText: 'Қазбаңыз. Барлық иесі дәл осы шұңқырларға «иә» деген жоқ.', job: 'Жұмыс', holes: 'Шұңқыр', depth: 'Тереңдігі', days: 'Күндері', id: 'Нөмірі', place: 'Ортасы', owners: 'Иелері', only: 'Тек осы шұңқырлар. Біреуін алақандай жылжытсаңыз, тереңірек қазсаңыз немесе құралды ауыстырсаңыз, рұқсаттың күші жоқ.', first: 'Бірінші шұңқырды күрекпен қазыңыз, кім не десе де.', checked: t => `Қолтаңбалар осы құрылғыда ${t} тексерілді.`, live: 'Барлық иелерінен жаңа ғана қайта сұралды: өзгеріс жоқ.', changed: o => `${o}: бұл рұқсат жасалғаннан кейін жауабы өзгерген.`, quiet: o => `Қазір хабарласу мүмкін болмады: ${o}. Мұнда олардың соңғы қол қойған сөзі.`, scan: 'Рұқсатты өз телефоныңызда тексеру үшін сканерлеңіз.', print: 'Басып шығару', copy: 'Сілтемені көшіру', copied: 'Көшірілді', by: { map: 'карта бойынша жауап', person: 'адам жауап берді' } },
};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n; };
const box = document.querySelector('#gate'), base = new URL('../', import.meta.url);
const params = new URLSearchParams(location.hash.slice(1)), code = params.get('p') || '';
let lang = params.get('l') || 'en'; if (!T[lang]) lang = 'en';
const t = T[lang], W = WORDS[lang], today = new Date().toISOString().slice(0, 10);
document.documentElement.lang = lang;

const list = await (await fetch(new URL('town/owners.json', base))).json(), name = id => list.owners.find(o => o.id === id)?.name[lang] || id;
let pass; try { pass = await unpack(code); } catch { pass = null; }
if (!pass) box.replaceChildren(el('div', { className: 'verdict' }, el('h1', { textContent: t.shut }), el('p', { textContent: t.none })));
else {
  show(await readPermit(pass, list, today));
  // Ask the owners once more. A permit on paper may be days old; an owner may have changed its mind this morning.
  const owners = new Owners(list, base.href), later = await Promise.all(owners.ids.map(async id => ({ id, ...(await owners.latest(id, pass.ask.job)) })));
  const quiet = later.filter(r => !r.token).map(r => name(r.id)), fresh = await readPermit(pass, list, today, later.map(r => r.token).filter(Boolean)), old = await readPermit(pass, list, today);
  const changed = fresh.rows.filter((r, i) => r.answer?.n !== old.rows[i].answer?.n).map(r => name(r.owner));
  show(fresh, changed.length ? [t.changed(changed.join(', ')), 'bad'] : quiet.length ? [t.quiet(quiet.join(', ')), ''] : [t.live, '']);
}

function show(p, [live, cls] = ['', '']) {
  const ask = pass.ask, time = new Intl.DateTimeFormat(lang === 'kk' ? 'ru' : lang === 'en' ? 'en-GB' : lang, { hour: '2-digit', minute: '2-digit' }).format(new Date());
  const copy = el('button', { type: 'button', textContent: t.copy, onclick: async () => { try { await navigator.clipboard.writeText(location.href); copy.textContent = t.copied; } catch { /* the address bar still has it */ } } });
  const qr = el('canvas'); generate(location.href, { minCorrectionLevel: correction.L }).toCanvas(qr, { on: [42, 27, 18, 255], off: [255, 255, 255, 255], padX: 3, padY: 3 });
  box.replaceChildren(
    el('div', { className: `verdict ${p.open ? 'open' : ''}` }, el('h1', { textContent: p.open ? t.open(dayText(lang, p.until)) : t.shut }), el('p', { textContent: p.open ? t.openText : t.shutText })),
    el('div', { className: 'gate-body' },
      el('section', {}, el('h2', { textContent: t.owners }), el('ul', { className: 'gate-rows' }, ...p.rows.map(r => el('li', { className: `${r.owner} ${r.open ? 'yes' : 'no'}` }, padlock(r.owner), el('div', {}, el('b', { textContent: name(r.owner) }), el('span', { textContent: W.why[r.why](r.answer ? dayText(lang, r.answer.until) : '') + (r.open ? ` ${t.by[r.answer.by][0].toUpperCase()}${t.by[r.answer.by].slice(1)}.` : '') })))))),
      el('section', {}, el('h2', { textContent: t.job }), plan(ask), el('dl', {}, ...[[t.holes, holesOf(ask).length], [t.depth, `${W.deep(ask.depth_cm)}, ${W[ask.tool]}`], [t.days, `${dayText(lang, ask.from)} – ${dayText(lang, ask.to)}`], [t.place, middle(ask).map(v => v.toFixed(6)).reverse().join(', ')], [t.id, ask.job]].flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]))),
      el('p', { className: `gate-live ${cls}`, textContent: [t.checked(time), live].filter(Boolean).join(' ') }),
      el('div', { className: 'gate-qr' }, qr, el('div', {}, el('p', { textContent: t.scan }), el('p', { textContent: t.only }), el('p', { textContent: t.first }), el('div', { className: 'gate-tools' }, el('button', { type: 'button', textContent: t.print, onclick: () => print() }), copy)))));
}
// The holes to scale. The practice street is drawn behind them when they lie in it.
function plan(ask) {
  const centre = middle(ask), { flat } = around(centre), rings = holesOf(ask).map(r => r.map(flat)), all = rings.flat(), pad = 3.2;
  const x0 = Math.min(...all.map(p => p[0])) - pad, x1 = Math.max(...all.map(p => p[0])) + pad, y0 = Math.min(...all.map(p => p[1])) - pad, y1 = Math.max(...all.map(p => p[1])) + pad, wide = Math.max(x1 - x0, (y1 - y0) * .62), mid = (x0 + x1) / 2;
  const svg = node('svg', { class: 'gate-plan', viewBox: `${mid - wide / 2} ${-y1} ${wide} ${y1 - y0}`, role: 'img', 'aria-label': t.job });
  fetch(new URL('town/street.json', base)).then(r => r.json()).then(town => {
    const [ox, oy] = flat(town.origin); if (Math.hypot(ox, oy) > 400) return;
    const back = node('g'); svg.prepend(back);
    node('rect', { x: ox - 50, y: -oy, width: 400, height: 20, class: 'g-road' }, back);
    for (const p of town.plots) { node('rect', { x: ox + p.x, y: -oy - town.plot.d, width: town.plot.w, height: town.plot.d, class: 'g-plot' }, back); node('rect', { x: ox + p.house.x, y: -oy - p.house.y - p.house.d, width: p.house.w, height: p.house.d, class: 'g-house' }, back); }
  }).catch(() => {});
  for (const r of rings) node('path', { d: 'M' + r.map(p => `${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join('L') + 'Z', class: 'g-hole' }, svg);
  return svg;
}
