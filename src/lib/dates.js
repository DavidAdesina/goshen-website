/**
 * Date helpers. The church is in Nigeria, so "today" means today in Lagos time
 * (WAT, UTC+1, no summer time), whatever computer builds the site.
 *
 * Dates in content files are plain "YYYY-MM-DD" strings. We compare them as strings,
 * which avoids the classic bug where new Date("2026-05-22") is read as UTC midnight
 * and shows as the previous day in some time zones.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

/** Today's date in Lagos as "YYYY-MM-DD". */
function todayInLagos(now = new Date()) {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(now);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** "2026-04-03" → { day: 3, month: "April", short: "Apr", year: 2026 } */
function parts(value) {
  const [y, m, d] = value.split('-').map(Number);
  return { day: d, month: MONTHS[m - 1], short: MONTHS[m - 1].slice(0, 3), year: y };
}

/** Human date range: "22 May 2026", "3 – 5 April 2026", "31 Dec 2025 – 2 Jan 2026". */
function formatRange(start, end) {
  if (!start) return 'Date to be confirmed';
  const a = parts(start);
  if (!end || end === start) return `${a.day} ${a.month} ${a.year}`;
  const b = parts(end);
  if (a.year !== b.year) return `${a.day} ${a.short} ${a.year} – ${b.day} ${b.short} ${b.year}`;
  if (a.month !== b.month) return `${a.day} ${a.month} – ${b.day} ${b.month} ${b.year}`;
  return `${a.day} – ${b.day} ${a.month} ${a.year}`;
}

module.exports = { isValidDate, todayInLagos, parts, formatRange };
