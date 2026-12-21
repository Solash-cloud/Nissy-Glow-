import React, {useEffect, useState} from 'react';
import {Minus, Plus, ShoppingBag, Tag, Trash2, Truck, X} from 'lucide-react';
import type {CartItem, PublicProduct, QuantityPromo, ResolvedSeason, ShippingZone} from '../types';
import {formatLempiras, getDiscountedPrice} from '../lib/api';
import {ANNIVERSARY_COUPONS} from '../lib/seasonalTheme';
import {calculateCartQuote} from '../lib/storeService';
import {SmartImage} from './SmartImage';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  products: PublicProduct[];
  quantityPromos: QuantityPromo[];
  shippingZones: ShippingZone[];
  freeShippingThreshold: number;
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  couponCode: string;
  onChangeCoupon: (code: string) => void;
  onUpdateQuantity: (productId: string, quantity: number) => void;
  onRemoveItem: (productId: string) => void;
  onProceedToCheckout: () => void;
  season?: ResolvedSeason;
}

interface QuoteResponse {
  errors: string[];
  subtotal: number;
  discountTotal: number;
  quantityDiscountTotal: number;
  couponDiscountTotal: number;
  shippingCost: number;
  total: number;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  products,
  quantityPromos,
  shippingZones,
  freeShippingThreshold,
  selectedZoneId,
  onSelectZone,
  couponCode,
  onChangeCoupon,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  season = 'clasico',
}) => {
  const [couponInput, setCouponInput] = useState(couponCode);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState('');

  useEffect(() => {
    setCouponInput(couponCode);
  }, [couponCode]);

  useEffect(() => {
    if (!isOpen || items.length === 0) {
      setQuote(null);
      setQuoteError('');
      return;
    }
    const zoneId = selectedZoneId || shippingZones[0]?.id || '';
    if (!zoneId) return;

    let cancelled = false;
    calculateCartQuote({
      items: items.map((i) => ({productId: i.product.id, quantity: i.quantity})),
      couponCode,
      shippingZoneId: zoneId,
      products,
      shippingZones,
      quantityPromos,
      freeShippingThreshold,
      resolvedSeason: season,
    })
      .then((res) => {
        if (cancelled) return;
        setQuote(res);
        setQuoteError(res.errors[0] || '');
      })
      .catch((err) => {
        if (!cancelled) setQuoteError(err instanceof Error ? err.message : '');
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, items, couponCode, selectedZoneId, shippingZones, products, quantityPromos, freeShippingThreshold, season]);

  if (!isOpen) return null;

  const localSubtotal = items.reduce(
    (sum, i) => sum + getDiscountedPrice(i.product.salePrice, i.product.discountPercent) * i.quantity,
    0
  );
  const displayTotal = quote ? quote.total : localSubtotal;
  const remainingForFreeShipping =
    freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - localSubtotal) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
      <div className="relative flex h-full w-full max-w-md flex-col bg-[#FFFDFD] shadow-2xl border-l border-[#EFE3E6]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFE3E6] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#B85A74]" />
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Tu Carrito
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {items.length > 0 && freeShippingThreshold > 0 && (
          <div className="border-b border-[#F3E5E9] bg-[#FDF7F9] px-5 py-2.5 text-xs text-[#6E5A61] flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#C59B5F] shrink-0" />
            {remainingForFreeShipping > 0 ? (
              <span>
                Te faltan{' '}
                <strong className="font-mono text-[#B85A74]">
                  {formatLempiras(remainingForFreeShipping)}
                </strong>{' '}
                para envío gratis a domicilio.
              </span>
            ) : (
              <span className="font-medium text-[#266B48]">
                Has alcanzado el monto para envío gratis a domicilio.
              </span>
            )}
          </div>
        )}

        {/* Items list */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-16 h-16 rounded-full bg-[#FDF3F5] flex items-center justify-center text-[#C59B5F]">
                <ShoppingBag className="w-7 h-7" />
              </div>
              <h3 className="mt-4 font-editorial text-2xl font-semibold text-[#2D2226]">
                Tu carrito está vacío
              </h3>
              <p className="mt-1 text-sm text-[#6E5A61] max-w-xs">
                Explora nuestras categorías y agrega tus productos favoritos.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const unitPrice = getDiscountedPrice(
                item.product.salePrice,
                item.product.discountPercent
              );
              return (
                <div
                  key={item.product.id}
                  className="flex gap-3.5 border-b border-[#F3E7EA] pb-4"
                >
                  <SmartImage
                    src={item.product.images[0] || ''}
                    alt={item.product.name}
                    referrerPolicy="no-referrer"
                    className="w-20 h-20 rounded-xl object-cover bg-[#FAF4F6] border border-[#EFE3E6] shrink-0"
                    fallback={
                      <div className="w-20 h-20 rounded-xl bg-[#FAF4F6] border border-[#EFE3E6] flex items-center justify-center text-[10px] text-[#9C868E] shrink-0">
                        Sin foto
                      </div>
                    }
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-semibold text-[#2D2226] line-clamp-2">
                        {item.product.name}
                      </h4>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product.id)}
                        aria-label={`Eliminar ${item.product.name}`}
                        className="p-1 text-[#9C868E] hover:text-[#993333] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[#6E5A61] tabular-nums">
                      {formatLempiras(unitPrice)} c/u · Disp: {item.product.stock}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <div className="inline-flex items-center rounded-lg border border-[#E2D4D8] bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.product.id, item.quantity - 1)
                          }
                          aria-label="Restar unidad"
                          className="p-1.5 text-[#57464C] hover:text-[#2D2226] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(
                              item.product.id,
                              Math.min(item.product.stock, item.quantity + 1)
                            )
                          }
                          aria-label="Sumar unidad"
                          className="p-1.5 text-[#57464C] hover:text-[#2D2226] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="font-mono text-sm font-semibold text-[#2D2226] tabular-nums">
                        {formatLempiras(unitPrice * item.quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Totals & Checkout */}
        {items.length > 0 && (
          <div className="border-t border-[#EFE3E6] bg-[#FDF9FA] px-5 py-4 space-y-3">
            {/* Shipping zone selector */}
            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Zona o método de entrega
              </label>
              <select
                value={selectedZoneId || shippingZones[0]?.id || ''}
                onChange={(e) => onSelectZone(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs text-[#2D2226]"
              >
                {shippingZones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name} ({z.cost === 0 ? 'Gratis' : formatLempiras(z.cost)})
                  </option>
                ))}
              </select>
            </div>

            {/* Anniversary May 5 quick coupon helper */}
            {season === 'aniversario' && (
              <div className="rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--ng-accent-ink)]">
                  Cupones Aniversario · 5 de Mayo (clic para aplicar)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ANNIVERSARY_COUPONS.map((c) => (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setCouponInput(c.code);
                        onChangeCoupon(c.code);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                        couponCode === c.code
                          ? 'border-[var(--ng-accent)] bg-[var(--ng-accent)] text-white'
                          : 'border-[var(--ng-gold-border)] bg-white text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)]'
                      }`}
                    >
                      {c.code} ({c.badge})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Coupon code */}
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Código de cupón"
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white pl-8 pr-3 py-2 text-xs text-[#2D2226] uppercase"
                />
              </div>
              <button
                type="button"
                onClick={() => onChangeCoupon(couponInput.trim())}
                className="rounded-lg border border-[#D4AF7A] bg-white px-3 py-2 text-xs font-medium text-[#7D3A4F] hover:bg-[#FDF3F5] cursor-pointer"
              >
                Aplicar
              </button>
              {couponCode && (
                <button
                  type="button"
                  onClick={() => {
                    setCouponInput('');
                    onChangeCoupon('');
                  }}
                  className="rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-2 text-xs font-medium text-[#6E5A61] hover:bg-[#FAF5F6] cursor-pointer"
                >
                  Quitar
                </button>
              )}
            </div>

            {quoteError && (
              <p className="text-xs text-[#993333] font-medium">{quoteError}</p>
            )}
            {!quoteError &&
              couponCode &&
              quote &&
              quote.couponDiscountTotal === 0 &&
              quote.quantityDiscountTotal > 0 && (
                <p className="text-[11px] text-[#6E5A61]">
                  El descuento por cantidad ya aplicado te ahorra más que el cupón (no acumulable).
                </p>
              )}

            <div className="space-y-1 text-xs text-[#57464C] pt-1">
              <div className="flex justify-between">
                <span>Subtotal productos</span>
                <span className="font-mono tabular-nums">
                  {formatLempiras(quote ? quote.subtotal : localSubtotal)}
                </span>
              </div>
              {quote && quote.discountTotal > 0 && (
                <div className="flex justify-between text-[#266B48]">
                  <span>Descuentos en productos</span>
                  <span className="font-mono tabular-nums">
                    -{formatLempiras(quote.discountTotal)}
                  </span>
                </div>
              )}
              {quote && quote.quantityDiscountTotal > 0 && (
                <div className="flex justify-between text-[#266B48]">
                  <span>Descuento por cantidad</span>
                  <span className="font-mono tabular-nums">
                    -{formatLempiras(quote.quantityDiscountTotal)}
                  </span>
                </div>
              )}
              {quote && quote.couponDiscountTotal > 0 && (
                <div className="flex justify-between text-[#266B48]">
                  <span>Cupón ({couponCode})</span>
                  <span className="font-mono tabular-nums">
                    -{formatLempiras(quote.couponDiscountTotal)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Costo de envío</span>
                <span className="font-mono tabular-nums">
                  {quote ? (quote.shippingCost === 0 ? 'Gratis' : formatLempiras(quote.shippingCost)) : '—'}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#EFE3E6] pt-2 text-sm font-semibold text-[#2D2226]">
                <span>Total estimado</span>
                <span className="font-mono text-base text-[#B85A74] tabular-nums">
                  {formatLempiras(displayTotal)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full rounded-xl bg-[#B85A74] py-3 text-sm font-semibold text-white hover:bg-[#9E4860] transition-colors cursor-pointer"
            >
              Finalizar compra
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
