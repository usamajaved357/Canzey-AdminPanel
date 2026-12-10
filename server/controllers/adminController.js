import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../database/connection.js';

import { JWT_SECRET } from '../config/jwt.js';

/**
 * Admin sign-ins last 7 days and renew while the panel is in use (see
 * middleware/auth.js), so only an admin idle for a week signs in again.
 * Every request still re-reads role and status from the DB, so switching an
 * admin off takes effect on their next click regardless of the token.
 */
export const ADMIN_SESSION_DAYS = 7;
export function signAdminToken(admin) {
  return jwt.sign(
    { userId: admin.id, email: admin.email, role: admin.role },
    JWT_SECRET,
    { expiresIn: `${ADMIN_SESSION_DAYS}d` },
  );
}
import {
  ACCESS_SECTIONS,
  FULL_ACCESS_ROLES,
  LIMITED_ROLES,
  effectivePermissions,
  normalizePermissions,
  parsePermissionsInput,
} from '../utils/adminAccess.js';

/**
 * Admin sign in
 */
export async function adminSignIn(email, password) {
  let connection;
  try {
    connection = await pool.getConnection();
    const [users] = await connection.execute(
      'SELECT * FROM admin_users WHERE email = ?',
      [email],
    );

    if (users.length === 0) {
      return { success: false, error: 'Invalid email or password' };
    }
    const user = users[0];
    if (user.status !== 'active') {
      return { success: false, error: 'Account is not active' };
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return { success: false, error: 'Invalid email or password' };
    }

    const token = signAdminToken(user);

    await connection.execute(
      'UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?',
      [user.id],
    );

    return {
      success: true,
      token,
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
        phone_number: user.phone_number,
        role: user.role,
        profile_url: user.profile_url,
        status: user.status,
        permissions: effectivePermissions(user),
      },
    };
  } catch (error) {
    console.error('Sign in error:', error);
    return {
      success: false,
      error: error.message?.includes('timeout')
        ? 'Database unavailable. Please try again in a moment.'
        : 'Server error during sign in',
    };
  } finally {
    if (connection) connection.release();
  }
}

/**
 * Create an admin panel user. Super admins may create any role; admins may
 * create managers and staff only. Manager/staff get `permissions` per section.
 */
export async function adminSignUp(userData, requester) {
  try {
    const requesterRole = requester?.role;
    if (!FULL_ACCESS_ROLES.includes(requesterRole)) {
      return { success: false, error: 'Only admins can create new users' };
    }

    const first_name = String(userData.first_name || '').trim();
    const last_name = String(userData.last_name || '').trim();
    const email = String(userData.email || '').trim().toLowerCase();
    const phone_number = String(userData.phone_number || '').trim() || null;
    const { password } = userData;
    const role = userData.role || 'staff';
    const status = userData.status || 'active';

    if (!ADMIN_ROLES.includes(role)) {
      return { success: false, error: `Role must be one of: ${ADMIN_ROLES.join(', ')}` };
    }
    if (!assignableRoles(requesterRole).includes(role)) {
      return { success: false, error: requesterRole === 'admin' ? 'Admins can add managers and staff only' : 'You cannot give that role' };
    }
    if (!ADMIN_STATUSES.includes(status)) {
      return { success: false, error: `Status must be one of: ${ADMIN_STATUSES.join(', ')}` };
    }
    if (!first_name || !last_name || !email || !password) {
      return { success: false, error: 'First name, last name, email, and password are required' };
    }
    if (!EMAIL_RE.test(email)) return { success: false, error: 'Enter a valid email address' };
    if (phone_number && phone_number.length > 20) return { success: false, error: 'The phone number is too long' };
    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return { success: false, error: `The password must be at least ${MIN_PASSWORD_LENGTH} characters` };
    }

    let permissions = null;
    if (LIMITED_ROLES.includes(role)) {
      const parsed = parsePermissionsInput(userData.permissions ?? {});
      if (parsed.error) return { success: false, error: parsed.error };
      permissions = parsed.value;
    }

    const [existingUsers] = await pool.execute('SELECT id FROM admin_users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return { success: false, error: 'Email already registered' };
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const [result] = await pool.execute(
      'INSERT INTO admin_users (first_name, last_name, email, phone_number, password_hash, role, status, permissions) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [first_name, last_name, email, phone_number, hashedPassword, role, status, permissions ? JSON.stringify(permissions) : null]
    );

    const user = await getAdminUserRow(result.insertId);
    return { success: true, message: 'User created successfully', user };
  } catch (error) {
    console.error('Sign up error:', error);
    return { success: false, error: 'Server error during sign up' };
  }
}

/**
 * Get admin by token (includes effective permissions for the panel)
 */
export async function getAdminByToken(userId) {
  try {
    const [users] = await pool.execute(
      'SELECT id, first_name, last_name, email, phone_number, role, profile_url, status, permissions, last_login, created_at, updated_at FROM admin_users WHERE id = ?',
      [userId]
    );
    if (users.length === 0) return null;
    return { ...users[0], permissions: effectivePermissions(users[0]) };
  } catch (error) {
    console.error('Get admin error:', error);
    return null;
  }
}

/**
 * List all customers (for admin panel)
 */
export async function listAllCustomers() {
  try {
    const connection = await pool.getConnection();
    const [customers] = await connection.execute(
      'SELECT id, first_name, last_name, email, phone_number, profile_url, status, firebase_uid, created_at, updated_at, fcm_token FROM customers ORDER BY id ASC'
    );
    connection.release();
    return { success: true, customers };
  } catch (error) {
    console.error('List customers error:', error);
    return { success: false, error: 'Server error while fetching customers' };
  }
}

export const CUSTOMER_STATUSES = ['active', 'inactive', 'suspended'];

/**
 * Customers page list: each customer with order, spend and ticket totals.
 * Push tokens are never sent; only whether the customer has one.
 */
export async function listCustomersForAdmin() {
  try {
    const [customers] = await pool.query(
      `SELECT c.id, c.first_name, c.last_name, c.email, c.phone_number, c.profile_url, c.status,
              c.auth_method, c.city, c.created_at, c.updated_at, c.deleted_at,
              (c.fcm_token IS NOT NULL AND c.fcm_token <> '') AS has_push,
              COALESCE(o.orders_count, 0) AS orders_count,
              COALESCE(o.open_orders, 0) AS open_orders,
              COALESCE(o.paid_total, 0) AS paid_total,
              COALESCE(o.paid_orders, 0) AS paid_orders,
              o.last_order_at,
              COALESCE(t.tickets_count, 0) AS tickets_count,
              COALESCE(t.wins_count, 0) AS wins_count
         FROM customers c
         LEFT JOIN (
           SELECT customer_id,
                  COUNT(*) AS orders_count,
                  SUM(order_status IN ('pending', 'processing')) AS open_orders,
                  SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END) AS paid_total,
                  SUM(payment_status = 'paid') AS paid_orders,
                  MAX(created_at) AS last_order_at
             FROM orders GROUP BY customer_id
         ) o ON o.customer_id = c.id
         LEFT JOIN (
           SELECT customer_id, COUNT(*) AS tickets_count, SUM(is_winner = 1) AS wins_count
             FROM campaign_tickets GROUP BY customer_id
         ) t ON t.customer_id = c.id
        ORDER BY c.id DESC`
    );
    return {
      success: true,
      customers: customers.map((c) => ({
        ...c,
        has_push: Boolean(Number(c.has_push)),
        orders_count: Number(c.orders_count),
        open_orders: Number(c.open_orders),
        paid_total: Number(c.paid_total),
        paid_orders: Number(c.paid_orders),
        tickets_count: Number(c.tickets_count),
        wins_count: Number(c.wins_count),
      })),
    };
  } catch (error) {
    console.error('List customers for admin error:', error);
    return { success: false, error: 'Server error while fetching customers' };
  }
}

/**
 * Totals and the 5 latest orders for one customer (customer details window).
 */
export async function getCustomerActivity(customerId) {
  const [[o]] = await pool.query(
    `SELECT COUNT(*) AS orders_count,
            COALESCE(SUM(order_status IN ('pending', 'processing')), 0) AS open_orders,
            COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) AS paid_total,
            MAX(created_at) AS last_order_at
       FROM orders WHERE customer_id = ?`,
    [customerId]
  );
  const [[t]] = await pool.query(
    `SELECT COUNT(*) AS tickets_count, COALESCE(SUM(is_winner = 1), 0) AS wins_count
       FROM campaign_tickets WHERE customer_id = ?`,
    [customerId]
  );
  const [recent] = await pool.query(
    `SELECT o.id, o.order_number, o.order_status, o.payment_status, o.payment_method, o.total_amount, o.created_at,
            (SELECT oi.product_name FROM order_items oi WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) AS first_item,
            (SELECT COALESCE(NULLIF(oi.product_image, ''), p.main_image_url)
               FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
              WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) AS first_image,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS items_count,
            (SELECT COALESCE(SUM(quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS total_units,
            (SELECT COALESCE(SUM(donated_quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS donated_items
       FROM orders o WHERE o.customer_id = ? ORDER BY o.created_at DESC, o.id DESC LIMIT 5`,
    [customerId]
  );
  return {
    stats: {
      orders_count: Number(o.orders_count),
      open_orders: Number(o.open_orders),
      paid_total: Number(o.paid_total),
      last_order_at: o.last_order_at,
      tickets_count: Number(t.tickets_count),
      wins_count: Number(t.wins_count),
    },
    recent_orders: recent.map((r) => ({
      ...r,
      items_count: Number(r.items_count),
      total_units: Number(r.total_units),
      donated_items: Number(r.donated_items),
    })),
  };
}

/**
 * Get customer by ID (for admin panel)
 */
export async function getCustomerById(customerId) {
  try {
    const connection = await pool.getConnection();
    const [customers] = await connection.execute(
      'SELECT id, first_name, last_name, email, phone_number, profile_url, date_of_birth, gender, status, firebase_uid, created_at, updated_at, fcm_token FROM customers WHERE id = ?',
      [customerId]
    );
    connection.release();
    
    if (customers.length === 0) {
      return { success: false, error: 'Customer not found' };
    }
    
    return { success: true, customer: customers[0] };
  } catch (error) {
    console.error('Get customer by ID error:', error);
    return { success: false, error: 'Server error while fetching customer' };
  }
}

/**
 * Signed-in admin updates their own details. Only the fields sent change.
 * Changing the email (the sign-in name) needs the current password.
 */
export async function updateAdminInfo(userId, updateData = {}) {
  try {
    const [rows] = await pool.execute('SELECT id, email, password_hash FROM admin_users WHERE id = ?', [userId]);
    if (rows.length === 0) return { success: false, status: 404, error: 'Admin user not found' };
    const me = rows[0];

    const sets = [];
    const values = [];
    const text = (v) => String(v ?? '').trim();

    for (const key of ['first_name', 'last_name']) {
      if (updateData[key] === undefined) continue;
      const v = text(updateData[key]);
      if (!v) return { success: false, status: 400, error: key === 'first_name' ? 'First name is required' : 'Last name is required' };
      if (v.length > 100) return { success: false, status: 400, error: 'Names can be at most 100 characters' };
      sets.push(`${key} = ?`); values.push(v);
    }
    if (updateData.phone_number !== undefined) {
      const v = text(updateData.phone_number);
      if (v.length > 20) return { success: false, status: 400, error: 'Phone can be at most 20 characters' };
      sets.push('phone_number = ?'); values.push(v || null);
    }
    if (updateData.profile_url !== undefined) {
      const v = text(updateData.profile_url);
      sets.push('profile_url = ?'); values.push(v || null);
    }
    if (updateData.email !== undefined) {
      const email = text(updateData.email).toLowerCase();
      if (email !== String(me.email).toLowerCase()) {
        if (!EMAIL_RE.test(email)) return { success: false, status: 400, error: 'Enter a valid email address' };
        const ok = updateData.current_password
          && await bcrypt.compare(String(updateData.current_password), me.password_hash || '');
        if (!ok) return { success: false, status: 400, error: 'Enter your current password to change your email' };
        const [taken] = await pool.execute('SELECT id FROM admin_users WHERE email = ? AND id <> ?', [email, userId]);
        if (taken.length) return { success: false, status: 409, error: 'Another admin user already uses that email' };
        sets.push('email = ?'); values.push(email);
      }
    }

    if (sets.length) {
      await pool.execute(`UPDATE admin_users SET ${sets.join(', ')} WHERE id = ?`, [...values, userId]);
    }
    const user = await getAdminByToken(userId);
    return { success: true, message: 'Profile updated', user };
  } catch (error) {
    console.error('❌ [UPDATE ADMIN] Error:', error.message);
    return { success: false, status: 500, error: 'Server error during update' };
  }
}

/**
 * Verify JWT token
 */
export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

/**
 * Update customer info (Admin)
 * Only updates fields that are provided in updateData
 */
export async function updateCustomer(customerId, updateData) {
  try {
    const connection = await pool.getConnection();
    
    // Build dynamic update query - only update fields that are provided
    const allowedFields = ['first_name', 'last_name', 'phone_number', 'status', 'profile_url', 'date_of_birth', 'gender'];
    const updates = [];
    const values = [];

    const GENDERS = ['male', 'female', 'other', 'prefer_not_to_say'];
    if (updateData.gender && !GENDERS.includes(updateData.gender)) {
      connection.release();
      return { success: false, error: `Gender must be one of: ${GENDERS.join(', ')}` };
    }
    if (updateData.status && !CUSTOMER_STATUSES.includes(updateData.status)) {
      connection.release();
      return { success: false, error: `Status must be one of: ${CUSTOMER_STATUSES.join(', ')}` };
    }
    if (updateData.date_of_birth && !/^\d{4}-\d{2}-\d{2}$/.test(updateData.date_of_birth)) {
      connection.release();
      return { success: false, error: 'Date of birth must be YYYY-MM-DD' };
    }

    for (const field of allowedFields) {
      if (updateData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(updateData[field] === '' ? null : updateData[field]);
      }
    }
    
    if (updates.length === 0) {
      connection.release();
      return { success: false, error: 'No fields to update' };
    }
    
    values.push(customerId);
    await connection.execute(
      `UPDATE customers SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    
    const [customers] = await connection.execute('SELECT * FROM customers WHERE id = ?', [customerId]);
    connection.release();

    // Never send password hashes or push tokens back to the admin panel.
    const { password_hash, fcm_token, ...customer } = customers[0] || {};
    return { success: true, customer, message: 'Customer updated successfully' };
  } catch (error) {
    console.error('Update customer error:', error);
    return { success: false, error: 'Server error while updating customer' };
  }
}

/**
 * Update customer status (Admin)
 */
export async function updateCustomerStatus(customerId, status) {
  try {
    const connection = await pool.getConnection();
    await connection.execute('UPDATE customers SET status = ? WHERE id = ?', [status, customerId]);
    connection.release();
    return { success: true, message: 'Customer status updated successfully' };
  } catch (error) {
    console.error('Update customer status error:', error);
    return { success: false, error: 'Server error while updating status' };
  }
}

export const ADMIN_ROLES = ['super_admin', 'admin', 'manager', 'staff'];
export const ADMIN_STATUSES = ['active', 'inactive', 'suspended'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_USER_COLUMNS = `id, first_name, last_name, email, phone_number, role, status, permissions,
  profile_url, last_login, created_at, updated_at`;

function cleanAdminRow(row) {
  if (!row) return row;
  return { ...row, permissions: normalizePermissions(row.permissions) };
}

async function getAdminUserRow(id) {
  const [rows] = await pool.execute(`SELECT ${ADMIN_USER_COLUMNS} FROM admin_users WHERE id = ?`, [id]);
  return cleanAdminRow(rows[0]);
}

/** Roles a requester may give: super admin → any; admin → manager/staff. */
export function assignableRoles(requesterRole) {
  if (requesterRole === 'super_admin') return ADMIN_ROLES;
  if (requesterRole === 'admin') return LIMITED_ROLES;
  return [];
}

/** Whether `requester` may manage (edit, suspend, delete…) an account with `targetRole`. */
function canManageRole(requesterRole, targetRole) {
  if (requesterRole === 'super_admin') return true;
  if (requesterRole === 'admin') return LIMITED_ROLES.includes(targetRole);
  return false;
}

async function activeSuperAdminCount() {
  const [[row]] = await pool.query(
    "SELECT COUNT(*) AS n FROM admin_users WHERE role = 'super_admin' AND status = 'active'"
  );
  return Number(row.n);
}

/** All admin panel users (no password hashes). */
export async function listAdminUsers() {
  const [users] = await pool.execute(`SELECT ${ADMIN_USER_COLUMNS} FROM admin_users ORDER BY id ASC`);
  return { success: true, data: users.map(cleanAdminRow), sections: ACCESS_SECTIONS };
}

/**
 * Update an admin user.
 *  - Super admins manage everyone; admins manage managers and staff only.
 *  - Your own account: name, email and phone only (role, status, access and
 *    password stay with someone else; your password is on Profile).
 *  - The last active super admin can't be demoted or switched off.
 * Body: { first_name?, last_name?, email?, phone_number?, role?, status?, permissions?, password? }
 */
export async function updateAdminUser(targetId, data, requester) {
  const id = Number.parseInt(targetId, 10);
  const target = await getAdminUserRow(id);
  if (!target) return { success: false, status: 404, error: 'Admin user not found' };
  const isSelf = Number(requester.userId) === id;

  if (!isSelf && !canManageRole(requester.role, target.role)) {
    return {
      success: false,
      status: 403,
      error: target.role === 'super_admin' ? 'Only a super admin can edit a super admin' : 'Only a super admin can edit an admin',
    };
  }

  const updates = [];
  const values = [];

  for (const field of ['first_name', 'last_name']) {
    if (data[field] === undefined) continue;
    const value = String(data[field] || '').trim();
    if (!value) return { success: false, status: 400, error: field === 'first_name' ? 'First name is required' : 'Last name is required' };
    updates.push(`${field} = ?`);
    values.push(value);
  }
  if (data.phone_number !== undefined) {
    const phone = String(data.phone_number || '').trim();
    if (phone.length > 20) return { success: false, status: 400, error: 'The phone number is too long' };
    updates.push('phone_number = ?');
    values.push(phone || null);
  }
  if (data.email !== undefined) {
    const email = String(data.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return { success: false, status: 400, error: 'Enter a valid email address' };
    if (email !== String(target.email).toLowerCase()) {
      const [taken] = await pool.execute('SELECT id FROM admin_users WHERE email = ? AND id <> ?', [email, id]);
      if (taken.length > 0) return { success: false, status: 409, error: 'Another admin already uses this email' };
      updates.push('email = ?');
      values.push(email);
    }
  }

  const touchesAccess = ['role', 'status', 'permissions'].some((f) => data[f] !== undefined)
    || (data.password !== undefined && data.password !== '');
  if (touchesAccess && isSelf) {
    return { success: false, status: 400, error: 'You cannot change your own role, status, access or password here' };
  }

  let nextRole = target.role;
  if (data.role !== undefined && data.role !== target.role) {
    if (!ADMIN_ROLES.includes(data.role)) {
      return { success: false, status: 400, error: `role must be one of: ${ADMIN_ROLES.join(', ')}` };
    }
    if (!assignableRoles(requester.role).includes(data.role)) {
      return { success: false, status: 403, error: 'Admins can switch users between manager and staff only' };
    }
    nextRole = data.role;
    updates.push('role = ?');
    values.push(nextRole);
  }

  let nextStatus = target.status;
  if (data.status !== undefined && data.status !== target.status) {
    if (!ADMIN_STATUSES.includes(data.status)) {
      return { success: false, status: 400, error: `status must be one of: ${ADMIN_STATUSES.join(', ')}` };
    }
    nextStatus = data.status;
    updates.push('status = ?');
    values.push(nextStatus);
  }

  if (target.role === 'super_admin' && target.status === 'active'
      && (nextRole !== 'super_admin' || nextStatus !== 'active')
      && (await activeSuperAdminCount()) <= 1) {
    return { success: false, status: 400, error: 'Keep at least one active super admin' };
  }

  if (FULL_ACCESS_ROLES.includes(nextRole)) {
    // Admins have every section; stored access would only confuse a later demotion.
    if (target.permissions && Object.keys(target.permissions).length) {
      updates.push('permissions = ?');
      values.push(null);
    }
  } else if (data.permissions !== undefined) {
    const parsed = parsePermissionsInput(data.permissions);
    if (parsed.error) return { success: false, status: 400, error: parsed.error };
    updates.push('permissions = ?');
    values.push(JSON.stringify(parsed.value));
  }

  if (data.password !== undefined && data.password !== '') {
    if (String(data.password).length < MIN_PASSWORD_LENGTH) {
      return { success: false, status: 400, error: `The password must be at least ${MIN_PASSWORD_LENGTH} characters` };
    }
    updates.push('password_hash = ?');
    values.push(await bcrypt.hash(String(data.password), 10));
  }
  if (updates.length === 0) return { success: true, data: target, unchanged: true };

  await pool.execute(`UPDATE admin_users SET ${updates.join(', ')} WHERE id = ?`, [...values, id]);
  return { success: true, data: await getAdminUserRow(id) };
}

/**
 * Delete an admin user (their sessions go with them). Same rules as editing;
 * never yourself, never the last active super admin.
 */
export async function deleteAdminUser(targetId, requester) {
  const id = Number.parseInt(targetId, 10);
  const target = await getAdminUserRow(id);
  if (!target) return { success: false, status: 404, error: 'Admin user not found' };
  if (Number(requester.userId) === id) {
    return { success: false, status: 400, error: 'You cannot delete your own account' };
  }
  if (!canManageRole(requester.role, target.role)) {
    return {
      success: false,
      status: 403,
      error: target.role === 'super_admin' ? 'Only a super admin can delete a super admin' : 'Only a super admin can delete an admin',
    };
  }
  if (target.role === 'super_admin' && target.status === 'active' && (await activeSuperAdminCount()) <= 1) {
    return { success: false, status: 400, error: 'Keep at least one active super admin' };
  }
  await pool.execute('DELETE FROM admin_users WHERE id = ?', [id]);
  return { success: true, data: { id } };
}

const MIN_PASSWORD_LENGTH = 8;

/** Signed-in admin changes their own password (needs the current one). */
export async function changeOwnPassword(userId, currentPassword, newPassword) {
  if (!currentPassword || !newPassword) {
    return { success: false, status: 400, error: 'Current and new password are required' };
  }
  if (String(newPassword).length < MIN_PASSWORD_LENGTH) {
    return { success: false, status: 400, error: `The new password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  const [rows] = await pool.execute('SELECT id, password_hash FROM admin_users WHERE id = ?', [userId]);
  if (rows.length === 0) return { success: false, status: 404, error: 'Admin user not found' };
  const ok = await bcrypt.compare(String(currentPassword), rows[0].password_hash || '');
  if (!ok) return { success: false, status: 400, error: 'The current password is wrong' };
  const hash = await bcrypt.hash(String(newPassword), 10);
  await pool.execute('UPDATE admin_users SET password_hash = ? WHERE id = ?', [hash, userId]);
  return { success: true };
}
