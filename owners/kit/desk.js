// The desk page of one owner: its private map, every question it got, and a person who can step in. Whatever is decided
// here is signed by the owner, on its server or, for a practice company without one, in this browser.
import { around, holesOf, middle } from '../../contract/dig.js';
import { node } from '../../js/garden.js';
import { dayText, until } from '../../js/words.js';
import { officeOf } from '../../js/practice.js';
import { readLines } from './lines.js';

const T = {
  en: { standIn: 'This is a stand-in. It answers from the open map that the network publishes, and it is not the company: nobody may dig on its word. A real owner would sit here with a private map and a key that never leaves its server.', unknown: 'The open map gives no depth, so a line counts for every hole.', about: 'This is the owner\'s side. The map on this page is private: a site that asks about a hole gets one signed word and never sees a line.', practice: 'A practice copy in your browser: its map and key are plain files. With a server they never leave the owner.', served: 'A practice company, so anyone may sit at this desk. The map, the key and the log are on its own server, and you see only what was asked from your browser.', code: 'Desk code', enter: 'Open the desk', wrong: 'This is not our desk code.', map: 'Our lines', asked: 'Questions', none: 'Nobody has asked yet. Ask from the yard, and the question appears here.', yard: 'Back to the yard', holes: n => `${n} ${n === 1 ? 'hole' : 'holes'}`, deep: d => `${d} cm deep`, hand: 'by hand', machine: 'with a machine', says: { clear: 'We said yes', move: 'We said: too close, move it', visit: 'Waiting for a person', withdrawn: 'We took our yes back' }, by: { map: 'decided by the map', person: 'decided by a person' }, until: d => `until ${d}`, take: 'Take our yes back', mark: 'We marked the ground: yes', again: 'All clear again: yes', rules: 'Our rules', hand_m: 'Room we want, by hand', machine_m: 'Room we want, by machine', map_error_m: 'Our map may be off by', over_cm: 'A line does not count when it is deeper than the hole by', days: 'A yes lives at most', per_day: 'Different holes per address per day', nDays: n => `${n} days`, own: 'Try it with your own lines', ownText: 'Choose a table with the columns wkt and depth_cm. QGIS saves one with Export, CSV, geometry AS_WKT. The file is read on this page and goes nowhere.', read: (n, m) => `${n} lines, ${m} m in all. This is what your own desk would answer from.`, reset: 'Forget all questions' },
  ru: { standIn: 'Это дублёр. Он отвечает по открытой карте, которую публикует сеть, но это не сама компания, и копать по его слову нельзя. Настоящий владелец сидел бы здесь со своей закрытой картой и ключом, который не покидает его сервер.', unknown: 'Глубины на открытой карте нет, поэтому линия считается для любой ямы.', about: 'Это сторона владельца. Карта на этой странице закрытая: сайт, который спрашивает про яму, получает одно подписанное слово и не видит ни одной линии.', practice: 'Учебная копия в вашем браузере: её карта и ключ лежат обычными файлами. С сервером они не покидают владельца.', served: 'Учебная компания, поэтому за этот стол может сесть любой. Карта, ключ и журнал лежат на её собственном сервере, а видите вы только то, что спросили из вашего браузера.', code: 'Код стола', enter: 'Открыть стол', wrong: 'Это не код нашего стола.', map: 'Наши линии', asked: 'Вопросы', none: 'Пока никто не спрашивал. Спросите со двора, и вопрос появится здесь.', yard: 'Назад во двор', holes: n => `ям: ${n}`, deep: d => `глубина ${d} см`, hand: 'лопатой', machine: 'техникой', says: { clear: 'Мы сказали «да»', move: 'Мы сказали: слишком близко, сдвиньте', visit: 'Ждёт человека', withdrawn: 'Мы отозвали «да»' }, by: { map: 'решила карта', person: 'решил человек' }, until: d => `до ${d}`, take: 'Отозвать «да»', mark: 'Мы отметили на месте: да', again: 'Снова можно: да', rules: 'Наши правила', hand_m: 'Отступ при работе лопатой', machine_m: 'Отступ при работе техникой', map_error_m: 'Наша карта может ошибаться на', over_cm: 'Линия не считается, если она глубже ямы на', days: '«Да» живёт не дольше', per_day: 'Разных ям на один адрес в день', nDays: n => `${n} дней`, own: 'Попробуйте со своими линиями', ownText: 'Выберите таблицу со столбцами wkt и depth_cm. QGIS сохраняет такую через «Экспорт», CSV, геометрия AS_WKT. Файл читается на этой странице и никуда не уходит.', read: (n, m) => `Линий: ${n}, всего ${m} м. По ним отвечал бы ваш стол.`, reset: 'Забыть все вопросы' },
  kk: { standIn: 'Бұл дублёр. Ол желі жариялаған ашық карта бойынша жауап береді, бірақ компанияның өзі емес, сондықтан оның сөзімен қазуға болмайды. Нағыз иесі мұнда өзінің жабық картасымен және серверінен шықпайтын кілтімен отырар еді.', unknown: 'Ашық картада тереңдік жоқ, сондықтан желі кез келген шұңқыр үшін есепке алынады.', about: 'Бұл иесінің жағы. Бұл беттегі карта жабық: шұңқыр туралы сұраған сайт қол қойылған бір сөз алады, бірде-бір желіні көрмейді.', practice: 'Браузеріңіздегі оқу көшірмесі: картасы мен кілті қарапайым файлда. Сервермен олар иесінен шықпайды.', served: 'Оқу компаниясы, сондықтан бұл үстелге кез келген адам отыра алады. Картасы, кілті және журналы өз серверінде, ал сіз тек өз браузеріңізден сұралғанды көресіз.', code: 'Үстел коды', enter: 'Үстелді ашу', wrong: 'Бұл біздің үстел коды емес.', map: 'Біздің желілер', asked: 'Сұрақтар', none: 'Әлі ешкім сұраған жоқ. Ауладан сұраңыз, сұрақ осында шығады.', yard: 'Аулаға қайту', holes: n => `${n} шұңқыр`, deep: d => `тереңдігі ${d} см`, hand: 'күрекпен', machine: 'техникамен', says: { clear: 'Біз «иә» дедік', move: 'Біз айттық: тым жақын, жылжытыңыз', visit: 'Адамды күтуде', withdrawn: '«Иә» қайтарылды' }, by: { map: 'карта шешті', person: 'адам шешті' }, until: d => until(d), take: '«Иә» дегенді қайтару', mark: 'Жерде белгіледік: иә', again: 'Қайта болады: иә', rules: 'Біздің ережелер', hand_m: 'Күрекпен қазғандағы қашықтық', machine_m: 'Техникамен қазғандағы қашықтық', map_error_m: 'Картамыздың қателігі', over_cm: 'Желі шұңқырдан осыншаға терең болса, есепке алынбайды', days: '«Иә» ең көбі', per_day: 'Бір мекенжайға күніне шұңқыр', nDays: n => `${n} күн`, own: 'Өз желілеріңізбен көріңіз', ownText: 'wkt және depth_cm бағандары бар кестені таңдаңыз. QGIS оны CSV экспортымен сақтайды, геометрия AS_WKT. Файл осы бетте оқылады, ешқайда кетпейді.', read: (n, m) => `${n} желі, барлығы ${m} м. Үстеліңіз осымен жауап берер еді.`, reset: 'Барлық сұрақты ұмыту' },
};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return n; };

export async function openDesk(box, folder) {
  const from = new URLSearchParams(location.search), job = from.get('job') || '';
  let lang = from.get('l'); try { lang ||= localStorage.getItem('spadework.lang'); if (T[lang]) localStorage.setItem('spadework.lang', lang); } catch { /* no preference */ }
  if (!T[lang]) lang = 'en';
  const t = T[lang], office = await sitDown(box, folder, job, t), { owner } = office, read = at => fetch(new URL(at, folder)).then(r => r.ok ? r.json() : null), ground = owner.plan ? await read(owner.plan) : null, street = ground ? null : await read('../../town/street.json');
  document.documentElement.lang = lang; document.title = owner.name[lang];
  let lines = office.lines, jobs = [];
  const map = node('svg', { class: 'street-map', role: 'img', 'aria-label': t.map }), asked = el('ol', { className: 'asked' }), note = el('p', { role: 'status' });
  const file = el('input', { type: 'file', accept: '.csv,text/csv', 'ariaLabel': t.own, onchange: async () => {
    try { const read = readLines(await file.files[0].text()); lines = read.lines; note.className = read.problems.length ? 'problems' : ''; const metres = Math.round(lines.reduce((s, l) => { const { flat } = around(l.path[0]), p = l.path.map(flat); return s + p.slice(1).reduce((d, q, i) => d + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0); }, 0)); note.textContent = [t.read(lines.length, metres), ...read.problems.slice(0, 3)].join(' '); drawMap(lines.length ? lines : office.lines, !!lines.length); } catch (e) { note.className = 'problems'; note.textContent = e.message; }
  } });
  const m = v => `${String(v).replace('.', lang === 'en' ? '.' : ',')} m`, r = owner.rules, cm = v => `${v} cm`;
  const rules = [['hand_m', m(r.hand_m)], ['machine_m', m(r.machine_m)], ['map_error_m', cm(Math.round(r.map_error_m * 100))], ...(owner.stand_in ? [] : [['over_cm', cm(r.over_cm)]]), ['days', t.nDays(r.days)], ['per_day', r.per_day]];
  box.replaceChildren(
    el('div', { className: 'office-top' }, el('h1', { textContent: owner.name[lang] }), el('a', { href: owner.yard || (owner.server ? '../../' : '../../?owners=here'), textContent: t.yard }), el('p', { textContent: owner.stand_in ? t.standIn : t.about }), el('p', { textContent: owner.stand_in ? t.unknown : owner.server ? owner.practice ? t.served : '' : t.practice })),
    el('div', { className: 'office-body' }, el('section', {}, el('h2', { textContent: t.map }), map), el('section', {}, el('h2', { textContent: t.asked }), asked)),
    el('div', { className: 'office-more' },
      el('section', {}, el('h2', { textContent: t.rules }), el('dl', {}, ...rules.flatMap(([k, v]) => [el('dt', { textContent: t[k] }), el('dd', { textContent: v })]))),
      el('section', { className: 'own-lines' }, el('h2', { textContent: t.own }), el('p', { textContent: t.ownText }), file, note, office.forget && el('button', { type: 'button', textContent: t.reset, onclick: () => { office.forget(); drawAsked(); } }))));

  function drawMap(own, away = false) {
    map.replaceChildren(); if (!own.length) return;
    if (ground && !away) return drawGround(own);
    if (away || !street) { // somebody's own table, or a real owner: draw just the lines, wherever they are
      const { flat } = around(own[0].path[0]), all = own.map(l => ({ ...l, path: l.path.map(flat) })), xs = all.flatMap(l => l.path.map(p => p[0])), ys = all.flatMap(l => l.path.map(p => p[1])), w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1, big = Math.max(w, h);
      map.setAttribute('viewBox', `${Math.min(...xs) - big * .04} ${-Math.max(...ys) - big * .04} ${w + big * .08} ${h + big * .08}`);
      for (const l of all) { const n = node('path', { d: 'M' + l.path.map(p => `${p[0]} ${-p[1]}`).join('L'), class: 's-line' }, map); n.style.strokeWidth = big / 180; }
      return;
    }
    const long = street.plots.length * street.plot.w, { flat } = around(street.origin), line = p => 'M' + p.map(q => `${q[0].toFixed(2)} ${(-q[1]).toFixed(2)}`).join('L');
    map.setAttribute('viewBox', `-4 ${-street.plot.d - 3} ${long + 8} ${street.plot.d + 14}`);
    node('rect', { x: -10, y: 2.6, width: long + 20, height: 20, class: 's-road' }, map);
    for (const p of street.plots) { node('rect', { x: p.x, y: -street.plot.d, width: street.plot.w, height: street.plot.d, class: 's-plot' }, map); node('rect', { x: p.house.x, y: -p.house.y - p.house.d, width: p.house.w, height: p.house.d, class: 's-house' }, map); node('text', { x: p.x + street.plot.w - 5, y: -street.plot.d + 4 }, map, p.number); }
    for (const cls of ['s-edge', 's-line']) for (const l of own) node('path', { d: line(l.path.map(flat)), class: cls + (l.person ? ' big' : '') }, map);
    for (const { ask } of jobs) { for (const ring of holesOf(ask)) node('path', { d: line(ring.map(flat)) + 'Z', class: 's-hole' }, map); const [x, y] = flat(middle(ask)); node('circle', { cx: x, cy: -y, r: 10.5, class: 's-ring' }, map); }
  }
  // The real yard of a stand-in: the photo, the line from the open map, and the holes that were asked about.
  function drawGround(own) {
    const { flat } = around(ground.origin), { photo: p } = ground, line = q => 'M' + q.map(([x, y]) => `${x.toFixed(2)} ${(-y).toFixed(2)}`).join('L');
    map.setAttribute('viewBox', `${p.x} ${-p.y - p.d} ${p.w} ${p.d}`);
    node('image', { href: new URL(`../../${p.src}`, folder).href, x: p.x, y: -p.y - p.d, width: p.w, height: p.d, preserveAspectRatio: 'none' }, map);
    for (const r of ground.outline) node('path', { d: line(r) + 'Z', class: 's-fence' }, map);
    for (const cls of ['s-edge', 's-line']) for (const l of own) node('path', { d: line(l.path.map(flat)), class: cls }, map);
    for (const { ask } of jobs) { for (const ring of holesOf(ask)) node('path', { d: line(ring.map(flat)) + 'Z', class: 's-hole' }, map); const [x, y] = flat(middle(ask)); node('circle', { cx: x, cy: -y, r: 5, class: 's-ring light' }, map); }
  }
  async function drawAsked() {
    try { jobs = await office.asked(); } catch { return; } // the line is down: keep what is on the screen
    jobs.sort((a, b) => Number(b.answer === 'visit') - Number(a.answer === 'visit') || (a.at < b.at ? 1 : -1));
    asked.replaceChildren(...(jobs.length ? jobs.map(a => {
      const q = a.ask, act = (text, say, cls = '') => el('button', { type: 'button', className: cls, textContent: text, onclick: async e => { e.target.disabled = true; await office.say(a.job, say); await drawAsked(); } });
      return el('li', {}, el('b', { textContent: a.job }), el('p', { textContent: [t.holes(holesOf(q).length), t.deep(q.depth_cm), t[q.tool], `${dayText(lang, q.from)} – ${dayText(lang, q.to)}`].join(', ') }),
        el('p', { className: `now ${a.answer === 'visit' ? 'wait' : ''}`, textContent: `${t.says[a.answer]}, ${t.by[a.by]}${a.answer === 'clear' ? `, ${t.until(dayText(lang, a.until))}` : ''}.` }),
        a.answer === 'visit' ? act(t.mark, 'clear', 'yes') : a.answer === 'clear' ? act(t.take, 'withdrawn') : a.answer === 'withdrawn' ? act(t.again, 'clear', 'yes') : null);
    }) : [el('li', {}, el('p', { textContent: t.none }))]));
    if (lines === office.lines) drawMap(office.lines);
  }
  await drawAsked(); addEventListener('storage', drawAsked); addEventListener('focus', drawAsked);
  if (owner.server) { let left = 90; const look = setInterval(() => { if (document.hidden) return; if (left-- < 0) clearInterval(look); else drawAsked(); }, 10e3); addEventListener('focus', () => { left = 90; }); }
}
// A practice company tells its desk code to everyone. A real one asks for it, and the server checks it, not this page.
async function sitDown(box, folder, job, t) {
  for (let code, wrong = ''; ;) {
    try { return await officeOf(folder.href, job, code); } catch (e) { if (e.status !== 401) throw e; }
    code = await new Promise(done => {
      const word = el('input', { type: 'password', autocomplete: 'current-password', required: true });
      box.replaceChildren(el('form', { className: 'code', onsubmit: e => { e.preventDefault(); done(word.value); } }, el('label', {}, t.code, word), el('button', { textContent: t.enter }), el('p', { role: 'alert', textContent: wrong })));
      word.focus(); wrong = t.wrong;
    });
  }
}
