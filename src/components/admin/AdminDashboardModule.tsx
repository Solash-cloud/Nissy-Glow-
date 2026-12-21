import React, {useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Calculator,
  ClipboardList,
  CreditCard,
  FileText,
  MessageCircle,
  PackagePlus,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AdminModuleId,
  AdminPermissions,
  AdminProduct,
  CashRegisterSession,
  DebtRecord,
  Inquiry,
  InvoiceDoc,
  Order,
  PosSale,
  UserProfile,
} from '../../types';
import {formatLempiras, isLowStockProduct, ORDER_STATUS_LABELS} from '../../lib/api';
import {fetchAdminInquiries, fetchAdminOrders, fetchAdminProductsAndCategories} from '../../lib/storeService';
import {
  fetchCashRegisterData,
  fetchDebtsAndPayments,
  fetchInvoices,
  fetchPosSales,
} from '../../lib/erpService';

interface AdminDashboardModuleProps {
  user: UserProfile;
  hasPerm: (perm: keyof AdminPermissions) => boolean;
  onNavigateModule: (mod: AdminModuleId) => void;
  onError: (msg: string) => void;
}

export const AdminDashboardModule: React.FC<AdminDashboardModuleProps> = ({
  user,
  hasPerm,
  onNavigateModule,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [posSales, setPosSales] = useState<PosSale[]>([]);
  const [openSession, setOpenSession] = useState<CashRegisterSession | null>(null);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDoc[]>([]);
  const [pendingAccountInqs, setPendingAccountInqs] = useState<Inquiry[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [prodRes, ordRes, posRes, cashRes, debtRes, invRes, inqRes] = await Promise.all([
          hasPerm('canManageProducts') || hasPerm('canManageInventory') || hasPerm('canUsePOS')
            ? fetchAdminProductsAndCategories().catch(() => ({products: [] as AdminProduct[], categories: [], collections: []}))
            : Promise.resolve({products: [] as AdminProduct[], categories: [], collections: []}),
          hasPerm('canManageOrders') || hasPerm('canViewReports')
            ? fetchAdminOrders().catch(() => [] as Order[])
            : Promise.resolve([] as Order[]),
          hasPerm('canUsePOS') || hasPerm('canViewReports') || hasPerm('canManageCashRegister')
            ? fetchPosSales().catch(() => [] as PosSale[])
            : Promise.resolve([] as PosSale[]),
          hasPerm('canManageCashRegister') || hasPerm('canUsePOS')
            ? fetchCashRegisterData().catch(() => ({sessions: [] as CashRegisterSession[], movements: []}))
            : Promise.resolve({sessions: [] as CashRegisterSession[], movements: []}),
          hasPerm('canManageDebts') || hasPerm('canManageFinances')
            ? fetchDebtsAndPayments().catch(() => ({debts: [] as DebtRecord[], payments: []}))
            : Promise.resolve({debts: [] as DebtRecord[], payments: []}),
          hasPerm('canManageInvoices')
            ? fetchInvoices().catch(() => [] as InvoiceDoc[])
            : Promise.resolve([] as InvoiceDoc[]),
          hasPerm('canManageOrders') || hasPerm('canManageCustomers')
            ? fetchAdminInquiries().catch(() => [] as Inquiry[])
            : Promise.resolve([] as Inquiry[]),
        ]);
        if (!active) return;
        setProducts(prodRes.products);
        setOrders(ordRes);
        setPosSales(posRes);
        setOpenSession(cashRes.sessions.find((s) => s.status === 'abierta') || null);
        setDebts(debtRes.debts);
        setInvoices(invRes);
        setPendingAccountInqs(
          inqRes.filter((inq) => inq.status === 'pendiente' && inq.subject.includes('[Solicita cuenta]'))
        );
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err.message : 'No se pudo cargar el resumen.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [user.id]);

  const today = new Date().toISOString().slice(0, 10);
  const todayPosSales = posSales.filter(
    (s) => s.status === 'completada' && s.createdAt.slice(0, 10) === today
  );
  const todayPosTotal = todayPosSales.reduce((acc, s) => acc + s.total, 0);

  const todayOnlineOrders = orders.filter(
    (o) =>
      o.status !== 'cancelado' &&
      o.createdAt.slice(0, 10) === today &&
      (o.paymentVerified || o.status === 'pago_confirmado' || o.status === 'entregado')
  );
  const todayOnlineTotal = todayOnlineOrders.reduce((acc, o) => acc + o.total, 0);

  const pendingOrders = orders.filter(
    (o) => o.status === 'pedido_recibido' || o.status === 'pendiente_pago'
  );

  const lowStockProducts = products.filter((p) => isLowStockProduct(p));
  const outOfStockProducts = products.filter(
    (p) => p.stock <= 0 || p.status === 'agotado'
  );

  const receivablesBalance = debts
    .filter((d) => d.tipo === 'por_cobrar' && d.status !== 'pagada')
    .reduce((acc, d) => acc + d.balance, 0);
  const payablesBalance = debts
    .filter((d) => d.tipo === 'por_pagar' && d.status !== 'pagada')
    .reduce((acc, d) => acc + d.balance, 0);

  const quickLinks: {
    id: AdminModuleId;
    label: string;
    desc: string;
    icon: React.ReactNode;
    visible: boolean;
  }[] = [
    {
      id: 'pos',
      label: 'Abrir Punto de Venta',
      desc: 'Cobro rápido y escáner',
      icon: <ShoppingBag className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canUsePOS'),
    },
    {
      id: 'caja',
      label: openSession ? 'Ver Caja Abierta' : 'Abrir Caja Registradora',
      desc: openSession ? `${openSession.registerName}` : 'Iniciar turno de caja',
      icon: <Calculator className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canManageCashRegister'),
    },
    {
      id: 'productos',
      label: 'Catálogo de Productos',
      desc: `${products.length} productos activos`,
      icon: <PackagePlus className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canManageProducts'),
    },
    {
      id: 'pedidos',
      label: 'Pedidos Online',
      desc: `${pendingOrders.length} por atender`,
      icon: <ClipboardList className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canManageOrders'),
    },
    {
      id: 'facturas',
      label: 'Facturación',
      desc: 'Emitir e imprimir PDF/ticket',
      icon: <FileText className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canManageInvoices'),
    },
    {
      id: 'reportes',
      label: 'Reportes Tienda Física',
      desc: 'Turnos, cajeros y ganancias',
      icon: <TrendingUp className="w-4 h-4 text-[#B85A74]" />,
      visible: hasPerm('canViewReports'),
    },
  ];

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-xl border border-[#EFE3E6] bg-white animate-pulse p-5"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Primary Physical Store POS & Cash Register Banner */}
      {(hasPerm('canUsePOS') || hasPerm('canManageCashRegister')) && (
        <div className="rounded-2xl border border-[#E5C69A] bg-gradient-to-r from-[#2D2226] via-[#3A2B30] to-[#4A323A] p-5 text-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C69A]">
              Tienda Física y Caja Registradora
            </div>
            <h2 className="font-editorial text-2xl font-semibold leading-tight">
              {openSession
                ? `Turno abierto en ${openSession.registerName}`
                : 'Punto de Venta (POS) listo para operar'}
            </h2>
            <p className="text-xs text-[#E8DADF]">
              {openSession
                ? `Cajero: ${openSession.cashierName} · Efectivo esperado: ${formatLempiras(openSession.expectedCash)}`
                : 'Abre caja con tu fondo inicial, escanea productos y emite tickets o facturas con descuento automático de inventario.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {hasPerm('canManageCashRegister') && (
              <button
                type="button"
                onClick={() => onNavigateModule('caja')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                <Calculator className="w-4 h-4 text-[#E5C69A]" />
                <span>{openSession ? 'Control de Caja' : 'Apertura de Caja'}</span>
              </button>
            )}
            {hasPerm('canUsePOS') && (
              <button
                type="button"
                onClick={() => onNavigateModule('pos')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] shadow-sm cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Abrir Tienda Física / POS</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#6E5A61]">
            <span>Ventas de hoy (POS + Online)</span>
            <TrendingUp className="w-4 h-4 text-[#B85A74]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
            {formatLempiras(todayPosTotal + todayOnlineTotal)}
          </div>
          <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
            POS: {formatLempiras(todayPosTotal)} · Online: {formatLempiras(todayOnlineTotal)}
          </div>
        </div>

        <button
          type="button"
          onClick={() => hasPerm('canManageCashRegister') && onNavigateModule('caja')}
          className="text-left rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-1.5 hover:border-[#B85A74] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#6E5A61]">
            <span>Estado de caja registradora</span>
            <Calculator className="w-4 h-4 text-[#B85A74]" />
          </div>
          <div className="text-lg font-semibold text-[#2D2226]">
            {openSession ? (
              <span className="text-[#266B48]">Abierta · {openSession.registerName}</span>
            ) : (
              <span className="text-[#9A6324]">Caja cerrada</span>
            )}
          </div>
          <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
            {openSession
              ? `Efectivo esperado: ${formatLempiras(openSession.expectedCash)} (${openSession.cashierName})`
              : 'Haz clic para iniciar turno y fondo inicial'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => hasPerm('canManageInventory') && onNavigateModule('inventario')}
          className="text-left rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-1.5 hover:border-[#B85A74] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#6E5A61]">
            <span>Inventario unificado</span>
            <Boxes className="w-4 h-4 text-[#B85A74]" />
          </div>
          <div className="font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
            {products.reduce((s, p) => s + Math.max(0, p.stock), 0)} uds
          </div>
          <div className="text-[11px] text-[#6E5A61]">
            {lowStockProducts.length} stock bajo · {outOfStockProducts.length} agotados
          </div>
        </button>

        <button
          type="button"
          onClick={() => hasPerm('canManageDebts') && onNavigateModule('deudas')}
          className="text-left rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-1.5 hover:border-[#B85A74] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#6E5A61]">
            <span>Cartera pendiente</span>
            <Wallet className="w-4 h-4 text-[#B85A74]" />
          </div>
          <div className="font-mono text-xl font-bold text-[#266B48] tabular-nums">
            Cobrar: {formatLempiras(receivablesBalance)}
          </div>
          <div className="text-[11px] font-mono text-[#993333] tabular-nums">
            Por pagar: {formatLempiras(payablesBalance)}
          </div>
        </button>
      </div>

      {/* Quick Actions */}
      <div className="space-y-3">
        <h2 className="font-editorial text-xl font-semibold text-[#2D2226]">
          Accesos directos por módulo
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickLinks
            .filter((q) => q.visible)
            .map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => onNavigateModule(q.id)}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white px-4 py-3.5 text-left hover:border-[#B85A74] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-[#FDF6F8] border border-[#EFE3E6] flex items-center justify-center shrink-0">
                    {q.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#2D2226] truncate">{q.label}</div>
                    <div className="text-[11px] text-[#6E5A61] truncate">{q.desc}</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8E767E] shrink-0" />
              </button>
            ))}
        </div>
      </div>

      {/* Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Online Orders & Low Stock Alerts */}
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
              Atención prioritaria
            </h3>
            {hasPerm('canManageOrders') && (
              <button
                type="button"
                onClick={() => onNavigateModule('pedidos')}
                className="text-xs font-semibold text-[#B85A74] hover:underline cursor-pointer"
              >
                Ir a pedidos
              </button>
            )}
          </div>

          {pendingAccountInqs.length > 0 && (
            <div className="rounded-lg border border-[#C5E3D2] bg-[#EEF7F2] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#1D5E3C]">
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5" />
                  Solicitudes de número de cuenta ({pendingAccountInqs.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onNavigateModule(hasPerm('canManageOrders') ? 'pedidos' : 'clientes')
                  }
                  className="underline cursor-pointer"
                >
                  Enviar cuenta
                </button>
              </div>
              <div className="space-y-1 text-xs text-[#266B48]">
                {pendingAccountInqs.slice(0, 3).map((inq) => (
                  <div key={inq.id} className="flex justify-between gap-2">
                    <span className="truncate font-medium">{inq.name}</span>
                    <span className="truncate text-[11px]">{inq.subject.replace('[Solicita cuenta]', '').trim()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(lowStockProducts.length > 0 || outOfStockProducts.length > 0) && (
            <div className="rounded-lg border border-[#F3DCB8] bg-[#FEF7EC] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#9A6324]">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Alertas de inventario ({lowStockProducts.length + outOfStockProducts.length})
                </span>
                {hasPerm('canManageInventory') && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule('inventario')}
                    className="underline cursor-pointer"
                  >
                    Gestionar
                  </button>
                )}
              </div>
              <div className="space-y-1 text-xs text-[#6E5A61]">
                {[...outOfStockProducts, ...lowStockProducts].slice(0, 4).map((p) => (
                  <div key={p.id} className="flex justify-between gap-2">
                    <span className="truncate">{p.name}</span>
                    <span className="font-mono font-semibold shrink-0 tabular-nums">
                      {p.stock} uds
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#57464C]">
              Pedidos online pendientes ({pendingOrders.length})
            </div>
            {pendingOrders.length === 0 ? (
              <p className="text-xs text-[#6E5A61]">No hay pedidos online pendientes de revisión.</p>
            ) : (
              pendingOrders.slice(0, 5).map((o) => {
                const needsAccount =
                  o.status === 'pendiente_pago' &&
                  o.paymentRequiresProof &&
                  !o.paymentVerified &&
                  !o.paymentProofUrl &&
                  !o.transferReference;
                return (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-3 border-b border-[#F3E7EA] pb-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#2D2226] truncate">
                        {o.referenceCode} · {o.customerName}
                      </div>
                      <div className="text-[11px] text-[#6E5A61]">
                        {needsAccount ? (
                          <span className="font-semibold text-[#9A6324]">Solicita número de cuenta · </span>
                        ) : (
                          `${ORDER_STATUS_LABELS[o.status]} · `
                        )}
                        {new Date(o.createdAt).toLocaleDateString('es-HN')}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#B85A74] shrink-0 tabular-nums">
                      {formatLempiras(o.total)}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Recent POS Sales & Invoices */}
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
              Actividad reciente de tienda física y facturación
            </h3>
            {hasPerm('canUsePOS') && (
              <button
                type="button"
                onClick={() => onNavigateModule('pos')}
                className="text-xs font-semibold text-[#B85A74] hover:underline cursor-pointer"
              >
                Abrir POS
              </button>
            )}
          </div>

          {posSales.length === 0 && invoices.length === 0 ? (
            <div className="rounded-lg border border-[#EFE3E6] bg-[#FDF9FA] p-4 text-xs text-[#6E5A61] space-y-2">
              <p>
                Aún no se han registrado ventas en tienda física. Cuando habilites tu establecimiento o cobres en POS, verás aquí tickets, facturas y turnos en vivo.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {posSales.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-3 border-b border-[#F3E7EA] pb-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#2D2226] flex items-center gap-2">
                      <span className="font-mono">{s.ticketNumber}</span>
                      <span className="text-[#8E767E]">·</span>
                      <span className="truncate">{s.customerName}</span>
                    </div>
                    <div className="text-[11px] text-[#6E5A61]">
                      Cajero: {s.cashierName} · {s.paymentMethod} ·{' '}
                      {s.status === 'completada' ? 'Completada' : s.status}
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-[#2D2226] shrink-0 tabular-nums">
                    {formatLempiras(s.total)}
                  </div>
                </div>
              ))}
              {posSales.length === 0 &&
                invoices.slice(0, 5).map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 border-b border-[#F3E7EA] pb-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#2D2226] truncate">
                        {inv.invoiceNumber} · {inv.customerName}
                      </div>
                      <div className="text-[11px] text-[#6E5A61]">
                        {inv.source} · {new Date(inv.issuedAt).toLocaleDateString('es-HN')}
                      </div>
                    </div>
                    <div className="font-mono font-semibold text-[#2D2226] shrink-0 tabular-nums">
                      {formatLempiras(inv.total)}
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#6E5A61]">
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-[#B85A74]" />
              <span>{posSales.filter((s) => s.status === 'completada').length} ventas POS totales</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#B85A74]" />
              <span>{invoices.filter((i) => i.status === 'emitida').length} facturas emitidas</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
