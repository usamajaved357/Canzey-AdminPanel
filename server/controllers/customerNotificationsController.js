import pool from '../database/connection.js';
import { ensureInboxTable } from '../services/notificationService.js';

function parseDataJson(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

export async function getMyNotifications(req, res) {
  try {
    const customerId = req.user?.userId;
    if (!customerId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    await ensureInboxTable();
    const [rows] = await pool.execute(
      `SELECT id, title, body, type, data_json, is_read, created_at
       FROM customer_notifications
       WHERE customer_id = ?
       ORDER BY created_at DESC
       LIMIT 100`,
      [customerId]
    );

    res.json({
      success: true,
      notifications: rows.map((row) => ({
        ...row,
        is_read: row.is_read === 1 || row.is_read === true,
        data: parseDataJson(row.data_json),
      })),
    });
  } catch (error) {
    console.error('❌ [INBOX] list:', error);
    res.status(500).json({ success: false, message: 'Failed to load notifications' });
  }
}

export async function getUnreadCount(req, res) {
  try {
    const customerId = req.user?.userId;
    if (!customerId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    await ensureInboxTable();
    const [rows] = await pool.execute(
      `SELECT COUNT(*) AS unread
       FROM customer_notifications
       WHERE customer_id = ? AND is_read = 0`,
      [customerId]
    );

    res.json({ success: true, unread: Number(rows[0]?.unread || 0) });
  } catch (error) {
    console.error('❌ [INBOX] unread:', error);
    res.status(500).json({ success: false, message: 'Failed to load unread count' });
  }
}

export async function markNotificationRead(req, res) {
  try {
    const customerId = req.user?.userId;
    const { id } = req.params;
    if (!customerId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    await ensureInboxTable();
    await pool.execute(
      `UPDATE customer_notifications SET is_read = 1 WHERE id = ? AND customer_id = ?`,
      [id, customerId]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('❌ [INBOX] mark read:', error);
    res.status(500).json({ success: false, message: 'Failed to mark as read' });
  }
}

export async function markAllNotificationsRead(req, res) {
  try {
    const customerId = req.user?.userId;
    if (!customerId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    await ensureInboxTable();
    await pool.execute(
      `UPDATE customer_notifications SET is_read = 1 WHERE customer_id = ? AND is_read = 0`,
      [customerId]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('❌ [INBOX] mark all:', error);
    res.status(500).json({ success: false, message: 'Failed to mark all as read' });
  }
}
