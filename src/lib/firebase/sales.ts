import { doc, onSnapshot, setDoc, serverTimestamp, Timestamp, writeBatch, Unsubscribe } from 'firebase/firestore';
import { db } from './config';
import type { Collection, Product, ProductSale, SaleBannerSettings, SubCollection } from '@/types';
import { roundMoney } from '@/lib/pricing';

// Firestore allows 500 writes per batch.
const BATCH_SIZE = 450;

async function batchUpdateProducts(ids: string[], data: Record<string, unknown>): Promise<void> {
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        for (const id of ids.slice(i, i + BATCH_SIZE)) {
            batch.update(doc(db, 'products', id), { ...data, updatedAt: serverTimestamp() });
        }
        await batch.commit();
    }
}

export interface BulkSaleInput {
    label: string;
    percentOff: number;
    startsAt: Date | null;
    endsAt: Date;
}

/** Sale price for a % off, rounded to cents. */
export function discountedPrice(price: number, percentOff: number): number {
    return roundMoney(price * (1 - percentOff / 100));
}

/**
 * Writes a per-product `sale` onto every given product. Each product gets its own
 * sale price (its price minus percentOff), all sharing one saleId so they can be
 * ended together later.
 */
export async function applyBulkSale(products: Product[], input: BulkSaleInput): Promise<string> {
    const saleId = `sale_${Date.now()}`;
    const startsAt = input.startsAt ? Timestamp.fromDate(input.startsAt) : null;
    const endsAt = Timestamp.fromDate(input.endsAt);

    for (let i = 0; i < products.length; i += BATCH_SIZE) {
        const batch = writeBatch(db);
        for (const product of products.slice(i, i + BATCH_SIZE)) {
            const sale: ProductSale = {
                price: discountedPrice(Number(product.price) || 0, input.percentOff),
                startsAt,
                endsAt,
                label: input.label,
                saleId,
            };
            batch.update(doc(db, 'products', product.id), { sale, updatedAt: serverTimestamp() });
        }
        await batch.commit();
    }
    return saleId;
}

/** Removes the sale from the given products (prices go back to regular immediately). */
export function removeSales(productIds: string[]): Promise<void> {
    return batchUpdateProducts(productIds, { sale: null });
}

/** Changes the end time for every product in a group. */
export function updateSalesEnd(productIds: string[], endsAt: Date): Promise<void> {
    return batchUpdateProducts(productIds, { 'sale.endsAt': Timestamp.fromDate(endsAt) });
}

/** Does this product belong to the collection (directly, via the collection's list, or via a sub-collection)? */
export function productInCollection(product: Product, collection: Collection, subCollections: SubCollection[]): boolean {
    if (product.collectionId === collection.id) return true;
    if (collection.products?.includes(product.id)) return true;
    const sub = subCollections.find((sc) => sc.id === product.subCollectionId);
    return sub?.collectionId === collection.id;
}

// ---- Site-wide banner (settings/saleBanner) ----

const bannerRef = () => doc(db, 'settings', 'saleBanner');

export function subscribeToSaleBanner(callback: (banner: SaleBannerSettings | null) => void): Unsubscribe {
    return onSnapshot(
        bannerRef(),
        (snap) => callback(snap.exists() ? (snap.data() as SaleBannerSettings) : null),
        (error) => {
            console.error('Error loading sale banner:', error);
            callback(null);
        }
    );
}

export function saveSaleBanner(banner: Omit<SaleBannerSettings, 'endsAt'> & { endsAt: Date | null }): Promise<void> {
    return setDoc(bannerRef(), {
        ...banner,
        endsAt: banner.endsAt ? Timestamp.fromDate(banner.endsAt) : null,
        updatedAt: serverTimestamp(),
    });
}
