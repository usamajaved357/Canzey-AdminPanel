import pool from '../database/connection.js';
import { notifyCustomer, notifyManyCustomers } from '../services/notificationService.js';

/**
 * Get all campaign tickets (Admin only)
 */
export async function getAllTickets(req, res) {
  try {
    const { status, campaign_id, customer_id, search, source } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 100));
    const offset = (page - 1) * limit;
    const SORTS = {
      newest: 'ct.created_at DESC, ct.id DESC',
      oldest: 'ct.created_at ASC, ct.id ASC',
      prize: 'c.title ASC, ct.created_at DESC, ct.id DESC',
      customer: 'customer_name ASC, ct.created_at DESC, ct.id DESC',
    };
    const orderBy = SORTS[req.query.sort] || SORTS.newest;

    const from = `
      FROM campaign_tickets ct
      LEFT JOIN campaigns c ON ct.campaign_id = c.id
      LEFT JOIN customers cust ON ct.customer_id = cust.id
      LEFT JOIN orders o ON ct.order_id = o.id
      LEFT JOIN products p ON ct.product_id = p.id`;
    let where = ' WHERE 1=1';
    const params = [];

    // status=winners is the "Winners" tab; any other value is a ticket status.
    if (status === 'winners') {
      where += ' AND ct.is_winner = 1';
    } else if (status) {
      // "active" is the "In the draw" tab: the winning ticket stays active but belongs under Winners.
      where += status === 'active' ? ' AND ct.status = ? AND ct.is_winner = 0' : ' AND ct.status = ?';
      params.push(status);
    }

    if (source) {
      where += ' AND ct.source = ?';
      params.push(source);
    }

    if (campaign_id) {
      where += ' AND ct.campaign_id = ?';
      params.push(campaign_id);
    }

    if (customer_id) {
      where += ' AND ct.customer_id = ?';
      params.push(customer_id);
    }

    const q = String(search || '').trim();
    if (q) {
      const like = `%${q}%`;
      where += ` AND (ct.ticket_number LIKE ? OR o.order_number LIKE ? OR c.title LIKE ? OR p.name LIKE ?
                 OR CONCAT(COALESCE(cust.first_name, ''), ' ', COALESCE(cust.last_name, '')) LIKE ?
                 OR cust.email LIKE ? OR cust.phone_number LIKE ?)`;
      params.push(like, like, like, like, like, like, like);
    }

    const [tickets] = await pool.query(
      `SELECT
        ct.*,
        c.title as campaign_title,
        c.image_url as campaign_image,
        TRIM(CONCAT(COALESCE(cust.first_name, ''), ' ', COALESCE(cust.last_name, ''))) as customer_name,
        cust.email as customer_email,
        cust.phone_number as customer_phone,
        o.order_number,
        o.order_status,
        o.payment_status,
        p.name as product_name,
        p.main_image_url as product_image,
        (SELECT w.ticket_number FROM campaign_tickets w
          WHERE w.campaign_id = ct.campaign_id AND w.is_winner = 1 LIMIT 1) as campaign_winner_ticket
      ${from}${where}
      ORDER BY ${orderBy} LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${from}${where}`, params);

    // Totals over every ticket (not just this page) for the header and tab counts.
    const [[stats]] = await pool.query(`
      SELECT COUNT(*) AS total,
             COALESCE(SUM(status = 'active' AND is_winner = 0), 0) AS active,
             COALESCE(SUM(status = 'expired'), 0) AS expired,
             COALESCE(SUM(is_winner = 1), 0) AS winners,
             COALESCE(SUM(source = 'donation'), 0) AS donated,
             COUNT(DISTINCT customer_id) AS customers,
             COUNT(DISTINCT campaign_id) AS campaigns
      FROM campaign_tickets`);

    // Prizes that have tickets, for the prize filter.
    const [prizes] = await pool.query(`
      SELECT ct.campaign_id AS id, c.title, COUNT(*) AS tickets
      FROM campaign_tickets ct
      LEFT JOIN campaigns c ON c.id = ct.campaign_id
      WHERE ct.campaign_id IS NOT NULL
      GROUP BY ct.campaign_id, c.title
      ORDER BY MAX(ct.created_at) DESC`);

    res.json({
      success: true,
      tickets,
      pagination: { page, limit, total: Number(total), pages: Math.max(1, Math.ceil(Number(total) / limit)) },
      stats: {
        total: Number(stats.total),
        active: Number(stats.active),
        expired: Number(stats.expired),
        winners: Number(stats.winners),
        donated: Number(stats.donated),
        customers: Number(stats.customers),
        campaigns: Number(stats.campaigns),
      },
      prizes: prizes.map(p => ({ id: p.id, title: p.title || `Prize #${p.id}`, tickets: Number(p.tickets) })),
    });

  } catch (error) {
    console.error('Error fetching tickets:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}

/**
 * Mark a ticket as winner (Admin only)
 */
export async function markTicketAsWinner(req, res) {
  try {
    const { id } = req.params;
    const { is_winner } = req.body;

    const [tickets] = await pool.execute(
      `SELECT id, product_id, campaign_id FROM campaign_tickets WHERE id = ?`,
      [id]
    );

    if (tickets.length === 0) {
      return res.status(404).json({ success: false, message: 'Ticket not found' });
    }

    const ticket = tickets[0];

    if (is_winner && ticket.campaign_id) {
      const [existingWinners] = await pool.execute(
        `SELECT id FROM campaign_tickets
         WHERE campaign_id = ? AND is_winner = 1 AND id != ?`,
        [ticket.campaign_id, id]
      );

      if (existingWinners.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'A winner has already been selected for this campaign.',
        });
      }
    }

    // The draw decides every ticket of the campaign: the winner stays active,
    // the others become 'expired' (didn't win). Removing the winner reopens them.
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        `UPDATE campaign_tickets
         SET is_winner = ?, won_at = ?
         WHERE id = ?`,
        [is_winner ? 1 : 0, is_winner ? new Date() : null, id]
      );
      if (ticket.campaign_id) {
        if (is_winner) {
          await connection.execute(
            `UPDATE campaign_tickets SET status = 'expired'
             WHERE campaign_id = ? AND id != ? AND is_winner = 0 AND status = 'active'`,
            [ticket.campaign_id, id]
          );
        } else {
          await connection.execute(
            `UPDATE campaign_tickets SET status = 'active'
             WHERE campaign_id = ? AND is_winner = 0 AND status = 'expired'`,
            [ticket.campaign_id]
          );
        }
      }
      await connection.commit();
    } catch (txError) {
      await connection.rollback();
      throw txError;
    } finally {
      connection.release();
    }

    res.json({
      success: true,
      message: is_winner ? 'Ticket marked as winner' : 'Winner status removed'
    });

    if (is_winner) {
      try {
        const [details] = await pool.execute(
          `SELECT ct.id, ct.customer_id, ct.campaign_id, ct.ticket_number,
                  c.title as campaign_title
           FROM campaign_tickets ct
           LEFT JOIN campaigns c ON c.id = ct.campaign_id
           WHERE ct.id = ?`,
          [id]
        );
        const winner = details[0];
        if (winner?.customer_id) {
          const campaignTitle = winner.campaign_title || 'the draw';
          notifyCustomer(winner.customer_id, {
            title: 'You won!',
            body: `Ticket ${winner.ticket_number} won ${campaignTitle}.`,
            type: 'winner',
            route: '/tickets',
            data: {
              type: 'winner',
              route: '/tickets',
              ticket_id: String(winner.id),
              ticket_number: winner.ticket_number || '',
              campaign_id: winner.campaign_id ? String(winner.campaign_id) : '',
            },
          }).catch(() => {});

          if (winner.campaign_id) {
            const [others] = await pool.execute(
              `SELECT DISTINCT customer_id
               FROM campaign_tickets
               WHERE campaign_id = ? AND customer_id != ?`,
              [winner.campaign_id, winner.customer_id]
            );
            notifyManyCustomers(
              others.map((row) => row.customer_id),
              {
                title: 'Draw complete',
                body: `See the winner of ${campaignTitle}.`,
                type: 'draw_complete',
                route: '/draws-past',
                data: {
                  type: 'draw_complete',
                  route: '/draws-past',
                  campaign_id: String(winner.campaign_id),
                },
              }
            ).catch(() => {});
          }
        }
      } catch (notifyError) {
        console.error('❌ [WINNER] notify:', notifyError.message);
      }
    }

  } catch (error) {
    console.error('Error marking ticket as winner:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}
