import './loadEnv.js';

/**
 * The one JWT secret for admin and customer tokens. There is deliberately no
 * fallback: a default secret in source code would let anyone forge an admin
 * token. If it's missing the server refuses to start.
 */
const secret = process.env.JWT_SECRET;
if (!secret || !secret.trim()) {
  throw new Error('JWT_SECRET is not set. Add it to server/.env before starting the server.');
}

export const JWT_SECRET = secret;
