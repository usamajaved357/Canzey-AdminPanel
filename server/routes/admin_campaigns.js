import express from 'express';
import { createCampaign, listAllCampaignsAdmin, updateCampaign, updateCampaignStatus, deleteCampaign } from '../controllers/campaignController.js';
import { authenticateToken, requireAccess } from '../middleware/auth.js';
import upload from '../middleware/upload.js';

const router = express.Router();

/**
 * POST /api/admin/campaigns
 * Create new campaign (admin only)
 */
router.post('/', authenticateToken, requireAccess('prizes'), upload.array('images', 5), async (req, res) => {
  try {
    // Add image paths to request body if files were uploaded
    const campaignData = { ...req.body };
    if (req.files && req.files.length > 0) {
      campaignData.image_url = `/uploads/campaigns/${req.files[0].filename}`;
      campaignData.image_urls = req.files.map(f => `/uploads/campaigns/${f.filename}`);
    }

    const result = await createCampaign(campaignData);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.error,
      });
    }

    res.status(201).json(result);
  } catch (error) {
    console.error('Campaign creation error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Error creating campaign',
    });
  }
});

/**
 * GET /api/admin/campaigns
 * Get all campaigns (admin only)
 */
router.get('/', authenticateToken, requireAccess(['prizes', 'products', 'draws', 'tickets']), async (req, res) => {
  const result = await listAllCampaignsAdmin();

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
 * PUT /api/admin/campaigns/:id
 * Update campaign (admin only)
 */
router.put('/:id', authenticateToken, requireAccess('prizes'), upload.array('images', 5), async (req, res) => {
  try {
    const campaignId = parseInt(req.params.id);
    
    // Add image paths to request body if files were uploaded
    const updateData = { ...req.body };
    if (req.files && req.files.length > 0) {
      updateData.image_url = `/uploads/campaigns/${req.files[0].filename}`;
      updateData.image_urls = req.files.map(f => `/uploads/campaigns/${f.filename}`);
    }

    const result = await updateCampaign(campaignId, updateData);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.error,
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Campaign update error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Error updating campaign',
    });
  }
});

/**
 * PATCH /api/admin/campaigns/:id/status
 * Body: { status: 'active' | 'inactive' | 'closed' }
 */
router.patch('/:id/status', authenticateToken, requireAccess('prizes'), async (req, res) => {
  try {
    const result = await updateCampaignStatus(parseInt(req.params.id, 10), req.body?.status);
    if (!result.success) return res.status(400).json({ success: false, message: result.error });
    res.json(result);
  } catch (error) {
    console.error('Campaign status error:', error);
    res.status(500).json({ success: false, message: 'Error updating prize status' });
  }
});

/**
 * DELETE /api/admin/campaigns/:id
 * Delete campaign (admin only)
 */
router.delete('/:id', authenticateToken, requireAccess('prizes'), async (req, res) => {
  const campaignId = parseInt(req.params.id);
  const force = req.query.force === '1' || req.query.force === 'true';
  const result = await deleteCampaign(campaignId, { force });

  if (!result.success) {
    return res.status(result.code === 'HAS_TICKETS' ? 409 : 400).json({
      success: false,
      code: result.code,
      ticket_count: result.ticket_count,
      message: result.error,
    });
  }

  res.json(result);
});

export default router;
