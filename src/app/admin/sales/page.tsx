'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Tag, Trash2, Clock } from 'lucide-react';
import { subscribeToProducts } from '@/lib/firebase/products';
import { subscribeToCollections } from '@/lib/firebase/collections';
import { subscribeToSubCollections } from '@/lib/firebase/subCollections';
import { applyBulkSale, discountedPrice, productInCollection, removeSales, updateSalesEnd } from '@/lib/firebase/sales';
import { toMillis } from '@/lib/pricing';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/datetimeLocal';
import SaleBannerSettingsForm from '@/components/admin/SaleBannerSettingsForm';
import type { Collection, Product, SubCollection } from '@/types';

type Scope = 'all' | 'collections' | 'subCollections' | 'products';

interface SaleGroup {
    key: string;
    label: string;
    products: Product[];
    startsAt: number | null;
    endsAt: number | null;
}

const inputClass = 'w-full p-2 bg-gray-50 border border-gray-200 rounded-md text-black';
const labelClass = 'text-xs uppercase font-bold text-gray-500';

function statusOf(group: SaleGroup, now: number): { text: string; className: string } {
    if (group.endsAt !== null && group.endsAt <= now) return { text: 'Ended', className: 'bg-gray-100 text-gray-500' };
    if (group.startsAt !== null && group.startsAt > now) return { text: 'Scheduled', className: 'bg-yellow-50 text-yellow-700' };
    return { text: 'Live', className: 'bg-green-50 text-green-700' };
}

export default function FestiveSalePage() {
    const [products, setProducts] = useState<Product[]>([]);
    const [collections, setCollections] = useState<Collection[]>([]);
    const [subCollections, setSubCollections] = useState<SubCollection[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);

    // Bulk form
    const [label, setLabel] = useState('Festive Sale');
    const [percentOff, setPercentOff] = useState('20');
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');
    const [scope, setScope] = useState<Scope>('all');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [search, setSearch] = useState('');
    const [skipExisting, setSkipExisting] = useState(true);
    const [extendTo, setExtendTo] = useState<Record<string, string>>({});

    useEffect(() => {
        const unsubs = [
            subscribeToProducts((data) => { setProducts(data); setLoading(false); }),
            subscribeToCollections(setCollections),
            subscribeToSubCollections(setSubCollections),
        ];
        return () => unsubs.forEach((u) => u());
    }, []);

    const now = Date.now();
    const hasLiveOrScheduledSale = (p: Product) => {
        const end = toMillis(p.sale?.endsAt);
        return !!p.sale && end !== null && end > now;
    };

    const targets = useMemo(() => {
        let list: Product[];
        switch (scope) {
            case 'all': list = products; break;
            case 'collections':
                list = products.filter((p) => collections.some((c) => selected.has(c.id) && productInCollection(p, c, subCollections)));
                break;
            case 'subCollections': list = products.filter((p) => p.subCollectionId && selected.has(p.subCollectionId)); break;
            case 'products': list = products.filter((p) => selected.has(p.id)); break;
        }
        return skipExisting ? list.filter((p) => !hasLiveOrScheduledSale(p)) : list;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scope, selected, products, collections, subCollections, skipExisting]);

    const groups = useMemo(() => {
        const map = new Map<string, SaleGroup>();
        for (const p of products) {
            if (!p.sale) continue;
            const key = p.sale.saleId || 'individual';
            const group = map.get(key) || {
                key,
                label: key === 'individual' ? 'Individual product sales' : p.sale.label || 'Sale',
                products: [],
                startsAt: toMillis(p.sale.startsAt),
                endsAt: toMillis(p.sale.endsAt),
            };
            group.products.push(p);
            map.set(key, group);
        }
        return [...map.values()].sort((a, b) => (b.endsAt || 0) - (a.endsAt || 0));
    }, [products]);

    const toggle = (id: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const handleApply = async () => {
        const pct = parseFloat(percentOff);
        const end = fromDateTimeLocal(endsAt);
        const start = fromDateTimeLocal(startsAt);
        if (!label.trim()) return alert('Give the sale a name.');
        if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) return alert('Discount must be between 1 and 99%.');
        if (!end || end.getTime() <= Date.now()) return alert('Choose an end time in the future.');
        if (start && start >= end) return alert('Start must be before the end.');
        if (targets.length === 0) return alert('No products selected.');
        if (!confirm(`Apply ${pct}% off to ${targets.length} product(s) until ${end.toLocaleString()}?`)) return;

        setBusy(true);
        try {
            await applyBulkSale(targets, { label: label.trim(), percentOff: pct, startsAt: start, endsAt: end });
            setSelected(new Set());
            alert(`Sale applied to ${targets.length} product(s).`);
        } catch (error) {
            console.error('Bulk sale failed:', error);
            alert('Failed to apply sale. Some products may have been updated; check the list below.');
        } finally {
            setBusy(false);
        }
    };

    const handleEnd = async (group: SaleGroup) => {
        if (!confirm(`Remove "${group.label}" from ${group.products.length} product(s)? Prices go back to normal immediately.`)) return;
        setBusy(true);
        try { await removeSales(group.products.map((p) => p.id)); }
        catch (error) { console.error(error); alert('Failed to remove sale.'); }
        finally { setBusy(false); }
    };

    const handleExtend = async (group: SaleGroup) => {
        const end = fromDateTimeLocal(extendTo[group.key] || '');
        if (!end || end.getTime() <= Date.now()) return alert('Choose a new end time in the future.');
        setBusy(true);
        try { await updateSalesEnd(group.products.map((p) => p.id), end); }
        catch (error) { console.error(error); alert('Failed to update end time.'); }
        finally { setBusy(false); }
    };

    if (loading) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 animate-spin" /></div>;

    const pickList: { id: string; name: string }[] =
        scope === 'collections' ? collections.map((c) => ({ id: c.id, name: c.name }))
        : scope === 'subCollections' ? subCollections.map((s) => ({ id: s.id, name: s.name }))
        : scope === 'products' ? products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())).map((p) => ({ id: p.id, name: p.name }))
        : [];

    return (
        <div className="max-w-5xl mx-auto pb-20 text-black space-y-8">
            <div>
                <h1 className="text-2xl font-bold flex items-center gap-2"><Tag className="w-6 h-6" /> Festive Sale</h1>
                <p className="text-sm text-gray-500 mt-1">
                    Put many products on sale at once. Shoppers see the old price crossed out with a countdown, and prices revert automatically at the end time.
                </p>
            </div>

            {/* Bulk apply */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-5">
                <h2 className="text-lg font-medium">Start a sale</h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="space-y-2 md:col-span-2">
                        <label className={labelClass}>Sale name (shown to shoppers)</label>
                        <input value={label} onChange={(e) => setLabel(e.target.value)} className={inputClass} />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <label className={labelClass}>% off</label>
                        <input type="number" min="1" max="99" value={percentOff} onChange={(e) => setPercentOff(e.target.value)} className={inputClass} />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <label className={labelClass}>Starts (empty = now)</label>
                        <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputClass} />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                        <label className={labelClass}>Ends</label>
                        <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={inputClass} />
                    </div>
                </div>

                <div className="space-y-3">
                    <label className={labelClass}>Apply to</label>
                    <div className="flex flex-wrap gap-2">
                        {([['all', 'All products'], ['collections', 'Collections'], ['subCollections', 'Sub-collections'], ['products', 'Pick products']] as [Scope, string][]).map(([value, text]) => (
                            <button key={value} type="button" onClick={() => { setScope(value); setSelected(new Set()); }}
                                className={`px-4 py-2 rounded-md text-sm border ${scope === value ? 'bg-black text-white border-black' : 'border-gray-200 hover:border-black'}`}>
                                {text}
                            </button>
                        ))}
                    </div>
                    {scope === 'products' && (
                        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products…" className={inputClass} />
                    )}
                    {pickList.length > 0 && (
                        <div className="max-h-64 overflow-y-auto border border-gray-100 rounded-md divide-y divide-gray-50">
                            {pickList.map((item) => (
                                <label key={item.id} className="flex items-center gap-3 px-3 py-2 text-sm cursor-pointer hover:bg-gray-50">
                                    <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} className="w-4 h-4" />
                                    {item.name}
                                </label>
                            ))}
                        </div>
                    )}
                    <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={skipExisting} onChange={(e) => setSkipExisting(e.target.checked)} className="w-4 h-4" />
                        Skip products that already have a live or scheduled sale
                    </label>
                </div>

                {/* Preview */}
                <div className="border-t border-gray-100 pt-4">
                    <p className="text-sm font-medium mb-2">{targets.length} product(s) will be discounted</p>
                    {targets.length > 0 && (
                        <div className="max-h-48 overflow-y-auto text-sm divide-y divide-gray-50">
                            {targets.slice(0, 50).map((p) => (
                                <div key={p.id} className="flex justify-between py-1.5">
                                    <span>{p.name}</span>
                                    <span>
                                        <span className="line-through text-gray-400 mr-2">${Number(p.price).toFixed(2)}</span>
                                        <span className="text-red-600 font-bold">${discountedPrice(Number(p.price) || 0, parseFloat(percentOff) || 0).toFixed(2)}</span>
                                    </span>
                                </div>
                            ))}
                            {targets.length > 50 && <p className="py-1.5 text-gray-400">…and {targets.length - 50} more</p>}
                        </div>
                    )}
                </div>

                <div className="flex justify-end">
                    <button type="button" onClick={handleApply} disabled={busy || targets.length === 0}
                        className="px-6 py-3 bg-black text-white rounded-md text-sm font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-40">
                        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Apply sale
                    </button>
                </div>
            </div>

            {/* Existing sales */}
            <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-4">
                <h2 className="text-lg font-medium">Current & scheduled sales</h2>
                {groups.length === 0 && <p className="text-sm text-gray-500">No products are on sale.</p>}
                {groups.map((group) => {
                    const status = statusOf(group, now);
                    return (
                        <div key={group.key} className="border border-gray-100 rounded-md p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="font-bold">{group.label} <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] uppercase font-bold ${status.className}`}>{status.text}</span></p>
                                    <p className="text-xs text-gray-500">
                                        {group.products.length} product(s)
                                        {group.key !== 'individual' && group.endsAt !== null && <> · ends {new Date(group.endsAt).toLocaleString()}</>}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    {group.key !== 'individual' && (
                                        <>
                                            <input type="datetime-local" value={extendTo[group.key] ?? toDateTimeLocal(group.endsAt)}
                                                onChange={(e) => setExtendTo({ ...extendTo, [group.key]: e.target.value })}
                                                className="p-1.5 bg-gray-50 border border-gray-200 rounded-md text-sm" />
                                            <button type="button" onClick={() => handleExtend(group)} disabled={busy}
                                                className="px-3 py-1.5 border border-gray-200 rounded-md text-sm flex items-center gap-1 hover:border-black">
                                                <Clock className="w-4 h-4" /> Change end
                                            </button>
                                        </>
                                    )}
                                    <button type="button" onClick={() => handleEnd(group)} disabled={busy}
                                        className="px-3 py-1.5 border border-red-200 text-red-600 rounded-md text-sm flex items-center gap-1 hover:bg-red-50">
                                        <Trash2 className="w-4 h-4" /> {status.text === 'Ended' ? 'Clear' : 'End now'}
                                    </button>
                                </div>
                            </div>
                            <p className="text-xs text-gray-500 line-clamp-2">{group.products.map((p) => p.name).join(', ')}</p>
                        </div>
                    );
                })}
            </div>

            <SaleBannerSettingsForm suggestedEnd={endsAt || undefined} />
        </div>
    );
}
