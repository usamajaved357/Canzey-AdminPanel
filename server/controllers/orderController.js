import pool from '../database/connection.js';
import { scrubFinishedOrderOfDeletedCustomer } from './accountDeletionController.js';
import { isDeletedCustomer, DELETED_ACCOUNT_RESPONSE } from '../middleware/auth.js';
import { validateProductPurchase } from '../utils/prizeAvailability.js';
import { splitOrderLine } from '../utils/donation.js';
import { isDonateEnabled } from './settingsController.js';
import { notifyCustomer } from '../services/notificationService.js';
import { adminInputToDb } from '../utils/time.js';

const ORDER_STATUS_COPY = {
  pending: {
    title: 'Order placed',
    body: (n) => `We received ${n}. We'll start getting it ready.`,
  },
  processing: {
    title: 'Order in progress',
    body: (n) => `${n} is being prepared.`,
  },
  shipped: {
    title: 'Order shipped',
    body: (n) => `${n} is on the way.`,
  },
  delivered: {
    title: 'Order delivered',
    body: (n) => `${n} has been delivered.`,
  },
  cancelled: {
    title: 'Order cancelled',
    body: (n) => `${n} was cancelled.`,
  },
};

function notifyOrderStatus(customerId, orderId, orderNumber, status) {
  const copy = ORDER_STATUS_COPY[status] || ORDER_STATUS_COPY.pending;
  const number = orderNumber || `Order #${orderId}`;
  notifyCustomer(customerId, {
    title: copy.title,
    body: copy.body(number),
    type: `order_${status}`,
    route: '/order-details',
    data: {
      type: `order_${status}`,
      route: '/order-details',
      order_id: String(orderId),
      order_number: number,
    },
  }).catch(() => {});
}

/** True when the request carries a customer JWT (not an admin one). */
function isCustomerToken(req) {
  return req.user?.userType === 'customer' || !req.user?.role;
}

/** Customers may only see their own orders; admins may see any. */
function canSeeCustomerOrders(req, customerId) {
  if (!isCustomerToken(req)) return true;
  return Number(req.user.userId) === Number(customerId);
}

function hasShippingAddress(address) {
  if (!address) return false;
  if (typeof address === 'string') return address.trim().length > 0;
  if (typeof address === 'object') return Object.keys(address).length > 0;
  return false;
}

/**
 * Normalise total_units / donated_items (SUM returns strings) and derive deliverable_items.
 */
function withDonationCounts(order) {
  const totalUnits = Number(order.total_units) || 0;
  const donated = Math.min(Number(order.donated_items) || 0, totalUnits);
  return {
    ...order,
    total_units: totalUnits,
    donated_items: donated,
    deliverable_items: totalUnits - donated,
    is_fully_donated: totalUnits > 0 && donated === totalUnits,
  };
}

/**
 * Generate unique order number
 */
function generateOrderNumber() {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `ORD-${timestamp}-${random}`;
}

/**
 * Generate unique ticket number
 */
function generateTicketNumber(campaignId) {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `TKT-${campaignId}-${random}`;
}

/**
 * Safely parse shipping address (handles both string and object)
 */
function parseShippingAddress(address) {
  if (!address) return null;
  
  // If it's already an object, return it
  if (typeof address === 'object') {
    return address;
  }
  
  // If it's a string, try to parse it
  if (typeof address === 'string') {
    try {
      // Only parse if it looks like JSON
      if (address.startsWith('{') || address.startsWith('[')) {
        return JSON.parse(address);
      }
    } catch (e) {
      console.warn('Failed to parse shipping_address:', address);
    }
  }
  
  return null;
}

/**
 * Create new order
 */
export async function createOrder(req, res) {
  const connection = await pool.getConnection();
  
  try {
    await connection.beginTransaction();

    const {
      customer_id: bodyCustomerId,
      items,
      shipping_address,
      payment_method,
      payment_transaction_id,
      payment_status: bodyPaymentStatus = 'pending',
      order_status: bodyOrderStatus = 'pending',
      notes,
    } = req.body;

    // A customer token always orders for itself, and can't set its own order or
    // payment status (there is no payment gateway yet). Admin tokens keep the
    // old behaviour.
    const customerCaller = isCustomerToken(req);
    const customer_id = customerCaller ? req.user.userId : bodyCustomerId;
    const payment_status = customerCaller ? 'pending' : bodyPaymentStatus;
    const order_status = customerCaller ? 'pending' : bodyOrderStatus;

    // Validate required fields
    if (!customer_id || !items || items.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Customer ID and items are required'
      });
    }

    if (customerCaller && await isDeletedCustomer(customer_id)) {
      await connection.rollback();
      return res.status(401).json(DELETED_ACCOUNT_RESPONSE);
    }

    // Validate order_status if provided
    const validOrderStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (order_status && !validOrderStatuses.includes(order_status)) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Invalid order status. Must be: pending, processing, shipped, delivered, or cancelled'
      });
    }

    // Generate order number
    const orderNumber = generateOrderNumber();

    // Fetch product details and calculate total
    let totalAmount = 0;
    const orderItemsData = [];
    let donateEnabled = null;

    for (const item of items) {
      const line = splitOrderLine({
        quantity: item.quantity,
        donatedQuantity: item.donated_quantity,
        donate: item.donate,
      });

      if (!line.ok) {
        await connection.rollback();
        return res.status(400).json({ success: false, message: line.message });
      }

      const [products] = await connection.query(
        `SELECT p.id, p.name, p.price, p.sale_price, p.main_image_url, p.stock_quantity,
                pp.campaign_id AS prize_campaign_id
         FROM products p
         LEFT JOIN product_prizes pp
           ON pp.product_id = p.id AND pp.is_active = 1
         WHERE p.id = ?
         LIMIT 1`,
        [item.product_id]
      );

      if (products.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Product with ID ${item.product_id} not found`
        });
      }

      const product = products[0];

      if (line.donated > 0) {
        if (donateEnabled === null) {
          donateEnabled = await isDonateEnabled(connection);
        }
        if (!donateEnabled) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Donating T-shirts is currently turned off. Please uncheck donation and try again.',
            reasons: ['donation_disabled'],
          });
        }
        if (!product.prize_campaign_id) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `"${product.name}" is not linked to a prize, so it can't be donated for tickets.`,
            reasons: ['donation_not_allowed'],
          });
        }
      }

      const purchaseCheck = await validateProductPurchase(connection, {
        productId: product.id,
        quantity: line.quantity,
        stockQuantity: line.deliverable,
        shirtCount: product.prize_campaign_id ? line.quantity : 0,
        ticketCount: product.prize_campaign_id ? line.tickets : 0,
        customerId: customer_id,
      });

      if (!purchaseCheck.ok) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: purchaseCheck.message,
          reasons: purchaseCheck.reasons,
        });
      }

      const price = product.sale_price || product.price;
      const subtotal = price * line.quantity;
      totalAmount += subtotal;

      orderItemsData.push({
        product_id: product.id,
        campaign_id: product.prize_campaign_id || null,
        product_name: product.name,
        product_image: product.main_image_url,
        quantity: line.quantity,
        donated_quantity: line.donated,
        deliverable_quantity: line.deliverable,
        ticket_count: line.tickets,
        price: price,
        subtotal: subtotal,
        color: item.color || null,
        size: item.size || null
      });
    }

    const deliverableItems = orderItemsData.reduce((sum, i) => sum + i.deliverable_quantity, 0);
    const donatedItems = orderItemsData.reduce((sum, i) => sum + i.donated_quantity, 0);

    if (deliverableItems > 0 && !hasShippingAddress(shipping_address)) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'A shipping address is required for items that will be delivered.',
        reasons: ['shipping_address_required'],
      });
    }

    // Fully donated orders have nothing to deliver.
    const storedShippingAddress = deliverableItems > 0 && shipping_address
      ? JSON.stringify(shipping_address)
      : null;

    const grandTotal = totalAmount;

    // Create order
    const [orderResult] = await connection.query(
      `INSERT INTO orders 
       (order_number, customer_id, total_amount, donation_amount, payment_status, payment_method, 
        payment_transaction_id, order_status, shipping_address, customer_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orderNumber,
        customer_id,
        grandTotal,
        0,
        payment_status,
        payment_method || null,
        payment_transaction_id || null,
        order_status,
        storedShippingAddress,
        notes || null
      ]
    );

    const orderId = orderResult.insertId;

    // Create order items and campaign tickets
    const campaignEntries = [];

    for (const itemData of orderItemsData) {
      // Insert order item
      await connection.query(
        `INSERT INTO order_items 
         (order_id, product_id, campaign_id, product_name, product_image, quantity, donated_quantity, unit_price, total_price, color, size)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          itemData.product_id,
          itemData.campaign_id,
          itemData.product_name,
          itemData.product_image,
          itemData.quantity,
          itemData.donated_quantity,
          itemData.price,
          itemData.subtotal,
          itemData.color,
          itemData.size
        ]
      );

      // Donated units are not taken from stock
      if (itemData.deliverable_quantity > 0) {
        await connection.query(
          `UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?`,
          [itemData.deliverable_quantity, itemData.product_id]
        );
      }

      // Auto-create campaign tickets if product has campaign
      if (itemData.campaign_id) {
        const ticketCount = itemData.ticket_count;

        // Count T-shirts sold against the campaign allocation.
        // Donation bonus tickets are extra and do not consume this cap.
        const shirtsSold = itemData.quantity;
        const [prizeUpdate] = await connection.query(
          `UPDATE product_prizes
           SET tickets_sold = tickets_sold + ?
           WHERE product_id = ? AND campaign_id = ? AND is_active = 1
           AND tickets_remaining >= ?`,
          [shirtsSold, itemData.product_id, itemData.campaign_id, shirtsSold]
        );

        if (prizeUpdate.affectedRows === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: 'Prize tickets are no longer available for this product.',
          });
        }

        // 2. Get campaign details to generate tickets
        const [campaigns] = await connection.query(
          `SELECT id, title FROM campaigns WHERE id = ?`,
          [itemData.campaign_id]
        );

        if (campaigns.length > 0) {
          const campaign = campaigns[0];

          // 1 ticket per delivered unit, 2 per donated unit
          const normalTickets = itemData.deliverable_quantity;
          for (let i = 0; i < ticketCount; i++) {
            const ticketNumber = generateTicketNumber(itemData.campaign_id);

            await connection.query(
              `INSERT INTO campaign_tickets 
               (campaign_id, customer_id, order_id, product_id, source, ticket_number, 
                quantity, total_price, credits_earned)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                itemData.campaign_id,
                customer_id,
                orderId,
                itemData.product_id,
                // Tickets for delivered shirts come first, then the donated shirts' tickets.
                i >= normalTickets ? 'donation' : 'purchase',
                ticketNumber,
                1,
                itemData.price,
                0 // Credits can be calculated based on your logic
              ]
            );

            campaignEntries.push({
              ticket_number: ticketNumber,
              campaign_id: itemData.campaign_id,
              campaign_title: campaign.title,
              product_name: itemData.product_name,
              source: 'purchase',
              from_donated_item: i >= normalTickets
            });
          }
        }
      }
    }

    await connection.commit();

    // Fetch complete order details
    const [orders] = await connection.query(
      `SELECT * FROM orders WHERE id = ?`,
      [orderId]
    );

    const [orderItems] = await connection.query(
      `SELECT * FROM order_items WHERE order_id = ?`,
      [orderId]
    );

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      order: {
        ...orders[0],
        shipping_address: parseShippingAddress(orders[0].shipping_address),
        items: orderItems,
        campaign_entries: campaignEntries,
        deliverable_items: deliverableItems,
        donated_items: donatedItems,
        donation_summary: {
          deliverable_items: deliverableItems,
          donated_items: donatedItems,
          total_tickets: campaignEntries.length,
        },
      }
    });

    notifyOrderStatus(
      customer_id,
      orderId,
      orders[0]?.order_number || orderNumber,
      orders[0]?.order_status || 'pending'
    );

  } catch (error) {
    await connection.rollback();
    console.error('❌ Error creating order:', error);
    console.error('❌ Error message:', error.message);
    console.error('❌ Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error while creating order',
      error: error.message
    });
  } finally {
    connection.release();
  }
}

/**
 * Get customer orders
 */
export async function getCustomerOrders(req, res) {
  try {
    const { customerId } = req.params;
    const { status, page = 1, limit = 20 } = req.query;

    if (!canSeeCustomerOrders(req, customerId)) {
      return res.status(403).json({
        success: false,
        message: 'You can only view your own orders'
      });
    }

    const offset = (page - 1) * limit;

    let query = `
      SELECT 
        o.*,
        COUNT(oi.id) as items_count,
        COALESCE(SUM(oi.quantity), 0) as total_units,
        COALESCE(SUM(oi.donated_quantity), 0) as donated_items
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.customer_id = ?
    `;
    const params = [customerId];

    if (status) {
      query += ` AND o.order_status = ?`;
      params.push(status);
    }

    query += ` GROUP BY o.id ORDER BY o.created_at DESC LIMIT ? OFFSET ?`;
    params.push(parseInt(limit));
    params.push(offset);

    const [orders] = await pool.execute(query, params);

    const orderIds = orders.map(o => o.id);
    const itemsByOrder = new Map();
    const ticketsByOrder = new Map();

    if (orderIds.length > 0) {
      const [itemRows] = await pool.query(
        `SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id`,
        [orderIds]
      );
      for (const item of itemRows) {
        const quantity = Number(item.quantity) || 0;
        const donated = Math.min(Number(item.donated_quantity) || 0, quantity);
        const list = itemsByOrder.get(item.order_id) || [];
        list.push({ ...item, donated_quantity: donated, deliverable_quantity: quantity - donated });
        itemsByOrder.set(item.order_id, list);
      }

      const [ticketRows] = await pool.query(
        `SELECT ct.order_id, ct.ticket_number, ct.campaign_id, ct.status, ct.source,
                c.title AS campaign_title
         FROM campaign_tickets ct
         LEFT JOIN campaigns c ON ct.campaign_id = c.id
         WHERE ct.order_id IN (?)
         ORDER BY ct.id`,
        [orderIds]
      );
      for (const ticket of ticketRows) {
        const list = ticketsByOrder.get(ticket.order_id) || [];
        list.push(ticket);
        ticketsByOrder.set(ticket.order_id, list);
      }
    }

    const ordersWithParsedAddress = orders.map(({ admin_notes, ...order }) => withDonationCounts({
      ...order,
      ...(!isCustomerToken(req) && { admin_notes }),
      shipping_address: parseShippingAddress(order.shipping_address),
      items: itemsByOrder.get(order.id) || [],
      campaign_entries: ticketsByOrder.get(order.id) || [],
    }));

    res.json({
      success: true,
      orders: ordersWithParsedAddress,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Error fetching customer orders:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}

/**
 * Get order details by ID
 */
export async function getOrderById(req, res) {
  try {
    const { orderId } = req.params;

    const [orders] = await pool.query(
      `SELECT o.*, c.first_name, c.last_name, c.email, c.phone_number AS customer_phone
       FROM orders o 
       JOIN customers c ON o.customer_id = c.id 
       WHERE o.id = ?`,
      [orderId]
    );

    // Someone else's order looks exactly like a missing one.
    if (orders.length === 0 || !canSeeCustomerOrders(req, orders[0].customer_id)) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    const order = orders[0];
    // Admin notes are private to the team.
    if (isCustomerToken(req)) delete order.admin_notes;

    // Admin only: how many orders this customer has, and which one this is.
    if (!isCustomerToken(req)) {
      const [[counts]] = await pool.query(
        `SELECT COUNT(*) AS total, SUM(id <= ?) AS position FROM orders WHERE customer_id = ?`,
        [order.id, order.customer_id]
      );
      order.customer_order_count = Number(counts.total) || 1;
      order.customer_order_number = Number(counts.position) || 1;
    }

    // Get order items
    const [orderItems] = await pool.execute(
      `SELECT 
        oi.*,
        c.title as campaign_title,
        COALESCE(NULLIF(oi.product_image, ''), p.main_image_url) AS image,
        (SELECT pc.color_name FROM product_colors pc
          WHERE pc.product_id = oi.product_id AND (pc.color_code = oi.color OR pc.color_name = oi.color)
          LIMIT 1) AS color_name,
        (SELECT pc.color_code FROM product_colors pc
          WHERE pc.product_id = oi.product_id AND (pc.color_code = oi.color OR pc.color_name = oi.color)
          LIMIT 1) AS color_hex
      FROM order_items oi
      LEFT JOIN campaigns c ON oi.campaign_id = c.id
      LEFT JOIN products p ON p.id = oi.product_id
      WHERE oi.order_id = ?
      ORDER BY oi.id`,
      [orderId]
    );

    // Get campaign entries (tickets)
    const [campaignEntries] = await pool.execute(
      `SELECT
        ct.id,
        ct.ticket_number,
        ct.campaign_id,
        ct.product_id,
        ct.status,
        ct.source,
        ct.is_winner,
        ct.created_at,
        c.title as campaign_title
      FROM campaign_tickets ct
      LEFT JOIN campaigns c ON ct.campaign_id = c.id
      WHERE ct.order_id = ?
      ORDER BY ct.id`,
      [orderId]
    );

    const items = orderItems.map(item => {
      const quantity = Number(item.quantity) || 0;
      const donated = Math.min(Number(item.donated_quantity) || 0, quantity);
      // Readable colour for the admin: product_colors name, else the raw value; hex kept for a swatch.
      const isHex = /^#?[0-9a-f]{6}$/i.test(String(item.color || ''));
      return {
        ...item,
        image: item.image || null,
        color_name: item.color_name || (item.color && !isHex ? item.color : null),
        color_hex: item.color_hex || (isHex ? (String(item.color).startsWith('#') ? item.color : `#${item.color}`) : null),
        donated_quantity: donated,
        deliverable_quantity: quantity - donated,
      };
    });

    res.json({
      success: true,
      order: withDonationCounts({
        ...order,
        shipping_address: parseShippingAddress(order.shipping_address),
        items,
        total_units: items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
        donated_items: items.reduce((sum, i) => sum + i.donated_quantity, 0),
        campaign_entries: campaignEntries
      })
    });

  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}

/**
 * Get all orders (Admin)
 */
export async function getAllOrders(req, res) {
  try {
    const { status, customer_id, start_date, end_date, include_items, search } = req.query;
    const pageNum = Math.max(1, parseInt(req.query.page, 10) || 1);
    const isExportRequest = include_items === 'true';
    const maxLimit = isExportRequest ? 5000 : 200;
    const limitNum = Math.min(maxLimit, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let query = '';
    const isExport = include_items === 'true';

    if (isExport) {
      query = `
        SELECT 
          o.*,
          COALESCE(c.first_name, '') as first_name,
          COALESCE(c.last_name, '') as last_name,
          COALESCE(c.email, '') as email,
          COALESCE(c.phone_number, '') as phone_number,
          oi.product_name,
          oi.quantity as item_quantity,
          COALESCE(oi.donated_quantity, 0) as item_donated_quantity,
          oi.unit_price as item_price,
          oi.total_price as item_total,
          oi.color as item_color,
          oi.size as item_size
        FROM orders o
        LEFT JOIN customers c ON o.customer_id = c.id
        LEFT JOIN order_items oi ON o.id = oi.order_id
        WHERE 1=1
      `;
    } else {
      query = `
        SELECT 
          o.*,
          COALESCE(c.first_name, '') as first_name,
          COALESCE(c.last_name, '') as last_name,
          COALESCE(c.email, '') as email,
          COALESCE(c.phone_number, '') as phone_number,
          (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) as items_count,
          (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) as total_units,
          (SELECT COALESCE(SUM(donated_quantity), 0) FROM order_items WHERE order_id = o.id) as donated_items,
          (SELECT product_name FROM order_items WHERE order_id = o.id ORDER BY id LIMIT 1) as first_item,
          (SELECT COALESCE(NULLIF(oi.product_image, ''), p.main_image_url)
             FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
            WHERE oi.order_id = o.id ORDER BY oi.id LIMIT 1) as first_image
        FROM orders o
        LEFT JOIN customers c ON o.customer_id = c.id
        WHERE 1=1
      `;
    }
    // Shared filters for the page, the total count and the stats.
    // Dates are Iraq calendar days (YYYY-MM-DD); the DB stores UTC.
    // The status filter is added last: the stats (tab counts) ignore it, so every
    // tab keeps its count whichever tab is open.
    let where = '';
    const params = [];

    if (customer_id) {
      where += ` AND o.customer_id = ?`;
      params.push(customer_id);
    }

    const startUtc = start_date ? adminInputToDb(String(start_date).slice(0, 10)) : null;
    if (startUtc) {
      where += ` AND o.created_at >= ?`;
      params.push(startUtc);
    }

    const endUtc = end_date ? adminInputToDb(`${String(end_date).slice(0, 10)} 23:59:59`) : null;
    if (endUtc) {
      where += ` AND o.created_at <= ?`;
      params.push(endUtc);
    }

    const term = String(search || '').trim();
    if (term) {
      const like = `%${term}%`;
      // Also matches the T-shirt in the order (Products and Prizes link here by T-shirt name)
      where += ` AND (o.order_number LIKE ? OR CAST(o.id AS CHAR) = ? OR c.email LIKE ?
                 OR CONCAT(COALESCE(c.first_name, ''), ' ', COALESCE(c.last_name, '')) LIKE ?
                 OR EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id
                            AND (si.product_name LIKE ? OR si.product_sku LIKE ?)))`;
      params.push(like, term, like, like, like, like);
    }

    const baseWhere = where;
    const baseParams = [...params];
    if (status) {
      where += ` AND o.order_status = ?`;
      params.push(status);
    }

    query += where + ` ORDER BY o.created_at DESC LIMIT ? OFFSET ?`;

    const [orders] = await pool.query(query, [...params, limitNum, offset]);

    let total = null;
    let stats = null;
    if (!isExport) {
      const [[summary]] = await pool.query(
        `SELECT COUNT(*) AS total_orders,
                COUNT(DISTINCT o.customer_id) AS total_customers,
                COALESCE(SUM(CASE WHEN o.payment_status = 'paid' THEN o.total_amount ELSE 0 END), 0) AS paid_revenue,
                COALESCE(SUM(o.total_amount), 0) AS order_value,
                SUM(o.order_status = 'pending') AS pending_orders,
                SUM(o.order_status = 'processing') AS processing_orders,
                SUM(o.order_status = 'shipped') AS shipped_orders,
                SUM(o.order_status = 'delivered') AS delivered_orders,
                SUM(o.order_status = 'cancelled') AS cancelled_orders
         FROM orders o
         LEFT JOIN customers c ON o.customer_id = c.id
         WHERE 1=1 ${baseWhere}`,
        baseParams
      );
      stats = Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, Number(v) || 0]));
      total = status ? (stats[`${status}_orders`] ?? 0) : stats.total_orders;
    }

    // What to pack: every line of the orders on this page, with photo, size and colour.
    const linesByOrder = new Map();
    if (!isExport && orders.length > 0) {
      const ids = orders.map(o => o.id);
      const [lines] = await pool.query(
        `SELECT oi.order_id, oi.id, oi.product_id, oi.product_name, oi.product_sku,
                COALESCE(NULLIF(oi.product_image, ''), p.main_image_url) AS image,
                oi.size, oi.color, oi.quantity, oi.donated_quantity,
                (SELECT pc.color_name FROM product_colors pc
                  WHERE pc.product_id = oi.product_id AND (pc.color_code = oi.color OR pc.color_name = oi.color)
                  LIMIT 1) AS color_name,
                (SELECT pc.color_code FROM product_colors pc
                  WHERE pc.product_id = oi.product_id AND (pc.color_code = oi.color OR pc.color_name = oi.color)
                  LIMIT 1) AS color_code
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id IN (?)
         ORDER BY oi.order_id, oi.id`,
        [ids]
      );
      for (const l of lines) {
        const qty = Number(l.quantity) || 0;
        const donated = Math.min(qty, Number(l.donated_quantity) || 0);
        const isHex = /^#?[0-9a-f]{6}$/i.test(String(l.color || ''));
        const list = linesByOrder.get(l.order_id) || [];
        list.push({
          id: l.id,
          product_id: l.product_id,
          name: l.product_name,
          sku: l.product_sku || null,
          image: l.image || null,
          size: l.size || null,
          color: l.color_name || (l.color && !isHex ? l.color : null),
          color_code: l.color_code || (isHex ? (String(l.color).startsWith('#') ? l.color : `#${l.color}`) : null),
          quantity: qty,
          donated,
          to_ship: qty - donated,
        });
        linesByOrder.set(l.order_id, list);
      }
    }

    // Parse shipping_address JSON
    const ordersWithParsedAddress = orders.map(order => {
      const parsed = { ...order, shipping_address: parseShippingAddress(order.shipping_address) };
      if (isExport) return parsed;
      return { ...withDonationCounts(parsed), lines: linesByOrder.get(order.id) || [] };
    });

    res.json({
      success: true,
      orders: ordersWithParsedAddress,
      pagination: {
        page: pageNum,
        limit: limitNum,
        ...(total !== null && { total, pages: Math.max(1, Math.ceil(total / limitNum)) }),
      },
      ...(stats && { stats }),
    });

  } catch (error) {
    console.error('Error fetching orders:', error);
    console.error('Error details:', error.message);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Server error',
      error: error.message
    });
  }
}

/**
 * Update order status (Admin)
 */
export async function updateOrderStatus(req, res) {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'processing', 'shipped', 'delivered', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order status'
      });
    }

    const [existing] = await pool.execute(
      `SELECT id, customer_id, order_number, order_status FROM orders WHERE id = ?`,
      [orderId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    const [result] = await pool.execute(
      `UPDATE orders SET order_status = ? WHERE id = ?`,
      [status, orderId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    await scrubFinishedOrderOfDeletedCustomer(orderId, status);

    res.json({
      success: true,
      message: 'Order status updated successfully'
    });

    if (existing[0].order_status !== status) {
      notifyOrderStatus(
        existing[0].customer_id,
        existing[0].id,
        existing[0].order_number,
        status
      );
    }

  } catch (error) {
    console.error('Error updating order status:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}

/**
 * Save the private admin notes on an order (Admin). Customers never see them.
 */
export async function updateAdminNotes(req, res) {
  try {
    const { orderId } = req.params;
    const notes = req.body?.admin_notes;
    if (notes !== null && notes !== undefined && typeof notes !== 'string') {
      return res.status(400).json({ success: false, message: 'admin_notes must be text' });
    }
    const value = notes && notes.trim() ? notes.slice(0, 5000) : null;

    const [result] = await pool.execute(
      `UPDATE orders SET admin_notes = ? WHERE id = ?`,
      [value, orderId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    res.json({ success: true, message: 'Notes saved', admin_notes: value });
  } catch (error) {
    console.error('Error saving admin notes:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
}

/**
 * Update payment status (Admin)
 */
export async function updatePaymentStatus(req, res) {
  try {
    const { orderId } = req.params;
    const { payment_status } = req.body;

    const validStatuses = ['pending', 'paid', 'failed', 'refunded'];
    if (!validStatuses.includes(payment_status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid payment status'
      });
    }

    const [result] = await pool.execute(
      `UPDATE orders SET payment_status = ? WHERE id = ?`,
      [payment_status, orderId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    res.json({
      success: true,
      message: 'Payment status updated successfully'
    });

  } catch (error) {
    console.error('Error updating payment status:', error);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
}
