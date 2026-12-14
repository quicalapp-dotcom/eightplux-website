'use client';

import { useCurrencyStore } from '@/stores/currencyStore';
import { usePriceInfo } from '@/hooks/usePriceInfo';
import type { Product } from '@/types';
import SaleCountdown from './SaleCountdown';

type PricedProduct = Pick<Product, 'price' | 'sale' | 'isSale' | 'compareAtPrice'>;

interface ProductPriceProps {
    product: PricedProduct;
    className?: string;
    /** Classes for the price when NOT on sale. */
    regularClassName?: string;
    /** Classes for the discounted price. */
    saleClassName?: string;
    /** Classes for the crossed-out original price. */
    originalClassName?: string;
    showPercent?: boolean;
    showCountdown?: boolean;
    countdownClassName?: string;
}

/**
 * Sale-aware price: discounted price + crossed-out original + optional countdown.
 * Automatically reverts to the regular price the moment the sale ends.
 */
export function ProductPrice({
    product,
    className = 'flex flex-wrap items-baseline gap-2',
    regularClassName = '',
    saleClassName = 'text-[#C72f32]',
    originalClassName = 'line-through opacity-50',
    showPercent = false,
    showCountdown = false,
    countdownClassName = 'basis-full text-[10px] uppercase tracking-widest text-[#C72f32]',
}: ProductPriceProps) {
    const { formatPrice } = useCurrencyStore();
    const info = usePriceInfo(product);
    if (!info) return null;

    if (!info.onSale || info.originalPrice === null) {
        return <span className={className}><span className={regularClassName}>{formatPrice(info.price)}</span></span>;
    }

    return (
        <span className={className}>
            <span className={saleClassName}>{formatPrice(info.price)}</span>
            <span className={originalClassName}>
                <span className="sr-only">Original price: </span>
                {formatPrice(info.originalPrice)}
            </span>
            {showPercent && info.percentOff > 0 && (
                <span className="bg-[#C72f32] text-white px-1.5 py-0.5 text-[10px] font-bold tracking-widest">
                    -{info.percentOff}%
                </span>
            )}
            {showCountdown && info.endsAt !== null && (
                <SaleCountdown endsAt={info.endsAt} className={countdownClassName} />
            )}
        </span>
    );
}

/** "Sale" / "-20%" badge that disappears when the sale ends. */
export function SaleBadge({ product, className }: { product: PricedProduct; className: string }) {
    const info = usePriceInfo(product);
    if (!info?.onSale) return null;
    return <div className={className}>{info.percentOff > 0 ? `-${info.percentOff}%` : 'Sale'}</div>;
}

interface PriceProps {
    price: number;
    className?: string;
    originalCurrency?: 'USD' | 'NGN';
}

export default function Price({ price, className = '', originalCurrency = 'USD' }: PriceProps) {
    const { currency, exchangeRate, getSymbol, formatPrice } = useCurrencyStore();
    
    // Convert price if original currency differs from selected currency
    let displayPrice = price;
    let displayCurrency = currency;
    
    // If price was set in NGN originally and user selected USD, convert
    if (originalCurrency === 'NGN' && currency === 'USD') {
        displayPrice = price / exchangeRate;
    } 
    // If price was set in USD originally and user selected NGN, convert
    else if (originalCurrency === 'USD' && currency === 'NGN') {
        displayPrice = price * exchangeRate;
    }

    return (
        <span className={className}>
            {formatPrice(price)}
        </span>
    );
}

// Static price display component for non-interactive use
export function StaticPrice({ price, currency = 'USD', exchangeRate = 1550, className = '' }: { 
    price: number; 
    currency?: 'USD' | 'NGN';
    exchangeRate?: number;
    className?: string;
}) {
    const symbol = currency === 'NGN' ? '₦' : '$';
    const convertedPrice = currency === 'NGN' ? price * exchangeRate : price;
    
    const formattedPrice = currency === 'NGN' 
        ? convertedPrice.toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
        : convertedPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    
    return (
        <span className={className}>
            {symbol}{formattedPrice}
        </span>
    );
}
