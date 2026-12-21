import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Search, Trash2} from 'lucide-react';
import type {IncomeCategory, IncomeRecord, UserProfile} from '../../types';
import {formatLempiras} from '../../lib/api';
import {createIncome, deleteIncome, fetchIncomes} from '../../lib/erpService';

interface AdminIncomesModuleProps {
  user: UserProfile;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const INCOME_CAT_LABELS: Record<IncomeCategory, string> = {
  venta_pos: 'Venta Tienda Física (POS)',
  venta_online: 'Venta Tienda Online',
  abono_deuda: 'Abono recibido',
  aporte_capital: 'Aporte de capital',
  otros: 'Otros ingresos',
};

export const AdminIncomesModule: React.FC<AdminIncomesModuleProps> = ({
  user,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [catFilter, setCatFilter] = useState<'all' | IncomeCategory>('all');
  const [search, setSearch] = useState('');

  // Form
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<IncomeCategory>('aporte_capital');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<IncomeRecord['paymentMethod']>('efectivo');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceCode, setReferenceCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const list = await fetchIncomes();
      setIncomes(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los ingresos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createIncome({
        description,
        category,
        amount: Number(amount || 0),
        paymentMethod,
        date,
        referenceCode,
        actorEmail: user.email,
      });
      setDescription('');
      setAmount('');
      setReferenceCode('');
      await loadData();
      onNotice('Ingreso registrado correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo registrar el ingreso.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return incomes.filter((inc) => {
      if (catFilter !== 'all' && inc.category !== catFilter) return false;
      if (!q) return true;
      return (
        inc.description.toLowerCase().includes(q) ||
        inc.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [incomes, catFilter, search]);

  const totalFiltered = useMemo(
    () => filtered.reduce((s, i) => s + i.amount, 0),
    [filtered]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando registro de ingresos...</p>;
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4"
      >
        <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
          Registrar nuevo ingreso
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
          <input
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descripción (ej. Aporte de capital inicial, venta directa...)"
            className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-2"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as IncomeCategory)}
            className="rounded-lg border border-[#E2D4D8] px-3 py-2"
          >
            <option value="aporte_capital">Aporte de capital</option>
            <option value="venta_online">Venta online</option>
            <option value="abono_deuda">Abono recibido</option>
            <option value="otros">Otros ingresos</option>
          </select>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as IncomeRecord['paymentMethod'])}
            className="rounded-lg border border-[#E2D4D8] px-3 py-2"
          >
            <option value="efectivo">Efectivo</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="transferencia">Transferencia</option>
            <option value="otro">Otro</option>
          </select>
          <input
            required
            type="number"
            step="0.01"
            min={0.01}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Monto (L)"
            className="rounded-lg border border-[#E2D4D8] px-3 py-2 font-mono"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-[#E2D4D8] px-3 py-2 font-mono"
          />
          <input
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
            placeholder="Referencia / Comprobante (opcional)"
            className="sm:col-span-4 rounded-lg border border-[#E2D4D8] px-3 py-2"
          />
          <button
            type="submit"
            disabled={submitting}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B85A74] py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Guardando...' : 'Agregar ingreso'}</span>
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar ingreso o referencia..."
                className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}
              className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
            >
              <option value="all">Todas las categorías</option>
              {Object.entries(INCOME_CAT_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs text-[#57464C]">
            Total mostrado:{' '}
            <strong className="font-mono text-sm text-[#266B48] tabular-nums">
              {formatLempiras(totalFiltered)}
            </strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Fecha</th>
                <th className="px-3 py-2.5 font-semibold">Descripción</th>
                <th className="px-3 py-2.5 font-semibold">Categoría</th>
                <th className="px-3 py-2.5 font-semibold">Método</th>
                <th className="px-3 py-2.5 text-right font-semibold">Monto</th>
                <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7EA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-[#6E5A61]">
                    No hay ingresos registrados aún.
                  </td>
                </tr>
              ) : (
                filtered.map((inc) => (
                  <tr key={inc.id}>
                    <td className="px-3 py-2.5 font-mono text-[#6E5A61] whitespace-nowrap">{inc.date}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#2D2226]">{inc.description}</div>
                      {inc.referenceCode && (
                        <div className="text-[10px] font-mono text-[#8E767E]">Ref: {inc.referenceCode}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[#57464C]">{INCOME_CAT_LABELS[inc.category]}</td>
                    <td className="px-3 py-2.5 capitalize text-[#57464C]">{inc.paymentMethod}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#266B48] tabular-nums">
                      {formatLempiras(inc.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!inc.sourceId ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteIncome(inc.id);
                            await loadData();
                            onNotice('Ingreso eliminado.');
                          }}
                          className="text-[#993333] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-[#8E767E]">Automático</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
