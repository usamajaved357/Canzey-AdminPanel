/**
 * What each admin user may open in the panel.
 *
 * super_admin and admin: everything. manager and staff: the sections their
 * account was given (Off / View / Manage), stored on the server as
 * admin_users.permissions. The server checks the same thing on every request
 * (server/utils/adminAccess.js + middleware/auth.js requireAccess): keep the
 * section keys in step with ACCESS_SECTIONS there.
 */
export const FULL_ACCESS_ROLES = ['super_admin', 'admin'];
export const LIMITED_ROLES = ['manager', 'staff'];

/** Grantable sections, in sidebar order. */
export const ACCESS_SECTIONS = [
  { key: 'overview', label: 'Overview', group: 'Sales', path: '/home', view: 'See sales and prize totals' },
  { key: 'orders', label: 'Orders', group: 'Sales', path: '/orders', view: 'See orders and shipments', manage: 'Change status, payment, notes, book shipping' },
  { key: 'customers', label: 'Customers', group: 'Sales', path: '/customers', view: 'See customers and their orders', manage: 'Add, edit and suspend customers' },
  { key: 'prizes', label: 'Prizes', group: 'Prizes', path: '/campaigns', view: 'See prizes and ticket counts', manage: 'Add, edit and close prizes' },
  { key: 'products', label: 'Products', group: 'Prizes', path: '/products', view: 'See T-shirts and stock', manage: 'Add, edit and hide T-shirts' },
  { key: 'draws', label: 'Draws', group: 'Prizes', path: '/draws', view: 'See draws and ticket pools', manage: 'Pick winners' },
  { key: 'tickets', label: 'Tickets', group: 'Prizes', path: '/tickets', view: 'See every ticket', manage: 'Mark winners' },
  { key: 'notifications', label: 'Notifications', group: 'Marketing', path: '/notifications', view: 'See sent notifications', manage: 'Send notifications' },
  { key: 'banners', label: 'Banners', group: 'Marketing', path: '/banners', view: 'See home banners', manage: 'Add, edit and order banners' },
  { key: 'promos', label: 'Promos', group: 'Marketing', path: '/promos', view: 'See promos and pop-ups', manage: 'Add, edit and order promos' },
];

/** Pages that are never grantable: admins and super admins only. */
export const ADMIN_ONLY_PATHS = ['/users', '/settings'];
/** Pages every signed-in admin user may open. */
export const OPEN_PATHS = ['/profile'];

const PATH_SECTION = {
  '/home': 'overview',
  '/dashboard': 'overview',
  ...Object.fromEntries(ACCESS_SECTIONS.map((s) => [s.path, s.key])),
};

const matches = (path, base) => path === base || path.startsWith(`${base}/`);

export function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}') || {};
  } catch {
    return {};
  }
}

export function getStoredRole() {
  return getStoredUser().role || null;
}

/** Accepts a role string or a user object. */
export function hasFullAccess(roleOrUser = getStoredUser()) {
  const role = typeof roleOrUser === 'string' ? roleOrUser : roleOrUser?.role;
  return FULL_ACCESS_ROLES.includes(role);
}

/** 'none' | 'view' | 'manage' for one section. */
export function accessLevel(section, user = getStoredUser()) {
  if (hasFullAccess(user)) return 'manage';
  const level = user?.permissions?.[section];
  return level === 'view' || level === 'manage' ? level : 'none';
}

export function sectionForPath(path) {
  const base = Object.keys(PATH_SECTION).find((p) => matches(path, p));
  return base ? PATH_SECTION[base] : null;
}

export function canOpenPath(path, user = getStoredUser()) {
  if (hasFullAccess(user)) return true;
  if (OPEN_PATHS.some((p) => matches(path, p))) return true;
  if (ADMIN_ONLY_PATHS.some((p) => matches(path, p))) return false;
  const section = sectionForPath(path);
  return section ? accessLevel(section, user) !== 'none' : false;
}

/** Where this user lands after signing in: the first page they can open. */
export function homePathFor(user = getStoredUser()) {
  if (hasFullAccess(user)) return '/home';
  const first = ACCESS_SECTIONS.find((s) => accessLevel(s.key, user) !== 'none');
  return first ? first.path : '/profile';
}

/** Short text for an account's access, e.g. "Everything" or "3 sections". */
export function accessSummary(user) {
  if (hasFullAccess(user)) return 'Every section';
  const granted = ACCESS_SECTIONS.filter((s) => accessLevel(s.key, user) !== 'none');
  if (granted.length === 0) return 'Profile only';
  if (granted.length <= 2) return granted.map((s) => s.label).join(', ');
  return `${granted.length} sections`;
}
