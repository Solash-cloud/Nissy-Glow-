import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Eye, FileText, MessageCircle, Search, Sparkles, X} from 'lucide-react';
import type {Inquiry, InvoiceDoc, Order, OrderStatus, StoreSettings, UserProfile} from '../../types';
import {buildWhatsAppLink, formatLempiras, ORDER_STATUS_LABELS, ORDER_STATUS_STYLES} from '../../lib/api';
import {
  confirmAdminOrderPayment,
  fetchAdminInquiries,
  fetchAdminOrders,
  fetchAdminSettingsBundle,
  replyAdminInquiry,
  updateAdminOrderStatus,
} from '../../lib/storeService';
import {createInvoiceFromOrder, fetchInvoices} from '../../lib/erpService';
import {SmartImage} from '../SmartImage';
import {InvoiceDocumentModal} from './InvoiceDocumentModal';

function parseOrderProofVerification(notes: string): {
  status: 'exact' | 'mismatch' | 'review' | 'none';
  label: string;
  cleanNotes: string;
} {
  const raw = String(notes || '');
  const match = /\[(Captura IA:[^\]]+|Captura adjunta[^\]]*)\]/.exec(raw);
  if (!match) {
    return {status: 'none', label: '', cleanNotes: raw.trim()};
  }
  const tag = match[1];
  const cleanNotes = raw.replace(match[0], '').trim();
  if (tag.includes('Total exacto verificado')) {
    return {status: 'exact', label: tag.replace(/^Captura IA:\s*/, ''), cleanNotes};
  }
  if (tag.includes('Monto detectado') || tag.includes('requiere revisión')) {
    return {status: 'mismatch', label: tag.replace(/^Captura IA:\s*/, ''), cleanNotes};
  }
  return {status: 'review', label: tag.replace(/^Captura IA:\s*/, ''), cleanNotes};
}

interface AdminOnlineOrdersModuleProps {
  user: UserProfile;
  focusedInquiryId?: string;
  onClearFocusedInquiry?: () => void;
  onDataMutated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminOnlineOrdersModule: React.FC<AdminOnlineOrdersModuleProps> = ({
  user,
  focusedInquiryId = '',
  onClearFocusedInquiry,
  onDataMutated,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [accountInquiries, setAccountInquiries] = useState<Inquiry[]>([]);
  const [allInquiries, setAllInquiries] = useState<Inquiry[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDoc[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [orderFilter, setOrderFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedProofOrder, setSelectedProofOrder] = useState<Order | null>(null);
  const [viewingInvoice, setViewingInvoice] = useState<InvoiceDoc | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyInquiryId, setBusyInquiryId] = useState<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const [ordList, invList, setBundle, inqList] = await Promise.all([
        fetchAdminOrders(),
        fetchInvoices().catch(() => [] as InvoiceDoc[]),
        fetchAdminSettingsBundle(),
        fetchAdminInquiries().catch(() => [] as Inquiry[]),
      ]);
      setOrders(ordList);
      setInvoices(invList);
      setSettings(setBundle.settings);
      setAllInquiries(inqList);
      setAccountInquiries(
        inqList.filter((inq) => inq.status === 'pendiente' && inq.subject.includes('[Solicita cuenta]'))
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los pedidos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOrders();
  }, []);

  const handleConfirmPayment = async (order: Order) => {
    setBusyOrderId(order.id);
    try {
      await confirmAdminOrderPayment(order, user.name, user.email);
      await loadOrders();
      onDataMutated();
      onNotice('Pago confirmado, unidades descontadas del inventario central e ingreso registrado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo confirmar el pago.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleChangeOrderStatus = async (order: Order, status: OrderStatus) => {
    setBusyOrderId(order.id);
    try {
      await updateAdminOrderStatus(order, status, user.email);
      await loadOrders();
      onDataMutated();
      onNotice(`Pedido actualizado a "${ORDER_STATUS_LABELS[status]}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenOrIssueInvoice = async (order: Order) => {
    const existing = invoices.find((i) => i.sourceId === order.id && i.status === 'emitida');
    if (existing) {
      setViewingInvoice(existing);
      return;
    }
    setBusyOrderId(order.id);
    try {
      const created = await createInvoiceFromOrder({
        order,
        actorName: user.name,
        invoicePrefix: settings?.invoicePrefix || 'FAC',
      });
      await loadOrders();
      setViewingInvoice(created);
      onNotice(`Factura ${created.invoiceNumber} emitida para ${order.referenceCode}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo emitir la factura.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        o.referenceCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, search]);

  const awaitingAccountOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'pendiente_pago' &&
          o.paymentRequiresProof &&
          !o.paymentVerified &&
          !o.paymentProofUrl &&
          !o.transferReference
      ),
    [orders]
  );

  const focusedInquiry = useMemo(
    () => (focusedInquiryId ? allInquiries.find((i) => i.id === focusedInquiryId) || null : null),
    [allInquiries, focusedInquiryId]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando pedidos online...</p>;
  }

  return (
    <div className="space-y-4">
      {focusedInquiry && (() => {
        const cleanSubject = focusedInquiry.subject.replace('[Solicita cuenta]', '').trim();
        const waReplyUrl = buildWhatsAppLink(
          focusedInquiry.phone,
          `Hola ${focusedInquiry.name} 🌸 ¡Con gusto! Te comparto los datos de cuenta de Nissy Glow para completar tu transferencia (${cleanSubject}): `
        );
        return (
          <div className="rounded-xl border-2 border-[#B85A74] bg-[#FFF8FA] p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#7D3A4F]">
                <Sparkles className="w-4 h-4 text-[#C59B5F] shrink-0" />
                <span>Solicitud abierta desde tu enlace de WhatsApp</span>
              </div>
              {onClearFocusedInquiry && (
                <button
                  type="button"
                  onClick={onClearFocusedInquiry}
                  aria-label="Cerrar aviso"
                  className="p-1 rounded-md text-[#8C757D] hover:bg-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3E7EA] pb-2">
                <div>
                  <span className="font-semibold text-[#2D2226]">{focusedInquiry.name}</span>
                  <span className="mx-1.5 text-[#C7B6BC]">·</span>
                  <span className="font-mono font-semibold text-[#266B48]">
                    {focusedInquiry.phone || 'Sin teléfono'}
                  </span>
                  <span className="mx-1.5 text-[#C7B6BC]">·</span>
                  <span className="text-[#6E5A61]">{focusedInquiry.email}</span>
                </div>
                <span className="rounded-md bg-[#FDF2F6] px-2 py-0.5 text-[11px] font-semibold text-[#B85A74]">
                  {cleanSubject || 'Transferencia'}
                </span>
              </div>
              <div className="whitespace-pre-line rounded-lg bg-[#FDF9FA] border border-[#EFE3E6] p-2.5 text-[11px] text-[#2D2226] leading-relaxed">
                {focusedInquiry.message}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {waReplyUrl && (
                  <a
                    href={waReplyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5539]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Enviar cuenta por WhatsApp</span>
                  </a>
                )}
                {focusedInquiry.status === 'pendiente' && (
                  <button
                    type="button"
                    disabled={busyInquiryId === focusedInquiry.id}
                    onClick={async () => {
                      setBusyInquiryId(focusedInquiry.id);
                      try {
                        await replyAdminInquiry(
                          focusedInquiry.id,
                          'Número de cuenta enviado por WhatsApp'
                        );
                        await loadOrders();
                        onNotice(`Solicitud de ${focusedInquiry.name} marcada como atendida.`);
                      } catch (err) {
                        onError(
                          err instanceof Error ? err.message : 'No se pudo actualizar la solicitud.'
                        );
                      } finally {
                        setBusyInquiryId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5E3D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D5E3C] hover:bg-[#EEF7F2] disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Marcar cuenta enviada</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {accountInquiries.filter((inq) => inq.id !== focusedInquiryId).length > 0 && (
        <div className="rounded-xl border-2 border-[#C5E3D2] bg-[#F4FBF7] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1D5E3C]">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                Solicitudes de número de cuenta en privado ({accountInquiries.length})
              </span>
            </div>
            <span className="text-[11px] text-[#266B48]">
              Estas clientas están pagando ahora y pidieron el número de cuenta sin ver estos datos en su WhatsApp.
            </span>
          </div>
          <div className="space-y-3">
            {accountInquiries
              .filter((inq) => inq.id !== focusedInquiryId)
              .map((inq) => {
              const cleanSubject = inq.subject.replace('[Solicita cuenta]', '').trim();
              const waReplyUrl = buildWhatsAppLink(
                inq.phone,
                `Hola ${inq.name} 🌸 ¡Con gusto! Te comparto los datos de cuenta de Nissy Glow para completar tu transferencia (${cleanSubject}): `
              );
              return (
                <div
                  key={inq.id}
                  className="rounded-xl border border-[#D4EADF] bg-white p-3.5 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF5F1] pb-2">
                    <div>
                      <span className="font-semibold text-[#2D2226]">{inq.name}</span>
                      <span className="mx-1.5 text-[#C7B6BC]">·</span>
                      <span className="font-mono text-[#266B48] font-semibold">
                        {inq.phone || 'Sin teléfono'}
                      </span>
                      <span className="mx-1.5 text-[#C7B6BC]">·</span>
                      <span className="text-[#6E5A61]">{inq.email}</span>
                    </div>
                    <span className="rounded-md bg-[#E9F7EF] px-2 py-0.5 text-[11px] font-semibold text-[#1D5E3C]">
                      {cleanSubject || 'Transferencia'}
                    </span>
                  </div>
                  <div className="whitespace-pre-line rounded-lg bg-[#FDF9FA] border border-[#EFE3E6] p-2.5 text-[11px] text-[#4E4246] leading-relaxed">
                    {inq.message}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {waReplyUrl && (
                      <a
                        href={waReplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5539]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar cuenta por WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busyInquiryId === inq.id}
                      onClick={async () => {
                        setBusyInquiryId(inq.id);
                        try {
                          await replyAdminInquiry(inq.id, 'Número de cuenta enviado por WhatsApp');
                          await loadOrders();
                          onNotice(`Solicitud de ${inq.name} marcada como atendida.`);
                        } catch (err) {
                          onError(
                            err instanceof Error
                              ? err.message
                              : 'No se pudo actualizar la solicitud.'
                          );
                        } finally {
                          setBusyInquiryId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5E3D2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D5E3C] hover:bg-[#EEF7F2] disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Marcar cuenta enviada</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {awaitingAccountOrders.length > 0 && (
        <div className="rounded-xl border border-[#F3DCB8] bg-[#FEF7EC] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#7D4B16]">
            <strong>
              Tienes {awaitingAccountOrders.length}{' '}
              {awaitingAccountOrders.length === 1 ? 'pedido esperando' : 'pedidos esperando'} número de cuenta para transferir.
            </strong>{' '}
            Toca «Enviar cuenta por WhatsApp» en el pedido para compartir los datos de forma privada.
          </div>
          {orderFilter !== 'pendiente_pago' && (
            <button
              type="button"
              onClick={() => setOrderFilter('pendiente_pago')}
              className="rounded-lg bg-[#9A6324] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#7D4B16] cursor-pointer"
            >
              Ver pendientes de pago
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar pedido por código, cliente, teléfono o correo..."
            className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={orderFilter}
          onChange={(e) => setOrderFilter(e.target.value)}
          className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
        >
          <option value="all">Todos los estados ({orders.length})</option>
          {Object.entries(ORDER_STATUS_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-8 text-center text-sm text-[#6E5A61]">
          No hay pedidos registrados con ese filtro.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const linkedInvoice = invoices.find(
              (inv) => inv.sourceId === order.id && inv.status === 'emitida'
            );
            const proofVerification = parseOrderProofVerification(order.notes);
            return (
              <div key={order.id} className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3E7EA] pb-3">
                  <div>
                    <span className="font-mono text-sm font-semibold text-[#2D2226]">
                      {order.referenceCode}
                    </span>
                    <span className="mx-2 text-[#D5C3C9]">·</span>
                    <span className="text-xs text-[#6E5A61]">
                      {new Date(order.createdAt).toLocaleString('es-HN')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                        ORDER_STATUS_STYLES[order.status]
                      }`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#B85A74] tabular-nums">
                      {formatLempiras(order.total)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#57464C]">
                  <div>
                    <div className="font-semibold text-[#2D2226]">Cliente</div>
                    <div>{order.customerName}</div>
                    <div>{order.customerEmail}</div>
                    <div>{order.customerPhone}</div>
                  </div>
                  <div>
                    <div className="font-semibold text-[#2D2226]">Entrega</div>
                    <div>{order.deliveryZoneName}</div>
                    <div>{order.deliveryAddress}</div>
                    {order.deliveryReference && <div>Ref: {order.deliveryReference}</div>}
                  </div>
                  <div>
                    <div className="font-semibold text-[#2D2226]">Pago</div>
                    <div>{order.paymentMethodName}</div>
                    <div>
                      {order.paymentVerified ? (
                        <span className="font-semibold text-[#266B48]">Pago confirmado</span>
                      ) : order.paymentRequiresProof && !order.paymentProofUrl && !order.transferReference && order.status === 'pendiente_pago' ? (
                        <span className="inline-block mt-0.5 rounded bg-[#FEF7EC] border border-[#F3DCB8] px-2 py-0.5 text-[11px] font-semibold text-[#9A6324]">
                          Solicita número de cuenta
                        </span>
                      ) : (
                        <span className="font-semibold text-[#9A6324]">Pendiente de verificación</span>
                      )}
                    </div>
                    {order.transferReference && (
                      <div className="font-mono">Ref: {order.transferReference}</div>
                    )}
                    {proofVerification.status === 'exact' && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#C5E3D2] bg-[#E9F7EF] px-2 py-0.5 text-[11px] font-semibold text-[#1D5E3C]">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>{proofVerification.label}</span>
                      </div>
                    )}
                    {proofVerification.status === 'mismatch' && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#F2CACA] bg-[#FDF0F0] px-2 py-0.5 text-[11px] font-semibold text-[#993333]">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{proofVerification.label}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-lg bg-[#FDF9FA] p-3 text-xs space-y-1">
                  {order.items.map((item) => (
                    <div key={`${order.id}-${item.productId}`} className="flex justify-between">
                      <span>
                        {item.quantity} × {item.name} ({item.sku})
                      </span>
                      <span className="font-mono tabular-nums">{formatLempiras(item.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const needsAccountMsg =
                        order.paymentRequiresProof &&
                        !order.paymentProofUrl &&
                        !order.transferReference &&
                        !order.paymentVerified &&
                        order.status === 'pendiente_pago';
                      const waUrl = buildWhatsAppLink(
                        order.customerPhone,
                        needsAccountMsg
                          ? `Hola ${order.customerName} 🌸 Recibimos tu pedido ${order.referenceCode} en Nissy Glow por ${formatLempiras(order.total)} (${order.paymentMethodName}). Te comparto por aquí los datos de cuenta para realizar tu transferencia:`
                          : `Hola ${order.customerName} 🌸 Te escribimos de Nissy Glow sobre tu pedido ${order.referenceCode} (${formatLempiras(order.total)}).`
                      );
                      if (!waUrl) return null;
                      return (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5539]"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{needsAccountMsg ? 'Enviar cuenta por WhatsApp' : 'WhatsApp al cliente'}</span>
                        </a>
                      );
                    })()}
                    {order.paymentProofUrl && (
                      <button
                        type="button"
                        onClick={() => setSelectedProofOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-medium hover:border-[#B85A74] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver comprobante</span>
                      </button>
                    )}
                    {!order.paymentVerified && order.status !== 'cancelado' && (
                      <button
                        type="button"
                        disabled={busyOrderId === order.id}
                        onClick={() => handleConfirmPayment(order)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E5539] disabled:opacity-60 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Confirmar pago y descontar stock</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => handleOpenOrIssueInvoice(order)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-1.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FCECF2] cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        {linkedInvoice
                          ? `Ver factura (${linkedInvoice.invoiceNumber})`
                          : 'Emitir factura'}
                      </span>
                    </button>
                  </div>

                  <select
                    disabled={busyOrderId === order.id}
                    value={order.status}
                    onChange={(e) => handleChangeOrderStatus(order, e.target.value as OrderStatus)}
                    className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-1.5 text-xs font-medium"
                  >
                    {Object.entries(ORDER_STATUS_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedProofOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-w-lg w-full rounded-2xl bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-editorial text-2xl font-semibold">
                  Comprobante — {selectedProofOrder.referenceCode}
                </h3>
                <p className="text-xs text-[#6E5A61]">
                  Total exacto del pedido:{' '}
                  <strong className="font-mono text-[#B85A74]">
                    {formatLempiras(selectedProofOrder.total)}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProofOrder(null)}
                className="p-1.5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {(() => {
              const info = parseOrderProofVerification(selectedProofOrder.notes);
              if (info.status === 'exact') {
                return (
                  <div className="rounded-xl border border-[#C5E3D2] bg-[#E9F7EF] px-3.5 py-2.5 text-xs font-semibold text-[#1D5E3C] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{info.label}</span>
                  </div>
                );
              }
              if (info.status === 'mismatch') {
                return (
                  <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs font-semibold text-[#993333] flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{info.label}</span>
                  </div>
                );
              }
              return null;
            })()}
            <SmartImage
              src={selectedProofOrder.paymentProofUrl}
              alt="Comprobante de transferencia"
              className="w-full max-h-[60vh] object-contain rounded-xl border border-[#EFE3E6]"
            />
          </div>
        </div>
      )}

      <InvoiceDocumentModal
        invoice={viewingInvoice}
        settings={settings}
        initialFormat="carta"
        onClose={() => setViewingInvoice(null)}
      />
    </div>
  );
};
