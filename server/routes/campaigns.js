import express from 'express';
import { listAllCampaigns, getCampaignForCustomer } from '../controllers/campaignController.js';

const router = express.Router();

/**
 * GET /api/campaigns
 * Active campaigns with purchasable linked products (Flutter app)
 */
router.get('/', async (req, res) => {
  const result = await listAllCampaigns();

  if (!result.success) {
    return res.status(500).json({
      success: false,
      message: result.error,
    });
  }

  res.json({
    success: true,
    campaigns: result.campaigns,
  });
});

/**
 * GET /api/campaigns/:id
 * One campaign (active, sold out or ended with a winner) for the app.
 * 404 when it doesn't exist, is inactive, or hasn't started.
 */
router.get('/:id', async (req, res) => {
  const campaignId = parseInt(req.params.id, 10);
  if (!Number.isInteger(campaignId) || campaignId <= 0) {
    return res.status(404).json({ success: false, message: 'Campaign not found' });
  }
  try {
    const campaign = await getCampaignForCustomer(campaignId);
    if (!campaign) {
      return res.status(404).json({ success: false, message: 'Campaign not found' });
    }
    res.json({ success: true, campaign });
  } catch (error) {
    console.error('❌ [GET CAMPAIGN] Error:', error.message);
    res.status(500).json({ success: false, message: 'Server error while fetching campaign' });
  }
});

export default router;
