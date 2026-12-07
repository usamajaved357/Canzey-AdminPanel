import axios from 'axios';

/**
 * Admin sessions are a 24h JWT in localStorage. When it expires (or the server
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

async function isAuthFailure(status, readMessage) {
  if (status === 401) return true;
  if (status !== 403) return false;
  const message = await readMessage();
  return AUTH_FAILURE_MESSAGES.includes(message);
}

/** Watch every fetch/axios call for an expired or rejected admin login. */
export function installSessionGuards() {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const url = typeof input === 'string' ? input : input?.url;
    if (isApiCall(url) && localStorage.getItem('token')) {
      const failed = await isAuthFailure(response.status, async () => {
        try {
          return (await response.clone().json())?.message;
        } catch {
          return undefined;
        }
      });
      if (failed) endSession('expired');
    }
    return response;
  };

  axios.interceptors.response.use(
    (response) => response,
    async (error) => {
      const res = error?.response;
      if (res && isApiCall(res.config?.url) && localStorage.getItem('token')) {
        const failed = await isAuthFailure(res.status, async () => res.data?.message);
        if (failed) endSession('expired');
      }
      return Promise.reject(error);
    }
  );
}
