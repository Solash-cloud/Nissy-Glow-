import React, {useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {FileText, Plus, Printer, Search, Trash2, X} from 'lucide-react';
import type {
  AdminProduct,
  InvoiceDoc,
  InvoiceItem,
  StoreSettings,
  UserProfile,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {fetchAdminProductsAndCategories, fetchAdminSettingsBundle} from '../../lib/storeService';
import {createManualInvoice, fetchInvoices, voidInvoice} from '../../lib/erpService';
import {InvoiceDocumentModal} from './InvoiceDocumentModal';

interface AdminInvoicesModuleProps {
  user: UserProfile;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminInvoicesModule: React.FC<AdminInvoicesModuleProps> = ({
  user,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<InvoiceDoc[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'pos' | 'online' | 'manual'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'emitida' | 'anulada'>('all');

  const [selectedDoc, setSelectedDoc] = useState<{
    invoice: InvoiceDoc;
    format: 'carta' | 'ticket';
  } | null>(null);

  // Manual invoice modal
  const [showManualModal, setShowManualModal] = useState(false);
  const [custName, setCustName] = useState('');
  const [custRtn, setCustRtn] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [payMethod, setPayMethod] = useState('Efectivo');
  const [shippingCost, setShippingCost] = useState('0');
  const [discountExtra, setDiscountExtra] = useState('0');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([
    {productId: 'custom-1', sku: 'SERV', name: '', quantity: 1, unitPrice: 0, discount: 0, lineTotal: 0},
  ]);
  const [savingManual, setSavingManual] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [invList, prodRes, setRes] = await Promise.all([
        fetchInvoices(),
        fetchAdminProductsAndCategories(),
        fetchAdminSettingsBundle(),
      ]);
      setInvoices(invList);
      setProducts(prodRes.products);
      setSettings(setRes.settings);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar las facturas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleVoidInvoice = async (inv: InvoiceDoc, reason: string) => {
    try {
      await voidInvoice(inv.id, reason);
      await loadData();
      setSelectedDoc(null);
      onNotice(`Factura ${inv.invoiceNumber} marcada como anulada.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo anular la factura.');
    }
  };

  const handlePickCatalogProduct = (idx: number, prodId: string) => {
    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const unitPrice = prod.salePrice;
        return {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          quantity: it.quantity || 1,
          unitPrice,
          discount: 0,
          lineTotal: Math.round(unitPrice * (it.quantity || 1) * 100) / 100,
        };
      })
    );
  };

  const updateManualItem = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = {...it, ...patch};
        const qty = Math.max(1, Number(next.quantity || 1));
        const unit = Math.max(0, Number(next.unitPrice || 0));
        const disc = Math.max(0, Number(next.discount || 0));
        return {
          ...next,
          quantity: qty,
          unitPrice: unit,
          discount: disc,
          lineTotal: Math.max(0, Math.round((unit * qty - disc) * 100) / 100),
        };
      })
    );
  };

  const handleSubmitManualInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.name.trim().length > 0 && it.unitPrice > 0);
    if (validItems.length === 0) {
      onError('Agrega al menos un producto o concepto con precio válido.');
      return;
    }
    setSavingManual(true);
    try {
      const created = await createManualInvoice({
        customerName: custName,
        customerRtn: custRtn,
        customerPhone: custPhone,
        customerEmail: custEmail,
        customerAddress: custAddress,
        items: validItems,
        discountTotal: Number(discountExtra || 0),
        shippingCost: Number(shippingCost || 0),
        paymentMethod: payMethod,
        cashierOrActor: user.name,
        notes,
        invoicePrefix: settings?.invoicePrefix || 'FAC',
      });
      setShowManualModal(false);
      setCustName('');
      setCustRtn('');
      setCustPhone('');
      setCustEmail('');
      setCustAddress('');
      setNotes('');
      setItems([
        {productId: 'custom-1', sku: 'SERV', name: '', quantity: 1, unitPrice: 0, discount: 0, lineTotal: 0},
      ]);
      await loadData();
      setSelectedDoc({invoice: created, format: 'carta'});
      onNotice(`Factura ${created.invoiceNumber} emitida correctamente.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo emitir la factura.');
    } finally {
      setSavingManual(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (sourceFilter !== 'all' && inv.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.customerRtn.toLowerCase().includes(q) ||
        inv.sourceRef.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, sourceFilter, statusFilter]);

  const totalIssuedAmount = useMemo(
    () =>
      filteredInvoices
        .filter((i) => i.status === 'emitida')
        .reduce((s, i) => s + i.total, 0),
    [filteredInvoices]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando facturas...</p>;
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por # factura, cliente, RTN o referencia..."
              className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
            className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
          >
            <option value="all">Todos los canales</option>
            <option value="pos">Tienda Física (POS)</option>
            <option value="online">Pedidos Online</option>
            <option value="manual">Manuales</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
          >
            <option value="all">Todas</option>
            <option value="emitida">Emitidas</option>
            <option value="anulada">Anuladas</option>
          </select>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-[#57464C]">
            Facturado vigente:{' '}
            <strong className="font-mono text-[#B85A74] tabular-nums">
              {formatLempiras(totalIssuedAmount)}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva factura manual</span>
          </button>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="overflow-x-auto rounded-xl border border-[#EFE3E6] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
            <tr>
              <th className="px-4 py-3 font-semibold"># Factura</th>
              <th className="px-4 py-3 font-semibold">Fecha</th>
              <th className="px-4 py-3 font-semibold">Cliente / RTN</th>
              <th className="px-4 py-3 font-semibold">Canal / Ref.</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="px-4 py-3 text-right font-semibold">Imprimir / PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3E7EA]">
            {filteredInvoices.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#6E5A61]">
                  No hay facturas registradas aún. Las ventas POS generan factura automática y también puedes emitirlas desde Pedidos Online o manualmente.
                </td>
              </tr>
            ) : (
              filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#FDF9FA]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#2D2226]">
                    {inv.invoiceNumber}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#57464C]">
                    {new Date(inv.issuedAt).toLocaleString('es-HN')}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#2D2226]">{inv.customerName}</div>
                    {inv.customerRtn && (
                      <div className="text-[10px] font-mono text-[#6E5A61]">RTN: {inv.customerRtn}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#57464C]">
                    <div className="capitalize">
                      {inv.source === 'pos' ? 'Tienda Física POS' : inv.source === 'online' ? 'Online' : 'Manual'}
                    </div>
                    {inv.sourceRef && (
                      <div className="text-[10px] font-mono text-[#8E767E]">{inv.sourceRef}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                    {formatLempiras(inv.total)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-semibold ${
                        inv.status === 'emitida' ? 'text-[#266B48]' : 'text-[#993333]'
                      }`}
                    >
                      {inv.status === 'emitida' ? 'Emitida' : 'Anulada'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedDoc({invoice: inv, format: 'carta'})}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-2.5 py-1 text-[11px] font-medium hover:border-[#B85A74] cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Carta / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedDoc({invoice: inv, format: 'ticket'})}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-2.5 py-1 text-[11px] font-medium hover:border-[#B85A74] cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Ticket</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Manual Invoice Modal */}
      {showManualModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-3 sm:p-6 overflow-y-auto"
          >
            <form
              onSubmit={handleSubmitManualInvoice}
              className="w-full max-w-3xl rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-5 sm:p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-3">
                <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                  Emitir factura manual
                </h3>
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="p-1.5 rounded-full text-[#57464C] hover:bg-[#F5EBEE] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#57464C] mb-1">Nombre del cliente *</label>
                  <input
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    placeholder="Nombre completo o razón social"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">RTN (opcional)</label>
                  <input
                    value={custRtn}
                    onChange={(e) => setCustRtn(e.target.value)}
                    placeholder="0801-..."
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Teléfono</label>
                  <input
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Correo electrónico</label>
                  <input
                    type="email"
                    value={custEmail}
                    onChange={(e) => setCustEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Método de pago</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Tarjeta">Tarjeta</option>
                    <option value="Transferencia bancaria">Transferencia bancaria</option>
                    <option value="Otro">Otro</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-[#57464C] mb-1">Dirección</label>
                  <input
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  />
                </div>
              </div>

              {/* Lines */}
              <div className="space-y-2 border-t border-[#EFE3E6] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#2D2226]">Detalle de productos / conceptos</span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems([
                        ...items,
                        {
                          productId: `custom-${Date.now()}`,
                          sku: 'SERV',
                          name: '',
                          quantity: 1,
                          unitPrice: 0,
                          discount: 0,
                          lineTotal: 0,
                        },
                      ])
                    }
                    className="text-xs font-semibold text-[#B85A74] hover:underline cursor-pointer"
                  >
                    + Agregar línea
                  </button>
                </div>

                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-[#EFE3E6] bg-white p-2.5 text-xs"
                  >
                    <select
                      value={products.some((p) => p.id === it.productId) ? it.productId : ''}
                      onChange={(e) => handlePickCatalogProduct(idx, e.target.value)}
                      className="sm:col-span-3 rounded border border-[#E2D4D8] px-2 py-1.5"
                    >
                      <option value="">Catálogo (opcional)...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={it.name}
                      onChange={(e) => updateManualItem(idx, {name: e.target.value})}
                      placeholder="Descripción *"
                      className="sm:col-span-4 rounded border border-[#E2D4D8] px-2 py-1.5"
                    />
                    <input
                      type="number"
                      min={1}
                      value={it.quantity}
                      onChange={(e) => updateManualItem(idx, {quantity: Number(e.target.value)})}
                      className="sm:col-span-1 rounded border border-[#E2D4D8] px-2 py-1.5 text-right font-mono"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={it.unitPrice || ''}
                      onChange={(e) => updateManualItem(idx, {unitPrice: Number(e.target.value)})}
                      placeholder="Precio"
                      className="sm:col-span-2 rounded border border-[#E2D4D8] px-2 py-1.5 text-right font-mono"
                    />
                    <div className="sm:col-span-2 flex items-center justify-end gap-2 font-mono font-semibold">
                      <span>{formatLempiras(it.lineTotal)}</span>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setItems(items.filter((_, i) => i !== idx))}
                          className="text-[#993333] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs border-t border-[#EFE3E6] pt-3">
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Descuento adicional (L)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={discountExtra}
                    onChange={(e) => setDiscountExtra(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Costo envío (L)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={shippingCost}
                    onChange={(e) => setShippingCost(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#57464C] mb-1">Notas</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Observaciones"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#EFE3E6]">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="rounded-lg bg-[#B85A74] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
                >
                  {savingManual ? 'Emitiendo...' : 'Emitir factura'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      <InvoiceDocumentModal
        invoice={selectedDoc?.invoice || null}
        settings={settings}
        initialFormat={selectedDoc?.format || 'carta'}
        onClose={() => setSelectedDoc(null)}
        onVoidInvoice={handleVoidInvoice}
      />
    </div>
  );
};
