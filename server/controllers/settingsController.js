import pool from '../database/connection.js';

const DEFAULTS = {
  donate_enabled: '1',
  // ZMC Cargo mode for every NEW booking: 'sandbox' (test only) or 'prod' (real parcels).
  zmc_mode: 'sandbox',
};

/** Written by the server when zmc_mode changes; not editable directly. */
const META_KEYS = ['zmc_mode_changed_at', 'zmc_mode_changed_by'];
const ZMC_MODES = new Set(['sandbox', 'prod']);

const BOOLEAN_KEYS = new Set(['donate_enabled']);

function toBool(value) {
  return value === '1' || value === 1 || value === true || value === 'true';
}

function serialize(rows) {
  const values = { ...DEFAULTS };
  for (const row of rows) {
    values[row.setting_key] = row.setting_value;
  }
  return {
    donate_enabled: toBool(values.donate_enabled),
    zmc_mode: ZMC_MODES.has(values.zmc_mode) ? values.zmc_mode : 'sandbox',
    zmc_mode_changed_at: values.zmc_mode_changed_at || null,
    zmc_mode_changed_by: values.zmc_mode_changed_by || null,
  };
}

/** What the Flutter app may see: feature flags only, never shipping internals. */
const publicView = (settings) => ({ donate_enabled: settings.donate_enabled });

async function readSettings(db = pool) {
  try {
    const [rows] = await db.query('SELECT setting_key, setting_value FROM app_settings');
    return serialize(rows);
  } catch (err) {
    // Table missing (setup not run yet) — fall back to defaults instead of failing callers.
    console.error('⚠️ [SETTINGS] Could not read app_settings:', err.message);
    return serialize([]);
  }
}

/** 'sandbox' or 'prod': the ZMC environment for new bookings. */
export async function getZmcMode(db = pool) {
  const settings = await readSettings(db);
  return settings.zmc_mode;
}

export async function isDonateEnabled(db = pool) {
  const settings = await readSettings(db);
  return settings.donate_enabled;
}

/** Public (Flutter app): feature flags only. */
export async function getPublicSettings(_req, res) {
  const settings = await readSettings();
  res.json({ success: true, settings: publicView(settings) });
}

/** Admin: current settings. */
export async function getAdminSettings(_req, res) {
  const settings = await readSettings();
  res.json({ success: true, settings });
}

/** Admin: update one or more settings. */
export async function updateAdminSettings(req, res) {
  try {
    const updates = req.body || {};
    const entries = Object.entries(updates).filter(([key]) => key in DEFAULTS);

    if (entries.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid settings provided' });
    }

    const before = await readSettings();
    const writes = [];
    for (const [key, raw] of entries) {
      if (key === 'zmc_mode') {
        const mode = String(raw || '').toLowerCase();
        if (!ZMC_MODES.has(mode)) {
          return res.status(400).json({ success: false, message: "zmc_mode must be 'sandbox' or 'prod'" });
        }
        if (mode === before.zmc_mode) continue;
        // Going live books real parcels: the request has to say so explicitly.
        if (mode === 'prod' && updates.confirm_live !== true) {
          return res.status(400).json({ success: false, message: 'Confirm switching ZMC to live (confirm_live: true)' });
        }
        writes.push(['zmc_mode', mode]);
        writes.push(['zmc_mode_changed_at', new Date().toISOString()]);
        writes.push(['zmc_mode_changed_by', await adminName(req.user?.userId)]);
        continue;
      }
      writes.push([key, BOOLEAN_KEYS.has(key) ? (toBool(raw) ? '1' : '0') : String(raw)]);
    }

    for (const [key, value] of writes) {
      await pool.query(
        `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
    }
    if (writes.some(([key]) => key === 'zmc_mode')) {
      console.log(`🚚 [SETTINGS] ZMC mode → ${writes.find(([k]) => k === 'zmc_mode')[1]} by admin #${req.user?.userId}`);
    }

    const settings = await readSettings();
    res.json({ success: true, message: 'Settings updated', settings });
  } catch (err) {
    console.error('❌ [SETTINGS] Update failed:', err);
    res.status(500).json({ success: false, message: 'Failed to update settings' });
  }
}

async function adminName(userId) {
  try {
    const [rows] = await pool.query('SELECT first_name, last_name, email FROM admin_users WHERE id = ?', [userId]);
    const r = rows[0];
    return r ? (`${r.first_name || ''} ${r.last_name || ''}`.trim() || r.email) : `Admin #${userId}`;
  } catch {
    return `Admin #${userId}`;
  }
}
