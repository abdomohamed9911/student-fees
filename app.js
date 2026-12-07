'use strict';
/* تطبيق الدروس مس فاطمة — متابعة اشتراكات الطلاب الشهرية.
   كل البيانات محفوظة على الجهاز (localStorage)، لا يوجد سيرفر.
   النسخ الاحتياطي: الإعدادات ← حفظ نسخة احتياطية. */

const KEY = 'daftar.v1';
const LOCALE = 'ar-u-nu-latn';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ================= أدوات ================= */
const uid = () => (self.crypto && crypto.randomUUID)
  ? crypto.randomUUID()
  : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toLatin = v => String(v ?? '')
  .replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660)
  .replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06F0)
  .replace(/٫/g, '.').replace(/٬/g, ',');
const num = v => { const n = parseFloat(toLatin(v).replace(/,/g, '').trim()); return Number.isFinite(n) ? n : NaN; };
const norm = v => toLatin(v).toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[ً-ْـ]/g, '');
const pad = n => String(n).padStart(2, '0');
const nf = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const money = n => nf.format(n || 0) + (db.settings.currency ? ' ' + db.settings.currency : '');
const ym = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const addMonths = (m, n) => { const [y, mo] = m.split('-').map(Number); return ym(new Date(y, mo - 1 + n, 1)); };
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
const monthLabel = m => { const [y, mo] = m.split('-').map(Number); return monthFmt.format(new Date(y, mo - 1, 1)); };
const dtFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dtFmtY = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const fmtDT = iso => { const d = new Date(iso); return (d.getFullYear() === new Date().getFullYear() ? dtFmt : dtFmtY).format(d); };
const excelDT = iso => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const inputDT = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const byName = (a, b) => a.name.localeCompare(b.name, 'ar');
const val = (f, n) => (f.elements[n] ? f.elements[n].value : '').trim();

/* ================= البيانات ================= */
function emptyDb() {
  return { version: 1, students: [], groups: [], payments: [], settings: { currency: '', countryCode: '', lastBackup: null } };
}
function normalize(d) {
  const e = emptyDb();
  if (!d || typeof d !== 'object') return e;
  return {
    version: 1,
    students: Array.isArray(d.students) ? d.students : [],
    groups: Array.isArray(d.groups) ? d.groups.map(g => ({ ...g, members: Array.isArray(g.members) ? g.members : [] })) : [],
    payments: Array.isArray(d.payments) ? d.payments : [],
    settings: { ...e.settings, ...(d.settings || {}) },
  };
}
function loadDb() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (err) { console.error(err); }
  if (!raw) return emptyDb();
  try { return normalize(JSON.parse(raw)); }
  catch (err) {
    console.error(err);
    try { localStorage.setItem(KEY + '.corrupt.' + Date.now(), raw); } catch (_) { /* ignore */ }
    return emptyDb();
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (err) {
    console.error(err);
    alert('تعذر حفظ البيانات! يرجى حفظ نسخة احتياطية فوراً من الإعدادات.');
    return false;
  }
}
let db = loadDb();

const studentById = id => db.students.find(s => s.id === id);
const groupById = id => db.groups.find(g => g.id === id);
const groupsOf = sid => db.groups.filter(g => g.members.some(m => m.sid === sid));
const paymentsFor = (sid, gid, m) => db.payments
  .filter(p => p.studentId === sid && p.groupId === gid && p.month === m)
  .sort((a, b) => a.paidAt.localeCompare(b.paidAt));

// أعضاء المجموعة يظهرون في كل الشهور، ومن أُزيل منها يظهر في الشهور التي له فيها دفعات
function inRoster(sid, g, m) {
  return g.members.some(x => x.sid === sid)
    || db.payments.some(p => p.studentId === sid && p.groupId === g.id && p.month === m);
}
function rosterFor(g, m) {
  const ids = new Set(g.members.map(x => x.sid));
  for (const p of db.payments) if (p.groupId === g.id && p.month === m) ids.add(p.studentId);
  return [...ids].map(studentById).filter(Boolean).sort(byName);
}
function statusOf(sid, g, m) {
  const ps = paymentsFor(sid, g.id, m);
  const paid = ps.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  // قيمة الاشتراك تُحفظ مع أول دفعة، فتغيير سعر المجموعة لاحقاً لا يغير الشهور القديمة
  const due = ps.length && ps[0].due != null ? Number(ps[0].due) : (Number(g.fee) || 0);
  const remaining = Math.max(0, due - paid);
  const st = paid <= 0 ? 'none' : paid >= due ? 'full' : 'partial';
  return { ps, paid, due, remaining, st };
}
function groupStats(g, m) {
  const r = { total: 0, full: 0, partial: 0, none: 0, collected: 0, expected: 0, remaining: 0 };
  for (const s of rosterFor(g, m)) {
    const x = statusOf(s.id, g, m);
    r.total++; r[x.st]++; r.collected += x.paid; r.expected += x.due; r.remaining += x.remaining;
  }
  return r;
}

/* ================= أيقونات ================= */
const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  back: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  chevR: svg('<path d="M9 6l6 6-6 6"/>'),
  chevL: svg('<path d="M15 6l-6 6 6 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  minus: svg('<path d="M6 12h12"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2"/>'),
  chat: svg('<path d="M21 12a9 9 0 01-13.4 7.9L3 21l1.1-4.6A9 9 0 1121 12z"/><path d="M9 10.5c.5 2 2 3.5 4.5 4.5"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.8 3.5 6"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>'),
  chart: svg('<path d="M3 21h18M6 18v-7M11 18V5M16 18v-9M21 18v-4"/>'),
  gear: svg('<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4.3-4.3"/>'),
  download: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  upload: svg('<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>'),
  table: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>'),
  alert: svg('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>'),
};

/* ================= الحالة والتنقل ================= */
const ui = { tab: 'groups', stack: [], month: ym(), filter: 'all', q: '', sheet: null, closing: false, ignorePop: 0, persisted: null };

// زر الرجوع في أندرويد يقفل النافذة المفتوحة أو يرجع للصفحة السابقة
function go(view) {
  ui.stack.push(view);
  history.pushState({ depth: ui.stack.length }, '');
  ui.filter = 'all';
  render();
  scrollTo(0, 0);
}
window.addEventListener('popstate', () => {
  if (ui.ignorePop > 0) { ui.ignorePop--; return; }
  if (ui.sheet) { hideSheet(); return; }
  if (ui.stack.length) { ui.stack.pop(); render(); }
});
// لو الصفحة المفتوحة اتحذفت (طالب أو مجموعة)، نرجع للخلف
function cleanStack() {
  let n = 0;
  while (ui.stack.length) {
    const v = ui.stack[ui.stack.length - 1];
    if (v.type === 'group' ? groupById(v.id) : studentById(v.id)) break;
    ui.stack.pop(); n++;
  }
  if (n) { ui.ignorePop++; history.go(-n); }
}

function openSheet(kind, html) {
  const el = $('#sheet');
  el.innerHTML = '<div class="grab"></div>' + html;
  el.hidden = false;
  $('#backdrop').hidden = false;
  document.body.classList.add('locked');
  if (!ui.sheet) history.pushState({ sheet: true }, '');
  ui.sheet = kind;
  el.scrollTop = 0;
}
function closeSheet() {
  if (ui.sheet && !ui.closing) { ui.closing = true; history.back(); }
}
function hideSheet() {
  ui.sheet = null; ui.closing = false;
  const el = $('#sheet');
  el.hidden = true; el.innerHTML = '';
  $('#backdrop').hidden = true;
  document.body.classList.remove('locked');
  render();
}

let toastTimer;
// action = { label, run } → يظهر زر (مثلاً «تراجع») جنب الرسالة لمدة أطول
function toast(msg, action) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button" class="toast-btn">${esc(action.label)}</button>` : '');
  if (action) {
    t.querySelector('.toast-btn').onclick = () => {
      clearTimeout(toastTimer);
      t.classList.remove('show');
      action.run();
    };
  }
  t.classList.toggle('has-action', !!action);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), action ? 7000 : 2200);
}
// لو نافذة الدفع مفتوحة لنفس الطالب، حدّث محتواها
function refreshPaySheet() {
  const f = $('#payForm');
  if (ui.sheet === 'pay' && f) openPay(f.dataset.s, f.dataset.g);
}

/* ================= العرض ================= */
function render() {
  cleanStack();
  const v = ui.stack[ui.stack.length - 1];
  const nav = $('#nav');
  if (v) {
    nav.hidden = true;
    document.body.classList.add('no-nav');
    if (v.type === 'group') renderGroup(groupById(v.id));
    else renderStudent(studentById(v.id));
  } else {
    nav.hidden = false;
    document.body.classList.remove('no-nav');
    renderNav();
    ({ groups: renderGroups, students: renderStudents, summary: renderSummary, settings: renderSettings })[ui.tab]();
  }
}

function setHeader(title, { back = false, actions = '' } = {}) {
  $('#top').innerHTML =
    (back ? `<button class="icon-btn" data-a="back" aria-label="رجوع">${I.back}</button>` : '') +
    `<h1>${esc(title)}</h1>${actions}`;
}

function renderNav() {
  const tabs = [['groups', 'المجموعات', I.users], ['students', 'الطلاب', I.user], ['summary', 'الملخص', I.chart], ['settings', 'الإعدادات', I.gear]];
  $('#nav').innerHTML = tabs.map(([k, label, icon]) =>
    `<button data-a="tab" data-tab="${k}" class="${ui.tab === k ? 'on' : ''}">${icon}<span>${label}</span></button>`).join('');
}

function monthBar() {
  const isNow = ui.month === ym();
  return `<div class="month-bar">
    <button data-a="month" data-n="-1" aria-label="الشهر السابق">${I.chevR}</button>
    <div class="mid"><div class="label">${monthLabel(ui.month)}</div>
      ${isNow ? '<div class="meta">الشهر الحالي</div>' : '<button class="link" data-a="thisMonth">الرجوع للشهر الحالي</button>'}</div>
    <button data-a="month" data-n="1" aria-label="الشهر التالي">${I.chevL}</button>
  </div>`;
}

const fab = (action, label, id = '') => `<button class="fab" data-a="${action}" data-id="${id}">${I.plus}<span>${label}</span></button>`;

function checkBox(s, g, x) {
  return `<button class="check ${x.st}" data-a="pay" data-s="${s.id}" data-g="${g.id}" aria-label="تسجيل دفع">${x.st === 'full' ? I.check : x.st === 'partial' ? I.minus : ''}</button>`;
}
function statusText(x) {
  const last = x.ps[x.ps.length - 1];
  let h;
  if (x.st === 'full') h = `<span class="st full">دفع ${money(x.paid)} • ${fmtDT(last.paidAt)}</span>`;
  else if (x.st === 'partial') h = `<span class="st partial">دفع ${money(x.paid)} • الباقي ${money(x.remaining)}</span>`;
  else h = `<span class="st none">لم يدفع (${money(x.due)})</span>`;
  const note = [...x.ps].reverse().find(p => p.notes);
  return h + (note ? `<div class="note">${esc(note.notes)}</div>` : '');
}
function waButton(s, g, x) {
  if (x.st === 'full' || !(s.parentPhone || s.phone)) return '';
  return `<button class="icon-btn wa" data-a="wa" data-s="${s.id}" data-g="${g.id}" aria-label="تذكير على واتساب">${I.chat}</button>`;
}

function backupBanner() {
  if (!db.payments.length) return '';
  const last = db.settings.lastBackup ? new Date(db.settings.lastBackup) : null;
  const days = last ? Math.floor((Date.now() - last) / 864e5) : null;
  if (last && days < 7) return '';
  return `<div class="banner">${I.alert}<div class="grow">${last ? `آخر نسخة احتياطية منذ ${days} يوم` : 'لم يتم حفظ نسخة احتياطية بعد'}</div>
    <button class="btn primary" data-a="backup">حفظ الآن</button></div>`;
}

/* ---------- المجموعات ---------- */
function renderGroups() {
  setHeader('تطبيق الدروس مس فاطمة');
  let h = backupBanner() + monthBar();
  if (!db.groups.length) {
    h += `<div class="empty"><b>لا توجد مجموعات بعد</b>ابدأ بإضافة أول مجموعة من زر «مجموعة جديدة»</div>`;
  } else {
    h += '<div class="list">' + db.groups.map(g => {
      const s = groupStats(g, ui.month);
      const pf = s.total ? s.full / s.total * 100 : 0;
      const pp = s.total ? s.partial / s.total * 100 : 0;
      return `<div class="card group-card" role="button" tabindex="0" data-a="openGroup" data-id="${g.id}">
        <div class="row"><h3>${esc(g.name)}</h3><span class="badge">${s.full}/${s.total} دفعوا</span></div>
        <div class="meta">${money(g.fee)} شهرياً${g.schedule ? ' • ' + esc(g.schedule) : ''}</div>
        <div class="progress"><i class="p-full" style="width:${pf}%"></i><i class="p-part" style="width:${pp}%"></i></div>
        <div class="row2"><span>المحصّل: <b>${money(s.collected)}</b></span>${s.remaining ? `<span class="bad-t">الباقي: ${money(s.remaining)}</span>` : ''}</div>
      </div>`;
    }).join('') + '</div>';
  }
  h += fab('newGroup', 'مجموعة جديدة');
  $('#main').innerHTML = h;
}

function renderGroup(g) {
  setHeader(g.name, { back: true, actions: `<button class="icon-btn" data-a="editGroup" data-id="${g.id}" aria-label="تعديل المجموعة">${I.edit}</button>` });
  const rows = rosterFor(g, ui.month).map(s => ({ s, x: statusOf(s.id, g, ui.month) }));
  const c = { all: rows.length, none: 0, partial: 0, full: 0 };
  let collected = 0, remaining = 0;
  rows.forEach(({ x }) => { c[x.st]++; collected += x.paid; remaining += x.remaining; });

  let h = monthBar();
  h += `<div class="stats">
    <div class="stat ok"><b>${c.full}</b><span>دفع كامل</span></div>
    <div class="stat warn"><b>${c.partial}</b><span>دفع جزئي</span></div>
    <div class="stat bad"><b>${c.none}</b><span>لم يدفع</span></div></div>`;
  h += `<div class="sumline"><span>المحصّل: <b>${money(collected)}</b></span><span>الباقي: <b>${money(remaining)}</b></span></div>`;
  if (!rows.length) {
    h += `<div class="empty"><b>لا يوجد طلاب في هذه المجموعة</b>أضف الطلاب من زر «إضافة طلاب»</div>`;
  } else {
    const filters = [['all', 'الكل'], ['none', 'لم يدفع'], ['partial', 'جزئي'], ['full', 'دفع']];
    h += '<div class="chips">' + filters.map(([k, l]) =>
      `<button class="chip ${ui.filter === k ? 'on' : ''}" data-a="filter" data-f="${k}">${l} (${c[k]})</button>`).join('') + '</div>';
    const shown = ui.filter === 'all' ? rows : rows.filter(r => r.x.st === ui.filter);
    h += shown.length
      ? '<div class="list tight">' + shown.map(({ s, x }) => `<div class="srow">
          ${checkBox(s, g, x)}
          <div class="info" data-a="openStudent" data-id="${s.id}"><div class="name">${esc(s.name)}</div>${statusText(x)}</div>
          ${waButton(s, g, x)}
        </div>`).join('') + '</div>'
      : '<div class="empty small">لا يوجد طلاب هنا</div>';
  }
  h += fab('addMembers', 'إضافة طلاب', g.id);
  $('#main').innerHTML = h;
}

/* ---------- الطلاب ---------- */
function renderStudents() {
  setHeader('الطلاب');
  const list = [...db.students].sort(byName);
  const now = ym();
  let h = `<div class="search">${I.search}<input class="in" id="studentSearch" type="search" placeholder="بحث بالاسم أو رقم التليفون" value="${esc(ui.q)}" autocomplete="off"></div>`;
  if (!list.length) {
    h += `<div class="empty"><b>لا يوجد طلاب بعد</b>يمكن إضافة الطلاب من هنا أو من داخل كل مجموعة</div>`;
  } else {
    h += `<div class="meta mb">${list.length} طالب</div><div class="list tight" id="studentList">` + list.map(s => {
      const gs = groupsOf(s.id);
      const owe = gs.reduce((sum, g) => sum + (inRoster(s.id, g, now) ? statusOf(s.id, g, now).remaining : 0), 0);
      return `<div class="srow" data-a="openStudent" data-id="${s.id}" data-k="${esc(norm([s.name, s.phone, s.parentPhone].join(' ')))}">
        <div class="avatar">${esc(s.name.trim().charAt(0))}</div>
        <div class="info"><div class="name">${esc(s.name)}</div>
          <div>${gs.length ? gs.map(g => `<span class="tag">${esc(g.name)}</span>`).join('') : '<span class="meta">بدون مجموعة</span>'}</div></div>
        ${owe ? `<span class="owe">${money(owe)}</span>` : ''}
      </div>`;
    }).join('') + '</div>';
  }
  h += fab('newStudent', 'طالب جديد');
  $('#main').innerHTML = h;
  if (ui.q) filterRows('#studentList .srow', ui.q);
}

function filterRows(sel, q) {
  const nq = norm(q.trim());
  $$(sel).forEach(el => { el.hidden = !!nq && !el.dataset.k.includes(nq); });
}

function renderStudent(s) {
  setHeader(s.name, { back: true, actions: `<button class="icon-btn" data-a="editStudent" data-id="${s.id}" aria-label="تعديل">${I.edit}</button>` });
  const contact = (label, p) => p ? `<div class="crow"><div class="grow"><div class="meta">${label}</div><span class="ph" dir="ltr">${esc(p)}</span></div>
      <a class="icon-btn soft" href="tel:${esc(toLatin(p).replace(/[^\d+]/g, ''))}" aria-label="اتصال">${I.phone}</a>
      <button class="icon-btn soft wa" data-a="waRaw" data-p="${esc(p)}" aria-label="واتساب">${I.chat}</button></div>` : '';
  let h = '<div class="card">' +
    (contact('رقم الطالب', s.phone) + contact('رقم ولي الأمر', s.parentPhone) || '<div class="meta">لا توجد أرقام مسجلة</div>') +
    (s.notes ? `<div class="note" style="white-space:normal;margin-top:6px">${esc(s.notes)}</div>` : '') + '</div>';

  h += '<div class="mt"></div>' + monthBar();
  const gs = groupsOf(s.id).filter(g => inRoster(s.id, g, ui.month));
  // مجموعات قديمة اتشال منها الطالب لكن له دفعات في الشهر ده
  db.groups.forEach(g => { if (!gs.includes(g) && inRoster(s.id, g, ui.month)) gs.push(g); });
  h += gs.length
    ? '<div class="list tight">' + gs.sort(byName).map(g => {
        const x = statusOf(s.id, g, ui.month);
        return `<div class="srow">${checkBox(s, g, x)}
          <div class="info" data-a="openGroup" data-id="${g.id}"><div class="name">${esc(g.name)}</div>${statusText(x)}</div>
          ${waButton(s, g, x)}</div>`;
      }).join('') + '</div>'
    : '<div class="empty small">غير مسجل في أي مجموعة في هذا الشهر</div>';

  const ps = db.payments.filter(p => p.studentId === s.id)
    .sort((a, b) => b.month.localeCompare(a.month) || b.paidAt.localeCompare(a.paidAt));
  const total = ps.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  h += `<h2 class="sec">سجل المدفوعات${ps.length ? ` — الإجمالي ${money(total)}` : ''}</h2>`;
  if (!ps.length) {
    h += '<div class="empty small">لا توجد مدفوعات مسجلة</div>';
  } else {
    const months = [...new Set(ps.map(p => p.month))];
    h += '<div class="list tight">' + months.map(m => `<div class="card hist"><div class="hm">${monthLabel(m)}</div>` +
      ps.filter(p => p.month === m).map(p => {
        const g = groupById(p.groupId);
        return `<div class="pitem"><div class="grow"><b>${money(p.amount)}</b> <span class="meta">• ${esc(g ? g.name : 'مجموعة محذوفة')} • ${fmtDT(p.paidAt)}</span>
          ${p.notes ? `<div class="note" style="white-space:normal">${esc(p.notes)}</div>` : ''}</div>
          <button class="icon-btn" data-a="editPay" data-id="${p.id}" aria-label="تعديل شهر الدفعة">${I.edit}</button>
          <button class="icon-btn danger" data-a="delPay" data-id="${p.id}" aria-label="حذف الدفعة">${I.trash}</button></div>`;
      }).join('') + '</div>').join('') + '</div>';
  }
  $('#main').innerHTML = h;
}

/* ---------- الملخص ---------- */
function renderSummary() {
  setHeader('ملخص الشهر');
  const m = ui.month;
  const tot = { expected: 0, collected: 0, remaining: 0, total: 0, full: 0 };
  const owing = [];
  const groupRows = db.groups.map(g => {
    const st = { total: 0, full: 0, collected: 0, expected: 0 };
    for (const s of rosterFor(g, m)) {
      const x = statusOf(s.id, g, m);
      st.total++; if (x.st === 'full') st.full++;
      st.collected += x.paid; st.expected += x.due;
      tot.expected += x.due; tot.collected += x.paid; tot.remaining += x.remaining;
      tot.total++; if (x.st === 'full') tot.full++;
      if (x.st !== 'full') owing.push({ s, g, x });
    }
    return `<div class="srow" data-a="openGroup" data-id="${g.id}"><div class="info"><div class="name">${esc(g.name)}</div>
      <span class="meta">${st.full}/${st.total} دفعوا</span></div>
      <div style="text-align:left"><b>${money(st.collected)}</b><div class="meta">من ${money(st.expected)}</div></div></div>`;
  });
  const pct = tot.expected ? Math.round(tot.collected / tot.expected * 100) : 0;

  let h = monthBar();
  h += `<div class="stats">
    <div class="stat money"><b>${money(tot.expected)}</b><span>المتوقع</span></div>
    <div class="stat money ok"><b>${money(tot.collected)}</b><span>المحصّل</span></div>
    <div class="stat money bad"><b>${money(tot.remaining)}</b><span>الباقي</span></div></div>`;
  h += `<div class="progress"><i class="p-full" style="width:${Math.min(pct, 100)}%"></i></div>
    <div class="meta mb">تم تحصيل ${pct}% • ${tot.full} من ${tot.total} اشتراك مدفوع بالكامل</div>`;

  if (!db.groups.length) h += '<div class="empty"><b>لا توجد بيانات بعد</b>أضف المجموعات والطلاب أولاً</div>';
  else {
    h += '<h2 class="sec">المجموعات</h2><div class="list tight">' + groupRows.join('') + '</div>';
    h += `<h2 class="sec">لم يكملوا الدفع (${owing.length})</h2>`;
    h += owing.length
      ? '<div class="list tight">' + owing.sort((a, b) => byName(a.s, b.s)).map(({ s, g, x }) => `<div class="srow">${checkBox(s, g, x)}
          <div class="info" data-a="openStudent" data-id="${s.id}"><div class="name">${esc(s.name)} <span class="meta">• ${esc(g.name)}</span></div>${statusText(x)}</div>
          ${waButton(s, g, x)}</div>`).join('') + '</div>'
      : '<div class="empty small">الكل دفع ✓</div>';
    h += `<button class="btn ghost block mt" data-a="exportMonth">${I.table} تصدير تقرير الشهر (Excel)</button>`;
  }
  $('#main').innerHTML = h;
}

/* ---------- الإعدادات ---------- */
function renderSettings() {
  setHeader('الإعدادات');
  const st = db.settings;
  const persist = ui.persisted === true ? 'محمي من المسح التلقائي ✓'
    : ui.persisted === false ? 'غير محمي — تثبيت التطبيق على الشاشة الرئيسية يساعد على حمايته' : '—';
  $('#main').innerHTML = `
    <h2 class="sec">النسخ الاحتياطي</h2>
    <div class="card">
      <p class="meta" style="margin-top:0">كل البيانات محفوظة على هذا الموبايل فقط. يُنصح بحفظ نسخة احتياطية كل أسبوع وإرسالها على واتساب أو Google Drive حتى لا تضيع البيانات لو ضاع الموبايل أو تم مسح بيانات المتصفح.</p>
      <div class="mb">آخر نسخة: <b>${st.lastBackup ? fmtDT(st.lastBackup) : 'لم يتم حفظ نسخة بعد'}</b></div>
      <button class="btn primary block" data-a="backup">${I.download} حفظ نسخة احتياطية</button>
      <button class="btn ghost block" data-a="restore">${I.upload} استرجاع نسخة احتياطية</button>
    </div>

    <h2 class="sec">تصدير Excel</h2>
    <div class="card">
      <button class="btn ghost block" data-a="exportAll">${I.table} كل المدفوعات</button>
      <button class="btn ghost block" data-a="exportMonth">${I.table} تقرير شهر ${monthLabel(ui.month)}</button>
    </div>

    <h2 class="sec">إعدادات عامة</h2>
    <form class="card" id="settingsForm">
      <label class="f" for="sCur" style="margin-top:0">العملة (تظهر بجانب المبالغ)</label>
      <input class="in" id="sCur" name="currency" value="${esc(st.currency)}" placeholder="مثلاً: جنيه، ريال، دينار">
      <label class="f" for="sCC">كود الدولة (لرسائل واتساب)</label>
      <input class="in" id="sCC" name="cc" inputmode="numeric" dir="ltr" value="${esc(st.countryCode)}" placeholder="مثلاً: 20 لمصر، 966 للسعودية">
      <button class="btn primary block mt" type="submit">حفظ الإعدادات</button>
    </form>

    <h2 class="sec">معلومات</h2>
    <div class="card meta">
      الطلاب: <b>${db.students.length}</b> • المجموعات: <b>${db.groups.length}</b> • الدفعات: <b>${db.payments.length}</b><br>
      التخزين: ${persist}
    </div>
    <button class="btn danger block mt" data-a="wipe">${I.trash} مسح كل البيانات</button>`;
}

/* ================= النوافذ والنماذج ================= */
function openPay(sid, gid) {
  const s = studentById(sid), g = groupById(gid);
  if (!s || !g) return;
  const x = statusOf(sid, g, ui.month);
  const list = x.ps.map(p => `<div class="pitem"><div class="grow"><b>${money(p.amount)}</b> <span class="meta">• ${fmtDT(p.paidAt)}</span>
      ${p.notes ? `<div class="note" style="white-space:normal">${esc(p.notes)}</div>` : ''}</div>
      <button class="icon-btn" type="button" data-a="editPay" data-id="${p.id}" aria-label="تعديل شهر الدفعة">${I.edit}</button>
      <button class="icon-btn danger" type="button" data-a="delPay" data-id="${p.id}" aria-label="حذف الدفعة">${I.trash}</button></div>`).join('');
  openSheet('pay', `
    <h2>${esc(s.name)}</h2>
    <div class="meta">${esc(g.name)} • ${monthLabel(ui.month)}</div>
    <div class="paybox">
      <div><span>الاشتراك</span><b>${money(x.due)}</b></div>
      <div><span>المدفوع</span><b class="ok-t">${money(x.paid)}</b></div>
      <div><span>الباقي</span><b class="${x.remaining ? 'bad-t' : 'ok-t'}">${money(x.remaining)}</b></div>
    </div>
    ${x.ps.length ? `<h3 class="sec">الدفعات المسجلة</h3><div class="plist">${list}</div>` : ''}
    <form id="payForm" data-s="${sid}" data-g="${gid}" autocomplete="off">
      <h3 class="sec">${x.ps.length ? 'تسجيل دفعة إضافية' : 'تسجيل الدفع'}</h3>
      <label class="f" for="pAmount">المبلغ المدفوع</label>
      <input class="in big" id="pAmount" name="amount" inputmode="decimal" value="${x.remaining || ''}">
      <label class="f" for="pNotes">ملاحظات</label>
      <textarea class="in" id="pNotes" name="notes" placeholder="مثلاً: سيكمل الباقي الأسبوع القادم"></textarea>
      <label class="f" for="pAt">تاريخ ووقت الدفع (يتسجل تلقائياً)</label>
      <input class="in" type="datetime-local" id="pAt" name="at" value="${inputDT()}">
      <div class="actions"><button class="btn primary" type="submit">${I.check} حفظ</button>
        <button class="btn ghost" type="button" data-a="close">إلغاء</button></div>
    </form>`);
}
function savePay(f) {
  const g = groupById(f.dataset.g);
  if (!g) return;
  const amount = num(val(f, 'amount'));
  if (!(amount > 0)) { toast('المبلغ غير صحيح'); f.elements.amount.focus(); return; }
  const x = statusOf(f.dataset.s, g, ui.month);
  let at = f.elements.at.value ? new Date(f.elements.at.value) : new Date();
  if (isNaN(at)) at = new Date();
  const p = {
    id: uid(), studentId: f.dataset.s, groupId: g.id, month: ui.month,
    amount, due: x.due, paidAt: at.toISOString(), notes: val(f, 'notes'),
  };
  db.payments.push(p);
  if (!save()) return;
  const s = studentById(p.studentId);
  const msg = amount >= x.remaining ? `تم تسجيل دفع ${s ? s.name : ''} ✓` : `دفع جزئي • الباقي ${money(x.remaining - amount)}`;
  toast(msg, { label: 'تراجع', run: () => undoPay(p.id) });
  closeSheet();
}
// تراجع عن دفعة اتسجلت بالغلط
function undoPay(id) {
  const n = db.payments.length;
  db.payments = db.payments.filter(x => x.id !== id);
  if (db.payments.length === n) return;
  save();
  render();
  refreshPaySheet();
  toast('تم إلغاء الدفعة');
}
// نقل دفعة اتسجلت على شهر غلط إلى الشهر الصحيح
function openEditPay(id) {
  const p = db.payments.find(x => x.id === id);
  if (!p) return;
  const s = studentById(p.studentId), g = groupById(p.groupId);
  const months = Array.from({ length: 37 }, (_, i) => addMonths(p.month, i - 24));
  openSheet('editPay', `
    <h2>تعديل شهر الدفعة</h2>
    <div class="meta">${esc(s ? s.name : '')} • ${esc(g ? g.name : '')} • ${money(p.amount)} • ${fmtDT(p.paidAt)}</div>
    <form id="editPayForm" data-id="${p.id}">
      <label class="f" for="eMonth">الدفعة عن شهر</label>
      <select class="in" id="eMonth" name="month">${months.map(m =>
        `<option value="${m}" ${m === p.month ? 'selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
      <div class="actions"><button class="btn primary" type="submit">${I.check} حفظ</button>
        <button class="btn ghost" type="button" data-a="close">إلغاء</button></div>
    </form>`);
}
function saveEditPay(f) {
  const p = db.payments.find(x => x.id === f.dataset.id);
  const month = val(f, 'month');
  if (!p || !month || month === p.month) { closeSheet(); return; }
  const old = { month: p.month, due: p.due };
  const g = groupById(p.groupId);
  // لو الشهر الجديد فيه دفعات، نستخدم نفس قيمة الاشتراك المحفوظة معها
  const target = g && statusOf(p.studentId, g, month);
  if (target && target.ps.length) p.due = target.due;
  p.month = month;
  if (!save()) return;
  toast(`تم نقل الدفعة إلى ${monthLabel(month)} ✓`, {
    label: 'تراجع',
    run: () => {
      const cur = db.payments.find(x => x.id === p.id);
      if (!cur) return;
      Object.assign(cur, old);
      save(); render(); refreshPaySheet();
      toast('تم التراجع ✓');
    },
  });
  closeSheet();
}
function delPay(id) {
  const p = db.payments.find(x => x.id === id);
  if (!p) return;
  if (!confirm(`حذف دفعة ${money(p.amount)} (${fmtDT(p.paidAt)})؟`)) return;
  db.payments = db.payments.filter(x => x.id !== id);
  save();
  toast('تم حذف الدفعة', {
    label: 'تراجع',
    run: () => {
      if (!db.payments.some(x => x.id === p.id)) db.payments.push(p);
      save(); render(); refreshPaySheet();
      toast('تم استرجاع الدفعة ✓');
    },
  });
  refreshPaySheet();
  render();
}

function openGroupForm(id) {
  const g = id ? groupById(id) : null;
  openSheet('group', `
    <h2>${g ? 'تعديل المجموعة' : 'مجموعة جديدة'}</h2>
    <form id="groupForm" data-id="${g ? g.id : ''}" autocomplete="off">
      <label class="f" for="gName">اسم المجموعة</label>
      <input class="in" id="gName" name="nm" value="${esc(g && g.name)}" placeholder="مثلاً: الصف الثالث - مجموعة السبت">
      <label class="f" for="gFee">الاشتراك الشهري</label>
      <input class="in" id="gFee" name="fee" inputmode="decimal" value="${g ? g.fee : ''}" placeholder="0">
      <label class="f" for="gSched">المواعيد (اختياري)</label>
      <input class="in" id="gSched" name="sched" value="${esc(g && g.schedule)}" placeholder="مثلاً: السبت والثلاثاء 4 م">
      <label class="f" for="gNotes">ملاحظات</label>
      <textarea class="in" id="gNotes" name="notes">${esc(g && g.notes)}</textarea>
      <div class="actions"><button class="btn primary" type="submit">حفظ</button>
        <button class="btn ghost" type="button" data-a="close">إلغاء</button></div>
      ${g ? `<button class="btn danger block mt" type="button" data-a="delGroup" data-id="${g.id}">${I.trash} حذف المجموعة</button>` : ''}
    </form>`);
}
function saveGroup(f) {
  const name = val(f, 'nm'), fee = num(val(f, 'fee'));
  if (!name) { toast('اسم المجموعة مطلوب'); return; }
  if (!(fee >= 0)) { toast('قيمة الاشتراك غير صحيحة'); return; }
  const data = { name, fee, schedule: val(f, 'sched'), notes: val(f, 'notes') };
  const g = f.dataset.id && groupById(f.dataset.id);
  if (g) Object.assign(g, data);
  else db.groups.push({ id: uid(), ...data, members: [], createdAt: new Date().toISOString() });
  if (save()) { toast('تم الحفظ ✓'); closeSheet(); }
}
function delGroup(id) {
  const g = groupById(id);
  if (!g) return;
  const n = db.payments.filter(p => p.groupId === id).length;
  if (!confirm(`حذف مجموعة «${g.name}»؟${n ? `\nسيتم حذف ${n} دفعة مسجلة لها.` : ''}\nالطلاب لن يُحذفوا.`)) return;
  db.groups = db.groups.filter(x => x.id !== id);
  db.payments = db.payments.filter(p => p.groupId !== id);
  save();
  toast('تم حذف المجموعة');
  closeSheet();
}

function openAddMembers(gid) {
  const g = groupById(gid);
  if (!g) return;
  const inGroup = new Set(g.members.map(m => m.sid));
  const others = db.students.filter(s => !inGroup.has(s.id)).sort(byName);
  openSheet('members', `
    <h2>إضافة طلاب</h2>
    <div class="meta">${esc(g.name)}</div>
    <form id="quickAdd" data-g="${gid}" autocomplete="off">
      <label class="f" for="qaName">طالب جديد</label>
      <div class="row-in"><input class="in" id="qaName" name="nm" placeholder="اسم الطالب" enterkeyhint="send">
        <button class="btn primary" type="submit">${I.plus} إضافة</button></div>
      <div class="added" id="qaLog"></div>
    </form>
    ${others.length ? `<h3 class="sec">أو من الطلاب المسجلين</h3>
      <div class="search">${I.search}<input class="in" id="pickSearch" type="search" placeholder="بحث..." autocomplete="off"></div>
      <form id="pickForm" data-g="${gid}">
        ${others.map(s => `<label class="pick" data-k="${esc(norm(s.name))}"><input type="checkbox" name="sid" value="${s.id}"><span>${esc(s.name)}</span>
          <span class="meta">${groupsOf(s.id).map(x => esc(x.name)).join('، ')}</span></label>`).join('')}
        <div class="actions sticky"><button class="btn primary" type="submit">إضافة المحددين</button>
          <button class="btn ghost" type="button" data-a="close">تم</button></div>
      </form>` : `<div class="actions"><button class="btn ghost" type="button" data-a="close">تم</button></div>`}`);
}
function quickAdd(f) {
  const input = f.elements.nm;
  const name = input.value.trim().replace(/\s+/g, ' ');
  if (!name) return;
  const g = groupById(f.dataset.g);
  let s = db.students.find(x => norm(x.name) === norm(name));
  let msg;
  if (s && g.members.some(m => m.sid === s.id)) msg = `«${s.name}» موجود بالفعل في المجموعة`;
  else {
    if (s) msg = `✓ «${s.name}» كان مسجلاً — تمت إضافته للمجموعة`;
    else {
      s = { id: uid(), name, phone: '', parentPhone: '', notes: '', createdAt: new Date().toISOString() };
      db.students.push(s);
      msg = `✓ تمت إضافة «${name}»`;
    }
    g.members.push({ sid: s.id, since: ui.month });
    save();
    const row = $(`#pickForm input[value="${s.id}"]`);
    if (row) row.closest('.pick').remove();
    render();
  }
  $('#qaLog').textContent = msg;
  input.value = '';
  input.focus();
}
function pickAdd(f) {
  const g = groupById(f.dataset.g);
  const ids = $$('input[name=sid]:checked', f).map(i => i.value);
  if (!ids.length) { toast('لم يتم اختيار أي طالب'); return; }
  ids.forEach(id => { if (!g.members.some(m => m.sid === id)) g.members.push({ sid: id, since: ui.month }); });
  if (save()) { toast(`تمت إضافة ${ids.length} طالب ✓`); closeSheet(); }
}

function openStudentForm(id) {
  const s = id ? studentById(id) : null;
  const top = ui.stack[ui.stack.length - 1];
  const mine = new Set(s ? groupsOf(s.id).map(g => g.id) : (top && top.type === 'group' ? [top.id] : []));
  openSheet('student', `
    <h2>${s ? 'تعديل بيانات الطالب' : 'طالب جديد'}</h2>
    <form id="studentForm" data-id="${s ? s.id : ''}" autocomplete="off">
      <label class="f" for="sName">الاسم</label>
      <input class="in" id="sName" name="nm" value="${esc(s && s.name)}">
      <label class="f" for="sPhone">رقم الطالب</label>
      <input class="in" id="sPhone" name="phone" type="tel" dir="ltr" value="${esc(s && s.phone)}">
      <label class="f" for="sPPhone">رقم ولي الأمر</label>
      <input class="in" id="sPPhone" name="pphone" type="tel" dir="ltr" value="${esc(s && s.parentPhone)}">
      ${db.groups.length ? `<label class="f">المجموعات</label><div class="checks">${[...db.groups].sort(byName).map(g =>
        `<label class="pick"><input type="checkbox" name="gid" value="${g.id}" ${mine.has(g.id) ? 'checked' : ''}><span>${esc(g.name)}</span></label>`).join('')}</div>` : ''}
      <label class="f" for="sNotes">ملاحظات</label>
      <textarea class="in" id="sNotes" name="notes">${esc(s && s.notes)}</textarea>
      <div class="actions"><button class="btn primary" type="submit">حفظ</button>
        <button class="btn ghost" type="button" data-a="close">إلغاء</button></div>
      ${s ? `<button class="btn danger block mt" type="button" data-a="delStudent" data-id="${s.id}">${I.trash} حذف الطالب</button>` : ''}
    </form>`);
}
function saveStudent(f) {
  const name = val(f, 'nm').replace(/\s+/g, ' ');
  if (!name) { toast('الاسم مطلوب'); return; }
  const data = { name, phone: toLatin(val(f, 'phone')), parentPhone: toLatin(val(f, 'pphone')), notes: val(f, 'notes') };
  let s = f.dataset.id && studentById(f.dataset.id);
  if (s) Object.assign(s, data);
  else { s = { id: uid(), createdAt: new Date().toISOString(), ...data }; db.students.push(s); }
  const chosen = new Set($$('input[name=gid]:checked', f).map(i => i.value));
  for (const g of db.groups) {
    const has = g.members.some(m => m.sid === s.id);
    if (chosen.has(g.id) && !has) g.members.push({ sid: s.id, since: ui.month });
    if (!chosen.has(g.id) && has) g.members = g.members.filter(m => m.sid !== s.id);
  }
  if (save()) { toast('تم الحفظ ✓'); closeSheet(); }
}
function delStudent(id) {
  const s = studentById(id);
  if (!s) return;
  const n = db.payments.filter(p => p.studentId === id).length;
  if (!confirm(`حذف «${s.name}» نهائياً؟${n ? `\nسيتم حذف ${n} دفعة مسجلة له.` : ''}`)) return;
  db.students = db.students.filter(x => x.id !== id);
  db.groups.forEach(g => { g.members = g.members.filter(m => m.sid !== id); });
  db.payments = db.payments.filter(p => p.studentId !== id);
  save();
  toast('تم حذف الطالب');
  closeSheet();
}

function saveSettings(f) {
  db.settings.currency = val(f, 'currency');
  db.settings.countryCode = toLatin(val(f, 'cc')).replace(/\D/g, '');
  save();
  toast('تم الحفظ ✓');
  render();
}

/* ================= واتساب ================= */
function waLink(phone, text) {
  let p = toLatin(phone).replace(/[^\d+]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  else if (p.startsWith('00')) p = p.slice(2);
  else if (p.startsWith('0') && db.settings.countryCode) p = db.settings.countryCode + p.slice(1);
  return `https://wa.me/${p}${text ? '?text=' + encodeURIComponent(text) : ''}`;
}
function openWa(phone, text) {
  const p = toLatin(phone).replace(/[^\d+]/g, '');
  if (/^0[1-9]/.test(p) && !db.settings.countryCode) {
    toast('يرجى كتابة كود الدولة في الإعدادات أولاً');
    return;
  }
  window.open(waLink(phone, text), '_blank');
}
function reminderText(s, g, x) {
  const amount = x.st === 'partial' ? `المتبقي: ${money(x.remaining)}` : `قيمة الاشتراك: ${money(x.due)}`;
  return `السلام عليكم ورحمة الله وبركاته\nنود تذكيركم بسداد اشتراك شهر ${monthLabel(ui.month)} للطالب/ة ${s.name} (${g.name}).\n${amount}\nوشكراً لكم 🌷`;
}

/* ================= نسخ احتياطي وتصدير ================= */
async function shareOrDownload(blob, filename, alt) {
  const tryShare = async (b, n) => {
    const file = new File([b], n, { type: b.type });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) return null;
    try { await navigator.share({ files: [file], title: n }); return true; }
    catch (err) { return err.name === 'AbortError' ? false : null; }
  };
  let r = await tryShare(blob, filename);
  if (r === null && alt) r = await tryShare(alt.blob, alt.name);
  if (r !== null) return r;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  return true;
}
async function backup() {
  const data = JSON.stringify({ app: 'daftar', exportedAt: new Date().toISOString(), ...db });
  const base = `daftar-backup-${new Date().toISOString().slice(0, 10)}`;
  const ok = await shareOrDownload(new Blob([data], { type: 'application/json' }), base + '.json',
    { blob: new Blob([data], { type: 'text/plain' }), name: base + '.txt' });
  if (ok) {
    db.settings.lastBackup = new Date().toISOString();
    save();
    render();
    toast('تم حفظ النسخة الاحتياطية ✓');
  }
}
function restore(file) {
  const reader = new FileReader();
  reader.onload = () => {
    let d;
    try {
      d = JSON.parse(reader.result);
      if (!d || !Array.isArray(d.students) || !Array.isArray(d.groups)) throw new Error('invalid');
    } catch (_) { alert('الملف غير صالح أو تالف'); return; }
    const nd = normalize(d);
    if (!confirm(`استرجاع هذه النسخة؟\nفيها ${nd.students.length} طالب و${nd.groups.length} مجموعة و${nd.payments.length} دفعة.\nسيتم استبدال البيانات الحالية بالكامل.`)) return;
    try { localStorage.setItem(KEY + '.before-restore', JSON.stringify(db)); } catch (_) { /* ignore */ }
    db = nd;
    save();
    render();
    toast('تم الاسترجاع ✓');
  };
  reader.readAsText(file);
}
const csv = rows => '﻿' + rows.map(r => r.map(c => {
  const s = String(c ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}).join(',')).join('\r\n');
function exportAll() {
  if (!db.payments.length) { toast('لا توجد مدفوعات بعد'); return; }
  const rows = [['الشهر', 'الطالب', 'المجموعة', 'الاشتراك', 'المبلغ المدفوع', 'تاريخ ووقت الدفع', 'ملاحظات']];
  [...db.payments].sort((a, b) => a.month.localeCompare(b.month) || a.paidAt.localeCompare(b.paidAt)).forEach(p => {
    const s = studentById(p.studentId), g = groupById(p.groupId);
    rows.push([p.month, s ? s.name : '', g ? g.name : '', p.due, p.amount, excelDT(p.paidAt), p.notes]);
  });
  shareOrDownload(new Blob([csv(rows)], { type: 'text/csv' }), `payments-${ym()}.csv`);
}
function exportMonth() {
  const m = ui.month;
  const label = { full: 'دفع كامل', partial: 'دفع جزئي', none: 'لم يدفع' };
  const rows = [['المجموعة', 'الطالب', 'الاشتراك', 'المدفوع', 'الباقي', 'الحالة', 'آخر دفع', 'ملاحظات']];
  for (const g of db.groups) for (const s of rosterFor(g, m)) {
    const x = statusOf(s.id, g, m);
    const last = x.ps[x.ps.length - 1];
    rows.push([g.name, s.name, x.due, x.paid, x.remaining, label[x.st], last ? excelDT(last.paidAt) : '', x.ps.map(p => p.notes).filter(Boolean).join(' | ')]);
  }
  if (rows.length === 1) { toast('لا توجد بيانات لهذا الشهر'); return; }
  shareOrDownload(new Blob([csv(rows)], { type: 'text/csv' }), `report-${m}.csv`);
}
function wipe() {
  if (!confirm('مسح كل البيانات (الطلاب والمجموعات والمدفوعات)؟')) return;
  if (!confirm('تأكيد أخير: لا يمكن التراجع. هل تم حفظ نسخة احتياطية؟')) return;
  try { localStorage.setItem(KEY + '.before-wipe', JSON.stringify(db)); } catch (_) { /* ignore */ }
  db = { ...emptyDb(), settings: { ...db.settings, lastBackup: null } };
  save();
  render();
  toast('تم مسح البيانات');
}

/* ================= الأحداث ================= */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-a]');
  if (!t) return;
  const id = t.dataset.id;
  switch (t.dataset.a) {
    case 'back': history.back(); break;
    case 'tab': ui.tab = t.dataset.tab; render(); scrollTo(0, 0); break;
    case 'month': ui.month = addMonths(ui.month, Number(t.dataset.n)); render(); break;
    case 'thisMonth': ui.month = ym(); render(); break;
    case 'filter': ui.filter = t.dataset.f; render(); break;
    case 'openGroup': go({ type: 'group', id }); break;
    case 'openStudent': go({ type: 'student', id }); break;
    case 'newGroup': openGroupForm(); break;
    case 'editGroup': openGroupForm(id); break;
    case 'delGroup': delGroup(id); break;
    case 'addMembers': openAddMembers(id); break;
    case 'newStudent': openStudentForm(); break;
    case 'editStudent': openStudentForm(id); break;
    case 'delStudent': delStudent(id); break;
    case 'pay': openPay(t.dataset.s, t.dataset.g); break;
    case 'editPay': openEditPay(id); break;
    case 'delPay': delPay(id); break;
    case 'wa': {
      const s = studentById(t.dataset.s), g = groupById(t.dataset.g);
      if (s && g) openWa(s.parentPhone || s.phone, reminderText(s, g, statusOf(s.id, g, ui.month)));
      break;
    }
    case 'waRaw': openWa(t.dataset.p, ''); break;
    case 'close': closeSheet(); break;
    case 'backup': backup(); break;
    case 'restore': $('#importFile').click(); break;
    case 'exportAll': exportAll(); break;
    case 'exportMonth': exportMonth(); break;
    case 'wipe': wipe(); break;
  }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.group-card')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (ui.closing) return;
  const f = e.target;
  ({ payForm: savePay, editPayForm: saveEditPay, groupForm: saveGroup, studentForm: saveStudent, quickAdd, pickForm: pickAdd, settingsForm: saveSettings })[f.id]?.(f);
});
document.addEventListener('input', e => {
  if (e.target.id === 'studentSearch') { ui.q = e.target.value; filterRows('#studentList .srow', ui.q); }
  else if (e.target.id === 'pickSearch') filterRows('#pickForm .pick', e.target.value);
});
document.addEventListener('focusin', e => { if (e.target.id === 'pAmount') e.target.select(); });
$('#backdrop').addEventListener('click', closeSheet);
$('#importFile').addEventListener('change', e => {
  const file = e.target.files[0];
  if (file) restore(file);
  e.target.value = '';
});
// لو التطبيق مفتوح في أكثر من نافذة
window.addEventListener('storage', e => { if (e.key === KEY) { db = loadDb(); render(); } });

/* ================= تشغيل ================= */
render();
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted()
    .then(p => p || navigator.storage.persist())
    .then(p => { ui.persisted = p; if (ui.tab === 'settings' && !ui.stack.length) render(); })
    .catch(() => {});
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW', err));
}
