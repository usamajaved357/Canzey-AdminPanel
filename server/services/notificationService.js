import admin from '../config/firebase.js';
import pool from '../database/connection.js';

export const DEFAULT_TOPIC = 'canzey-topic';

// FCM errors that mean the stored device token will never work again.
const STALE_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

function stringifyData(data = {}) {
  const out = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || value === null) continue;
    out[key] = typeof value === 'string' ? value : String(value);
  }
  return out;
}

function fcmPlatformOptions() {
  return {
    android: {
      priority: 'high',
      notification: {
        sound: 'default',
        channelId: 'canzey_channel',
        clickAction: 'FLUTTER_NOTIFICATION_CLICK',
      },
    },
    apns: {
      payload: {
        aps: {
          sound: 'default',
          badge: 1,
          'content-available': 1,
        },
      },
    },
  };
}

let inboxReady = false;

export async function ensureInboxTable() {
  if (inboxReady) return;
  const connection = await pool.getConnection();
  try {
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS customer_notifications (
        id INT PRIMARY KEY AUTO_INCREMENT,
        customer_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        body TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'general',
        data_json JSON NULL,
        is_read TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_customer_created (customer_id, created_at),
        INDEX idx_customer_unread (customer_id, is_read)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    inboxReady = true;
  } finally {
    connection.release();
  }
}

export async function saveInbox(customerId, { title, body, type = 'general', data = {} }) {
  if (!customerId) return;
  await ensureInboxTable();
  const connection = await pool.getConnection();
  try {
    await connection.execute(
      `INSERT INTO customer_notifications (customer_id, title, body, type, data_json)
       VALUES (?, ?, ?, ?, ?)`,
      [customerId, title, body, type, JSON.stringify(data || {})]
    );
  } finally {
    connection.release();
  }
}

/**
 * Save inbox + send FCM. Never throws — order/winner flows must still succeed.
 */
export async function notifyCustomer(customerId, payload = {}, { push = true } = {}) {
  try {
    const title = payload.title || 'Canzey';
    const body = payload.body || '';
    const type = payload.type || payload.data?.type || 'general';
    const data = stringifyData({
      type,
      route: payload.route || payload.data?.route || '/notifications',
      ...(payload.data || {}),
    });
    if (payload.route && !data.route) data.route = payload.route;

    await saveInbox(customerId, { title, body, type, data });
    if (!push) {
      return { success: true, pushed: false, customerId };
    }
    const result = await sendToCustomerById(customerId, {
      title,
      body,
      image: payload.image,
      data,
    });
    if (!result.success) {
      console.warn(`⚠️ [NOTIFICATION] Push skipped for customer ${customerId}:`, result.error);
    }
    return {
      success: true,
      pushed: !!result.success,
      tokenCleared: Boolean(result.tokenCleared),
      error: result.success ? undefined : result.error,
      customerId,
    };
  } catch (error) {
    console.error(`❌ [NOTIFICATION] notifyCustomer ${customerId}:`, error.message);
    return { success: false, error: error.message };
  }
}

export async function notifyManyCustomers(customerIds, payload, options = {}) {
  const unique = [...new Set((customerIds || []).filter(Boolean).map((id) => Number(id)))];
  const results = [];
  for (const id of unique) {
    results.push(await notifyCustomer(id, payload, options));
  }
  return results;
}

/**
 * Universal notification sender service
 * Supports:
 * - Topic broadcast to all subscribers
 * - Direct notification to a single customer by fcm_token
 * - Bulk notification to multiple customers
 */

/**
 * Send notification to a topic
 * @param {string} topic - Topic name (defaults to 'canzey-topic')
 * @param {Object} payload - Notification payload
 * @param {string} payload.title - Notification title
 * @param {string} payload.body - Notification body
 * @param {Object} payload.data - Optional custom data
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Result with success status
 */
export async function sendToTopic(topic = DEFAULT_TOPIC, payload, options = {}) {
  try {
    console.log(`📱 [NOTIFICATION] Sending to topic: ${topic}`);
    
    const message = {
      topic,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.image && { imageUrl: payload.image })
      },
      data: stringifyData({
        type: 'broadcast',
        timestamp: new Date().toISOString(),
        ...payload.data
      }),
      ...fcmPlatformOptions(),
      ...options
    };

    const response = await admin.messaging().send(message);
    console.log('✅ [NOTIFICATION] Topic message sent successfully:', response);
    
    return {
      success: true,
      messageId: response,
      type: 'topic',
      topic,
      recipients: 'all_subscribers'
    };
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error sending to topic:', error);
    return {
      success: false,
      error: error.message,
      type: 'topic',
      topic
    };
  }
}

/**
 * Send notification to a single customer by FCM token
 * @param {string} fcmToken - Customer's FCM token
 * @param {Object} payload - Notification payload
 * @param {string} payload.title - Notification title
 * @param {string} payload.body - Notification body
 * @param {Object} payload.data - Optional custom data
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Result with success status
 */
export async function sendToCustomer(fcmToken, payload, options = {}) {
  try {
    console.log(`📱 [NOTIFICATION] Sending to customer token: ${fcmToken.substring(0, 20)}...`);
    
    if (!fcmToken) {
      return {
        success: false,
        error: 'FCM token is required',
        type: 'customer'
      };
    }

    const message = {
      token: fcmToken,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.image && { imageUrl: payload.image })
      },
      data: stringifyData({
        type: 'direct',
        timestamp: new Date().toISOString(),
        ...payload.data
      }),
      ...fcmPlatformOptions(),
      ...options
    };

    const response = await admin.messaging().send(message);
    console.log('✅ [NOTIFICATION] Customer message sent successfully:', response);
    
    return {
      success: true,
      messageId: response,
      type: 'customer',
      recipients: 1
    };
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error sending to customer:', error.code || '', error.message);
    return {
      success: false,
      error: error.message,
      code: error.code,
      type: 'customer'
    };
  }
}

/**
 * Send notification to multiple customers (bulk)
 * @param {Array<string>} fcmTokens - Array of FCM tokens
 * @param {Object} payload - Notification payload
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Result with success status and details
 */
export async function sendToMultipleCustomers(fcmTokens, payload, options = {}) {
  try {
    console.log(`📱 [NOTIFICATION] Sending to ${fcmTokens.length} customers`);
    
    if (!fcmTokens || fcmTokens.length === 0) {
      return {
        success: false,
        error: 'FCM tokens array is required',
        type: 'bulk'
      };
    }

    // Filter out null/undefined tokens
    const validTokens = fcmTokens.filter(token => token && token.trim() !== '');
    
    if (validTokens.length === 0) {
      return {
        success: false,
        error: 'No valid FCM tokens provided',
        type: 'bulk'
      };
    }

    let successCount = 0;
    let failureCount = 0;
    const messageIds = [];

    // Send to each token individually (compatible with all Firebase versions)
    for (const token of validTokens) {
      try {
        const message = {
          token,
          notification: {
            title: payload.title,
            body: payload.body,
            ...(payload.image && { imageUrl: payload.image })
          },
          data: stringifyData({
            type: 'bulk',
            timestamp: new Date().toISOString(),
            ...payload.data
          }),
          ...fcmPlatformOptions(),
          ...options
        };

        const messageId = await admin.messaging().send(message);
        messageIds.push(messageId);
        successCount++;
      } catch (tokenError) {
        console.warn(`⚠️ [NOTIFICATION] Failed to send to token ${token}:`, tokenError.message);
        failureCount++;
      }
    }

    console.log(`✅ [NOTIFICATION] Bulk message sent: ${successCount} success, ${failureCount} failed`);
    
    return {
      success: true,
      messageIds,
      type: 'bulk',
      recipients: {
        total: validTokens.length,
        success: successCount,
        failed: failureCount
      }
    };
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error sending bulk message:', error);
    return {
      success: false,
      error: error.message,
      type: 'bulk'
    };
  }
}

/**
 * Get customer's FCM token by customer ID
 * @param {number} customerId - Customer ID
 * @returns {Promise<string|null>} FCM token or null
 */
export async function getCustomerFcmToken(customerId) {
  try {
    const connection = await pool.getConnection();
    const [customers] = await connection.execute(
      'SELECT fcm_token FROM customers WHERE id = ? AND status = ?',
      [customerId, 'active']
    );
    connection.release();
    
    if (customers.length === 0) {
      return null;
    }
    
    return customers[0].fcm_token;
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error fetching customer FCM token:', error);
    return null;
  }
}

/**
 * Get all active customers' FCM tokens
 * @returns {Promise<Array<string>>} Array of FCM tokens
 */
export async function getAllCustomerFcmTokens() {
  try {
    const connection = await pool.getConnection();
    const [customers] = await connection.execute(
      'SELECT fcm_token FROM customers WHERE status = ? AND fcm_token IS NOT NULL AND fcm_token != ?',
      ['active', '']
    );
    connection.release();
    
    return customers.map(c => c.fcm_token).filter(token => token && token.trim() !== '');
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error fetching all FCM tokens:', error);
    return [];
  }
}

/**
 * Send notification to customer by ID (convenience function)
 * @param {number} customerId - Customer ID
 * @param {Object} payload - Notification payload
 * @param {Object} options - Additional options
 * @returns {Promise<Object>} Result with success status
 */
export async function sendToCustomerById(customerId, payload, options = {}) {
  try {
    const fcmToken = await getCustomerFcmToken(customerId);
    
    if (!fcmToken) {
      return {
        success: false,
        error: 'Customer not found or no FCM token available',
        type: 'customer',
        customerId
      };
    }
    
    const result = await sendToCustomer(fcmToken, payload, options);
    if (!result.success && STALE_TOKEN_CODES.has(result.code)) {
      // The app was uninstalled or the token rotated: forget it so we stop trying.
      // The app sends a fresh token on its next sign-in.
      await pool.execute(
        'UPDATE customers SET fcm_token = NULL WHERE id = ? AND fcm_token = ?',
        [customerId, fcmToken]
      ).catch(() => {});
      console.warn(`🧹 [NOTIFICATION] Cleared stale FCM token for customer ${customerId}`);
      result.tokenCleared = true;
    }
    return result;
  } catch (error) {
    console.error('❌ [NOTIFICATION] Error sending to customer by ID:', error);
    return {
      success: false,
      error: error.message,
      type: 'customer',
      customerId
    };
  }
}

/**
 * Universal notification sender - routes to appropriate method
 * @param {Object} params - Parameters
 * @param {string} params.type - 'topic', 'customer', 'customer_id', 'bulk', or 'all'
 * @param {string|number|Array} params.target - Topic name, customer ID, or array of tokens
 * @param {Object} params.payload - Notification payload
 * @param {Object} params.options - Additional options
 * @returns {Promise<Object>} Result with success status
 */
export async function sendNotification({ type, target, payload, options = {} }) {
  switch (type) {
    case 'topic':
      return await sendToTopic(target || DEFAULT_TOPIC, payload, options);
    
    case 'customer':
      return await sendToCustomer(target, payload, options);
    
    case 'customer_id':
      return await sendToCustomerById(target, payload, options);
    
    case 'bulk':
      return await sendToMultipleCustomers(target, payload, options);
    
    case 'all':
      const allTokens = await getAllCustomerFcmTokens();
      if (allTokens.length === 0) {
        return {
          success: false,
          error: 'No customers with FCM tokens found',
          type: 'all'
        };
      }
      return await sendToMultipleCustomers(allTokens, payload, options);
    
    default:
      return {
        success: false,
        error: `Invalid notification type: ${type}`,
        type
      };
  }
}

export default {
  sendToTopic,
  sendToCustomer,
  sendToMultipleCustomers,
  sendToCustomerById,
  getCustomerFcmToken,
  getAllCustomerFcmTokens,
  sendNotification,
  notifyCustomer,
  notifyManyCustomers,
  saveInbox,
  ensureInboxTable,
  DEFAULT_TOPIC
};
