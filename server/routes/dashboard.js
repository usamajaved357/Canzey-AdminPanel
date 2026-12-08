import express from 'express';
import { getDashboardStats } from '../controllers/dashboardController.js';
import { authenticateToken, requireAccess } from '../middleware/auth.js';

const router = express.Router();

// Admin routes
router.get('/stats', authenticateToken, requireAccess('overview'), getDashboardStats);

export default router;
