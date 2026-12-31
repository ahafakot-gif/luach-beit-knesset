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
    // גודל הכתב בעלים: כמה שיותר גדול, אבל ששלוש השורות ייכנסו בגובה הלוחית (168 כפול ky, פחות הריפוד)
    st.style.setProperty('--kf', Math.max(1, Math.min(1.5, (168 * ky - 18) / 158)).toFixed(4));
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

  /* ---------- עיצוב חדש (תצוגה מקדימה בלבד: ?v2=1) — לכל סוג יום מסך משלו ---------- */
  const V2 = params.get('v2');
  if (V2) {
    document.documentElement.classList.add('v2');
    document.documentElement.classList.add('pl-' + (params.get('pl') || 'keshet'));
  }
  // הרקע לפי שעת היום: בוקר, יום, ערב, לילה (בלי שמש, ירח וכוכבים — רק צבע השמיים והאור)
  function regaOf(info) {
    if (params.get('bg')) return params.get('bg');
    const z = C.zmanimFor(data, info.t), t = info.t.getTime(), m = 60000;
    if (t < z.alot.getTime()) return 'night';
    if (t < z.netz.getTime() + 180 * m) return 'morning';
    if (t < z.shkia.getTime() - 40 * m) return 'day';
    if (t < z.tzeit.getTime() + 15 * m) return 'evening';
    return 'night';
  }
  function setMode(mode, pic) {
    const st = $('stage'); st.className = 'm-' + mode;
    st.style.backgroundImage = pic ? `url(img/rega/${pic}.jpg)` : '';
  }
  const v2Title = (h, sm) => `<div class="v2-title"><b>${esc(h)}</b>${sm ? `<small>${esc(sm)}</small>` : ''}</div>`;
  // יום חול: תפילות היום בגדול, ולידן "התפילה הבאה" והשיעור — כמו באפליקציה
  function v2Weekday(info) {
    setMode('chol', regaOf(info));
    const d = info.t, now = d.getTime();
    const pr = C.withFast(data, d, C.itemsForDate(data, 'prayers', d));
    const ls = C.itemsForDate(data, 'lessons', d).map(x => /^שיעור (ראשון|שני)$/.test(x.name) ? Object.assign({}, x, { name: 'שיעור' }) : x);
    let nx = pr.filter(p => p.at && p.at.getTime() >= now - 5 * 60000)[0], when = 'התפילה הבאה';
    if (!nx) { nx = C.itemsForDate(data, 'prayers', C.addDays(C.dateOnly(d), 1)).filter(p => p.at)[0]; when = 'התפילה הבאה מחר'; }
    return v2Title(info.weekdayName) + `<div class="cols pray-even v2-wd">
      <div class="panel"><h3>תפילות היום</h3>${rowsHtml(pr)}</div>
      <div class="v2-side">
        ${nx ? `<div class="panel v2-next"><div class="l">${when}</div><div class="r fit" data-min="50"><span class="n">${esc(nx.name)}</span><span class="t">${C.hm(nx.at)}</span></div>${nx.desc ? `<div class="d">${esc(nx.desc)}</div>` : ''}</div>` : ''}
        ${ls.length ? `<div class="panel v2-les"><h3>שיעורי תורה</h3><div class="r fit" data-min="50"><span class="n">${esc(ls[0].name)}</span><span class="t">${C.hm(ls[0].at)}</span></div><div class="d fit" data-min="30">${esc(ls[0].teacher || '')}</div></div>` : ''}
      </div></div>`;
  }
  // שבת: שולחן שבת בצד, ורשימה אחת גדולה. שני חצאים שמתחלפים (part=2 — אחר הצהריים ומוצאי שבת)
  function v2Shabbat(info) {
    setMode('shabbat', 'shabbat');
    const sh = C.shabbatInfo(data, info.t), hav = sh.havdalah;
    const row = (n, sb, t) => `<li><span class="nm">${esc(n)}${sb ? ` <em class="inl">${esc(sb)}</em>` : ''}</span><span class="tm">${C.hm(t)}</span></li>`;
    const hi = (n, t) => `<li class="next"><span class="nm">${esc(n)}</span><span class="tm">${C.hm(t)}</span></li>`;
    const after = p => p.at && hav && p.at >= hav - 60000;
    // שלושה חלקים שמתחלפים, לכל אחד כותרת אחת: ערב שבת, יום השבת, מוצאי שבת
    const day = sh.satItems.filter(p => !after(p)).map(p => ({ at: p.at, h: row(p.name, p.desc, p.at) }))
      .concat(sh.satLessons.map(p => ({ at: p.at, h: row(p.name, (p.teacher || '').length <= 14 ? p.teacher : '', p.at) }))).sort((x, y) => (x.at || 0) - (y.at || 0)).map(x => x.h);
    const end = data.settings.havdalahMode === 'rt' ? sh.rt : hav;
    const out = [{ at: end - 60000, h: hi('צאת השבת', end) }].concat(sh.satItems.filter(after).map(p => ({ at: p.at, h: row(p.name, '', p.at) })), [{ at: sh.rt, h: row('רבנו תם', '', sh.rt) }]).sort((x, y) => x.at - y.at).map(x => x.h);
    const parts = { 1: ['ערב שבת', [{ at: sh.candle, h: hi('הדלקת נרות', sh.candle) }].concat(sh.friItems.map(p => ({ at: p.at, h: row(p.name, '', p.at) }))).sort((x, y) => x.at - y.at).map(x => x.h)], 2: ['יום השבת', day], 3: ['מוצאי שבת', out] };
    const part = parts[params.get('part')] || parts[1];
    return `<div class="v2-tab shab-day">${v2Title('שבת קודש', [sh.parasha].concat(sh.special).filter(Boolean).join(' · '))}
      <div class="panel"><h3>${part[0]}</h3><div class="fit list-box" data-min="40"><ul class="rows">${part[1].join('')}</ul></div></div></div>`;
  }
  // חג: לכל חג שולחן ותמונה משלו
  function v2Chag(info) {
    setMode('pesach', params.get('pic') || 'pesach');
    const d = info.status.holyDate, items = C.itemsForDate(data, 'prayers', d);
    return `<div class="v2-tab shab-day">${v2Title('חג הפסח', 'חג כשר ושמח')}
      <div class="panel"><h3>תפילות החג</h3><div class="fit list-box" data-min="40"><ul class="rows">${items.map(p => `<li><span class="nm">${esc(p.name)}${p.desc ? ` <em class="inl">${esc(p.desc)}</em>` : ''}</span><span class="tm">${C.hm(p.at)}</span></li>`).join('')}</ul></div></div></div>`;
  }

  const CANDLE = cls => `<div class="candle ${cls || ''}"><div class="glow"></div><div class="flame"></div><div class="wick"></div><div class="wax"></div></div>`;
  // הבהוב טבעי של הלהבה
  setInterval(() => {
    document.querySelectorAll('.candle').forEach(c => {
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
    put($('dateLine'), `${info.weekdayName} · ${info.hebDate} · ${C.pad(g.getDate())}/${C.pad(g.getMonth() + 1)}/${g.getFullYear()}`, true);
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
  function buildQueue() {
    const info = C.dayInfo(data);
    const holy = info.status.holy;
    const list = [];
    (data.screens || []).forEach(sc => {
      if (!sc.on) return;
      if (holy && !sc.shabbat) return;
      if (!hasContent(sc.type, info)) return;
      list.push(sc);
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

  /* ---------- סיבוב ---------- */
  function next() {
    clearInterval(subTimer); subTimer = null; document.body.classList.remove('only-clock');
    if (!queue.length || qi >= queue.length - 1) { queue = buildQueue(); qi = -1; }
    qi++;
    const sc = FORCE ? { type: FORCE, seconds: 3600 } : queue[qi];
    slotStart = Date.now();
    slotEnd = slotStart + Math.max(3, +sc.seconds || 15) * 1000;
    try { render(sc); errors = 0; }
    catch (e) { console.error(e); errors++; $('main').innerHTML = ''; slotEnd = Date.now() + 1000; }
  }

  function render(sc) {
    const info = C.dayInfo(data);
    renderHeader(info);
    const main = $('main');
    let html = '';
    if (V2 && sc.type === 'iluy') setMode('iluy', '');
    switch (V2 && sc.type !== 'iluy' ? 'v2' + sc.type : sc.type) {
      case 'v2prayers': html = v2Weekday(info); break;
      case 'v2shabbat': html = info.status.isChag ? v2Chag(info) : v2Shabbat(info); break;
      case 'prayers': html = screenPrayers(info); break;
      case 'iluy': html = screenIluy(info, sc); break;
      case 'zmanim': html = screenZmanim(info); break;
      case 'messages': html = screenMessages(info, sc); break;
      case 'parnasim': html = screenParnasim(); break;
      case 'shabbat': html = screenShabbat(info); break;
      case 'holiday': html = screenHoliday(info); break;
      case 'chanukah': html = screenChanukah(info); break;
      case 'yahrzeit': html = screenYahrzeit(info, sc); break;
      default: html = screenClock(info);
    }
    // מעבר רך: המסך הקודם נעלם לאט בזמן שהחדש מופיע
    main.querySelectorAll('.screen.leaving').forEach(n => n.remove());
    const prev = main.querySelector('.screen');
    if (prev) {
      prev.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      prev.classList.add('leaving');
      setTimeout(() => prev.remove(), 1000);
    }
    main.insertAdjacentHTML('beforeend', '<div class="screen entering">' + html + '</div>');
    requestAnimationFrame(autofit);
  }

  function rowsHtml(items, withTeacher, noMark) {
    const t = C.now().getTime();
    let nextMarked = !!noMark;
    const today = C.dateOnly(C.now()).getTime();
    if (!noMark && items.length && items[0].at && C.dateOnly(items[0].at).getTime() !== today) nextMarked = true;
    if (!items.length) return '<div class="empty">אין נתונים להיום</div>';
    return '<div class="fit list-box"><ul class="rows">' + items.map(p => {
      let cls = '';
      // לא מעמעמים תפילות שעברו — הכל נשאר מלא; רק הקרובה מסומנת
      const gone = !noMark && p.at && p.at.getTime() < t - 5 * 60000 && C.dateOnly(p.at).getTime() === today;
      if (!gone && p.at && !nextMarked) { cls = 'next'; nextMarked = true; }
      const allWeek = p.weekdays && [0, 1, 2, 3, 4].every(i => p.weekdays.includes(i));
      const days = (p.weekdays && p.weekdays.length && p.weekdays.length < 6 && !allWeek) ? 'בימים ' + p.weekdays.map(i => ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'][i]).join(' ') + ' בלבד' : '';
      const sub = [p.desc, days].filter(Boolean).join(' · ');
      // שיעור: השם והשעה בשורה אחת, הימים והרב מתחת לכל הרוחב
      if (withTeacher) return `<li class="les ${cls}"><div class="l1"><span class="nm">${esc(p.name)}</span><span class="tm">${p.at ? C.hm(p.at) : ''}</span></div>${sub ? `<div class="l2">${esc(sub)}</div>` : ''}${p.teacher ? `<div class="l2">${esc(p.teacher)}</div>` : ''}</li>`;
      const teach = withTeacher && p.teacher ? `<small class="teach">${esc(p.teacher)}</small>` : '';
      const subH = sub ? ((withTeacher || sub.length > 12) ? `<small>${esc(sub)}</small>` : ` <em class="inl">${esc(sub)}</em>`) : ''; // הערה ארוכה — בשורה קטנה מתחת
      return `<li class="${cls}"><span class="nm">${esc(p.name)}${subH}${teach}</span><span class="tm">${p.at ? C.hm(p.at) : ''}</span></li>`;
    }).join('') + '</ul></div>';
  }

  function screenPrayers(info) {
    const d = info.status.holy ? info.status.holyDate : info.t;
    const pr = C.withFast(data, d, C.itemsForDate(data, 'prayers', d));
    let ls = C.itemsForDate(data, 'lessons', d), lsTitle = 'שיעורי תורה', lsNote = '';
    // אין שיעור היום — מציגים את שיעורי השבוע (עם הימים)
    if (!ls.length && !info.status.holy) {
      const seen = new Set(), week = [];
      for (let i = 1; i <= 7; i++) {
        const nd = C.addDays(C.dateOnly(d), i);
        if (nd.getDay() === 6) continue; // שיעורי שבת מוצגים במסך השבת
        C.itemsForDate(data, 'lessons', nd).filter(x => x.day === 'chol').forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); week.push(x); } });
      }
      ls = week.sort((a, b) => (a.at.getHours() * 60 + a.at.getMinutes()) - (b.at.getHours() * 60 + b.at.getMinutes()));
      lsTitle = 'שיעורי השבוע'; lsNote = 'היום אין שיעור';
    }
    // ביום עם שיעור אחד — רק "שיעור"; ביום עם שניים — "שיעור ראשון" / "שיעור שני"
    if (!lsNote && ls.length === 1 && /^שיעור (ראשון|שני)$/.test(ls[0].name)) ls = [Object.assign({}, ls[0], { name: 'שיעור' })];
    const ttl = info.status.holy ? 'זמני התפילות' : 'זמני תפילות ושיעורים';
    return `<div class="title">${ttl}</div>
      <div class="cols two pray-even">
        <div class="panel"><h3>תפילות היום</h3>${rowsHtml(pr)}</div>
        <div class="panel"><h3>${lsTitle}${lsNote ? ` <span class="h3note">· ${lsNote}</span>` : ''}</h3>${ls.length ? rowsHtml(ls, true, !!lsNote) : '<div class="empty">אין שיעורים השבוע</div>'}</div>
      </div>`;
  }

  /* עץ הזיכרון: עלים עם שמות + לוח תחתון לאזכרות השבוע */
  // 12 לוחיות גדולות בלי עץ: 3 שורות של 4, מימין לשמאל (right, top, width)
  const LEAVES = (V2 ? [54, 245, 436] : [72, 250, 428]).reduce((L, y) => L.concat((V2 ? [0, 468, 936, 1404] : [0, 462, 924, 1386]).map((x, i) => [x, y, V2 ? 456 : 446, i < 2 ? 'r' : 'l'])), []);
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
    const swap = Math.max(2, +data.settings.iluySwapSeconds || 4) * 1000;
    const dateOf = e => { try { let t = new C.H.HDate(+e.hday, +e.hmonth, +e.hyear).renderGematriya(true); if (e.noYear) t = t.replace(/ [^ ]+$/, ''); return 'נלב"ע ' + t; } catch (er) { return ''; } };
    const leafText = e => { if (!e) return ''; const ben = e.gender === 'f' ? 'בת' : 'בן';
      return `<div class="lf-name fit" data-min="20">${esc((e.name || '').trim() + (e.suffix ? ' ' + e.suffix : ''))}</div>${e.parent ? `<div class="lf-par fit" data-min="16">${ben} ${esc(e.parent.trim())}${e.suffix ? '' : ' ז"ל'}</div>` : ''}<div class="lf-date fit" data-min="14">${esc(dateOf(e))}</div>`; };
    // לוחיות קטנות באותו סגנון כמו השלט התחתון — 4 באמצע ו-3 בצדדים מכל צד
    const leavesHtml = list => LEAVES.map(([x, y, w, side], i) =>
      `<div class="leaf pq pq-${side}" data-i="${i}" style="right:${x}px;top:calc(${y}px * var(--ky, 1));width:${w}px;${list[i] ? '' : 'visibility:hidden'}"><i class="orn tl"></i><i class="orn tr"></i><i class="orn bl"></i><i class="orn br"></i>${CANDLE('lc')}<div class="lt">${leafText(list[i])}</div></div>`).join('');
    // רק השמות מתחלפים — הנרות נשארים דולקים
    // כל העלים מתחלפים יחד ברגע אחד: מחליפים את כל הטקסטים, מתאימים גופן פעם אחת, ואז מציגים
    const swapNames = list => {
      const lfs = Array.prototype.slice.call(document.querySelectorAll('.leaves .leaf'));
      if (!lfs.length) return;
      lfs.forEach(lf => { const t = lf.querySelector('.lt'); t.classList.remove('fadein'); t.classList.add('fadeout'); });
      setTimeout(() => {
        const box = document.querySelector('.leaves'); if (!box || !box.contains(lfs[0])) return;
        lfs.forEach((lf, i) => { lf.querySelector('.lt').innerHTML = leafText(list[i]); lf.style.visibility = list[i] ? '' : 'hidden'; });
        autofit(box);
        const tx = lfs.map(lf => lf.querySelector('.lt'));
        tx.forEach(t => t.classList.remove('fadeout')); void box.offsetWidth; tx.forEach(t => t.classList.add('fadein'));
      }, 300);
    };
    // כל עמוד מלא (12 שמות) — ממשיכים מתחילת הרשימה כשמגיעים לסוף
    const nL = leavesList.length, per = LEAVES.length, pages = [];
    for (let k = 0; k < Math.ceil(nL / per); k++) pages.push(Array.from({ length: Math.min(per, nL) }, (_, i) => leavesList[(k * per + i) % nL]));
    // השלט התחתון: הכול בפנים — למעלה "אזכרת השבוע", באמצע השם, למטה התאריך והתורם
    const plaque = e => e ? `<div class="pl-lead">${week.includes(e) ? 'אזכרת השבוע · ' : ''}לעילוי נשמת</div><div class="pl-name">${esc(C.iluyLine(e))}</div><div class="pl-date">${esc(dateOf(e))}${e.donor ? `<span> · נתרם ע"י ${esc(e.donor)}</span>` : ''}</div>`
      : `<div class="pl-name">תהא נשמתם צרורה בצרור החיים</div>`;
    const swapPlaque = e => {
      const wrap = document.querySelector('.plaque-wrap'), w = wrap && wrap.querySelector('.pl-body'); if (!w) return;
      w.classList.remove('fadein'); w.classList.add('fadeout');
      setTimeout(() => {
        w.innerHTML = plaque(e); autofit(wrap);
        w.classList.remove('fadeout'); void w.offsetWidth; w.classList.add('fadein');
      }, 300);
    };
    let pi = 0, fi = 0;
    subTimer = setInterval(() => {
      if (featured.length > 1) { fi = (fi + 1) % featured.length; swapPlaque(featured[fi]); }
      // העלים מתחלפים באמצע בין שתי החלפות של השלט התחתון — לא באותו רגע, כדי שלא יהיה עומס
      if (pages.length > 1 && (Date.now() / swap | 0) % 2 === 0) { pi = (pi + 1) % pages.length; const pg = pages[pi]; setTimeout(() => swapNames(pg), swap / 2); }
    }, swap);
    return `<div class="iluy-tree">
        <div class="tree-area pqtree"><div class="pq-top"><i class="pq-l"></i><span>תהא נשמתם צרורה בצרור החיים</span><i class="pq-l"></i></div><div class="leaves">${leavesHtml(pages[0] || [])}</div></div>
        <div class="plaque-wrap"><div class="panel plaque"><i class="orn tl"></i><i class="orn tr"></i><i class="orn bl"></i><i class="orn br"></i>${CANDLE('pl-candle')}<div class="pl-body fit">${plaque(featured[0])}</div></div></div>
      </div>`;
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
      slotEnd = slotStart + each * msgs.length; // כל הודעה מקבלת את הזמן המלא
      let i = 0;
      subTimer = setInterval(() => { i = (i + 1) % msgs.length; const w = document.querySelector('.msg'); if (w) { w.innerHTML = card(msgs[i]); autofit(); } }, each);
    }
    const ttl = msgs.length === 1 && isMemorial(msgs[0]) ? 'לעילוי נשמת' : 'הודעות בית הכנסת';
    return `<div class="title">${ttl}</div><div class="msg">${card(msgs[0])}</div>`;
  }

  function screenParnasim() {
    const list = parnasimNow();
    return `<div class="title">פרנסי היום</div><div class="msg"><div class="panel">${list.map(p => `<p style="font-family:Frank;font-weight:900;font-size:84px;color:var(--blue2)">${esc(p.text)}</p>`).join('')}</div></div>`;
  }

  function screenChag(info) {
    const d = info.status.holyDate;
    const items = C.itemsForDate(data, 'prayers', d);
    const lessons = C.itemsForDate(data, 'lessons', d);
    // סוף החג: היום הקדוש האחרון ברצף
    let last = d;
    for (let i = 1; i < 4; i++) { const n = C.addDays(d, i); const hs = C.holyStatus(data, new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12)); if (hs.holy) last = n; else break; }
    const zl = C.zmanimFor(data, last);
    const end = data.settings.havdalahMode === 'rt' ? zl.rt : zl.havdalah;
    const name = info.eventNames.filter(n => !/חנוכה|ראש חודש/.test(n))[0] || 'חג שמח';
    const ph = C.chagPhotoFor(data, d);
    return (ph ? `<div class="chag-photo" style="background-image:url(img/chag/${ph}.jpg)"></div>` : '') + `<div class="title${ph ? ' on-photo' : ''}">${esc(name.replace(/:.*$/, ''))}<small>מועדים לשמחה</small></div>
      ${ph ? `<div class="chag-side panel rows-${Math.min(items.length + 1, 9)}"><h3>זמני התפילות</h3>${rowsHtml(items)}<div class="chag-end">צאת החג <b>${C.hm(end)}</b></div></div>` : ''}
      <div class="cols two"${ph ? ' style="display:none"' : ''}>
        <div class="panel"><h3>זמני התפילות</h3>${rowsHtml(items)}</div>
        <div class="panel"><h3>צאת החג</h3><div class="list-box"><ul class="rows"><li><span class="nm">צאת החג</span><span class="tm">${C.hm(end)}</span></li></ul></div>
          ${lessons.length ? `<h3 style="margin-top:20px">שיעורים</h3>${rowsHtml(lessons, true)}` : ''}</div>
      </div>`;
  }

  function screenShabbat(info) {
    if (info.status.isChag) return screenChag(info);
    const sh = C.shabbatInfo(data, info.t);
    const hav = data.settings.havdalahMode === 'rt' ? sh.rt : sh.havdalah;
    const row = (n, t, cls) => `<li class="${cls || ''}"><span class="nm">${esc(n)}</span><span class="tm">${C.hm(t)}</span></li>`;
    const rowSub = (n, sb, t) => `<li><span class="nm">${esc(n)}${sb ? `<small>${esc(sb)}</small>` : ''}</span><span class="tm">${C.hm(t)}</span></li>`;
    const sub = t => `<li class="subh"><span>${esc(t)}</span></li>`;
    const right = [sub('ערב שבת'), row('הדלקת נרות', sh.candle, 'hi')].concat(sh.friItems.map(p => row(p.name, p.at)))
      .concat([sub('מוצאי שבת'), row('צאת השבת', hav, 'hi'), row('רבנו תם', sh.rt)]).join('');
    // אותה תפילה בכמה מניינים (קומה א' / קומה ב') — בשורה אחת עם שתי שעות
    const merged = [];
    sh.satItems.forEach(p => { const m = merged.find(x => x.name === p.name); if (m) m.list.push(p); else merged.push({ name: p.name, list: [p] }); });
    const multiRow = m => m.list.length === 1 ? row(m.name, m.list[0].at)
      : `<li><span class="nm">${esc(m.name)}</span><span class="tms">${m.list.map(p => `<span class="tm">${C.hm(p.at)}${p.desc ? `<small>${esc(p.desc)}</small>` : ''}</span>`).join('')}</span></li>`;
    const rowIn = (n, sb, t) => `<li><span class="nm">${esc(n)}${sb ? ` <em class="inl">${esc(sb)}</em>` : ''}</span><span class="tm">${C.hm(t)}</span></li>`;
    const after = p => p.at && hav && p.at >= hav - 60000; // תפילות של מוצאי שבת
    // יום השבת: תפילות ושיעורים יחד, לפי סדר השעות
    const day = sh.satItems.filter(p => !after(p)).map(p => ({ at: p.at, h: rowIn(p.name, p.desc, p.at) }))
      .concat(sh.satLessons.map(p => ({ at: p.at, h: rowIn(p.name, (p.teacher || '').length <= 14 ? p.teacher : '', p.at) })))
      .sort((x, y) => (x.at || 0) - (y.at || 0));
    const motzash = sh.satItems.filter(after).map(p => ({ at: p.at, h: rowIn(p.name, p.desc, p.at) }))
      .concat([{ at: sh.rt, h: row('רבנו תם', sh.rt) }]).sort((x, y) => (x.at || 0) - (y.at || 0)).map(x => x.h);
    const parTitle = esc(sh.parasha || 'שבת קודש') + (sh.special.length ? ` <small>${esc(sh.special.join(' · '))}</small>` : '');
    const box = (h, rows) => `<div class="panel"><h3 class="fit${/<small/.test(h) ? ' two' : ''}" data-min="30">${h}</h3><div class="fit list-box" data-min="34"><ul class="rows">${rows.join('')}</ul></div></div>`;
    // בשבת עצמה — בלי ערב שבת: מימין הבוקר, משמאל אחר הצהריים ומוצאי שבת (הכל לפי הסדר)
    if (info.status.holy) {
      // חצי מימין וחצי משמאל — הכל לפי סדר השעות
      const all = day.map(x => x.h).concat([sub('מוצאי שבת')], motzash);
      let cut = Math.ceil(all.length / 2); if (/subh/.test(all[cut - 1] || '')) cut--;
      return `<div class="cols two shab-day">
        ${box('שבת קודש · ' + parTitle, all.slice(0, cut))}
        ${box('שבת קודש · המשך', all.slice(cut))}
      </div>`;
    }
    // ערב שבת: רק לפי סדר השעות (בלי הדלקת נרות שבת); בחנוכה — הדלקת נרות חנוכה
    const fri = [];
    try { if (sh.candle && C.chanukahCandles(data, new Date(sh.candle.getTime() - 60000))) { const ct = new Date(sh.candle.getTime() - (+data.settings.chanukahFriMinutes || 10) * 60000); fri.push({ at: ct, h: row('הדלקת נרות חנוכה', ct, 'hi') }); } } catch (e) { }
    sh.friItems.forEach(p => fri.push({ at: p.at, h: row(p.name, p.at) }));
    fri.sort((x, y) => (x.at || 0) - (y.at || 0));
    // הכל לפי הסדר: מימין ערב שבת ושבת בבוקר, משמאל שבת אחר הצהריים ומוצאי שבת
    const am = d => d.at && d.at.getHours() < 12;
    const rightRows = fri.map(x => x.h).concat(day.some(am) ? [sub('שבת בבוקר')] : [], day.filter(am).map(x => x.h));
    const leftRows = day.filter(d => !am(d)).map(x => x.h).concat([sub('מוצאי שבת')], motzash);
    return `<div class="cols two shab-day">
        ${box('ערב שבת', rightRows)}
        ${box('שבת קודש · ' + parTitle, leftRows)}
      </div>`;
  }

  function screenHoliday(info) {
    const up = C.upcomingHoliday(data, info.t);
    if (!up) return screenClock(info);
    const d = up.date;
    let when = up.daysLeft === 1 ? 'מחר' : `בעוד ${up.daysLeft} ימים`;
    if (up.key === 'chanukah') when += ' · הדלקת נר ראשון בערב';
    const ph = C.chagPhotoFor(data, d, up.key);
    // צום — לא "חג": כותרות משלו, ובצד זמני תחילת הצום וסיומו
    const fast = ['tevet10', 'esther', 'tamuz17', 'gedalia', 'av9'].includes(up.key);
    const tP = fast ? 'זמני התפילות בצום' : 'זמני התפילות בחג';
    const tZ = fast ? 'זמני הצום' : 'זמני היום בחג';
    return (ph ? `<div class="chag-photo" style="background-image:url(img/chag/${ph}.jpg)"></div>` : '') + `<div class="title${ph ? ' on-photo' : ''}">${esc(up.name)}<small>${when} · ${esc(new C.H.HDate(d).renderGematriya(true))}</small></div>
      ${ph ? `<div class="chag-side panel rows-${Math.min(up.items.length, 9)}"><h3>${tP}</h3>${rowsHtml(up.items)}</div>` : `<div class="cols two">
        <div class="panel"><h3>${tP}</h3>${rowsHtml(up.items)}</div>
        <div class="panel"><h3>${tZ}</h3>${(() => { const z = C.zmanimFor(data, d); return `<div class="fit list-box"><ul class="rows">${fast && up.key !== 'av9' ? `<li><span class="nm">תחילת הצום</span><span class="tm">${C.hm(z.alot)}</span></li>` : ''}<li><span class="nm">הנץ החמה</span><span class="tm">${C.hm(z.netz)}</span></li><li><span class="nm">סו"ז ק"ש גר"א</span><span class="tm">${C.hm(z.shma_gra)}</span></li><li><span class="nm">שקיעה</span><span class="tm">${C.hm(z.shkia)}</span></li><li><span class="nm">${fast ? 'סיום הצום' : 'צאת הכוכבים'}</span><span class="tm">${C.hm(z.tzeit)}</span></li></ul></div>`; })()}</div>
      </div>`}`;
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
      subTimer = setInterval(() => {
        i = (i + 1) % week.length; const w = document.querySelector('.yz-wrap'); if (!w) return;
        const oc = w.querySelector('.yz-card'); if (oc) oc.classList.add('fadeout'); setTimeout(() => { w.innerHTML = card(week[i]); autofit(w); const c = w.querySelector('.yz-card'); if (c) c.classList.add('fadein'); }, 450);
      }, each);
    }
    const dots = week.length > 1 ? `<div class="yz-count">${week.length} אזכרות השבוע</div>` : '';
    return `<div class="title">אזכרות השבוע<small>תהא נשמתם צרורה בצרור החיים</small></div>
      <div class="yz-wrap">${card(week[0])}</div>`;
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
    subTimer = setInterval(set, 100);
    setTimeout(set, 0);
    document.body.classList.add('only-clock'); // בלי הפס התחתון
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
  let lastBeat = Date.now();
  function loop() {
    lastBeat = Date.now();
    try {
      tickClock(); tickCountdown();
      const w = Math.min(1, (Date.now() - slotStart) / Math.max(1, slotEnd - slotStart));
      $('progress').firstElementChild.style.width = (w * 100) + '%';
      if (Date.now() >= slotEnd) next();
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

  // לחיצה כפולה על המסך — מעבר למערכת הניהול
  if (!PREVIEW) addEventListener('dblclick', () => { location.href = 'admin.html'; });
  C.loadData().then(d => { data = d; next(); loop(); });
})();
