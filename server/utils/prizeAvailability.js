/**
 * Campaign rules from the client:
 *  - One campaign = one T-shirt = one prize = one draw.
 *  - tickets_required / tickets_sold = T-shirts allocated / T-shirts sold.
 *  - Donation bonus tickets do not consume that allocation.
 *  - Sales stop only when the allocation is sold out. No sales end date.
 *  - Draw date is set after sell-out. Ended only after a winner is picked.
 */

function toBool(value) {
  return value === 1 || value === true || value === '1' || value === 'true';
}

function isFuture(dateValue) {
  if (!dateValue) return false;
  const d = new Date(dateValue);
  return !Number.isNaN(d.getTime()) && d > new Date();
}

export function campaignLifecycle(row = {}) {
  if (toBool(row.has_winner) || row.campaign_status === 'closed') {
    return 'ended';
  }
  const remaining = row.tickets_remaining ?? row.shirts_remaining;
  if (remaining != null && Number(remaining) <= 0) {
    return 'ready_to_draw';
  }
  return 'active';
}

export function salesProgressPercent(sold, allocated) {
  const total = Number(allocated) || 0;
  if (total <= 0) return 0;
  return Math.min(100, Math.round((Number(sold) || 0) / total * 100));
}

/**
 * Evaluate whether a prize-linked product can be shown and purchased.
 */
export function evaluatePrizeAvailability(row) {
  const reasons = [];

  if (row.product_status && row.product_status !== 'active') {
    reasons.push('product_inactive');
  }

  const campaignId = row.campaign_id ?? row.campaignId;
  if (!campaignId) {
    const ok = row.product_status === 'active';
    return {
      purchasable: ok,
      visible: ok,
      lifecycle: 'none',
      reasons,
    };
  }

  if (row.campaign_status === 'inactive') {
    reasons.push('campaign_inactive');
  }

  if (isFuture(row.campaign_start_at ?? row.start_at)) {
    reasons.push('campaign_not_started');
  }

  if (row.pp_is_active === 0 || row.pp_is_active === false) {
    reasons.push('prize_inactive');
  }

  const lifecycle = campaignLifecycle(row);
  if (lifecycle === 'ended') {
    reasons.push('winner_selected');
  } else if (lifecycle === 'ready_to_draw') {
    reasons.push('sold_out');
  }

  const blockedFromSale = reasons.length > 0;
  const visible =
    row.product_status === 'active' &&
    row.campaign_status !== 'inactive' &&
    lifecycle !== 'ended' &&
    row.pp_is_active !== 0 &&
    row.pp_is_active !== false;

  return {
    purchasable: !blockedFromSale,
    visible,
    lifecycle,
    reasons,
  };
}

export function availabilityMessage(reasons) {
  const map = {
    product_inactive: 'This product is not active.',
    campaign_inactive: 'This prize campaign is not active.',
    campaign_not_started: 'This prize campaign has not started yet.',
    prize_inactive: 'This prize is not active.',
    sold_out: 'This campaign is sold out and waiting for the draw.',
    winner_selected: 'A winner has already been selected for this prize.',
    insufficient_stock: 'Not enough T-shirts remaining for this quantity.',
    ticket_limit_reached: 'You have reached the maximum tickets allowed for this campaign.',
  };
  return map[reasons[0]] || 'This prize is not available for purchase.';
}

/**
 * stockQuantity = units taken from warehouse (donated units excluded).
 * shirtCount    = T-shirts that count toward the campaign allocation.
 * ticketCount   = raffle tickets the purchase will issue (includes donation bonus).
 */
export async function validateProductPurchase(
  connection,
  { productId, quantity, stockQuantity = quantity, shirtCount = quantity, ticketCount = quantity, customerId }
) {
  const [rows] = await connection.query(
    `SELECT
       p.id AS product_id,
       p.name AS product_name,
       p.status AS product_status,
       p.campaign_id,
       p.stock_quantity,
       pp.id AS prize_id,
       pp.campaign_id AS pp_campaign_id,
       pp.is_active AS pp_is_active,
       pp.tickets_remaining,
       pp.draw_date,
       c.status AS campaign_status,
       c.start_at AS campaign_start_at,
       c.max_tickets_per_user,
       CASE WHEN ct_win.id IS NOT NULL THEN 1 ELSE 0 END AS has_winner
     FROM products p
     LEFT JOIN product_prizes pp
       ON pp.product_id = p.id AND pp.is_active = 1
     LEFT JOIN campaigns c ON c.id = pp.campaign_id
     LEFT JOIN campaign_tickets ct_win
       ON ct_win.campaign_id = pp.campaign_id
      AND ct_win.is_winner = 1
     WHERE p.id = ?`,
    [productId]
  );

  if (rows.length === 0) {
    return { ok: false, message: 'Product not found', reasons: ['not_found'] };
  }

  const row = rows[0];
  const linkedCampaignId = row.prize_id ? row.pp_campaign_id : null;
  row.campaign_id = linkedCampaignId;

  if (row.product_status !== 'active') {
    return { ok: false, message: 'Product is not available', reasons: ['product_inactive'] };
  }

  if (stockQuantity > 0 && row.stock_quantity < stockQuantity) {
    return { ok: false, message: `Insufficient stock for product: ${row.product_name}`, reasons: ['insufficient_stock'] };
  }

  if (!row.campaign_id) {
    return { ok: true, row };
  }

  const availability = evaluatePrizeAvailability(row);
  if (!availability.purchasable) {
    return {
      ok: false,
      message: availabilityMessage(availability.reasons),
      reasons: availability.reasons,
    };
  }

  if (row.tickets_remaining != null && Number(row.tickets_remaining) < shirtCount) {
    return {
      ok: false,
      message: `Only ${row.tickets_remaining} T-shirt(s) remaining in this campaign.`,
      reasons: ['insufficient_stock'],
    };
  }

  if (customerId && row.max_tickets_per_user) {
    const [ticketCounts] = await connection.query(
      `SELECT COUNT(*) AS ticket_count
       FROM campaign_tickets
       WHERE campaign_id = ? AND customer_id = ?`,
      [linkedCampaignId, customerId]
    );
    const currentTickets = ticketCounts[0]?.ticket_count || 0;
    if (currentTickets + ticketCount > row.max_tickets_per_user) {
      return {
        ok: false,
        message: `Maximum ${row.max_tickets_per_user} tickets allowed per user. You already have ${currentTickets}.`,
        reasons: ['ticket_limit_reached'],
      };
    }
  }

  return { ok: true, row };
}

export const PURCHASABLE_PRODUCT_SQL = `
  p.status = 'active'
  AND pp.is_active = 1
  AND pp.tickets_remaining > 0
  AND NOT EXISTS (
    SELECT 1 FROM campaign_tickets ct
    WHERE ct.campaign_id = pp.campaign_id
      AND ct.is_winner = 1
  )
  AND c.status = 'active'
  AND (c.start_at IS NULL OR c.start_at <= NOW())
`;
