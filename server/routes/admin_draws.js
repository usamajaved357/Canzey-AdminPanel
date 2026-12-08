import express from 'express';
import { authenticateToken, requireAccess } from '../middleware/auth.js';
import { getDraws, getPrizeTicketPool } from '../controllers/drawController.js';

const router = express.Router();

/**
 * GET /api/admin/draws
 * Get list of upcoming and past draws
 */
router.get('/', authenticateToken, requireAccess('draws'), getDraws);

/**
 * GET /api/admin/draws/pool/:productId/:campaignId
 * Get all tickets eligible for a specific prize draw
 */
router.get('/pool/:productId/:campaignId', authenticateToken, requireAccess('draws'), getPrizeTicketPool);

export default router;
