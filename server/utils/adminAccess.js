/**
 * Per-section access for admin panel users.
 *
 * super_admin and admin can do everything. manager and staff get a level per
 * section, stored in admin_users.permissions as JSON, e.g. {"orders":"manage"}.
 *   view   → read the section (GET/HEAD requests)
 *   manage → read and change it
 * Admin users and Testing (settings) are never grantable: admins only.
 *
 * Keep ACCESS_SECTIONS in step with client/src/utils/roles.js.
 */
export const ACCESS_SECTIONS = [
  'overview', 'orders', 'customers',
  'prizes', 'products', 'draws', 'tickets',
  'notifications', 'banners', 'promos',
];

export const ACCESS_LEVELS = ['none', 'view', 'manage'];
export const FULL_ACCESS_ROLES = ['super_admin', 'admin'];
export const LIMITED_ROLES = ['manager', 'staff'];

const RANK = { none: 0, view: 1, manage: 2 };

/** Parse whatever the DB returns (JSON column, string or null) into a clean map. */
export function normalizePermissions(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch { obj = null; }
  }
  const out = {};
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out;
  for (const section of ACCESS_SECTIONS) {
    const level = obj[section];
    if (level === 'view' || level === 'manage') out[section] = level;
  }
  return out;
}

/** Validate a permissions body from the admin panel. Returns { value } or { error }. */
export function parsePermissionsInput(input) {
  if (input === null) return { value: {} };
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'permissions must be an object of section → level' };
  }
  for (const [section, level] of Object.entries(input)) {
    if (!ACCESS_SECTIONS.includes(section)) return { error: `Unknown section: ${section}` };
    if (!ACCESS_LEVELS.includes(level)) return { error: `Level for ${section} must be one of: ${ACCESS_LEVELS.join(', ')}` };
  }
  return { value: normalizePermissions(input) };
}

/** True when this admin may use `section` at `need` ('view' | 'manage'). */
export function hasAccess(admin, section, need = 'view') {
  if (!admin) return false;
  if (FULL_ACCESS_ROLES.includes(admin.role)) return true;
  const level = normalizePermissions(admin.permissions)[section] || 'none';
  return RANK[level] >= RANK[need];
}

/** Effective permissions to send to the panel (full roles get manage everywhere). */
export function effectivePermissions(admin) {
  if (FULL_ACCESS_ROLES.includes(admin?.role)) {
    return Object.fromEntries(ACCESS_SECTIONS.map((s) => [s, 'manage']));
  }
  return normalizePermissions(admin?.permissions);
}
