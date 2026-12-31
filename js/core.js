/* לוח בית כנסת — ליבת החישובים (משותף למסך ולניהול) */
(function (global) {
  'use strict';
  const H = global.hebcal;
  const { HDate, Zmanim, GeoLocation, HebrewCalendar, Sedra, flags, gematriya, months } = H;

  const STORAGE_KEY = 'luach_beit_knesset_data_v1';

  /* ---------- סוגי ימים לתפילות ושיעורים ---------- */
  const DAY_TYPES = [
    ['chol', 'חול'], ['erev_shabbat', 'ערב שבת'], ['shabbat', 'שבת'], ['rosh_chodesh', 'ראש חודש'],
    ['rh1', "ראש השנה א'"], ['rh2', "ראש השנה ב'"], ['gedalia', 'צום גדליה'], ['kippur', 'יום כיפור'],
    ['erev_kippur', 'ערב יום כיפור'], ['sukkot', 'סוכות'], ['chm_sukkot', 'חול המועד סוכות'],
    ['hoshana', 'הושענא רבא'], ['shmini', 'שמיני עצרת ושמחת תורה'], ['chanukah', 'חנוכה'],
    ['tevet10', 'צום עשרה בטבת'], ['esther', 'תענית אסתר'], ['purim', 'פורים'], ['shushan', 'שושן פורים'],
    ['pesach', 'פסח'], ['chm_pesach', 'חול המועד פסח'], ['pesach7', 'שביעי של פסח'],
    ['shoah', 'יום השואה'], ['zikaron', 'יום הזיכרון'], ['atzmaut', 'יום העצמאות'],
    ['yerushalayim', 'יום ירושלים'], ['shavuot', 'שבועות'], ['tamuz17', 'צום י"ז בתמוז'], ['av9', "ט' באב"]
  ];
  const DAY_TYPE_NAME = Object.fromEntries(DAY_TYPES);

  /* בסיסי זמן */
  const BASES = [
    ['fixed', 'שעה קבועה'], ['alot', 'עלות השחר'], ['misheyakir', 'טלית ותפילין'], ['netz', 'הנץ החמה'],
    ['shma_mga', 'סו"ז ק"ש מג"א'], ['shma_gra', 'סו"ז ק"ש גר"א'], ['tfila_mga', 'סו"ז תפילה מג"א'],
    ['tfila_gra', 'סו"ז תפילה גר"א'], ['chatzot', 'חצות היום'], ['mincha_g', 'מנחה גדולה'],
    ['mincha_k', 'מנחה קטנה'], ['plag', 'פלג המנחה'], ['candle', 'הדלקת נרות'], ['shkia', 'שקיעה'],
    ['tzeit', 'צאת הכוכבים'], ['havdalah', 'צאת שבת'], ['rt', 'צאת שבת ר"ת'], ['chatzot_layla', 'חצות הלילה'],
    ['none', 'ללא שעה']
  ];
  const BASE_NAME = Object.fromEntries(BASES);

  const SCREEN_TYPES = [
    ['messages', 'הודעות'], ['prayers', 'זמני תפילות ושיעורים'], ['iluy', 'עילוי נשמת (עץ)'], ['yahrzeit', 'אזכרות השבוע (מסך גדול)'],
    ['zmanim', 'זמני היום'], ['parnasim', 'פרנסים'], ['clock', 'לוח שעון'],
    ['shabbat', 'זמני שבת וחג'], ['holiday', 'חג מתקרב'], ['chanukah', 'חנוכייה']
  ];

  /* ---------- נתוני ברירת מחדל (דוגמה לקדושי צה"ל) ---------- */
  function defaultData() {
    return {
      version: 1,
      savedAt: 0,
      settings: {
        name: 'בית כנסת קדושי צה"ל',
        city: 'חולון',
        address: '',
        logo: '',
        rightText: 'בראשות\nהרב משה מערבי שליט"א',
        leftText: 'המסך נתרם לעילוי נשמת\nמזל טוב בת יפה',
        lat: 32.0158, lng: 34.7874, elevation: 30, tz: 'Asia/Jerusalem',
        il: true,
        nusach: 'sefaradi',
        candleMinutes: 20,
        havdalahMode: 'tzeit',      // tzeit | rt
        havdalahMinutes: 0,          // תוספת דקות לצאת שבת
        rtMinutes: 72,
        dayChange: 'midnight',       // midnight | shkia
        clock24: true,
        reloadHour: 3,               // רענון מלא של המסך כל לילה
        reloadEveryHours: 0,         // רענון נוסף כל X שעות (0 = רק בלילה)
        holidayAheadDays: 7,
        iluyMode: 'seven',           // seven = שבוע לפני האזכרה ועד יום האזכרה | week = שבוע הפטירה (מיום שישי)
        iluySwapSeconds: 4,
        adarLeap: 'adar2',           // נפטר באדר בשנה פשוטה — בשנה מעוברת: adar1 | adar2
        netzBefore: 18, yahrzeitSeconds: 4, netzBlinkSeconds: 6, netzEnabled: true,
        shmaBefore: 15, shmaEnabled: false, shmaMethod: 'gra',
        theme: 'gold'
      },
      screens: [
        { id: 's1', type: 'messages', on: true, seconds: 15, shabbat: true },
        { id: 's2', type: 'prayers', on: true, seconds: 40, shabbat: false },
        { id: 's3', type: 'iluy', on: true, seconds: 40, shabbat: true },
        { id: 's10', type: 'yahrzeit', on: true, seconds: 20, shabbat: true },
        { id: 's4', type: 'zmanim', on: true, seconds: 15, shabbat: false },
        { id: 's5', type: 'shabbat', on: true, seconds: 20, shabbat: true },
        { id: 's6', type: 'holiday', on: true, seconds: 20, shabbat: true },
        { id: 's7', type: 'parnasim', on: true, seconds: 8, shabbat: false },
        { id: 's8', type: 'clock', on: false, seconds: 15, shabbat: false },
        { id: 's9', type: 'chanukah', on: true, seconds: 15, shabbat: true }
      ],
      prayers: [
        { id: 'p1', day: 'chol', name: 'שחרית', desc: '', base: 'fixed', time: '06:30', offset: 0, round: 'none', weekdays: [] },
        { id: 'p2', day: 'chol', name: 'מנחה', desc: '', base: 'shkia', time: '', offset: -20, round: 'up5', weekdays: [0, 1, 2, 3, 4] },
        { id: 'p3', day: 'chol', name: 'ערבית', desc: '', base: 'tzeit', time: '', offset: 0, round: 'up5', weekdays: [0, 1, 2, 3, 4] },
        { id: 'p4', day: 'chol', name: 'ערבית שנייה', desc: '', base: 'fixed', time: '19:30', offset: 0, round: 'none', weekdays: [0, 2] },
        { id: 'p5', day: 'erev_shabbat', name: 'מנחה וקבלת שבת', desc: '', base: 'candle', time: '', offset: 10, round: 'none', weekdays: [] },
        { id: 'p6', day: 'shabbat', name: 'שחרית', desc: '', base: 'fixed', time: '08:00', offset: 0, round: 'none', weekdays: [] },
        { id: 'p7', day: 'shabbat', name: 'מנחה', desc: '', base: 'shkia', time: '', offset: -40, round: 'down5', weekdays: [] },
        { id: 'p8', day: 'shabbat', name: 'ערבית מוצאי שבת', desc: '', base: 'havdalah', time: '', offset: 0, round: 'none', weekdays: [] }
      ],
      lessons: [
        { id: 'l1', day: 'chol', name: 'שיעור', teacher: 'הרב משה מערבי שליט"א', base: 'fixed', time: '17:30', offset: 0, round: 'none', weekdays: [0, 1, 2, 4] },
        { id: 'l2', day: 'chol', name: 'שיעור שני', teacher: 'הרב משה מערבי שליט"א', base: 'fixed', time: '18:30', offset: 0, round: 'none', weekdays: [0, 2] }
      ],
      iluy: [],
      messages: [],
      parnasim: []
    };
  }

  function mergeDefaults(d) {
    const def = defaultData();
    if (!d || typeof d !== 'object') return def;
    const out = Object.assign({}, def, d);
    out.settings = Object.assign({}, def.settings, d.settings || {});
    ['screens', 'prayers', 'lessons', 'iluy', 'messages', 'parnasim'].forEach(k => { if (!Array.isArray(out[k])) out[k] = def[k]; });
    // מסכים חדשים שנוספו בגרסה — להוסיף בסוף
    def.screens.forEach(s => {
      if (out.screens.find(x => x.type === s.type)) return;
      // מסך אזכרות — מיד אחרי עץ הזיכרון, דולק
      if (s.type === 'yahrzeit') { const i = out.screens.findIndex(x => x.type === 'iluy'); out.screens.splice(i < 0 ? out.screens.length : i + 1, 0, Object.assign({}, s)); return; }
      out.screens.push(Object.assign({}, s, { on: false }));
    });
    return out;
  }

  function loadLocal() {
    try { const s = global.localStorage.getItem(STORAGE_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function saveLocal(d) {
    d.savedAt = Date.now();
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
  }
  async function loadData() {
    let file = null;
    try {
      const r = await fetch('data.json?t=' + Date.now(), { cache: 'no-store' });
      if (r.ok) file = await r.json();
    } catch (e) { /* קובץ לא זמין (למשל פתיחה מקומית) */ }
    // זמני היום מלוח "אור החיים" (הערוץ @ORHAHAIM) — מתעדכן כל שבוע, גובר על החישוב
    try {
      const rz = await fetch('zmanim.json?t=' + Date.now(), { cache: 'no-store' });
      if (rz.ok) global.__ZMO = (await rz.json()).days || {};
    } catch (e) { /* אין קובץ — נשארים עם החישוב */ }
    const local = loadLocal();
    let d = local;
    if (file && (!local || (file.savedAt || 0) > (local.savedAt || 0))) d = file;
    return mergeDefaults(d);
  }

  /* ---------- זמן (כולל הדמיה לתצוגה מקדימה) ---------- */
  let simOffset = 0;
  function setSimulated(isoLocal) {
    if (!isoLocal) { simOffset = 0; return; }
    const t = new Date(isoLocal).getTime();
    if (!isNaN(t)) simOffset = t - Date.now();
  }
  function now() { return new Date(Date.now() + simOffset); }

  /* ---------- עזרי זמן ---------- */
  const pad = n => String(n).padStart(2, '0');
  function hm(d) { return d ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : ''; }
  function dateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function roundTime(d, mode) {
    if (!d || !mode || mode === 'none') return d;
    const x = new Date(d); x.setSeconds(0, 0);
    // דקה שהתחילה כבר נחשבת — שניות מעגלים קדימה רק בעיגול כלפי מעלה
    if (mode === 'up5' && d.getSeconds() > 0) x.setMinutes(x.getMinutes() + 1);
    const m = x.getMinutes(), r = m % 5;
    if (r === 0) return x;
    if (mode === 'up5') x.setMinutes(m + (5 - r));
    else if (mode === 'down5') x.setMinutes(m - r);
    else if (mode === 'near5') x.setMinutes(r >= 3 ? m + (5 - r) : m - r);
    return x;
  }

  /* ---------- זמני היום ---------- */
  function zmanimFor(data, day) {
    const s = data.settings;
    const gloc = new GeoLocation(s.city || 'city', +s.lat, +s.lng, +s.elevation || 0, s.tz || 'Asia/Jerusalem');
    const d0 = dateOnly(day);
    const z = new Zmanim(gloc, d0, true);
    const shkia = z.sunset();
    // שיטת "אור החיים" (כמו בלוח ניסן): צאת הכוכבים = 13.5 דקות זמניות אחרי השקיעה,
    // צאת שבת וחג = שקיעה + 31.15 דקות (נבדק מול 63 עמודים מודפסים של הלוח, עמודת ת"א: הפרש עד דקה), ר"ת = 72 דקות זמניות
    const zmanit = (shkia - z.sunrise()) / 720; // דקה זמנית במילישניות
    const tzeit = new Date(shkia.getTime() + 13.5 * zmanit);
    const tzeitShabbat = new Date(shkia.getTime() + 31.15 * 60000);
    // מג"א לפי "אור החיים": היום מעלות השחר (72 דק' זמניות לפני הנץ) עד צאת (72 דק' זמניות אחרי השקיעה)
    const alot72 = new Date(z.sunrise().getTime() - 72 * zmanit);
    const hourMGA = ((shkia.getTime() + 72 * zmanit) - alot72.getTime()) / 12;
    // הנץ הנראה כמו בלוח "אור החיים" (עמודת ת"א): השמש 0.4° מעל האופק, בלי גובה המקום
    const netzVisible = new Zmanim(gloc, d0, false).timeAtAngle(s.netzAngle == null ? -0.4 : +s.netzAngle, true);
    const res = {
      alot: alot72, misheyakir: z.misheyakir(), netz: netzVisible,
      shma_mga: new Date(alot72.getTime() + 3 * hourMGA), shma_gra: z.sofZmanShma(),
      tfila_mga: new Date(alot72.getTime() + 4 * hourMGA), tfila_gra: z.sofZmanTfilla(),
      chatzot: z.chatzot(), mincha_g: z.minchaGedola(), mincha_k: z.minchaKetana(),
      plag: z.plagHaMincha(), shkia: shkia, tzeit: tzeit,
      chatzot_layla: z.chatzotNight ? z.chatzotNight() : null,
      candle: new Date(shkia.getTime() - (s.candleMinutes || 20) * 60000),
      havdalah: new Date(tzeitShabbat.getTime() + (s.havdalahMinutes || 0) * 60000),
      rt: new Date(shkia.getTime() + (s.rtMinutes || 72) * zmanit)
    };
    if (/[?&]z=/.test(location.search)) Object.keys(res).forEach(k => { if (res[k]) res[k] = new Date(res[k].getTime() + 7200000); }); // צילום בלבד, דפדפן בשעון UTC
    // זמנים מהלוח המודפס (אם יש ליום הזה)
    const ov = (global.__ZMO || {})[`${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}`];
    if (ov && s.useLuachTimes !== false) {
      const at = hm => { const [h, m] = String(hm).split(':').map(Number); const x = new Date(d0); x.setHours(h, m, 0, 0); return x; };
      Object.keys(ov).forEach(k => { if (k in res && /^\d{1,2}:\d{2}$/.test(ov[k])) res[k] = at(ov[k]); });
      if (ov.shkia && !ov.candle) res.candle = new Date(res.shkia.getTime() - (s.candleMinutes || 20) * 60000);
      res.fromLuach = true;
    }
    return res;
  }

  // שעון קיץ בישראל (לפי אזור הזמן של המחשב)
  function isSummer(day) {
    const d = dateOnly(day); d.setHours(12);
    const jan = new Date(d.getFullYear(), 0, 1, 12).getTimezoneOffset();
    return d.getTimezoneOffset() < jan;
  }
  function fixedTimeFor(item, day) {
    if (item.timeSummer !== undefined && item.timeSummer !== null && isSummer(day)) return item.timeSummer;
    return item.time;
  }
  function resolveTime(item, data, day, zm) {
    if (!item || item.base === 'none') return null;
    if (item.base === 'fixed') {
      const tt = fixedTimeFor(item, day);
      // שעה קבועה בחורף, ובקיץ לפי זמן היום (למשל שעה לפני מנחה)
      if (!tt && item.summerBase && isSummer(day)) return resolveTime(Object.assign({}, item, { base: item.summerBase, offset: +item.summerOffset || 0, summerBase: '' }), data, day, zm);
      if (!tt) return null;
      const [h, m] = tt.split(':').map(Number);
      const d = dateOnly(day); d.setHours(h, m || 0, 0, 0);
      return roundTime(new Date(d.getTime() + (+item.offset || 0) * 60000), item.round);
    }
    // "לפי יום ראשון" — הזמן של כל השבוע נקבע לפי יום ראשון (כמו בלוח ניסן), כדי שלא ישתנה באמצע השבוע
    if (item.weekRef === 'sun' && dateOnly(day).getDay() !== 0) {
      const sun = addDays(dateOnly(day), -dateOnly(day).getDay());
      const r = resolveTime(Object.assign({}, item, { weekRef: '' }), data, sun);
      if (!r) return null;
      const out = dateOnly(day); out.setHours(r.getHours(), r.getMinutes(), 0, 0);
      return out;
    }
    zm = zm || zmanimFor(data, day);
    let b = zm[item.base];
    // הדלקת נרות / צאת שבת — כשמוגדר ביום אחר משתמשים בזמן של אותו יום
    if (!b) return null;
    if (item.base === 'havdalah' && data.settings.havdalahMode === 'rt') b = zm.rt;
    return roundTime(new Date(b.getTime() + (+item.offset || 0) * 60000), item.round);
  }

  /* ---------- מידע על היום ---------- */
  // אירועים שלא נהוגים בבית הכנסת — לא להציג (למשל "חג הבנות" בראש חודש טבת)
  const SKIP_EVENTS = /^(Chag HaBanot|Sigd|Erev Sigd|Yom HaAliyah|Hebrew Language Day|Herzl Day|Jabotinsky Day|Ben-Gurion Day|Family Day|Yitzhak Rabin Memorial Day|Rosh Hashana LaBehemot)/;
  function holidaysOn(data, d) {
    const hd = new HDate(dateOnly(d));
    return (HebrewCalendar.getHolidaysOnDate(hd, !!data.settings.il) || []).filter(e => {
      const f = e.getFlags();
      return !(f & flags.DAF_YOMI) && !(f & flags.MOLAD) && !SKIP_EVENTS.test(e.getDesc());
    });
  }

  function holidayKeys(events, gdate) {
    const keys = [];
    events.forEach(e => {
      const d = e.getDesc(); const f = e.getFlags();
      if (/^Rosh Hashana \d/.test(d)) keys.push('rh1');
      else if (d === 'Rosh Hashana II') keys.push('rh2');
      else if (d === 'Erev Yom Kippur') keys.push('erev_kippur');
      else if (d === 'Yom Kippur') keys.push('kippur');
      else if (d.startsWith('Tzom Gedaliah')) keys.push('gedalia');
      else if (d === 'Sukkot I' || d === 'Sukkot II') keys.push('sukkot');
      else if (d.startsWith('Sukkot') && (f & flags.CHOL_HAMOED)) keys.push('chm_sukkot');
      else if (d.startsWith('Sukkot VII')) keys.push('hoshana');
      else if (d === 'Shmini Atzeret' || d === 'Simchat Torah') keys.push('shmini');
      else if (d.startsWith('Chanukah')) keys.push('chanukah');
      else if (d === 'Tu BiShvat') keys.push('tubishvat');
      else if (d === 'Lag BaOmer') keys.push('lagbaomer');
      else if (d.startsWith('Asara B')) keys.push('tevet10');
      else if (d.startsWith("Ta'anit Esther")) keys.push('esther');
      else if (d === 'Purim') keys.push('purim');
      else if (d === 'Shushan Purim') keys.push('shushan');
      else if (d === 'Pesach I' || d === 'Pesach II') keys.push('pesach');
      else if (d.startsWith('Pesach') && (f & flags.CHOL_HAMOED)) keys.push('chm_pesach');
      else if (d === 'Pesach VII' || d === 'Pesach VIII') keys.push('pesach7');
      else if (d.startsWith('Yom HaShoah')) keys.push('shoah');
      else if (d.startsWith('Yom HaZikaron')) keys.push('zikaron');
      else if (d.startsWith("Yom HaAtzma")) keys.push('atzmaut');
      else if (d.startsWith('Yom Yerushalayim')) keys.push('yerushalayim');
      else if (d === 'Shavuot' || d === 'Shavuot I' || d === 'Shavuot II') keys.push('shavuot');
      else if (d.startsWith('Tzom Tammuz')) keys.push('tamuz17');
      else if (d.startsWith("Tish'a B'Av")) keys.push('av9');
      else if (f & flags.ROSH_CHODESH) keys.push('rosh_chodesh');
    });
    return keys;
  }

  /* האם עכשיו "זמן קודש" (שבת/יום טוב) — מהדלקת נרות עד צאת */
  function holyStatus(data, t) {
    t = t || now();
    const today = dateOnly(t);
    const zToday = zmanimFor(data, today);
    const isAssur = d => HebrewCalendar.getHolidaysOnDate(new HDate(d), !!data.settings.il) &&
      (HebrewCalendar.getHolidaysOnDate(new HDate(d), !!data.settings.il) || []).some(e => e.getFlags() & flags.CHAG);
    const holyDay = d => d.getDay() === 6 || isAssur(d);
    const todayHoly = holyDay(today), tomorrowHoly = holyDay(addDays(today, 1));
    const endT = (data.settings.havdalahMode === 'rt') ? zToday.rt : zToday.havdalah;
    let holy = false;
    if (todayHoly && t < endT) holy = true;           // בתוך השבת/חג (עד צאת)
    if (tomorrowHoly && t >= zToday.candle) holy = true; // מהדלקת נרות
    // "יום ההלכתי" של השבת: אם אנחנו בערב (אחרי הדלקה) — היום הקדוש הוא מחר
    const holyDate = (tomorrowHoly && t >= zToday.candle) ? addDays(today, 1) : today;
    return { holy, holyDate, isShabbat: holy && holyDate.getDay() === 6, isChag: holy && isAssur(holyDate) };
  }

  function dayInfo(data, t) {
    t = t || now();
    const s = data.settings;
    let civ = dateOnly(t);
    const zToday = zmanimFor(data, civ);
    // תאריך עברי: מתחלף בשקיעה
    let hd = new HDate(civ);
    if (t >= zToday.shkia) hd = hd.next();
    const displayCiv = (s.dayChange === 'shkia' && t >= zToday.shkia) ? addDays(civ, 1) : civ;
    const status = holyStatus(data, t);
    const effDate = status.holy ? status.holyDate : displayCiv;
    const events = holidaysOn(data, effDate);
    const keys = holidayKeys(events, effDate);
    let parasha = '';
    try {
      const sat = addDays(effDate, (6 - effDate.getDay() + 7) % 7);
      const shd = new HDate(sat);
      const sed = new Sedra(shd.getFullYear(), !!s.il);
      const p = sed.lookup(shd);
      if (p && !p.chag) parasha = 'פרשת ' + p.parsha.map(x => H.Locale.gettext(x, 'he-x-NoNikud')).join('-');
      else if (p && p.chag) parasha = '';
    } catch (e) { }
    return {
      t, civ, effDate, hd, events, keys, status, parasha,
      hebDate: hd.renderGematriya(true),
      weekdayName: ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת קודש'][effDate.getDay()],
      eventNames: events.filter(e => !(e.getFlags() & flags.PARSHA_HASHAVUA)).map(e => {
        let n = stripNikud(e.render('he')).replace(/\s*\d{4}\s*$/, '').trim();
        if (e.getDesc().startsWith('Chanukah')) {
          const ehd = new HDate(effDate);
          const start = new HDate(25, months.KISLEV, ehd.getMonth() === months.KISLEV ? ehd.getFullYear() : ehd.getFullYear());
          const day = ehd.deltaDays(start) + 1;
          n = day <= 0 ? 'ערב חנוכה — הדלקת נר ראשון' : 'חנוכה — יום ' + gematriya(day);
        }
        return n;
      })
    };
  }


  /* צום קל: תחילת הצום (עלות השחר) וסיום הצום (צאת הכוכבים, או "fast_end" מהלוח אם נכתב) */
  const MINOR_FASTS = ['tevet10', 'esther', 'tamuz17', 'gedalia'];
  function fastTimes(data, date) {
    const d = dateOnly(date);
    const keys = holidayKeys(holidaysOn(data, d), d);
    if (!keys.some(k => MINOR_FASTS.includes(k))) return [];
    const z = zmanimFor(data, d);
    const pad2 = n => String(n).padStart(2, '0');
    const ov = (global.__ZMO || {})[`${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`] || {};
    let end = z.tzeit;
    if (/^\d{1,2}:\d{2}$/.test(ov.fast_end || '')) { const [h, m] = ov.fast_end.split(':'); end = new Date(d); end.setHours(+h, +m, 0, 0); }
    return [{ id: 'fast_s', name: 'תחילת הצום', desc: '', at: z.alot, weekdays: [] }, { id: 'fast_e', name: 'סיום הצום', desc: '', at: end, weekdays: [] }];
  }
  function withFast(data, date, items) {
    return items.concat(fastTimes(data, date)).sort((a, b) => (a.at ? a.at.getTime() : 0) - (b.at ? b.at.getTime() : 0));
  }
  function stripNikud(str) { return String(str || '').replace(/[֑-ׇ]/g, ''); }

  /* איזה "סוג יום" חל לתפילות לתאריך נתון */
  function dayTypeFor(data, date) {
    const d = dateOnly(date);
    const keys = holidayKeys(holidaysOn(data, d), d);
    const isSat = d.getDay() === 6, isFri = d.getDay() === 5;
    const list = [];
    // חג עם רשימה משלו קודם
    keys.forEach(k => list.push(k));
    if (isSat) list.push('shabbat');
    if (isFri) list.push('erev_shabbat');
    list.push('chol');
    return list;
  }

  function itemsForDate(data, kind, date) {
    const d0 = dateOnly(date);
    const types = dayTypeFor(data, d0);
    const tomorrowTypes = dayTypeFor(data, addDays(d0, 1)).filter(t => t !== 'chol' && t !== 'erev_shabbat' && t !== 'rosh_chodesh');
    const all = (data[kind] || []).filter(p => {
      const iso = `${d0.getFullYear()}-${pad(d0.getMonth() + 1)}-${pad(d0.getDate())}`;
      if (p.dateFrom && iso < p.dateFrom) return false;
      if (p.dateTo && iso > p.dateTo) return false;
      return true;
    });
    const wd = d0.getDay();
    // יום מיוחד שיש לו רשימה — מחליף את חול/שבת; ראש חודש וחנוכה מוסיפים
    const additive = ['rosh_chodesh', 'chanukah', 'erev_shabbat'];
    let base = null;
    for (const ty of types) {
      if (additive.includes(ty)) continue;
      if (all.some(p => p.day === ty && !p.erev)) { base = ty; break; }
    }
    if (!base) base = (wd === 6) ? 'shabbat' : 'chol';
    let chosen = all.filter(p => p.day === base && !p.erev);
    types.filter(ty => additive.includes(ty)).forEach(ty => { chosen = chosen.concat(all.filter(p => p.day === ty)); });
    // תפילות "ערב" של היום שלמחרת (ערב שבת / ערב חג)
    const erevItems = all.filter(p => p.erev && tomorrowTypes.includes(p.day));
    const tomorrowBase = tomorrowTypes.find(t => all.some(p => p.day === t && p.erev));
    const erevChosen = tomorrowBase ? erevItems.filter(p => p.day === tomorrowBase) : [];
    chosen = chosen.filter(p => !p.weekdays || !p.weekdays.length || p.weekdays.includes(wd));
    // חג שנכנס ישר לשבת או ליום טוב נוסף — עוד לא יצא, ולכן אין "ערבית צאת החג"
    if (base !== 'shabbat') {
      const nx = addDays(d0, 1);
      const nextHoly = nx.getDay() === 6 || (HebrewCalendar.getHolidaysOnDate(new HDate(nx), !!data.settings.il) || []).some(e => e.getFlags() & flags.CHAG);
      if (nextHoly) chosen = chosen.filter(p => p.base !== 'havdalah');
    }
    const zm = zmanimFor(data, d0);
    let res = chosen.map(p => Object.assign({}, p, { at: resolveTime(p, data, d0, zm) }));
    if (erevChosen.length) {
      // בערב שבת/חג — תפילות החול של אחר הצהריים מוחלפות בתפילות הערב
      const noon = new Date(d0); noon.setHours(12, 0, 0, 0);
      res = res.filter(p => base !== 'chol' || !p.at || p.at < noon);
      res = res.concat(erevChosen.map(p => Object.assign({}, p, { at: resolveTime(p, data, d0, zm) })));
    }
    // תפילה עם שעה קבועה שאין לה שעה בעונה הזאת — לא מוצגת
    res = res.filter(p => p.base !== 'fixed' || p.at);
    return res.sort((a, b) => (a.at ? a.at.getTime() : 9e15) - (b.at ? b.at.getTime() : 9e15));
  }

  /* ---------- עילוי נשמת ---------- */
  function yahrzeitThisYear(data, entry, hyear) {
    if (!entry.hday || !entry.hmonth || !entry.hyear) return null;
    let month = +entry.hmonth;
    const death = new HDate(+entry.hday, month, +entry.hyear);
    let y = null;
    try { y = HebrewCalendar.getYahrzeit(hyear, death); } catch (e) { y = null; }
    if (!y) return null;
    // נפטר באדר בשנה פשוטה, והשנה מעוברת — לפי ההגדרה
    if (month === months.ADAR_I && !HDate.isLeapYear(+entry.hyear) && HDate.isLeapYear(hyear)) {
      const m = data.settings.adarLeap === 'adar1' ? months.ADAR_I : months.ADAR_II;
      y = new HDate(Math.min(+entry.hday, HDate.daysInMonth(m, hyear)), m, hyear);
    }
    return y;
  }

  function nextYahrzeit(data, entry, fromDate) {
    const hd = new HDate(dateOnly(fromDate));
    for (const yy of [hd.getFullYear() - 1, hd.getFullYear(), hd.getFullYear() + 1]) {
      const y = yahrzeitThisYear(data, entry, yy);
      if (y && y.greg() >= addDays(dateOnly(fromDate), -8)) return y;
    }
    // טרם עברה שנה — תאריך הפטירה עצמו
    if (entry.hday && entry.hmonth && entry.hyear) return new HDate(+entry.hday, +entry.hmonth, +entry.hyear);
    return null;
  }

  function iluyWindow(data, yDate) {
    const g = dateOnly(yDate.greg());
    if (data.settings.iluyMode !== 'week') return [addDays(g, -7), g]; // שבוע מראש, עד היום עצמו
    // שבוע הפטירה: מיום שישי שלפני ועד שבת שאחרי השבוע (ראשון–שבת)
    const sunday = addDays(g, -g.getDay());
    return [addDays(sunday, -2), addDays(sunday, 6)];
  }

  function iluyForNow(data, t) {
    t = t || now();
    const today = dateOnly(t);
    const week = [], always = [];
    (data.iluy || []).forEach(e => {
      if (e.hidden) return;
      // השבוע הראשון אחרי הפטירה
      if (e.hday && e.hmonth && e.hyear) {
        try {
          const dd = new HDate(+e.hday, +e.hmonth, +e.hyear);
          const g = dateOnly(dd.greg());
          if (today >= g && today <= addDays(g, 6)) { week.push(Object.assign({}, e, { yDate: dd })); return; } // 7 ימים מהפטירה, אחר כך רק בעץ
        } catch (err) { }
      }
      const y = nextYahrzeit(data, e, today);
      if (y) {
        const [a, b] = iluyWindow(data, y);
        if (today >= a && today <= b) { week.push(Object.assign({}, e, { yDate: y })); return; }
      }
      always.push(Object.assign({}, e, { yDate: y }));
    });
    week.sort((a, b) => a.yDate.greg() - b.yDate.greg());
    return { week, always };
  }

  // ז"ל בסוף השורה; ברשומה עם suffix (למשל הי"ד) — הסיומת מיד אחרי שם הנפטר, לפני שמות ההורים
  function iluyLine(e) {
    const ben = e.gender === 'f' ? 'בת' : 'בן';
    const name = (e.name || '').trim();
    const parent = (e.parent || '').trim();
    const par = parent ? ' ' + ben + ' ' + parent : '';
    return e.suffix ? name + ' ' + e.suffix + par : name + par + ' ז"ל';
  }
  function hebDateText(h) {
    if (!h) return '';
    return h.renderGematriya(true).replace(/^[^ ]+ /, m => m); // "כ״א כסלו תשפ״ז"
  }

  /* ---------- הודעות ---------- */
  function activeMessages(data, t, holy) {
    t = t || now();
    const today = dateOnly(t);
    return (data.messages || []).filter(m => {
      if (m.hidden) return false;
      if (m.from && today < new Date(m.from + 'T00:00')) return false;
      if (m.to && today > new Date(m.to + 'T00:00')) return false;
      if (holy && !m.shabbat) return false;
      return (m.title || m.text);
    });
  }

  /* ---------- חג מתקרב ---------- */
  const MAJOR = ['rh1', 'kippur', 'sukkot', 'shmini', 'purim', 'pesach', 'pesach7', 'shavuot', 'av9', 'tevet10', 'esther', 'tamuz17', 'gedalia', 'atzmaut', 'zikaron', 'yerushalayim', 'shoah', 'tubishvat', 'lagbaomer'];
  // תמונת רקע לכל חג (img/chag/*.jpg)
  const CHAG_PHOTO = { rh1: 'rosh', rh2: 'rosh', kippur: 'kippur', sukkot: 'sukkot', chm_sukkot: 'sukkot', hoshana: 'sukkot', shmini: 'simchat', chanukah: 'chanukah', tubishvat: 'tubishvat', purim: 'purim', shushan: 'purim', esther: 'tisha', pesach: 'pesach', chm_pesach: 'pesach', pesach7: 'pesach', lagbaomer: 'lagbaomer', shavuot: 'shavuot', atzmaut: 'atzmaut', av9: 'tisha', tevet10: 'tisha', tamuz17: 'tisha', gedalia: 'tisha' };
  function chagPhotoFor(data, d, key) {
    if (data.settings.chagPhotos === false) return null;
    if (key && CHAG_PHOTO[key]) return CHAG_PHOTO[key];
    const ks = holidayKeys(holidaysOn(data, d), d); const k = ks.find(x => CHAG_PHOTO[x]);
    return k ? CHAG_PHOTO[k] : null;
  }
  function upcomingHoliday(data, t) {
    t = t || now();
    const n = +data.settings.holidayAheadDays || 0;
    if (n <= 0) return null;
    const today = dateOnly(t);
    if (holyStatus(data, t).holy) return null;
    const todayKeys = holidayKeys(holidaysOn(data, today), today);
    for (let i = 1; i <= n; i++) {
      const d = addDays(today, i);
      const ev = holidaysOn(data, d);
      const keys = holidayKeys(ev, d).filter(k => MAJOR.includes(k));
      if (keys.length) {
        // לא מציגים אם החג כבר התחיל היום
        if (todayKeys.includes(keys[0])) return null;
        const name = stripNikud((ev.find(e => holidayKeys([e], d).length) || ev[0]).render('he')).replace(/:.*$/, '').replace(/\s*\d{4}\s*$/, '').trim();
        return { date: d, key: keys[0], name, daysLeft: i, items: withFast(data, d, itemsForDate(data, 'prayers', d)) };
      }
    }
    return null;
  }

  /* ---------- פרטי היום (הוספות בתפילה ותזכורות) ---------- */
  function dayDetails(data, info) {
    const out = [];
    const hd = new HDate(info.effDate);
    const m = hd.getMonth(), d = hd.getDate();
    const s = data.settings;
    info.eventNames.forEach(n => out.push(n));
    // משיב הרוח / מוריד הטל — משמיני עצרת עד פסח א'
    const afterShmini = (m === months.TISHREI && d >= 22) || [8, 9, 10, 11, 12, 13].includes(m) || (m === months.NISAN && d < 15);
    out.push(afterShmini ? 'משיב הרוח ומוריד הגשם' : 'מוריד הטל');
    // שאלת גשמים — מז' חשון (בארץ) עד פסח
    const rain = (m === months.CHESHVAN && d >= 7) || [9, 10, 11, 12, 13].includes(m) || (m === months.NISAN && d < 15);
    if (s.nusach === 'sefaradi') out.push(rain ? 'ברך עלינו' : 'ברכנו');
    else out.push(rain ? 'ותן טל ומטר לברכה' : 'ותן ברכה');
    const keys = info.keys;
    if (keys.includes('rosh_chodesh') || keys.includes('chm_sukkot') || keys.includes('chm_pesach')) out.push('יעלה ויבוא');
    if (keys.includes('chanukah') || keys.includes('purim')) out.push('על הניסים');
    if (info.events.some(e => e.getFlags() & (flags.MINOR_FAST | flags.MAJOR_FAST))) out.push('עננו');
    if (keys.includes('chanukah') || keys.includes('rosh_chodesh') || keys.includes('chm_pesach') || keys.includes('chm_sukkot')) out.push('הלל');
    // ספירת העומר
    if ((m === months.NISAN && d >= 16) || m === months.IYYAR || (m === months.SIVAN && d <= 5)) {
      const start = new HDate(16, months.NISAN, hd.getFullYear());
      const omer = hd.deltaDays(start) + 1;
      if (omer >= 1 && omer <= 49) out.push('ספירת העומר: היום ' + omer + ' לעומר');
    }
    // ברכת הלבנה (מנהג ספרד מז' בחודש, אשכנז מג') עד ט"ו
    const fromDay = s.nusach === 'sefaradi' ? 7 : 3;
    if (d >= fromDay && d <= 14 && m !== months.TISHREI && m !== months.AV) out.push('זמן ברכת הלבנה');
    return Array.from(new Set(out));
  }

  /* ---------- חנוכה: כמה נרות (מחצות היום — הנרות של הלילה הקרוב) ---------- */
  const ORD = ['', 'ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני'];
  function chanukahCandles(data, t) {
    t = t || now();
    const d0 = dateOnly(t);
    const hd = new HDate(d0);
    const y = hd.getMonth() === months.KISLEV ? hd.getFullYear() : hd.getFullYear();
    const eve = new HDate(24, months.KISLEV, (hd.getMonth() === months.TEVET) ? hd.getFullYear() : y);
    const tonight = hd.deltaDays(eve) + 1;      // מספר הנר שמדליקים הערב
    const zm = zmanimFor(data, d0);
    // כמו בלוח ניסן: ביום דולקים הנרות של אתמול בערב, וכתוב "הערב מדליקים נר X".
    // מתחלף אחרי ערבית של היום (ערב שבת — בזמן הדלקת נרות חנוכה; אם אין ערבית — צאת הכוכבים)
    let sw = zm.tzeit;
    try {
      if (d0.getDay() === 5) sw = new Date(zm.shkia.getTime() - (20 + (+data.settings.chanukahFriMinutes || 10)) * 60000);
      else {
        const ar = itemsForDate(data, 'prayers', d0).filter(p => p.at && /ערבית/.test(p.name)).sort((a, b) => a.at - b.at)[0];
        if (ar) sw = ar.at;
      }
    } catch (e) { }
    if (t >= sw) {
      if (tonight < 1 || tonight > 8) return null;
      return { n: tonight, label: 'היום נר ' + ORD[tonight] };
    }
    if (tonight >= 1 && tonight <= 8) return { n: tonight - 1, label: 'הערב מדליקים נר ' + ORD[tonight] };
    if (tonight === 9) return { n: 8, label: 'יום שמיני של חנוכה' };
    return null;
  }

  /* ---------- הפטרה ---------- */
  const BOOKS = { 'Joshua': 'יהושע', 'Judges': 'שופטים', 'I Samuel': 'שמואל א', 'II Samuel': 'שמואל ב', 'I Kings': 'מלכים א', 'II Kings': 'מלכים ב',
    'Isaiah': 'ישעיהו', 'Jeremiah': 'ירמיהו', 'Ezekiel': 'יחזקאל', 'Hosea': 'הושע', 'Joel': 'יואל', 'Amos': 'עמוס', 'Obadiah': 'עובדיה',
    'Jonah': 'יונה', 'Micah': 'מיכה', 'Nahum': 'נחום', 'Habakkuk': 'חבקוק', 'Zephaniah': 'צפניה', 'Haggai': 'חגי', 'Zechariah': 'זכריה', 'Malachi': 'מלאכי' };
  function hebRef(ref) {
    return String(ref || '').split(';').map(part => {
      part = part.trim();
      const m = part.match(/^((?:I+ )?[A-Za-z]+)\s+(.+)$/); if (!m) return part;
      const book = BOOKS[m[1]] || m[1];
      const g = n => gematriya(+n).replace(/[׳״'"]/g, '');
      const range = m[2].replace(/(\d+):(\d+)/g, (_, c, v) => g(c) + ' ' + g(v)).replace(/-(\d+)(?!\s|\d)/g, (_, v) => '-' + g(v)).replace('-', ' – ');
      return book + ' ' + range;
    }).join('; ');
  }
  function haftaraFor(data, t) {
    try {
      if (!H.getLeyningOnDate) return '';
      const d0 = dateOnly(t || now());
      const sat = addDays(d0, (6 - d0.getDay() + 7) % 7);
      const l = H.getLeyningOnDate(new HDate(sat), !!data.settings.il);
      if (!l) return '';
      const ref = (data.settings.nusach === 'sefaradi' && l.sephardic) ? l.sephardic : l.haftara;
      return ref ? 'הפטרה: ' + hebRef(ref) : '';
    } catch (e) { return ''; }
  }

  /* ---------- שבת הקרובה ---------- */
  function shabbatInfo(data, t) {
    t = t || now();
    const today = dateOnly(t);
    let fri = addDays(today, (5 - today.getDay() + 7) % 7);
    if (today.getDay() === 6) fri = addDays(today, -1);
    const sat = addDays(fri, 1);
    const zf = zmanimFor(data, fri), zs = zmanimFor(data, sat);
    const hs = new HDate(sat);
    let parasha = '';
    try { const p = new Sedra(hs.getFullYear(), !!data.settings.il).lookup(hs); if (p && !p.chag) parasha = 'פרשת ' + p.parsha.map(x => H.Locale.gettext(x, 'he-x-NoNikud')).join('-'); } catch (e) { }
    const ev = holidaysOn(data, sat).filter(e => e.getFlags() & flags.SPECIAL_SHABBAT).map(e => stripNikud(e.render('he')));
    // שבת מברכים: ראש חודש בשבוע שאחרי (לא לפני תשרי)
    for (let i = 1; i <= 7; i++) {
      const hdn = new HDate(addDays(sat, i));
      if (hdn.getDate() === 1 && hdn.getMonth() !== months.TISHREI) {
        ev.push('שבת מברכים חודש ' + stripNikud(hdn.getMonthName ? H.Locale.gettext(hdn.getMonthName(), 'he-x-NoNikud') : ''));
        break;
      }
      if (hdn.getDate() === 30) { /* ר"ח בן יומיים — ל' בחודש */ ev.push('שבת מברכים חודש ' + H.Locale.gettext(hdn.next().getMonthName(), 'he-x-NoNikud')); break; }
    }
    return {
      fri, sat, parasha, special: ev,
      candle: zf.candle, havdalah: zs.havdalah, rt: zs.rt,
      friItems: itemsForDate(data, 'prayers', fri).filter(p => p.day === 'erev_shabbat' || p.erev),
      satItems: itemsForDate(data, 'prayers', sat),
      satLessons: itemsForDate(data, 'lessons', sat)
    };
  }

  /* ---------- ספירה לאחור (נץ / קריאת שמע) ---------- */
  function countdownNow(data, t) {
    t = t || now();
    const s = data.settings;
    const zm = zmanimFor(data, t);
    const list = [];
    const blink = (s.netzBlinkSeconds == null ? 6 : +s.netzBlinkSeconds) * 1000;
    if (s.netzEnabled) list.push({ kind: 'netz', title: 'הנץ החמה', at: zm.netz, before: +s.netzBefore || 0 });
    if (s.shmaEnabled) list.push({ kind: 'shma', title: 'סוף זמן קריאת שמע', at: s.shmaMethod === 'mga' ? zm.shma_mga : zm.shma_gra, before: +s.shmaBefore || 0 });
    for (const c of list) {
      const a = c.at.getTime() - c.before * 60000, b = c.at.getTime() + blink;
      if (t.getTime() >= a && t.getTime() <= b) return Object.assign(c, { left: c.at.getTime() - t.getTime() });
    }
    return null;
  }

  global.LuachCore = {
    H, STORAGE_KEY, DAY_TYPES, DAY_TYPE_NAME, BASES, BASE_NAME, SCREEN_TYPES,
    defaultData, mergeDefaults, loadData, loadLocal, saveLocal,
    setSimulated, now, hm, pad, dateOnly, addDays, roundTime,
    zmanimFor, resolveTime, dayInfo, holyStatus, dayTypeFor, itemsForDate,
    iluyForNow, iluyLine, hebDateText, nextYahrzeit, activeMessages, upcomingHoliday, chagPhotoFor, withFast, fastTimes,
    dayDetails, shabbatInfo, countdownNow, stripNikud, gematriya, chanukahCandles, haftaraFor, hebRef, isSummer
  };
})(typeof window !== 'undefined' ? window : globalThis);
