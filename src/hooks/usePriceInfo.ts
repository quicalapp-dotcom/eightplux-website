'use client';

import { useEffect, useState } from 'react';
import type { Product } from '@/types';
import { getNextPriceChange, getPriceInfo, PriceInfo } from '@/lib/pricing';

type PricedProduct = Pick<Product, 'price' | 'sale' | 'isSale' | 'compareAtPrice'>;

// setTimeout overflows above ~24.8 days; re-check at least this often.
const MAX_TIMEOUT = 2 ** 31 - 1;

/**
 * Live price info for a product. Re-renders exactly when a sale starts or ends,
 * so the price reverts on screen without a page refresh (no per-second ticking).
 */
export function usePriceInfo(product: PricedProduct | null | undefined): PriceInfo | null {
    const [now, setNow] = useState(() => Date.now());

    const next = product ? getNextPriceChange(product, now) : null;

    useEffect(() => {
        if (next === null) return;
        const delay = Math.min(Math.max(next - Date.now(), 0) + 50, MAX_TIMEOUT);
        const id = setTimeout(() => setNow(Date.now()), delay);
        return () => clearTimeout(id);
    }, [next]);

    return product ? getPriceInfo(product, now) : null;
}
