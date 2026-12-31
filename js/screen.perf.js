/* לוח בית כנסת — מנוע המסך */
(function () {
  'use strict';
  const C = window.LuachCore;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const params = new URLSearchParams(location.search);
  if (params.get('sim')) C.setSimulated(params.get('sim'));
  const PREVIEW = params.get('preview') === '1';
  const FORCE = params.get('screen'); // להצגת מסך מסוים בתצוגה מקדימה

  let data = C.defaultData();
  let queue = [], qi = -1, slotEnd = 0, slotStart = 0, subTimer = null, errors = 0;
  const startedAt = Date.now();

  /* ---------- התאמת גודל ---------- */
  // מסך צר יותר מטלוויזיה (אייפד 4:3, טלפון): המסך נעשה גבוה יותר וממלא את כל הגובה, בלי פסים שחורים.
  // בטלוויזיה 16:9 — בדיוק כמו קודם. ‎?tall=0 מחזיר את המסך הרגיל עם פסים.
  const TALL = params.get('tall') !== '0';
  function fit() {
    const st = $('stage');
    let H = 1080;
    if (TALL && innerWidth / innerHeight < 1.7) H = Math.min(1440, Math.round(1920 * innerHeight / innerWidth));
    st.style.height = H + 'px';
    document.documentElement.classList.toggle('tall', H > 1080);
    // כמה גובה נוסף יש למסך הגבוה — לפי זה העץ גדל לגובה (בטלוויזיה 0)
    const ex = H - 1080;
    st.style.setProperty('--ex', ex + 'px');
    // העץ מקבל את רוב הגובה הנוסף (השלט התחתון נשאר בגודל של הטלוויזיה) — כך אין רווח ריק מתחת לעץ
    const ky = (616 + ex * .8) / 616;
    st.style.setProperty('--ky', ky.toFixed(4));
    // גודל הכתב בעלים: כמה שיותר גדול, אבל ששלוש השורות ייכנסו בגובה הלוחית (152 כפול ky, פחות הריפוד)
    st.style.setProperty('--kf', Math.max(.9, Math.min(1.5, (152 * ky - 18) / 158)).toFixed(4));
    st.style.setProperty('--cs', (.84 + Math.min(ex, 360) / 360 * .51).toFixed(4)); // הנרות במסך השמות גדלים עם הגובה
    const mn = $('main'); st.style.setProperty('--mt', mn.offsetTop + 'px'); st.style.setProperty('--mb', Math.max(0, H - mn.offsetTop - mn.offsetHeight) + 'px'); // כמה המסך רחוק מלמעלה ומלמטה
    const s = Math.min(innerWidth / 1920, innerHeight / H);
    st.style.transform = `translate(-50%,-50%) scale(${s})`;
  }
  // גודל המסך השתנה — שוכחים את הגדלים שהותאמו ומודדים מחדש
  addEventListener('resize', () => {
    fit();
    document.querySelectorAll('.fit').forEach(el => { delete el.dataset.fs; el.style.fontSize = ''; });
    requestAnimationFrame(() => autofit());
  });
  fit();

  /* ---------- לכל סוג יום מסך משלו: צבע, תמונת רקע וכותרת גדולה (31.12.2026) ---------- */
  // הצבע של היום (הפסים למעלה ולמטה, הכותרות). הצבעים עצמם ב-screen.css: ‎.m-xxx
  const KEY_MODE = { rh1: 'rosh', rh2: 'rosh', erev_kippur: 'kippur', kippur: 'kippur', sukkot: 'sukkot', chm_sukkot: 'sukkot', hoshana: 'sukkot', shmini: 'simchat',
    chanukah: 'chanukah', tubishvat: 'tubishvat', purim: 'purim', shushan: 'purim', pesach: 'pesach', chm_pesach: 'pesach', pesach7: 'pesach', lagbaomer: 'lagbaomer', shavuot: 'shavuot',
    atzmaut: 'atzmaut', yerushalayim: 'atzmaut', shoah: 'tzom', zikaron: 'tzom', gedalia: 'tzom', tevet10: 'tzom', esther: 'tzom', tamuz17: 'tzom', av9: 'tzom', rosh_chodesh: 'rc' };
  // התמונה של כל יום (img/rega). אם אין — רואים את הבתים של ירושלים לפי שעת היום
  const MODE_PIC = { rosh: 'rosh', kippur: 'kippur', sukkot: 'sukkot', simchat: 'simchat', tubishvat: 'tubishvat', purim: 'purim', pesach: 'pesach', lagbaomer: 'lagbaomer', shavuot: 'shavuot', atzmaut: 'atzmaut', tzom: 'tisha' };
  const CHAG_NAME = { rosh: ['ראש השנה', 'שנה טובה ומתוקה'], kippur: ['יום הכיפורים', 'גמר חתימה טובה'], sukkot: ['חג הסוכות', 'מועדים לשמחה'], simchat: ['שמחת תורה', 'מועדים לשמחה'], pesach: ['חג הפסח', 'חג כשר ושמח'], shavuot: ['חג השבועות', 'חג שמח'] };
  const modeOfKeys = keys => { const k = (keys || []).find(x => KEY_MODE[x]); return k ? KEY_MODE[k] : ''; };
  const noonInfo = (t, add) => { const d = C.addDays(C.dateOnly(t), add || 0); d.setHours(12, 0, 0, 0); return C.dayInfo(data, d); };
  // השבת או החג של היום כבר יצאו — מראים את היום הבא
  const holyEnded = info => !info.status.holy && info.t.getHours() >= 12 && noonInfo(info.t).status.holy;
  const modeOf = info => info.status.isChag ? (modeOfKeys(info.keys) || 'sukkot') : info.status.isShabbat ? 'shabbat' : (modeOfKeys(info.keys) || 'chol');
  function dayMode(info) {
    if (info.status.holy) return modeOf(info);
    if (info.t.getHours() >= 12) { // ערב שבת וערב חג מהצהריים, וגם מוצאי שבת וחג
      const tm = noonInfo(info.t, 1);
      if (tm.status.holy || holyEnded(info)) return modeOf(tm);
    }
    return modeOf(info);
  }
  // הרקע לפי שעת היום: בוקר, יום, ערב, לילה (בלי שמש, ירח וכוכבים — רק צבע השמיים והאור)
  function regaOf(info) {
    const z = C.zmanimFor(data, info.t), t = info.t.getTime(), m = 60000;
    if (t < z.alot.getTime()) return 'night';
    if (t < z.netz.getTime() + 180 * m) return 'morning';
    if (t < z.shkia.getTime() - 40 * m) return 'day';
    if (t < z.tzeit.getTime() + 15 * m) return 'evening';
    return 'night';
  }
  // תמונת הרקע היא חלק מהמסך עצמו וזזה איתו. טוענים ומפענחים אותה מראש, לפני שהמסך מוצג. תמונה שלא נטענה: קיר האבן
  let B = null; // המסך שנבנה עכשיו (prepare)
  const setBg = name => { if (B) B.pic = name ? `img/rega/${name}.jpg` : ''; };
  const startTimer = (fn, ms) => { if (B) B.start.push(() => { subTimer = setInterval(fn, ms); }); };
  const v2Title = (h, sm, ev) => `<div class="v2-title"><b>${esc(h)}${ev ? ` <i>${esc(ev)}</i>` : ''}</b>${sm ? `<small>${esc(sm)}</small>` : ''}</div>`;
  const evNames = info => info.eventNames.filter(n => !/שבת|פרשת/.test(n));

  // יום חול: תפילות היום בגדול, ולידן "התפילה הבאה" והשיעור — כמו באפליקציה
  function v2Weekday(info) {
    const now = info.t.getTime(), ended = holyEnded(info);
    const base = ended ? noonInfo(info.t, 1) : info;
    const d = info.status.holy ? info.status.holyDate : base.t;
    const pr = C.withFast(data, d, C.itemsForDate(data, 'prayers', d));
    const isPr = p => p.at && !/הצום|הדלקת/.test(p.name); // תחילת הצום וסיומו אינם תפילה
    let nx = pr.filter(p => isPr(p) && p.at.getTime() >= now - 5 * 60000)[0], when = ended ? 'התפילה הבאה מחר' : 'התפילה הבאה';
    if (!nx) { nx = C.itemsForDate(data, 'prayers', C.addDays(C.dateOnly(d), 1)).filter(isPr)[0]; when = 'התפילה הבאה מחר'; }
    // שיעורים: של היום; אם אין היום — של היום הקרוב שיש בו שיעור
    let ls = C.itemsForDate(data, 'lessons', d), lsT = ended ? 'שיעורי ' + base.weekdayName : 'שיעורי תורה';
    if (!ls.length) for (let i = 1; i <= 7 && !ls.length; i++) {
      const nd = C.addDays(C.dateOnly(d), i);
      ls = C.itemsForDate(data, 'lessons', nd);
      lsT = nd.getDay() === 6 ? 'שיעורי שבת' : 'שיעור ' + (i === 1 && !ended ? 'מחר' : 'ביום ' + ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי'][nd.getDay()]);
    }
    if (ls.length === 1 && /^שיעור (ראשון|שני)$/.test(ls[0].name)) ls = [Object.assign({}, ls[0], { name: 'שיעור' })];
    ls = ls.slice(0, 2);
    const tch = ls.map(x => x.teacher || '').filter((x, i, a) => a.indexOf(x) === i), teach = tch.length === 1 ? tch[0] : '';
    const title = ended ? (noonInfo(info.t).status.isChag ? 'מוצאי החג' : 'מוצאי שבת') : info.weekdayName;
    const ev = ended ? '' : (evNames(info)[0] || (info.t.getDay() === 5 && !info.status.holy ? 'ערב שבת קודש' : ''));
    const r = (n, t) => `<div class="r fit" data-min="40"><span class="n">${esc(n)}</span><span class="t">${C.hm(t)}</span></div>`;
    return v2Title(title, '', ev) + `<div class="cols pray-even v2-wd">
      <div class="panel"><h3>${ended ? 'תפילות ' + esc(base.weekdayName) : 'תפילות היום'}</h3>${rowsHtml(pr)}</div>
      <div class="v2-side${ls.length > 1 ? ' two' : ''}">
        ${nx ? `<div class="panel v2-next${nx.desc ? ' wd' : ''}"><div class="l">${when}</div><div class="bd">${r(nx.name, nx.at)}${nx.desc ? `<div class="d">${esc(nx.desc)}</div>` : ''}</div></div>` : ''}
        ${ls.length ? `<div class="panel v2-les"><h3>${esc(lsT)}</h3><div class="bd">${ls.map(x => r(x.name, x.at)).join('')}${teach ? `<div class="d fit" data-min="30">${esc(teach)}</div>` : ''}</div></div>` : ''}
      </div></div>`;
  }

  // מסך עם תמונה בצד ורשימה אחת גדולה. רשימה ארוכה מתחלקת לחלקים שמתחלפים, כדי שהאותיות יישארו גדולות
  const chunk = (h, rows, max) => {
    if (rows.length <= max) return [{ h, rows }];
    const n = Math.ceil(rows.length / max), per = Math.ceil(rows.length / n), out = [];
    for (let i = 0; i < n; i++) out.push({ h, rows: rows.slice(i * per, (i + 1) * per) });
    return out;
  };
  const v2Row = (n, sb, t, hi) => `<li${hi ? ' class="next"' : ''}><span class="nm">${esc(n)}${sb ? ` <em class="inl">${esc(sb)}</em>` : ''}</span><span class="tm">${C.hm(t)}</span></li>`;
  const srtH = L => L.sort((x, y) => (x.at ? x.at.getTime() : 0) - (y.at ? y.at.getTime() : 0)).map(x => x.h);
  function v2Side(info, type) {
    if (type === 'holiday') {
      const up = C.upcomingHoliday(data, info.t); if (!up) return null;
      const m = KEY_MODE[up.key] || 'chol', fast = ['tevet10', 'esther', 'tamuz17', 'gedalia', 'av9'].includes(up.key);
      const when = up.daysLeft === 1 ? 'מחר' : up.daysLeft === 2 ? 'בעוד יומיים' : `בעוד ${up.daysLeft} ימים`;
      const heb = new C.H.HDate(up.date).renderGematriya(true).replace(/ [^ ]+$/, '');
      // אלה תפילות של יום אחר — הכותרת אומרת של איזה יום, אף פעם לא "תפילות היום"
      const wd = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'][up.date.getDay()];
      const head = fast ? 'תפילות הצום' : m === 'kippur' ? 'תפילות יום הכיפורים' : CHAG_NAME[m] ? 'תפילות החג' : `תפילות ${wd} · ${C.pad(up.date.getDate())}/${C.pad(up.date.getMonth() + 1)}`;
      return { mode: m, pic: MODE_PIC[m], title: up.name, sub: when + ' · ' + heb, parts: chunk(head, rowsList(up.items), 6) };
    }
    if (info.status.isChag) {
      // סוף החג: היום הקדוש האחרון ברצף
      const d = info.status.holyDate, m = modeOf(info), nm = CHAG_NAME[m] || [evNames(info)[0] || 'חג שמח', 'מועדים לשמחה'];
      let last = d;
      for (let i = 1; i < 4; i++) { const n = noonInfo(d, i); if (n.status.holy) last = C.dateOnly(n.t); else break; }
      const z = C.zmanimFor(data, last), end = data.settings.havdalahMode === 'rt' ? z.rt : z.havdalah;
      // שורת "צאת החג" רק ביום שבו החג באמת יוצא, ולפי סדר השעות
      const its = C.itemsForDate(data, 'prayers', d), cut = end.getTime() - 60000, li = rowsList(its);
      const rows = +last === +C.dateOnly(d)
        ? srtH(its.map((p, i) => ({ at: p.at, h: li[i] })).concat([{ at: new Date(cut), h: v2Row('צאת החג', '', end) }]))
        : li;
      return { mode: m, pic: MODE_PIC[m], title: info.keys.includes('pesach7') ? 'שביעי של פסח' : nm[0], sub: info.status.isShabbat ? 'שבת קודש · ' + nm[1] : nm[1], parts: chunk(m === 'kippur' ? 'תפילות היום' : 'תפילות החג', rows, 7) };
    }
    // שבת: שלושה חלקים, לכל אחד כותרת אחת — ערב שבת, יום השבת, מוצאי שבת. בשבת עצמה בלי ערב שבת
    const sh = C.shabbatInfo(data, info.t), hav = sh.havdalah, end = data.settings.havdalahMode === 'rt' ? sh.rt : hav;
    const srt = L => L.sort((x, y) => (x.at || 0) - (y.at || 0)).map(x => x.h);
    const after = p => p.at && hav && (p.at >= hav - 60000 || /מוצ|צאת/.test(p.name));
    const fri = [{ at: sh.candle, h: v2Row('הדלקת נרות', '', sh.candle, true) }];
    try { if (C.chanukahCandles(data, new Date(sh.candle.getTime() - 60000))) { const ct = new Date(sh.candle.getTime() - (+data.settings.chanukahFriMinutes || 10) * 60000); fri.push({ at: ct, h: v2Row('הדלקת נרות חנוכה', '', ct, true) }); } } catch (e) { }
    sh.friItems.forEach(p => fri.push({ at: p.at, h: v2Row(p.name, '', p.at) }));
    const day = sh.satItems.filter(p => !after(p)).map(p => ({ at: p.at, h: v2Row(p.name, p.desc, p.at) }))
      .concat(sh.satLessons.map(p => ({ at: p.at, h: v2Row(p.name, (p.teacher || '').length <= 14 ? p.teacher : '', p.at) })));
    const out = [{ at: new Date(end.getTime() - 60000), h: v2Row('צאת השבת', '', end, true) }, { at: sh.rt, h: v2Row('רבנו תם', '', sh.rt) }]
      .concat(sh.satItems.filter(after).map(p => ({ at: p.at, h: v2Row(p.name, '', p.at) })));
    // הכול יחד על מסך אחד, בלי להתחלף: מימין ערב שבת ומתחתיו מוצאי שבת, משמאל יום השבת. בשבת עצמה בלי ערב שבת (31.12.2026)
    const cards = (info.status.holy ? [] : [{ h: 'ערב שבת', rows: srt(fri) }]).concat([{ h: 'מוצאי שבת', rows: srt(out) }]);
    const parts = [{ side: cards, main: { h: 'יום השבת', rows: srt(day) } }];
    const satEv = sh.parasha ? [] : evNames(noonInfo(sh.sat)).slice(0, 1);
    const near = info.status.holy || (info.t.getDay() === 5);
    return { mode: 'shabbat', pic: 'shabbat', title: near ? 'שבת קודש' : 'שבת הקרובה', sub: [sh.parasha].concat(satEv, sh.special).filter(Boolean).join(' · '), parts };
  }
  function v2SideHtml(info, type, i) {
    const s = v2Side(info, type); if (!s) return null;
    setBg(s.pic || regaOf(info));
    if (B) B.mode = 'm-' + s.mode; // לכל מסך צבע אחד
    const p = s.parts[(+i || 0) % s.parts.length];
    if (p.main) {
      const card = c => `<div class="panel" style="flex-grow:${c.rows.length + 1}"><h3>${esc(c.h)}</h3><div class="fit list-box" data-min="40"><ul class="rows">${c.rows.join('')}</ul></div></div>`;
      const right = info.status.holy ? card(p.main) : `<div class="v2-stack">${p.side.map(card).join('')}</div>`, left = info.status.holy ? card(p.side[0]) : card(p.main);
      return `<div class="v2-shab shab-day m-${s.mode}">${v2Title(s.title, s.sub)}<div class="cols v2-pair${info.status.holy ? ' today' : ''}">${right}${left}</div></div>`;
    }
    return `<div class="v2-tab shab-day m-${s.mode}">${v2Title(s.title, s.sub)}
      <div class="panel"><h3>${esc(p.h)}</h3><div class="fit list-box" data-min="40"><ul class="rows">${p.rows.join('')}</ul></div></div></div>`;
  }

  const CANDLE = cls => `<div class="candle ${cls || ''}"><div class="glow"></div><div class="flame"></div><div class="wick"></div><div class="wax"></div></div>`;
  // הבהוב טבעי של הלהבה
  setInterval(() => {
    if (moving) return;
    document.querySelectorAll('.candle:not(.nc)').forEach(c => {
      const f = c.querySelector('.flame'), g = c.querySelector('.glow');
      if (!f) return;
      const k = c.classList.contains('lc') ? 0.45 : 1; // נרות קטנים בעלים — הבהוב עדין
      const sy = 1 + (Math.random() - 0.5) * 0.24 * k, sx = 1 + (Math.random() - 0.5) * 0.12 * k, sk = (Math.random() - 0.5) * 7 * k;
      f.style.setProperty('--sy', sy.toFixed(3)); f.style.setProperty('--sx', sx.toFixed(3)); f.style.setProperty('--sk', sk.toFixed(1) + 'deg');
      if (g) g.style.setProperty('--g', (0.7 + Math.random() * 0.3).toFixed(2));
    });
  }, 110);
  // הקטנת גופן אוטומטית אם רשימה ארוכה לא נכנסת
  function autofit(root) {
    nameSizes();
    // קודם קוראים את כל הגדלים, אחר כך כותבים, ורק אז מודדים — כך הדפדפן מסדר את המסך פעם אחת ולא עשרות פעמים
    const els = Array.prototype.slice.call(((root && root.querySelectorAll) ? root : document).querySelectorAll('.fit'));
    const sizes = els.map(el => parseFloat(el.dataset.fs || getComputedStyle(el).fontSize));
    els.forEach((el, i) => { el.dataset.fs = sizes[i]; if (el.style.fontSize !== sizes[i] + 'px') el.style.fontSize = sizes[i] + 'px'; });
    // רשימה: מודדים את השורות עצמן. scrollHeight סופר גם אוויר ריק מתחת לאותיות, ואז הכתב יוצא קטן סתם
    const tall = el => el.classList.contains('list-box') && el.firstElementChild ? el.firstElementChild.offsetHeight : el.scrollHeight;
    const over = el => tall(el) > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2;
    els.forEach((el, i) => {
      const mn = +(el.dataset.min || 30);
      if (sizes[i] <= mn || !over(el)) return;
      // חיפוש בינארי של הגודל הגדול ביותר שנכנס — כמה מדידות במקום עשרות
      let lo = mn, hi = sizes[i];
      while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (mid <= lo) break; el.style.fontSize = mid + 'px'; if (over(el)) hi = mid; else lo = mid; }
      el.style.fontSize = lo + 'px';
    });
  }

  // הגופנים נטענים אחרי ההצגה הראשונה — אז מודדים שוב, כדי ששום דבר לא ייחתך
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(() => autofit()));
  addEventListener('load', () => setTimeout(() => autofit(), 300));
  // גופן שהגיע מאוחר (רק כשהטקסט הראשון הופיע) — מודדים שוב, אחרת הסיבוב הראשון קטן מדי
  try { document.fonts.addEventListener('loadingdone', () => requestAnimationFrame(() => autofit())); } catch (e) { }

  /* ---------- כותרת ---------- */
  function renderHeader(info) {
    const s = data.settings;
    const logo = $('logo');
    if (s.logo) { if (logo.getAttribute('src') !== s.logo) logo.src = s.logo; logo.hidden = false; } else logo.hidden = true;
    // ימין: שם בית הכנסת + רב בית הכנסת (השם בצהוב, התואר בלבן)
    const rl = String(s.rightText || '').split('\n').map(x => x.trim()).filter(Boolean);
    const rav = rl.length ? rl[rl.length - 1] : '';
    const ravHtml = rav ? esc(rav).replace(/^((?:בראשות\s+)?(?:הרב הגאון|הגאון|הרב)?)\s*(.*?)\s*(שליט(?:&quot;|״|")א|זצ(?:&quot;|״|")ל|הי(?:&quot;|״|")ו)?$/, (m0, a, b, c) => `${a ? `<span class="w">${a}</span> ` : ''}<span class="g">${b}</span>${c ? ` <span class="w">${c}</span>` : ''}`) : '';
    let ch0 = false;
    // מחליפים רק כשהתוכן באמת השתנה. אחרת הגודל המותאם נמחק בכל מעבר מסך, ובאייפד הישן רואים לרגע כותרת גדולה ושבורה
    const put = (el, html, txt) => { if (!el || el._h === html) return; el._h = html; if (txt) el.textContent = html; else el.innerHTML = html; ch0 = true; };
    put($('shulName'), `<div class="fl fl-main">${esc(s.name || '')}</div>` + (rl.length > 1 ? `<div class="fl-sub">${esc(rl.slice(0, -1).join(' ').replace(/:?\s*$/, '').replace(/^(?!בראשות$)(.+)$/, '$1:'))}</div>` : '') + (rav ? `<div class="fl fl-rav">${ravHtml}</div>` : ''));
    put($('rightText'), '', true);
    // שמאל: הקדשת המסך — שתי שורות באותו רוחב
    put($('leftText'), String(s.leftText || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => `<div class="fl">${esc(x)}</div>`).join(''));
    const g = info.t;
    const dayN = holyEnded(info) && g.getDay() === 6 ? 'מוצאי שבת' : info.weekdayName; // אחרי צאת השבת
    put($('dateLine'), `${dayN} · ${info.hebDate} · ${C.pad(g.getDate())}/${C.pad(g.getMonth() + 1)}/${g.getFullYear()}`, true);
    const ch = C.chanukahCandles(data, info.t);
    const events = info.eventNames.map(n => /^(ערב )?חנוכה/.test(n) && ch ? 'חנוכה · ' + ch.label : n);
    put($('parashaLine'), [info.parasha, C.haftaraFor(data, info.t)].concat(events).filter(Boolean).map(esc).join('<span class="sep"> · </span>'));
    // פס תחתון: זמני התפילות של היום רצים משמאל לימין, ואחריהם פרטי היום
    let pr = [];
    try { pr = C.itemsForDate(data, 'prayers', info.t).filter(p => p.at).sort((a, b) => a.at - b.at).map(p => `${p.name}${p.desc && p.desc.length < 14 ? ' (' + p.desc + ')' : ''} ${C.hm(p.at)}`); } catch (e) { }
    const det = C.dayDetails(data, info).filter(x => !info.eventNames.includes(x));
    const parts = pr.length ? ['תפילות היום: ' + pr.join('  •  ')] : det; // רק תפילות
    const tk = parts.join('    ◆    ') || (s.name || '');
    const T = $('ticker');
    if (T.dataset.txt !== tk) {
      T.dataset.txt = tk;
      tickerBuild(T, `<span class="tk-item">${esc(tk)}</span><span class="tk-gap">◆</span>`);
    }
    // מתאימים מיד, באותו רגע, לפני שהדפדפן מצייר (באייפד הישן requestAnimationFrame מגיע לפעמים אחרי ציור)
    if (ch0) fitHeaderLines();
  }
  // בורחת השורה התחתונה: יחידה שרוחבה לפחות כרוחב הפס, פעמיים, וזזה בדיוק ביחידה אחת בכל סיבוב —
  // כך אין אף פעם חור או קפיצה. מודדים שוב כשהגופנים נטענים ובסוף כל סיבוב.
  let tkN = 0;
  function tickerBuild(T, one) {
    T._tkOne = one;
    T.innerHTML = `<div class="tk-run"><span class="tk-u">${one}</span></div>`;
    const w1 = T.firstChild.firstChild.offsetWidth || 1;
    const k = Math.max(1, Math.ceil((T.clientWidth + 2) / w1));
    T._tkK = k;
    const unit = `<span class="tk-u">${one.repeat(k)}</span>`;
    T.innerHTML = `<div class="tk-run">${unit}${unit}</div>`;
    tickerAnim(T);
  }
  function tickerAnim(T) {
    const run = T.firstChild; if (!run) return;
    const W = run.firstChild.offsetWidth; if (!W) return;
    T._tkW = W;
    const name = 'tkm' + (++tkN);
    let st = document.getElementById('tkstyle');
    if (!st) { st = document.createElement('style'); st.id = 'tkstyle'; document.head.appendChild(st); }
    st.textContent = `@keyframes ${name} { from { -webkit-transform: translateX(${-W}px); transform: translateX(${-W}px); } to { -webkit-transform: translateX(0); transform: translateX(0); } }
@-webkit-keyframes ${name} { from { -webkit-transform: translateX(${-W}px); } to { -webkit-transform: translateX(0); } }`;
    const a = `${name} ${(Math.max(30, W / 60)).toFixed(2)}s linear infinite`;
    run.style.webkitAnimation = a; run.style.animation = a;
  }
  function tickerCheck() {
    const T = $('ticker'); if (!T || !T.firstChild || !T._tkOne) return;
    const run = T.firstChild, W = run.firstChild.offsetWidth;
    const w1 = W / (T._tkK || 1);
    if (Math.ceil((T.clientWidth + 2) / w1) > (T._tkK || 1)) { tickerBuild(T, T._tkOne); return; }
    if (Math.abs(W - (T._tkW || 0)) > .5) tickerAnim(T);
  }
  (function () {
    const T = $('ticker'); if (!T) return;
    const it = e => { if (e.target && e.target.classList && e.target.classList.contains('tk-run')) tickerCheck(); };
    T.addEventListener('animationiteration', it); T.addEventListener('webkitAnimationIteration', it);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(tickerCheck, 50));
    window.addEventListener('load', () => setTimeout(tickerCheck, 300));
  })();
  // כל השורות בצד באותו רוחב
  function fitHeaderLines() {
    const pl = $('parashaLine'), top = $('top'); pl.style.fontSize = ''; pl.style.whiteSpace = 'nowrap';
    top.style.setProperty('--hc', '1060px');
    let fs = 42; while (pl.scrollWidth > pl.clientWidth + 1 && fs > 24) { fs -= 1; pl.style.fontSize = fs + 'px'; }
    // שתי השורות בכל צד — בדיוק באותו רוחב (מודדים בעותק נסתר, בלי הבהוב)
    const meas = document.createElement('span');
    meas.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:40px;left:-9999px;top:0';
    $('stage').appendChild(meas);
    // האמצע תופס רק את הרוחב שהוא צריך, וכל השאר לכיתוב בצדדים — שיהיה גדול ויראו מרחוק
    let mid = 0;
    [$('dateLine'), pl].forEach(el => {
      const c = getComputedStyle(el);
      meas.style.fontFamily = c.fontFamily; meas.style.fontWeight = c.fontWeight; meas.style.fontSize = c.fontSize; meas.innerHTML = el.innerHTML;
      mid = Math.max(mid, meas.offsetWidth);
    });
    const TARGET = Math.round(Math.max(390, Math.min(500, (1860 - mid) / 2 - 40)));
    top.style.setProperty('--hc', (1860 - 2 * TARGET - 20) + 'px');
    ['#shulName'].forEach(sel => {
      document.querySelectorAll(sel + ' .fl').forEach(el => {
        meas.style.fontFamily = getComputedStyle(el).fontFamily; meas.style.fontWeight = getComputedStyle(el).fontWeight;
        meas.style.fontSize = '40px'; meas.innerHTML = el.innerHTML;
        const w = meas.offsetWidth || 1;
        const fs = Math.max(20, Math.min(110, 40 * TARGET / w)).toFixed(1) + 'px';
        if (el.style.fontSize !== fs) el.style.fontSize = fs;
        el.style.whiteSpace = 'nowrap'; el.style.display = 'block';
      });
    });
    // צד שמאל — שתי השורות באותו רוחב בדיוק, וקצת צר מצד ימין כדי שהגודל יהיה דומה
    const LEFT_W = TARGET;
    document.querySelectorAll('#leftText .fl').forEach(el => {
      meas.style.fontFamily = getComputedStyle(el).fontFamily; meas.style.fontWeight = getComputedStyle(el).fontWeight;
      meas.style.fontSize = '40px'; meas.innerHTML = el.innerHTML;
      const w = meas.offsetWidth || 1;
      const v = Math.max(20, Math.min(90, 40 * LEFT_W / w)).toFixed(1) + 'px';
      if (el.style.fontSize !== v) el.style.fontSize = v;
      el.style.whiteSpace = 'nowrap'; el.style.display = 'block';
    });
    meas.remove();
  }
  // אחרי שהגופנים נטענו — למדוד שוב
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitHeaderLines());
  addEventListener('load', () => setTimeout(fitHeaderLines, 300));
  setInterval(() => { try { fitHeaderLines(); } catch (e) { } }, 15000);
  function tickClock() {
    const t = C.now();
    let h = t.getHours();
    if (!data.settings.clock24) h = h % 12 || 12;
    $('hhmm').textContent = C.pad(h) + ':' + C.pad(t.getMinutes());
    $('ss').textContent = C.pad(t.getSeconds());
  }

  /* ---------- בניית סדר המסכים ---------- */
  const SIDE = ['shabbat', 'holiday'];
  let forceN = 0;
  function buildQueue() {
    const info = C.dayInfo(data);
    const holy = info.status.holy;
    const list = [];
    (data.screens || []).forEach(sc => {
      if (!sc.on) return;
      if (holy && !sc.shabbat) return;
      if (!hasContent(sc.type, info)) return;
      // שבת וחג: כל חלק של הרשימה הוא מסך בתור
      const n = SIDE.includes(sc.type) ? (v2Side(info, sc.type) || { parts: [1] }).parts.length : 1;
      if (sc.type === 'shabbat' && n === 1) { list.push(Object.assign({}, sc, { seconds: Math.max(30, +sc.seconds || 0) })); return; } // הרבה שורות על מסך אחד — יותר זמן לקרוא
      for (let i = 0; i < n; i++) list.push(n > 1 ? Object.assign({}, sc, { part: i, seconds: Math.max(8, Math.round((+sc.seconds || 20) / 2)) }) : sc);
    });
    if (!list.length) list.push({ type: "clock", seconds: 30 });
    if (PREVIEW) window.__queue = list.map(x => x.type);
    return list;
  }
  function hasContent(type, info) {
    switch (type) {
      case 'messages': return C.activeMessages(data, info.t, info.status.holy).length > 0;
      case 'iluy': return (data.iluy || []).filter(e => !e.hidden).length > 0;
      case 'parnasim': return parnasimNow().length > 0;
      case 'holiday': return !!C.upcomingHoliday(data, info.t);
      case 'chanukah': return !!C.chanukahCandles(data, info.t);
      case 'yahrzeit': return C.iluyForNow(data, info.t).week.length > 0;
      default: return true;
    }
  }
  function parnasimNow() {
    const today = C.dateOnly(C.now());
    const iso = `${today.getFullYear()}-${C.pad(today.getMonth() + 1)}-${C.pad(today.getDate())}`;
    const all = (data.parnasim || []).filter(p => !p.hidden && p.text);
    const todays = all.filter(p => p.date === iso);
    return todays.length ? todays : all.filter(p => !p.date);
  }

  /* ---------- סיבוב: כל מסך נבנה מראש, ומתחלף רק כשהוא מוכן לגמרי (31.12.2026) ----------
     המסך הבא נבנה כמה שניות לפני הזמן, מתחת למסך שרואים: הכתב מותאם והתמונה כבר מפוענחת. ברגע ההחלפה לא נשארת עבודה.
     מכשיר חדש: המסך כולו, עם הרקע שלו, זז כגוש אחד מצד לצד. בלי שקיפות, בלי מסכות, רק transform.
     מכשיר ישן, או מכשיר שלא עומד בקצב: החלפה נקייה ברגע אחד, כמו בלוח ניסן. */
  const LEAD = 3000, MOVE_MS = +(/[?&]mv=(\d+)/.exec(location.search)||[0,750])[1];
  let live = null, nxt = null, moving = false, slowMoves = 0;
  const keep = v => { try { if (v === undefined) return localStorage.getItem('luach_cut'); localStorage.setItem('luach_cut', v); } catch (e) { } return null; };
  let cut = params.get('move') ? params.get('move') === 'cut' : !!window.LUACH_LEGACY || keep() === '1';
  const inLive = sel => live && live.el.querySelector(sel);

  function prepare() {
    if (!queue.length || qi >= queue.length - 1) { queue = buildQueue(); qi = -1; }
    qi++;
    const sc = FORCE ? { type: FORCE, seconds: SIDE.includes(FORCE) && !params.get('part') ? 9 : 3600, part: params.get('part') ? params.get('part') - 1 : forceN++ } : queue[qi];
    const info = C.dayInfo(data);
    const P = { sc, secs: (+(/[?&]secs=(\d+)/.exec(location.search)||[0,0])[1]||Math.max(3,+sc.seconds||15)), start: [], pic: '', clock: false, ok: false, mode: 'm-' + dayMode(info) };
    B = P;
    let html;
    try { html = build(sc, info); } catch (e) { console.error(e); errors++; html = ''; }
    B = null;
    if (!html) return; // מסך שלא נבנה מדלגים עליו, ומה שרואים נשאר
    const d = P.el = document.createElement('div');
    d.className = 'sw sw-wait ' + P.mode;
    d.innerHTML = '<div class="sw-bg"></div><div class="screen">' + html + '</div>';
    if (live) live.el.classList.add('lg-out');
    if (window.lgQuiet) window.lgQuiet();
    $('main').appendChild(d);
    if (window.lgRun) window.lgRun();
    autofit(d);
    nxt = P;
    const done = () => requestAnimationFrame(() => setTimeout(() => { P.ok = true; }, live ? 400 : 0));
    if (!P.pic) { done(); return; }
    const im = new Image(); let once = false;
    const go = good => { if (once) return; once = true; if (good) { const g = d.firstChild; if (window.lgQuiet) window.lgQuiet(); g.classList.add('pic'); g.appendChild(im); } done(); };
    im.alt = ''; im.onload = () => { if (im.decode) im.decode().then(() => go(true), () => go(true)); else go(true); };
    im.onerror = () => go(false);
    setTimeout(() => go(false), 8000);
    im.src = P.pic;
  }

  function show() {
    const P = nxt, old = live;
    clearInterval(subTimer); subTimer = null;
    nxt = null; live = P; errors = 0;
    slotStart = Date.now(); slotEnd = slotStart + P.secs * 1000;
    document.body.classList.toggle('only-clock', P.clock);
    $('stage').className = P.mode;
    const begin = () => { P.start.forEach(f => f()); try { renderHeader(C.dayInfo(data)); } catch (e) { console.error(e); } };
    if (!old) { P.el.classList.remove('sw-wait'); begin(); return; }
    if (cut) { P.el.classList.remove('sw-wait'); old.el.remove(); begin(); return; }
    // הזזה: שני המסכים צמודים, קצה לקצה, ויוצאים לדרך באותו פריים
    moving = true; document.documentElement.classList.add('mv');
    P.el.classList.add('sw-from'); P.el.classList.remove('sw-wait'); void P.el.offsetWidth;
    let last = 0, slow = 0;
    const watch = t => { if (!moving) return; if (last && t - last > 50) slow++; last = t; requestAnimationFrame(watch); };
    requestAnimationFrame(() => requestAnimationFrame(t => {
      P.el.classList.add('sw-go'); old.el.classList.add('sw-go', 'sw-away'); P.el.classList.remove('sw-from');
      watch(t);
      setTimeout(() => {
        moving = false; document.documentElement.classList.remove('mv');
        P.el.classList.remove('sw-go'); old.el.remove(); begin();
        if (slow >= 3 && !params.get('move') && ++slowMoves >= 2) { cut = true; keep('1'); } // המכשיר לא עמד בקצב: מעכשיו החלפה נקייה
      }, MOVE_MS + 60);
    }));
  }

  function build(sc, info) {
    if (!SIDE.includes(sc.type)) setBg(['prayers', 'zmanim'].includes(sc.type) ? regaOf(info) : '');
    switch (sc.type) {
      case 'prayers': return v2Weekday(info);
      case 'shabbat': case 'holiday': return v2SideHtml(info, sc.type, sc.part) || screenClock(info);
      case 'iluy': return screenIluy(info, sc);
      case 'zmanim': return screenZmanim(info);
      case 'messages': return screenMessages(info, sc);
      case 'parnasim': return screenParnasim();
      case 'chanukah': return screenChanukah(info);
      case 'yahrzeit': return screenYahrzeit(info, sc);
      default: return screenClock(info);
    }
  }

  /* החלפת כיתוב בתוך מסך שעומד: הכיתוב החדש מוכן ומותאם כשהוא מוסתר, ואז הכול מתחלף ברגע אחד. אין רגע ריק ואין שני טקסטים יחד */
  const layer = h => `<div class="tx">${h}</div>`;
  function swapText(list) {
    list = list.filter(x => x[0]);
    if (!list.length || nxt || moving) return; // רגע לפני שהמסך מתחלף לא נוגעים
    const made = list.map(([host, html, full]) => {
      const d = document.createElement('div'); d.className = 'tx tx-new'; d.innerHTML = html;
      if (window.lgQuiet) window.lgQuiet();
      host.appendChild(d);
      narrow(d);
      if (full) { if (window.lgRun) window.lgRun(); autofit(d); }
      return d;
    });
    setTimeout(() => made.forEach(d => { const h = d.parentNode; if (!h) return; d.classList.remove('tx-new'); Array.prototype.slice.call(h.children).forEach(n => { if (n !== d && n.classList.contains('tx')) n.remove(); }); }), 80);
  }

  function rowsList(items) {
    const t = C.now().getTime(), today = C.dateOnly(C.now()).getTime();
    let marked = !!(items.length && items[0].at && C.dateOnly(items[0].at).getTime() !== today);
    return items.map(p => {
      // לא מעמעמים תפילות שעברו — הכל נשאר מלא; רק הקרובה מסומנת
      const nxt = !marked && p.at && p.at.getTime() >= t - 5 * 60000; if (nxt) marked = true;
      const allWeek = p.weekdays && [0, 1, 2, 3, 4].every(i => p.weekdays.includes(i));
      const days = (p.weekdays && p.weekdays.length && p.weekdays.length < 6 && !allWeek) ? 'בימים ' + p.weekdays.map(i => ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'][i]).join(' ') + ' בלבד' : '';
      const sub = [p.desc, days].filter(Boolean).join(' · ');
      const subH = sub ? (sub.length > 12 ? `<small>${esc(sub)}</small>` : ` <em class="inl">${esc(sub)}</em>`) : ''; // הערה ארוכה — בשורה קטנה מתחת
      return `<li class="${nxt ? 'next' : ''}"><span class="nm">${esc(p.name)}${subH}</span><span class="tm">${p.at ? C.hm(p.at) : ''}</span></li>`;
    });
  }
  function rowsHtml(items) {
    if (!items.length) return '<div class="empty">אין נתונים להיום</div>';
    return '<div class="fit list-box"><ul class="rows">' + rowsList(items).join('') + '</ul></div>';
  }

  /* עץ הזיכרון: עלים עם שמות + לוח תחתון לאזכרות השבוע */
  // 12 לוחיות גדולות בלי עץ: 3 שורות של 4, מימין לשמאל (right, top, width)
  const LEAVES = [70, 246, 422].reduce((L, y) => L.concat([0, 468, 936, 1404].map((x, i) => [x, y, 456, i < 2 ? 'r' : 'l'])), []);
  function treeSvg(used) {
    const W = 1832, H = 440, tx = W / 2, top = 300;
    const L = 'url(#bark)';
    // ענפים ראשיים קבועים
    let svg = `<path d="M${tx - 26},${top + 20} C${tx - 120},220 ${tx - 330},190 ${tx - 640},150" stroke="${L}" stroke-width="26" fill="none" stroke-linecap="round"/>
      <path d="M${tx + 26},${top + 20} C${tx + 120},220 ${tx + 330},190 ${tx + 640},150" stroke="${L}" stroke-width="26" fill="none" stroke-linecap="round"/>
      <path d="M${tx - 10},${top} C${tx - 30},200 ${tx - 10},120 ${tx},60" stroke="${L}" stroke-width="22" fill="none" stroke-linecap="round"/>
      <path d="M${tx - 320},190 C${tx - 420},120 ${tx - 520},90 ${tx - 560},70" stroke="${L}" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="M${tx + 320},190 C${tx + 420},120 ${tx + 520},90 ${tx + 560},70" stroke="${L}" stroke-width="14" fill="none" stroke-linecap="round"/>
      <path d="M${tx - 200},235 C${tx - 330},280 ${tx - 480},300 ${tx - 640},310" stroke="${L}" stroke-width="12" fill="none" stroke-linecap="round"/>
      <path d="M${tx + 200},235 C${tx + 330},280 ${tx + 480},300 ${tx + 640},310" stroke="${L}" stroke-width="12" fill="none" stroke-linecap="round"/>`;
    // עלים קטנים לקישוט
    const deco = [[-560, 60], [-470, 100], [-380, 140], [-660, 140], [-720, 175], [-600, 300], [-480, 292], [-260, 250], [-60, 70], [40, 40], [0, 30],
      [560, 60], [470, 100], [380, 140], [660, 140], [720, 175], [600, 300], [480, 292], [260, 250], [60, 70], [-150, 205], [150, 205]];
    deco.forEach(([dx, dy], i) => { const r = (i * 47) % 360; svg += `<ellipse cx="${tx + dx}" cy="${dy}" rx="26" ry="11" fill="${i % 2 ? '#8fa64a' : '#b9b65a'}" opacity=".9" transform="rotate(${r} ${tx + dx} ${dy})"/>`; });
    return `<svg class="tree-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs>
      <linearGradient id="bark" x1="0" x2="1"><stop offset="0" stop-color="#5a3a17"/><stop offset=".5" stop-color="#8f6230"/><stop offset="1" stop-color="#4d3114"/></linearGradient></defs>
      ${svg}<path d="M${tx - 80},${H} C${tx - 44},${H - 50} ${tx - 34},${H - 100} ${tx - 30},${top} L${tx + 30},${top} C${tx + 34},${H - 100} ${tx + 44},${H - 50} ${tx + 80},${H} Z" fill="url(#bark)"/></svg>`;
  }
  // נר נשמה — מנורת שמן מוזהבת עם להבה חיה
  const LAMP = `<div class="soul-lamp"><svg viewBox="0 0 300 190"><defs>
      <linearGradient id="lpG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f8e3a0"/><stop offset=".45" stop-color="#d4a640"/><stop offset="1" stop-color="#8a6416"/></linearGradient>
      <linearGradient id="lpH" x1="0" x2="1"><stop offset="0" stop-color="#8a6416"/><stop offset=".5" stop-color="#f8e3a0"/><stop offset="1" stop-color="#8a6416"/></linearGradient></defs>
      <ellipse cx="150" cy="44" rx="128" ry="18" fill="url(#lpH)"/>
      <path d="M22,44 Q30,118 150,124 Q270,118 278,44 Z" fill="url(#lpG)"/>
      <ellipse cx="150" cy="44" rx="112" ry="12" fill="#e9b93a"/><ellipse cx="150" cy="44" rx="112" ry="12" fill="rgba(255,240,170,.5)"/>
      <path d="M60,70 Q150,96 240,70" stroke="rgba(255,255,255,.45)" stroke-width="4" fill="none"/>
      <path d="M128,122 L118,150 L182,150 L172,122 Z" fill="url(#lpG)"/>
      <ellipse cx="150" cy="160" rx="66" ry="14" fill="url(#lpH)"/><ellipse cx="150" cy="172" rx="80" ry="12" fill="url(#lpG)"/>
      <rect x="146" y="22" width="8" height="22" rx="3" fill="#3a2a1a"/></svg>
    <div class="candle oilf lampf"><div class="glow"></div><div class="flame"></div></div></div>`;

  function screenIluy(info, sc) {
    const { week, always } = C.iluyForNow(data, info.t);
    const today = C.dateOnly(info.t);
    // נפטרו בשנה האחרונה — גם בלוח התחתון
    const recent = always.filter(e => { try { const g = new C.H.HDate(+e.hday, +e.hmonth, +e.hyear).greg(); return (today - g) / 864e5 <= 365 && g <= today; } catch (er) { return false; } });
    const featured = week.concat(recent);
    const others = always.filter(e => !recent.includes(e));
    const leavesList = others.length ? others : featured;
    const dateOf = e => { try { let t = new C.H.HDate(+e.hday, +e.hmonth, +e.hyear).renderGematriya(true); if (e.noYear) t = t.replace(/ [^ ]+$/, ''); return 'נלב"ע ' + t; } catch (er) { return ''; } };
    return namesScreen(leavesList, featured, week, dateOf);
  }

  /* מסך השמות, 12 שמות בכל פעם, 6 מכל צד (הבחירה של אליעזר 31.12.2026): הלוחיות והנרות עומדים במקום, רק הכיתוב מתחלף, הכול ברגע אחד.
     ממשיכים מהמקום שבו עצרנו בסיבוב הקודם. גרסאות קודמות: ענף backup-2026-12-31-before-12 (14), backup-2026-12-31-names4 (4) */
  let nmPage = +params.get('p') || 0, nmWeek = 0; // ?p=3 לבדיקה: להתחיל מקבוצה מסוימת
  // גודל אות אחד לכל השמות, ארוכים וקצרים, בכל הקבוצות: לפי השם הארוך ביותר ברשימה. כך גם לשורת "בן/בת", לתאריך ולשלט התחתון
  let nmAll = null, nmCtx = null;
  const nmName = e => (e.name || '').trim() + (e.suffix ? ' ' + e.suffix : '');
  const nmPar = e => e.parent ? `${e.gender === 'f' ? 'בת' : 'בן'} ${e.parent.trim()}${e.suffix ? '' : ' ז"ל'}` : '';
  // כל השמות באותו גודל. רק השורות הארוכות ביותר נעשות מעט צרות יותר (עד 14%), והגובה שלהן נשאר כמו של כולן
  const NAR = .86; let nmFit = null;
  function narrow(root) {
    if (!nmFit || !nmCtx) return;
    nmCtx.font = '900 100px Heebo, Arial, sans-serif';
    Array.prototype.forEach.call(root.querySelectorAll('.nt > div'), el => {
      const w = nmCtx.measureText(el.textContent).width / 100, k = nmFit[el.className] / w;
      el.style.transform = k < 1 ? `scaleX(${k.toFixed(3)})` : '';
    });
  }
  function nameSizes() {
    const box = document.querySelectorAll('.nx'); if (!box.length || !nmAll) return;
    nmCtx = nmCtx || document.createElement('canvas').getContext('2d');
    nmCtx.font = '900 100px Heebo, Arial, sans-serif';
    const widest = L => L.reduce((m, t) => Math.max(m, nmCtx.measureText(t).width / 100), 1);
    const a = nmAll, nx = box[box.length - 1], W = nx.offsetWidth, cell = nx.querySelector('.cell'), wk = nx.querySelector('.nx-week');
    const px = (n, v) => Array.prototype.forEach.call(box, b => b.style.setProperty(n, Math.floor(v) + 'px'));
    if (cell) {
      const cw = cell.offsetWidth, h = cell.offsetHeight - 26;
      const n = Math.min((cw - 48) / widest(a.names) / NAR, h / 2.8);
      const p = Math.min((cw - 116) / widest(a.pars) / NAR, n * .8), d = Math.min((cw - 116) / widest(a.dates) / NAR, n * .76);
      px('--n1', n); px('--n2', p); px('--n3', d);
      nmFit = { 'nt-n': (cw - 48) / Math.floor(n), 'nt-p': (cw - 116) / Math.floor(p), 'nt-d': (cw - 116) / Math.floor(d) };
      narrow(nx);
    }
    if (wk) {
      const w = wk.offsetWidth - 236, h = wk.offsetHeight - 52;
      const n = Math.min(w / widest(a.wn), h / 2.5), d = Math.min(w / widest(a.wd), n * .6);
      px('--w1', n); px('--w2', d);
    }
  }
  const NM = 12;
  function namesScreen(list, featured, week, dateOf) {
    const n = list.length, per = Math.min(NM, n), total = Math.max(1, Math.ceil(n / NM));
    const day = e => dateOf(e).replace(/^נלב"ע /, '');
    const pageAt = k => Array.from({ length: per }, (_, i) => list[((k % total) * NM + i) % n]);
    const txt = (e, i) => `<div class="nt c${i + 1}"><div class="nt-n">${esc(nmName(e))}</div>${e.parent ? `<div class="nt-p">${esc(nmPar(e))}</div>` : ''}<div class="nt-d">${esc(day(e))}</div></div>`;
    const wkDate = e => dateOf(e) + (e.donor ? ` · נתרם ע"י ${e.donor}` : '');
    nmAll = { names: list.map(nmName), pars: list.map(nmPar), dates: list.map(day), wn: featured.map(C.iluyLine), wd: featured.map(wkDate) };
    const wk = e => `<div class="nw-in"><div class="nw-l">לעילוי נשמת</div><div class="nw-n">${esc(C.iluyLine(e))}</div><div class="nw-d">${esc(wkDate(e))}</div></div>`;
    if (nmPage >= total) nmPage = 0;
    if (nmWeek >= featured.length) nmWeek = 0;
    const names = () => layer(pageAt(nmPage).map(txt).join('')), tab = e => `<div class="nx-tab"${week.includes(e) ? '' : ' style="visibility:hidden"'}>אזכרת השבוע</div>`;
    startTimer(() => {
      const ch = [];
      if (total > 1) { nmPage = (nmPage + 1) % total; ch.push([inLive('.nx-names'), pageAt(nmPage).map(txt).join('')]); }
      if (featured.length > 1) { nmWeek = (nmWeek + 1) % featured.length; const e = featured[nmWeek]; ch.push([inLive('.nx-wk'), tab(e) + wk(e)]); }
      swapText(ch);
    }, 6000);
    const f = featured[nmWeek];
    const cells = Array.from({ length: per }, (_, i) => `<div class="cell c${i + 1}"><div class="fr"></div>${CANDLE('nc k' + (i % 5 + 1))}</div>`).join('');
    return `<div class="nx"><div class="nx-area"><div class="nx-top"><i></i><b>תהא נשמתם צרורה בצרור החיים</b><i class="l"></i></div>${cells}<div class="nx-names">${n ? names() : ''}</div></div>
      ${f ? `<div class="nx-week"><div class="fr"></div>${CANDLE('nc k5')}<div class="nx-wk">${layer(tab(f) + wk(f))}</div></div>` : ''}</div>`;
  }

  function screenZmanim(info) {
    const zm = C.zmanimFor(data, info.t);
    const morning = [['עלות השחר', zm.alot], ['טלית ותפילין', zm.misheyakir], ['הנץ החמה', zm.netz],
      ['סוף זמן ק"ש מג"א', zm.shma_mga], ['סוף זמן ק"ש גר"א', zm.shma_gra], ['סוף זמן תפילה', zm.tfila_gra]];
    const evening = [['חצות היום', zm.chatzot], ['מנחה גדולה', zm.mincha_g], ['מנחה קטנה', zm.mincha_k],
      ['פלג המנחה', zm.plag], ['שקיעה', zm.shkia], ['צאת הכוכבים', zm.tzeit]];
    const col = L => `<ul class="zrows">${L.map(([n, t]) => `<li><span class="nm">${n}</span><span class="tm">${C.hm(t)}</span></li>`).join('')}</ul>`;
    const det = C.dayDetails(data, info);
    return `<div class="title">זמני היום</div>
      <div class="cols zm">
        <div class="panel zpanel"><div class="fit zbox" data-min="36">${col(morning)}<i class="zdiv"></i>${col(evening)}</div></div>
        <div class="panel"><h3>פרטי היום</h3><div class="fit dbox" data-min="30"><ul class="dlist">${det.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div></div>
      </div>`;
  }

  // עיצוב שורות של הודעת הנצחה: כל סוג שורה בסגנון משלו
  function memLines(text) {
    const lines = String(text || '').split('\n');
    let prevLead = false;
    return lines.map(l => {
      const t = l.trim();
      if (!t) return '<div class="ml-div"><i></i><b>◆</b><i></i></div>';
      let cls = 'ml-plain';
      if (/^נתרם|^לעילוי|^לרפואת|^להצלחת/.test(t)) cls = 'ml-lead';
      else if (/ז["״]ל/.test(t)) cls = 'ml-name';
      else if (/נלב["״]ע/.test(t)) cls = 'ml-date';
      else if (/^ת\.?נ\.?צ\.?ב\.?ה/.test(t)) cls = 'ml-tnzvh';
      else if (prevLead) cls = 'ml-fam';
      prevLead = cls === 'ml-lead';
      return `<div class="${cls}">${esc(t)}</div>`;
    }).join('');
  }
  function screenMessages(info, sc) {
    const msgs = C.activeMessages(data, info.t, info.status.holy);
    // הודעת הנצחה (עילוי נשמת) — עם נר דולק
    const isMemorial = m => /נשמת|ז["״]ל|נלב["״]ע|ת\.נ\.צ\.ב\.ה/.test((m.title || '') + ' ' + (m.text || ''));
    const card = m => `<div class="panel msg-card ${isMemorial(m) ? 'mem' : ''}"><i class="orn tl"></i><i class="orn tr"></i><i class="orn bl"></i><i class="orn br"></i>
        ${isMemorial(m) ? CANDLE('msg-candle r') : ''}
        <div class="msg-body fit">${m.title ? `<h2>${esc(m.title)}</h2>` : ''}${isMemorial(m) ? memLines(m.text) : (m.text ? `<p>${esc(m.text)}</p>` : '')}</div></div>`;
    if (msgs.length > 1) {
      const each = Math.max(5, (+sc.seconds || 15)) * 1000;
      if (B) B.secs = each * msgs.length / 1000; // כל הודעה מקבלת את הזמן המלא
      let i = 0;
      startTimer(() => { i = (i + 1) % msgs.length; swapText([[inLive('.msg-host'), `<div class="msg">${card(msgs[i])}</div>`, true]]); }, each);
    }
    const ttl = msgs.length === 1 && isMemorial(msgs[0]) ? 'לעילוי נשמת' : 'הודעות בית הכנסת';
    return `<div class="title">${ttl}</div><div class="msg-host sw-host">${layer(`<div class="msg">${card(msgs[0])}</div>`)}</div>`;
  }

  function screenParnasim() {
    const list = parnasimNow();
    return `<div class="title">פרנסי היום</div><div class="msg"><div class="panel">${list.map(p => `<p style="font-family:Frank;font-weight:900;font-size:84px;color:var(--blue2)">${esc(p.text)}</p>`).join('')}</div></div>`;
  }

  /* חנוכייה — נרות נדלקים מימין לשמאל, כל יום עוד נר */
  function screenChanukah(info) {
    const ch = C.chanukahCandles(data, info.t);
    if (!ch) return screenClock(info);
    // חנוכייה שלמה עם כוסות שמן (כוסות זכוכית עם שמן זית צהוב ופתילה)
    const W = 1500, H = 790, cx = W / 2, gap = 168, holdY = 214, sh = 104; // sh — כמה השמש גבוה יותר
    const xs = [1, 2, 3, 4].map(k => cx + (k - 0.5) * gap).concat([1, 2, 3, 4].map(k => cx - (k - 0.5) * gap)).sort((a, b) => b - a); // מימין לשמאל
    // ענפים מעוצבים: קשת כפולה, חרוזים לאורכה, עלים קטנים וסלסול בחיבור לגבעול
    let arms = '';
    const BY = holdY + 2; // גובה המחזיקים
    for (let k = 1; k <= 4; k++) {
      const r = (k - 0.5) * gap, ry = r * 0.66;
      arms += `<path d="M${cx - r},${BY} A${r},${ry} 0 0 0 ${cx + r},${BY}" fill="none" stroke="#7a5510" stroke-width="22" stroke-linecap="round"/>`;
      arms += `<path d="M${cx - r},${BY} A${r},${ry} 0 0 0 ${cx + r},${BY}" fill="none" stroke="url(#goldR)" stroke-width="16" stroke-linecap="round"/>`;
      arms += `<path d="M${cx - r},${BY} A${r},${ry} 0 0 0 ${cx + r},${BY}" fill="none" stroke="rgba(255,248,210,.7)" stroke-width="3" stroke-dasharray="2 14" stroke-linecap="round"/>`;
      // חרוזים ועלים לאורך הקשת
      const n = 2 + k;
      for (let j = 1; j < n * 2; j++) {
        const th = Math.PI * j / (n * 2); const px = cx - r * Math.cos(th), py = BY + ry * Math.sin(th);
        if (j % 2) arms += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="8" fill="url(#ball)" stroke="#7a5510" stroke-width="1.5"/>`;
        else { const ang = (Math.atan2(ry * Math.cos(th), r * Math.sin(th)) * 180 / Math.PI).toFixed(1);
          arms += `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${ang})"><path d="M0,-2 C10,-18 26,-18 34,-10 C24,-6 12,-4 0,-2Z" fill="url(#gold)" stroke="#7a5510" stroke-width="1.2"/><path d="M0,2 C10,18 26,18 34,10 C24,6 12,4 0,2Z" fill="url(#gold)" stroke="#7a5510" stroke-width="1.2"/></g>`; }
      }
    }
    // סלסולים (S) משני צדי הגבעול
    for (const s of [-1, 1]) arms += `<path d="M${cx + s * 16},${BY + 150} C${cx + s * 70},${BY + 120} ${cx + s * 90},${BY + 60} ${cx + s * 60},${BY + 40} C${cx + s * 40},${BY + 28} ${cx + s * 28},${BY + 52} ${cx + s * 44},${BY + 62}" fill="none" stroke="url(#gold)" stroke-width="9" stroke-linecap="round"/>`;
    // גבעול מעוצב (בלוסטר) ובסיס עגול מדורג על רגליים כדוריות
    const st = (y0, y1, w0, wm, w1) => `M${cx - w0},${y0} C${cx - wm},${(y0 + y1) / 2 - 20} ${cx - wm},${(y0 + y1) / 2 + 20} ${cx - w1},${y1} L${cx + w1},${y1} C${cx + wm},${(y0 + y1) / 2 + 20} ${cx + wm},${(y0 + y1) / 2 - 20} ${cx + w0},${y0} Z`;
    const baseY = H - 70;
    const stem = `
      <path d="${st(holdY - sh + 20, holdY + 60, 14, 16, 12)}" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      <path d="${st(holdY + 60, holdY + 200, 12, 36, 14)}" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      <ellipse cx="${cx}" cy="${holdY + 60}" rx="30" ry="10" fill="url(#gold)" stroke="#7a5510" stroke-width="2"/>
      <ellipse cx="${cx}" cy="${holdY + 205}" rx="34" ry="11" fill="url(#gold)" stroke="#7a5510" stroke-width="2"/>
      <path d="${st(holdY + 205, holdY + 330, 14, 14, 16)}" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      <circle cx="${cx}" cy="${holdY + 350}" r="28" fill="url(#ball)" stroke="#7a5510" stroke-width="2"/>
      <path d="${st(holdY + 372, baseY - 50, 14, 22, 30)}" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      <path d="M${cx - 60},${baseY - 50} Q${cx},${baseY - 80} ${cx + 60},${baseY - 50} L${cx + 120},${baseY - 6} L${cx - 120},${baseY - 6} Z" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      <rect x="${cx - 170}" y="${baseY - 8}" width="340" height="22" rx="10" fill="url(#gold)" stroke="#7a5510" stroke-width="2"/>
      <rect x="${cx - 195}" y="${baseY + 12}" width="390" height="18" rx="8" fill="url(#goldH)" stroke="#7a5510" stroke-width="2"/>
      ${[-150, -75, 0, 75, 150].map(dx => `<circle cx="${cx + dx}" cy="${baseY + 3}" r="5" fill="#fff3c4" opacity=".8"/>`).join('')}
      ${[-165, 0, 165].map(dx => `<circle cx="${cx + dx}" cy="${baseY + 42}" r="13" fill="url(#ball)" stroke="#7a5510" stroke-width="2"/>`).join('')}`;
    const glass = (x, y, lit) => {
      // y = תחתית הכוס (על המחזיק). זכוכית שקופה, שמן זית נוזלי וחצי שקוף, פתילה צפה
      const top = y - 96, oy = top + 34;
      return `<g transform="translate(${x},${y}) scale(1.22) translate(${-x},${-y})">
        <path d="M${x - 40},${top} L${x + 40},${top} L${x + 28},${y} L${x - 28},${y} Z" fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.85)" stroke-width="2.5"/>
        <path d="M${x - 35},${oy} L${x + 35},${oy} L${x + 28},${y - 2} L${x - 28},${y - 2} Z" fill="url(#oil)"/>
        <path d="M${x - 35},${oy} L${x + 35},${oy} L${x + 28},${y - 2} L${x - 28},${y - 2} Z" fill="url(#oilV)"/>
        <ellipse cx="${x}" cy="${oy}" rx="35" ry="4.5" fill="rgba(255,205,10,.7)" stroke="rgba(255,240,170,.95)" stroke-width="1.2"/>
        <ellipse cx="${x}" cy="${oy}" rx="9" ry="3" fill="#e9e2cf" stroke="#b9a882" stroke-width="1"/>
        <rect x="${x - 3}" y="${oy - 15}" width="6" height="16" rx="3" fill="${lit ? '#2e2216' : '#5c4c38'}"/>
        <line x1="${x}" y1="${oy + 3}" x2="${x}" y2="${y - 14}" stroke="rgba(80,60,30,.7)" stroke-width="5" stroke-linecap="round"/>
        <path d="M${x - 10},${y - 6} L${x + 10},${y - 6} L${x + 6},${y - 14} L${x - 6},${y - 14} Z" fill="rgba(200,200,200,.6)" stroke="rgba(120,110,90,.6)" stroke-width="1"/>
        <path d="M${x - 30},${top + 6} L${x - 22},${y - 6}" stroke="#fff" stroke-width="6" opacity=".55" stroke-linecap="round"/>
        <path d="M${x + 26},${top + 10} L${x + 20},${y - 10}" stroke="#fff" stroke-width="2.5" opacity=".4" stroke-linecap="round"/>
        <ellipse cx="${x}" cy="${top}" rx="40" ry="6" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.95)" stroke-width="2.5"/>
        <path d="M${x - 46},${y} L${x + 46},${y} C${x + 40},${y + 20} ${x + 16},${y + 22} ${x + 10},${y + 30} L${x - 10},${y + 30} C${x - 16},${y + 22} ${x - 40},${y + 20} ${x - 46},${y} Z" fill="url(#goldH)" stroke="#7a5510" stroke-width="1.5"/>
        <rect x="${x - 48}" y="${y - 3}" width="96" height="8" rx="4" fill="url(#gold)" stroke="#7a5510" stroke-width="1"/></g>`;
    };
    const glasses = xs.map((x, i) => glass(x, holdY - 16, i < ch.n)).join('') + glass(cx, holdY - 16 - sh, true);
    const svg = `<svg class="menorah" viewBox="0 0 ${W} ${H}"><defs>
        <linearGradient id="gold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f6dc86"/><stop offset=".5" stop-color="#c8992f"/><stop offset="1" stop-color="#8a6416"/></linearGradient>
        <radialGradient id="ball" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff6cc"/><stop offset=".45" stop-color="#e3b84e"/><stop offset="1" stop-color="#8a6416"/></radialGradient><linearGradient id="goldR" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbe6a0"/><stop offset=".5" stop-color="#d9ab42"/><stop offset="1" stop-color="#a77a1c"/></linearGradient><linearGradient id="goldH" x1="0" x2="1"><stop offset="0" stop-color="#8a6416"/><stop offset=".5" stop-color="#f6dc86"/><stop offset="1" stop-color="#8a6416"/></linearGradient>
        <linearGradient id="glass" x1="0" x2="1"><stop offset="0" stop-color="rgba(255,255,255,.55)"/><stop offset=".5" stop-color="rgba(255,255,255,.18)"/><stop offset="1" stop-color="rgba(255,255,255,.5)"/></linearGradient>
        <linearGradient id="oil" x1="0" x2="1"><stop offset="0" stop-color="rgba(225,170,0,.66)"/><stop offset=".3" stop-color="rgba(255,205,0,.48)"/><stop offset=".55" stop-color="rgba(255,212,20,.44)"/><stop offset="1" stop-color="rgba(215,160,0,.68)"/></linearGradient><linearGradient id="oilV" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="rgba(255,230,90,0)"/><stop offset="1" stop-color="rgba(120,90,0,.22)"/></linearGradient></defs>
      ${arms}
      ${stem}
      ${glasses}</svg>`;
    const BW = 1000, sc = BW / W;
    const flameAt = (x, y, lit) => lit ? `<div class="candle oilf" style="left:${(x * sc).toFixed(1)}px;top:${(y * sc).toFixed(1)}px"><div class="glow"></div><div class="flame"></div></div>` : '';
    const wickTop = base => base - (96 - 34 + 15) * 1.22;
    const flames = xs.map((x, i) => flameAt(x, wickTop(holdY - 16), i < ch.n)).join('') + flameAt(cx, wickTop(holdY - 16 - sh), true);
    const zm = C.zmanimFor(data, info.t);
    return `<div class="title">חנוכה שמח<small>${esc(ch.label)}</small></div>
      <div class="chanukah-wrap"><div class="menorah-box" style="width:${BW}px;height:${(H * sc).toFixed(0)}px">${svg}${flames}</div>
      <div class="ch-info"><b>${esc(ch.label)}</b> · שקיעה ${C.hm(zm.shkia)} · צאת הכוכבים ${C.hm(zm.tzeit)}</div></div>`;
  }

  // מסך גדול: אזכרות השבוע — שם, ובאיזה יום האזכרה
  function screenYahrzeit(info, sc) {
    const { week } = C.iluyForNow(data, info.t);
    if (!week.length) return screenClock(info);
    const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת קודש'];
    const today = C.dateOnly(info.t);
    const when = e => {
      const g = C.dateOnly(e.yDate.greg());
      const first = +e.yDate.getFullYear() === +e.hyear;
      const heb = e.yDate.renderGematriya(true).replace(/ [^ ]+$/, '');
      const day = g.getDay() === 6 ? 'בשבת קודש' : 'ביום ' + DAYS[g.getDay()];
      const rel = +g === +today ? 'היום · ' : (+g === +C.addDays(today, 1) ? 'מחר · ' : '');
      return first ? `נלב"ע ${day} ${e.yDate.renderGematriya(true)}` : `${rel}האזכרה ${day} ${heb}`;
    };
    const died = e => { if (+e.yDate.getFullYear() === +e.hyear || e.noYear) return ''; try { return 'נלב"ע ' + new C.H.HDate(+e.hday, +e.hmonth, +e.hyear).renderGematriya(true); } catch (er) { return ''; } };
    // עם הי"ד: השם והסיומת בשורה הראשונה, ההורים בשורה השנייה
    const nameHtml = e => e.suffix && e.parent ? `${esc(e.name.trim() + ' ' + e.suffix)}<br>${e.gender === 'f' ? 'בת' : 'בן'} ${esc(e.parent.trim())}` : esc(C.iluyLine(e));
    const card = e => `<div class="yz-card"><i class="orn tl"></i><i class="orn tr"></i><i class="orn bl"></i><i class="orn br"></i>
        <div class="yz-frame"></div>${CANDLE('yz-candle')}<div class="yz-body fit" data-min="40">
        <div class="yz-lead">לעילוי נשמת</div>
        <div class="yz-name">${nameHtml(e)}</div>
        <div class="yz-sep"></div>
        <div class="yz-when">${esc(when(e))}</div>
        ${died(e) ? `<div class="yz-died">${esc(died(e))}</div>` : ''}
        ${e.donor ? `<div class="yz-donor">נתרם ע"י ${esc(e.donor)}</div>` : ''}</div></div>`;
    // אחד אחרי השני — כל אחד כמה שניות
    const each = Math.max(2, +data.settings.yahrzeitSeconds || 4) * 1000;
    if (week.length > 1) {
      let i = 0;
      startTimer(() => { i = (i + 1) % week.length; swapText([[inLive('.yz-host'), `<div class="yz-wrap">${card(week[i])}</div>`, true]]);
      }, each);
    }
    const dots = week.length > 1 ? `<div class="yz-count">${week.length} אזכרות השבוע</div>` : '';
    // "תהא נשמתם" עומדת לבד למעלה, בדיוק באותו מקום כמו במסך השמות; "אזכרות השבוע" בלוחית משלה מתחתיה (31.12.2026)
    return `<div class="pq-top yz-top"><i class="pq-l"></i><span>תהא נשמתם צרורה בצרור החיים</span><i class="pq-l"></i></div><div class="title yz-ttl">אזכרות השבוע</div>
      <div class="yz-host sw-host">${layer(`<div class="yz-wrap">${card(week[0])}</div>`)}</div>`;
  }

  // שעון אנלוגי עגול — על כל המסך, בלי שום דבר אחר
  function screenClock(info) {
    let ticks = '';
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0, a = i * 6;
      ticks += `<line x1="0" y1="${big ? -430 : -440}" x2="0" y2="-468" transform="rotate(${a})" stroke="${big ? '#0f2f6b' : '#8a6416'}" stroke-width="${big ? 12 : 4}" stroke-linecap="round"/>`;
    }
    let nums = '';
    for (let h = 1; h <= 12; h++) {
      const a = h * 30 * Math.PI / 180, r = 368;
      nums += `<text x="${(Math.sin(a) * r).toFixed(1)}" y="${(-Math.cos(a) * r).toFixed(1)}" dy="0.36em" text-anchor="middle">${h}</text>`;
    }
    const svg = `<svg class="aclock" viewBox="-520 -520 1040 1040">
      <defs>
        <radialGradient id="acFace" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#fffdf6"/><stop offset=".8" stop-color="#f8eed6"/><stop offset="1" stop-color="#eedcb2"/></radialGradient>
        <linearGradient id="acRing" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f6dc86"/><stop offset=".5" stop-color="#b8892a"/><stop offset="1" stop-color="#f1d27a"/></linearGradient>
        <filter id="acSh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-opacity=".28"/></filter>
      </defs>
      <circle r="512" fill="url(#acRing)" filter="url(#acSh)"/>
      <circle r="490" fill="#fff8e6"/><circle r="482" fill="url(#acRing)"/>
      <circle r="474" fill="url(#acFace)"/>
      <circle r="300" fill="none" stroke="rgba(200,153,47,.35)" stroke-width="3"/>
      ${ticks}
      <g class="acnum">${nums}</g>
      <g id="acH"><path d="M-16,40 L-10,-230 L0,-250 L10,-230 L16,40 Z" fill="#0f2f6b"/></g>
      <g id="acM"><path d="M-11,50 L-7,-380 L0,-405 L7,-380 L11,50 Z" fill="#1f4f9c"/></g>
      <g id="acS"><line y1="80" y2="-430" stroke="#b3261e" stroke-width="5" stroke-linecap="round"/><circle cy="-330" r="13" fill="#b3261e"/></g>
      <circle r="26" fill="url(#acRing)" stroke="#0f2f6b" stroke-width="5"/><circle r="8" fill="#b3261e"/>
    </svg>`;
    const set = () => {
      const n = C.now(), ms = n.getMilliseconds(), sec = n.getSeconds() + ms / 1000, min = n.getMinutes() + sec / 60, hr = (n.getHours() % 12) + min / 60;
      const r = (id, deg) => { const e = document.getElementById(id); if (e) e.setAttribute('transform', `rotate(${deg.toFixed(2)})`); };
      r('acH', hr * 30); r('acM', min * 6); r('acS', sec * 6);
    };
    startTimer(set, 100);
    setTimeout(set, 0);
    if (B) B.clock = true; // בלי הפס התחתון
    return `<div class="aclock-wrap">${svg}</div>`;
  }

  /* ---------- ספירה לאחור לנץ / ק"ש ---------- */
  function tickCountdown() {
    const c = FORCE ? null : C.countdownNow(data);
    const el = $('countdown');
    if (!c) { el.hidden = true; return; }
    el.hidden = false;
    $('cdTitle').textContent = c.left > 0 ? 'עד ' + c.title : c.title + ' — עכשיו';
    const left = Math.max(0, Math.ceil(c.left / 1000));
    $('cdH').textContent = C.pad(Math.floor(left / 3600));
    $('cdM').textContent = C.pad(Math.floor(left % 3600 / 60));
    $('cdS').textContent = C.pad(left % 60);
    const done = left === 0;
    $('cdDigits').classList.toggle('done', done);
    // באפס — הספרות מהבהבות כמה פעמים ואז המסך נעלם (בלי צליל)
    $('cdDigits').style.visibility = (done && Math.floor(Date.now() / 500) % 2) ? 'hidden' : 'visible';
    $('cdAt').textContent = c.title + ' היום בשעה ' + C.hm(c.at) + ':' + C.pad(c.at.getSeconds());
  }

  /* ---------- לולאה ראשית + שמירה מפני תקיעה ---------- */
  let lastBeat = Date.now(), ready = false;
  function loop() {
    lastBeat = Date.now();
    if (!ready) return; // עד שהנתונים והאותיות נטענו לא מציגים כלום
    try {
      tickClock(); tickCountdown();
      const w = Math.min(1, (Date.now() - slotStart) / Math.max(1, slotEnd - slotStart));
      $('progress').firstElementChild.style.width = (w * 100) + '%';
      if (moving) return;
      if (!nxt && Date.now() >= slotEnd - (live ? LEAD : 0)) prepare();
      if (nxt && nxt.ok && Date.now() >= slotEnd) show();
    } catch (e) { console.error(e); errors++; }
    if (errors > 20 && !PREVIEW) location.reload();
  }
  setInterval(loop, 250);
  // אם הלולאה נעצרה (הדפדפן נתקע) — רענון
  setInterval(() => { if (Date.now() - lastBeat > 30000 && !PREVIEW) location.reload(); }, 10000);

  // רענון מלא בלילה + כל X שעות
  setInterval(() => {
    if (PREVIEW) return;
    const t = new Date(), s = data.settings;
    const up = (Date.now() - startedAt) / 3600000;
    if (t.getHours() === +s.reloadHour && t.getMinutes() === 0 && up > 0.1) location.reload();
    if (+s.reloadEveryHours > 0 && up >= +s.reloadEveryHours) location.reload();
  }, 30000);

  // בדיקת עדכונים מהניהול כל דקה (בלי לעצור את המסך)
  async function refreshData() {
    try {
      const d = await C.loadData();
      if (d.savedAt !== data.savedAt) { data = d; queue = []; }
    } catch (e) { }
  }
  addEventListener('storage', e => { if (e.key === C.STORAGE_KEY) refreshData(); });
  setInterval(refreshData, PREVIEW ? 2000 : 60000);

  // גרסה חדשה של המסך עצמו: בודקים כל 5 דקות, ואם הקבצים השתנו מרעננים לבד. קודם מביאים את כל הקבצים החדשים, כדי שלא יתערבבו עם ישנים
  if (!PREVIEW && !FORCE && location.protocol === 'https:') {
    const dir = window.LUACH_LEGACY ? 'js/legacy/' : 'js/', files = ['screen.js', 'screen.css', 'core.js'].concat(window.LUACH_LEGACY ? ['gap.js', 'polyfills.js'] : []).map(f => dir + f);
    const get = (u, cb) => { const x = new XMLHttpRequest(); x.open('GET', u); x.setRequestHeader('Cache-Control', 'no-cache'); x.onload = () => { if (x.status === 200 && x.responseText.length > 500) cb(x.responseText); }; x.send(); };
    let was = null;
    const look = () => get(files[0], a => get(files[1], b => {
      const v = a + b; if (was === null) { was = v; return; } if (v === was) return;
      let left = files.length - 2 + 1; const one = () => { if (!--left) location.reload(); };
      files.slice(2).concat([location.pathname]).forEach(u => get(u, one));
    }));
    setTimeout(look, 20000); setInterval(look, 300000);
  }

  // לחיצה כפולה על המסך — מעבר למערכת הניהול
  if (!PREVIEW) addEventListener('dblclick', () => { location.href = 'admin.html'; });
  // מתחילים רק כשגם הנתונים וגם האותיות מוכנים, ואז הכול מופיע יחד
  const fontsIn = Promise.race([new Promise(r => setTimeout(r, 4000)), (() => { try { return Promise.all(['900 40px Heebo', '700 40px Heebo'].map(f => document.fonts.load(f, 'אבג'))); } catch (e) { return null; } })()]);
  Promise.all([C.loadData(), fontsIn]).catch(() => [data]).then(a => { if (a[0]) data = a[0]; ready = true; renderHeader(C.dayInfo(data)); fit(); loop(); const on = setInterval(() => { loop(); if (live) { clearInterval(on); document.documentElement.classList.add('on'); } }, 60); });
})();
