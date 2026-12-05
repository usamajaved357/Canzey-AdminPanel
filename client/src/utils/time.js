/**
 * Time-zone rules (2026-12-05): the API sends every date/time as ISO-8601 UTC
 * ("2026-12-05T14:51:30Z"). The admin panel shows and edits times in Iraq time,
 * whatever the admin's own computer is set to. Date pickers
 * (<input type="datetime-local">) hold Iraq wall-clock values, and the backend
 * reads a value without a time zone as Iraq time.
 */
export const IRAQ_TZ = 'Asia/Baghdad';
const IRAQ_OFFSET_MS = 3 * 60 * 60 * 1000; // UTC+3, no daylight saving

const HAS_ZONE_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * API value -> 'YYYY-MM-DDTHH:MM' in Iraq time, for datetime-local inputs.
 * A value without a time zone (already typed in a picker) is returned as is.
 */
export function toIraqInputValue(value) {
  if (!value) return '';
  const str = String(value).trim();
  if (!HAS_ZONE_RE.test(str)) return str.replace(' ', 'T').slice(0, 16);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + IRAQ_OFFSET_MS).toISOString().slice(0, 16);
}
