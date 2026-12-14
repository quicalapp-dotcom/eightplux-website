'use client';

import { useEffect, useState } from 'react';

interface SaleCountdownProps {
    /** End time in epoch millis. */
    endsAt: number;
    className?: string;
    prefix?: string;
    /** Called once when the countdown reaches zero. */
    onExpire?: () => void;
}

function formatRemaining(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const h = String(Math.floor((total % 86400) / 3600)).padStart(2, '0');
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
    const s = String(total % 60).padStart(2, '0');
    return days > 0 ? `${days}d ${h}:${m}:${s}` : `${h}:${m}:${s}`;
}

export default function SaleCountdown({ endsAt, className = '', prefix = 'Ends in', onExpire }: SaleCountdownProps) {
    // null until mounted, so server and client render the same markup (no hydration mismatch).
    const [now, setNow] = useState<number | null>(null);

    useEffect(() => {
        const tick = () => setNow(Date.now());
        const first = setTimeout(tick, 0);
        const id = setInterval(tick, 1000);
        return () => {
            clearTimeout(first);
            clearInterval(id);
        };
    }, []);

    const remaining = now === null ? null : endsAt - now;
    const expired = remaining !== null && remaining <= 0;

    useEffect(() => {
        if (expired) onExpire?.();
    }, [expired, onExpire]);

    if (remaining === null || expired) return null;

    return (
        <span className={className} suppressHydrationWarning>
            {prefix} <span className="tabular-nums">{formatRemaining(remaining)}</span>
        </span>
    );
}
