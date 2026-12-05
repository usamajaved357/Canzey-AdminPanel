import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { dbUtcToIso } from '../utils/time.js';

dotenv.config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'canzey-app-db',
  waitForConnections: true,
  connectionLimit: 10,
  // Cap queue so hung MySQL can't make every request wait forever
  queueLimit: 30,
  connectTimeout: 10000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0,
  // Time zones (see utils/time.js): every session runs in UTC (set below),
  // JS Date parameters are written as UTC, and DATETIME/TIMESTAMP values come
  // back as ISO-8601 UTC strings with "Z", e.g. "2026-12-05T14:51:30Z".
  // DATE columns (e.g. date_of_birth) stay plain 'YYYY-MM-DD' strings.
  timezone: 'Z',
  dateStrings: true,
  typeCast(field, next) {
    if (field.type === 'DATETIME' || field.type === 'TIMESTAMP') {
      return dbUtcToIso(field.string());
    }
    return next();
  },
});

// Every pooled connection talks to MySQL in UTC, so NOW(), CURRENT_TIMESTAMP
// and TIMESTAMP columns are UTC regardless of the server's own time zone.
pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

// Fail fast when the pool is stuck waiting for a free connection
const originalGetConnection = pool.getConnection.bind(pool);
pool.getConnection = async function getConnectionWithTimeout() {
  return Promise.race([
    originalGetConnection(),
    new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Database connection timeout — pool may be exhausted. Restart the API server.',
            ),
          ),
        12000,
      ),
    ),
  ]);
};

export default pool;
