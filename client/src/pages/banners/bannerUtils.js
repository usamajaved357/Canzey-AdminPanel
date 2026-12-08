import { IRAQ_TZ } from '../../utils/time';

export { SCREENS, assetUrl, parseLink, hostOf, linkLabel } from '../../utils/appLinks';

// The app draws a banner 180pt tall across the screen minus 20pt each side,
// cropping the image to fill it (ecom_home_screen.dart). On a typical phone
// that is about 350 × 180, so the admin previews at the same shape.
export const APP_RATIO = '350 / 180';
export const BEST_SIZE = '1080 × 560';
export const ROTATE_MS = 5000;

export const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { timeZone: IRAQ_TZ, day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Carousel order used by the app: priority high → low, then newest first. */
export const byCarousel = (a, b) => (Number(b.priority) - Number(a.priority)) || (Date.parse(b.created_at) - Date.parse(a.created_at));
