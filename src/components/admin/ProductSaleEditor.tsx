'use client';

import { Timestamp } from 'firebase/firestore';
import type { ProductSale } from '@/types';
import { roundMoney, toMillis } from '@/lib/pricing';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/datetimeLocal';

export interface SaleFormState {
    enabled: boolean;
    price: string;
    startsAt: string;
    endsAt: string;
    label: string;
    saleId?: string;
}

export function saleFormFromProduct(sale: ProductSale | null | undefined): SaleFormState {
    if (!sale) return { enabled: false, price: '', startsAt: '', endsAt: '', label: 'Festive Sale' };
    return {
        enabled: true,
        price: String(sale.price),
        startsAt: toDateTimeLocal(toMillis(sale.startsAt)),
        endsAt: toDateTimeLocal(toMillis(sale.endsAt)),
        label: sale.label || '',
        saleId: sale.saleId,
    };
}

/** Validates the form and builds the Firestore value. Returns an error message on failure. */
export function buildSale(form: SaleFormState, regularPrice: number): { sale: ProductSale | null } | { error: string } {
    if (!form.enabled) return { sale: null };

    const price = parseFloat(form.price);
    if (!Number.isFinite(price) || price <= 0) return { error: 'Enter a valid sale price.' };
    if (price >= regularPrice) return { error: 'Sale price must be lower than the regular price.' };

    const ends = fromDateTimeLocal(form.endsAt);
    if (!ends) return { error: 'Choose when the sale ends.' };
    if (ends.getTime() <= Date.now()) return { error: 'Sale end time must be in the future.' };

    const starts = fromDateTimeLocal(form.startsAt);
    if (starts && starts >= ends) return { error: 'Sale start must be before the end.' };

    const sale: ProductSale = {
        price: roundMoney(price),
        startsAt: starts ? Timestamp.fromDate(starts) : null,
        endsAt: Timestamp.fromDate(ends),
        label: form.label.trim() || 'Sale',
    };
    if (form.saleId) sale.saleId = form.saleId;
    return { sale };
}

interface Props {
    form: SaleFormState;
    onChange: (form: SaleFormState) => void;
    regularPrice: number;
}

export default function ProductSaleEditor({ form, onChange, regularPrice }: Props) {
    const set = (patch: Partial<SaleFormState>) => onChange({ ...form, ...patch });
    const salePrice = parseFloat(form.price);
    const percent =
        regularPrice > 0 && Number.isFinite(salePrice) && salePrice < regularPrice
            ? Math.round((1 - salePrice / regularPrice) * 100)
            : '';

    const inputClass = 'w-full p-2 bg-gray-50 border border-gray-200 rounded-md text-black';
    const labelClass = 'text-xs uppercase font-bold text-gray-500';

    return (
        <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-4 text-black">
            <div className="flex items-center justify-between">
                <h2 className="text-lg font-medium text-black">Discount / Sale</h2>
                <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                        type="checkbox"
                        checked={form.enabled}
                        onChange={(e) => set({ enabled: e.target.checked })}
                        className="w-4 h-4 text-black border-gray-300 rounded focus:ring-black"
                    />
                    On sale
                </label>
            </div>

            {form.saleId && form.enabled && (
                <p className="text-xs text-gray-500">
                    Part of a bulk sale from <span className="font-bold">Festive Sale</span>. Changes here apply to this product only.
                </p>
            )}

            {form.enabled && (
                <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                            <label className={labelClass}>Sale price (USD)</label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.price}
                                onChange={(e) => set({ price: e.target.value })}
                                className={inputClass}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={labelClass}>Or % off</label>
                            <input
                                type="number"
                                min="1"
                                max="99"
                                value={percent}
                                onChange={(e) => {
                                    const pct = parseFloat(e.target.value);
                                    if (Number.isFinite(pct) && pct > 0 && pct < 100) {
                                        set({ price: String(roundMoney(regularPrice * (1 - pct / 100))) });
                                    } else {
                                        set({ price: '' });
                                    }
                                }}
                                className={inputClass}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={labelClass}>Label</label>
                            <input
                                value={form.label}
                                onChange={(e) => set({ label: e.target.value })}
                                placeholder="Festive Sale"
                                className={inputClass}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={labelClass}>Starts (optional)</label>
                            <input
                                type="datetime-local"
                                value={form.startsAt}
                                onChange={(e) => set({ startsAt: e.target.value })}
                                className={inputClass}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className={labelClass}>Ends</label>
                            <input
                                type="datetime-local"
                                required
                                value={form.endsAt}
                                onChange={(e) => set({ endsAt: e.target.value })}
                                className={inputClass}
                            />
                        </div>
                    </div>
                    <p className="text-xs text-gray-500">
                        Shoppers see the regular price crossed out and a countdown. When the end time passes, the price
                        reverts to ${regularPrice.toFixed(2)} automatically; nothing needs to be changed back. Times are in
                        your local time zone.
                    </p>
                </>
            )}
        </div>
    );
}
