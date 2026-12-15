/* בונה גרסה לספארי ישן (אייפד 4, iOS 10.3) לתוך js/legacy.
   מריצים אחרי כל שינוי ב-js/*.js או js/screen.css:  cd tools/legacy && npm i && npm run build */
const fs = require('fs'), path = require('path');
const babel = require('@babel/core'), esbuild = require('esbuild');
const postcss = require('postcss'), autoprefixer = require('autoprefixer');
const ROOT = path.resolve(__dirname, '../..'), OUT = path.join(ROOT, 'js/legacy');
const TARGETS = { ios: '10.3', safari: '10.1' };
const BROWSERS = ['ios_saf >= 10.3', 'safari >= 10.1'];
fs.mkdirSync(OUT, { recursive: true });
// ספארי 10 לא מכיר 5n — הופכים ל-BigInt('5'), ו-polyfills.js מגדיר BigInt פשוט כשהוא חסר
const bigintToCall = ({ types: t }) => ({ visitor: { BigIntLiteral(p) { p.replaceWith(t.callExpression(t.identifier('BigInt'), [t.stringLiteral(p.node.value)])); } } });

(async () => {
  // 1. השלמות חסרות (Object.fromEntries וכו')
  // רק מה שחסר בספארי 10.1
  const entry = babel.transformSync(fs.readFileSync(path.join(__dirname, 'polyfills-entry.js'), 'utf8'), { babelrc: false, configFile: false, sourceType: 'module',
    presets: [['@babel/preset-env', { targets: TARGETS, modules: false, useBuiltIns: 'entry', corejs: require('core-js/package.json').version }]] }).code;
  const poly = await esbuild.build({ stdin: { contents: entry, resolveDir: __dirname }, bundle: true, write: false, format: 'iife', minify: true, target: 'es2015' });
  const polyEs = babel.transformSync(poly.outputFiles[0].text, { babelrc: false, configFile: false, compact: true, sourceType: 'script',
    presets: [['@babel/preset-env', { targets: TARGETS, modules: false }]] }).code;
  fs.writeFileSync(path.join(OUT, 'polyfills.js'), polyEs);

  // 2. הקוד עצמו בתחביר שספארי 10 מכיר
  for (const f of ['hebcal.min.js', 'core.js', 'screen.js']) {
    let src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
    if (f === 'hebcal.min.js') {
      // hebcal מתקין Temporal משלו (צריך BigInt). בגרסה הישנה — רק אם אין כבר Temporal.
      const re = /(Object\.defineProperties\(globalThis,(\w+)\(\{Temporal:\w+\}\)\),Object\.defineProperties\(Intl,\2\(\{DateTimeFormat:\w+\}\)\),Object\.defineProperties\(Date\.prototype,\2\(\{toTemporalInstant:\w+\}\)\));/;
      if (!re.test(src)) throw new Error('hebcal: Temporal install line not found — check the legacy build');
      src = src.replace(re, 'globalThis.Temporal||($1);');
    }
    if (f === 'screen.js') {
      // בספארי ישן טקסט שגולש שמאלה (מימין לשמאל) לא נספר ב-scrollWidth — בודקים גם את זה (lgOverLeft ב-gap.js)
      const s0 = 'el.scrollWidth > el.clientWidth + 2';
      if (src.split(s0).length !== 2) throw new Error('screen.js: autofit overflow check not found — check the legacy build');
      src = src.replace(s0, '(' + s0 + ' || (window.lgOverLeft && window.lgOverLeft(el)) || (window.lgOverOut && window.lgOverOut(el)))');
      // אחרי שהגופנים נטענים (באייפד ישן זה לוקח זמן) — gap.js מריץ שוב את התאמת הגופן
      const s1 = '  /* ---------- כותרת ---------- */';
      if (src.split(s1).length !== 2) throw new Error('screen.js: header marker not found — check the legacy build');
      src = src.replace(s1, '  window.lgAutofit = autofit;\n' + s1);
      // מעבר בין מסכים באייפד ישן: הישן נעלם, החדש מוכן במלואו בלי שרואים, ואז מופיע (lgSwap ב-gap.js)
      const s2 = '    // מעבר רך: המסך הקודם נעלם לאט בזמן שהחדש מופיע';
      if (src.split(s2).length !== 2) throw new Error('screen.js: screen transition marker not found — check the legacy build');
      src = src.replace(s2, '    if (window.lgSwap) return window.lgSwap(main, html, autofit);\n' + s2);
      // הבהוב הנרות כבד מדי לאייפד ישן: רק הנרות הגדולים, ולאט יותר
      const s3 = '      if (!f) return;';
      if (src.split(s3).length !== 2) throw new Error('screen.js: candle flicker line not found — check the legacy build');
      src = src.replace(s3, "      if (!f || c.classList.contains('lc')) return;");
      const s4 = '  }, 110);';
      if (src.split(s4).length !== 2) throw new Error('screen.js: candle flicker interval not found — check the legacy build');
      src = src.replace(s4, '  }, 300);');
    }
    const out = babel.transformSync(src, { babelrc: false, configFile: false, compact: true, comments: false, sourceType: 'script',
      presets: [['@babel/preset-env', { targets: TARGETS, modules: false, bugfixes: true }]], plugins: [bigintToCall] }).code;
    fs.writeFileSync(path.join(OUT, f), out);
  }

  // 3. עיצוב: אותו קובץ, עם תחליפים למה שספארי 10 לא מכיר
  const css = fs.readFileSync(path.join(ROOT, 'js/screen.css'), 'utf8').replace(/url\((['"]?)\.\.\//g, 'url($1../../');
  const cssOpts = {};
  const res = await postcss([autoprefixer({ overrideBrowserslist: BROWSERS }), require('./oldsafari-css')(cssOpts)])
    .process(css, { from: undefined });
  fs.writeFileSync(path.join(OUT, 'screen.css'), res.css + '\n' + fs.readFileSync(path.join(__dirname, 'extra.css'), 'utf8'));
  fs.writeFileSync(path.join(OUT, 'gap.js'), 'window.LUACH_HAS=' + JSON.stringify([...(cssOpts.has || [])]) + ';\n' + fs.readFileSync(path.join(__dirname, 'gap.js'), 'utf8'));
  console.log('legacy build done');
})().catch(e => { console.error(e); process.exit(1); });
