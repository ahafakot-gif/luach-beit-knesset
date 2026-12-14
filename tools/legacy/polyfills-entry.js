import 'core-js/stable';
import 'regenerator-runtime/runtime';
import 'whatwg-fetch';
import 'url-search-params-polyfill';
import { Temporal } from '@js-temporal/polyfill';
// ספארי 10 לא מכיר BigInt. זמני היום מחושבים עם Temporal שעובד בלי BigInt (JSBI).
// BigInt פשוט כאן רק כדי שהעותק המובנה ב-hebcal ייטען בלי שגיאה; הוא לא משמש לחישוב.
if (typeof window.BigInt === 'undefined') window.BigInt = function (v) { return Number(v); };
if (!window.Temporal) window.Temporal = Temporal;
