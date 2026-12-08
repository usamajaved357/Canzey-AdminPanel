import express from 'express';
import { getTicketStats, getCampaignTicketStats } from '../controllers/ticketStatsController.js';
import { authenticateToken, requireAccess } from '../middleware/auth.js';

const router = express.Router();

/**
 * GET /api/admin/tickets/stats
 * Get comprehensive ticket statistics (admin only)
 */
router.get('/stats', authenticateToken, requireAccess(['prizes', 'tickets']), getTicketStats);

/**
 * GET /api/admin/tickets/campaign/:id/stats
 * Get ticket statistics for specific campaign (admin only)
 */
router.get('/campaign/:id/stats', authenticateToken, requireAccess(['prizes', 'tickets']), getCampaignTicketStats);

export default router;
