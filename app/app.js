/* אפליקציית המתפללים של לוח בית הכנסת.
   כל הזמנים מחושבים באותו קוד ובאותם נתונים של המסך (../js/core.js, ../data.json, ../zmanim.json) — אין כאן עותק של הנתונים.
   בדיקות: ?sim=2027-01-02T09:00 מציג שעה אחרת. */
(function () {
  'use strict';
  var C = window.LuachCore, $ = function (i) { return document.getElementById(i); };
  var BASE = '../', data = null, tab = 'day', shown = '', failed = false;
  var DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  // גרשיים וגרש עבריים במקום " ו-'
  var heb = function (s) { return String(s == null ? '' : s).replace(/([א-ת])"(?=[א-ת])/g, '$1״').replace(/([א-ת])'/g, '$1׳').replace(/\s+/g, ' ').trim(); };
  var H = function (s) { return esc(heb(s)); };
  var hm = function (d) { return d ? C.hm(d).replace(/^0/, '') : ''; };
  var same = function (a, b) { return +C.dateOnly(a) === +C.dateOnly(b); };
  var days = function (a, b) { return Math.round((C.dateOnly(b) - C.dateOnly(a)) / 864e5); };
  var dayName = function (d) { return d.getDay() === 6 ? 'שבת' : 'יום ' + DAYS[d.getDay()]; };
  var hebDay = function (d) { return new C.H.HDate(d).renderGematriya(true).replace(/ [^ ]+$/, ''); };
  var q = new URLSearchParams(location.search);
  if (q.get('sim')) C.setSimulated(q.get('sim'));

  /* ---------- נתונים ---------- */
  function get(f) { return fetch(BASE + f, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }); }
  function load() {
    return Promise.all([get('data.json'), get('zmanim.json').catch(function () { return null; })]).then(function (r) {
      data = C.mergeDefaults(r[0]);
      if (r[1]) window.__ZMO = r[1].days || {};
      failed = false; shown = ''; draw();
    }).catch(function (e) { console.error(e); failed = true; draw(); });
  }

  /* ---------- חלקים ---------- */
  var CANDLE = '<div class="cd" aria-hidden="true"><i></i></div>';
  function row(name, at, sub, below, on) {
    return '<li' + (on ? ' class="on"' : '') + '><span class="nm">' + H(name) + (sub ? ' <small>' + H(sub) + '</small>' : '') + (below ? '<small class="b">' + H(below) + '</small>' : '') + '</span><span class="tm">' + hm(at) + '</span></li>';
  }
  function list(rows) { return '<ul class="r">' + rows.join('') + '</ul>'; }
  function panel(title, body) { return '<section class="p">' + (title ? '<h2>' + title + '</h2>' : '') + body + '</section>'; }
  function lessonsOn(d) {
    var l = C.itemsForDate(data, 'lessons', d);
    // כמו במסך: ביום עם שיעור אחד — "שיעור"
    if (l.length === 1 && /^שיעור (ראשון|שני)$/.test(l[0].name)) l = [Object.assign({}, l[0], { name: 'שיעור' })];
    return l;
  }
  function nextPrayer(t) {
    for (var i = 0; i < 4; i++) {
      var l = C.itemsForDate(data, 'prayers', C.addDays(C.dateOnly(t), i));
      for (var k = 0; k < l.length; k++) if (l[k].at && l[k].at > t && !/דרשה/.test(l[k].name)) return l[k];
    }
    return null;
  }
  function until(t, at) {
    var n = days(t, at);
    if (n === 1) return 'מחר'; if (n > 1) return at.getDay() === 6 ? 'בשבת' : 'ביום ' + DAYS[at.getDay()];
    var m = Math.ceil((at - t) / 6e4), h = Math.floor(m / 60); m = m % 60;
    if (!h) return m <= 1 ? 'בעוד דקה' : 'בעוד ' + m + ' דקות';
    if (h > 2) return 'בעוד ' + (m ? 'כ־' : '') + (h + (m >= 30 ? 1 : 0)) + ' שעות';
    return 'בעוד ' + (h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : h + ' שעות') + (m === 1 ? ' ודקה' : m ? ' ו־' + m + ' דקות' : '');
  }
  function isMemorial(m) { return /נשמת|ז["״]ל|נלב["״]ע|ת\.נ\.צ\.ב\.ה/.test((m.title || '') + ' ' + (m.text || '')); }
  function msgHtml(m) { return panel(m.title ? H(m.title) : '', '<p class="msg">' + String(m.text || '').split('\n').map(H).join('\n') + '</p>'); }
  function azWhen(e, t) {
    var g = C.dateOnly(e.yDate.greg()), n = days(t, g), first = +e.yDate.getFullYear() === +e.hyear;
    var d = (g.getDay() === 6 ? 'בשבת' + (n > 6 ? ' הבאה' : '') : 'ביום ' + DAYS[g.getDay()] + (n > 6 ? ' הבא' : '')) + ', ' + hebDay(g);
    if (first) return 'נפטר' + (e.gender === 'f' ? 'ה ' : ' ') + d;
    return n === 0 ? 'האזכרה היום, ' + hebDay(g) : n === 1 ? 'האזכרה מחר, ' + hebDay(g) : n < 0 ? 'האזכרה הייתה ' + d : 'האזכרה ' + d;
  }
  function azCard(e, t) { return '<div class="az"><div><p class="l">' + esc(azWhen(e, t)) + '</p><p class="n">' + H(C.iluyLine(e)) + '</p></div>' + CANDLE + '</div>'; }

  // זמני היום — אותם שמות, אותו סדר ואותו חישוב כמו במסך "זמני היום" (js/screen.js, screenZmanim)
  function zmanRows(d) {
    var z = C.zmanimFor(data, d), holy = C.dayInfo(data, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)).status.holy;
    return [['עלות השחר', z.alot], ['טלית ותפילין', z.misheyakir], ['הנץ החמה', z.netz], ['סוף זמן ק"ש מג"א', z.shma_mga], ['סוף זמן ק"ש גר"א', z.shma_gra], ['סוף זמן תפילה', z.tfila_gra],
      ['חצות היום', z.chatzot], ['מנחה גדולה', z.mincha_g], ['מנחה קטנה', z.mincha_k], ['פלג המנחה', z.plag], ['שקיעה', z.shkia], ['צאת הכוכבים', z.tzeit]]
      .filter(function (x) { return x[1] && !(holy && /תפילין/.test(x[0])); });
  }

  /* ---------- מסכים ---------- */
  var V = {
    day: function (t, info) {
      var holy = info.status.holy, d = holy ? info.status.holyDate : C.dateOnly(t), out = [], np = nextPrayer(t);
      // אחרי התפילה האחרונה של היום — מציגים כבר את מחר
      var tom = !holy && np && days(t, np.at) === 1 && t > C.zmanimFor(data, t).shkia && !lessonsOn(d).some(function (p) { return p.at > t; });
      if (tom) { d = C.addDays(d, 1); info = C.dayInfo(data, new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)); }
      if (np) out.push('<section class="p next"><div><p class="l">התפילה הבאה</p><p class="n' + (np.name.length > 7 ? ' long' : '') + '">' + H(np.name) + '</p>' + (np.desc ? '<p class="d">' + H(np.desc) + '</p>' : '') + '</div><div><p class="t">' + hm(np.at) + '</p><p class="w">' + until(t, np.at) + '</p></div></section>');
      var all = C.withFast(data, d, C.itemsForDate(data, 'prayers', d)).map(function (p) { return { at: p.at, p: p }; })
        .concat(lessonsOn(d).map(function (p) { return { at: p.at, p: p, l: 1 }; }))
        .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      out.push(panel(holy ? (info.status.isShabbat ? 'שבת בבית הכנסת' : H((info.eventNames[0] || 'החג').replace(/:.*$/, ''))) : tom ? 'מחר, ' + dayName(d) : 'היום בבית הכנסת',
        all.length ? list(all.map(function (x) { return row(x.p.name, x.at, x.l ? '' : x.p.desc, x.l ? x.p.teacher : '', np && x.at && +x.at === +np.at && x.p.id === np.id); })) : '<p class="none">אין נתונים להיום</p>'));
      var up = C.upcomingHoliday(data, t);
      if (up) out.push(panel(H(up.name) + '<small>' + (up.daysLeft === 1 ? 'מחר' : 'בעוד ' + up.daysLeft + ' ימים') + ' · ' + esc(hebDay(up.date)) + '</small>', list(up.items.map(function (p) { return row(p.name, p.at, p.desc); }))));
      var wk = C.iluyForNow(data, t).week.filter(function (e) { return days(t, e.yDate.greg()) >= 0; });
      if (wk.length) out.push('<button type="button" class="p az" data-go="iluy">' + azCard(wk[0], t).replace(/^<div class="az">|<\/div>$/g, '') + '</button>');
      C.activeMessages(data, t, holy).filter(function (m) { return !isMemorial(m); }).forEach(function (m) { out.push(msgHtml(m)); });
      var det = C.dayDetails(data, info);
      if (det.length) out.push(panel(tom ? 'מחר בתפילה' : 'היום בתפילה', '<div class="tags">' + det.map(function (x) { return '<span>' + H(x) + '</span>'; }).join('') + '</div>'));
      return out.join('');
    },
    zmanim: function (t) {
      var d = C.dateOnly(t), m = C.addDays(d, 1), a = zmanRows(d), b = zmanRows(m);
      var nx = a.concat(b).filter(function (x) { return x[1] >= t; })[0];
      var part = function (g, title) { return panel(title, list(g.map(function (x) { return row(x[0], x[1], '', '', x === nx); }))); };
      var sub = function (x) { return '<small>' + dayName(x) + ', ' + esc(hebDay(x)) + '</small>'; };
      return '<section class="p next nz"><div><p class="l">הזמן הבא</p><p class="n long">' + H(nx[0]) + '</p></div><p class="w">' + until(t, nx[1]) + '</p><p class="t">' + hm(nx[1]) + '</p></section>'
        + part(a, 'זמני היום' + sub(d)) + part(b, 'זמני מחר' + sub(m));
    },
    shabbat: function (t) {
      var s = C.shabbatInfo(data, t), rtMode = data.settings.havdalahMode === 'rt', end = rtMode ? s.rt : s.havdalah;
      // במוצאי שבת — כבר השבת הבאה
      if (t > end) { t = C.addDays(C.dateOnly(t), 1); s = C.shabbatInfo(data, t); end = rtMode ? s.rt : s.havdalah; }
      var haf = C.haftaraFor(data, t);
      var late = function (p) { return p.at && (p.at >= end - 6e4 || /מוצ|צאת/.test(p.name)); }; // ערבית מוצ"ש מעוגלת לפעמים דקה-שתיים לפני הצאת
      var teach = function (p) { return (p.teacher || '').length <= 14 ? p.teacher : ''; };
      var day = s.satItems.filter(function (p) { return !late(p); }).map(function (p) { return { at: p.at, h: row(p.name, p.at, p.desc) }; })
        .concat(s.satLessons.map(function (p) { return { at: p.at, h: row(p.name, p.at, teach(p), teach(p) ? '' : p.teacher) }; })).sort(function (a, b) { return a.at - b.at; });
      var mz = s.satItems.filter(late).map(function (p) { return { at: p.at, h: row(p.name, p.at, p.desc) }; });
      if (!rtMode) mz.push({ at: s.rt, h: row('רבנו תם', s.rt) });
      mz.sort(function (a, b) { return a.at - b.at; });
      return panel(H(s.parasha ? 'שבת ' + s.parasha : 'שבת קודש') + '<small>' + [hebDay(s.sat)].concat(s.special).map(H).join(' · ') + '</small>', haf ? '<p class="none">' + H(haf) + '</p>' : '')
        + '<div class="two"><section class="p"><span>הדלקת נרות</span><b>' + hm(s.candle) + '</b></section><section class="p"><span>צאת שבת</span><b>' + hm(end) + '</b></section></div>'
        + (s.friItems.length ? panel('ערב שבת', list(s.friItems.map(function (p) { return row(p.name, p.at, p.desc); }))) : '')
        + panel('יום השבת', list(day.map(function (x) { return x.h; }))) + panel('מוצאי שבת', list(mz.map(function (x) { return x.h; })));
    },
    lessons: function (t) {
      var h = '', d0 = C.dateOnly(t);
      for (var i = 0; i < 7; i++) {
        var d = C.addDays(d0, i), l = lessonsOn(d);
        if (!l.length && i) continue;
        h += '<h3>' + (i === 0 ? 'היום, ' : i === 1 ? 'מחר, ' : '') + dayName(d) + ' · ' + esc(hebDay(d)) + '</h3>' + (l.length ? list(l.map(function (p) { return row(p.name, p.at, '', p.teacher); })) : '<p class="none">היום אין שיעור</p>');
      }
      return panel('שיעורי תורה<small>בשבעת הימים הקרובים</small>', h);
    },
    iluy: function (t, info) {
      var r = C.iluyForNow(data, t), w = r.week, soon = r.always.filter(function (e) { if (!e.yDate) return false; var n = days(t, e.yDate.greg()); return n > 0 && n <= 30; }).sort(function (a, b) { return a.yDate.greg() - b.yDate.greg(); });
      var h = panel('אזכרות השבוע<small>תהא נשמתם צרורה בצרור החיים</small>', w.length ? '' : '<p class="none">אין אזכרות השבוע</p>');
      h += w.map(function (e) { return '<section class="p">' + azCard(e, t) + '</section>'; }).join('');
      if (soon.length) h += panel('בחודש הקרוב', '<ul class="r">' + soon.map(function (e) { var g = e.yDate.greg(); return '<li><span class="nm">' + H(C.iluyLine(e)) + '<small class="b">' + dayName(g) + ', ' + esc(hebDay(g)) + '</small></span></li>'; }).join('') + '</ul>');
      C.activeMessages(data, t, info.status.holy).filter(isMemorial).forEach(function (m) { h += msgHtml(m); });
      return h;
    }
  };

  /* ---------- ספירה לאחור לנץ — מתי, עד מתי ולאיזו שנייה: כמו במסך (LuachCore.countdownNow) ---------- */
  function count() {
    var c = data && C.countdownNow(data), el = $('cnt'), put = function (i, v) { if ($(i).innerHTML !== v) $(i).innerHTML = v; };
    if (!c) { el.hidden = true; return; }
    var left = Math.max(0, Math.ceil(c.left / 1000)), h = Math.floor(left / 3600), p = [C.pad(Math.floor(left % 3600 / 60)), C.pad(left % 60)], l = ['דקות', 'שניות'];
    if (h) { p.unshift(C.pad(h)); l.unshift('שעות'); }
    put('cntT', left ? 'עד ' + H(c.title) : H(c.title) + ' עכשיו');
    put('cntN', '<b>' + p.join('</b>:<b>') + '</b>'); put('cntL', '<span>' + l.join('</span><span>') + '</span>');
    put('cntA', H(c.title) + ' היום בשעה <b>' + hm(c.at) + '</b>');
    $('cntB').className = (left ? '' : 'done') + (h ? ' h' : '');
    // באפס הספרות מהבהבות כמה שניות, ואז הספירה נעלמת. בלי צליל
    $('cntN').style.visibility = !left && Math.floor(Date.now() / 500) % 2 ? 'hidden' : 'visible';
    el.hidden = false;
  }

  /* ---------- ציור ---------- */
  function draw() {
    var t = C.now();
    $('hm').textContent = hm(t); $('ss').textContent = ':' + C.pad(t.getSeconds());
    var off = q.get('sim') ? 'תצוגת בדיקה, לא השעה האמיתית' : tzBad() ? 'הטלפון לא מכוון לשעון ישראל, ולכן השעות כאן עלולות להיות שגויות' : (navigator.onLine === false || failed) && data ? 'אין חיבור לאינטרנט. מוצגים הזמנים האחרונים שנשמרו' : '';
    if ($('notice').textContent !== off) { $('notice').textContent = off; $('notice').hidden = !off; }
    if (!data) { if (failed) $('main').innerHTML = '<p class="wait">לא הצלחנו לטעון את הזמנים. בדקו את החיבור לאינטרנט, ננסה שוב בעוד רגע.</p>'; return; }
    var key = tab + C.hm(t) + t.getDate(); if (key === shown) return; shown = key;
    var info = C.dayInfo(data, t), s = data.settings, rl = String(s.rightText || '').split('\n').filter(function (x) { return x.trim(); });
    $('shul').textContent = heb(s.name) || 'לוח בית הכנסת'; $('rav').textContent = heb(rl[rl.length - 1] || '');
    // אחרי השקיעה התאריך העברי כבר של מחר — לכן "ליל חמישי" ולא "יום רביעי"
    var eve = !info.status.holy && t >= C.zmanimFor(data, t).shkia;
    $('date').textContent = (eve ? (t.getDay() === 6 ? 'מוצאי שבת' : 'ליל ' + DAYS[t.getDay() + 1]) : info.weekdayName) + ', ' + heb(info.hebDate);
    $('extra').textContent = [info.parasha].concat(info.eventNames).filter(Boolean).map(heb).join(' · ');
    try { $('main').innerHTML = V[tab](t, info); } catch (e) { console.error(e); $('main').innerHTML = '<p class="wait">משהו השתבש בהצגת הזמנים. ננסה שוב בעוד רגע.</p>'; }
  }
  function tzBad() { try { return new Date().getTimezoneOffset() !== ilOffset(); } catch (e) { return false; } }
  function ilOffset() { var n = new Date(); n.setMilliseconds(0); var p = {}; new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(n).forEach(function (x) { p[x.type] = +x.value; }); return (n - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)) / 6e4; }
  function go(x, keep) {
    tab = V[x] ? x : 'day'; shown = '';
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { if (b.dataset.t === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (!keep) { try { history.replaceState(null, '', location.pathname + location.search + '#' + tab); } catch (e) { } }
    draw(); window.scrollTo(0, 0);
  }
  $('nav').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) go(b.dataset.t); });
  $('main').addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

  /* ---------- התקנה כסמל ---------- */
  var ask = null, app = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  $('install').hidden = app;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; });
  window.addEventListener('appinstalled', function () { $('install').hidden = true; });
  $('install').onclick = function () {
    if (ask) { ask.prompt(); ask.userChoice.then(function () { ask = null; }); return; }
    var safari = ios && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent), br = ios ? 'ספארי' : 'כרום';
    // דפדפן פנימי של אפליקציה (וואטסאפ, פייסבוק) — שם בדרך כלל אי אפשר להוסיף סמל
    var inner = ios ? !/Safari\//.test(navigator.userAgent) : /; wv\)/.test(navigator.userAgent), steps = ios
      ? [safari ? 'נוגעים בכפתור השיתוף של הדפדפן: ריבוע עם חץ למעלה (לא בכפתור שבראש הדף). אם לא רואים אותו, קודם נוגעים בשלוש הנקודות.' : 'נוגעים בכפתור השיתוף ליד שורת הכתובת (ריבוע עם חץ למעלה).', 'גוללים ובוחרים <b>הוספה למסך הבית</b>.', 'נוגעים ב<b>הוספה</b>. הסמל יופיע בין האפליקציות.']
      : ['פותחים את תפריט הדפדפן (שלוש נקודות).', 'בוחרים <b>הוספה למסך הבית</b> או <b>התקנת האפליקציה</b>.', 'מאשרים. הסמל יופיע בין האפליקציות.'];
    if (inner) steps.unshift('הדף נפתח בתוך אפליקציה אחרת. נוגעים למטה ב<b>העתקת הקישור</b>, פותחים את ' + br + ' ומדביקים בשורת הכתובת.');
    $('shL').innerHTML = steps.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    $('shN').innerHTML = inner ? '' : 'פתחתם את הקישור מתוך וואטסאפ ואין <b>הוספה למסך הבית</b>? נוגעים כאן ב<b>העתקת הקישור</b>, פותחים את ' + br + ', מדביקים בשורת הכתובת ומתחילים שוב.';
    $('sheet').hidden = false; $('shX').focus();
  };

  /* ---------- שיתוף: רק פותח את חלון השיתוף של הטלפון, והאדם בוחר למי ---------- */
  var LINK = location.origin + location.pathname.replace(/index\.html$/, ''), tt = 0;
  function toast(x) { $('toast').textContent = x; $('toast').className = 'on'; clearTimeout(tt); tt = setTimeout(function () { $('toast').className = ''; }, 3500); }
  function copy() {
    var old = function () {
      var a = document.createElement('textarea'), ok = false; a.value = LINK; a.style.cssText = 'position:fixed;top:0;opacity:0'; a.setAttribute('readonly', ''); document.body.appendChild(a); a.select(); a.setSelectionRange(0, 999);
      try { ok = document.execCommand('copy'); } catch (e) { } a.remove();
      if (ok) toast('הקישור הועתק'); else window.prompt('הקישור לדף:', LINK);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(LINK).then(function () { toast('הקישור הועתק'); }, old); else old();
  }
  $('share').onclick = function () {
    var name = heb(data && data.settings.name) || 'בית הכנסת';
    if (!navigator.share) return copy();
    navigator.share({ title: name, text: 'זמני התפילות, זמני היום והשיעורים של ' + name, url: LINK }).catch(function (e) { if (e && e.name !== 'AbortError') copy(); });
  };
  $('shC').onclick = copy;
  function close() { $('sheet').hidden = true; $('install').focus(); }
  $('shX').onclick = close;
  $('sheet').addEventListener('click', function (e) { if (e.target === this) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('sheet').hidden) close(); });

  /* ---------- הפעלה ---------- */
  if ('serviceWorker' in navigator) {
    // גרסה חדשה של הדף: נטענת לבד, גם אם האפליקציה נשארה פתוחה ברקע
    var had = !!navigator.serviceWorker.controller, reg = null, done = false;
    navigator.serviceWorker.register('sw.js').then(function (r) { reg = r; }).catch(function (e) { console.error(e); });
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (had && !done) { done = true; location.reload(); } had = true; });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && reg) reg.update().catch(function () { }); });
  }
  go(location.hash.slice(1), true); load();
  setInterval(draw, 1000);
  setInterval(count, 250);
  setInterval(load, 10 * 6e4);
  setInterval(function () { if (failed) load(); }, 2e4);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  window.addEventListener('online', load);
})();
