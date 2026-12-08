import {
  Clock, XCircle, Loader, Truck, PackageCheck, Wallet, CheckCircle2, RotateCcw, PackageOpen,
} from 'lucide-react';

// Order and payment states, shared by the orders list and the order page.
export const ORDER_STATES = {
  pending: { label: 'Pending', sub: 'Not packed yet', tone: 'amber', icon: Clock },
  processing: { label: 'Processing', sub: 'Being packed', tone: 'blue', icon: Loader },
  shipped: { label: 'Shipped', sub: 'With the courier', tone: 'rose', icon: Truck },
  delivered: { label: 'Delivered', sub: 'Reached the customer', tone: 'green', icon: PackageCheck },
  cancelled: { label: 'Cancelled', sub: 'Order stopped', tone: 'red', icon: XCircle },
};
export const PAY_STATES = {
  pending: { label: 'Unpaid', sub: 'Not confirmed yet', tone: 'amber', icon: Wallet },
  paid: { label: 'Paid', sub: 'Money received', tone: 'green', icon: CheckCircle2 },
  failed: { label: 'Failed', sub: 'Payment did not go through', tone: 'red', icon: XCircle },
  refunded: { label: 'Refunded', sub: 'Money returned', tone: 'grey', icon: RotateCcw },
};
export const PAY_METHODS = { cod: 'Cash on delivery', demo: 'Test payment', card: 'Card' };

// Fulfilment steps, the same four the app shows the customer.
export const STEPS = ['Placed', 'Packing', 'Shipped', 'Delivered'];
export const STEP_OF = { pending: 1, processing: 2, shipped: 3, delivered: 4 };

// The one obvious next step for an order.
export const nextStep = (order) => {
  const status = order.order_status || 'pending';
  const pay = order.payment_status || 'pending';
  if (order.is_fully_donated && status !== 'cancelled') {
    return pay === 'pending' ? { pay: 'paid', label: 'Mark paid', icon: Wallet } : null;
  }
  if (status === 'pending') return { status: 'processing', label: 'Start packing', icon: PackageOpen };
  if (status === 'processing') return { status: 'shipped', label: 'Mark shipped', icon: Truck };
  if (status === 'shipped') return { status: 'delivered', label: 'Mark delivered', icon: PackageCheck };
  if (status === 'delivered' && pay === 'pending') return { pay: 'paid', label: 'Mark paid', icon: Wallet };
  return null;
};

// Changes that need a second look before they go out (the customer gets a push).
export const CONFIRM = {
  'status:cancelled': 'Cancel this order? The customer is notified.',
  'pay:refunded': 'Mark this order as refunded?',
  'pay:failed': 'Mark this payment as failed?',
};
