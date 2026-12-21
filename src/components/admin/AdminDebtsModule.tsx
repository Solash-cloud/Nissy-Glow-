import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Trash2, Wallet, X} from 'lucide-react';
import type {
  DebtPayment,
  DebtRecord,
  DebtType,
  PosPaymentMethod,
  Supplier,
  UserProfile,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {
  createDebt,
  deleteDebt,
  fetchDebtsAndPayments,
  fetchSuppliers,
  registerDebtPaymentTransaction,
} from '../../lib/erpService';

interface AdminDebtsModuleProps {
  user: UserProfile;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminDebtsModule: React.FC<AdminDebtsModuleProps> = ({
  user,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [payments, setPayments] = useState<DebtPayment[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | DebtType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendiente' | 'parcial' | 'pagada'>('all');

  // New Debt Form
  const [showNew, setShowNew] = useState(false);
  const [tipo, setTipo] = useState<DebtType>('por_cobrar');
  const [partyId, setPartyId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [initialPaid, setInitialPaid] = useState('0');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [savingDebt, setSavingDebt] = useState(false);

  // Payment / Abono Modal
  const [abonoDebt, setAbonoDebt] = useState<DebtRecord | null>(null);
  const [abonoAmount, setAbonoAmount] = useState('');
  const [abonoMethod, setAbonoMethod] = useState<PosPaymentMethod>('efectivo');
  const [abonoDate, setAbonoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [abonoNotes, setAbonoNotes] = useState('');
  const [savingAbono, setSavingAbono] = useState(false);

  // Expanded history
  const [expandedDebtId, setExpandedDebtId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [debtRes, supList] = await Promise.all([
        fetchDebtsAndPayments(),
        fetchSuppliers().catch(() => [] as Supplier[]),
      ]);
      setDebts(debtRes.debts);
      setPayments(debtRes.payments);
      setSuppliers(supList);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar las deudas y abonos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDebt(true);
    try {
      await createDebt({
        tipo,
        partyId,
        partyName,
        partyPhone,
        description,
        totalAmount: Number(totalAmount || 0),
        initialPaid: Number(initialPaid || 0),
        dueDate,
        notes,
      });
      setShowNew(false);
      setPartyId('');
      setPartyName('');
      setPartyPhone('');
      setDescription('');
      setTotalAmount('');
      setInitialPaid('0');
      setDueDate('');
      setNotes('');
      await loadData();
      onNotice('Cuenta registrada correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar la cuenta.');
    } finally {
      setSavingDebt(false);
    }
  };

  const handleRegisterAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoDebt) return;
    setSavingAbono(true);
    try {
      await registerDebtPaymentTransaction({
        debtId: abonoDebt.id,
        amount: Number(abonoAmount || 0),
        paymentMethod: abonoMethod,
        date: abonoDate,
        notes: abonoNotes,
        actorEmail: user.email,
        recordInFinanceLedger: true,
      });
      setAbonoDebt(null);
      setAbonoAmount('');
      setAbonoNotes('');
      await loadData();
      onNotice('Abono aplicado y reflejado en finanzas.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el abono.');
    } finally {
      setSavingAbono(false);
    }
  };

  const totals = useMemo(() => {
    const receivable = debts
      .filter((d) => d.tipo === 'por_cobrar' && d.status !== 'pagada')
      .reduce((s, d) => s + d.balance, 0);
    const payable = debts
      .filter((d) => d.tipo === 'por_pagar' && d.status !== 'pagada')
      .reduce((s, d) => s + d.balance, 0);
    return {receivable, payable};
  }, [debts]);

  const filtered = useMemo(() => {
    return debts.filter((d) => {
      if (typeFilter !== 'all' && d.tipo !== typeFilter) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      return true;
    });
  }, [debts, typeFilter, statusFilter]);

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando cuentas por cobrar y por pagar...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] p-4">
          <div className="text-xs font-medium text-[#266B48]">Total por cobrar (Clientes)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#266B48] tabular-nums">
            {formatLempiras(totals.receivable)}
          </div>
        </div>
        <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] p-4">
          <div className="text-xs font-medium text-[#993333]">Total por pagar (Proveedores)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#993333] tabular-nums">
            {formatLempiras(totals.payable)}
          </div>
        </div>
      </div>

      {/* Filters + New Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg bg-[#F5EBEE] p-1 font-semibold">
            <button
              type="button"
              onClick={() => setTypeFilter('all')}
              className={`rounded-md px-3 py-1.5 cursor-pointer ${
                typeFilter === 'all' ? 'bg-white text-[#2D2226]' : 'text-[#57464C]'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('por_cobrar')}
              className={`rounded-md px-3 py-1.5 cursor-pointer ${
                typeFilter === 'por_cobrar' ? 'bg-white text-[#266B48]' : 'text-[#57464C]'
              }`}
            >
              Por cobrar
            </button>
            <button
              type="button"
              onClick={() => setTypeFilter('por_pagar')}
              className={`rounded-md px-3 py-1.5 cursor-pointer ${
                typeFilter === 'por_pagar' ? 'bg-white text-[#993333]' : 'text-[#57464C]'
              }`}
            >
              Por pagar
            </button>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-1.5"
          >
            <option value="all">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="parcial">Parcial</option>
            <option value="pagada">Pagada</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar deuda / cuenta</span>
        </button>
      </div>

      {showNew && (
        <form
          onSubmit={handleCreateDebt}
          className="rounded-xl border border-[#D4AF7A]/70 bg-[#FDF9FA] p-5 space-y-4 text-xs"
        >
          <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Nueva cuenta por cobrar o por pagar
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => {
                  setTipo(e.target.value as DebtType);
                  setPartyId('');
                }}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              >
                <option value="por_cobrar">Por cobrar (Cliente nos debe)</option>
                <option value="por_pagar">Por pagar (Debemos a proveedor)</option>
              </select>
            </div>
            {tipo === 'por_pagar' && suppliers.length > 0 && (
              <div>
                <label className="block font-medium text-[#57464C] mb-1">
                  Proveedor registrado (opcional)
                </label>
                <select
                  value={partyId}
                  onChange={(e) => {
                    const sup = suppliers.find((s) => s.id === e.target.value);
                    setPartyId(e.target.value);
                    if (sup) {
                      setPartyName(sup.name);
                      setPartyPhone(sup.phone);
                    }
                  }}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
                >
                  <option value="">Seleccionar proveedor...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block font-medium text-[#57464C] mb-1">
                {tipo === 'por_cobrar' ? 'Nombre del cliente *' : 'Nombre del proveedor / acreedor *'}
              </label>
              <input
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Teléfono</label>
              <input
                value={partyPhone}
                onChange={(e) => setPartyPhone(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Concepto *</label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ej. Pedido apartado / Lote de labiales"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Monto total (L) *</label>
              <input
                required
                type="number"
                step="0.01"
                min={0.01}
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Abono inicial (L)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={initialPaid}
                onChange={(e) => setInitialPaid(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Fecha límite</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Notas</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="rounded-lg border border-[#E2D4D8] bg-white px-4 py-2 font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingDebt}
              className="rounded-lg bg-[#B85A74] px-5 py-2 font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              {savingDebt ? 'Guardando...' : 'Guardar cuenta'}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-8 text-center text-sm text-[#6E5A61] space-y-2">
          <Wallet className="w-7 h-7 text-[#B85A74] mx-auto" />
          <p>No hay cuentas por cobrar o por pagar registradas con este filtro.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((d) => {
            const debtPayments = payments.filter((p) => p.debtId === d.id);
            const isExpanded = expandedDebtId === d.id;
            return (
              <div key={d.id} className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-semibold ${
                          d.tipo === 'por_cobrar' ? 'text-[#266B48]' : 'text-[#993333]'
                        }`}
                      >
                        {d.tipo === 'por_cobrar' ? 'Por cobrar' : 'Por pagar'}
                      </span>
                      <span className="text-[#C8B2BA]">·</span>
                      <strong className="text-sm text-[#2D2226]">{d.partyName}</strong>
                      {d.partyPhone && <span className="font-mono text-[#6E5A61]">({d.partyPhone})</span>}
                    </div>
                    <div className="text-[#57464C] mt-0.5">
                      {d.description}
                      {d.dueDate && ` · Vence: ${d.dueDate}`}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[10px] text-[#6E5A61]">
                        Total: {formatLempiras(d.totalAmount)} · Abonado: {formatLempiras(d.paidAmount)}
                      </div>
                      <div className="text-base font-bold text-[#2D2226]">
                        Saldo: {formatLempiras(d.balance)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {d.status !== 'pagada' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAbonoDebt(d);
                            setAbonoAmount(String(d.balance));
                            setAbonoNotes('');
                          }}
                          className="rounded-lg bg-[#2D2226] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#443439] cursor-pointer"
                        >
                          Registrar abono
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedDebtId(isExpanded ? null : d.id)}
                        className="rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-[11px] font-medium cursor-pointer"
                      >
                        {isExpanded ? 'Ocultar abonos' : `Abonos (${debtPayments.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDebt(d.id);
                          await loadData();
                          onNotice('Cuenta eliminada.');
                        }}
                        className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#F3E7EA] pt-2.5 space-y-1.5">
                    {debtPayments.length === 0 ? (
                      <p className="text-[#6E5A61]">Aún no se han registrado abonos para esta cuenta.</p>
                    ) : (
                      debtPayments.map((p) => (
                        <div
                          key={p.id}
                          className="flex justify-between rounded bg-[#FDF9FA] px-3 py-1.5"
                        >
                          <span>
                            <strong className="font-mono">{p.date}</strong> · {p.paymentMethod} ·{' '}
                            {p.notes || 'Abono'} ({p.actorEmail})
                          </span>
                          <span className="font-mono font-semibold text-[#266B48] tabular-nums">
                            {formatLempiras(p.amount)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Abono Modal */}
      {abonoDebt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onSubmit={handleRegisterAbono}
            className="w-full max-w-md rounded-2xl border border-[#D4AF7A]/70 bg-white p-5 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-2.5">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Registrar abono · {abonoDebt.partyName}
              </h3>
              <button
                type="button"
                onClick={() => setAbonoDebt(null)}
                className="p-1 text-[#57464C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-[#FDF9FA] p-3 font-mono tabular-nums">
              Saldo pendiente actual: <strong>{formatLempiras(abonoDebt.balance)}</strong>
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Monto del abono (L) *</label>
              <input
                required
                type="number"
                step="0.01"
                min={0.01}
                max={abonoDebt.balance}
                value={abonoAmount}
                onChange={(e) => setAbonoAmount(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Método de pago</label>
                <select
                  value={abonoMethod}
                  onChange={(e) => setAbonoMethod(e.target.value as PosPaymentMethod)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2"
                >
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta</option>
                  <option value="transferencia">Transferencia</option>
                  <option value="otro">Otro</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#57464C] mb-1">Fecha</label>
                <input
                  type="date"
                  value={abonoDate}
                  onChange={(e) => setAbonoDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Nota</label>
              <input
                value={abonoNotes}
                onChange={(e) => setAbonoNotes(e.target.value)}
                placeholder="Ej. Abono parcial quincena"
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbonoDebt(null)}
                className="rounded-lg border border-[#E2D4D8] px-4 py-2 font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingAbono}
                className="rounded-lg bg-[#B85A74] px-5 py-2 font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
              >
                {savingAbono ? 'Aplicando...' : 'Aplicar abono'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
