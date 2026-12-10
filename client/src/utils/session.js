import axios from 'axios';

/**
 * Admin sessions are a 7-day JWT in localStorage. While the panel is used the
 * server sends a fresh one in the X-Admin-Token header and we store it, so a
 * sign-in only ends after a week without use. When it expires (or the server
 * rejects it) we clear it and send the admin to the sign-in page instead of
 * letting pages fail quietly.
 */

const SIGN_IN_PATH = '/login';
// Messages middleware/auth.js sends for a missing/invalid/expired token.
const AUTH_FAILURE_MESSAGES = ['Access token required', 'Invalid or expired token'];

/** True when the JWT's `exp` is in the past (or the token can't be read). */
export function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/** Keep the renewed sign-in the server sent with a response, if any. */
function keepRenewedToken(token) {
  if (token && !ending && localStorage.getItem('token') && !isTokenExpired(token)) {
    localStorage.setItem('token', token);
  }
}

let ending = false;

/** Clear the stored login and go to the sign-in page (once). */
export function endSession(reason = 'expired') {
  if (ending) return;
  ending = true;
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  if (!window.location.pathname.startsWith(SIGN_IN_PATH)) {
    window.location.assign(`${SIGN_IN_PATH}?session=${reason}`);
  } else {
    ending = false;
  }
}

function isApiCall(url) {
  return typeof url === 'string' && url.includes('/api/') && !url.includes('/api/admin/signin');
}

// Codes middleware/auth.js sends when the admin account was switched off or removed.
const ACCOUNT_OFF_CODES = ['admin_inactive', 'admin_removed'];

/** null when the call is fine; otherwise the reason to end the session. */
async function authFailure(status, readBody) {
  if (status !== 401 && status !== 403) return null;
  const body = (await readBody()) || {};
  if (ACCOUNT_OFF_CODES.includes(body.code)) return 'inactive';
  if (status === 401) return 'expired';
  return AUTH_FAILURE_MESSAGES.includes(body.message) ? 'expired' : null;
}

/** Watch every fetch/axios call for an expired or rejected admin login. */
export function installSessionGuards() {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const url = typeof input === 'string' ? input : input?.url;
    if (isApiCall(url) && response.ok) keepRenewedToken(response.headers.get('x-admin-token'));
    if (isApiCall(url) && localStorage.getItem('token')) {
      const reason = await authFailure(response.status, async () => {
        try {
          return await response.clone().json();
        } catch {
          return undefined;
        }
      });
      if (reason) endSession(reason);
    }
    return response;
  };

  axios.interceptors.response.use(
    (response) => {
      if (isApiCall(response.config?.url)) keepRenewedToken(response.headers?.['x-admin-token']);
      return response;
    },
    async (error) => {
      const res = error?.response;
      if (res && isApiCall(res.config?.url) && localStorage.getItem('token')) {
        const reason = await authFailure(res.status, async () => res.data);
        if (reason) endSession(reason);
      }
      return Promise.reject(error);
    }
  );
}
