import { CheckCircle2, EyeOff, FileEdit, Trophy, Timer, Link2Off, Shirt } from 'lucide-react';
import { IRAQ_TZ } from '../../utils/time';

// Product status in the shop (products.status).
export const PRODUCT_STATUS = {
  active: { label: 'On sale', tone: 'green', icon: CheckCircle2, hint: 'Shown in the app and can be bought.' },
  inactive: { label: 'Hidden', tone: 'grey', icon: EyeOff, hint: 'Not shown in the app and cannot be bought.' },
  draft: { label: 'Draft', tone: 'amber', icon: FileEdit, hint: 'Still being set up. Not shown in the app.' },
};
export const statusOf = (p) => PRODUCT_STATUS[p.status] || PRODUCT_STATUS.draft;

// Where the T-shirt's prize is (server lifecycle: none / active / ready_to_draw / ended).
export const PRIZE_STAGE = {
  none: { label: 'No prize', tone: 'grey', icon: Link2Off },
  selling: { label: 'Selling for prize', tone: 'green', icon: Shirt },
  ready: { label: 'Ready to draw', tone: 'amber', icon: Timer },
  drawn: { label: 'Winner picked', tone: 'gold', icon: Trophy },
};
export const stageOf = (p) => {
  if (!p.campaign_id) return 'none';
  if (p.lifecycle === 'ended' || Number(p.has_winner) === 1) return 'drawn';
  if (p.lifecycle === 'ready_to_draw' || (p.tickets_remaining != null && Number(p.tickets_remaining) <= 0)) return 'ready';
  return 'selling';
};

// Tab each product belongs to.
export const tabOf = (p) => {
  if (p.status !== 'active') return 'hidden';
  const st = stageOf(p);
  return st === 'none' ? 'unlinked' : st;
};

export const LOW_STOCK = 5;
export const priceOf = (p) => Number(p.sale_price) > 0 ? Number(p.sale_price) : Number(p.price) || 0;
export const imageOf = (p) => p.main_image_url || p.images?.[0]?.image_url || null;

export const fmtDate = (iso, opts) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: IRAQ_TZ, ...opts }) : '');
export const fmtDay = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDrawDate = (iso) => fmtDate(iso, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

export const relative = (iso) => {
  if (!iso) return '';
  const ms = Date.parse(iso) - Date.now();
  const abs = Math.abs(ms);
  const h = Math.round(abs / 3600000);
  const d = Math.round(abs / 86400000);
  const text = abs < 3600000 ? 'less than an hour' : h < 24 ? `${h} hour${h === 1 ? '' : 's'}` : `${d} day${d === 1 ? '' : 's'}`;
  return ms >= 0 ? `in ${text}` : `${text} ago`;
};

export const statusAsk = (to) => ({
  active: {
    title: 'Put this T-shirt on sale?', tone: 'green', icon: CheckCircle2, confirm: 'Put on sale',
    body: 'It shows in the app and customers can buy it again.',
  },
  inactive: {
    title: 'Hide this T-shirt?', tone: 'grey', icon: EyeOff, confirm: 'Hide T-shirt',
    body: 'It disappears from the app and cannot be bought. Orders and tickets already placed are kept. You can show it again any time.',
  },
  draft: {
    title: 'Move this T-shirt to drafts?', tone: 'amber', icon: FileEdit, confirm: 'Move to drafts',
    body: 'It is hidden from the app until you put it on sale again.',
  },
}[to]);

export const PREDEFINED_COLORS = [
  { name: 'Black', code: '#000000' }, { name: 'White', code: '#FFFFFF' }, { name: 'Red', code: '#EF4444' },
  { name: 'Blue', code: '#3B82F6' }, { name: 'Navy', code: '#1E3A5F' }, { name: 'Green', code: '#22C55E' },
  { name: 'Yellow', code: '#EAB308' }, { name: 'Orange', code: '#F97316' }, { name: 'Pink', code: '#F5D6D1' },
  { name: 'Purple', code: '#EA948A' }, { name: 'Gray', code: '#6B7280' }, { name: 'Brown', code: '#92400E' },
  { name: 'Beige', code: '#D4A574' }, { name: 'Maroon', code: '#7F1D1D' }, { name: 'Teal', code: '#14B8A6' },
];
export const PREDEFINED_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
export const PREDEFINED_TAGS = ['New Arrival', 'Summer', 'Winter', 'Spring', 'Fall', 'Best Seller', 'Trending', 'Sale', 'Limited Edition', 'Exclusive'];
export const GENDERS = ['Men', 'Women', 'Kids', 'Unisex'];
export const CATEGORIES = ['Clothing', 'Electronics', 'Home & Garden', 'Sports & Outdoors', 'Books', 'Toys & Games', 'Health & Beauty', 'Food & Beverages', 'Other'];
export const SUB_CATEGORIES = {
  Clothing: ['T-Shirts', 'Shirts', 'Jeans', 'Trousers', 'Dresses', 'Skirts', 'Jackets', 'Sweaters', 'Shoes', 'Accessories'],
  Electronics: ['Smartphones', 'Laptops', 'Tablets', 'Headphones', 'Cameras', 'Smart Watches'],
  'Home & Garden': ['Furniture', 'Decor', 'Kitchen', 'Bedding', 'Garden Tools'],
  Sports: ['Gym Equipment', 'Outdoor Gear', 'Sports Apparel'],
  Other: ['Books', 'Toys', 'Beauty', 'Food', 'Other'],
};

export const slugify = (s) => String(s || '').toLowerCase().trim()
  .replace(/[^a-z0-9\s-]/g, '').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
