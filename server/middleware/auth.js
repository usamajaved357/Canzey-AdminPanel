import { verifyToken, signAdminToken } from '../controllers/adminController.js';
import pool from '../database/connection.js';
import { FULL_ACCESS_ROLES, hasAccess, normalizePermissions } from '../utils/adminAccess.js';

/**
 * Authenticate JWT token middleware
 */
export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token required'
    });
  }

  const user = verifyToken(token);
  if (!user) {
    return res.status(403).json({
      success: false,
      message: 'Invalid or expired token'
    });
  }

  req.user = user;
  next();
};

const RENEW_AFTER_SECONDS = 60 * 60;

/**
 * Load the signed-in admin from the DB (role, status, permissions) once per
 * request. The JWT only proves who it is: a role change or suspension applies
 * on the next request, not after the 24h token expires.
 * Returns null and sends the error response when the admin can't continue.
 */
async function loadActiveAdmin(req, res) {
  if (req.admin) return req.admin;
  if (!req.user?.role || req.user?.userType === 'customer') {
    res.status(403).json({ success: false, message: 'Admin access required' });
    return null;
  }
  try {
    const [rows] = await pool.execute(
      'SELECT id, email, role, status, permissions FROM admin_users WHERE id = ?',
      [req.user.userId]
    );
    const admin = rows[0];
    if (!admin) {
      res.status(401).json({ success: false, code: 'admin_removed', message: 'This admin account no longer exists' });
      return null;
    }
    if (admin.status !== 'active') {
      res.status(401).json({ success: false, code: 'admin_inactive', message: 'This admin account is not active' });
      return null;
    }
    admin.permissions = normalizePermissions(admin.permissions);
    req.admin = admin;
    // Sliding session: a token older than an hour gets a fresh 7-day one in
    // X-Admin-Token; the admin panel stores it (client utils/session.js).
    if (req.user.iat && Date.now() / 1000 - req.user.iat > RENEW_AFTER_SECONDS) {
      res.set('X-Admin-Token', signAdminToken(admin));
    }
    // Later handlers read req.user.role: keep it in step with the DB.
    req.user = { ...req.user, role: admin.role };
    return admin;
  } catch (error) {
    console.error('❌ [AUTH] admin check:', error.message);
    res.status(500).json({ success: false, message: 'Server error while checking access' });
    return null;
  }
}

/**
 * Require super admin role middleware
 */
export const requireSuperAdmin = async (req, res, next) => {
  const admin = await loadActiveAdmin(req, res);
  if (!admin) return;
  if (admin.role !== 'super_admin') {
    return res.status(403).json({
      success: false,
      message: 'Super admin access required'
    });
  }
  next();
};

/**
 * Require admin role middleware (admin or super admin only)
 */
export const requireAdmin = async (req, res, next) => {
  const admin = await loadActiveAdmin(req, res);
  if (!admin) return;
  if (!FULL_ACCESS_ROLES.includes(admin.role)) {
    return res.status(403).json({
      success: false,
      message: 'Admin access required'
    });
  }
  next();
};

/**
 * Admins, or a manager/staff user with access to any of `sections`.
 * GET/HEAD need 'view'; anything else needs 'manage' (or pass `level`).
 */
export const requireAccess = (sections, level) => async (req, res, next) => {
  const admin = await loadActiveAdmin(req, res);
  if (!admin) return;
  const need = level || (req.method === 'GET' || req.method === 'HEAD' ? 'view' : 'manage');
  const list = Array.isArray(sections) ? sections : [sections];
  if (list.some((section) => hasAccess(admin, section, need))) return next();
  return res.status(403).json({
    success: false,
    code: 'no_access',
    message: need === 'manage' ? 'You have view-only access here' : 'You do not have access to this section'
  });
};

/**
 * Require specific roles middleware
 */
export const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: ${allowedRoles.join(', ')}`
      });
    }
    next();
  };
};

/**
 * Admin and customer tokens share one secret, so routes must also check the
 * token *type*. Customer tokens carry userType 'customer'; admin tokens carry
 * an admin_users role.
 */
export const requireCustomer = async (req, res, next) => {
  if (req.user?.userType !== 'customer') {
    return res.status(403).json({ success: false, message: 'Customer access required' });
  }
  if (await isDeletedCustomer(req.user.userId)) {
    return res.status(401).json(DELETED_ACCOUNT_RESPONSE);
  }
  next();
};

export const DELETED_ACCOUNT_RESPONSE = {
  success: false,
  code: 'account_deleted',
  message: 'This account was deleted',
};

/** True when the customer row is gone or was deleted by its owner. */
export async function isDeletedCustomer(customerId) {
  try {
    const [rows] = await pool.execute('SELECT deleted_at FROM customers WHERE id = ?', [customerId]);
    return rows.length === 0 || rows[0].deleted_at != null;
  } catch (error) {
    console.error('❌ [AUTH] customer check:', error.message);
    return false;
  }
}

/** Any active admin panel user (any role), but never a customer token. */
export const requireAdminUser = async (req, res, next) => {
  const admin = await loadActiveAdmin(req, res);
  if (!admin) return;
  next();
};
