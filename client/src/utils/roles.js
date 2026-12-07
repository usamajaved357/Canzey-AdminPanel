/**
 * What each admin role may open in the panel. The backend only lets
 * admin and super_admin use the management APIs; manager and staff can
 * manage their own profile and password. Keep this in step with
 * server/middleware/auth.js (requireAdmin / requireAdminUser).
 */
export const FULL_ACCESS_ROLES = ['super_admin', 'admin'];
export const LIMITED_ROLE_PATHS = ['/profile'];

export function getStoredRole() {
  try {
    return JSON.parse(localStorage.getItem('user') || '{}').role || null;
  } catch {
    return null;
  }
}

export function hasFullAccess(role = getStoredRole()) {
  return FULL_ACCESS_ROLES.includes(role);
}

export function canOpenPath(path, role = getStoredRole()) {
  if (hasFullAccess(role)) return true;
  return LIMITED_ROLE_PATHS.some(p => path === p || path.startsWith(`${p}/`));
}
