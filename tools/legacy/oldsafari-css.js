/* תחליפים לספארי 10 (אייפד 4): inset, gap בגריד, gap בפלקס, :has() (שני האחרונים בעזרת js/legacy/gap.js)
   ו-space-evenly (ספארי 10 לא מכיר: space-between + שני אלמנטים ריקים לפני ואחרי) */
module.exports = (opts = {}) => ({
  postcssPlugin: 'oldsafari-css',
  Once(root, { Rule, Declaration }) {
    root.walkDecls(d => {
      const imp = d.important;
      if (d.prop === 'inset') {
        const v = require('postcss').list.space(d.value);
        const [t, r = t, b = t, l = r] = v;
        [['top', t], ['right', r], ['bottom', b], ['left', l]].forEach(([p, val]) => d.cloneBefore({ prop: p, value: val, important: imp }));
      } else if (d.prop === 'gap') {
        d.cloneBefore({ prop: 'grid-gap', value: d.value, important: imp });
        d.cloneBefore({ prop: '--lg-gap', value: d.value, important: imp });
      } else if (d.prop === 'row-gap') {
        d.cloneBefore({ prop: 'grid-row-gap', value: d.value, important: imp });
      } else if (d.prop === 'justify-content' && d.value === 'space-evenly') {
        d.value = 'space-between';
        const rule = d.parent;
        if (rule.type === 'rule' && !rule._lgEven) {
          rule._lgEven = true;
          const sel = require('postcss').list.comma(rule.selector);
          rule.after(new Rule({ selector: sel.map(x => x + '::before').concat(sel.map(x => x + '::after')).join(', '),
            nodes: [new Declaration({ prop: 'content', value: "''" }), new Declaration({ prop: 'display', value: 'block' }), new Declaration({ prop: 'flex', value: 'none' })] }));
        }
      } else if (d.prop === 'column-gap') {
        d.cloneBefore({ prop: 'grid-column-gap', value: d.value, important: imp });
      }
    });
    // :has(.x) — ספארי 10 לא מכיר. במקומו מחלקה lg-has-x, ש-gap.js מוסיף להורים של .x
    root.walkRules(r => {
      if (r.selector.indexOf(':has(') < 0) return;
      r.selector = r.selector.replace(/:has\(\.([\w-]+)\)/g, (m, n) => { (opts.has || (opts.has = new Set())).add(n); return '.lg-has-' + n; });
      if (r.selector.indexOf(':has(') >= 0) throw new Error('unsupported :has() selector: ' + r.selector);
    });
    // משתנה לא עובר בירושה לילדים
    root.prepend(new Rule({ selector: '*', nodes: [new Declaration({ prop: '--lg-gap', value: 'none' })] }));
  }
});
module.exports.postcss = true;
