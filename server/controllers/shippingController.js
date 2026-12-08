import { zmcCargoService, resolveZmcEnvironment } from '../services/zmcCargoService.js';
import { getZmcMode } from './settingsController.js';
import db from '../database/connection.js';
import { notifyCustomer } from '../services/notificationService.js';

async function notifyOrderShipped(whereSql, params) {
  try {
    const [orders] = await db.execute(
      `SELECT id, customer_id, order_number FROM orders WHERE ${whereSql} LIMIT 1`,
      params
    );
    const order = orders[0];
    if (!order) return;
    notifyCustomer(order.customer_id, {
      title: 'Order shipped',
      body: `${order.order_number || `Order #${order.id}`} is on the way.`,
      type: 'order_shipped',
      route: '/order-details',
      data: {
        type: 'order_shipped',
        route: '/order-details',
        order_id: String(order.id),
        order_number: order.order_number || '',
      },
    }).catch(() => {});
  } catch (error) {
    console.error('❌ [SHIPPING] notify shipped:', error.message);
  }
}

export const getProvinces = async (req, res) => {
  try {
    const provinces = await zmcCargoService.getProvinces(req.query.env);
    res.json({ success: true, data: provinces });
  } catch (error) {
    res.status(502).json({ success: false, message: `Could not load ZMC provinces: ${error.message}` });
  }
};

export const getCities = async (req, res) => {
  try {
    const cities = await zmcCargoService.getCities(req.query.provinceId, req.query.env);
    res.json({ success: true, data: cities });
  } catch (error) {
    res.status(502).json({ success: false, message: `Could not load ZMC cities: ${error.message}` });
  }
};

const isTestCompany = (company) => /\(test\)/i.test(String(company || ''));

export const createShipment = async (req, res) => {
  const { orderId, shippingData, isTest } = req.body;

  try {
    if (!orderId || !shippingData) {
      return res.status(400).json({ success: false, message: 'orderId and shippingData are required' });
    }

    const [[order]] = await db.query(
      `SELECT id, total_amount, order_status, shipping_track_id, shipping_company
       FROM orders WHERE id = ? LIMIT 1`,
      [orderId]
    );
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    // The Settings page decides sandbox vs live for every new booking. A page
    // opened before the switch still says the old mode: refuse instead of guessing.
    const testMode = (await getZmcMode()) !== 'prod';
    const clientIsTest = isTest ?? shippingData?.isTest;
    if (clientIsTest !== undefined && Boolean(clientIsTest) !== testMode) {
      return res.status(409).json({
        success: false,
        code: 'zmc_mode_changed',
        message: `ZMC shipping is now in ${testMode ? 'sandbox' : 'LIVE'} mode. Reload the order and book again.`,
      });
    }

    // One live shipment per order. A sandbox (test) booking can be replaced.
    if (order.shipping_track_id && !isTestCompany(order.shipping_company)) {
      return res.status(409).json({
        success: false,
        message: `This order already has a live ZMC shipment (${order.shipping_track_id}).`,
      });
    }
    if (!testMode && ['cancelled', 'delivered'].includes(order.order_status)) {
      return res.status(400).json({ success: false, message: `Cannot ship an order that is ${order.order_status}.` });
    }

    const [[counts]] = await db.query(
      `SELECT COALESCE(SUM(quantity), 0) AS total_units,
              COALESCE(SUM(donated_quantity), 0) AS donated_units
       FROM order_items WHERE order_id = ?`,
      [orderId]
    );
    const totalUnits = Number(counts?.total_units) || 0;
    const deliverableUnits = Math.max(0, totalUnits - (Number(counts?.donated_units) || 0));

    if (totalUnits > 0 && deliverableUnits === 0) {
      return res.status(400).json({
        success: false,
        message: 'All items in this order were donated to charity — nothing to ship.',
      });
    }

    if (deliverableUnits > 0) {
      const requested = parseInt(shippingData.items_number, 10);
      if (!requested || requested > deliverableUnits) {
        shippingData.items_number = String(deliverableUnits);
      }
    }

    if (!Number(shippingData.city_id)) {
      return res.status(400).json({ success: false, message: 'Choose the ZMC province and city.' });
    }

    // Declared value is the order total. The amount the courier collects is
    // chosen by the admin (defaults to the order total until the COD rule is set).
    const orderTotal = Number(order.total_amount) || 0;
    const codRaw = shippingData.cod_amount;
    const codAmount = codRaw === undefined || codRaw === null || codRaw === '' ? orderTotal : Number(codRaw);
    if (!Number.isFinite(codAmount) || codAmount < 0) {
      return res.status(400).json({ success: false, message: 'Amount to collect must be 0 or more.' });
    }
    shippingData.price = orderTotal;
    shippingData.cod_amount = codAmount;

    shippingData.env = testMode ? 'sandbox' : 'prod';
    shippingData.referenceNo = testMode
      ? `TEST-ORDER-${orderId}-${Date.now()}`
      : orderId.toString();

    const result = await zmcCargoService.bookLocalShipment(shippingData);

    if (!(result && String(result.status) === '200' && result.data?.ZMC_ReferenceNo)) {
      return res.status(400).json({ success: false, message: result?.message || 'Failed to create shipment' });
    }

    const trackId = result.data.ZMC_ReferenceNo;

    if (testMode) {
      // Sandbox booking: remember the tracking number so the label and status
      // can be checked, but never touch the order status or notify the customer.
      await db.execute(
        `UPDATE orders SET shipping_track_id = ?, shipping_company = 'ZMC Cargo (Test)',
         shipping_status = 'Test booking' WHERE id = ?`,
        [trackId, orderId]
      );
      return res.json({
        success: true,
        message: 'Sandbox test shipment booked. The order status and the customer were not changed.',
        trackId,
        labelAvailable: true,
        isTest: true,
        orderStatus: order.order_status,
        env: shippingData.env,
      });
    }

    let labelAvailable = false;
    try {
      const labelResult = await zmcCargoService.downloadLabel(trackId, shippingData.env);
      labelAvailable = Boolean(labelResult.success);
    } catch (labelErr) {
      console.warn('Label download failed after booking:', labelErr.message);
    }

    const shippingStatus = labelAvailable ? 'Label Printed' : 'Pending';
    await db.execute(
      `UPDATE orders SET shipping_track_id = ?, shipping_company = 'ZMC Cargo', shipping_status = ?
       WHERE id = ?`,
      [trackId, shippingStatus, orderId]
    );
    const [update] = await db.execute(
      `UPDATE orders SET order_status = ?
       WHERE id = ? AND order_status NOT IN ('shipped', 'delivered', 'cancelled')`,
      [labelAvailable ? 'shipped' : 'processing', orderId]
    );
    const orderStatus = update.affectedRows > 0
      ? (labelAvailable ? 'shipped' : 'processing')
      : order.order_status;

    res.json({
      success: true,
      message: labelAvailable
        ? 'Shipment created and label ready — order marked as shipped.'
        : 'Shipment created. Label not ready yet — order stays processing until label prints.',
      trackId,
      labelAvailable,
      isTest: false,
      orderStatus,
      env: shippingData.env,
    });

    if (update.affectedRows === 0) return;
    if (labelAvailable) {
      await notifyOrderShipped('id = ?', [orderId]);
    } else {
      try {
        const [orders] = await db.execute(
          `SELECT id, customer_id, order_number FROM orders WHERE id = ? LIMIT 1`,
          [orderId]
        );
        const row = orders[0];
        if (row) {
          notifyCustomer(row.customer_id, {
            title: 'Order in progress',
            body: `${row.order_number || `Order #${row.id}`} is being prepared for shipping.`,
            type: 'order_processing',
            route: '/order-details',
            data: {
              type: 'order_processing',
              route: '/order-details',
              order_id: String(row.id),
            },
          }).catch(() => {});
        }
      } catch (notifyErr) {
        console.error('❌ [SHIPPING] notify processing:', notifyErr.message);
      }
    }
  } catch (error) {
    if (!res.headersSent) res.status(500).json({ success: false, message: error.message });
    else console.error('❌ [SHIPPING] after booking:', error.message);
  }
};

const isDeliveredStatus = (text) =>
  /\bdelivered\b/i.test(text) && !/\b(not|un|return|pending|failed)\b/i.test(text);

export const getShipmentStatus = async (req, res) => {
  try {
    const { trackId } = req.params;
    const [[order]] = await db.query(
      `SELECT id, customer_id, order_number, order_status, shipping_company
       FROM orders WHERE shipping_track_id = ? LIMIT 1`,
      [trackId]
    );
    const isTest = order ? isTestCompany(order.shipping_company) : resolveZmcEnvironment(req.query.env) === 'sandbox';
    const env = order ? (isTest ? 'sandbox' : 'prod') : resolveZmcEnvironment(req.query.env);

    const [current, history] = await Promise.all([
      zmcCargoService.getShipmentStatus(trackId, env),
      zmcCargoService.getShipmentTracking(trackId, env).catch(() => []),
    ]);
    if (!current.found) {
      return res.status(404).json({ success: false, message: current.message });
    }

    if (order) {
      await db.execute(`UPDATE orders SET shipping_status = ? WHERE id = ?`, [current.status, order.id]);

      // Only a live shipment may move the order to delivered and notify the customer.
      if (!isTest && isDeliveredStatus(current.status)) {
        const [update] = await db.execute(
          `UPDATE orders SET order_status = 'delivered'
           WHERE id = ? AND order_status NOT IN ('delivered', 'cancelled')`,
          [order.id]
        );
        if (update.affectedRows > 0) notifyCustomer(order.customer_id, {
          title: 'Order delivered',
          body: `${order.order_number || `Order #${order.id}`} has been delivered.`,
          type: 'order_delivered',
          route: '/order-details',
          data: {
            type: 'order_delivered',
            route: '/order-details',
            order_id: String(order.id),
          },
        }).catch(() => {});
      }
    }

    res.json({
      success: true,
      data: {
        status_name: current.status,
        status_code: current.statusCode,
        status_date: current.statusDate,
        reject_reason: current.rejectReason,
        history,
        env,
        is_test: isTest,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const testConnection = async (req, res) => {
  try {
    const { env } = req.query;
    const result = await zmcCargoService.testConnection(env);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const testBookShipment = async (req, res) => {
  const { shippingData } = req.body;
  
  try {
    shippingData.referenceNo = `TEST-${Date.now()}`;
    // The Settings test booking is a sandbox-only tool: it must never create a real shipment.
    shippingData.env = 'sandbox';

    const result = await zmcCargoService.bookLocalShipment(shippingData);
    
    // LOG EXACT RESPONSE FROM ZMC
    console.log('\n--- ZMC API RAW RESPONSE ---');
    console.log(result);
    console.log('----------------------------\n');
    
    // ZMC returns status "200" string on success
    if (result && String(result.status) === '200') {
      const trackId = result.data.ZMC_ReferenceNo;
      res.json({ 
        success: true, 
        message: 'Sandbox test shipment created.', 
        trackId 
      });
    } else {
      // Return the exact error message from ZMC API to frontend
      const exactError = result.message || JSON.stringify(result) || 'Failed to create test shipment';
      res.status(400).json({ success: false, message: exactError });
    }
  } catch (error) {
    console.error('ZMC Fetch Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const downloadLabel = async (req, res) => {
  const { trackId } = req.params;
  const { env, orderId } = req.query;
  try {
    const [[order]] = await db.query(
      `SELECT id, shipping_company FROM orders WHERE ${orderId ? 'id = ?' : 'shipping_track_id = ?'} LIMIT 1`,
      [orderId || trackId]
    );
    // A test booking always lives in the sandbox; otherwise use what was asked.
    const isTest = order ? isTestCompany(order.shipping_company) : true;
    const resolvedEnv = order ? (isTest ? 'sandbox' : resolveZmcEnvironment(env)) : resolveZmcEnvironment(env);

    const result = await zmcCargoService.downloadLabel(trackId, resolvedEnv);
    if (!result.success) return res.status(404).json(result);

    // Printing a live label marks the order shipped (never a delivered/cancelled
    // one, never for a sandbox test), and notifies only the first time.
    if (order && !isTest) {
      await db.execute(
        `UPDATE orders SET shipping_status = 'Label Printed'
         WHERE id = ? AND order_status NOT IN ('delivered', 'cancelled')`,
        [order.id]
      );
      const [update] = await db.execute(
        `UPDATE orders SET order_status = 'shipped'
         WHERE id = ? AND order_status NOT IN ('shipped', 'delivered', 'cancelled')`,
        [order.id]
      );
      if (update.affectedRows > 0) {
        await notifyOrderShipped('id = ?', [order.id]);
      }
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=ZMC-Label-${trackId}.pdf`);
    res.setHeader('X-Label-Version', String(result.version));
    return res.send(result.pdfBuffer);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/** GET /api/admin/shipping/mode: the ZMC mode new bookings use (set on Settings). */
export const getShippingMode = async (_req, res) => {
  try {
    const mode = await getZmcMode();
    res.json({ success: true, mode });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
