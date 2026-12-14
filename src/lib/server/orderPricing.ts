// Server-only: re-prices an order from live product data before payment is initialized.
// The order document is written by the browser, so its prices/total can't be trusted on their own.
import type { Firestore, DocumentReference } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import type { Product } from '@/types';
import { getEffectivePrice, roundMoney } from '@/lib/pricing';

interface OrderItemLike {
    productId: string;
    price: number;
    quantity: number;
}

interface OrderLike {
    items?: OrderItemLike[];
    shipping?: number;
    discount?: number;
    total?: number;
}

export type PricingCheck =
    | { ok: true; expectedTotal: number }
    | { ok: false; reason: string; expectedTotal: number };

// Allow for floating-point noise only.
const TOLERANCE = 0.01;

export async function verifyOrderPricing(db: Firestore, order: OrderLike): Promise<PricingCheck> {
    const items = order.items || [];
    if (items.length === 0) return { ok: false, reason: 'Order has no items', expectedTotal: 0 };

    const now = Date.now();
    const ids = [...new Set(items.map((i) => i.productId))];
    const snaps = await db.getAll(...ids.map((id) => db.collection('products').doc(id)));
    const livePrice = new Map<string, number>();
    for (const snap of snaps) {
        if (snap.exists) livePrice.set(snap.id, getEffectivePrice(snap.data() as Product, now));
    }

    let subtotal = 0;
    for (const item of items) {
        const price = livePrice.get(item.productId);
        if (price === undefined) {
            return { ok: false, reason: `Product ${item.productId} no longer exists`, expectedTotal: 0 };
        }
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 0));
        subtotal += price * qty;
    }

    const shipping = Math.max(0, Number(order.shipping) || 0);
    const discount = Math.max(0, Number(order.discount) || 0);
    const expectedTotal = roundMoney(Math.max(0, subtotal + shipping - discount));
    const actualTotal = Number(order.total) || 0;

    if (actualTotal + TOLERANCE < expectedTotal) {
        return {
            ok: false,
            reason: 'Prices have changed since this order was placed (a sale may have ended). Please review your bag and try again.',
            expectedTotal,
        };
    }
    return { ok: true, expectedTotal };
}

/** Cancels an order that failed the price check and returns its reserved inventory. */
export async function cancelMispricedOrder(
    db: Firestore,
    orderRef: DocumentReference,
    order: OrderLike,
    reason: string
): Promise<void> {
    // Independent writes: a deleted product must not block cancelling the order.
    const results = await Promise.allSettled([
        orderRef.update({
            paymentStatus: 'failed',
            orderStatus: 'cancelled',
            notes: `Auto-cancelled before payment: ${reason}`,
            updatedAt: FieldValue.serverTimestamp(),
        }),
        ...(order.items || []).map((item) =>
            db.collection('products').doc(item.productId).update({
                inventory: FieldValue.increment(Math.max(0, Number(item.quantity) || 0)),
            })
        ),
    ]);
    results
        .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
        .forEach((r) => console.error('Failed while cancelling mispriced order:', r.reason));
}
