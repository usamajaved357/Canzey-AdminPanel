import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import admin from 'firebase-admin';
import '../config/firebase.js';
import pool from '../database/connection.js';

/**
 * Customer account deletion (App Store 5.1.1(v), Google Play).
 *
 * Removed: name, email, phone, password hash, avatar file, gender, date of
 * birth, saved address, FCM token, Firebase Auth user, notification inbox,
 * credits. The row stays as "Former customer" (deleted_at set) because tickets
 * and orders point at it; email and phone are cleared, so they can sign up again.
 *
 * Tickets: ones in draws that haven't happened become 'expired'. Winning and
 * past tickets stay, and a past win shows as "Former customer".
 *
 * Orders stay for the shop's records. Finished orders (delivered or cancelled)
 * lose the shipping/billing address and customer note now. Orders still being
 * handled keep them until they are delivered or cancelled (see
 * scrubFinishedOrderOfDeletedCustomer).
 */

export const DELETED_CUSTOMER_NAME = 'Former customer';
const FINISHED = ['delivered', 'cancelled'];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CUSTOMER_UPLOADS = path.join(__dirname, '..', 'uploads', 'customers');

function removeAvatarFile(profileUrl) {
  if (!profileUrl || !profileUrl.startsWith('/uploads/customers/')) return;
  const file = path.join(CUSTOMER_UPLOADS, path.basename(profileUrl));
  fs.unlink(file, (err) => {
    if (err && err.code !== 'ENOENT') console.error('❌ [DELETE ACCOUNT] avatar file:', err.message);
  });
}

async function removeFirebaseUser(uid) {
  if (!uid || admin.apps.length === 0) return 'skipped';
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('timeout')), 8000)
  );
  try {
    await Promise.race([admin.auth().deleteUser(uid), timeout]);
    return 'deleted';
  } catch (error) {
    if (error.code === 'auth/user-not-found') return 'not_found';
    console.error('❌ [DELETE ACCOUNT] Firebase user', uid, error.code || error.message);
    return 'failed';
  }
}

export async function deleteCustomerAccount(customerId) {
  const connection = await pool.getConnection();
  let customer;
  let cancelledTickets = 0;
  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      'SELECT id, firebase_uid, profile_url, deleted_at FROM customers WHERE id = ? FOR UPDATE',
      [customerId]
    );
    if (rows.length === 0 || rows[0].deleted_at) {
      await connection.rollback();
      return { success: true, already_deleted: true };
    }
    customer = rows[0];

    // Tickets in draws that haven't happened. Tickets of drawn campaigns are
    // already 'expired' (losers) or winners, so 'active' non-winners are exactly these.
    const [tickets] = await connection.execute(
      `UPDATE campaign_tickets SET status = 'expired'
       WHERE customer_id = ? AND is_winner = 0 AND status = 'active'`,
      [customerId]
    );
    cancelledTickets = tickets.affectedRows;

    await connection.execute(
      `UPDATE orders SET shipping_address = NULL, billing_address = NULL, customer_notes = NULL
       WHERE customer_id = ? AND order_status IN (${FINISHED.map(() => '?').join(',')})`,
      [customerId, ...FINISHED]
    );

    await connection.execute('DELETE FROM customer_notifications WHERE customer_id = ?', [customerId]);
    await connection.execute('DELETE FROM customer_credits WHERE customer_id = ?', [customerId]);

    await connection.execute(
      `UPDATE customers SET
         first_name = ?, last_name = '',
         email = NULL, phone_number = NULL, password_hash = NULL, profile_url = NULL,
         date_of_birth = NULL, gender = NULL,
         address = NULL, city = NULL, country = NULL, postal_code = NULL,
         firebase_uid = NULL, firebase_email = NULL, fcm_token = NULL,
         status = 'inactive', deleted_at = NOW()
       WHERE id = ?`,
      [DELETED_CUSTOMER_NAME, customerId]
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  removeAvatarFile(customer.profile_url);
  const firebase = await removeFirebaseUser(customer.firebase_uid);
  console.log(`🗑️  [DELETE ACCOUNT] customer ${customerId}: ${cancelledTickets} tickets cancelled, Firebase user ${firebase}`);

  return { success: true, cancelled_tickets: cancelledTickets };
}

/**
 * Called after an admin moves an order to delivered/cancelled: if its customer
 * deleted their account, the address and note are no longer needed.
 */
export async function scrubFinishedOrderOfDeletedCustomer(orderId, status) {
  if (!FINISHED.includes(status)) return;
  await pool.execute(
    `UPDATE orders o
     JOIN customers c ON c.id = o.customer_id AND c.deleted_at IS NOT NULL
     SET o.shipping_address = NULL, o.billing_address = NULL, o.customer_notes = NULL
     WHERE o.id = ?`,
    [orderId]
  );
}
