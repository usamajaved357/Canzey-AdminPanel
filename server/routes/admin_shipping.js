import express from 'express';
import { 
  getProvinces,
  getCities,
  createShipment, 
  getShipmentStatus,
  testConnection,
  testBookShipment,
  downloadLabel
} from '../controllers/shippingController.js';
import { authenticateToken, requireAdmin, requireAccess } from '../middleware/auth.js';

const router = express.Router();

// Shipping belongs to Orders; the sandbox tests (Testing page) are admins only.
router.use(authenticateToken);

router.get('/provinces', requireAccess('orders'), getProvinces);
router.get('/cities', requireAccess('orders'), getCities); // ?provinceId=
router.post('/create', requireAccess('orders'), createShipment);
router.get('/status/:trackId', requireAccess('orders'), getShipmentStatus);
router.get('/label/:trackId', requireAccess('orders', 'manage'), downloadLabel); // printing marks the order shipped
router.get('/test-connection', requireAdmin, testConnection);
router.post('/test-book', requireAdmin, testBookShipment);

export default router;
