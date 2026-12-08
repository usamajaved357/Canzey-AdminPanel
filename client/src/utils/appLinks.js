// Links the app can open: in-app routes (app_router.dart), "/product/<id>" and web addresses.
// Used by banners and promos (the app opens both with the same handler).
import { Trophy, Store, Dices, History, Ticket, ShoppingBag, ShoppingCart, Heart, Package, HelpCircle, Bell, Globe2, Shirt, Link2Off } from 'lucide-react';
import { API_BASE_URL } from '../config/api';

// In-app screens a banner can open (each is a route in the app's app_router.dart).
export const SCREENS = [
  { value: '/bottom-prize', label: 'Prizes', icon: Trophy },
  { value: '/bottom-ecom', label: 'Shop home', icon: Store },
  { value: '/prize-draw', label: 'Draws', icon: Dices },
  { value: '/draws-past', label: 'Past results', icon: History },
  { value: '/tickets', label: 'My tickets', icon: Ticket },
  { value: '/shop', label: 'All T-shirts', icon: ShoppingBag },
  { value: '/ecom-cart', label: 'Cart', icon: ShoppingCart },
  { value: '/ecom-favorites', label: 'Favourites', icon: Heart },
  { value: '/orders', label: 'Orders', icon: Package },
  { value: '/how-it-works', label: 'How it works', icon: HelpCircle },
  { value: '/notifications', label: 'Notifications', icon: Bell },
];

export const assetUrl = (u) => (!u ? null : /^(https?:|data:|blob:)/.test(u) ? u : `${API_BASE_URL}${u}`);

const PRODUCT_LINK = /^\/products?\/(\d+)$/;

/** What a saved link_url means: { kind: 'none'|'screen'|'product'|'web', ... } */
export const parseLink = (raw) => {
  const link = (raw || '').trim();
  if (!link) return { kind: 'none' };
  const product = link.match(PRODUCT_LINK);
  if (product) return { kind: 'product', productId: product[1] };
  if (link.startsWith('/')) return { kind: 'screen', route: link };
  return { kind: 'web', url: link };
};

export const hostOf = (url) => {
  try { return new URL(/^https?:\/\//.test(url) ? url : `https://${url}`).host.replace(/^www\./, ''); } catch { return url; }
};

/** Label + icon for a link chip. `products` resolves product names when loaded. */
export const linkLabel = (raw, products = []) => {
  const l = parseLink(raw);
  if (l.kind === 'none') return { icon: Link2Off, text: 'No link', muted: true };
  if (l.kind === 'product') {
    const p = products.find(x => String(x.id) === l.productId);
    return { icon: Shirt, text: p ? p.name : `T-shirt #${l.productId}` };
  }
  if (l.kind === 'screen') {
    const s = SCREENS.find(x => x.value === l.route);
    return { icon: s?.icon || Store, text: s ? s.label : l.route };
  }
  return { icon: Globe2, text: hostOf(l.url), external: true };
};

