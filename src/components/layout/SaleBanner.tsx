'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { SaleBannerSettings } from '@/types';
import { subscribeToSaleBanner } from '@/lib/firebase/sales';
import { toMillis } from '@/lib/pricing';
import SaleCountdown from '@/components/products/SaleCountdown';

/** Site-wide festive sale strip with a live countdown. Hides itself when the time is up. */
export default function SaleBanner() {
    const [banner, setBanner] = useState<SaleBannerSettings | null>(null);
    const [expired, setExpired] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => subscribeToSaleBanner((b) => {
        setBanner(b);
        const end = toMillis(b?.endsAt);
        setExpired(end !== null && end <= Date.now());
    }), []);

    const endsAt = toMillis(banner?.endsAt);
    if (!banner?.isActive || !banner.message || expired || dismissed) return null;

    return (
        <div
            role="region"
            aria-label="Sale announcement"
            className="fixed bottom-0 inset-x-0 z-40 bg-[#C72f32] text-white text-center pl-4 pr-10 py-3 text-[10px] md:text-xs font-bold uppercase tracking-[0.2em]"
        >
            <span>{banner.message}</span>
            {endsAt !== null && (
                <SaleCountdown
                    endsAt={endsAt}
                    prefix="· Ends in"
                    className="ml-2"
                    onExpire={() => setExpired(true)}
                />
            )}
            {banner.linkUrl && (
                <Link href={banner.linkUrl} className="ml-3 underline underline-offset-4 hover:opacity-80">
                    {banner.linkText || 'Shop now'}
                </Link>
            )}
            <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Close sale announcement"
                className="absolute right-3 top-1/2 -translate-y-1/2 px-1 hover:opacity-80"
            >
                ✕
            </button>
        </div>
    );
}
