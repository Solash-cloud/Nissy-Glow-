import React, {useEffect, useMemo, useState} from 'react';
import {MessageCircle, Search, X} from 'lucide-react';
import type {Inquiry} from '../../types';
import {buildWhatsAppLink, formatLempiras} from '../../lib/api';
import {
  type AdminCustomerSummary,
  fetchAdminCustomersAndInquiries,
  replyAdminInquiry,
  toggleAdminCustomerActive,
} from '../../lib/storeService';

interface AdminCustomersModuleProps {
  focusedInquiryId?: string;
  onClearFocusedInquiry?: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminCustomersModule: React.FC<AdminCustomersModuleProps> = ({
  focusedInquiryId = '',
  onClearFocusedInquiry,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [replyTexts, setReplyTexts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminCustomersAndInquiries();
      setCustomers(res.customers);
      setInquiries(res.inquiries);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los clientes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando clientes y consultas...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Clientes registrados ({customers.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente, correo o teléfono..."
              className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
            />
          </div>
        </div>

        {filteredCustomers.length === 0 ? (
          <p className="text-sm text-[#6E5A61]">No hay clientes que coincidan con la búsqueda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Nombre</th>
                  <th className="py-2.5 pr-4 font-semibold">Correo</th>
                  <th className="py-2.5 pr-4 font-semibold">Teléfono</th>
                  <th className="py-2.5 pr-4 text-right font-semibold">Pedidos</th>
                  <th className="py-2.5 pr-4 text-right font-semibold">Total comprado</th>
                  <th className="py-2.5 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E7EA]">
                {filteredCustomers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4 font-medium text-[#2D2226]">{c.name}</td>
                    <td className="py-3 pr-4 text-[#57464C]">{c.email}</td>
                    <td className="py-3 pr-4 font-mono">{c.phone || '—'}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">{c.orderCount}</td>
                    <td className="py-3 pr-4 text-right font-mono tabular-nums">
                      {formatLempiras(c.totalSpent)}
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleAdminCustomerActive(c.id, c.active);
                          await loadData();
                          onNotice(
                            c.active
                              ? `Cliente ${c.name} suspendido.`
                              : `Cliente ${c.name} reactivado.`
                          );
                        }}
                        className={`rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                          c.active
                            ? 'bg-[#EEF7F2] text-[#266B48]'
                            : 'bg-[#FDF0F0] text-[#993333]'
                        }`}
                      >
                        {c.active ? 'Activo' : 'Suspendido'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4">
        <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
          Consultas recibidas ({inquiries.length})
        </h2>
        {inquiries.length === 0 ? (
          <p className="text-sm text-[#6E5A61]">No hay mensajes de contacto pendientes.</p>
        ) : (
          <div className="space-y-3">
            {inquiries
              .slice()
              .sort((a, b) => (a.id === focusedInquiryId ? -1 : b.id === focusedInquiryId ? 1 : 0))
              .map((inq) => {
              const isFocused = Boolean(focusedInquiryId && inq.id === focusedInquiryId);
              const isAccountRequest = inq.subject.includes('[Solicita cuenta]');
              const cleanSub = inq.subject.replace('[Solicita cuenta]', '').trim();
              const waReplyUrl = buildWhatsAppLink(
                inq.phone,
                isAccountRequest
                  ? `Hola ${inq.name} 🌸 ¡Con gusto! Te comparto los datos de cuenta de Nissy Glow para realizar tu transferencia (${cleanSub}): `
                  : `Hola ${inq.name} 🌸 Te escribimos de Nissy Glow respecto a tu consulta.`
              );
              return (
                <div
                  key={inq.id}
                  className={`rounded-xl p-4 space-y-2.5 text-xs ${
                    isFocused
                      ? 'border-2 border-[#B85A74] bg-[#FFF8FA]'
                      : isAccountRequest && inq.status === 'pendiente'
                      ? 'border border-[#C5E3D2] bg-[#F4FBF7]'
                      : 'border border-[#EFE3E6] bg-white'
                  }`}
                >
                  {isFocused && (
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#7D3A4F]">
                      <span>Solicitud abierta desde tu enlace de WhatsApp</span>
                      {onClearFocusedInquiry && (
                        <button
                          type="button"
                          onClick={onClearFocusedInquiry}
                          className="p-0.5 text-[#8C757D] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#2D2226]">
                      {inq.name} ({inq.email})
                      {inq.phone ? ` · Tel: ${inq.phone}` : ''}
                    </span>
                    <span className="capitalize font-medium text-[#B85A74]">{inq.status}</span>
                  </div>
                  <div className="font-semibold text-[#57464C]">{inq.subject}</div>
                  <p className="text-[#4E4246] whitespace-pre-line leading-relaxed">{inq.message}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {waReplyUrl && (
                      <a
                        href={waReplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3 py-1.5 font-semibold text-white hover:bg-[#1E5539]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>
                          {isAccountRequest ? 'Enviar cuenta por WhatsApp' : 'Responder por WhatsApp'}
                        </span>
                      </a>
                    )}
                    <input
                      value={replyTexts[inq.id] ?? inq.adminReply ?? ''}
                      onChange={(e) => setReplyTexts({...replyTexts, [inq.id]: e.target.value})}
                      placeholder="Nota o respuesta registrada..."
                      className="flex-1 min-w-[180px] rounded-lg border border-[#E2D4D8] bg-white px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await replyAdminInquiry(inq.id, replyTexts[inq.id] || '');
                        await loadData();
                        onNotice('Consulta marcada como respondida.');
                      }}
                      className="rounded-lg bg-[#2D2226] px-3 py-1.5 text-white cursor-pointer"
                    >
                      Marcar respondida
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
