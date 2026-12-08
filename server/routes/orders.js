import express from 'express';
import { authenticateToken, requireAccess } from '../middleware/auth.js';
import {
  createOrder,
  getCustomerOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  updatePaymentStatus,
  updateAdminNotes
} from '../controllers/orderController.js';

const router = express.Router();

/**
 * Admin Routes (Must come BEFORE dynamic routes)
 */

// Get all orders (admin)
router.get('/admin/all', authenticateToken, requireAccess('orders'), getAllOrders);

// Update order status (admin)
router.patch('/admin/:orderId/status', authenticateToken, requireAccess('orders'), updateOrderStatus);

// Update payment status (admin)
router.patch('/admin/:orderId/payment', authenticateToken, requireAccess('orders'), updatePaymentStatus);

// Save private admin notes (admin)
router.patch('/admin/:orderId/notes', authenticateToken, requireAccess('orders'), updateAdminNotes);

/**
 * Public/Customer Routes. Customer tokens pass; an admin token here needs
 * Orders access (managers/staff without it can't read orders by id).
 */
const adminsNeedOrders = (req, res, next) => {
  if (req.user?.userType === 'customer' || !req.user?.role) return next();
  return requireAccess('orders')(req, res, next);
};

// Create new order (requires authentication)
router.post('/', authenticateToken, adminsNeedOrders, createOrder);

// Get customer's orders
router.get('/customer/:customerId', authenticateToken, adminsNeedOrders, getCustomerOrders);

// Get specific order details (MUST come after /admin/all)
router.get('/:orderId', authenticateToken, adminsNeedOrders, getOrderById);

export default router;
