import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {Ban, FileText, Printer, Receipt, X} from 'lucide-react';
import type {InvoiceDoc, StoreSettings} from '../../types';
import {formatLempiras} from '../../lib/api';
import {getCrispLogoUrl} from '../BrandMark';
import {SmartImage} from '../SmartImage';
import {BarcodeGraphic} from './BarcodeGraphic';

interface InvoiceDocumentModalProps {
  invoice: InvoiceDoc | null;
  settings: StoreSettings | null;
  initialFormat?: 'carta' | 'ticket';
  onClose: () => void;
  onVoidInvoice?: (invoice: InvoiceDoc, reason: string) => Promise<void>;
}

const PAYMENT_LABELS: Record<string, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta POS',
  transferencia: 'Transferencia bancaria',
  otro: 'Otro método',
};

export const InvoiceDocumentModal: React.FC<InvoiceDocumentModalProps> = ({
  invoice,
  settings,
  initialFormat = 'carta',
  onClose,
  onVoidInvoice,
}) => {
  const [format, setFormat] = useState<'carta' | 'ticket'>(initialFormat);
  const [voidingOpen, setVoidingOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [busyVoid, setBusyVoid] = useState(false);

  useEffect(() => {
    setFormat(initialFormat);
    setVoidingOpen(false);
    setVoidReason('');
  }, [invoice?.id, initialFormat]);

  if (!invoice || typeof document === 'undefined') return null;

  const storeName = settings?.legalName?.trim() || settings?.storeName || 'Nissy Glow';
  const brandName = settings?.storeName || 'Nissy Glow';
  const rtn = settings?.rtn?.trim();
  const phone = settings?.phone?.trim();
  const address = settings?.address?.trim();
  const footerNote =
    settings?.invoiceFooterNote?.trim() ||
    '¡Gracias por elegir Nissy Glow! Conserve este comprobante para cambios o garantías.';
  const logoSrc = settings?.logoUrl ? getCrispLogoUrl(settings.logoUrl, true) || settings.logoUrl : '';
  const paymentDisplay = PAYMENT_LABELS[invoice.paymentMethod] || invoice.paymentMethod || 'Efectivo';

  const triggerPrint = () => {
    document.body.classList.add('ng-printing');
    const cleanup = () => {
      document.body.classList.remove('ng-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      // Fallback cleanup in environments where afterprint does not fire
      setTimeout(cleanup, 1200);
    }, 60);
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onVoidInvoice) return;
    setBusyVoid(true);
    try {
      await onVoidInvoice(invoice, voidReason || 'Anulada desde administración');
      setVoidingOpen(false);
    } finally {
      setBusyVoid(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Comprobante ${invoice.invoiceNumber}`}
      className="ng-print-portal fixed inset-0 z-[120] flex flex-col items-center justify-start bg-black/60 p-3 sm:p-6 overflow-y-auto"
    >
      {/* Controls bar (hidden on print) */}
      <div className="ng-no-print w-full max-w-3xl mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE3E6] bg-[#FFFDFD] px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-1.5 bg-[#F6ECEF] p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setFormat('carta')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              format === 'carta'
                ? 'bg-[#2D2226] text-white'
                : 'text-[#57464C] hover:text-[#2D2226]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Factura Carta / PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setFormat('ticket')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              format === 'ticket'
                ? 'bg-[#2D2226] text-white'
                : 'text-[#57464C] hover:text-[#2D2226]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Ticket POS (80mm)</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {onVoidInvoice && invoice.status === 'emitida' && (
            <button
              type="button"
              onClick={() => setVoidingOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F2CACA] bg-[#FDF0F0] px-3 py-1.5 text-xs font-semibold text-[#993333] hover:bg-[#FAE2E2] cursor-pointer whitespace-nowrap"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Anular factura</span>
            </button>
          )}
          <button
            type="button"
            onClick={triggerPrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir / Guardar PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar documento"
            className="p-1.5 rounded-lg text-[#57464C] hover:bg-[#F5EBEE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline void form (no window.prompt) */}
      {voidingOpen && invoice.status === 'emitida' && (
        <form
          onSubmit={handleConfirmVoid}
          className="ng-no-print w-full max-w-3xl mb-3 rounded-xl border border-[#F2CACA] bg-[#FDF0F0] p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            required
            value={voidReason}
            onChange={(e) => setVoidReason(e.target.value)}
            placeholder="Motivo de anulación (ej. Error de digitación, devolución cliente)..."
            className="flex-1 rounded-lg border border-[#E5B8B8] bg-white px-3 py-2 text-xs text-[#2D2226]"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVoidingOpen(false)}
              className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-medium text-[#57464C] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busyVoid}
              className="rounded-lg bg-[#993333] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7A2626] disabled:opacity-60 cursor-pointer"
            >
              {busyVoid ? 'Anulando...' : 'Confirmar anulación'}
            </button>
          </div>
        </form>
      )}

      {/* Printable Document */}
      {format === 'carta' ? (
        <div className="ng-print-sheet w-full max-w-3xl rounded-2xl border border-[#EFE3E6] bg-white p-6 sm:p-10 shadow-xl text-[#2D2226] space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#EFE3E6] pb-5">
            <div className="flex items-center gap-3.5">
              {logoSrc && (
                <div className="w-14 h-14 rounded-full overflow-hidden border border-[#D4AF7A] bg-[#FFFDFD] p-0.5 shrink-0">
                  <SmartImage src={logoSrc} alt={brandName} className="w-full h-full object-contain" />
                </div>
              )}
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#2D2226] leading-tight">
                  {brandName}
                </h2>
                {storeName !== brandName && (
                  <p className="text-xs font-medium text-[#57464C]">{storeName}</p>
                )}
                {rtn && (
                  <p className="text-xs text-[#57464C] font-mono tabular-nums">RTN: {rtn}</p>
                )}
                <p className="text-xs text-[#6E5A61]">
                  {[address, phone].filter(Boolean).join(' · ') || 'Honduras'}
                </p>
              </div>
            </div>

            <div className="text-left sm:text-right space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#B85A74]">
                Factura de Venta
              </div>
              <div className="font-mono text-lg font-bold text-[#2D2226] tabular-nums">
                {invoice.invoiceNumber}
              </div>
              <div className="text-xs text-[#6E5A61] font-mono tabular-nums">
                Emisión: {new Date(invoice.issuedAt).toLocaleString('es-HN')}
              </div>
              <div className="text-xs font-semibold">
                Estado:{' '}
                <span className={invoice.status === 'anulada' ? 'text-[#993333]' : 'text-[#266B48]'}>
                  {invoice.status === 'anulada' ? 'ANULADA' : 'EMITIDA'}
                </span>
              </div>
            </div>
          </div>

          {invoice.status === 'anulada' && (
            <div className="rounded-lg border border-[#F2CACA] bg-[#FDF0F0] px-4 py-2.5 text-xs text-[#993333]">
              <strong>Documento anulado:</strong> {invoice.voidReason || 'Sin motivo registrado'}
            </div>
          )}

          {/* Customer & Transaction Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[#7D3A4F]">Datos del cliente</div>
              <div className="font-semibold text-[#2D2226] text-sm">{invoice.customerName}</div>
              {invoice.customerRtn && (
                <div className="font-mono text-[#57464C] tabular-nums">RTN: {invoice.customerRtn}</div>
              )}
              {invoice.customerPhone && (
                <div className="font-mono text-[#57464C]">Tel: {invoice.customerPhone}</div>
              )}
              {invoice.customerEmail && <div className="text-[#57464C]">{invoice.customerEmail}</div>}
              {invoice.customerAddress && <div className="text-[#6E5A61]">{invoice.customerAddress}</div>}
            </div>
            <div className="space-y-1 sm:text-right">
              <div className="font-semibold text-[#7D3A4F]">Detalle de operación</div>
              <div>
                Canal:{' '}
                <strong className="text-[#2D2226]">
                  {invoice.source === 'pos'
                    ? 'Tienda Física (POS)'
                    : invoice.source === 'online'
                    ? 'Tienda Online'
                    : 'Emisión Manual'}
                </strong>
              </div>
              {invoice.sourceRef && (
                <div className="font-mono text-[#57464C]">Ref: {invoice.sourceRef}</div>
              )}
              <div>
                Método de pago: <strong>{paymentDisplay}</strong>
              </div>
              {invoice.cashierOrActor && (
                <div>
                  Atendido por: <strong>{invoice.cashierOrActor}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Items table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b-2 border-[#2D2226] text-[#57464C]">
                  <th className="py-2 pr-3 font-semibold">Código</th>
                  <th className="py-2 pr-3 font-semibold">Descripción</th>
                  <th className="py-2 px-2 text-right font-semibold">Cant.</th>
                  <th className="py-2 px-2 text-right font-semibold">Precio</th>
                  <th className="py-2 px-2 text-right font-semibold">Dto.</th>
                  <th className="py-2 pl-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE3E6]">
                {invoice.items.map((item, idx) => (
                  <tr key={`${item.productId}-${idx}`}>
                    <td className="py-2.5 pr-3 font-mono text-[#6E5A61] whitespace-nowrap">
                      {item.sku || '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#2D2226]">{item.name}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                      {formatLempiras(item.unitPrice)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#7D6870]">
                      {item.discount > 0 ? `-${formatLempiras(item.discount)}` : '—'}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono font-semibold tabular-nums">
                      {formatLempiras(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals & Barcode */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 border-t border-[#EFE3E6] pt-4">
            <div className="space-y-2">
              <BarcodeGraphic value={invoice.invoiceNumber} height={36} />
              {invoice.notes && (
                <p className="text-[11px] text-[#6E5A61] max-w-sm">
                  <strong>Notas:</strong> {invoice.notes}
                </p>
              )}
            </div>

            <div className="w-full sm:w-64 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#57464C]">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatLempiras(invoice.subtotal)}</span>
              </div>
              {invoice.discountTotal > 0 && (
                <div className="flex justify-between text-[#266B48]">
                  <span>Descuentos</span>
                  <span className="font-mono tabular-nums">-{formatLempiras(invoice.discountTotal)}</span>
                </div>
              )}
              {invoice.shippingCost > 0 && (
                <div className="flex justify-between text-[#57464C]">
                  <span>Envío</span>
                  <span className="font-mono tabular-nums">{formatLempiras(invoice.shippingCost)}</span>
                </div>
              )}
              <div className="flex justify-between border-t-2 border-[#2D2226] pt-2 text-base font-bold text-[#2D2226]">
                <span>Total a pagar</span>
                <span className="font-mono tabular-nums text-[#B85A74]">
                  {formatLempiras(invoice.total)}
                </span>
              </div>
            </div>
          </div>

          <p className="border-t border-[#F3E7EA] pt-4 text-center text-[11px] text-[#6E5A61]">
            {footerNote}
          </p>
        </div>
      ) : (
        /* 80mm Thermal Receipt Format */
        <div className="ng-print-ticket-80 w-full max-w-[330px] rounded-xl border border-[#EFE3E6] bg-white p-5 shadow-xl text-[#1F171A] font-mono text-[11px] space-y-3">
          <div className="text-center space-y-0.5 border-b border-dashed border-[#B9A4AC] pb-3">
            <div className="font-editorial text-xl font-bold text-[#2D2226]">{brandName}</div>
            {storeName !== brandName && <div className="text-[10px]">{storeName}</div>}
            {rtn && <div className="text-[10px]">RTN: {rtn}</div>}
            {address && <div className="text-[10px]">{address}</div>}
            {phone && <div className="text-[10px]">Tel: {phone}</div>}
          </div>

          <div className="space-y-0.5 border-b border-dashed border-[#B9A4AC] pb-2.5 text-[10px]">
            <div className="flex justify-between">
              <span>Factura:</span>
              <strong>{invoice.invoiceNumber}</strong>
            </div>
            {invoice.sourceRef && invoice.sourceRef !== invoice.invoiceNumber && (
              <div className="flex justify-between">
                <span>Ref:</span>
                <span>{invoice.sourceRef}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Fecha:</span>
              <span>{new Date(invoice.issuedAt).toLocaleString('es-HN')}</span>
            </div>
            <div className="flex justify-between">
              <span>Cliente:</span>
              <span className="truncate max-w-[165px]">{invoice.customerName}</span>
            </div>
            {invoice.customerRtn && (
              <div className="flex justify-between">
                <span>RTN:</span>
                <span>{invoice.customerRtn}</span>
              </div>
            )}
            {invoice.cashierOrActor && (
              <div className="flex justify-between">
                <span>Cajero:</span>
                <span className="truncate max-w-[165px]">{invoice.cashierOrActor}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Pago:</span>
              <span>{paymentDisplay}</span>
            </div>
            {invoice.status === 'anulada' && (
              <div className="text-center font-bold text-[#993333] pt-1">*** ANULADA ***</div>
            )}
          </div>

          <div className="space-y-1.5 border-b border-dashed border-[#B9A4AC] pb-2.5">
            {invoice.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="space-y-0.5">
                <div className="font-semibold truncate">{item.name}</div>
                <div className="flex justify-between text-[10px] tabular-nums">
                  <span>
                    {item.quantity} x {formatLempiras(item.unitPrice)}
                    {item.discount > 0 ? ` (-${formatLempiras(item.discount)})` : ''}
                  </span>
                  <strong>{formatLempiras(item.lineTotal)}</strong>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1 text-[11px] tabular-nums">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>{formatLempiras(invoice.subtotal)}</span>
            </div>
            {invoice.discountTotal > 0 && (
              <div className="flex justify-between">
                <span>Descuento:</span>
                <span>-{formatLempiras(invoice.discountTotal)}</span>
              </div>
            )}
            {invoice.shippingCost > 0 && (
              <div className="flex justify-between">
                <span>Envío:</span>
                <span>{formatLempiras(invoice.shippingCost)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-dashed border-[#B9A4AC] pt-1.5 text-sm font-bold">
              <span>TOTAL:</span>
              <span>{formatLempiras(invoice.total)}</span>
            </div>
          </div>

          <div className="pt-2 flex justify-center">
            <BarcodeGraphic value={invoice.invoiceNumber} height={32} />
          </div>

          <p className="text-center text-[10px] leading-snug pt-1 text-[#57464C]">{footerNote}</p>
        </div>
      )}
    </div>,
    document.body
  );
};
