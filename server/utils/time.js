/**
 * Time-zone rules (2026-12-05):
 *  - The database stores every date/time in UTC (each connection runs
 *    `SET time_zone = '+00:00'`, see database/connection.js).
 *  - The API returns every DATETIME/TIMESTAMP as ISO-8601 UTC with a "Z"
 *    ("2026-12-05T14:51:30Z"). Clients convert to local time themselves.
 *  - Dates typed by admins (draw date, campaign start/end, content schedule)
 *    mean Iraq time (Asia/Baghdad, UTC+3, no daylight saving) unless the value
 *    already carries "Z" or an explicit offset.
 */

export const BUSINESS_TIME_ZONE = 'Asia/Baghdad';
export const BUSINESS_UTC_OFFSET_MINUTES = 180; // Iraq has no DST

const NAIVE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;
const HAS_ZONE_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function pad(n) {
  return String(n).padStart(2, '0');
}

/** Date -> 'YYYY-MM-DD HH:MM:SS' in UTC (what we write to MySQL). */
export function toDbUtc(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

/**
 * Admin input -> UTC string for MySQL, or null for empty/invalid input.
 * - '2026-12-10T18:00' / '2026-12-10 18:00:00' / '2026-12-10' -> Iraq time
 * - '2026-12-10T15:00:00Z' / '...+03:00' / a Date -> taken as an exact instant
 */
export function adminInputToDb(value) {
  if (value === undefined || value === null || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : toDbUtc(value);

  const str = String(value).trim();
  if (!str || str === 'null' || str === 'undefined') return null;

  if (HAS_ZONE_RE.test(str)) {
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : toDbUtc(d);
  }

  const m = str.match(NAIVE_RE);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', s = '00'] = m;
  const utcMs = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) - BUSINESS_UTC_OFFSET_MINUTES * 60 * 1000;
  const date = new Date(utcMs);
  return Number.isNaN(date.getTime()) ? null : toDbUtc(date);
}

/** MySQL UTC string 'YYYY-MM-DD HH:MM:SS' -> '...T...Z' (null for empty/zero dates). */
export function dbUtcToIso(value) {
  if (value === null || value === undefined) return null;
  const str = String(value);
  if (!str || str.startsWith('0000-00-00')) return null;
  const [datePart, timePart = '00:00:00'] = str.split(' ');
  return `${datePart}T${timePart.split('.')[0]}Z`;
}
