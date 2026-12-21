import React from 'react';
import {CreditCard, Minus, Plus, Trash2} from 'lucide-react';
import type {CashRegisterSession, PosPaymentMethod} from '../../../types';
import {formatLempiras} from '../../../lib/api';
import {
  type PosCartLine,
  type PosCartTotals,
  type PosCheckoutState,
  getPosUnitEffectivePrice,
} from './posTypes';

interface PosCartTicketPanelProps {
  cart: PosCartLine[];
  totals: PosCartTotals;
  checkout: PosCheckoutState;
  openSession: CashRegisterSession | null;
  checkoutBusy: boolean;
  onChangeQuantity: (productId: string, delta: number) => void;
  onChangeLineDiscount: (productId: string, discount: number) => void;
  onRemoveLine: (productId: string) => void;
  onClearCart: () => void;
  onChangeCheckout: (next: PosCheckoutState) => void;
  onCompleteSale: () => void;
}

export const PosCartTicketPanel: React.FC<PosCartTicketPanelProps> = ({
  cart,
  totals,
  checkout,
  openSession,
  checkoutBusy,
  onChangeQuantity,
  onChangeLineDiscount,
  onRemoveLine,
  onClearCart,
  onChangeCheckout,
  onCompleteSale,
}) => {
  return (
    <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4 sticky top-20">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-3">
        <div>
          <h2 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Ticket de Venta ({totals.unitsCount} uds)
          </h2>
          <p className="text-[11px] text-[#6E5A61]">
            Descuento automático del inventario central
          </p>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            className="text-xs text-[#993333] hover:underline cursor-pointer"
          >
            Vaciar
          </button>
        )}
      </div>

      {/* Cart Lines */}
      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
        {cart.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E2D4D8] bg-[#FDF9FA] p-6 text-center text-xs text-[#6E5A61]">
            Escanea un código de barras o selecciona productos del catálogo para agregarlos al carrito.
          </div>
        ) : (
          cart.map((line) => {
            const effUnit = getPosUnitEffectivePrice(line.product);
            const lineNet = Math.max(
              0,
              Math.round((effUnit * line.quantity - line.itemDiscount) * 100) / 100
            );
            return (
              <div
                key={line.product.id}
                className="rounded-lg border border-[#EFE3E6] bg-[#FFFDFD] p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#2D2226] truncate">
                      {line.product.name}
                    </div>
                    <div className="text-[10px] font-mono text-[#6E5A61]">
                      {formatLempiras(effUnit)} c/u · Disp: {line.product.stock}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveLine(line.product.id)}
                    aria-label="Quitar producto"
                    className="text-[#993333] p-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-lg border border-[#E2D4D8] bg-white">
                    <button
                      type="button"
                      onClick={() => onChangeQuantity(line.product.id, -1)}
                      className="px-2 py-1 text-[#57464C] hover:bg-[#F7EEF1] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="px-2.5 font-mono font-semibold tabular-nums">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeQuantity(line.product.id, 1)}
                      className="px-2 py-1 text-[#57464C] hover:bg-[#F7EEF1] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-1 text-[10px] text-[#6E5A61]">
                    <span>Dto. L</span>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={line.itemDiscount || ''}
                      onChange={(e) =>
                        onChangeLineDiscount(
                          line.product.id,
                          Math.max(0, Number(e.target.value || 0))
                        )
                      }
                      placeholder="0"
                      className="w-16 rounded border border-[#E2D4D8] px-1.5 py-1 text-right font-mono tabular-nums"
                    />
                  </label>

                  <span className="font-mono font-bold text-[#2D2226] tabular-nums">
                    {formatLempiras(lineNet)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Customer & Global Discount */}
      <div className="grid grid-cols-2 gap-2 border-t border-[#EFE3E6] pt-3 text-xs">
        <input
          value={checkout.customerName}
          onChange={(e) =>
            onChangeCheckout({...checkout, customerName: e.target.value})
          }
          placeholder="Cliente (ej. Consumidor Final)"
          className="col-span-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
        />
        <input
          value={checkout.customerPhone}
          onChange={(e) =>
            onChangeCheckout({...checkout, customerPhone: e.target.value})
          }
          placeholder="Teléfono (opcional)"
          className="rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
        />
        <input
          value={checkout.customerRtn}
          onChange={(e) =>
            onChangeCheckout({...checkout, customerRtn: e.target.value})
          }
          placeholder="RTN cliente (opcional)"
          className="rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs font-mono"
        />
        <div className="col-span-2 flex items-center justify-between gap-2">
          <label className="text-[11px] font-medium text-[#57464C]">
            Descuento adicional global (L):
          </label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={checkout.globalDiscount}
            onChange={(e) =>
              onChangeCheckout({...checkout, globalDiscount: e.target.value})
            }
            placeholder="0.00"
            className="w-28 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-right font-mono tabular-nums text-xs"
          />
        </div>
      </div>

      {/* Payment Method */}
      <div className="space-y-2.5 border-t border-[#EFE3E6] pt-3">
        <div className="text-xs font-semibold text-[#57464C]">Método de pago</div>
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              {id: 'efectivo', label: 'Efectivo'},
              {id: 'tarjeta', label: 'Tarjeta'},
              {id: 'transferencia', label: 'Transf.'},
              {id: 'otro', label: 'Otro'},
            ] as {id: PosPaymentMethod; label: string}[]
          ).map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() =>
                onChangeCheckout({...checkout, paymentMethod: pm.id})
              }
              className={`rounded-lg border py-2 text-[11px] font-semibold cursor-pointer ${
                checkout.paymentMethod === pm.id
                  ? 'border-[#B85A74] bg-[#B85A74] text-white'
                  : 'border-[#E2D4D8] bg-white text-[#57464C] hover:border-[#B85A74]'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>

        {checkout.paymentMethod === 'efectivo' && (
          <div className="space-y-2 rounded-lg border border-[#EFE3E6] bg-[#FDF9FA] p-3">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#57464C]">
                Efectivo recibido (L):
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={checkout.amountReceived}
                onChange={(e) =>
                  onChangeCheckout({...checkout, amountReceived: e.target.value})
                }
                placeholder={String(totals.total)}
                className="w-32 rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onChangeCheckout({
                    ...checkout,
                    amountReceived: String(totals.total),
                  })
                }
                className="rounded border border-[#D4AF7A] bg-white px-2 py-1 text-[10px] font-semibold text-[#7D3A4F] cursor-pointer"
              >
                Exacto
              </button>
              {[100, 200, 500, 1000].map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() =>
                    onChangeCheckout({...checkout, amountReceived: String(b)})
                  }
                  className="rounded border border-[#E2D4D8] bg-white px-2 py-1 text-[10px] font-mono font-semibold text-[#2D2226] cursor-pointer"
                >
                  L {b}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-xs pt-1 border-t border-[#EFE3E6]">
              <span className="font-medium text-[#57464C]">Cambio a devolver:</span>
              <span className="font-mono text-sm font-bold text-[#266B48] tabular-nums">
                {formatLempiras(totals.change)}
              </span>
            </div>
          </div>
        )}

        <input
          value={checkout.saleNotes}
          onChange={(e) =>
            onChangeCheckout({...checkout, saleNotes: e.target.value})
          }
          placeholder="Nota opcional del ticket..."
          className="w-full rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
        />
      </div>

      {/* Totals & Submit */}
      <div className="border-t border-[#EFE3E6] pt-3 space-y-1.5 text-xs">
        <div className="flex justify-between text-[#6E5A61]">
          <span>Subtotal</span>
          <span className="font-mono tabular-nums">
            {formatLempiras(totals.grossSubtotal)}
          </span>
        </div>
        {totals.totalDiscount > 0 && (
          <div className="flex justify-between text-[#266B48]">
            <span>Descuentos</span>
            <span className="font-mono tabular-nums">
              -{formatLempiras(totals.totalDiscount)}
            </span>
          </div>
        )}
        <div className="flex justify-between text-base font-bold text-[#2D2226] pt-1">
          <span>Total a cobrar</span>
          <span className="font-mono text-xl text-[#B85A74] tabular-nums">
            {formatLempiras(totals.total)}
          </span>
        </div>
      </div>

      <button
        type="button"
        disabled={checkoutBusy || cart.length === 0 || !openSession}
        onClick={onCompleteSale}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D2226] py-3 text-sm font-semibold text-white hover:bg-[#443439] disabled:opacity-50 cursor-pointer"
      >
        <CreditCard className="w-4 h-4 text-[#D4AF7A]" />
        <span>
          {checkoutBusy
            ? 'Procesando cobro...'
            : !openSession
            ? 'Abre caja arriba para cobrar'
            : 'Cobrar e imprimir comprobante'}
        </span>
      </button>
    </div>
  );
};
