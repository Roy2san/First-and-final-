/* Книжный путь — логика приложения. Без сборки и зависимостей. */
{
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BOOKS = LB.books, BY = {}, SP = {};
BOOKS.forEach(b => { BY[b.id] = b; });
LB.spheres.forEach(s => { SP[s.id] = s; });
const IDEAS = [];
BOOKS.forEach(b => b.ideas.forEach((x, i) => IDEAS.push({ k: b.id + ':' + i, b, i, x })));
const IDX = {};
IDEAS.forEach(o => { IDX[o.k] = o; });
const TPL = [...LB.templates, { id: 'mentor', name: 'Совет наставника', src: '', f: ['Вопрос', 'Ответ'] }];
const SHORT = { carnegie: 'Как завоёвывать друзей', aurelius: 'Размышления', kahneman: 'Думай медленно… решай быстро', covey: '7 навыков' };
const KEY = 'knizhny-put.v1';
const NEW_PER_DAY = 10;
const INT = [0, 1, 3, 7, 14, 30, 60];
const LV = ['Читатель', 'Практик', 'Исследователь', 'Строитель привычек', 'Стратег', 'Наставник', 'Мудрец'];

/* ---------- даты (локальные) ---------- */
const pad = n => String(n).padStart(2, '0');
const dk = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const pk = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const add = (k, n) => { const d = pk(k); d.setDate(d.getDate() + n); return dk(d); };
const diff = (a, b) => Math.round((pk(b) - pk(a)) / 864e5);
const wk = k => { const d = pk(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dk(d); };
const fmt = (k, o = { day: 'numeric', month: 'long' }) => pk(k).toLocaleDateString('ru-RU', o);
const today = () => dk();
const dayNum = () => diff('2026-01-01', today());
const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; return f[a > 10 && a < 20 ? 2 : b > 1 && b < 5 ? 1 : b === 1 ? 0 : 2]; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const yr = b => b.year < 1000 ? 'около 170–180 гг.' : b.year + ' г.';

/* ---------- состояние ---------- */
const blank = () => ({ v: 1, updated: 0, xp: 0, days: {}, learned: {}, quiz: {}, srs: {}, srsNew: { d: '', n: 0 },
  habits: [], checks: {}, wheel: { cur: null, hist: [] }, traps: null, trapDraft: {}, prog: {}, journal: [], jdel: [], last: null });
let S = blank();
function readLocal() { try { const r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* хранилище недоступно */ } }
function save() { S.updated = Date.now(); writeLocal(); pushMain(); }
function mark() { S.days[today()] = (S.days[today()] || 0) + 1; }
function gain(n, msg) { S.xp = Math.max(0, S.xp + n); if (n > 0) mark(); save(); if (msg) toast(msg + (n > 0 ? ' · +' + n + ' XP' : '')); }

let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }

function level() { let n = 1, need = 100, r = S.xp; while (r >= need) { r -= need; n++; need = 100 * n; } return { n, r, need, name: LV[Math.min(n - 1, LV.length - 1)] }; }
function streak() { let k = today(), n = 0; if (!S.days[k]) k = add(k, -1); while (S.days[k]) { n++; k = add(k, -1); } return n; }
const learnedIn = b => b.ideas.filter((_, i) => S.learned[b.id + ':' + i]).length;
const curDay = () => { for (let n = 1; n <= LB.program.length; n++) if (!(S.prog[n] && S.prog[n].done)) return n; return LB.program.length; };
const daysDone = () => Object.values(S.prog).filter(p => p && p.done).length;
const ideaShift = { v: 0 };
function ideaOfDay() { const L = IDEAS.length, n = (((dayNum() + ideaShift.v) % L) + L) % L; return IDEAS[(n * 37) % L]; }
const promptOfDay = () => LB.prompts[((dayNum() % LB.prompts.length) + LB.prompts.length) % LB.prompts.length];

/* ---------- практики ---------- */
const hkey = (h, k) => h.f === 'weekly' ? wk(k) : k;
const isDone = (h, k) => !!(S.checks[h.id] && S.checks[h.id][hkey(h, k)]);
function habitStreak(h) {
  const step = h.f === 'weekly' ? 7 : 1;
  let k = hkey(h, today()), n = 0;
  if (!isDone(h, k)) k = add(k, -step);
  while (isDone(h, k)) { n++; k = add(k, -step); }
  return n;
}
function missWarn(h) {
  if (h.f !== 'daily') return '';
  const t = today(), y = add(t, -1), y2 = add(t, -2);
  if (isDone(h, t) || (h.on || t) > y) return '';
  if (!isDone(h, y) && (h.on || t) <= y2 && !isDone(h, y2)) return 'Пропущено два дня подряд. Сделайте сегодня хотя бы двухминутную версию.';
  if (!isDone(h, y)) return 'Вчера пропущено. Главное правило: не пропускать дважды.';
  return '';
}
function addPractice(bid, i) {
  const b = BY[bid], p = b && b.prac[i], id = bid + '-p' + i;
  if (!p || S.habits.some(h => h.id === id)) return false;
  S.habits.push({ id, t: p.t, d: p.d, b: bid, f: p.f, on: today() });
  return true;
}

/* ---------- карточки (интервальное повторение) ---------- */
const inDeck = (o, f) => f === 'all' || o.b.id === f || o.b.sph.includes(f);
function dueList(f) {
  const t = today(), items = IDEAS.filter(o => inDeck(o, f));
  return { due: items.filter(o => S.srs[o.k] && S.srs[o.k].due <= t), fresh: items.filter(o => !S.srs[o.k]) };
}
const newLeft = () => S.srsNew.d === today() ? Math.max(0, NEW_PER_DAY - S.srsNew.n) : NEW_PER_DAY;
let deck = 'all', sess = null;
function startSession() {
  const { due, fresh } = dueList(deck);
  sess = { q: [...shuffle(due).map(o => o.k), ...fresh.slice(0, newLeft()).map(o => o.k)], i: 0, show: false, n: 0 };
}
function nextBox(k, r) {
  const b = (S.srs[k] || { b: 0 }).b;
  if (r === 0) return 0;
  if (r === 1) return Math.max(1, b);
  return Math.min(6, b + (r === 2 ? 1 : 2));
}
function ivlDays(k, r) { if (r === 0) return 0; const b = nextBox(k, r); return r === 1 ? Math.max(1, Math.ceil(INT[b] / 2)) : INT[b]; }
const ivlText = n => n === 0 ? 'сегодня' : n === 1 ? 'завтра' : 'через ' + n + ' ' + plural(n, ['день', 'дня', 'дней']);
function rate(r) {
  const k = sess.q[sess.i], isNew = !S.srs[k], days = ivlDays(k, r);
  S.srs[k] = { b: nextBox(k, r), due: add(today(), days) };
  if (isNew) { if (S.srsNew.d !== today()) S.srsNew = { d: today(), n: 0 }; S.srsNew.n++; }
  if (r === 0) sess.q.push(k);
  sess.i++; sess.show = false; sess.n++;
  S.xp += 2; mark(); save();
  if (sess.i >= sess.q.length) toast('Сессия завершена: ' + sess.n + ' ' + plural(sess.n, ['повторение', 'повторения', 'повторений']));
  render();
}

/* ---------- облако: личные данные в аккаунте Claude ---------- */
let cloud = null, pT = null, pChain = Promise.resolve();
const tmo = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
function mainData() { const o = JSON.parse(JSON.stringify(S)); delete o.journal; return o; }
function pushMainNow() { if (!cloud) return; const data = mainData(); pChain = pChain.then(() => cloud.db.doc(cloud.base + '/main').set(data)).catch(() => {}); }
function pushMain() { if (!cloud) return; clearTimeout(pT); pT = setTimeout(pushMainNow, 1500); }
const jdoc = id => cloud.db.doc(cloud.base + '/lists/journal/' + id);
function softRender() { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; render(); }
async function cloudInit() {
  if (!window.claude || !window.claude.use) return;
  try {
    const db = await window.claude.use('db'); if (!db) return;
    const user = await window.claude.use('user'); if (!user) return;
    const uid = await user.id(); if (!uid) return;
    const base = 'data/users/' + uid;
    const snap = await tmo(db.doc(base + '/main').get(), 10000);
    const fresh = !(snap.metadata && snap.metadata.fromCache);
    const remote = snap.exists ? snap.data() : null;
    cloud = { db, base };
    if (remote && (remote.updated || 0) > (S.updated || 0)) {
      const keepJ = S.journal, keepDel = S.jdel;
      S = Object.assign(blank(), JSON.parse(JSON.stringify(remote)));
      S.journal = keepJ; S.jdel = keepDel;
      writeLocal(); softRender();
    } else if (fresh && S.updated > ((remote && remote.updated) || 0)) pushMainNow();
    const js = await tmo(db.collection(base + '/lists/journal').get(), 10000);
    const jfresh = !(js.metadata && js.metadata.fromCache);
    const have = new Set(S.journal.map(e => e.id)), remoteIds = new Set();
    let changed = false;
    js.docs.forEach(d => {
      const e = d.data(); if (!e || !e.id) return;
      remoteIds.add(e.id);
      if (!have.has(e.id) && !S.jdel.includes(e.id)) { S.journal.push(JSON.parse(JSON.stringify(e))); changed = true; }
    });
    if (jfresh) S.journal.forEach(e => { if (!remoteIds.has(e.id)) jdoc(e.id).set(e).catch(() => {}); });
    if (changed) { S.journal.sort((a, b) => b.ts - a.ts); writeLocal(); }
    softRender();
  } catch (e) { /* без облака: работаем локально */ }
}

/* ---------- наставник (Claude) ---------- */
let sampleFn = null, sampleState = 'wait';
async function initSample() {
  if (!window.claude || !window.claude.use) { sampleState = 'no'; return; }
  try { sampleFn = await window.claude.use('sample'); sampleState = sampleFn ? 'yes' : 'no'; }
  catch (e) { sampleState = 'no'; }
  if (curView === 'mentor') softRender();
}
const M = { msgs: [], busy: false, err: '', ctx: true, draft: '' };
function digest() { return BOOKS.map(b => '«' + b.title + '» (' + b.author + '): ' + b.ideas.map(x => x.t).join('; ')).join('\n'); }
function userCtx() {
  if (!M.ctx) return '';
  const p = [];
  if (S.wheel.cur) p.push('Колесо баланса (1–10): ' + LB.spheres.map(s => s.short + ' ' + S.wheel.cur[s.id]).join(', '));
  if (S.traps) {
    const top = LB.traps.map(t => ({ t, v: (S.traps.a[t.id] || []).reduce((x, y) => x + y, 0) })).filter(o => o.v >= 9).map(o => o.t.name);
    if (top.length) p.push('Сильные ловушки по самопроверке: ' + top.join(', '));
  }
  if (S.habits.length) p.push('Текущие практики: ' + S.habits.map(h => h.t).join(', '));
  p.push('День 30-дневного маршрута: ' + curDay());
  return p.join('\n');
}
function mentorPrompt(text) {
  const ctx = userCtx();
  return 'Ты наставник в приложении «Книжный путь». Опирайся на идеи из этих книг и называй их, когда ссылаешься:\n' + digest() +
    (ctx ? '\n\nЧто известно о человеке из приложения:\n' + ctx : '') +
    '\n\nСитуация человека:\n"""\n' + text + '\n"""\n\n' +
    'Ответь по-русски, тепло, конкретно и без воды, обычным текстом без Markdown: без звёздочек, решёток и таблиц. Структура, каждая часть с заголовком на отдельной строке:\n' +
    'Суть — одно-два предложения о том, как ты понимаешь ситуацию.\n' +
    'Что говорят книги — две-три идеи, каждая с названием книги в «ёлочках», применённые именно к этой ситуации.\n' +
    'План на неделю — три конкретных шага, первый совсем маленький, на пару минут.\n' +
    'Вопрос для размышления — один.\n' +
    'Не ставь диагнозов. Если в тексте есть признаки кризиса, угрозы жизни или насилия, сначала мягко посоветуй обратиться к специалисту или на линию экстренной психологической помощи.';
}
async function ask() {
  const text = M.draft.trim();
  if (!sampleFn || M.busy || !text) return;
  const first = M.msgs.length === 0;
  M.msgs.push({ role: 'user', content: first ? mentorPrompt(text) : text, show: text });
  M.msgs.push({ role: 'assistant', content: '', show: '' });
  M.busy = true; M.err = ''; M.draft = ''; render();
  try {
    const res = await sampleFn(M.msgs.slice(0, -1).map(m => ({ role: m.role, content: m.content })), {
      cache: false,
      onText: ({ text: t }) => { const last = M.msgs[M.msgs.length - 1]; last.content = last.show = t; const el = $('#lastans'); if (el) el.textContent = t; }
    });
    const last = M.msgs[M.msgs.length - 1];
    last.content = last.show = (res && res.text) || last.content;
    if (first) gain(5, 'Совет получен');
  } catch (e) {
    M.msgs.splice(-2, 2); M.draft = text;
    if (e && e.code === 'not_granted') { sampleState = 'no'; M.err = 'Доступ к Claude в этом просмотре не разрешён.'; }
    else if (e && e.code === 'rate_limited') M.err = 'Слишком много запросов подряд. Попробуйте через минуту.';
    else M.err = 'Не удалось получить ответ. Попробуйте ещё раз.';
  }
  M.busy = false; render();
}

/* ---------- общие куски разметки ---------- */
const dot = c => `<i class="dot" style="background:${c}"></i>`;
const plant = () => `<svg class="plant" width="64" height="100" viewBox="0 0 64 100" aria-hidden="true"><path d="M32 62C20 44 8 40 3 26c15 0 26 12 29 30z" fill="#47b673"/><path d="M32 60c8-24 22-29 29-44-15 2-25 15-29 36z" fill="#2f9a5a"/><path d="M31 62c-3-24 2-42-2-58 11 13 10 38 4 56z" fill="#5fd09f"/><path d="M13 60h38l-5 38H18z" fill="#d9774a"/><path d="M38 66h9l-1 32h-8z" fill="#0000002b"/><path d="M11 58h42v8H11z" fill="#ea8c5e"/></svg>`;
function shelf(list) {
  if (!list.length) return '';
  return `<div class="shelfbox"><div class="shelf" role="list">${list.map((b, i) => {
    const c = SP[b.sph[0]].color, label = SHORT[b.id] || b.title;
    const h = 150 + ((b.id.charCodeAt(0) * 7 + b.id.length * 13 + b.id.charCodeAt(1) * 3) % 56);
    const lines = Math.max(1, Math.ceil(label.length * 7.6 / (h - 30)));
    const w = 18 + lines * 16, L = learnedIn(b), p = L / b.ideas.length;
    const lean = i === list.length - 1 && list.length > 4;
    return `<a role="listitem" class="spine${lean ? ' lean' : ''}" href="#book-${b.id}" style="--c:color-mix(in srgb, ${c} 86%, #000);height:${h}px;width:${w}px" title="${esc(b.title)}. ${esc(b.author)}" aria-label="${esc(b.title)}, ${esc(b.author)}">${p > 0 && p < 1 ? '<i class="mark"></i>' : ''}<span style="max-height:${h - 30}px">${esc(label)}</span><i class="fill" style="width:${Math.round(p * 100)}%"></i></a>`;
  }).join('')}${plant()}</div><div class="plank"></div></div>`;
}
function bookCard(b) {
  const c = SP[b.sph[0]].color, L = learnedIn(b), q = S.quiz[b.id];
  return `<a class="bookcard" href="#book-${b.id}">
    <div class="bc"><div class="cover" style="--c:${c}"></div><div><h3>${esc(b.title)}</h3><div class="mute small">${esc(b.author)}, ${yr(b)}</div></div></div>
    <p class="small" style="margin:0">${esc(b.gist)}</p>
    <div class="row small">${b.mine ? '<span class="badge">Ваш список</span>' : ''}${b.sph.map(s => `<span class="tag">${dot(SP[s].color)}${esc(SP[s].short)}</span>`).join('')}</div>
    <div class="row small"><div class="bar" style="flex:1 1 80px"><i style="width:${L / b.ideas.length * 100}%"></i></div><span class="mute">${L}/${b.ideas.length} идей${q ? ' · тест ' + q.best + '/' + b.quiz.length : ''}</span></div>
  </a>`;
}
function ideaCard(b, x, i) {
  const k = b.id + ':' + i, on = !!S.learned[k];
  return `<article class="idea${on ? ' done' : ''}"><h3>${esc(x.t)}</h3><p style="margin:0">${esc(x.d)}</p><div class="how"><b>Как применить.</b> ${esc(x.a)}</div><div><button class="btn sm ${on ? 'soft' : 'ghost'}" data-a="learn" data-k="${k}" aria-pressed="${on}">${on ? '✓ Усвоено' : 'Отметить как усвоенное'}</button></div></article>`;
}
function pracRow(b, p, i, showBook) {
  const id = b.id + '-p' + i, has = S.habits.some(h => h.id === id);
  return `<div class="hab" style="grid-template-columns:minmax(0,1fr) auto"><div><b>${esc(p.t)}</b> <span class="small mute">· ${p.f === 'weekly' ? 'раз в неделю' : 'ежедневно'}${showBook ? ' · «' + esc(b.title) + '»' : ''}</span><div class="small mute">${esc(p.d)}</div></div><button class="btn sm${has ? ' soft' : ''}" data-a="addp" data-b="${b.id}" data-i="${i}"${has ? ' disabled' : ''}>${has ? 'В трекере' : '+ В трекер'}</button></div>`;
}
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
function weekCells(h) {
  const t = today();
  if (h.f === 'weekly') {
    const w0 = wk(t);
    return `<div class="week" style="grid-template-columns:repeat(4,40px)">${[3, 2, 1, 0].map(j => { const k = add(w0, -7 * j), on = isDone(h, k); return `<button style="width:40px" class="${j === 0 ? 'today' : ''}" data-a="chk" data-h="${h.id}" data-k="${k}" aria-pressed="${on}" aria-label="Неделя с ${fmt(k)}">${pk(k).getDate()}.${pad(pk(k).getMonth() + 1)}</button>`; }).join('')}</div>`;
  }
  return `<div class="week">${[6, 5, 4, 3, 2, 1, 0].map(j => { const k = add(t, -j), on = isDone(h, k); return `<button class="${j === 0 ? 'today' : ''}" data-a="chk" data-h="${h.id}" data-k="${k}" aria-pressed="${on}" aria-label="${fmt(k, { weekday: 'long', day: 'numeric', month: 'long' })}">${WD[pk(k).getDay()]}</button>`; }).join('')}</div>`;
}
let sure = '';
function habRow(h, full) {
  const t = today(), b = BY[h.b], on = isDone(h, t), st = habitStreak(h), w = missWarn(h);
  const unit = h.f === 'weekly' ? plural(st, ['неделя', 'недели', 'недель']) : plural(st, ['день', 'дня', 'дней']);
  return `<div class="hab${full ? '' : ' mini'}"><button class="tick" data-a="chk" data-h="${h.id}" data-k="${t}" aria-pressed="${on}" aria-label="Отметить: ${esc(h.t)}">✓</button>
    <div><b>${esc(h.t)}</b><div class="small mute">${b ? '«' + esc(b.title) + '» · ' : ''}${h.f === 'weekly' ? 'раз в неделю' : 'ежедневно'} · серия ${st} ${unit}</div>${w ? `<div class="warn">${w}</div>` : ''}</div>
    ${full ? `<div class="row" style="gap:8px">${weekCells(h)}<button class="btn sm soft" data-a="delh" data-h="${h.id}">${sure === 'h:' + h.id ? 'Точно удалить?' : 'Убрать'}</button></div>` : ''}</div>`;
}
function qCard(q, a, attrs) {
  return `<div class="card" style="margin-bottom:12px"><h3>${esc(q.q)}</h3>${q.o.map((o, j) => {
    let cls = 'opt';
    if (a !== undefined) { if (j === q.c) cls += ' right'; else if (j === a) cls += ' wrong'; }
    return `<button class="${cls}" ${attrs} data-o="${j}"${a !== undefined ? ' disabled' : ''}>${esc(o)}</button>`;
  }).join('')}${a !== undefined ? `<div class="expl"><b>${a === q.c ? 'Верно.' : 'Не совсем.'}</b> ${esc(q.e)}</div>` : ''}</div>`;
}
function emptyHabits() {
  return `<div class="empty"><p>Пока нет практик. Начните со стартового набора из трёх простых практик или выберите свои в каталоге.</p><div class="row" style="justify-content:center"><button class="btn" data-a="starter">Добавить стартовый набор</button><a class="btn soft" href="#habits">Каталог практик</a></div></div>`;
}

/* ---------- экраны ---------- */
function vToday() {
  const L = level(), st = streak(), n = curDay(), d = LB.program[n - 1], b = BY[d.b], t = today();
  const learned = Object.keys(S.learned).length, io = ideaOfDay(), on = !!S.learned[io.k];
  const dl = dueList('all'), dueN = dl.due.length + Math.min(newLeft(), dl.fresh.length);
  const pr = promptOfDay(), lb = S.last && BY[S.last];
  const finished = daysDone() >= LB.program.length;
  return `<section class="band"><div class="wrap">
    <div class="hero">
      <div>
        <div class="kicker"><span>${esc(fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span>Неделя «${esc(d.w)}»</span></div>
        <h1>${finished ? 'Маршрут пройден' : 'День ' + n + '. ' + esc(d.t)}</h1>
        <p style="max-width:60ch;font-size:17px">${finished ? 'Все 30 дней позади. Повторяйте карточки, держите практики и вернитесь к колесу баланса через месяц.' : esc(d.task)}</p>
        <div class="row"><a class="btn" href="#day-${n}">${finished ? 'Открыть маршрут' : 'Открыть день ' + n}</a><a class="btn soft" href="#book-${b.id}">«${esc(b.title)}»</a></div>
      </div>
      <div class="stats">
        <div class="stat"><b class="hi">${L.n}</b><span>уровень: ${esc(L.name)}</span><div class="bar" style="margin-top:8px"><i style="width:${Math.round(L.r / L.need * 100)}%"></i></div></div>
        <div class="stat"><b>${st}</b><span>${plural(st, ['день', 'дня', 'дней'])} подряд</span></div>
        <div class="stat"><b>${daysDone()}/30</b><span>дней маршрута</span></div>
        <div class="stat"><b>${learned}/${IDEAS.length}</b><span>идей усвоено</span></div>
      </div>
    </div>
    ${shelf(BOOKS)}
    <div style="height:24px"></div>
  </div></section>
  <section class="wrap sect"><div class="cols">
    <div>
      <div class="row" style="justify-content:space-between"><h2>Практика на сегодня</h2><a class="btn sm soft" href="#habits">Все практики</a></div>
      ${S.habits.length ? S.habits.map(h => habRow(h, false)).join('') : emptyHabits()}
    </div>
    <div style="display:grid;gap:16px;align-content:start">
      <div class="idea${on ? ' done' : ''}"><div class="tag">${dot(SP[io.b.sph[0]].color)}Идея дня из книги «${esc(io.b.title)}»</div><h3>${esc(io.x.t)}</h3><p style="margin:0">${esc(io.x.d)}</p><div class="how"><b>Как применить.</b> ${esc(io.x.a)}</div>
        <div class="row"><button class="btn sm ${on ? 'soft' : 'ghost'}" data-a="learn" data-k="${io.k}" aria-pressed="${on}">${on ? '✓ Усвоено' : 'Усвоено'}</button><button class="btn sm soft" data-a="otheridea">Другая идея</button></div></div>
      <div class="card"><h3>Повторение</h3><p>${dueN ? 'Сегодня ' + dueN + ' ' + plural(dueN, ['карточка ждёт', 'карточки ждут', 'карточек ждут']) + ' повторения.' : 'На сегодня всё повторено.'}</p><a class="btn sm${dueN ? '' : ' soft'}" href="#cards">${dueN ? 'Повторить' : 'К карточкам'}</a></div>
      <div class="card"><h3>Вопрос дня</h3><p>${esc(pr.t)} <span class="small mute">«${esc(BY[pr.b].title)}»</span></p><label class="f" for="quick">Короткий ответ</label><textarea id="quick" placeholder="Пара честных строк…">${esc(QUICK.v)}</textarea><button class="btn sm" data-a="quick" style="margin-top:8px">Сохранить в дневник</button></div>
      ${lb ? `<div class="card"><h3>Продолжить чтение</h3><p style="margin-bottom:10px">«${esc(lb.title)}», ${esc(lb.author)}: усвоено ${learnedIn(lb)} из ${lb.ideas.length} идей.</p><a class="btn sm soft" href="#book-${lb.id}">Открыть книгу</a></div>` : ''}
    </div>
  </div></section>`;
}
const QUICK = { v: '' };

function vPath() {
  const n = curDay(), done = daysDone(), weeks = [...new Set(LB.program.map(d => d.w))];
  return `<section class="band"><div class="wrap sect">
    <h1>Маршрут на 30 дней</h1>
    <p class="mute" style="max-width:64ch">Каждый день — одна идея из книги, одно действие и один вопрос для размышления. Четыре недели: фундамент, фокус и деньги, люди, внутренний мир. Дни можно проходить в своём темпе.</p>
    <div class="row" style="margin:16px 0"><div class="bar" style="flex:1 1 200px;height:12px"><i style="width:${done / 30 * 100}%"></i></div><b>${done} из 30</b></div>
    <a class="btn" href="#day-${n}">${done ? 'Продолжить: день ' + n : 'Начать с первого дня'}</a>
  </div></section>
  <section class="wrap sect weeks">${weeks.map((w, wi) => `<div><h2>Неделя ${wi + 1}. ${esc(w)}</h2><div class="days">${LB.program.map((d, j) => ({ d, k: j + 1 })).filter(o => o.d.w === w).map(({ d, k }) => {
    const dn = !!(S.prog[k] && S.prog[k].done);
    return `<a class="day${dn ? ' done' : ''}${k === n && !dn ? ' cur' : ''}" href="#day-${k}"><b>${k}</b><span>${esc(d.t)}</span><span class="small mute">«${esc(BY[d.b].title)}»</span></a>`;
  }).join('')}</div></div>`).join('')}</section>`;
}

function vDay(a) {
  const n = +a, d = LB.program[n - 1], b = BY[d.b], x = b.ideas[d.i], p = S.prog[n] || {};
  const tool = { wheel: ['#spheres', 'Открыть колесо баланса'], habits: ['#habits', 'Открыть трекер практик'], tests: ['#tests', 'Пройти самопроверку'], journal: ['#journal', 'Открыть дневник'] }[d.tool];
  return `<section class="band"><div class="wrap sect">
    <div class="kicker"><span>Неделя «${esc(d.w)}»</span><span>День ${n} из 30</span></div>
    <h1>${esc(d.t)}</h1>
    <div class="row" style="margin-top:14px"><a class="btn soft sm" href="#path">Весь маршрут</a>${n > 1 ? `<a class="btn soft sm" href="#day-${n - 1}">← День ${n - 1}</a>` : ''}${n < 30 ? `<a class="btn soft sm" href="#day-${n + 1}">День ${n + 1} →</a>` : ''}</div>
  </div></section>
  <section class="wrap sect"><div class="cols">
    <div style="display:grid;gap:18px;align-content:start">
      <div class="idea"><div class="tag">${dot(SP[b.sph[0]].color)}Идея из книги «${esc(b.title)}», ${esc(b.author)}</div><h3>${esc(x.t)}</h3><p style="margin:0">${esc(x.d)}</p><div class="how"><b>Как применить.</b> ${esc(x.a)}</div><div><a class="btn sm soft" href="#book-${b.id}">Все идеи книги</a></div></div>
      <div class="panel"><h2>Действие на сегодня</h2><p style="font-size:17px">${esc(d.task)}</p>${tool ? `<a class="btn soft" href="${tool[0]}">${tool[1]}</a>` : ''}</div>
    </div>
    <div class="panel" style="align-self:start"><h2>Вопрос для размышления</h2><p style="font-size:17px">${esc(d.q)}</p>
      <label class="f" for="daynote">Ваш ответ</label><textarea id="daynote" data-day="${n}" placeholder="Несколько честных строк…">${esc(p.note || '')}</textarea>
      <p class="small mute">Ответ сохраняется автоматически.</p>
      <button class="btn${p.done ? ' soft' : ''}" data-a="day" data-n="${n}" aria-pressed="${!!p.done}">${p.done ? '✓ День пройден' : 'Отметить день пройденным'}</button>
    </div>
  </div></section>`;
}

let libF = 'all', libMine = false;
function vLib() {
  const list = BOOKS.filter(b => (libF === 'all' || b.sph.includes(libF)) && (!libMine || b.mine));
  return `<section class="band"><div class="wrap" style="padding-top:clamp(22px,4vw,40px)">
    <h1>Библиотека</h1>
    <p class="mute" style="max-width:64ch">${BOOKS.length} книг: 6 из вашего списка и 14 подобранных к ним. В каждой — ключевые идеи, практики для трекера, тест и критический взгляд: что в книге устарело или не подтвердилось.</p>
    ${shelf(list)}<div style="height:24px"></div>
  </div></section>
  <section class="wrap sect">
    <div class="row scroll" style="margin-bottom:18px;flex-wrap:nowrap;padding-bottom:4px">
      <button class="chip" data-a="libf" data-f="all" aria-pressed="${libF === 'all'}">Все сферы</button>
      ${LB.spheres.map(s => `<button class="chip" data-a="libf" data-f="${s.id}" aria-pressed="${libF === s.id}">${dot(s.color)}${esc(s.short)}</button>`).join('')}
      <button class="chip" data-a="libmine" aria-pressed="${libMine}">Только ваш список</button>
    </div>
    ${list.length ? `<div class="grid">${list.map(bookCard).join('')}</div>` : '<div class="empty">В этой сфере нет книг из вашего списка.</div>'}
  </section>`;
}

function related(b) {
  return BOOKS.filter(r => r.id !== b.id && r.sph.some(s => b.sph.includes(s)))
    .sort((x, y) => (y.sph[0] === b.sph[0]) - (x.sph[0] === b.sph[0])).slice(0, 4);
}
const QZ = {};
function vBook(id) {
  const b = BY[id], c = SP[b.sph[0]].color, L = learnedIn(b), q = S.quiz[b.id];
  if (S.last !== id) { S.last = id; writeLocal(); }
  const st = QZ[b.id] || (QZ[b.id] = { ans: {} });
  const answered = Object.keys(st.ans).length, score = b.quiz.filter((qq, i) => st.ans[i] === qq.c).length;
  return `<section class="bookhead" style="background:color-mix(in srgb, ${c} 70%, #000)"><div class="wrap sect">
    <a class="btn soft sm" href="#library">← Библиотека</a>
    <div class="hero" style="padding-bottom:0">
      <div><div class="kicker">${b.mine ? '<span class="badge">Ваш список</span>' : ''}<span>${esc(b.author)}, ${yr(b)}</span></div>
        <h1>${esc(b.title)}</h1><p class="mute">${esc(b.orig)}</p><p style="font-size:18px;max-width:62ch;margin:0">${esc(b.gist)}</p></div>
      <div class="stats">
        <div class="stat"><b>${L}/${b.ideas.length}</b><span>идей усвоено</span></div>
        <div class="stat"><b>${q ? q.best + '/' + b.quiz.length : '—'}</b><span>лучший результат теста</span></div>
      </div>
    </div>
    <div class="row" style="margin-top:20px"><button class="btn" data-a="jump" data-to="quiz">Тест по книге</button><button class="btn soft" data-a="deckgo" data-f="${b.id}">Карточки по книге</button><button class="btn soft" data-a="jump" data-to="prac">Практики</button></div>
  </div></section>
  <section class="wrap sect">
    <p style="max-width:72ch;font-size:17px"><b>Кому и зачем.</b> ${esc(b.why)}</p>
    <h2>Ключевые идеи</h2>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))">${b.ideas.map((x, i) => ideaCard(b, x, i)).join('')}</div>
  </section>
  <section class="wrap sect" id="prac"><div class="cols">
    <div><h2>Практики в трекер</h2>${b.prac.map((p, i) => pracRow(b, p, i)).join('')}</div>
    <div><h2>Критический взгляд</h2><p class="crit">${esc(b.crit)}</p>
      <h3 style="margin-top:22px">Читать вместе с</h3><div class="row">${related(b).map(r => `<a class="chip" href="#book-${r.id}">${dot(SP[r.sph[0]].color)}${esc(r.title)}</a>`).join('')}</div></div>
  </div></section>
  <section class="wrap sect" id="quiz"><h2>Тест по книге</h2>
    ${b.quiz.map((qq, i) => qCard(qq, st.ans[i], `data-a="qa" data-b="${b.id}" data-q="${i}"`)).join('')}
    ${answered === b.quiz.length ? `<div class="panel row" style="justify-content:space-between"><b style="font-size:20px">Результат: ${score} из ${b.quiz.length}</b><button class="btn soft" data-a="qreset" data-b="${b.id}">Пройти ещё раз</button></div>` : ''}
  </section>`;
}

let wd = null;
const prevWheel = () => S.wheel.hist.length > 1 ? S.wheel.hist[S.wheel.hist.length - 2].s : null;
function wheelSVG(sc, prev) {
  const N = LB.spheres.length, cx = 220, cy = 200, R = 115;
  const ang = i => -Math.PI / 2 + i * 2 * Math.PI / N;
  const pt = (a, r) => (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1);
  const arc = (i, v) => { const r = R * v / 10, a0 = ang(i) - Math.PI / N, a1 = ang(i) + Math.PI / N; return `M${cx} ${cy}L${pt(a0, r)}A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${pt(a1, r)}Z`; };
  let s = '';
  for (let r = 2; r <= 10; r += 2) s += `<circle cx="${cx}" cy="${cy}" r="${R * r / 10}" fill="none" stroke="currentColor" stroke-opacity=".18"/>`;
  LB.spheres.forEach((sp, i) => {
    s += `<path d="${arc(i, sc[sp.id] || 0)}" fill="${sp.color}" stroke="var(--band)" stroke-width="2"/>`;
    const a = ang(i), lr = R + 18, x = cx + lr * Math.cos(a), y = cy + lr * Math.sin(a), co = Math.cos(a);
    const anchor = Math.abs(co) < 0.3 ? 'middle' : co > 0 ? 'start' : 'end';
    const words = sp.short.split(' '), two = words.length > 1;
    const y0 = y + (Math.sin(a) > 0.5 ? 14 : Math.sin(a) < -0.5 ? -4 - (two ? 18 : 0) : 5 - (two ? 9 : 0));
    s += `<text x="${x.toFixed(1)}" y="${y0.toFixed(1)}" text-anchor="${anchor}" font-size="15" font-weight="600" fill="currentColor">${two ? `<tspan x="${x.toFixed(1)}">${esc(words[0])}</tspan><tspan x="${x.toFixed(1)}" dy="18">${esc(words.slice(1).join(' '))} <tspan fill="var(--acc)">${sc[sp.id]}</tspan></tspan>` : `${esc(sp.short)} <tspan fill="var(--acc)">${sc[sp.id]}</tspan>`}</text>`;
  });
  if (prev) s += `<path d="${LB.spheres.map((sp, i) => arc(i, prev[sp.id] || 0)).join('')}" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="5 4"/>`;
  return `<svg class="wheel" viewBox="0 0 440 400" role="img" aria-label="Колесо баланса: ${LB.spheres.map(sp => esc(sp.short) + ' ' + sc[sp.id]).join(', ')}">${s}</svg>`;
}
function vSpheres() {
  if (!wd) wd = Object.assign({}, S.wheel.cur || Object.fromEntries(LB.spheres.map(s => [s.id, 5])));
  const cur = S.wheel.cur, low = cur ? [...LB.spheres].sort((a, b) => cur[a.id] - cur[b.id]).slice(0, 2) : null;
  const last = S.wheel.hist[S.wheel.hist.length - 1];
  return `<section class="band"><div class="wrap sect">
    <h1>Колесо баланса</h1>
    <p class="mute" style="max-width:64ch">Оцените каждую сферу от 1 до 10: насколько она вас сейчас устраивает. Колесо подскажет, с каких книг и практик начать. Повторяйте оценку раз в месяц: пунктир покажет прошлый замер.</p>
    <div class="wheelbox">
      <div id="wheel">${wheelSVG(wd, prevWheel())}</div>
      <div>${LB.spheres.map(s => `<div class="slider" style="--c:${s.color}"><label for="w-${s.id}">${dot(s.color)}${esc(s.name)}</label><output id="o-${s.id}" for="w-${s.id}">${wd[s.id]}</output><input type="range" id="w-${s.id}" min="1" max="10" step="1" value="${wd[s.id]}" data-w="${s.id}"><div class="small mute" style="grid-column:1/-1">${esc(s.q)}</div></div>`).join('')}
        <div class="row"><button class="btn" data-a="wsave">Сохранить оценку</button>${last ? `<span class="small mute">Последний замер: ${esc(fmt(last.d))}</span>` : ''}</div>
      </div>
    </div>
  </div></section>
  ${low ? `<section class="wrap sect"><h2>С чего начать</h2><p class="mute">Две сферы с самой низкой оценкой. Рост в них обычно тянет за собой остальные.</p><div class="grid">${low.map(s => {
    const bs = BOOKS.filter(b => b.sph[0] === s.id).concat(BOOKS.filter(b => b.sph[0] !== s.id && b.sph.includes(s.id))).slice(0, 3);
    const b0 = bs[0];
    return `<div class="card"><div class="tag">${dot(s.color)}${esc(s.name)}: ${cur[s.id]} из 10</div><h3 style="margin-top:6px">Книги</h3><div class="row">${bs.map(b => `<a class="chip" href="#book-${b.id}">${esc(b.title)}</a>`).join('')}</div>${b0 && b0.prac[0] ? `<h3 style="margin-top:14px">Первая практика</h3>${pracRow(b0, b0.prac[0], 0, true)}` : ''}</div>`;
  }).join('')}</div></section>` : ''}
  <section class="wrap sect"><h2>Семь сфер жизни</h2><div class="grid">${LB.spheres.map(s => {
    const bs = BOOKS.filter(b => b.sph.includes(s.id)), ids = IDEAS.filter(o => o.b.sph[0] === s.id), l = ids.filter(o => S.learned[o.k]).length;
    return `<div class="card"><h3>${dot(s.color)} ${esc(s.name)}</h3><p class="small">${esc(s.desc)}</p><div class="row" style="gap:6px">${bs.map(b => `<a class="chip" style="min-height:36px;font-size:14px" href="#book-${b.id}">${esc(SHORT[b.id] || b.title)}</a>`).join('')}</div><div class="row small" style="margin-top:12px"><div class="bar" style="flex:1 1 80px"><i style="width:${ids.length ? l / ids.length * 100 : 0}%"></i></div><span class="mute">${l}/${ids.length} идей</span></div></div>`;
  }).join('')}</div></section>`;
}

function vHabits() {
  const t = today(), daily = S.habits.filter(h => h.f === 'daily'), weekly = S.habits.filter(h => h.f === 'weekly');
  const doneToday = daily.filter(h => isDone(h, t)).length, best = S.habits.reduce((m, h) => Math.max(m, habitStreak(h)), 0);
  return `<section class="band"><div class="wrap sect">
    <h1>Практика</h1>
    <p class="mute" style="max-width:64ch">Знания меняют жизнь, только когда превращаются в действия. Добавляйте практики из книг, отмечайте выполнение и держите правило Клира: не пропускать дважды. Прошлые дни можно отметить в строке недели.</p>
    <div class="stats" style="max-width:640px;grid-template-columns:repeat(3,minmax(0,1fr))"><div class="stat"><b class="hi">${doneToday}/${daily.length}</b><span>сделано сегодня</span></div><div class="stat"><b>${best}</b><span>лучшая серия</span></div><div class="stat"><b>${S.habits.length}</b><span>активных практик</span></div></div>
  </div></section>
  <section class="wrap sect">
    <h2>Ежедневные</h2>${daily.length ? daily.map(h => habRow(h, true)).join('') : emptyHabits()}
    ${weekly.length ? `<h2 style="margin-top:28px">Еженедельные</h2>${weekly.map(h => habRow(h, true)).join('')}` : ''}
    <div class="panel" style="margin-top:24px"><h3>Своя практика</h3><div class="row"><label class="f" for="hname" style="margin:0;flex:1 1 100%">Название</label><input type="text" id="hname" placeholder="Например: 10 минут чтения" style="flex:2 1 220px"><select id="hfreq" aria-label="Частота" style="flex:1 1 150px"><option value="daily">Ежедневно</option><option value="weekly">Раз в неделю</option></select><button class="btn" data-a="addc">Добавить</button></div></div>
  </section>
  <section class="wrap sect"><h2>Каталог практик из книг</h2>
    ${LB.spheres.map(s => { const bs = BOOKS.filter(b => b.sph[0] === s.id); return bs.length ? `<h3 style="margin-top:22px">${dot(s.color)} ${esc(s.name)}</h3>${bs.map(b => b.prac.map((p, i) => pracRow(b, p, i, true)).join('')).join('')}` : ''; }).join('')}
  </section>`;
}

function vCards() {
  if (sess && sess.i < sess.q.length) return cardSession();
  const { due, fresh } = dueList(deck), nl = Math.min(newLeft(), fresh.length), total = due.length + nl;
  const boxes = [0, 1, 2, 3, 4, 5, 6].map(b => Object.values(S.srs).filter(c => c.b === b).length);
  const unseen = IDEAS.length - Object.keys(S.srs).length;
  const BL = ['Снова сегодня', 'Через день', 'Через 3 дня', 'Через неделю', 'Через 2 недели', 'Через месяц', 'Через 2 месяца'];
  const deckBook = BY[deck];
  return `<section class="band"><div class="wrap sect">
    <h1>Карточки</h1>
    <p class="mute" style="max-width:64ch">Интервальное повторение: идея возвращается к вам тем реже, чем лучше вы её помните. Так прочитанное остаётся в голове надолго. В день добавляется до ${NEW_PER_DAY} новых карточек.</p>
    <div class="row scroll" style="margin:16px 0;flex-wrap:nowrap;padding-bottom:4px">
      <button class="chip" data-a="deck" data-f="all" aria-pressed="${deck === 'all'}">Все книги</button>
      ${LB.spheres.map(s => `<button class="chip" data-a="deck" data-f="${s.id}" aria-pressed="${deck === s.id}">${dot(s.color)}${esc(s.short)}</button>`).join('')}
      ${deckBook ? `<button class="chip" aria-pressed="true">«${esc(deckBook.title)}»</button>` : ''}
    </div>
    <div class="stats" style="max-width:520px"><div class="stat"><b class="hi">${due.length}</b><span>к повторению</span></div><div class="stat"><b>${nl}</b><span>новых сегодня</span></div></div>
    <div style="margin-top:18px">${total ? `<button class="btn" data-a="sstart">Начать: ${total} ${plural(total, ['карточка', 'карточки', 'карточек'])}</button>` : '<p>В этой колоде на сегодня всё. Возвращайтесь завтра или выберите другую колоду.</p>'}</div>
  </div></section>
  <section class="wrap sect"><h2>Насколько прочно вы помните</h2><p class="mute">Каждая идея — карточка. Чем дальше следующее повторение, тем прочнее знание.</p>
    <div style="max-width:760px">${boxes.map((n, b) => `<div class="trapbar"><span>${BL[b]}</span><div class="bar"><i style="width:${n / IDEAS.length * 100}%"></i></div><b>${n}</b></div>`).join('')}
    <div class="trapbar"><span>Ещё не начаты</span><div class="bar"><i style="width:${unseen / IDEAS.length * 100}%;background:var(--mute)"></i></div><b>${unseen}</b></div></div>
    <p class="small mute" style="margin-top:12px">Клавиши во время повторения: пробел — показать ответ, 1–4 — оценка.</p>
  </section>`;
}
function cardSession() {
  const k = sess.q[sess.i], o = IDX[k], left = sess.q.length - sess.i;
  return `<section class="band"><div class="wrap sect">
    <div class="row" style="justify-content:space-between;margin-bottom:14px"><span class="mute">Осталось: ${left}</span><button class="btn soft sm" data-a="send">Завершить</button></div>
    <div class="flash">
      <div class="tag">${dot(SP[o.b.sph[0]].color)}«${esc(o.b.title)}», ${esc(o.b.author)}</div>
      <div class="front">${esc(o.x.t)}</div>
      ${sess.show ? `<p style="font-size:17px;margin:0">${esc(o.x.d)}</p><div class="how"><b>Как применить.</b> ${esc(o.x.a)}</div>
        <div class="rate">${['Снова', 'Трудно', 'Хорошо', 'Легко'].map((l, r) => `<button data-a="rate" data-r="${r}">${l}<small>${ivlText(ivlDays(k, r))}</small></button>`).join('')}</div>`
      : `<p class="mute" style="margin:0">Вспомните, в чём суть этой идеи и как её применить. Потом проверьте себя.</p><div style="margin-top:auto"><button class="btn" data-a="show">Показать ответ</button></div>`}
    </div>
  </div></section>`;
}

let retake = false, MQ = null;
const trapScore = (a, id) => (a[id] || []).reduce((x, y) => x + (y || 0), 0);
function trapForm() {
  const a = S.trapDraft || {};
  const items = [0, 1].flatMap(j => LB.traps.map(t => ({ t, j })));
  const cnt = items.filter(({ t, j }) => a[t.id] && a[t.id][j]).length;
  return `<p class="small mute">1 — совсем не про меня, 6 — точно про меня.</p>${items.map(({ t, j }, n) => {
    const v = a[t.id] && a[t.id][j];
    return `<div><p style="margin:0;font-weight:500">${n + 1}. ${esc(t.s[j])}</p><div class="likert" role="group" aria-label="Оценка утверждения ${n + 1}">${[1, 2, 3, 4, 5, 6].map(x => `<button data-a="trap" data-t="${t.id}" data-j="${j}" data-v="${x}" aria-pressed="${v === x}">${x}</button>`).join('')}</div></div>`;
  }).join('')}
  <div class="panel row" style="justify-content:space-between;position:sticky;bottom:12px"><span>Отвечено ${cnt} из ${items.length}</span><button class="btn" data-a="tshow"${cnt < items.length ? ' disabled' : ''}>Показать результат</button></div>`;
}
function trapResults() {
  const a = S.traps.a, list = LB.traps.map(t => ({ t, v: trapScore(a, t.id) })).sort((x, y) => y.v - x.v);
  const top = list.filter(o => o.v >= 7).slice(0, 3), heavy = list.some(o => o.v >= 10);
  return `<p class="mute">Результат от ${esc(fmt(S.traps.d))}. Шкала от 2 до 12; от 9 баллов — ловушка, скорее всего, заметно влияет на вашу жизнь.</p>
    <div style="max-width:820px">${list.map(o => `<div class="trapbar"><span>${esc(o.t.name)}</span><div class="bar"><i class="${o.v >= 9 ? 'hi' : ''}" style="width:${o.v / 12 * 100}%"></i></div><b>${o.v}</b></div>`).join('')}</div>
    ${top.length ? `<h3 style="margin-top:26px">Самые заметные ловушки</h3><div class="grid">${top.map(o => `<div class="card"><div class="tag">${esc(o.t.grp)} · ${o.v} из 12</div><h3 style="margin-top:6px">${esc(o.t.name)}</h3><p>${esc(o.t.desc)}</p><p style="margin:0"><b>Что помогает.</b> ${esc(o.t.help)}</p></div>`).join('')}</div>` : '<p style="margin-top:16px">Ни одна ловушка не выражена сильно. Отличный повод перечитать описания и понаблюдать за собой.</p>'}
    <div class="row" style="margin-top:18px"><a class="btn" href="#book-lifetraps">Читать о ловушках</a><button class="btn soft" data-a="jtpl" data-t="trap">Написать карточку ловушки</button><button class="btn soft" data-a="tretake">Пройти заново</button></div>
    ${heavy ? '<p class="crit" style="margin-top:20px">Если какие-то ловушки сильно мешают жить, связаны с травмой или насилием, лучше разобраться с ними вместе с психотерапевтом. Схема-терапия, на которой основана книга, — научно подтверждённый метод.</p>' : ''}`;
}
function mixedQuiz() {
  if (!MQ) return `<p style="max-width:70ch">Восемь случайных вопросов по книгам выбранной сферы. За каждый верный ответ +3 XP.</p><div class="row">${[{ id: 'all', short: 'Все книги', color: '' }, ...LB.spheres].map(s => `<button class="chip" data-a="mqs" data-f="${s.id}">${s.color ? dot(s.color) : ''}${esc(s.short)}</button>`).join('')}</div>`;
  const answered = Object.keys(MQ.ans).length, score = MQ.items.filter((it, i) => MQ.ans[i] === BY[it.b].quiz[it.i].c).length;
  return MQ.items.map((it, i) => `<div class="tag" style="margin-bottom:4px">«${esc(BY[it.b].title)}»</div>${qCard(BY[it.b].quiz[it.i], MQ.ans[i], `data-a="mqa" data-q="${i}"`)}`).join('') +
    (answered === MQ.items.length ? `<div class="panel row" style="justify-content:space-between"><b style="font-size:20px">Результат: ${score} из ${MQ.items.length}</b><button class="btn soft" data-a="mqreset">Новый набор</button></div>` : '');
}
function vTests() {
  return `<section class="band"><div class="wrap sect">
    <h1>Тесты</h1>
    <p class="mute" style="max-width:64ch">Самопроверка по книге «Прочь из замкнутого круга» и проверка знаний по всем книгам библиотеки.</p>
    <div class="row"><button class="btn soft" data-a="jump" data-to="traps">Ловушки жизни</button><button class="btn soft" data-a="jump" data-to="mixq">Проверка знаний</button></div>
  </div></section>
  <section class="wrap sect" id="traps">
    <h2>Ловушки жизни: самопроверка</h2>
    <p style="max-width:72ch">22 утверждения, по два на каждую из 11 ловушек Янга. Оцените, насколько каждое было верно для вас за последние полгода. Утверждения составлены для этого приложения и не повторяют опросник из книги. Это повод для размышления, а не диагноз.</p>
    ${S.traps && !retake ? trapResults() : trapForm()}
  </section>
  <section class="wrap sect" id="mixq"><h2>Проверка знаний</h2>${mixedQuiz()}</section>`;
}

const JD = { tpl: 'free', f: [], q0: '' };
let jf = 'all';
function vJournal() {
  const tpl = TPL.find(t => t.id === JD.tpl) || TPL[0], pr = promptOfDay();
  const labels = tpl.id === 'free' ? [JD.q0 || pr.t] : tpl.f;
  const used = [...new Set(S.journal.map(e => e.tpl))];
  const list = S.journal.filter(e => jf === 'all' || e.tpl === jf).sort((a, b) => b.ts - a.ts);
  return `<section class="band"><div class="wrap sect">
    <h1>Дневник</h1>
    <p class="mute" style="max-width:64ch">Рефлексия превращает прочитанное в опыт. Выберите шаблон из книг или пишите свободно.</p>
    <div class="row scroll" style="flex-wrap:nowrap;padding-bottom:4px;margin:14px 0">${TPL.filter(t => t.id !== 'mentor').map(t => `<button class="chip" data-a="jtpl" data-t="${t.id}" aria-pressed="${JD.tpl === t.id}">${esc(t.name)}</button>`).join('')}</div>
    <div class="flash" style="min-height:0">
      ${tpl.src ? `<div class="tag">По книге «${esc(BY[tpl.src].title)}»</div>` : '<div class="tag">Вопрос дня</div>'}
      ${labels.map((l, i) => `<div><label class="f" for="jf-${i}" style="margin-top:0">${esc(l)}</label><textarea id="jf-${i}" data-jf="${i}">${esc(JD.f[i] || '')}</textarea></div>`).join('')}
      <div><button class="btn" data-a="jsave">Сохранить запись</button></div>
    </div>
  </div></section>
  <section class="wrap sect">
    <div class="row" style="justify-content:space-between"><h2>Записи</h2><span class="mute">${S.journal.length} ${plural(S.journal.length, ['запись', 'записи', 'записей'])}</span></div>
    ${used.length > 1 ? `<div class="row" style="margin-bottom:14px"><button class="chip" data-a="jf" data-t="all" aria-pressed="${jf === 'all'}">Все</button>${used.map(u => { const t = TPL.find(x => x.id === u); return `<button class="chip" data-a="jf" data-t="${u}" aria-pressed="${jf === u}">${esc(t ? t.name : u)}</button>`; }).join('')}</div>` : ''}
    ${list.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,360px),1fr))">${list.map(e => { const t = TPL.find(x => x.id === e.tpl);
      return `<article class="entry"><div class="row" style="justify-content:space-between"><b>${esc(t ? t.name : 'Запись')}</b><span class="small mute">${esc(new Date(e.ts).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }))}</span></div>
      <dl>${(e.q || []).map((q, i) => e.f[i] ? `<dt>${esc(q)}</dt><dd>${esc(e.f[i])}</dd>` : '').join('')}</dl>
      <button class="btn sm soft" data-a="jdel" data-id="${esc(e.id)}">${sure === 'j:' + e.id ? 'Точно удалить?' : 'Удалить'}</button></article>`; }).join('')}</div>` : '<div class="empty">Записей пока нет. Первая запись — лучший момент начать.</div>'}
  </section>`;
}

const EXAMPLES = ['Начинаю новые привычки и бросаю через неделю', 'Деньги заканчиваются до зарплаты, хотя доход нормальный', 'Часто ссорюсь с близким человеком из-за мелочей', 'Не могу решить, менять ли работу', 'Весь день занят, а важное не двигается'];
function vMentor() {
  const st = sampleState;
  const conv = M.msgs.map((m, i) => m.role === 'user'
    ? `<div class="card" style="background:var(--card2)"><div class="small mute">Вы</div><div style="white-space:pre-wrap">${esc(m.show)}</div></div>`
    : `<div><div class="answer"${i === M.msgs.length - 1 ? ' id="lastans"' : ''}>${esc(m.show || (M.busy && i === M.msgs.length - 1 ? 'Думаю…' : ''))}</div>${m.show && !(M.busy && i === M.msgs.length - 1) ? `<button class="btn sm soft" style="margin-top:8px" data-a="msave" data-i="${i}">Сохранить в дневник</button>` : ''}</div>`).join('');
  return `<section class="band"><div class="wrap sect">
    <h1>Наставник</h1>
    <p class="mute" style="max-width:64ch">Опишите ситуацию: что не получается, какое решение мучает, где вы застряли. Наставник ответит с опорой на идеи из 20 книг библиотеки и предложит план на неделю.</p>
    ${st === 'no' ? `<div class="card" style="color:var(--ink);max-width:720px">Наставник отвечает с помощью Claude и работает, когда приложение открыто как артефакт в Claude. Здесь он недоступен, а все остальные разделы работают как обычно.</div>` : `
      ${M.msgs.length ? '' : `<div class="row" style="margin-bottom:12px">${EXAMPLES.map((x, i) => `<button class="chip" data-a="mex" data-i="${i}">${esc(x)}</button>`).join('')}</div>`}
      <div style="max-width:820px"><label class="f" for="mq">${M.msgs.length ? 'Уточнить или продолжить разговор' : 'Ваша ситуация'}</label>
      <textarea id="mq" style="color:var(--ink)" placeholder="Например: третий раз бросаю бегать через неделю…">${esc(M.draft)}</textarea>
      <div class="row" style="margin-top:10px"><button class="btn" data-a="ask"${st !== 'yes' || M.busy ? ' disabled' : ''}>${M.busy ? 'Наставник думает…' : st === 'wait' ? 'Подключение…' : 'Спросить'}</button>
        <label class="row small" style="gap:8px;min-height:44px"><input type="checkbox" id="mctx"${M.ctx ? ' checked' : ''} style="width:20px;height:20px"> Учитывать мой прогресс: колесо, ловушки, практики</label>
        ${M.msgs.length && !M.busy ? '<button class="btn soft" data-a="mreset">Новый разговор</button>' : ''}</div>
      ${M.err ? `<p class="warn" style="color:var(--acc)">${esc(M.err)}</p>` : ''}</div>`}
  </div></section>
  ${conv ? `<section class="wrap sect" style="display:grid;gap:14px;max-width:900px;margin-inline:auto">${conv}</section>` : ''}`;
}

function footer() {
  return `<footer class="wrap">
    <p>Конспекты — пересказ ключевых идей своими словами, а не замена книгам: читайте оригиналы. Приложение не заменяет психотерапевта, врача или финансового консультанта.</p>
    <p>${cloud ? 'Прогресс хранится в этом браузере и в вашем аккаунте Claude, и виден только вам.' : 'Прогресс хранится в этом браузере. Перед сменой устройства сделайте резервную копию.'}</p>
    <details><summary>Резервная копия прогресса</summary>
      <div class="row" style="margin-top:10px"><button class="btn soft sm" data-a="copy">Скопировать данные</button></div>
      <label class="f" for="imp">Восстановить из копии</label><textarea id="imp" placeholder="Вставьте сюда скопированные данные"></textarea>
      <button class="btn soft sm" data-a="imp" style="margin-top:8px">${sure === 'imp' ? 'Точно заменить текущий прогресс?' : 'Восстановить'}</button>
    </details>
  </footer>`;
}

/* ---------- маршрутизация ---------- */
const VIEWS = { today: vToday, path: vPath, day: vDay, library: vLib, book: vBook, spheres: vSpheres, habits: vHabits, cards: vCards, tests: vTests, journal: vJournal, mentor: vMentor };
let curView = '', curHash = null;
function render() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'today';
  const p = h.indexOf('-');
  let name = p > 0 ? h.slice(0, p) : h, arg = p > 0 ? h.slice(p + 1) : '';
  if (!VIEWS[name]) { name = 'today'; arg = ''; }
  if (name === 'book' && !BY[arg]) name = 'library';
  if (name === 'day' && !(+arg >= 1 && +arg <= LB.program.length)) name = 'path';
  const changed = h !== curHash;
  curView = name; curHash = h;
  const nav = { book: 'library', day: 'path' }[name] || name;
  document.querySelectorAll('#nav a').forEach(a => {
    if (a.getAttribute('href') === '#' + nav) { a.setAttribute('aria-current', 'page'); if (changed) a.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    else a.removeAttribute('aria-current');
  });
  $('#view').innerHTML = VIEWS[name](arg) + footer();
  if (changed) window.scrollTo(0, 0);
}
const jump = id => { const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };

/* ---------- события ---------- */
let noteT = null;
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const d = el.dataset, a = d.a;
  if (a !== 'delh' && a !== 'jdel' && a !== 'imp') sure = '';
  switch (a) {
    case 'learn': {
      const on = !S.learned[d.k];
      if (on) S.learned[d.k] = Date.now(); else delete S.learned[d.k];
      gain(on ? 5 : -5, on ? 'Идея усвоена' : ''); render(); break;
    }
    case 'otheridea': ideaShift.v++; render(); break;
    case 'addp': if (addPractice(d.b, +d.i)) gain(0, 'Практика добавлена в трекер'); render(); break;
    case 'starter': ['sleep', 'atomic', 'essentialism'].forEach((b, i) => addPractice(b, [0, 1, 0][i])); gain(0, 'Стартовый набор добавлен'); render(); break;
    case 'addc': {
      const name = $('#hname').value.trim();
      if (!name) { toast('Введите название практики'); $('#hname').focus(); break; }
      S.habits.push({ id: 'c' + Date.now().toString(36), t: name, d: '', b: '', f: $('#hfreq').value === 'weekly' ? 'weekly' : 'daily', on: today() });
      gain(0, 'Практика добавлена'); render(); break;
    }
    case 'chk': {
      const h = S.habits.find(x => x.id === d.h); if (!h) break;
      const k = hkey(h, d.k), m = S.checks[h.id] || (S.checks[h.id] = {}), on = !m[k];
      if (on) m[k] = 1; else delete m[k];
      gain(on ? 5 : -5, on ? 'Отмечено' : ''); render(); break;
    }
    case 'delh':
      if (sure !== 'h:' + d.h) { sure = 'h:' + d.h; render(); break; }
      sure = ''; S.habits = S.habits.filter(h => h.id !== d.h); delete S.checks[d.h]; gain(0, 'Практика убрана'); render(); break;
    case 'day': {
      const n = +d.n, p = S.prog[n] || (S.prog[n] = {}), on = !p.done;
      const ta = $('#daynote'); if (ta) p.note = ta.value;
      p.done = on ? Date.now() : 0;
      gain(on ? 20 : -20, on ? 'День ' + n + ' пройден' : ''); render(); break;
    }
    case 'qa': {
      const b = BY[d.b], st = QZ[b.id] || (QZ[b.id] = { ans: {} });
      st.ans[+d.q] = +d.o;
      if (Object.keys(st.ans).length === b.quiz.length) {
        const score = b.quiz.filter((q, i) => st.ans[i] === q.c).length, prev = S.quiz[b.id] ? S.quiz[b.id].best : 0;
        S.quiz[b.id] = { best: Math.max(score, prev), n: ((S.quiz[b.id] && S.quiz[b.id].n) || 0) + 1, d: today() };
        gain(Math.max(0, score - prev) * 10, 'Результат: ' + score + ' из ' + b.quiz.length);
      }
      render(); break;
    }
    case 'qreset': QZ[d.b] = { ans: {} }; render(); jump('quiz'); break;
    case 'mqs': {
      const pool = [];
      BOOKS.filter(b => d.f === 'all' || b.sph.includes(d.f)).forEach(b => b.quiz.forEach((q, i) => pool.push({ b: b.id, i })));
      MQ = { items: shuffle(pool).slice(0, 8), ans: {} }; render(); jump('mixq'); break;
    }
    case 'mqa': {
      MQ.ans[+d.q] = +d.o;
      if (Object.keys(MQ.ans).length === MQ.items.length) {
        const score = MQ.items.filter((it, i) => MQ.ans[i] === BY[it.b].quiz[it.i].c).length;
        gain(score * 3, 'Результат: ' + score + ' из ' + MQ.items.length);
      }
      render(); break;
    }
    case 'mqreset': MQ = null; render(); jump('mixq'); break;
    case 'jump': jump(d.to); break;
    case 'deck': deck = d.f; sess = null; render(); break;
    case 'deckgo': deck = d.f; sess = null; location.hash = 'cards'; break;
    case 'sstart': startSession(); render(); window.scrollTo(0, 0); break;
    case 'show': sess.show = true; render(); break;
    case 'rate': rate(+d.r); break;
    case 'send': sess = null; render(); break;
    case 'wsave': {
      const t = today(), first = !S.wheel.hist.some(x => x.d === t);
      S.wheel.cur = Object.assign({}, wd);
      if (!first) S.wheel.hist[S.wheel.hist.length - 1] = { d: t, s: Object.assign({}, wd) };
      else S.wheel.hist.push({ d: t, s: Object.assign({}, wd) });
      gain(first ? 10 : 0, 'Оценка сохранена'); render(); break;
    }
    case 'trap': {
      const v = S.trapDraft[d.t] || (S.trapDraft[d.t] = [0, 0]);
      v[+d.j] = +d.v; save(); render(); break;
    }
    case 'tshow': {
      const first = !S.traps || S.traps.d !== today();
      S.traps = { d: today(), a: JSON.parse(JSON.stringify(S.trapDraft)) }; retake = false;
      gain(first ? 15 : 0, 'Самопроверка завершена'); render(); jump('traps'); break;
    }
    case 'tretake': retake = true; render(); jump('traps'); break;
    case 'jtpl': JD.tpl = d.t; JD.f = []; JD.q0 = ''; if (curView !== 'journal') location.hash = 'journal'; else render(); break;
    case 'jf': jf = d.t; render(); break;
    case 'jsave': {
      const tpl = TPL.find(t => t.id === JD.tpl) || TPL[0];
      const labels = tpl.id === 'free' ? [JD.q0 || promptOfDay().t] : tpl.f;
      const vals = labels.map((_, i) => (JD.f[i] || '').trim());
      if (!vals.some(Boolean)) { toast('Запись пустая'); break; }
      addEntry(tpl.id, labels, vals); JD.f = []; JD.q0 = ''; gain(10, 'Запись сохранена'); render(); break;
    }
    case 'quick': {
      const v = (QUICK.v || '').trim(); if (!v) { toast('Сначала напишите ответ'); break; }
      addEntry('free', [promptOfDay().t], [v]); QUICK.v = ''; gain(10, 'Сохранено в дневник'); render(); break;
    }
    case 'jdel':
      if (sure !== 'j:' + d.id) { sure = 'j:' + d.id; render(); break; }
      sure = ''; S.journal = S.journal.filter(x => x.id !== d.id); S.jdel.push(d.id);
      if (cloud) jdoc(d.id).delete().catch(() => {});
      gain(0, 'Запись удалена'); render(); break;
    case 'mex': M.draft = EXAMPLES[+d.i]; render(); { const t = $('#mq'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } } break;
    case 'ask': { const t = $('#mq'); if (t) M.draft = t.value; ask(); break; }
    case 'mreset': M.msgs = []; M.err = ''; render(); break;
    case 'msave': {
      const i = +d.i, ans = M.msgs[i], qn = M.msgs[i - 1];
      if (ans && qn) { addEntry('mentor', ['Вопрос', 'Ответ'], [qn.show, ans.show]); gain(0, 'Совет сохранён в дневник'); }
      break;
    }
    case 'libf': libF = d.f; render(); break;
    case 'libmine': libMine = !libMine; render(); break;
    case 'copy': {
      const txt = JSON.stringify(S);
      const fallback = () => { const t = $('#imp'); if (t) { t.value = txt; t.select(); } toast('Скопируйте текст из поля ниже'); };
      try { navigator.clipboard.writeText(txt).then(() => toast('Данные скопированы'), fallback); } catch (err) { fallback(); }
      break;
    }
    case 'imp': {
      let data = null;
      try { data = JSON.parse($('#imp').value); } catch (err) { data = null; }
      if (!data || data.v !== 1 || typeof data.xp !== 'number') { sure = ''; toast('Это не похоже на копию данных приложения'); break; }
      if (sure !== 'imp') { sure = 'imp'; const v = $('#imp').value; render(); const t = $('#imp'); if (t) { t.value = v; t.closest('details').open = true; } break; }
      sure = ''; S = Object.assign(blank(), data); save();
      if (cloud) S.journal.forEach(x => jdoc(x.id).set(x).catch(() => {}));
      wd = null; toast('Прогресс восстановлен'); render(); break;
    }
  }
});
function addEntry(tpl, q, f) {
  const e = { id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: Date.now(), tpl, q, f };
  S.journal.unshift(e);
  if (cloud) jdoc(e.id).set(e).catch(() => {});
}
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.w) {
    wd[t.dataset.w] = +t.value;
    $('#o-' + t.dataset.w).textContent = t.value;
    $('#wheel').innerHTML = wheelSVG(wd, prevWheel());
  } else if (t.id === 'daynote') {
    const n = +t.dataset.day; S.prog[n] = Object.assign(S.prog[n] || {}, { note: t.value });
    clearTimeout(noteT); noteT = setTimeout(save, 700);
  } else if (t.dataset.jf !== undefined) JD.f[+t.dataset.jf] = t.value;
  else if (t.id === 'mq') M.draft = t.value;
  else if (t.id === 'quick') QUICK.v = t.value;
});
document.addEventListener('change', e => { if (e.target.id === 'mctx') M.ctx = e.target.checked; });
document.addEventListener('keydown', e => {
  if (curView !== 'cards' || !sess || sess.i >= sess.q.length) return;
  if (/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(e.target.tagName) && (e.key === ' ' || e.key === 'Enter')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (!sess.show && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); sess.show = true; render(); }
  else if (sess.show && ['1', '2', '3', '4'].includes(e.key)) rate(+e.key - 1);
});

/* ---------- запуск ---------- */
function start(hot) {
  const loc = readLocal();
  if (loc && typeof loc === 'object') S = Object.assign(blank(), loc);
  if (hot && hot.S && (hot.S.updated || 0) > (S.updated || 0)) S = Object.assign(blank(), hot.S);
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ S }));
  render();
  window.addEventListener('hashchange', render);
  initSample();
  cloudInit();
}
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
}
