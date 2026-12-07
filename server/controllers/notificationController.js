import { sendNotification, notifyManyCustomers, DEFAULT_TOPIC } from '../services/notificationService.js';
import { listAllCustomers } from './adminController.js';
import pool from '../database/connection.js';

/**
 * Send notification to topic
 */
export async function sendTopicNotification(req, res) {
  try {
    console.log('📨 [NOTIFICATION API] Topic notification request received');
    
    const { topic, title, body, data, image } = req.body;
    
    if (!title || !body) {
      return res.status(400).json({
        success: false,
        message: 'Title and body are required'
      });
    }

    const payload = { title, body, data, image };
    const options = {};
    
    const result = await sendNotification({
      type: 'topic',
      target: topic || DEFAULT_TOPIC,
      payload,
      options
    });

    if (result.success) {
      try {
        const [allCustomers] = await pool.execute(
          'SELECT id FROM customers WHERE status = ?',
          ['active']
        );
        notifyManyCustomers(
          allCustomers.map((c) => c.id),
          {
            title,
            body,
            image,
            type: data?.type || 'broadcast',
            route: data?.route || '/notifications',
            data: data || { route: '/notifications', type: 'broadcast' },
          },
          { push: false }
        ).catch(() => {});
      } catch (inboxError) {
        console.warn('⚠️ [NOTIFICATION API] Topic inbox save skipped:', inboxError.message);
      }
      console.log('✅ [NOTIFICATION API] Topic notification sent successfully');
      res.json({
        success: true,
        message: 'Topic notification sent successfully',
        result
      });
    } else {
      console.log('❌ [NOTIFICATION API] Topic notification failed:', result.error);
      res.status(500).json({
        success: false,
        message: 'Failed to send topic notification',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ [NOTIFICATION API] Error in topic notification:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending topic notification',
      error: error.message
    });
  }
}

/**
 * Send notification to multiple customers
 */
export async function sendCustomerNotification(req, res) {
  try {
    console.log('📨 [NOTIFICATION API] Multiple customers notification request received');
    
    const { customerIds, title, body, data, image } = req.body;
    
    if (!customerIds || !Array.isArray(customerIds) || customerIds.length === 0 || !title || !body) {
      return res.status(400).json({
        success: false,
        message: 'Customer IDs array, title, and body are required'
      });
    }

    const inboxResults = await notifyManyCustomers(customerIds, {
      title,
      body,
      image,
      type: data?.type || 'direct',
      route: data?.route || '/notifications',
      data: data || { route: '/notifications', type: 'direct' },
    });

    const saved = inboxResults.filter((r) => r.success).length;
    const pushed = inboxResults.filter((r) => r.pushed).length;
    const cleared = inboxResults.filter((r) => r.tokenCleared).length;

    if (saved === 0) {
      return res.status(500).json({
        success: false,
        message: 'The notification could not be saved for any of the selected customers.',
      });
    }

    // Be honest about delivery: the inbox always gets it, a phone push only
    // when the customer has a working device token.
    const parts = [`Saved to ${saved} customer inbox(es).`];
    parts.push(pushed > 0
      ? `Push delivered to ${pushed} phone(s).`
      : 'No push was delivered (no working device token).');
    if (cleared > 0) parts.push(`${cleared} expired device token(s) were removed.`);

    res.json({
      success: true,
      message: parts.join(' '),
      result: {
        type: 'bulk',
        requestedCustomers: customerIds.length,
        savedToInbox: saved,
        pushDelivered: pushed,
        pushNotDelivered: saved - pushed,
        expiredTokensRemoved: cleared,
        customersWithTokens: pushed,
        customerIds,
      },
    });
  } catch (error) {
    console.error('❌ [NOTIFICATION API] Error in multiple customers notification:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending multiple customers notification',
      error: error.message
    });
  }
}


/**
 * Get customers list for notification sending
 */
export async function getCustomersForNotifications(req, res) {
  try {
    console.log('📨 [NOTIFICATION API] Get customers for notifications request received');
    
    const result = await listAllCustomers();
    
    if (result.success) {
      // Return ALL customers - frontend will filter by FCM token availability
      const customersWithTokens = result.customers.filter(customer => 
        customer.fcm_token && customer.fcm_token.trim() !== ''
      );
      
      console.log(`✅ [NOTIFICATION API] Found ${result.customers.length} total customers, ${customersWithTokens.length} with FCM tokens`);
      
      res.json({
        success: true,
        customers: result.customers,
        customersWithTokens: customersWithTokens.length,
        total: result.customers.length
      });
    } else {
      console.log('❌ [NOTIFICATION API] Failed to get customers:', result.error);
      res.status(500).json({
        success: false,
        message: 'Failed to get customers',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ [NOTIFICATION API] Error getting customers:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while getting customers',
      error: error.message
    });
  }
}

/**
 * Test notification endpoint
 */
export async function testNotification(req, res) {
  try {
    console.log('📨 [NOTIFICATION API] Test notification request received');
    
    const { type = 'topic', target = DEFAULT_TOPIC, title = 'Test Notification', body = 'This is a test notification from Canzey Admin' } = req.body;
    
    const payload = { title, body, data: { type: 'test' } };
    
    const result = await sendNotification({
      type,
      target,
      payload
    });

    if (result.success) {
      console.log('✅ [NOTIFICATION API] Test notification sent successfully');
      res.json({
        success: true,
        message: 'Test notification sent successfully',
        result
      });
    } else {
      console.log('❌ [NOTIFICATION API] Test notification failed:', result.error);
      res.status(500).json({
        success: false,
        message: 'Failed to send test notification',
        error: result.error
      });
    }
  } catch (error) {
    console.error('❌ [NOTIFICATION API] Error in test notification:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while sending test notification',
      error: error.message
    });
  }
}
