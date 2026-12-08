import pool from '../database/connection.js';

/**
 * Get all draws grouped by Upcoming and Past
 */
export async function getDraws(req, res) {
  try {
    const connection = await pool.getConnection();

    // Ticket numbers for every prize, used by all three lists (admin only).
    const ticketStats = `
        (SELECT COUNT(*) FROM campaign_tickets t WHERE t.campaign_id = pp.campaign_id AND t.status <> 'expired') AS tickets_in_pool,
        (SELECT COUNT(*) FROM campaign_tickets t WHERE t.campaign_id = pp.campaign_id) AS tickets_count,
        (SELECT COUNT(DISTINCT t.customer_id) FROM campaign_tickets t WHERE t.campaign_id = pp.campaign_id) AS participants,
        (SELECT COUNT(*) FROM campaign_tickets t WHERE t.campaign_id = pp.campaign_id AND t.source = 'donation') AS donated_tickets`;

    // 1. Past draws: a ticket of the prize is marked as the winner.
    const [pastDraws] = await connection.execute(`
      SELECT
        pp.*,
        p.name as product_name,
        p.main_image_url as product_image,
        c.title as campaign_title,
        c.image_url as campaign_image,
        c.status as campaign_status,
        ct.id as winner_ticket_id,
        ct.ticket_number as winner_ticket,
        ct.source as winner_source,
        ct.order_id as winner_order_id,
        o.order_number as winner_order_number,
        ct.won_at as draw_completed_at,
        cust.id as winner_customer_id,
        TRIM(CONCAT(COALESCE(cust.first_name, ''), ' ', COALESCE(cust.last_name, ''))) as winner_name,
        cust.email as winner_email,
        cust.phone_number as winner_phone,
        ${ticketStats}
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      JOIN campaign_tickets ct ON ct.campaign_id = pp.campaign_id AND ct.is_winner = 1
      LEFT JOIN customers cust ON ct.customer_id = cust.id
      LEFT JOIN orders o ON o.id = ct.order_id
      ORDER BY ct.won_at DESC
    `);

    // 2. Ready to draw: sold out, no winner yet.
    const [upcomingDraws] = await connection.execute(`
      SELECT
        pp.*,
        p.name as product_name,
        p.main_image_url as product_image,
        c.title as campaign_title,
        c.image_url as campaign_image,
        c.status as campaign_status,
        c.end_at as campaign_end_at,
        c.use_end_date,
        ${ticketStats}
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      WHERE
        pp.tickets_remaining <= 0
        AND NOT EXISTS (
          SELECT 1 FROM campaign_tickets ct
          WHERE ct.campaign_id = pp.campaign_id
          AND ct.is_winner = 1
        )
      ORDER BY pp.draw_date IS NULL, pp.draw_date ASC
    `);

    // 3. Selling: prize shown in the app with T-shirts left, no winner yet.
    const [activeDraws] = await connection.execute(`
      SELECT
        pp.*,
        p.name as product_name,
        p.main_image_url as product_image,
        c.title as campaign_title,
        c.image_url as campaign_image,
        c.status as campaign_status,
        c.end_at as campaign_end_at,
        c.use_end_date,
        ${ticketStats}
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      WHERE
        c.status = 'active'
        AND pp.tickets_remaining > 0
        AND NOT EXISTS (
          SELECT 1 FROM campaign_tickets ct
          WHERE ct.campaign_id = pp.campaign_id
          AND ct.is_winner = 1
        )
      ORDER BY pp.created_at DESC
    `);

    connection.release();

    res.json({
      success: true,
      upcoming: upcomingDraws,
      active: activeDraws,
      past: pastDraws
    });

  } catch (error) {
    console.error('Error fetching draws:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

/**
 * Get all tickets for a specific prize to perform draw
 */
export async function getPrizeTicketPool(req, res) {
  try {
    const { productId, campaignId } = req.params;
    console.log(`🔍 [POOL] Fetching tickets for Product: ${productId}, Campaign: ${campaignId}`);

    const [tickets] = await pool.execute(`
      SELECT 
        ct.*,
        COALESCE(CONCAT(cust.first_name, ' ', cust.last_name), 'Unknown') as customer_name,
        cust.email as customer_email,
        cust.phone_number as customer_phone,
        o.order_number
      FROM campaign_tickets ct
      LEFT JOIN customers cust ON ct.customer_id = cust.id
      LEFT JOIN orders o ON ct.order_id = o.id
      WHERE ct.campaign_id = ?
        AND (ct.status <> 'expired'
             OR EXISTS (SELECT 1 FROM campaign_tickets w WHERE w.campaign_id = ct.campaign_id AND w.is_winner = 1))
      ORDER BY ct.created_at ASC
    `, [campaignId]);

    console.log(`✅ [POOL] Found ${tickets.length} tickets`);

    res.json({
      success: true,
      tickets
    });
  } catch (error) {
    console.error('Error fetching ticket pool:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error fetching pool',
      error: error.message 
    });
  }
}

/**
 * PUBLIC: Get draws for Flutter app
 * Returns: active (live), upcoming (ready to draw), past (completed with winner)
 * No authentication required
 */
export async function getPublicDraws(req, res) {
  try {
    const connection = await pool.getConnection();

    // 1. PAST: Completed draws — winner already picked
    const [pastDraws] = await connection.execute(`
      SELECT 
        pp.id,
        pp.product_id,
        pp.campaign_id,
        pp.tickets_required,
        pp.tickets_remaining,
        pp.draw_date,
        pp.end_date as prize_end_date,
        p.name as product_name,
        p.main_image_url as product_image,
        p.description as product_description,
        c.title as campaign_title,
        c.image_url as campaign_image,
        ct.ticket_number as winner_ticket,
        ct.won_at as draw_completed_at,
        -- Public endpoint: first name + last initial only ("Ali K.")
        TRIM(CONCAT(TRIM(cust.first_name), ' ', IF(TRIM(COALESCE(cust.last_name, '')) = '', '', CONCAT(LEFT(TRIM(cust.last_name), 1), '.')))) as winner_name
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      JOIN campaign_tickets ct ON ct.campaign_id = pp.campaign_id AND ct.is_winner = 1
      JOIN customers cust ON ct.customer_id = cust.id
      ORDER BY ct.won_at DESC
      LIMIT 20
    `);

    // 2. UPCOMING: Ready to draw (sold out or expired) — no winner yet
    const [upcomingDraws] = await connection.execute(`
      SELECT 
        pp.id,
        pp.product_id,
        pp.campaign_id,
        pp.tickets_required,
        pp.tickets_remaining,
        pp.draw_date,
        pp.end_date as prize_end_date,
        p.name as product_name,
        p.main_image_url as product_image,
        p.description as product_description,
        c.title as campaign_title,
        c.image_url as campaign_image,
        c.end_at as campaign_end_at,
        c.use_end_date
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      WHERE 
        pp.tickets_remaining <= 0
        AND NOT EXISTS (
          SELECT 1 FROM campaign_tickets ct 
          WHERE ct.campaign_id = pp.campaign_id 
          AND ct.is_winner = 1
        )
      ORDER BY pp.draw_date ASC
      LIMIT 20
    `);

    // 3. ACTIVE: Live draws — still selling tickets
    const [activeDraws] = await connection.execute(`
      SELECT 
        pp.id,
        pp.product_id,
        pp.campaign_id,
        pp.tickets_required,
        pp.tickets_remaining,
        pp.countdown_start_tickets,
        pp.draw_date,
        pp.end_date as prize_end_date,
        p.name as product_name,
        p.main_image_url as product_image,
        p.description as product_description,
        c.title as campaign_title,
        c.image_url as campaign_image,
        c.end_at as campaign_end_at,
        c.use_end_date,
        c.ticket_price,
        c.credits_per_ticket
      FROM product_prizes pp
      JOIN products p ON pp.product_id = p.id
      JOIN campaigns c ON pp.campaign_id = c.id
      WHERE 
        c.status = 'active'
        AND pp.is_active = 1
        AND pp.tickets_remaining > 0
        AND NOT EXISTS (
          SELECT 1 FROM campaign_tickets ct 
          WHERE ct.campaign_id = pp.campaign_id 
          AND ct.is_winner = 1
        )
      ORDER BY pp.created_at DESC
    `);

    connection.release();

    res.json({
      success: true,
      active: activeDraws,
      upcoming: upcomingDraws,
      past: pastDraws
    });

  } catch (error) {
    console.error('❌ [PUBLIC DRAWS] Error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching draws' });
  }
}
