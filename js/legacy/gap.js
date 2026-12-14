window.LUACH_HAS=["chag-photo"];
/* גרסה לספארי ישן (אייפד 4, iOS 10): ספארי 10 לא מכיר gap בפלקס.
   הקובץ נטען רק במכשירים ישנים. הוא קורא את --lg-gap (נוסף ב-js/legacy/screen.css)
   ומוסיף שוליים לילדים, כמו ש-gap היה עושה.
   וגם במקום :has(.x) — מוסיף מחלקה lg-has-x לכל ההורים של .x (הרשימה ב-LUACH_HAS). */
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
    for (i = 0; i < touched.length; i++) touched[i][0].style.removeProperty(touched[i][1]);
    touched = [];
    var stage = document.getElementById('stage'); if (!stage) return;
    markHas(stage);
    var els = stage.querySelectorAll('*');
    for (i = 0; i < els.length; i++) {
      var el = els[i], cs = getComputedStyle(el);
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
  }
  var pending = false;
  function soon() { if (pending) return; pending = true; Promise.resolve().then(function () { pending = false; run(); }); }
  function start() {
    var stage = document.getElementById('stage'); if (!stage) return;
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var a = list[i].addedNodes;
        for (var j = 0; j < a.length; j++) if (a[j].nodeType === 1) { soon(); return; }
      }
    }).observe(stage, { childList: true, subtree: true });
    window.addEventListener('resize', soon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
    run();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
