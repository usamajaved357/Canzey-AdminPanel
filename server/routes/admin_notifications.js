import express from 'express';
import { 
  sendTopicNotification, 
  sendCustomerNotification, 
  getCustomersForNotifications,
  testNotification,
  getNotificationHistory
} from '../controllers/notificationController.js';
import { authenticateToken, requireAccess } from '../middleware/auth.js';

const router = express.Router();

/**
 * POST /api/admin/notifications/topic
 * Send notification to topic
 * Body: { topic?, title, body, data?, image? }
 */
router.post('/topic', authenticateToken, requireAccess('notifications'), sendTopicNotification);

/**
 * POST /api/admin/notifications/customer
 * Send notification to multiple customers
 * Body: { customerIds[], title, body, data?, image? }
 */
router.post('/customer', authenticateToken, requireAccess('notifications'), sendCustomerNotification);


/**
 * GET /api/admin/notifications/customers
 * Get list of customers with FCM tokens for notification sending
 */
router.get('/customers', authenticateToken, requireAccess('notifications'), getCustomersForNotifications);

/**
 * POST /api/admin/notifications/test
 * Test notification endpoint
 * Body: { type?, target?, title?, body? }
 */
router.post('/test', authenticateToken, requireAccess('notifications'), testNotification);

/**
 * GET /api/admin/notifications/history
 * Sent messages (grouped) and a 30-day summary of automatic ones
 */
router.get('/history', authenticateToken, requireAccess('notifications'), getNotificationHistory);

export default router;
