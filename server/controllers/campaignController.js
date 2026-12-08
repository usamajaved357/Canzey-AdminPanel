import pool from '../database/connection.js';
import { adminInputToDb } from '../utils/time.js';
import { campaignLifecycle, salesProgressPercent } from '../utils/prizeAvailability.js';

/**
 * Create a new campaign (admin only)
 */
export async function createCampaign(campaignData) {
  try {
    console.log('📝 [CREATE CAMPAIGN] Request received');
    console.log('   📊 Campaign data:', campaignData);
    
    const { 
      title, 
      description, 
      category,
      image_url,
      image_urls = [],
      ticket_price, 
      credits_per_ticket, 
      max_tickets_per_user, 
      status = 'active',
      start_at,
      end_at,
      use_end_date = false
    } = campaignData;

    if (!title) {
      return { success: false, error: 'Title is required' };
    }

    const connection = await pool.getConnection();
    
    const [result] = await connection.execute(
      `INSERT INTO campaigns (title, description, category, image_url, ticket_price, credits_per_ticket, max_tickets_per_user, status, start_at, end_at, use_end_date) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title || null, 
        description || null, 
        (category && category !== 'undefined') ? category : 'featured',
        image_url || null, 
        ticket_price || 0, 
        credits_per_ticket || 0, 
        max_tickets_per_user || null, 
        status || 'active', 
        adminInputToDb(start_at), 
        adminInputToDb(end_at),
        use_end_date === true || use_end_date === 'true' || use_end_date === 1 || use_end_date === '1' ? 1 : 0
      ]
    );
    
    const campaignId = result.insertId;

    // Insert campaign images
    if (image_urls && image_urls.length > 0) {
      for (let i = 0; i < image_urls.length; i++) {
        await connection.execute(
          `INSERT INTO campaign_images (campaign_id, image_url, is_primary, sort_order) VALUES (?, ?, ?, ?)`,
          [campaignId, image_urls[i], i === 0, i]
        );
      }
    }
    
    connection.release();
    
    console.log('✅ [CREATE CAMPAIGN] Campaign created successfully');
    return { 
      success: true, 
      message: 'Campaign created successfully', 
      campaign: { 
        id: campaignId, 
        title, 
        description, 
        image_url,
        images: image_urls,
        ticket_price, 
        credits_per_ticket, 
        max_tickets_per_user,
        status,
        start_at,
        end_at,
        use_end_date
      } 
    };
  } catch (error) {
    console.error('❌ [CREATE CAMPAIGN] Error:', error.message);
    return { success: false, error: 'Server error during campaign creation' };
  }
}

/**
 * Get all campaigns (admin only)
 */
export async function listAllCampaignsAdmin() {
  try {
    console.log('📝 [LIST CAMPAIGNS] Request received');
    
    const connection = await pool.getConnection();
    const [campaigns] = await connection.execute(
      `SELECT c.*,
        pp.product_id,
        pp.tickets_required AS shirts_allocated,
        pp.tickets_sold AS shirts_sold,
        pp.tickets_remaining AS shirts_remaining,
        pp.draw_date,
        pp.countdown_start_tickets,
        lp.name AS product_name,
        lp.main_image_url AS product_image,
        lp.status AS product_status,
        (SELECT COUNT(*) FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1) AS winner_count,
        (SELECT COUNT(*) FROM campaign_tickets ct WHERE ct.campaign_id = c.id) AS tickets_count,
        (SELECT COUNT(*) FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.source = 'donation') AS donated_tickets,
        (SELECT COUNT(DISTINCT ct.customer_id) FROM campaign_tickets ct WHERE ct.campaign_id = c.id) AS participants,
        (SELECT COALESCE(SUM(oi.total_price), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
          WHERE oi.campaign_id = c.id AND o.payment_status = 'paid') AS paid_revenue,
        (SELECT ct.ticket_number FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1 ORDER BY ct.won_at LIMIT 1) AS winner_ticket,
        (SELECT ct.won_at FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1 ORDER BY ct.won_at LIMIT 1) AS winner_at,
        (SELECT ct.customer_id FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1 ORDER BY ct.won_at LIMIT 1) AS winner_customer_id,
        (SELECT CONCAT_WS(' ', cu.first_name, cu.last_name) FROM campaign_tickets ct JOIN customers cu ON cu.id = ct.customer_id
          WHERE ct.campaign_id = c.id AND ct.is_winner = 1 ORDER BY ct.won_at LIMIT 1) AS winner_name
       FROM campaigns c
       LEFT JOIN product_prizes pp
         ON pp.id = (
           SELECT id FROM product_prizes
           WHERE campaign_id = c.id AND is_active = 1
           ORDER BY id DESC LIMIT 1
         )
       LEFT JOIN products lp ON lp.id = pp.product_id
       ORDER BY c.created_at DESC`
    );

    // Fetch linked products for each campaign
    const [products] = await connection.execute(
      `SELECT p.id, p.name, p.main_image_url, p.price, p.campaign_id, pp.tickets_remaining, pp.tickets_required, pp.tickets_sold, pp.draw_date
       FROM products p
       LEFT JOIN product_prizes pp ON p.id = pp.product_id
       WHERE p.campaign_id IS NOT NULL AND p.status != 'deleted'`
    );

    // Fetch campaign images
    const [campaignImages] = await connection.execute(
      `SELECT campaign_id, id, image_url, is_primary, sort_order
       FROM campaign_images
       ORDER BY campaign_id, sort_order ASC`
    );
    connection.release();

    // Group products by campaign_id
    const productsByCampaign = {};
    for (const product of products) {
      if (!productsByCampaign[product.campaign_id]) {
        productsByCampaign[product.campaign_id] = [];
      }
      productsByCampaign[product.campaign_id].push({
        id: product.id,
        name: product.name,
        main_image_url: product.main_image_url,
        price: product.price,
        draw_date: product.draw_date,
        tickets_remaining: product.tickets_remaining,
        tickets_required: product.tickets_required,
        tickets_sold: product.tickets_sold
      });
    }

    // Group images by campaign_id
    const imagesByCampaign = {};
    for (const img of campaignImages) {
      if (!imagesByCampaign[img.campaign_id]) {
        imagesByCampaign[img.campaign_id] = [];
      }
      imagesByCampaign[img.campaign_id].push({
        id: img.id,
        image_url: img.image_url,
        is_primary: img.is_primary,
        sort_order: img.sort_order
      });
    }

    // Attach products and images to each campaign
    const campaignsWithProducts = campaigns.map(campaign => {
      const lifecycle = campaignLifecycle({
        has_winner: Number(campaign.winner_count) > 0,
        campaign_status: campaign.status,
        tickets_remaining: campaign.shirts_remaining,
      });
      return {
        ...campaign,
        lifecycle,
        sales_progress_percent: salesProgressPercent(campaign.shirts_sold, campaign.shirts_allocated),
        tickets_count: Number(campaign.tickets_count) || 0,
        donated_tickets: Number(campaign.donated_tickets) || 0,
        participants: Number(campaign.participants) || 0,
        paid_revenue: Number(campaign.paid_revenue) || 0,
        products: productsByCampaign[campaign.id] || [],
        images: imagesByCampaign[campaign.id] || []
      };
    });
    
    console.log('✅ [LIST CAMPAIGNS] Found', campaigns.length, 'campaigns');
    return { success: true, campaigns: campaignsWithProducts };
  } catch (error) {
    console.error('❌ [LIST CAMPAIGNS] Error:', error.message);
    return { success: false, error: 'Server error while fetching campaigns' };
  }
}

/**
 * Get active campaigns for Flutter app — strict filters aligned with purchase rules
 */
export async function listAllCampaigns() {
  return listActiveCampaigns();
}

/**
 * Get active campaigns (public - for Flutter app)
 */
export async function listActiveCampaigns() {
  try {
    console.log('📝 [LIST ACTIVE CAMPAIGNS] Request received');
    
    const connection = await pool.getConnection();
    const [campaigns] = await connection.execute(
      `SELECT c.*,
        pp.tickets_required AS shirts_allocated,
        pp.tickets_sold AS shirts_sold,
        pp.tickets_remaining AS shirts_remaining,
        pp.draw_date,
        (SELECT COUNT(*) FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1) AS winner_count
       FROM campaigns c
       INNER JOIN product_prizes pp
         ON pp.id = (
           SELECT id FROM product_prizes
           WHERE campaign_id = c.id AND is_active = 1
           ORDER BY id DESC LIMIT 1
         )
       WHERE c.status = 'active'
         AND (c.start_at IS NULL OR c.start_at <= NOW())
         AND NOT EXISTS (
           SELECT 1 FROM campaign_tickets ct
           WHERE ct.campaign_id = c.id AND ct.is_winner = 1
         )
       ORDER BY c.created_at DESC`
    );

    const campaignIds = campaigns.map(c => c.id);
    let productsByCampaign = {};
    
    if (campaignIds.length > 0) {
      // Match products through the prize link (product_prizes), not the legacy
      // products.campaign_id column, which prize-screen links never set.
      const [products] = await connection.execute(
        `SELECT p.id, p.name, p.main_image_url, p.price, pp.campaign_id, pp.tickets_remaining, pp.tickets_required, pp.tickets_sold, pp.draw_date
         FROM products p
         INNER JOIN product_prizes pp ON p.id = pp.product_id AND pp.is_active = 1
         WHERE pp.campaign_id IN (${campaignIds.map(() => '?').join(',')})
         AND p.status = 'active'`,
        campaignIds
      );
      
      for (const product of products) {
        if (!productsByCampaign[product.campaign_id]) {
          productsByCampaign[product.campaign_id] = [];
        }
        productsByCampaign[product.campaign_id].push({
          id: product.id,
          name: product.name,
          main_image_url: product.main_image_url,
          price: product.price,
          draw_date: product.draw_date,
        tickets_remaining: product.tickets_remaining,
        tickets_required: product.tickets_required,
        tickets_sold: product.tickets_sold
        });
      }
    }
    connection.release();

    const campaignsWithProducts = campaigns
      .map(campaign => {
        const lifecycle = campaignLifecycle({
          has_winner: Number(campaign.winner_count) > 0,
          campaign_status: campaign.status,
          tickets_remaining: campaign.shirts_remaining,
        });
        return {
          ...campaign,
          lifecycle,
          sales_progress_percent: salesProgressPercent(campaign.shirts_sold, campaign.shirts_allocated),
        tickets_count: Number(campaign.tickets_count) || 0,
        donated_tickets: Number(campaign.donated_tickets) || 0,
        participants: Number(campaign.participants) || 0,
        paid_revenue: Number(campaign.paid_revenue) || 0,
          products: productsByCampaign[campaign.id] || []
        };
      })
      .filter(campaign => campaign.products.length > 0);
    
    console.log('✅ [LIST ACTIVE CAMPAIGNS] Found', campaignsWithProducts.length, 'active campaigns');
    return { success: true, campaigns: campaignsWithProducts };
  } catch (error) {
    console.error('❌ [LIST ACTIVE CAMPAIGNS] Error:', error.message);
    return { success: false, error: 'Server error while fetching active campaigns' };
  }
}

/**
 * Update campaign (admin only)
 */
export const CAMPAIGN_STATUSES = ['active', 'inactive', 'closed'];

/**
 * Change only a prize's status (admin quick action).
 * active: shown and on sale; inactive: hidden from the app; closed: ended, no more sales.
 */
export async function updateCampaignStatus(campaignId, status) {
  if (!CAMPAIGN_STATUSES.includes(status)) {
    return { success: false, error: `Status must be one of: ${CAMPAIGN_STATUSES.join(', ')}` };
  }
  const [result] = await pool.execute('UPDATE campaigns SET status = ? WHERE id = ?', [status, campaignId]);
  if (result.affectedRows === 0) return { success: false, error: 'Prize not found' };
  return { success: true, status };
}

export async function updateCampaign(campaignId, updateData) {
  try {
    console.log('📝 [UPDATE CAMPAIGN] Request received');
    console.log('   Campaign ID:', campaignId);
    console.log('   📊 Update data:', updateData);
    
    const { 
      title, 
      description, 
      category,
      image_url,
      image_urls = [],
      existing_images,
      ticket_price, 
      credits_per_ticket, 
      max_tickets_per_user, 
      status,
      start_at,
      end_at,
      use_end_date
    } = updateData;

    const connection = await pool.getConnection();
    
    // Only update image_url if a new image was uploaded, otherwise keep existing
    if (image_url) {
      // New image uploaded - update image_url
      await connection.execute(
        `UPDATE campaigns 
         SET title = ?, description = ?, category = ?, image_url = ?, ticket_price = ?, credits_per_ticket = ?, 
             max_tickets_per_user = ?, status = ?, start_at = ?, end_at = ?, use_end_date = ?
         WHERE id = ?`,
        [
          title || null, 
          description || null, 
          category || null,
          image_url,
          ticket_price !== undefined ? ticket_price : 0, 
          credits_per_ticket !== undefined ? credits_per_ticket : 0, 
          max_tickets_per_user !== undefined ? max_tickets_per_user : null, 
          status || null, 
          adminInputToDb(start_at), 
          adminInputToDb(end_at), 
          use_end_date === true || use_end_date === 'true' || use_end_date === 1 || use_end_date === '1' ? 1 : 0,
          campaignId
        ]
      );
    } else {
      // No new image - do NOT touch image_url column, keep existing
      await connection.execute(
        `UPDATE campaigns 
         SET title = ?, description = ?, category = ?, ticket_price = ?, credits_per_ticket = ?, 
             max_tickets_per_user = ?, status = ?, start_at = ?, end_at = ?, use_end_date = ?
         WHERE id = ?`,
        [
          title || null, 
          description || null, 
          category || null,
          ticket_price !== undefined ? ticket_price : 0, 
          credits_per_ticket !== undefined ? credits_per_ticket : 0, 
          max_tickets_per_user !== undefined ? max_tickets_per_user : null, 
          status || null, 
          adminInputToDb(start_at), 
          adminInputToDb(end_at), 
          use_end_date === true || use_end_date === 'true' || use_end_date === 1 || use_end_date === '1' ? 1 : 0,
          campaignId
        ]
      );
    }

    // Handle images: rebuild the gallery when new images were uploaded, or when the
    // admin sent the list of images to keep (so removing an image alone also saves).
    if ((image_urls && image_urls.length > 0) || existing_images !== undefined) {
      // Parse existing_images if provided
      let keepImages = [];
      if (existing_images) {
        try {
          keepImages = typeof existing_images === 'string' ? JSON.parse(existing_images) : existing_images;
        } catch (e) {
          keepImages = null;
        }
        if (!Array.isArray(keepImages)) {
          // Unreadable list: never wipe the gallery on a bad request
          connection.release();
          return { success: false, error: 'existing_images must be a JSON array of image URLs' };
        }
        keepImages = keepImages.filter(u => typeof u === 'string' && u);
      }

      // Delete images not in keepImages
      await connection.execute('DELETE FROM campaign_images WHERE campaign_id = ?', [campaignId]);

      // Re-insert existing images first
      for (let i = 0; i < keepImages.length; i++) {
        await connection.execute(
          `INSERT INTO campaign_images (campaign_id, image_url, is_primary, sort_order) VALUES (?, ?, ?, ?)`,
          [campaignId, keepImages[i], i === 0, i]
        );
      }

      // Insert new images
      const startOrder = keepImages.length;
      for (let i = 0; i < image_urls.length; i++) {
        await connection.execute(
          `INSERT INTO campaign_images (campaign_id, image_url, is_primary, sort_order) VALUES (?, ?, ?, ?)`,
          [campaignId, image_urls[i], keepImages.length === 0 && i === 0, startOrder + i]
        );
      }

      // Main image_url follows the first image (cleared when none are left)
      const allImages = [...keepImages, ...image_urls];
      await connection.execute('UPDATE campaigns SET image_url = ? WHERE id = ?', [allImages[0] || null, campaignId]);
    }
    
    const [campaigns] = await connection.execute('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
    connection.release();
    
    if (campaigns.length === 0) {
      return { success: false, error: 'Campaign not found' };
    }
    
    console.log('✅ [UPDATE CAMPAIGN] Campaign updated successfully');
    return { success: true, message: 'Campaign updated successfully', campaign: campaigns[0] };
  } catch (error) {
    console.error('❌ [UPDATE CAMPAIGN] Error:', error.message);
    return { success: false, error: 'Server error during campaign update' };
  }
}

/**
 * Delete campaign (admin only)
 */
export async function deleteCampaign(campaignId, { force = false } = {}) {
  try {
    console.log('📝 [DELETE CAMPAIGN] Request received');
    console.log('   Campaign ID:', campaignId);
    
    const connection = await pool.getConnection();
    // Deleting a campaign cascades to every customer ticket for it. Refuse unless
    // the admin has seen the count and confirmed.
    const [[{ ticketCount }]] = await connection.execute(
      'SELECT COUNT(*) AS ticketCount FROM campaign_tickets WHERE campaign_id = ?',
      [campaignId]
    );
    if (Number(ticketCount) > 0 && !force) {
      connection.release();
      return {
        success: false,
        code: 'HAS_TICKETS',
        ticket_count: Number(ticketCount),
        error: `This prize has ${ticketCount} customer ticket(s). Deleting it also deletes those tickets.`,
      };
    }
    const [result] = await connection.execute('DELETE FROM campaigns WHERE id = ?', [campaignId]);
    connection.release();
    
    if (result.affectedRows === 0) {
      return { success: false, error: 'Campaign not found' };
    }
    
    console.log('✅ [DELETE CAMPAIGN] Campaign deleted successfully');
    return { success: true, message: 'Campaign deleted successfully' };
  } catch (error) {
    console.error('❌ [DELETE CAMPAIGN] Error:', error.message);
    return { success: false, error: 'Server error during campaign deletion' };
  }
}

/**
 * One campaign for the app (GET /api/campaigns/:id). Same fields as an item of
 * listActiveCampaigns, plus winner details once a winner is drawn (public
 * "First L." name only). Returns null when the campaign doesn't exist, is
 * inactive, or hasn't started yet.
 */
export async function getCampaignForCustomer(campaignId) {
  const connection = await pool.getConnection();
  try {
    const [rows] = await connection.execute(
      `SELECT c.*,
        pp.tickets_required AS shirts_allocated,
        pp.tickets_sold AS shirts_sold,
        pp.tickets_remaining AS shirts_remaining,
        pp.draw_date,
        (SELECT COUNT(*) FROM campaign_tickets ct WHERE ct.campaign_id = c.id AND ct.is_winner = 1) AS winner_count
       FROM campaigns c
       LEFT JOIN product_prizes pp
         ON pp.id = (
           SELECT id FROM product_prizes
           WHERE campaign_id = c.id AND is_active = 1
           ORDER BY id DESC LIMIT 1
         )
       WHERE c.id = ?
         AND c.status IN ('active', 'closed')
         AND (c.start_at IS NULL OR c.start_at <= NOW())`,
      [campaignId]
    );
    if (rows.length === 0) return null;
    const campaign = rows[0];

    const [products] = await connection.execute(
      `SELECT p.id, p.name, p.main_image_url, p.price, pp.tickets_remaining, pp.tickets_required, pp.tickets_sold, pp.draw_date
       FROM products p
       INNER JOIN product_prizes pp ON p.id = pp.product_id AND pp.is_active = 1
       WHERE pp.campaign_id = ? AND p.status = 'active'`,
      [campaignId]
    );

    const [winners] = await connection.execute(
      `SELECT ct.ticket_number, ct.won_at,
              TRIM(CONCAT(TRIM(cu.first_name), ' ',
                IF(TRIM(COALESCE(cu.last_name, '')) = '', '', CONCAT(LEFT(TRIM(cu.last_name), 1), '.')))) AS winner_name
       FROM campaign_tickets ct
       LEFT JOIN customers cu ON cu.id = ct.customer_id
       WHERE ct.campaign_id = ? AND ct.is_winner = 1
       ORDER BY ct.won_at DESC LIMIT 1`,
      [campaignId]
    );
    const winner = winners[0] || null;

    const lifecycle = campaignLifecycle({
      has_winner: Number(campaign.winner_count) > 0,
      campaign_status: campaign.status,
      tickets_remaining: campaign.shirts_remaining,
    });

    return {
      ...campaign,
      lifecycle,
      sales_progress_percent: salesProgressPercent(campaign.shirts_sold, campaign.shirts_allocated),
      products,
      winner_name: winner ? winner.winner_name : null,
      winner_ticket: winner ? winner.ticket_number : null,
      won_at: winner ? winner.won_at : null,
    };
  } finally {
    connection.release();
  }
}
