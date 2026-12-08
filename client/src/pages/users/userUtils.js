import { Crown, ShieldCheck, Briefcase, User, CheckCircle2, MinusCircle, Ban } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';
import { ACCESS_SECTIONS, FULL_ACCESS_ROLES, LIMITED_ROLES } from '../../utils/roles';

// Admin panel users (admin_users table). Customers live on the Customers page.
export const ROLES = {
  super_admin: { label: 'Super admin', tone: 'rose', icon: Crown, sub: 'Everything, including admins and super admins' },
  admin: { label: 'Admin', tone: 'violet', icon: ShieldCheck, sub: 'Every section. Adds managers and staff' },
  manager: { label: 'Manager', tone: 'blue', icon: Briefcase, sub: 'Only the sections you choose' },
  staff: { label: 'Staff', tone: 'grey', icon: User, sub: 'Only the sections you choose' },
};
export const ROLE_ORDER = ['super_admin', 'admin', 'manager', 'staff'];

export const STATUSES = {
  active: { label: 'Active', tone: 'green', icon: CheckCircle2, sub: 'Can sign in' },
  inactive: { label: 'Inactive', tone: 'grey', icon: MinusCircle, sub: 'Sign-in blocked' },
  suspended: { label: 'Suspended', tone: 'red', icon: Ban, sub: 'Sign-in blocked' },
};

export const isFullRole = (role) => FULL_ACCESS_ROLES.includes(role);
export const isLimitedRole = (role) => LIMITED_ROLES.includes(role);

/** Roles the signed-in admin may give (the server checks the same). */
export const assignableRoles = (myRole) =>
  myRole === 'super_admin' ? ROLE_ORDER : myRole === 'admin' ? LIMITED_ROLES : [];

/** Whether `me` may edit role/status/access/password of `target`, or delete it. */
export const canManage = (me, target) => {
  if (!me || !target || Number(me.id) === Number(target.id)) return false;
  if (me.role === 'super_admin') return true;
  return me.role === 'admin' && isLimitedRole(target.role);
};

/** Why `me` can't manage `target` (short, for a hint). */
export const manageBlock = (me, target) => {
  if (!me || !target) return '';
  if (Number(me.id) === Number(target.id)) return 'This is you. Ask another admin to change your role, access or status.';
  if (target.role === 'super_admin') return 'Only a super admin can change a super admin.';
  if (target.role === 'admin') return 'Only a super admin can change an admin.';
  return '';
};

/** Access presets for managers and staff. */
const all = (level) => Object.fromEntries(ACCESS_SECTIONS.map((s) => [s.key, level]));
export const PRESETS = [
  { key: 'orders', label: 'Orders desk', perms: { overview: 'view', orders: 'manage', customers: 'manage', tickets: 'view' } },
  { key: 'prizes', label: 'Prizes & draws', perms: { overview: 'view', prizes: 'manage', products: 'manage', draws: 'manage', tickets: 'manage' } },
  { key: 'marketing', label: 'Marketing', perms: { notifications: 'manage', banners: 'manage', promos: 'manage', products: 'view', customers: 'view' } },
  { key: 'view', label: 'Look at everything', perms: all('view') },
  { key: 'all', label: 'Manage everything', perms: all('manage') },
];
export const DEFAULT_ACCESS = { manager: all('manage'), staff: PRESETS[0].perms };

/** Same access map, ignoring 'none' entries. */
export const sameAccess = (a = {}, b = {}) =>
  ACCESS_SECTIONS.every((s) => (a[s.key] || 'none') === (b[s.key] || 'none'));

export const fullName = (u) => `${u?.first_name || ''} ${u?.last_name || ''}`.trim() || u?.email || 'Unnamed';
export const initials = (u) => `${u?.first_name?.[0] || ''}${u?.last_name?.[0] || ''}`.toUpperCase() || '?';

const iraqDay = (d) => d.toLocaleDateString('en-CA', { timeZone: IRAQ_TZ });

/** "Just now", "3 h ago", "Yesterday", "12 Mar 2026" (Iraq time). */
export const lastSeenLabel = (iso) => {
  if (!iso) return 'Never signed in';
  const t = new Date(iso);
  const mins = Math.round((Date.now() - t.getTime()) / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  if (iraqDay(t) === iraqDay(new Date())) return `${Math.floor(mins / 60)} h ago`;
  const days = Math.round((Date.parse(iraqDay(new Date())) - Date.parse(iraqDay(t))) / 86400000);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return t.toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' });
};

export const fullDate = (iso) => (iso
  ? `${new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (Iraq time)`
  : '');

/** A strong, readable password (no look-alike characters). */
export const generatePassword = (length = 14) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const symbols = '!@#$%*?';
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const out = [...bytes].map((n) => chars[n % chars.length]);
  out[bytes[0] % length] = symbols[bytes[1] % symbols.length];
  return out.join('');
};

export const MIN_PASSWORD = 8;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
