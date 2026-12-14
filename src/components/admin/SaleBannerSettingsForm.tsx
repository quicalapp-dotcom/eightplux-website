'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { saveSaleBanner, subscribeToSaleBanner } from '@/lib/firebase/sales';
import { toMillis } from '@/lib/pricing';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/datetimeLocal';

interface BannerForm {
    isActive: boolean;
    message: string;
    endsAt: string;
    linkUrl: string;
    linkText: string;
}

const EMPTY: BannerForm = { isActive: false, message: '', endsAt: '', linkUrl: '/shop', linkText: 'Shop now' };

/** Admin editor for the storefront's site-wide sale countdown strip (settings/saleBanner). */
export default function SaleBannerSettingsForm({ suggestedEnd }: { suggestedEnd?: string }) {
    const [form, setForm] = useState<BannerForm>(EMPTY);
    const [loaded, setLoaded] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => subscribeToSaleBanner((banner) => {
        if (banner) {
            setForm({
                isActive: banner.isActive,
                message: banner.message || '',
                endsAt: toDateTimeLocal(toMillis(banner.endsAt)),
                linkUrl: banner.linkUrl || '',
                linkText: banner.linkText || '',
            });
        }
        setLoaded(true);
    }), []);

    const set = (patch: Partial<BannerForm>) => setForm((f) => ({ ...f, ...patch }));

    const handleSave = async () => {
        if (form.isActive && !form.message.trim()) {
            alert('Add a banner message before turning it on.');
            return;
        }
        setSaving(true);
        try {
            await saveSaleBanner({
                isActive: form.isActive,
                message: form.message.trim(),
                endsAt: fromDateTimeLocal(form.endsAt),
                linkUrl: form.linkUrl.trim(),
                linkText: form.linkText.trim(),
            });
            alert('Banner saved.');
        } catch (error) {
            console.error('Error saving sale banner:', error);
            alert('Failed to save banner. Make sure your account has admin rights and the latest Firestore rules are deployed.');
        } finally {
            setSaving(false);
        }
    };

    const inputClass = 'w-full p-2 bg-gray-50 border border-gray-200 rounded-md text-black';
    const labelClass = 'text-xs uppercase font-bold text-gray-500';

    if (!loaded) return <Loader2 className="w-5 h-5 animate-spin" />;

    return (
        <div className="bg-white p-6 rounded-lg border border-gray-200 space-y-4">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-lg font-medium">Site-wide countdown banner</h2>
                    <p className="text-xs text-gray-500">A red strip at the bottom of every shop page. It hides itself when the countdown ends.</p>
                </div>
                <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} className="w-4 h-4" />
                    Show banner
                </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2 md:col-span-2">
                    <label className={labelClass}>Message</label>
                    <input value={form.message} onChange={(e) => set({ message: e.target.value })} placeholder="Festive Sale: up to 30% off" className={inputClass} />
                </div>
                <div className="space-y-2">
                    <label className={labelClass}>Countdown ends</label>
                    <input type="datetime-local" value={form.endsAt} onChange={(e) => set({ endsAt: e.target.value })} className={inputClass} />
                    {suggestedEnd && suggestedEnd !== form.endsAt && (
                        <button type="button" onClick={() => set({ endsAt: suggestedEnd })} className="text-xs underline text-gray-600">
                            Use the sale end time above
                        </button>
                    )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <label className={labelClass}>Link</label>
                        <input value={form.linkUrl} onChange={(e) => set({ linkUrl: e.target.value })} placeholder="/shop" className={inputClass} />
                    </div>
                    <div className="space-y-2">
                        <label className={labelClass}>Link text</label>
                        <input value={form.linkText} onChange={(e) => set({ linkText: e.target.value })} placeholder="Shop now" className={inputClass} />
                    </div>
                </div>
            </div>

            {form.isActive && form.message && (
                <div className="bg-[#C72f32] text-white text-center px-4 py-3 text-[10px] font-bold uppercase tracking-[0.2em]">
                    {form.message} {form.endsAt && '· Ends in 2d 04:13:09'} {form.linkUrl && <span className="ml-3 underline">{form.linkText || 'Shop now'}</span>}
                </div>
            )}

            <div className="flex justify-end">
                <button type="button" onClick={handleSave} disabled={saving} className="px-6 py-3 bg-black text-white rounded-md text-sm font-bold uppercase tracking-widest flex items-center gap-2 disabled:opacity-50">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save banner
                </button>
            </div>
        </div>
    );
}
