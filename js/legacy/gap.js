window.LUACH_HAS=["chag-photo"];
/* גרסה לספארי ישן (אייפד 4, iOS 10): ספארי 10 לא מכיר gap בפלקס.
   הקובץ נטען רק במכשירים ישנים. הוא קורא את --lg-gap (נוסף ב-js/legacy/screen.css)
   ומוסיף שוליים לילדים, כמו ש-gap היה עושה.
   וגם במקום :has(.x) — מוסיף מחלקה lg-has-x לכל ההורים של .x (הרשימה ב-LUACH_HAS).
   וגם: ספארי 10 לא נותן גובה קבוע לאלמנט שנמתח בפלקס או בגריד, ולכן הטקסט גולש ועולה אחד על השני.
   כאן נועלים לכל אלמנט כזה את הגובה שלו בפיקסלים, מלמעלה למטה, ואז הקטנת הגופן (autofit) עובדת. */
(function () {
  'use strict';
  var touched = [];
  function num(v, fs) { if (!v) return 0; var n = parseFloat(v); if (isNaN(n)) return 0; return /em$/.test(v) ? n * fs : n; }
  function setAdd(el, prop, add) {
    var cur = getComputedStyle(el).getPropertyValue(prop);
    if (cur === 'auto') return;
    el.style.setProperty(prop, (parseFloat(cur) || 0) + add + 'px', 'important');
    touched.push([el, prop]);
  }
  var locked = [];
  // מסך שנעלם עכשיו (lg-out) — לא נוגעים בו, כדי שלא יזוז בזמן שהוא נעלם
  function inOut(el) { for (var a = el; a; a = a.parentElement) if (a.classList && a.classList.contains('lg-out')) return true; return false; }
  function isStretch(pcs, ecs) {
    var a = ecs.alignSelf; if (a === 'auto' || a === 'normal' || a === '') a = pcs.alignItems;
    return a === 'stretch' || a === 'normal' || a === '';
  }
  function lockOne(el, flexMain) {
    var h = el.offsetHeight; if (!h) return;
    el.style.setProperty('height', h + 'px', 'important');
    if (flexMain) {
      el.style.setProperty('flex-grow', '0', 'important'); el.style.setProperty('flex-shrink', '0', 'important');
      el.style.setProperty('flex-basis', 'auto', 'important'); el.style.setProperty('min-height', '0', 'important');
    }
    el.setAttribute('data-lg-lock', '1');
    locked.push(el);
  }
  function lockHeights(stage) {
    var keep = [];
    for (var i = 0; i < locked.length; i++) {
      if (inOut(locked[i])) { keep.push(locked[i]); continue; }
      var o = locked[i]; o.style.removeProperty('height'); o.style.removeProperty('flex-grow'); o.style.removeProperty('flex-shrink'); o.style.removeProperty('flex-basis'); o.style.removeProperty('min-height'); o.removeAttribute('data-lg-lock'); o.style.removeProperty('grid-template-rows');
    }
    locked = keep;
    var els = stage.querySelectorAll('*');
    for (i = 0; i < els.length; i++) {
      var el = els[i], p = el.parentElement; if (!p) continue;
      if (el.classList.contains('lg-out')) { i += el.getElementsByTagName('*').length; continue; }
      var ecs = getComputedStyle(el);
      if (ecs.display === 'none' || ecs.position === 'fixed') continue;
      var pLocked = p === stage || p.getAttribute('data-lg-lock') === '1';
      if (ecs.position === 'absolute') {
        // אלמנט עם top וגם bottom — הגובה שלו ידוע, אז נועלים אותו
        if (pLocked && ecs.top !== 'auto' && ecs.bottom !== 'auto' && el.style.height === '') lockOne(el, false);
        continue;
      }
      var pcs = getComputedStyle(p), pd = pcs.display;
      if (pd === 'flex' || pd === 'inline-flex') {
        if (pcs.flexDirection.indexOf('column') === 0) {
          if (parseFloat(ecs.flexGrow) > 0 && pLocked) lockOne(el, true);
        } else if (pLocked && pcs.flexWrap === 'nowrap' && isStretch(pcs, ecs)) lockOne(el, false);
      } else if ((pd === 'grid' || pd === 'inline-grid') && pLocked && isStretch(pcs, ecs)) {
        var rows = (pcs.gridTemplateRows || '').trim().split(/\s+/);
        if (rows.length === 1) {
          var ph = p.clientHeight - (parseFloat(pcs.paddingTop) || 0) - (parseFloat(pcs.paddingBottom) || 0);
          if (ph > 0) { p.style.setProperty('grid-template-rows', ph + 'px', 'important'); locked.push(p); }
          lockOne(el, false);
        }
      }
    }
  }
  // גלישה שמאלה: ספארי ישן לא סופר אותה ב-scrollWidth כשהכיוון מימין לשמאל
  window.lgOverLeft = function (el) {
    var r = el.getBoundingClientRect(), sc = el.offsetWidth ? r.width / el.offsetWidth : 1;
    var left = r.left + (parseFloat(getComputedStyle(el).borderLeftWidth) || 0) * sc - 2 * sc;
    var all = el.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var q = all[i].getBoundingClientRect();
      if (q.width && q.left < left) {
        var pos = getComputedStyle(all[i]).position;
        if (pos !== 'absolute' && pos !== 'fixed') return true;
      }
    }
    return false;
  };
  // ספארי 10 באייפד: עמודת גריד נמתחת לפי התוכן (גם עם minmax(0,1fr)), ואז כרטיס עולה על השכן או יוצא מהמסך,
  // והטקסט בפנים "לא גולש" — לכן בודקים גם אם הכרטיס חורג מהמסך או נוגע בכרטיס שלידו
  window.lgOverOut = function (el) {
    var stage = document.getElementById('stage'); if (!stage) return false;
    var sr = stage.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.left < sr.left - 1 || r.right > sr.right + 1) return true;
    for (var a = el; a && a.parentElement && a !== stage; a = a.parentElement) {
      var pd = getComputedStyle(a.parentElement).display;
      if (pd !== 'grid' && pd !== 'inline-grid') continue;
      var ar = a.getBoundingClientRect();
      if (ar.left < sr.left - 1 || ar.right > sr.right + 1) return true;
      for (var b = a.parentElement.firstElementChild; b; b = b.nextElementSibling) {
        if (b === a || getComputedStyle(b).position === 'absolute') continue;
        var br = b.getBoundingClientRect();
        if (!br.width || !br.height) continue;
        var ox = Math.min(ar.right, br.right) - Math.max(ar.left, br.left), oy = Math.min(ar.bottom, br.bottom) - Math.max(ar.top, br.top);
        if (ox > 2 && oy > 2) return true;
      }
    }
    return false;
  };
  var HAS = window.LUACH_HAS || [];
  function markHas(stage) {
    for (var h = 0; h < HAS.length; h++) {
      var c = 'lg-has-' + HAS[h], old = stage.querySelectorAll('.' + c), i;
      for (i = 0; i < old.length; i++) old[i].classList.remove(c);
      var hits = stage.querySelectorAll('.' + HAS[h]);
      for (i = 0; i < hits.length; i++) for (var p = hits[i].parentElement; p && p !== stage.parentElement; p = p.parentElement) p.classList.add(c);
    }
  }
  function run() {
    var i;
    var keepT = [];
    for (i = 0; i < touched.length; i++) { if (inOut(touched[i][0])) keepT.push(touched[i]); else touched[i][0].style.removeProperty(touched[i][1]); }
    touched = keepT;
    var stage = document.getElementById('stage'); if (!stage) return;
    markHas(stage);
    var els = stage.querySelectorAll('*');
    for (i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.classList.contains('lg-out')) { i += el.getElementsByTagName('*').length; continue; }
      var cs = getComputedStyle(el);
      if (cs.display !== 'flex' && cs.display !== 'inline-flex') continue;
      var g = (cs.getPropertyValue('--lg-gap') || '').trim();
      if (!g || g === 'none') continue;
      var fs = parseFloat(cs.fontSize) || 16, parts = g.split(/\s+/);
      var rg = num(parts[0], fs), cg = parts.length > 1 ? num(parts[1], fs) : rg;
      if (!rg && !cg) continue;
      var kids = [];
      for (var k = el.firstElementChild; k; k = k.nextElementSibling) {
        var kc = getComputedStyle(k);
        if (kc.display === 'none' || kc.position === 'absolute' || kc.position === 'fixed') continue;
        kids.push(k);
      }
      if (kids.length < 2) continue;
      var dir = cs.flexDirection, col = dir.indexOf('column') === 0, rev = dir.indexOf('reverse') > 0;
      if (cs.flexWrap !== 'nowrap') {
        for (var w = 0; w < kids.length; w++) {
          setAdd(kids[w], 'margin-top', rg / 2); setAdd(kids[w], 'margin-bottom', rg / 2);
          setAdd(kids[w], 'margin-left', cg / 2); setAdd(kids[w], 'margin-right', cg / 2);
        }
        continue;
      }
      var gap = col ? rg : cg; if (!gap) continue;
      var rtl = cs.direction === 'rtl';
      var prop = col ? (rev ? 'margin-bottom' : 'margin-top') : ((rtl !== rev) ? 'margin-right' : 'margin-left');
      for (var j = 1; j < kids.length; j++) setAdd(kids[j], prop, gap);
    }
    lockHeights(stage);
  }
  var pending = false, skipObs = false;
  // מעבר בין מסכים: הישן נעלם (0.45 שנ'), החדש נבנה מיד אבל שקוף — רווחים, גבהים וגודל גופן מסודרים
  // לפני שהוא מצויר — ואז הוא מופיע. כך לא רואים טקסט שקופץ ומסתדר.
  window.lgSwap = function (main, html, fit) {
    var olds = main.querySelectorAll('.screen'), had = false;
    for (var i = 0; i < olds.length; i++) {
      var o = olds[i];
      if (o.classList.contains('lg-out')) { o.parentNode.removeChild(o); continue; }
      had = true;
      var ids = o.querySelectorAll('[id]'); for (var j = 0; j < ids.length; j++) ids[j].removeAttribute('id');
      o.classList.remove('lg-in'); o.classList.remove('lg-late'); o.classList.remove('entering'); o.classList.add('lg-out');
      (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 1000); })(o);
    }
    var d = document.createElement('div');
    d.className = 'screen lg-in' + (had ? ' lg-late' : '');
    d.innerHTML = html;
    skipObs = true;
    main.appendChild(d);
    run();
    fit(d);
  };
  function soon() { if (pending) return; pending = true; Promise.resolve().then(function () { pending = false; run(); }); }
  function start() {
    var stage = document.getElementById('stage'); if (!stage) return;
    new MutationObserver(function (list) {
      if (skipObs) { skipObs = false; return; }
      for (var i = 0; i < list.length; i++) {
        var a = list[i].addedNodes;
        if (a.length === 1 && a[0].className === 'v2-bg') continue; // תמונת הרקע התחלפה — אין מה לסדר מחדש
        // החלפת שם בתוך עלה או בשלט — התיבה בגודל קבוע, אין מה לסדר מחדש. זה חוסך עבודה כבדה לאייפד הישן
        var tg = list[i].target;
        if (tg && tg.closest && tg.closest('.lt, .pl-body, .pl-side')) continue;
        for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) { soon(); return; }
      }
    }).observe(stage, { childList: true, subtree: true });
    window.addEventListener('resize', soon);
    // אחרי שהגופנים נטענו — שוב רווחים, גבהים והתאמת גופן
    function again() { run(); if (window.lgAutofit) requestAnimationFrame(function () { window.lgAutofit(); }); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(again);
    window.addEventListener('load', function () { setTimeout(again, 300); });
    run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
