import pool from '../database/connection.js';

/**
 * Get Dashboard Stats (Admin Only)
 */
export async function getDashboardStats(req, res) {
  try {
    // 1. Total Revenue (from paid orders)
    const [revenueRes] = await pool.query(
      `SELECT SUM(total_amount) as total_revenue FROM orders WHERE payment_status = 'paid'`
    );
    const totalRevenue = revenueRes[0].total_revenue || 0;

    // 2. Total Orders
    const [ordersRes] = await pool.query(
      `SELECT COUNT(*) as total_orders FROM orders`
    );
    const totalOrders = ordersRes[0].total_orders || 0;

    // 3. Total Customers
    const [customersRes] = await pool.query(
      `SELECT COUNT(*) as total_customers FROM customers`
    );
    const totalCustomers = customersRes[0].total_customers || 0;

    // 4. Active Orders (Pending or Processing)
    const [activeOrdersRes] = await pool.query(
      `SELECT COUNT(*) as active_orders FROM orders WHERE order_status IN ('pending', 'processing')`
    );
    const activeOrders = activeOrdersRes[0].active_orders || 0;

    // 5. Recent Orders (Last 5)
    const [recentOrders] = await pool.query(
      `SELECT o.*, 
              CONCAT(c.first_name, ' ', c.last_name) as customer_name,
              c.email as customer_email,
              (SELECT product_name FROM order_items WHERE order_id = o.id ORDER BY id LIMIT 1) as first_item,
              (SELECT COALESCE(NULLIF(oi.product_image, ''), p.main_image_url) FROM order_items oi
                 LEFT JOIN products p ON p.id = oi.product_id
                 WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) as first_image,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as units,
              (SELECT COALESCE(SUM(donated_quantity), 0) FROM order_items WHERE order_id = o.id) as donated,
              (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as items_count
       FROM orders o 
       JOIN customers c ON o.customer_id = c.id 
       ORDER BY o.created_at DESC 
       LIMIT 5`
    );

    // 6. Orders by status
    const [statusRows] = await pool.query(
      `SELECT order_status AS status, COUNT(*) AS n FROM orders GROUP BY order_status`
    );
    const statusCounts = { pending: 0, processing: 0, shipped: 0, delivered: 0, cancelled: 0 };
    for (const r of statusRows) statusCounts[r.status] = Number(r.n) || 0;

    // 7. Last 30 Iraq calendar days: orders, paid revenue, tickets and new customers per day
    const [dailyRows] = await pool.query(
      `SELECT DATE(DATE_ADD(created_at, INTERVAL 3 HOUR)) AS day,
              COUNT(*) AS orders,
              COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) AS revenue
       FROM orders
       WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 31 DAY)
       GROUP BY day`
    );
    const [ticketDayRows] = await pool.query(
      `SELECT DATE(DATE_ADD(created_at, INTERVAL 3 HOUR)) AS day, COUNT(*) AS tickets
       FROM campaign_tickets
       WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 31 DAY)
       GROUP BY day`
    );
    const [customerDayRows] = await pool.query(
      `SELECT DATE(DATE_ADD(created_at, INTERVAL 3 HOUR)) AS day, COUNT(*) AS customers
       FROM customers
       WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 31 DAY)
       GROUP BY day`
    );
    const dayKey = (d) => (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10);
    const ticketsByDay = new Map(ticketDayRows.map(r => [dayKey(r.day), Number(r.tickets) || 0]));
    const customersByDay = new Map(customerDayRows.map(r => [dayKey(r.day), Number(r.customers) || 0]));
    const byDay = new Map(dailyRows.map(r => [
      (r.day instanceof Date ? r.day.toISOString() : String(r.day)).slice(0, 10),
      { orders: Number(r.orders) || 0, revenue: Number(r.revenue) || 0 },
    ]));
    const iraqToday = new Date(Date.now() + 3 * 3600 * 1000);
    const daily = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(iraqToday.getTime() - i * 86400000).toISOString().slice(0, 10);
      daily.push({ date: d, ...(byDay.get(d) || { orders: 0, revenue: 0 }), tickets: ticketsByDay.get(d) || 0, customers: customersByDay.get(d) || 0 });
    }

    // 8. Tickets issued
    const [[ticketRow]] = await pool.query(
      `SELECT COUNT(*) AS total, COALESCE(SUM(source = 'donation'), 0) AS donation FROM campaign_tickets`
    );

    // 9. Prizes that are selling now (allocation progress)
    const [livePrizes] = await pool.query(
      `SELECT c.id AS campaign_id, c.title, p.name AS product_name, c.image_url AS prize_image, p.main_image_url AS product_image,
              pp.tickets_required AS allocated, pp.tickets_sold AS sold, pp.tickets_remaining AS remaining, pp.draw_date
       FROM product_prizes pp
       JOIN campaigns c ON c.id = pp.campaign_id
       JOIN products p ON p.id = pp.product_id
       WHERE pp.is_active = 1 AND c.status = 'active'
         AND NOT EXISTS (SELECT 1 FROM campaign_tickets w WHERE w.campaign_id = c.id AND w.is_winner = 1)
       ORDER BY (pp.tickets_sold / GREATEST(pp.tickets_required, 1)) DESC
       LIMIT 5`
    );

    // 10. Things that need an admin today
    const [[shipRow]] = await pool.query(
      `SELECT COUNT(*) AS n FROM orders o
       WHERE o.order_status IN ('pending', 'processing') AND o.shipping_track_id IS NULL
         AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.quantity > COALESCE(oi.donated_quantity, 0))`
    );
    const [[unpaidRow]] = await pool.query(
      `SELECT COUNT(*) AS n FROM orders WHERE payment_status = 'pending' AND order_status <> 'cancelled'`
    );
    const [readyToDraw] = await pool.query(
      `SELECT c.id AS campaign_id, c.title, pp.draw_date
       FROM product_prizes pp
       JOIN campaigns c ON c.id = pp.campaign_id
       WHERE pp.is_active = 1 AND pp.tickets_remaining <= 0
         AND NOT EXISTS (SELECT 1 FROM campaign_tickets w WHERE w.campaign_id = c.id AND w.is_winner = 1)
       ORDER BY pp.draw_date IS NULL, pp.draw_date
       LIMIT 3`
    );
    const [lowStock] = await pool.query(
      `SELECT id, name, stock_quantity AS stock FROM products
       WHERE status = 'active' AND stock_quantity <= 5
       ORDER BY stock_quantity ASC LIMIT 3`
    );

    // 11. The 30 days before, for "up / down on the 30 days before"
    const PREV = `created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 60 DAY) AND created_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)`;
    const [[prevOrders]] = await pool.query(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END), 0) AS revenue
       FROM orders WHERE ${PREV}`
    );
    const [[prevTickets]] = await pool.query(`SELECT COUNT(*) AS n FROM campaign_tickets WHERE ${PREV}`);
    const [[prevCustomers]] = await pool.query(`SELECT COUNT(*) AS n FROM customers WHERE ${PREV}`);

    // 12. Prize and order health (Iraq month)
    const MONTH_START = `DATE_SUB(DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 3 HOUR), '%Y-%m-01'), INTERVAL 3 HOUR)`;
    const [[health]] = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM orders WHERE payment_status = 'paid') AS paidOrders,
         (SELECT COUNT(*) FROM orders WHERE order_status = 'shipped') AS inTransit,
         (SELECT COUNT(*) FROM orders WHERE order_status = 'delivered') AS delivered,
         (SELECT COUNT(*) FROM orders WHERE order_status = 'cancelled' AND updated_at >= ${MONTH_START}) AS cancelledThisMonth,
         (SELECT COALESCE(SUM(donated_quantity), 0) FROM order_items) AS donatedShirts,
         (SELECT COUNT(*) FROM product_prizes pp JOIN campaigns c ON c.id = pp.campaign_id
            WHERE pp.is_active = 1 AND c.status = 'active' AND pp.tickets_remaining > 0) AS prizesSelling,
         (SELECT COUNT(*) FROM product_prizes pp
            WHERE pp.is_active = 1 AND pp.tickets_remaining <= 0
              AND NOT EXISTS (SELECT 1 FROM campaign_tickets w WHERE w.campaign_id = pp.campaign_id AND w.is_winner = 1)) AS prizesReady,
         (SELECT COUNT(*) FROM campaign_tickets WHERE is_winner = 1 AND won_at >= ${MONTH_START}) AS drawnThisMonth`
    );

    res.json({
      success: true,
      previous: {
        orders: Number(prevOrders?.orders) || 0,
        revenue: Number(prevOrders?.revenue) || 0,
        tickets: Number(prevTickets?.n) || 0,
        customers: Number(prevCustomers?.n) || 0,
      },
      health: Object.fromEntries(Object.entries(health || {}).map(([k, v]) => [k, Number(v) || 0])),
      needs: {
        toShip: Number(shipRow?.n) || 0,
        unpaid: Number(unpaidRow?.n) || 0,
        readyToDraw,
        lowStock: lowStock.map(p => ({ ...p, stock: Number(p.stock) || 0 })),
      },
      stats: {
        totalRevenue,
        totalOrders,
        totalCustomers,
        activeOrders,
        ticketsIssued: Number(ticketRow?.total) || 0,
        donationTickets: Number(ticketRow?.donation) || 0,
      },
      statusCounts,
      daily,
      livePrizes: livePrizes.map(p => ({
        ...p,
        allocated: Number(p.allocated) || 0,
        sold: Number(p.sold) || 0,
        remaining: Number(p.remaining) || 0,
      })),
      recentOrders
    });

  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}
