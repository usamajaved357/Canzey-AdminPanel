import {
  LayoutDashboard, ShoppingBag, Users, Trophy, Shirt, Dices, Ticket, Bell, Image, Tag,
  ShieldCheck, SlidersHorizontal, UserCircle,
} from 'lucide-react';

// The admin menu. The sidebar lists it; the header uses it for the page's group, name and icon.
export const SECTIONS = [
  {
    title: 'Sales',
    items: [
      { icon: LayoutDashboard, label: 'Overview', path: '/home' },
      { icon: ShoppingBag, label: 'Orders', path: '/orders' },
      { icon: Users, label: 'Customers', path: '/customers' },
    ],
  },
  {
    title: 'Prizes',
    items: [
      { icon: Trophy, label: 'Prizes', path: '/campaigns' },
      { icon: Shirt, label: 'Products', path: '/products' },
      { icon: Dices, label: 'Draws', path: '/draws' },
      { icon: Ticket, label: 'Tickets', path: '/tickets' },
    ],
  },
  {
    title: 'Marketing',
    items: [
      { icon: Bell, label: 'Notifications', path: '/notifications' },
      { icon: Image, label: 'Banners', path: '/banners' },
      { icon: Tag, label: 'Promos', path: '/promos' },
    ],
  },
  {
    title: 'Admin',
    items: [
      { icon: ShieldCheck, label: 'Admin users', path: '/users' },
      { icon: SlidersHorizontal, label: 'Settings', path: '/settings' },
    ],
  },
];

const EXTRA_PAGES = [{ icon: UserCircle, label: 'My profile', path: '/profile' }];

/** { group, icon, label, path } for the page that owns this URL, or null. */
export function pageForPath(pathname) {
  const first = `/${pathname.split('/').filter(Boolean)[0] || ''}`;
  const key = first === '/dashboard' ? '/home' : first;
  for (const section of SECTIONS) {
    const item = section.items.find((i) => i.path === key);
    if (item) return { ...item, group: section.title };
  }
  const extra = EXTRA_PAGES.find((i) => i.path === key);
  return extra ? { ...extra, group: 'Account' } : null;
}
