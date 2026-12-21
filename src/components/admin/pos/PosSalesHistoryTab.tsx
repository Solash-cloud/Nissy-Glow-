import React from 'react';
import {Printer, RotateCcw, Search, X} from 'lucide-react';
import type {InvoiceDoc, PosSale} from '../../../types';
import {formatLempiras} from '../../../lib/api';

interface PosSalesHistoryTabProps {
  sales: PosSale[];
  invoices: InvoiceDoc[];
  historySearch: string;
  historyStatus: 'all' | 'completada' | 'devuelta' | 'cancelada';
  returnTarget: {
    sale: PosSale;
    targetStatus: 'devuelta' | 'cancelada';
  } | null;
  returnReason: string;
  returnBusy: boolean;
  onChangeSearch: (q: string) => void;
  onChangeStatus: (s: 'all' | 'completada' | 'devuelta' | 'cancelada') => void;
  onPrintInvoice: (invoice: InvoiceDoc) => void;
  onSelectReturnTarget: (
    target: {sale: PosSale; targetStatus: 'devuelta' | 'cancelada'} | null
  ) => void;
  onChangeReturnReason: (reason: string) => void;
  onSubmitReturn: (e: React.FormEvent) => void;
}

export const PosSalesHistoryTab: React.FC<PosSalesHistoryTabProps> = ({
  sales,
  invoices,
  historySearch,
  historyStatus,
  returnTarget,
  returnReason,
  returnBusy,
  onChangeSearch,
  onChangeStatus,
  onPrintInvoice,
  onSelectReturnTarget,
  onChangeReturnReason,
  onSubmitReturn,
}) => {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={historySearch}
            onChange={(e) => onChangeSearch(e.target.value)}
            placeholder="Buscar por # ticket, # factura, cliente o cajero..."
            className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={historyStatus}
          onChange={(e) =>
            onChangeStatus(
              e.target.value as 'all' | 'completada' | 'devuelta' | 'cancelada'
            )
          }
          className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
        >
          <option value="all">Todos los estados</option>
          <option value="completada">Completadas</option>
          <option value="devuelta">Devueltas</option>
          <option value="cancelada">Canceladas</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#EFE3E6] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
            <tr>
              <th className="px-4 py-3 font-semibold">Ticket / Factura</th>
              <th className="px-4 py-3 font-semibold">Fecha</th>
              <th className="px-4 py-3 font-semibold">Cliente</th>
              <th className="px-4 py-3 font-semibold">Cajero</th>
              <th className="px-4 py-3 font-semibold">Pago</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3E7EA]">
            {sales.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#6E5A61]">
                  No hay ventas registradas en el punto de venta todavía.
                </td>
              </tr>
            ) : (
              sales.map((s) => {
                const linkedInvoice = invoices.find((inv) => inv.id === s.invoiceId);
                return (
                  <tr key={s.id} className="hover:bg-[#FDF9FA]">
                    <td className="px-4 py-3 font-mono">
                      <div className="font-semibold text-[#2D2226]">{s.ticketNumber}</div>
                      <div className="text-[10px] text-[#6E5A61]">{s.invoiceNumber}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[#57464C]">
                      {new Date(s.createdAt).toLocaleString('es-HN')}
                    </td>
                    <td className="px-4 py-3 text-[#2D2226]">{s.customerName}</td>
                    <td className="px-4 py-3 text-[#6E5A61]">{s.cashierName}</td>
                    <td className="px-4 py-3 capitalize">{s.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatLempiras(s.total)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-semibold ${
                          s.status === 'completada'
                            ? 'text-[#266B48]'
                            : s.status === 'devuelta'
                            ? 'text-[#9A6324]'
                            : 'text-[#993333]'
                        }`}
                      >
                        {s.status === 'completada'
                          ? 'Completada'
                          : s.status === 'devuelta'
                          ? 'Devuelta'
                          : 'Cancelada'}
                      </span>
                      {s.returnReason && (
                        <div className="text-[10px] text-[#6E5A61] truncate max-w-[140px]">
                          {s.returnReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {linkedInvoice && (
                          <button
                            type="button"
                            onClick={() => onPrintInvoice(linkedInvoice)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-2.5 py-1 text-[11px] font-medium hover:border-[#B85A74] cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Imprimir</span>
                          </button>
                        )}
                        {s.status === 'completada' && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectReturnTarget({sale: s, targetStatus: 'devuelta'});
                              onChangeReturnReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#F2CACA] px-2.5 py-1 text-[11px] font-medium text-[#993333] hover:bg-[#FDF0F0] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Devolver / Cancelar</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Return / Cancel Modal */}
      {returnTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={onSubmitReturn}
            className="w-full max-w-md rounded-2xl border border-[#F2CACA] bg-white p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-2.5">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Devolución / Cancelación · {returnTarget.sale.ticketNumber}
              </h3>
              <button
                type="button"
                onClick={() => onSelectReturnTarget(null)}
                className="p-1.5 rounded-full text-[#57464C] hover:bg-[#F5EBEE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#57464C]">
              Se restaurarán automáticamente las unidades al inventario central, se anulará la factura vinculada ({returnTarget.sale.invoiceNumber}) y, si fue en efectivo con la caja aún abierta, se descontará el reembolso ({formatLempiras(returnTarget.sale.total)}).
            </p>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">Tipo</label>
              <select
                value={returnTarget.targetStatus}
                onChange={(e) =>
                  onSelectReturnTarget({
                    ...returnTarget,
                    targetStatus: e.target.value as 'devuelta' | 'cancelada',
                  })
                }
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
              >
                <option value="devuelta">Devolución de cliente</option>
                <option value="cancelada">Cancelación de ticket</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">Motivo *</label>
              <input
                required
                value={returnReason}
                onChange={(e) => onChangeReturnReason(e.target.value)}
                placeholder="Ej. Cambio de tono, error en cobro..."
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => onSelectReturnTarget(null)}
                className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={returnBusy}
                className="rounded-lg bg-[#993333] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7A2626] disabled:opacity-60 cursor-pointer"
              >
                {returnBusy ? 'Procesando...' : 'Confirmar y restaurar stock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
