/* לוח בית כנסת — מערכת ניהול */
(function () {
  'use strict';
  const C = window.LuachCore;
  const { HDate, months } = C.H;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const WD = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
  const HMONTHS = [[7, 'תשרי'], [8, 'חשוון'], [9, 'כסלו'], [10, 'טבת'], [11, 'שבט'], [12, 'אדר / אדר א\''], [13, 'אדר ב\''], [1, 'ניסן'], [2, 'אייר'], [3, 'סיון'], [4, 'תמוז'], [5, 'אב'], [6, 'אלול']];
  const HMONTH_NAME = Object.fromEntries(HMONTHS);

  let data = C.mergeDefaults(C.loadLocal());
  let tab = location.hash.slice(1) || 'preview';
  let saveTimer = null;

  function save(now) {
    $('#saveState').textContent = 'שומר…'; $('#saveState').classList.add('dirty');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      C.saveLocal(data);
      $('#saveState').textContent = 'נשמר ✓'; $('#saveState').classList.remove('dirty');
      brand();
    }, now ? 0 : 400);
  }
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, 2600); }
  function brand() {
    $('#brandName').textContent = data.settings.name || 'לוח בית הכנסת';
    const l = $('#brandLogo'); if (data.settings.logo) { l.src = data.settings.logo; l.hidden = false; } else l.hidden = true;
    const info = C.dayInfo(data, new Date());
    $('#today').textContent = `${info.weekdayName} · ${info.hebDate}${info.parasha ? ' · ' + info.parasha : ''}`;
  }

  /* ---------- ניווט ---------- */
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { tab = b.dataset.tab; location.hash = tab; render(); });
  function render() {
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    const f = { preview, prayers: () => timesTab('prayers'), lessons: () => timesTab('lessons'), iluy, messages, parnasim, screens, settings, backup }[tab] || preview;
    $('#content').innerHTML = '';
    f();
  }

  /* ---------- תצוגה מקדימה ---------- */
  function preview() {
    const n = new Date();
    const dv = `${n.getFullYear()}-${C.pad(n.getMonth() + 1)}-${C.pad(n.getDate())}`;
    $('#content').innerHTML = `<h1>תצוגה מקדימה</h1>
      <p class="hint">כך המסך נראה עכשיו. אפשר לבחור תאריך ושעה אחרים (למשל שבת או חג) כדי לבדוק מה יוצג אז — זה לא משנה כלום במסך האמיתי.</p>
      <div class="card"><div class="row">
        <label class="f">תאריך<input type="date" id="pvDate" value="${dv}"></label>
        <label class="f">שעה<input type="time" id="pvTime" value="${C.pad(n.getHours())}:${C.pad(n.getMinutes())}"></label>
        <label class="f">מסך<select id="pvScreen"><option value="">סבב רגיל</option>${C.SCREEN_TYPES.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <button class="btn gold" id="pvGo">הצג</button><button class="btn ghost" id="pvNow">עכשיו</button>
        <span class="muted" id="pvInfo"></span>
      </div></div>
      <div class="card"><b>בדיקות מהירות</b> <span class="muted">(לפי התאריך שבחרת למעלה; השעון רץ מהרגע הזה)</span><div class="row" style="margin-top:8px">
        <button class="btn" id="tNetzA">⏱ נץ — תחילת הספירה (18 דק' לפני)</button>
        <button class="btn" id="tNetzB">⏱ נץ — סוף הספירה (הבהוב ונעלם)</button>
      </div><div class="row" style="margin-top:8px" id="tChan"></div></div>
      <div class="preview-wrap"><iframe id="pvFrame"></iframe></div>`;
    const showSim = (sim, sc) => {
      $('#pvFrame').src = `index.html?preview=1&sim=${sim}${sc ? '&screen=' + sc : ''}`;
      $('#pvFrame').scrollIntoView({ behavior: 'smooth', block: 'start' }); // שיראו מיד את המסך
      const t = new Date(sim); const info = C.dayInfo(data, t);
      $('#pvInfo').textContent = `${info.weekdayName} ${info.hebDate} · ${C.pad(t.getHours())}:${C.pad(t.getMinutes())}:${C.pad(t.getSeconds())}${info.status.holy ? ' — מצב שבת/חג' : ''}`;
    };
    const iso = t => `${t.getFullYear()}-${C.pad(t.getMonth() + 1)}-${C.pad(t.getDate())}T${C.pad(t.getHours())}:${C.pad(t.getMinutes())}:${C.pad(t.getSeconds())}`;
    const netzOf = () => C.zmanimFor(data, new Date($('#pvDate').value + 'T12:00')).netz;
    $('#tNetzA').onclick = () => showSim(iso(new Date(netzOf().getTime() - ((+data.settings.netzBefore || 18) * 60 + 4) * 1000)));
    $('#tNetzB').onclick = () => showSim(iso(new Date(netzOf().getTime() - 25000)));
    // חנוכה הקרובה — כפתור לכל נר
    try {
      const hd = new C.H.HDate(new Date());
      let y = hd.getFullYear(); let eve = new C.H.HDate(24, C.H.months.KISLEV, y).greg();
      if (eve < C.addDays(C.dateOnly(new Date()), -8)) eve = new C.H.HDate(24, C.H.months.KISLEV, y + 1).greg();
      const ord = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני'];
      $('#tChan').innerHTML = '<span class="muted">חנוכה:</span> ' + ord.map((o, i) => `<button class="btn sm" data-n="${i}">נר ${o}</button>`).join('');
      $('#tChan').querySelectorAll('[data-n]').forEach(b => b.onclick = () => { const d = C.addDays(eve, +b.dataset.n); d.setHours(17, 30, 0); showSim(iso(d), 'chanukah'); });
    } catch (e) { }
    const go = live => {
      const sim = live ? '' : `${$('#pvDate').value}T${$('#pvTime').value || '12:00'}`;
      const sc = $('#pvScreen').value;
      $('#pvFrame').src = `index.html?preview=1${sim ? '&sim=' + sim : ''}${sc ? '&screen=' + sc : ''}`;
      const t = sim ? new Date(sim) : new Date();
      const info = C.dayInfo(data, t);
      $('#pvInfo').textContent = `${info.weekdayName} ${info.hebDate}${info.status.holy ? ' — מצב שבת/חג' : ''}${info.eventNames.length ? ' · ' + info.eventNames.join(', ') : ''}`;
    };
    $('#pvGo').onclick = () => go(false); $('#pvNow').onclick = () => go(true);
    go(true);
  }

  /* ---------- תפילות / שיעורים ---------- */
  let dayFilter = 'chol';
  function timesTab(kind) {
    const isL = kind === 'lessons';
    const list = data[kind];
    const counts = {}; list.forEach(p => counts[p.day] = (counts[p.day] || 0) + 1);
    $('#content').innerHTML = `<h1>${isL ? 'שיעורים' : 'זמני תפילות'}</h1>
      <p class="hint">בוחרים סוג יום ומוסיפים ${isL ? 'שיעורים' : 'תפילות'}. השעה יכולה להיות קבועה או לפי זמן היום (למשל "שקיעה" ועוד −20 דקות) — המערכת מחשבת לבד כל יום, ואפשר לעגל ל־5 דקות.
      ביום מיוחד שיש לו רשימה משלו (חג, צום) — היא מחליפה את רשימת החול. ראש חודש, חנוכה וערב שבת מתווספים לרשימה הרגילה. "ימים" ריק = כל הימים.</p>
      <div class="tabs2">${C.DAY_TYPES.map(([k, v]) => `<button data-d="${k}" class="${k === dayFilter ? 'on' : ''}">${v}${counts[k] ? `<span class="n">${counts[k]}</span>` : ''}</button>`).join('')}</div>
      <div class="card"><table><thead><tr>
        <th style="width:18%">שם</th>${isL ? '<th style="width:16%">מגיד השיעור</th>' : '<th style="width:12%">תיאור</th>'}
        <th style="width:13%">לפי</th><th style="width:8%">שעה (חורף)</th><th style="width:8%">שעה בקיץ</th><th style="width:7%">± דקות</th><th style="width:10%">עיגול</th>
        <th>ימים</th><th style="width:5%">בערב שלפני</th><th style="width:6%">היום</th><th style="width:4%"></th></tr></thead><tbody id="tb"></tbody></table>
        <div class="row" style="margin-top:12px"><button class="btn gold" id="add">+ הוסף ${isL ? 'שיעור' : 'תפילה'}</button></div></div>`;
    document.querySelectorAll('.tabs2 button').forEach(b => b.onclick = () => { dayFilter = b.dataset.d; timesTab(kind); });
    const tb = $('#tb');
    const rows = list.filter(p => p.day === dayFilter);
    const sample = sampleDate(dayFilter);
    tb.innerHTML = rows.map(p => `<tr data-id="${p.id}">
      <td><input data-k="name" value="${esc(p.name)}"></td>
      <td><input data-k="${isL ? 'teacher' : 'desc'}" value="${esc(isL ? p.teacher : p.desc)}"></td>
      <td><select data-k="base">${C.BASES.map(([k, v]) => `<option value="${k}" ${p.base === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td><input data-k="time" type="time" value="${esc(p.time)}" ${p.base !== 'fixed' ? 'disabled' : ''}></td>
      <td><input data-k="timeSummer" type="time" value="${esc(p.timeSummer == null ? p.time : p.timeSummer)}" ${p.base !== 'fixed' ? 'disabled' : ''} title="ריק = אין בקיץ"></td>
      <td><input data-k="offset" type="number" step="1" value="${+p.offset || 0}" ${p.base === 'none' ? 'disabled' : ''}></td>
      <td><select data-k="round">${[['none', 'בלי'], ['up5', 'למעלה ל־5'], ['down5', 'למטה ל־5'], ['near5', 'לקרוב ל־5']].map(([k, v]) => `<option value="${k}" ${p.round === k ? 'selected' : ''}>${v}</option>`).join('')}</select></td>
      <td><div class="wd">${WD.map((w, i) => `<label>${w}<input type="checkbox" data-wd="${i}" ${(p.weekdays || []).includes(i) ? 'checked' : ''}></label>`).join('')}</div></td>
      <td style="text-align:center"><input type="checkbox" data-erev ${p.erev ? 'checked' : ''} title="מוצג ביום שלפני (ערב שבת / ערב חג)"></td>
      <td class="time">${C.hm(C.resolveTime(p, data, sample)) || '—'}${p.dateFrom ? `<div class="muted" style="font-size:11px">${esc(p.dateFrom)} – ${esc(p.dateTo || '')}</div>` : ''}</td>
      <td><button class="btn red sm" data-del>✕</button></td></tr>`).join('') || `<tr><td colspan="11" class="muted">אין עדיין ${isL ? 'שיעורים' : 'תפילות'} ל"${C.DAY_TYPE_NAME[dayFilter]}"</td></tr>`;
    tb.querySelectorAll('tr[data-id]').forEach(tr => {
      const p = list.find(x => x.id === tr.dataset.id);
      tr.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => {
        const k = inp.dataset.k; p[k] = k === 'offset' ? +inp.value || 0 : inp.value;
        save(); timesTab(kind);
      });
      tr.querySelector('[data-erev]').onchange = ev => { p.erev = ev.target.checked; save(); };
      tr.querySelectorAll('[data-wd]').forEach(cb => cb.onchange = () => {
        p.weekdays = [...tr.querySelectorAll('[data-wd]')].filter(x => x.checked).map(x => +x.dataset.wd); save();
      });
      tr.querySelector('[data-del]').onclick = () => { if (confirm('למחוק את "' + p.name + '"?')) { data[kind] = list.filter(x => x !== p); save(); timesTab(kind); } };
    });
    $('#add').onclick = () => {
      list.push({ id: uid(isL ? 'l' : 'p'), day: dayFilter, name: '', desc: '', teacher: '', base: 'fixed', time: '', offset: 0, round: 'none', weekdays: [] });
      save(); timesTab(kind);
      const ins = tb.querySelectorAll('input[data-k="name"]'); if (ins.length) ins[ins.length - 1].focus();
    };
  }
  // תאריך לדוגמה לחישוב "היום" בטבלה
  function sampleDate(dayType) {
    const t = new Date();
    if (dayType === 'shabbat') return C.addDays(t, (6 - t.getDay() + 7) % 7);
    if (dayType === 'erev_shabbat') return C.addDays(t, (5 - t.getDay() + 7) % 7);
    if (dayType === 'chol' || dayType === 'rosh_chodesh') return t;
    for (let i = 0; i < 400; i++) { const d = C.addDays(t, i); if (C.dayTypeFor(data, d).includes(dayType)) return d; }
    return t;
  }

  /* ---------- עילוי נשמת ---------- */
  let iluyEdit = null, iluyQuery = '';
  function iluy() {
    const e = iluyEdit || { gender: 'm' };
    const curY = new HDate().getFullYear();
    $('#content').innerHTML = `<h1>עילוי נשמת</h1>
      <p class="hint">השם יופיע בגדול במסך "אזכרות השבוע" בשבוע של יום הפטירה (לפי ההגדרה במסכים), ובשאר הזמן בלוח ההנצחה הכללי. <b>שם המתפלל ושם התורם — חובה למלא; אם לא ידוע, לשאול לפני השמירה.</b></p>
      <div class="card"><h2>${iluyEdit ? 'עריכת רשומה' : 'רשומה חדשה'}</h2>
        <div class="grid">
          <label class="f">שם הנפטר/ת<input id="iName" value="${esc(e.name)}"></label>
          <label class="f">מין<select id="iGender"><option value="m" ${e.gender !== 'f' ? 'selected' : ''}>גבר (בן)</option><option value="f" ${e.gender === 'f' ? 'selected' : ''}>אישה (בת)</option></select></label>
          <label class="f">שם האם / האב<input id="iParent" value="${esc(e.parent)}"></label>
          <label class="f">יום פטירה<select id="iDay">${Array.from({ length: 30 }, (_, i) => `<option value="${i + 1}" ${+e.hday === i + 1 ? 'selected' : ''}>${C.gematriya(i + 1)}</option>`).join('')}</select></label>
          <label class="f">חודש<select id="iMonth">${HMONTHS.map(([k, v]) => `<option value="${k}" ${+e.hmonth === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="f">שנה (מספר, למשל 5787)<input id="iYear" type="number" value="${e.hyear || curY}"></label>
          <label class="f">או לפי תאריך לועזי<input id="iGreg" type="date"></label>
          <label class="f">שם המתפלל (איש קשר)<input id="iPrayer" value="${esc(e.prayer)}"></label>
          <label class="f">שם התורם<input id="iDonor" value="${esc(e.donor)}"></label>
        </div>
        <p class="muted" id="iPreview"></p>
        <div class="row"><button class="btn gold" id="iSave">שמור</button>${iluyEdit ? '<button class="btn ghost" id="iCancel">ביטול</button>' : ''}</div>
      </div>
      <div class="card"><div class="row" style="justify-content:space-between;margin-bottom:10px"><h2 style="margin:0">רשימת הנפטרים (${data.iluy.length})</h2>
        <div class="row"><input id="iSearch" placeholder="חיפוש לפי שם" value="${esc(iluyQuery)}"><label class="btn ghost sm" style="cursor:pointer">ייבוא מקובץ CSV<input type="file" id="iCsv" accept=".csv,.txt" hidden></label></div></div>
        <div style="max-height:520px;overflow:auto"><table><thead><tr><th>#</th><th>שם</th><th>האם/האב</th><th>תאריך פטירה</th><th>אזכרה קרובה</th><th>מתפלל</th><th>תורם</th><th></th></tr></thead><tbody id="iTb"></tbody></table></div>
        <p class="muted">CSV: עמודות לפי הסדר — שם, מין (גבר/אישה), שם האם/האב, יום, חודש, שנה (למשל: מירב ניר,אישה,לאה ואליהו,כא,כסלו,תשפז), מתפלל, תורם.</p></div>`;
    const upd = () => {
      const tmp = Object.assign({ suffix: e.suffix }, readIluyForm());
      let txt = C.iluyLine(tmp);
      try { const d = new HDate(+tmp.hday, +tmp.hmonth, +tmp.hyear); txt += ' · נלב"ע ' + d.renderGematriya(true) + ' (' + d.greg().toLocaleDateString('he-IL') + ')'; } catch (er) { txt += ' · תאריך לא תקין'; }
      $('#iPreview').textContent = 'יוצג: ' + txt;
    };
    ['#iName', '#iGender', '#iParent', '#iDay', '#iMonth', '#iYear'].forEach(s => $(s).oninput = upd);
    $('#iGreg').onchange = () => {
      if (!$('#iGreg').value) return;
      const hd = new HDate(new Date($('#iGreg').value + 'T12:00'));
      $('#iDay').value = hd.getDate(); $('#iMonth').value = hd.getMonth(); $('#iYear').value = hd.getFullYear();
      toast('לתשומת לב: אם הפטירה הייתה אחרי השקיעה — התאריך העברי הוא היום שאחרי'); upd();
    };
    upd();
    $('#iSave').onclick = () => {
      const r = readIluyForm();
      if (!r.name) { toast('חסר שם הנפטר'); return; }
      if (!r.prayer || !r.donor) {
        if (!confirm('שם המתפלל או שם התורם ריק. לשמור בכל זאת? (מומלץ קודם לברר מה השם)')) return;
      }
      if (iluyEdit) Object.assign(iluyEdit, r); else data.iluy.push(Object.assign({ id: uid('i') }, r));
      iluyEdit = null; save(true); toast('נשמר'); iluy();
    };
    if ($('#iCancel')) $('#iCancel').onclick = () => { iluyEdit = null; iluy(); };
    $('#iSearch').oninput = () => { iluyQuery = $('#iSearch').value; fillIluyTable(); };
    $('#iCsv').onchange = ev => importCsv(ev.target.files[0]);
    fillIluyTable();
  }
  function readIluyForm() {
    return {
      name: $('#iName').value.trim(), gender: $('#iGender').value, parent: $('#iParent').value.trim(),
      hday: +$('#iDay').value, hmonth: +$('#iMonth').value, hyear: +$('#iYear').value,
      prayer: $('#iPrayer').value.trim(), donor: $('#iDonor').value.trim()
    };
  }
  function fillIluyTable() {
    const q = iluyQuery.trim();
    const today = new Date();
    const rows = data.iluy.map((e, i) => ({ e, i })).filter(({ e }) => !q || (e.name + ' ' + e.parent + ' ' + (e.donor || '')).includes(q));
    $('#iTb').innerHTML = rows.map(({ e, i }) => {
      let dd = '', yz = '';
      try { dd = new HDate(+e.hday, +e.hmonth, +e.hyear).renderGematriya(true); } catch (er) { dd = '?'; }
      const y = C.nextYahrzeit(data, e, today); if (y) yz = y.greg().toLocaleDateString('he-IL');
      return `<tr><td>${i + 1}</td><td><b>${esc(e.name)}</b></td><td>${esc(e.parent)}</td><td>${esc(dd)}</td><td>${yz}</td><td>${esc(e.prayer || '')}</td><td>${esc(e.donor || '')}</td>
        <td class="row" style="flex-wrap:nowrap"><button class="btn sm ghost" data-ed="${e.id}">עריכה</button><button class="btn sm red" data-dl="${e.id}">✕</button></td></tr>`;
    }).join('') || '<tr><td colspan="8" class="muted">אין רשומות</td></tr>';
    $('#iTb').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => { iluyEdit = data.iluy.find(x => x.id === b.dataset.ed); iluy(); scrollTo(0, 0); });
    $('#iTb').querySelectorAll('[data-dl]').forEach(b => b.onclick = () => {
      const e = data.iluy.find(x => x.id === b.dataset.dl);
      if (confirm('למחוק את ' + C.iluyLine(e) + '?')) { data.iluy = data.iluy.filter(x => x !== e); save(true); fillIluyTable(); }
    });
  }
  function parseHebNum(s) {
    s = String(s || '').trim(); if (/^\d+$/.test(s)) return +s;
    const v = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ל': 30, 'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'צ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };
    return s.replace(/["'״׳]/g, '').split('').reduce((a, c) => a + (v[c] || 0), 0);
  }
  function parseMonth(s) {
    s = String(s || '').replace(/["'״׳]/g, '').trim();
    if (/^\d+$/.test(s)) return +s;
    const map = { 'תשרי': 7, 'חשון': 8, 'חשוון': 8, 'מרחשון': 8, 'כסלו': 9, 'טבת': 10, 'שבט': 11, 'אדר': 12, 'אדר א': 12, 'אדר ב': 13, 'ניסן': 1, 'אייר': 2, 'אייר ': 2, 'סיון': 3, 'סיוון': 3, 'תמוז': 4, 'אב': 5, 'מנחם אב': 5, 'אלול': 6 };
    return map[s] || 0;
  }
  function importCsv(file) {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const lines = String(rd.result).split(/\r?\n/).filter(l => l.trim());
      let n = 0;
      lines.forEach(l => {
        const c = l.split(/[,;\t]/).map(x => x.trim());
        if (!c[0] || c[0] === 'שם') return;
        let y = parseHebNum(c[5]); if (y && y < 1000) y += 5000;
        data.iluy.push({ id: uid('i'), name: c[0], gender: /אישה|נקבה|f/i.test(c[1]) ? 'f' : 'm', parent: c[2] || '', hday: parseHebNum(c[3]), hmonth: parseMonth(c[4]), hyear: y, prayer: c[6] || '', donor: c[7] || '' });
        n++;
      });
      save(true); toast('יובאו ' + n + ' רשומות'); iluy();
    };
    rd.readAsText(file, 'utf-8');
  }

  /* ---------- הודעות ---------- */
  function messages() {
    $('#content').innerHTML = `<h1>הודעות</h1><p class="hint">הודעה מוצגת בין התאריכים שנבחרו (ריק = תמיד). "גם בשבת" — רק הודעות שמסומנות יוצגו בשבת ובחג.</p>
      <div class="card"><table><thead><tr><th style="width:20%">כותרת</th><th>תוכן</th><th style="width:12%">מתאריך</th><th style="width:12%">עד תאריך</th><th style="width:7%">גם בשבת</th><th style="width:5%"></th></tr></thead><tbody id="tb"></tbody></table>
      <div class="row" style="margin-top:12px"><button class="btn gold" id="add">+ הודעה חדשה</button></div></div>`;
    $('#tb').innerHTML = data.messages.map(m => `<tr data-id="${m.id}"><td><input data-k="title" value="${esc(m.title)}"></td><td><textarea data-k="text" rows="2">${esc(m.text)}</textarea></td>
      <td><input type="date" data-k="from" value="${esc(m.from)}"></td><td><input type="date" data-k="to" value="${esc(m.to)}"></td>
      <td style="text-align:center"><input type="checkbox" data-k="shabbat" ${m.shabbat ? 'checked' : ''}></td><td><button class="btn red sm" data-del>✕</button></td></tr>`).join('');
    bindSimple('messages', messages);
    $('#add').onclick = () => { data.messages.push({ id: uid('m'), title: '', text: '', from: '', to: '', shabbat: false }); save(); messages(); };
  }
  function parnasim() {
    $('#content').innerHTML = `<h1>פרנסים</h1><p class="hint">"פרנס היום": עם תאריך — יוצג רק באותו יום; בלי תאריך — יוצג כשאין פרנס לאותו יום.</p>
      <div class="card"><table><thead><tr><th>נוסח (למשל: הלימוד היום לרפואת…)</th><th style="width:16%">תאריך</th><th style="width:5%"></th></tr></thead><tbody id="tb"></tbody></table>
      <div class="row" style="margin-top:12px"><button class="btn gold" id="add">+ פרנס</button></div></div>`;
    $('#tb').innerHTML = data.parnasim.map(m => `<tr data-id="${m.id}"><td><input data-k="text" value="${esc(m.text)}"></td><td><input type="date" data-k="date" value="${esc(m.date)}"></td><td><button class="btn red sm" data-del>✕</button></td></tr>`).join('');
    bindSimple('parnasim', parnasim);
    $('#add').onclick = () => { data.parnasim.push({ id: uid('pa'), text: '', date: '' }); save(); parnasim(); };
  }
  function bindSimple(kind, rerender) {
    document.querySelectorAll('#tb tr[data-id]').forEach(tr => {
      const m = data[kind].find(x => x.id === tr.dataset.id);
      tr.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => { m[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.value; save(); });
      tr.querySelector('[data-del]').onclick = () => { if (confirm('למחוק?')) { data[kind] = data[kind].filter(x => x !== m); save(); rerender(); } };
    });
  }

  /* ---------- מסכים ---------- */
  function screens() {
    const name = Object.fromEntries(C.SCREEN_TYPES);
    $('#content').innerHTML = `<h1>מסכים</h1><p class="hint">אילו מסכים מתחלפים, באיזה סדר וכמה שניות כל אחד. "בשבת" — האם להציג את המסך בשבת ובחג (בשבת מומלץ: עילוי נשמת וזמני שבת בלבד). מסך בלי תוכן (למשל אין חג קרוב) מדולג לבד.</p>
      <div class="card"><ul class="screens-list" id="sl"></ul></div>
      <div class="card"><h2>הגדרות המסכים</h2><div class="grid">
        <label class="f">עילוי נשמת — שבוע הפטירה<select data-s="iluyMode"><option value="week">שבוע הפטירה (מיום שישי שלפני)</option><option value="seven">שבוע לפני האזכרה ועד היום עצמו</option></select></label>
        <label class="f">עילוי נשמת — החלפת שם כל (שניות)<input type="number" data-s="iluySwapSeconds" min="2"></label>
        <label class="f">אזכרות השבוע — כל שם (שניות)<input type="number" data-s="yahrzeitSeconds" min="2"></label>
        <label class="f">נפטר באדר, בשנה מעוברת — האזכרה ב<select data-s="adarLeap"><option value="adar1">אדר א'</option><option value="adar2">אדר ב'</option></select></label>
        <label class="f">חג מתקרב — להציג כמה ימים לפני<input type="number" data-s="holidayAheadDays" min="0" max="30"></label>
        <label class="f">ספירה לאחור לנץ החמה<select data-s="netzEnabled"><option value="true">פעיל</option><option value="false">כבוי</option></select></label>
        <label class="f">נץ — להתחיל דקות לפני<input type="number" data-s="netzBefore" min="1"></label>
        <label class="f">באפס — הבהוב (שניות) ואז המסך נעלם<input type="number" data-s="netzBlinkSeconds" min="0" max="60"></label>
        <label class="f">ספירה לאחור לסוף זמן ק"ש<select data-s="shmaEnabled"><option value="true">פעיל</option><option value="false">כבוי</option></select></label>
        <label class="f">ק"ש — שיטה<select data-s="shmaMethod"><option value="gra">גר"א</option><option value="mga">מג"א</option></select></label>
        <label class="f">ק"ש — להתחיל דקות לפני<input type="number" data-s="shmaBefore" min="1"></label>
      </div></div>`;
    const sl = $('#sl');
    sl.innerHTML = `<li class="muted"><span></span><span>מסך</span><span>מוצג</span><span>שניות</span><span>בשבת וחג</span><span>סדר</span></li>` +
      data.screens.map((s, i) => `<li data-i="${i}"><b>${i + 1}</b><span>${name[s.type] || s.type}</span>
        <label><input type="checkbox" data-k="on" ${s.on ? 'checked' : ''}> <span class="pill ${s.on ? '' : 'off'}">${s.on ? 'מוצג' : 'כבוי'}</span></label>
        <input type="number" min="3" data-k="seconds" value="${s.seconds}">
        <label><input type="checkbox" data-k="shabbat" ${s.shabbat ? 'checked' : ''}> בשבת</label>
        <span class="row"><button class="btn sm ghost" data-up>▲</button><button class="btn sm ghost" data-dn>▼</button></span></li>`).join('');
    sl.querySelectorAll('li[data-i]').forEach(li => {
      const i = +li.dataset.i, s = data.screens[i];
      li.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => { s[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : +inp.value; save(); screens(); });
      li.querySelector('[data-up]').onclick = () => { if (i > 0) { [data.screens[i - 1], data.screens[i]] = [data.screens[i], data.screens[i - 1]]; save(); screens(); } };
      li.querySelector('[data-dn]').onclick = () => { if (i < data.screens.length - 1) { [data.screens[i + 1], data.screens[i]] = [data.screens[i], data.screens[i + 1]]; save(); screens(); } };
    });
    bindSettings();
  }
  function bindSettings() {
    document.querySelectorAll('[data-s]').forEach(el => {
      const k = el.dataset.s, v = data.settings[k];
      el.value = typeof v === 'boolean' ? String(v) : (v == null ? '' : v);
      el.onchange = () => {
        let val = el.value;
        if (val === 'true' || val === 'false') val = val === 'true';
        else if (el.type === 'number') val = +val;
        data.settings[k] = val; save();
      };
    });
  }

  /* ---------- הגדרות ---------- */
  function settings() {
    $('#content').innerHTML = `<h1>הגדרות כלליות</h1>
      <div class="card"><h2>בית הכנסת</h2><div class="grid">
        <label class="f">שם בית הכנסת<input data-s="name"></label>
        <label class="f">עיר<input data-s="city"></label>
        <label class="f">כתובת<input data-s="address"></label>
        <label class="f">מתחת לשם (למשל רב בית הכנסת)<textarea data-s="rightText" rows="2"></textarea></label>
        <label class="f">כיתוב קבוע בצד שמאל למעלה (הקדשת המסך)<textarea data-s="leftText" rows="2" placeholder="המסך נתרם לעילוי נשמת&#10;…"></textarea></label>
        <label class="f">לוגו<input type="file" id="logo" accept="image/*"></label>
      </div><div class="row" style="margin-top:10px">${data.settings.logo ? `<img src="${data.settings.logo}" style="height:70px;background:#fff;border:1px solid #ddd;border-radius:8px"><button class="btn sm red" id="noLogo">הסר לוגו</button>` : '<span class="muted">אין לוגו</span>'}</div></div>
      <div class="card"><h2>מיקום וזמנים</h2><p class="hint">הזמנים מחושבים לפי קו רוחב/אורך וגובה. לבדוק מול הלוח שהקהילה הולכת לפיו (למשל אור החיים) ולתקן אם צריך.</p><div class="grid">
        <label class="f">קו רוחב<input type="number" step="0.0001" data-s="lat"></label>
        <label class="f">קו אורך<input type="number" step="0.0001" data-s="lng"></label>
        <label class="f">גובה (מטר)<input type="number" data-s="elevation"></label>
        <label class="f">נוסח<select data-s="nusach"><option value="sefaradi">ספרדי / עדות המזרח</option><option value="ashkenazi">אשכנזי</option></select></label>
        <label class="f">הדלקת נרות — דקות לפני השקיעה<input type="number" data-s="candleMinutes"></label>
        <label class="f">צאת שבת וחג<select data-s="havdalahMode"><option value="tzeit">צאת הכוכבים</option><option value="rt">רבנו תם</option></select></label>
        <label class="f">תוספת דקות לצאת שבת<input type="number" data-s="havdalahMinutes"></label>
        <label class="f">רבנו תם — דקות זמניות אחרי השקיעה<input type="number" data-s="rtMinutes"></label>
        <label class="f">החלפת תאריך במסך<select data-s="dayChange"><option value="midnight">בחצות</option><option value="shkia">בשקיעה</option></select></label>
        <label class="f">שעון<select data-s="clock24"><option value="true">24 שעות</option><option value="false">12 שעות</option></select></label>
      </div></div>
      <div class="card"><h2>יציבות המסך</h2><p class="hint">המסך מרענן את עצמו כל לילה, ועוד מרענן לבד אם נתקע. את המחשב הקטן עצמו מגדירים לכבות ולהדליק מחדש לפי תוכנית (ראו "גיבוי והעברה למסך").</p><div class="grid">
        <label class="f">רענון מלא כל לילה בשעה<input type="number" min="0" max="23" data-s="reloadHour"></label>
        <label class="f">רענון נוסף כל X שעות (0 = רק בלילה)<input type="number" min="0" max="24" data-s="reloadEveryHours"></label>
      </div></div>`;
    bindSettings();
    $('#logo').onchange = ev => {
      const f = ev.target.files[0]; if (!f) return;
      const img = new Image(); const rd = new FileReader();
      rd.onload = () => { img.onload = () => { const s = Math.min(1, 400 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); data.settings.logo = c.toDataURL('image/png'); save(true); settings(); }; img.src = rd.result; };
      rd.readAsDataURL(f);
    };
    if ($('#noLogo')) $('#noLogo').onclick = () => { data.settings.logo = ''; save(true); settings(); };
  }

  /* ---------- גיבוי ---------- */
  function backup() {
    $('#content').innerHTML = `<h1>גיבוי והעברה למסך</h1>
      <div class="card"><h2>שמירת קובץ נתונים</h2><p class="hint">כל מה שהוזן כאן נשמר בדפדפן הזה. כדי שהמסך בבית הכנסת יקבל את הנתונים — שומרים את הקובץ <b>data.json</b> ושמים אותו באותה תיקייה של המסך (או באתר, כשיהיה). המסך בודק עדכונים כל דקה.</p>
        <div class="row"><button class="btn gold" id="exp">שמור קובץ data.json</button>
        <label class="btn ghost" style="cursor:pointer">טען קובץ נתונים<input type="file" id="imp" accept=".json" hidden></label>
        <button class="btn red" id="reset">איפוס לנתוני דוגמה</button></div></div>`;
    $('#exp').onclick = () => {
      C.saveLocal(data);
      const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'data.json'; a.click();
    };
    $('#imp').onchange = ev => {
      const f = ev.target.files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => {
        try { data = C.mergeDefaults(JSON.parse(rd.result)); save(true); toast('הנתונים נטענו'); render(); } catch (e) { toast('הקובץ לא תקין'); }
      }; rd.readAsText(f);
    };
    $('#reset').onclick = () => { if (confirm('למחוק את כל הנתונים ולחזור לדוגמה?')) { data = C.defaultData(); save(true); render(); } };
  }

  brand(); render();
})();
