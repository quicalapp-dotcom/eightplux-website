// Single source of truth for "what does this product cost right now".
// Isomorphic: used by client components AND server API routes (no Firebase imports).
import type { Product, TimestampLike } from '@/types';

export function toMillis(value: TimestampLike | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return value;
    if (value instanceof Date) return value.getTime();
    if (typeof (value as { toMillis?: unknown }).toMillis === 'function') {
        return (value as { toMillis: () => number }).toMillis();
    }
    if (typeof (value as { seconds?: unknown }).seconds === 'number') {
        const v = value as { seconds: number; nanoseconds?: number };
        return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
    }
    return null;
}

export interface PriceInfo {
    /** What the customer pays right now. */
    price: number;
    /** Price to show crossed out, or null when not discounted. */
    originalPrice: number | null;
    onSale: boolean;
    /** Whole-number percent off, e.g. 20. */
    percentOff: number;
    /** When the current sale ends (ms), or null for no countdown. */
    endsAt: number | null;
    /** When a scheduled (not yet live) sale starts (ms). */
    startsAt: number | null;
    label: string | null;
}

type PricedProduct = Pick<Product, 'price' | 'sale' | 'isSale' | 'compareAtPrice'>;

export function getPriceInfo(product: PricedProduct, now: number = Date.now()): PriceInfo {
    const regular = Number(product.price) || 0;
    const sale = product.sale;

    if (sale && typeof sale.price === 'number' && sale.price >= 0 && sale.price < regular) {
        const start = toMillis(sale.startsAt);
        const end = toMillis(sale.endsAt);
        const started = start === null || start <= now;
        const notEnded = end !== null && now < end;

        if (started && notEnded) {
            return {
                price: sale.price,
                originalPrice: regular,
                onSale: true,
                percentOff: Math.round((1 - sale.price / regular) * 100),
                endsAt: end,
                startsAt: null,
                label: sale.label || null,
            };
        }
        if (!started && notEnded) {
            return { ...plain(regular), startsAt: start };
        }
    }

    // Legacy: permanent sale via isSale + compareAtPrice (no countdown).
    if (product.isSale && product.compareAtPrice && product.compareAtPrice > regular) {
        return {
            price: regular,
            originalPrice: product.compareAtPrice,
            onSale: true,
            percentOff: Math.round((1 - regular / product.compareAtPrice) * 100),
            endsAt: null,
            startsAt: null,
            label: null,
        };
    }

    return plain(regular);
}

function plain(price: number): PriceInfo {
    return { price, originalPrice: null, onSale: false, percentOff: 0, endsAt: null, startsAt: null, label: null };
}

export function getEffectivePrice(product: PricedProduct, now: number = Date.now()): number {
    return getPriceInfo(product, now).price;
}

/** Next moment the price of this product will change on its own (sale start or end), or null. */
export function getNextPriceChange(product: PricedProduct, now: number = Date.now()): number | null {
    const info = getPriceInfo(product, now);
    return info.endsAt ?? info.startsAt;
}

export function roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
}
