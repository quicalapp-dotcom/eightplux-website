import { doc, getDoc } from 'firebase/firestore';
import { db } from './config';
import type { Product } from '@/types';
import { getEffectivePrice } from '@/lib/pricing';
import { useCartStore } from '@/stores/cartStore';

/** Current price (sale-aware) for each product id, read fresh from Firestore. */
export async function fetchLivePrices(productIds: string[]): Promise<Record<string, number>> {
    const unique = [...new Set(productIds)];
    const now = Date.now();
    const entries = await Promise.all(
        unique.map(async (id) => {
            const snap = await getDoc(doc(db, 'products', id));
            if (!snap.exists()) return null;
            return [id, getEffectivePrice(snap.data() as Product, now)] as const;
        })
    );
    return Object.fromEntries(entries.filter((e): e is readonly [string, number] => e !== null));
}

/**
 * Re-prices the cart from Firestore. Returns true if any price changed
 * (e.g. a sale ended), so the caller can stop and show the new total.
 */
export async function refreshCartPrices(): Promise<boolean> {
    const { items, syncPrices } = useCartStore.getState();
    if (items.length === 0) return false;
    const prices = await fetchLivePrices(items.map((i) => i.productId));
    return syncPrices(prices);
}

export class PricesChangedError extends Error {
    constructor() {
        super('Some prices in your bag have changed (a sale may have ended). Please review your updated total and try again.');
        this.name = 'PricesChangedError';
    }
}
