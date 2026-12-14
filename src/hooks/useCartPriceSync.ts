'use client';

import { useEffect, useState } from 'react';
import { refreshCartPrices } from '@/lib/firebase/cartPricing';

const INTERVAL_MS = 60_000;

/**
 * Keeps cart prices in line with live product prices (sale start/end).
 * Re-checks on mount, every minute, and when the tab regains focus.
 */
export function useCartPriceSync(enabled = true) {
    const [pricesChanged, setPricesChanged] = useState(false);

    useEffect(() => {
        if (!enabled) return;
        let cancelled = false;

        const check = async () => {
            try {
                const changed = await refreshCartPrices();
                if (changed && !cancelled) setPricesChanged(true);
            } catch (error) {
                console.error('Failed to refresh cart prices:', error);
            }
        };

        check();
        const id = setInterval(check, INTERVAL_MS);
        window.addEventListener('focus', check);
        return () => {
            cancelled = true;
            clearInterval(id);
            window.removeEventListener('focus', check);
        };
    }, [enabled]);

    return { pricesChanged, dismiss: () => setPricesChanged(false) };
}
