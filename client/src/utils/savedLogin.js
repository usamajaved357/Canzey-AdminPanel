/**
 * Browser password managers (Google Password Manager, iCloud Passwords /
 * Keychain, Edge, password extensions).
 *
 * - The login inputs carry autocomplete="username" / "current-password", which
 *   every manager uses to offer "Save password?" and to fill the form.
 * - Where the Credential Management API exists (Chrome, Edge, Android), we also
 *   ask the browser directly: store after a successful sign-in, and fetch a
 *   saved login when the page opens. Safari and Firefox don't have it; there the
 *   autocomplete attributes do the work.
 */

const supported = () =>
  typeof window !== 'undefined' &&
  'PasswordCredential' in window &&
  !!navigator.credentials;

/** Ask the browser to offer saving this login (Chrome shows "Save password?"). */
export async function offerToSaveLogin({ email, password, name }) {
  if (!supported() || !email || !password) return;
  try {
    // eslint-disable-next-line no-undef
    const credential = new PasswordCredential({ id: email, password, name: name || email });
    await Promise.race([
      navigator.credentials.store(credential),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  } catch {
    // The user dismissed it, or the browser refused: sign-in still continues.
  }
}

/** A saved login for this site, or null. May show the browser's account picker. */
export async function getSavedLogin() {
  if (!supported()) return null;
  try {
    const credential = await navigator.credentials.get({ password: true, mediation: 'optional' });
    if (credential && credential.type === 'password' && credential.id && credential.password) {
      return { email: credential.id, password: credential.password };
    }
  } catch {
    // No saved login, or the user closed the picker.
  }
  return null;
}

/** After logging out, don't let the browser sign the user straight back in. */
export function stopAutomaticSignIn() {
  try {
    navigator.credentials?.preventSilentAccess?.();
  } catch {
    // Not supported: nothing to do.
  }
}
