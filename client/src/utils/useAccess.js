import { useUser } from '../context/UserContext';
import { accessLevel } from './roles';

/**
 * The signed-in admin's level for one section. Pages hide add/edit/delete
 * controls when `canManage` is false (View only); the server refuses those
 * changes anyway (middleware/auth.js requireAccess).
 */
export default function useAccess(section) {
  const { user } = useUser();
  const level = accessLevel(section, user || undefined);
  return { level, canView: level !== 'none', canManage: level === 'manage' };
}
