import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calculator,
  CheckCircle2,
  History,
  Lock,
  Plus,
  Receipt,
  Unlock,
} from 'lucide-react';
import type {
  CashMovementType,
  CashRegisterMovement,
  CashRegisterSession,
  UserProfile,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {
  addCashRegisterMovement,
  closeCashRegisterSession,
  fetchCashRegisterData,
  openCashRegisterSession,
} from '../../lib/erpService';

interface AdminCashRegisterModuleProps {
  user: UserProfile;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onSessionChanged?: () => void;
}

const HNL_DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];

export const AdminCashRegisterModule: React.FC<AdminCashRegisterModuleProps> = ({
  user,
  onNotice,
  onError,
  onSessionChanged,
}) => {
  const [subTab, setSubTab] = useState<'actual' | 'historial' | 'reportes'>('actual');
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<CashRegisterSession[]>([]);
  const [movements, setMovements] = useState<CashRegisterMovement[]>([]);

  // Open Register Form
  const [registerName, setRegisterName] = useState('Caja Principal');
  const [openingFloat, setOpeningFloat] = useState('1000');
  const [openingNotes, setOpeningNotes] = useState('');
  const [openingBusy, setOpeningBusy] = useState(false);

  // Movement Form
  const [movType, setMovType] = useState<CashMovementType>('entrada');
  const [movAmount, setMovAmount] = useState('');
  const [movReason, setMovReason] = useState('');
  const [movBusy, setMovBusy] = useState(false);

  // Close Register Form
  const [showClosePanel, setShowClosePanel] = useState(false);
  const [useDenominations, setUseDenominations] = useState(false);
  const [denomCounts, setDenomCounts] = useState<Record<number, number>>({});
  const [countedManual, setCountedManual] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);

  // Inspect session modal / panel
  const [inspectedSessionId, setInspectedSessionId] = useState<string | null>(null);

  // Shift report filters
  const [filterDate, setFilterDate] = useState('');
  const [filterCashier, setFilterCashier] = useState('all');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchCashRegisterData();
      setSessions(res.sessions);
      setMovements(res.movements);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo cargar la caja registradora.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const openSession = useMemo(
    () => sessions.find((s) => s.status === 'abierta') || null,
    [sessions]
  );

  const activeMovements = useMemo(
    () => (openSession ? movements.filter((m) => m.sessionId === openSession.id) : []),
    [movements, openSession]
  );

  const denomTotal = useMemo(
    () =>
      HNL_DENOMINATIONS.reduce(
        (sum, bill) => sum + bill * Math.max(0, Number(denomCounts[bill] || 0)),
        0
      ),
    [denomCounts]
  );

  const effectiveCountedCash = useDenominations
    ? denomTotal
    : Math.max(0, Number(countedManual || 0));

  const handleOpenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpeningBusy(true);
    try {
      await openCashRegisterSession({
        registerName,
        cashierEmail: user.email,
        cashierName: user.name,
        openingFloat: Number(openingFloat || 0),
        openingNotes,
      });
      setOpeningNotes('');
      await loadData();
      onSessionChanged?.();
      onNotice('Caja abierta correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo abrir la caja.');
    } finally {
      setOpeningBusy(false);
    }
  };

  const handleAddMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openSession) return;
    setMovBusy(true);
    try {
      await addCashRegisterMovement({
        sessionId: openSession.id,
        type: movType,
        amount: Number(movAmount || 0),
        reason: movReason,
        actorEmail: user.email,
        actorName: user.name,
      });
      setMovAmount('');
      setMovReason('');
      await loadData();
      onSessionChanged?.();
      onNotice('Movimiento de caja registrado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el movimiento.');
    } finally {
      setMovBusy(false);
    }
  };

  const handleCloseRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openSession) return;
    setClosingBusy(true);
    try {
      const closed = await closeCashRegisterSession({
        sessionId: openSession.id,
        countedCash: effectiveCountedCash,
        closingNotes,
      });
      setShowClosePanel(false);
      setCountedManual('');
      setDenomCounts({});
      setClosingNotes('');
      await loadData();
      onSessionChanged?.();
      const diffText =
        closed.difference === 0
          ? 'Caja cuadrada sin diferencias.'
          : closed.difference > 0
          ? `Sobrante de ${formatLempiras(closed.difference)}.`
          : `Faltante de ${formatLempiras(Math.abs(closed.difference))}.`;
      onNotice(`Cierre de caja completado. ${diffText}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al cerrar la caja.');
    } finally {
      setClosingBusy(false);
    }
  };

  const uniqueCashiers = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) {
      if (s.cashierEmail) map.set(s.cashierEmail, s.cashierName || s.cashierEmail);
    }
    return [...map.entries()];
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (filterDate && !s.openedAt.startsWith(filterDate)) return false;
      if (filterCashier !== 'all' && s.cashierEmail !== filterCashier) return false;
      return true;
    });
  }, [sessions, filterDate, filterCashier]);

  const dailyGroupedReport = useMemo(() => {
    const dayMap = new Map<
      string,
      {
        date: string;
        shifts: number;
        salesCount: number;
        cashSales: number;
        cardSales: number;
        transferSales: number;
        otherSales: number;
        differences: number;
      }
    >();
    for (const s of filteredSessions) {
      const date = s.openedAt.slice(0, 10);
      const cur = dayMap.get(date) || {
        date,
        shifts: 0,
        salesCount: 0,
        cashSales: 0,
        cardSales: 0,
        transferSales: 0,
        otherSales: 0,
        differences: 0,
      };
      cur.shifts += 1;
      cur.salesCount += s.salesCount;
      cur.cashSales += s.totalCashSales;
      cur.cardSales += s.totalCardSales;
      cur.transferSales += s.totalTransferSales;
      cur.otherSales += s.totalOtherSales;
      cur.differences += s.status === 'cerrada' ? s.difference : 0;
      dayMap.set(date, cur);
    }
    return [...dayMap.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredSessions]);

  const inspectedSession = useMemo(
    () => sessions.find((s) => s.id === inspectedSessionId) || null,
    [sessions, inspectedSessionId]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando control de caja registradora...</p>;
  }

  return (
    <div className="space-y-6">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#F5EBEE] p-1">
          <button
            type="button"
            onClick={() => setSubTab('actual')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'actual' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Turno actual y movimientos</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historial')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'historial' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial de aperturas y cierres ({sessions.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reportes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'reportes' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Reportes por turno, cajero y día</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB: TURNO ACTUAL ==================== */}
      {subTab === 'actual' && (
        <div className="space-y-6">
          {!openSession ? (
            <form
              onSubmit={handleOpenRegister}
              className="max-w-xl rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-[#FDF6F8] border border-[#EFE3E6] flex items-center justify-center text-[#B85A74]">
                  <Unlock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                    Apertura de Caja Registradora
                  </h2>
                  <p className="text-xs text-[#6E5A61]">
                    Cajero responsable: <strong>{user.name}</strong> ({user.email})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Nombre de caja / estación
                  </label>
                  <input
                    required
                    value={registerName}
                    onChange={(e) => setRegisterName(e.target.value)}
                    placeholder="Ej. Caja Principal"
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Fondo inicial en efectivo (L)
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    step="0.01"
                    value={openingFloat}
                    onChange={(e) => setOpeningFloat(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Notas de apertura (opcional)
                  </label>
                  <input
                    value={openingNotes}
                    onChange={(e) => setOpeningNotes(e.target.value)}
                    placeholder="Ej. Cambio en billetes pequeños verificado"
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={openingBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>{openingBusy ? 'Abriendo caja...' : 'Abrir caja y comenzar turno'}</span>
              </button>
            </form>
          ) : (
            <>
              {/* Active Register Banner + Actions */}
              <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#266B48]">
                    Turno activo · {openSession.registerName}
                  </div>
                  <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                    Cajero: {openSession.cashierName}
                  </h2>
                  <p className="text-xs text-[#6E5A61] font-mono tabular-nums">
                    Apertura: {new Date(openSession.openedAt).toLocaleString('es-HN')} ·{' '}
                    {openSession.salesCount} venta(s) POS
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCountedManual(String(openSession.expectedCash));
                    setShowClosePanel((v) => !v);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-4 h-4 text-[#D4AF7A]" />
                  <span>{showClosePanel ? 'Ocultar cierre de caja' : 'Realizar cierre de caja'}</span>
                </button>
              </div>

              {/* Close Register Panel */}
              {showClosePanel && (
                <form
                  onSubmit={handleCloseRegister}
                  className="rounded-xl border border-[#D4AF7A] bg-[#FDF9FA] p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE3E6] pb-3">
                    <div>
                      <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                        Arqueo y Cierre de Caja
                      </h3>
                      <p className="text-xs text-[#6E5A61]">
                        Compara el efectivo físico contado en gaveta contra el efectivo esperado por el sistema.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUseDenominations((v) => !v)}
                      className="rounded-lg border border-[#D4AF7A] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D3A4F] cursor-pointer"
                    >
                      {useDenominations ? 'Ingresar monto total directo' : 'Contar por denominaciones (L)'}
                    </button>
                  </div>

                  {useDenominations ? (
                    <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2.5">
                      {HNL_DENOMINATIONS.map((bill) => (
                        <div key={bill} className="rounded-lg border border-[#E2D4D8] bg-white p-2.5">
                          <div className="text-[11px] font-semibold text-[#57464C] font-mono">
                            L {bill}
                          </div>
                          <input
                            type="number"
                            min={0}
                            value={denomCounts[bill] ?? 0}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              setDenomCounts({
                                ...denomCounts,
                                [bill]: Math.max(0, Number(e.target.value || 0)),
                              })
                            }
                            className="mt-1 w-full rounded border border-[#E2D4D8] px-2 py-1 text-xs font-mono tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="max-w-xs">
                      <label className="block text-xs font-medium text-[#57464C] mb-1">
                        Efectivo físico contado (L) *
                      </label>
                      <input
                        required
                        type="number"
                        step="0.01"
                        min={0}
                        value={countedManual}
                        onChange={(e) => setCountedManual(e.target.value)}
                        className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-base font-mono font-semibold tabular-nums"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#EFE3E6] bg-white p-4 text-xs">
                    <div>
                      <div className="text-[#6E5A61]">Efectivo esperado</div>
                      <div className="mt-0.5 font-mono text-xl font-bold text-[#2D2226] tabular-nums">
                        {formatLempiras(openSession.expectedCash)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6E5A61]">Efectivo contado</div>
                      <div className="mt-0.5 font-mono text-xl font-bold text-[#B85A74] tabular-nums">
                        {formatLempiras(effectiveCountedCash)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6E5A61]">Diferencia de caja</div>
                      {(() => {
                        const diff =
                          Math.round((effectiveCountedCash - openSession.expectedCash) * 100) / 100;
                        return (
                          <div
                            className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                              diff === 0
                                ? 'text-[#266B48]'
                                : diff > 0
                                ? 'text-[#24466E]'
                                : 'text-[#993333]'
                            }`}
                          >
                            {diff > 0 ? `+${formatLempiras(diff)} (Sobrante)` : diff < 0 ? `${formatLempiras(diff)} (Faltante)` : 'L 0.00 (Cuadrada)'}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#57464C] mb-1">
                      Observaciones de cierre
                    </label>
                    <input
                      value={closingNotes}
                      onChange={(e) => setClosingNotes(e.target.value)}
                      placeholder="Ej. Turno sin novedades / Depósito realizado"
                      className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowClosePanel(false)}
                      className="rounded-lg border border-[#E2D4D8] bg-white px-4 py-2 text-xs font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={closingBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D2226] px-5 py-2 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-60 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#D4AF7A]" />
                      <span>{closingBusy ? 'Cerrando...' : 'Confirmar cierre de caja'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Financial KPIs of Current Turn */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
                  <div className="text-[11px] text-[#6E5A61]">Fondo inicial</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#2D2226] tabular-nums">
                    {formatLempiras(openSession.openingFloat)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
                  <div className="text-[11px] text-[#6E5A61]">Ventas en efectivo</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#266B48] tabular-nums">
                    {formatLempiras(openSession.totalCashSales)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
                  <div className="text-[11px] text-[#6E5A61]">Tarjeta / Transf. / Otros</div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#2D2226] tabular-nums">
                    {formatLempiras(
                      openSession.totalCardSales +
                        openSession.totalTransferSales +
                        openSession.totalOtherSales
                    )}
                  </div>
                  <div className="text-[10px] text-[#6E5A61] font-mono tabular-nums">
                    Tarj: {formatLempiras(openSession.totalCardSales)} · Transf: {formatLempiras(openSession.totalTransferSales)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] p-4">
                  <div className="text-[11px] font-semibold text-[#7D3A4F]">
                    Efectivo esperado en caja
                  </div>
                  <div className="mt-1 font-mono text-xl font-bold text-[#B85A74] tabular-nums">
                    {formatLempiras(openSession.expectedCash)}
                  </div>
                  <div className="text-[10px] text-[#6E5A61] font-mono tabular-nums">
                    +{formatLempiras(openSession.totalInflows)} ent · -
                    {formatLempiras(openSession.totalWithdrawals + openSession.totalRegisterExpenses)} sal
                  </div>
                </div>
              </div>

              {/* Register Cash Movements (Entradas, Retiros, Gastos de Caja) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <form
                  onSubmit={handleAddMovement}
                  className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3.5"
                >
                  <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                    Registrar movimiento de caja
                  </h3>
                  <div>
                    <label className="block text-xs font-medium text-[#57464C] mb-1">
                      Tipo de movimiento
                    </label>
                    <select
                      value={movType}
                      onChange={(e) => setMovType(e.target.value as CashMovementType)}
                      className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
                    >
                      <option value="entrada">Entrada de efectivo (+)</option>
                      <option value="retiro">Retiro de efectivo (-)</option>
                      <option value="gasto_caja">Gasto pagado desde caja (-)</option>
                    </select>
                    {movType === 'gasto_caja' && (
                      <p className="mt-1 text-[11px] text-[#6E5A61]">
                        También se registrará automáticamente en el módulo de Gastos.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#57464C] mb-1">Monto (L)</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min={0.01}
                      value={movAmount}
                      onChange={(e) => setMovAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#57464C] mb-1">
                      Motivo / concepto
                    </label>
                    <input
                      required
                      value={movReason}
                      onChange={(e) => setMovReason(e.target.value)}
                      placeholder="Ej. Compra de bolsas / Sencillo agregado"
                      className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={movBusy}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#B85A74] py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{movBusy ? 'Registrando...' : 'Guardar movimiento'}</span>
                  </button>
                </form>

                <div className="lg:col-span-2 rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
                  <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                    Movimientos de este turno ({activeMovements.length})
                  </h3>
                  {activeMovements.length === 0 ? (
                    <p className="text-xs text-[#6E5A61]">
                      No se han registrado entradas, retiros o gastos manuales en este turno.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                          <tr>
                            <th className="py-2 pr-3 font-semibold">Hora</th>
                            <th className="py-2 pr-3 font-semibold">Tipo</th>
                            <th className="py-2 pr-3 font-semibold">Motivo</th>
                            <th className="py-2 pr-3 font-semibold">Usuario</th>
                            <th className="py-2 text-right font-semibold">Monto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3E7EA]">
                          {activeMovements.map((m) => (
                            <tr key={m.id}>
                              <td className="py-2.5 pr-3 font-mono text-[#6E5A61] whitespace-nowrap">
                                {new Date(m.createdAt).toLocaleTimeString('es-HN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    m.type === 'entrada' ? 'text-[#266B48]' : 'text-[#993333]'
                                  }`}
                                >
                                  {m.type === 'entrada' ? (
                                    <ArrowUpCircle className="w-3.5 h-3.5" />
                                  ) : (
                                    <ArrowDownCircle className="w-3.5 h-3.5" />
                                  )}
                                  {m.type === 'entrada'
                                    ? 'Entrada'
                                    : m.type === 'retiro'
                                    ? 'Retiro'
                                    : 'Gasto de caja'}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 text-[#2D2226]">{m.reason}</td>
                              <td className="py-2.5 pr-3 text-[#6E5A61]">{m.actorName}</td>
                              <td
                                className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                                  m.type === 'entrada' ? 'text-[#266B48]' : 'text-[#993333]'
                                }`}
                              >
                                {m.type === 'entrada' ? '+' : '-'}
                                {formatLempiras(m.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== TAB: HISTORIAL ==================== */}
      {subTab === 'historial' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-[#EFE3E6] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Caja / Cajero</th>
                  <th className="px-4 py-3 font-semibold">Apertura / Cierre</th>
                  <th className="px-4 py-3 text-right font-semibold">Inicial</th>
                  <th className="px-4 py-3 text-right font-semibold">Ventas Efec.</th>
                  <th className="px-4 py-3 text-right font-semibold">Otros Métodos</th>
                  <th className="px-4 py-3 text-right font-semibold">Esperado</th>
                  <th className="px-4 py-3 text-right font-semibold">Contado</th>
                  <th className="px-4 py-3 text-right font-semibold">Diferencia</th>
                  <th className="px-4 py-3 font-semibold">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E7EA]">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#6E5A61]">
                      Aún no existen sesiones de caja registradas.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-[#FDF9FA]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#2D2226]">{s.registerName}</div>
                        <div className="text-[11px] text-[#6E5A61]">
                          {s.cashierName} · {s.status === 'abierta' ? 'Abierta' : 'Cerrada'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-[#57464C]">
                        <div>Ab: {new Date(s.openedAt).toLocaleString('es-HN')}</div>
                        {s.closedAt && <div>Ci: {new Date(s.closedAt).toLocaleString('es-HN')}</div>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatLempiras(s.openingFloat)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#266B48]">
                        {formatLempiras(s.totalCashSales)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatLempiras(s.totalCardSales + s.totalTransferSales + s.totalOtherSales)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatLempiras(s.expectedCash)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {s.status === 'cerrada' ? formatLempiras(s.countedCash) : '—'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                          s.status === 'abierta'
                            ? 'text-[#6E5A61]'
                            : s.difference === 0
                            ? 'text-[#266B48]'
                            : s.difference > 0
                            ? 'text-[#24466E]'
                            : 'text-[#993333]'
                        }`}
                      >
                        {s.status === 'abierta' ? 'En curso' : formatLempiras(s.difference)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setInspectedSessionId(inspectedSessionId === s.id ? null : s.id)
                          }
                          className="text-[#B85A74] font-semibold hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {inspectedSessionId === s.id ? 'Ocultar' : 'Ver movs'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {inspectedSession && (
            <div className="rounded-xl border border-[#D4AF7A]/70 bg-[#FDF9FA] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-editorial text-lg font-semibold text-[#2D2226]">
                    Movimientos de {inspectedSession.registerName} ({inspectedSession.cashierName})
                  </h4>
                  {(inspectedSession.openingNotes || inspectedSession.closingNotes) && (
                    <p className="text-xs text-[#6E5A61]">
                      {inspectedSession.openingNotes && `Apertura: ${inspectedSession.openingNotes} `}
                      {inspectedSession.closingNotes && `· Cierre: ${inspectedSession.closingNotes}`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedSessionId(null)}
                  className="text-xs text-[#7D3A4F] hover:underline cursor-pointer"
                >
                  Cerrar detalle
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white rounded-lg border border-[#EFE3E6] p-3">
                <div>Efectivo: <strong className="font-mono">{formatLempiras(inspectedSession.totalCashSales)}</strong></div>
                <div>Tarjeta: <strong className="font-mono">{formatLempiras(inspectedSession.totalCardSales)}</strong></div>
                <div>Transferencia: <strong className="font-mono">{formatLempiras(inspectedSession.totalTransferSales)}</strong></div>
                <div>Otros: <strong className="font-mono">{formatLempiras(inspectedSession.totalOtherSales)}</strong></div>
              </div>
              {movements.filter((m) => m.sessionId === inspectedSession.id).length === 0 ? (
                <p className="text-xs text-[#6E5A61]">Sin entradas/retiros manuales en este turno.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {movements
                    .filter((m) => m.sessionId === inspectedSession.id)
                    .map((m) => (
                      <div key={m.id} className="flex justify-between rounded bg-white px-3 py-2 border border-[#EFE3E6]">
                        <span>
                          <strong className="capitalize">{m.type.replace('_', ' ')}</strong> · {m.reason} ({m.actorName})
                        </span>
                        <span className="font-mono font-semibold">
                          {m.type === 'entrada' ? '+' : '-'}
                          {formatLempiras(m.amount)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB: REPORTES POR TURNO, CAJERO Y DÍA ==================== */}
      {subTab === 'reportes' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4 text-xs">
            <label className="font-medium text-[#57464C]">
              Filtrar fecha:
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="ml-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="font-medium text-[#57464C]">
              Cajero:
              <select
                value={filterCashier}
                onChange={(e) => setFilterCashier(e.target.value)}
                className="ml-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5"
              >
                <option value="all">Todos los cajeros</option>
                {uniqueCashiers.map(([email, name]) => (
                  <option key={email} value={email}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {(filterDate || filterCashier !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setFilterDate('');
                  setFilterCashier('all');
                }}
                className="text-[#B85A74] font-semibold hover:underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
              Consolidado diario de caja registradora
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Fecha</th>
                    <th className="py-2 pr-3 text-right font-semibold">Turnos</th>
                    <th className="py-2 pr-3 text-right font-semibold">Tickets</th>
                    <th className="py-2 pr-3 text-right font-semibold">Efectivo</th>
                    <th className="py-2 pr-3 text-right font-semibold">Tarjeta</th>
                    <th className="py-2 pr-3 text-right font-semibold">Transferencia</th>
                    <th className="py-2 pr-3 text-right font-semibold">Otros</th>
                    <th className="py-2 text-right font-semibold">Diferencias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7EA]">
                  {dailyGroupedReport.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-[#6E5A61]">
                        No hay datos diarios para el filtro seleccionado.
                      </td>
                    </tr>
                  ) : (
                    dailyGroupedReport.map((d) => (
                      <tr key={d.date}>
                        <td className="py-2.5 pr-3 font-mono font-medium text-[#2D2226]">{d.date}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{d.shifts}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{d.salesCount}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatLempiras(d.cashSales)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatLempiras(d.cardSales)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatLempiras(d.transferSales)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{formatLempiras(d.otherSales)}</td>
                        <td
                          className={`py-2.5 text-right font-mono font-semibold tabular-nums ${
                            d.differences === 0
                              ? 'text-[#266B48]'
                              : d.differences > 0
                              ? 'text-[#24466E]'
                              : 'text-[#993333]'
                          }`}
                        >
                          {formatLempiras(d.differences)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
