import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../database/connection.js';

import { JWT_SECRET } from '../config/jwt.js';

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

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' },
    );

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
 * Admin sign up (admin only)
 */
export async function adminSignUp(userData, requesterRole) {
  try {
    if (requesterRole !== 'super_admin' && requesterRole !== 'admin') {
      return { success: false, error: 'Only admins can create new users' };
    }

    const { first_name, last_name, email, phone_number, password, role } = userData;
    if (role !== undefined && !ADMIN_ROLES.includes(role)) {
      return { success: false, error: `Role must be one of: ${ADMIN_ROLES.join(', ')}` };
    }
    if (role === 'super_admin' && requesterRole !== 'super_admin') {
      return { success: false, error: 'Only a super admin can create another super admin' };
    }
    if (!first_name || !last_name || !email || !password) {
      return { success: false, error: 'First name, last name, email, and password are required' };
    }

    const connection = await pool.getConnection();
    const [existingUsers] = await connection.execute('SELECT id FROM admin_users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      connection.release();
      return { success: false, error: 'Email already registered' };
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const [result] = await connection.execute('INSERT INTO admin_users (first_name, last_name, email, phone_number, password_hash, role, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [first_name, last_name, email, phone_number || null, hashedPassword, role || 'staff', 'active']);
    connection.release();

    return { success: true, message: 'User created successfully', user: { id: result.insertId, first_name, last_name, email, phone_number, role: role || 'staff', status: 'active' } };
  } catch (error) {
    console.error('Sign up error:', error);
    return { success: false, error: 'Server error during sign up' };
  }
}

/**
 * Get admin by token
 */
export async function getAdminByToken(userId) {
  try {
    const connection = await pool.getConnection();
    const [users] = await connection.execute('SELECT id, first_name, last_name, email, phone_number, role, profile_url, status FROM admin_users WHERE id = ?', [userId]);
    connection.release();
    return users.length > 0 ? users[0] : null;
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
 * Update admin info
 */
export async function updateAdminInfo(userId, updateData) {
  try {
    console.log('📝 [UPDATE ADMIN] Request received');
    console.log('   👤 User ID:', userId);
    console.log('   📊 Update data:', updateData);
    
    const { first_name, last_name, phone_number, profile_url } = updateData;
    const connection = await pool.getConnection();
    
    console.log('🔄 [UPDATE ADMIN] Executing UPDATE query...');
    console.log('   Values:', [first_name || null, last_name || null, phone_number || null, profile_url || null, userId]);
    
    await connection.execute(
      'UPDATE admin_users SET first_name = ?, last_name = ?, phone_number = ?, profile_url = ? WHERE id = ?',
      [first_name || null, last_name || null, phone_number || null, profile_url || null, userId]
    );
    
    console.log('✅ [UPDATE ADMIN] UPDATE query successful');
    
    const [users] = await connection.execute('SELECT id, first_name, last_name, email, phone_number, role, profile_url, status FROM admin_users WHERE id = ?', [userId]);
    connection.release();
    
    console.log('✅ [UPDATE ADMIN] Profile updated successfully');
    console.log('   Updated user:', users[0]);
    
    return { success: true, message: 'Profile updated successfully', user: users[0] };
  } catch (error) {
    console.error('❌ [UPDATE ADMIN] Error:', error.message);
    console.error('   Stack:', error.stack);
    return { success: false, error: 'Server error during update' };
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

/** All admin panel users (no password hashes). */
export async function listAdminUsers() {
  const [users] = await pool.execute(
    `SELECT id, first_name, last_name, email, phone_number, role, status, profile_url, last_login, created_at, updated_at
     FROM admin_users ORDER BY id ASC`
  );
  return { success: true, data: users };
}

/**
 * Update another admin user. Name/phone: any admin. Role/status: super admin
 * only, never on yourself, and only a super admin may touch a super admin.
 */
export async function updateAdminUser(targetId, data, requester) {
  const id = Number.parseInt(targetId, 10);
  const [rows] = await pool.execute('SELECT id, role FROM admin_users WHERE id = ?', [id]);
  if (rows.length === 0) return { success: false, status: 404, error: 'Admin user not found' };
  const target = rows[0];
  const isSuper = requester.role === 'super_admin';
  const isSelf = Number(requester.userId) === id;

  if (target.role === 'super_admin' && !isSuper) {
    return { success: false, status: 403, error: 'Only a super admin can edit a super admin' };
  }

  const updates = [];
  const values = [];
  for (const field of ['first_name', 'last_name', 'phone_number']) {
    if (data[field] !== undefined) {
      updates.push(`${field} = ?`);
      values.push(data[field] === '' ? null : data[field]);
    }
  }
  for (const [field, allowed] of [['role', ADMIN_ROLES], ['status', ADMIN_STATUSES]]) {
    if (data[field] === undefined) continue;
    if (!allowed.includes(data[field])) {
      return { success: false, status: 400, error: `${field} must be one of: ${allowed.join(', ')}` };
    }
    if (!isSuper) return { success: false, status: 403, error: 'Only a super admin can change roles or status' };
    if (isSelf) return { success: false, status: 400, error: 'You cannot change your own role or status' };
    updates.push(`${field} = ?`);
    values.push(data[field]);
  }
  if (data.password !== undefined && data.password !== '') {
    if (!isSuper) return { success: false, status: 403, error: 'Only a super admin can set another user’s password' };
    if (isSelf) return { success: false, status: 400, error: 'Use Profile → Change password for your own password' };
    if (String(data.password).length < MIN_PASSWORD_LENGTH) {
      return { success: false, status: 400, error: `The password must be at least ${MIN_PASSWORD_LENGTH} characters` };
    }
    updates.push('password_hash = ?');
    values.push(await bcrypt.hash(String(data.password), 10));
  }
  if (updates.length === 0) return { success: false, status: 400, error: 'Nothing to update' };

  await pool.execute(`UPDATE admin_users SET ${updates.join(', ')} WHERE id = ?`, [...values, id]);
  const [after] = await pool.execute(
    `SELECT id, first_name, last_name, email, phone_number, role, status, profile_url, last_login, created_at, updated_at
     FROM admin_users WHERE id = ?`,
    [id]
  );
  return { success: true, data: after[0] };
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
