import pool from '../database/connection.js';
import { notifyCustomer, notifyManyCustomers } from '../services/notificationService.js';

/**
 * Get all campaign tickets (Admin only)
 */
export async function getAllTickets(req, res) {
  try {
    const { status, campaign_id, customer_id, page = 1, limit = 100 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    let query = `
      SELECT 
        ct.*,
        c.title as campaign_title,
        CONCAT(cust.first_name, ' ', cust.last_name) as customer_name,
        cust.email as customer_email,
        o.order_number
      FROM campaign_tickets ct
      LEFT JOIN campaigns c ON ct.campaign_id = c.id
      LEFT JOIN customers cust ON ct.customer_id = cust.id
      LEFT JOIN orders o ON ct.order_id = o.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      query += ` AND ct.status = ?`;
      params.push(status);
    }

    if (campaign_id) {
      query += ` AND ct.campaign_id = ?`;
      params.push(campaign_id);
    }

    if (customer_id) {
      query += ` AND ct.customer_id = ?`;
      params.push(customer_id);
    }

    query += ` ORDER BY ct.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit));
    params.push(offset);

    const [tickets] = await pool.query(query, params);

    res.json({
      success: true,
      tickets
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
