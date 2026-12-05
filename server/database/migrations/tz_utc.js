import mysql from 'mysql2/promise';
import { adminInputToDb } from '../../utils/time.js';

/**
 * One-time move of admin-entered dates to UTC (2026-12-05).
 *
 * Before: admins typed wall-clock times that were stored as-is.
 *  - DATETIME columns kept the typed text.
 *  - campaigns.start_at/end_at are TIMESTAMP, so MySQL read the typed text in
 *    the server's own time zone (Toronto on production).
 * Rule now: admin-typed times mean Iraq time (UTC+3) and the DB holds UTC.
 *
 * So: read each value as the wall-clock text the admin typed (session in the
 * server's SYSTEM zone), reinterpret it as Iraq time, and write it back as UTC.
 * Server-generated timestamps (created_at, won_at, expires_at, ...) are real
 * instants already and are not touched.
 *
 * Guarded by app_settings.tz_utc_migrated so it runs once.
 */
const COLUMNS = [
  ['campaigns', 'start_at'],
  ['campaigns', 'end_at'],
  ['product_prizes', 'draw_date'],
  ['product_prizes', 'end_date'],
  ['dynamic_content', 'start_date'],
  ['dynamic_content', 'end_date'],
];

export async function migrateAdminDatesToUtc(dbConfig) {
  const conn = await mysql.createConnection({ ...dbConfig, dateStrings: true });
  try {
    const [flag] = await conn.query(
      "SELECT setting_value FROM app_settings WHERE setting_key = 'tz_utc_migrated'"
    );
    if (flag.length > 0) return { skipped: true };

    await conn.query("SET time_zone = 'SYSTEM'");
    const updates = [];
    for (const [table, column] of COLUMNS) {
      const [exists] = await conn.query(
        `SELECT 1 FROM information_schema.columns
         WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
        [table, column]
      );
      if (exists.length === 0) continue;
      const [rows] = await conn.query(
        `SELECT id, \`${column}\` AS v FROM \`${table}\` WHERE \`${column}\` IS NOT NULL`
      );
      for (const row of rows) {
        const utc = adminInputToDb(String(row.v)); // wall clock -> Iraq -> UTC
        if (utc) updates.push({ table, column, id: row.id, utc });
      }
    }

    await conn.query("SET time_zone = '+00:00'");
    await conn.beginTransaction();
    for (const u of updates) {
      // Keep updated_at as it was (these tables auto-bump it on UPDATE).
      await conn.query(
        `UPDATE \`${u.table}\` SET \`${u.column}\` = ?, updated_at = updated_at WHERE id = ?`,
        [u.utc, u.id]
      );
    }
    await conn.query(
      "INSERT INTO app_settings (setting_key, setting_value) VALUES ('tz_utc_migrated', '1')"
    );
    await conn.commit();
    return { skipped: false, updated: updates.length };
  } catch (error) {
    try { await conn.rollback(); } catch { /* not in a transaction */ }
    throw error;
  } finally {
    await conn.end();
  }
}
