import React, {useEffect, useMemo, useState} from 'react';
import {Plus, Search, Trash2} from 'lucide-react';
import type {Expense, ExpenseCategory} from '../../types';
import {formatLempiras} from '../../lib/api';
import {createAdminExpense, deleteAdminExpense, fetchAdminExpenses} from '../../lib/storeService';

interface AdminExpensesModuleProps {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  inventario: 'Compra de inventario',
  empaque: 'Empaque y bolsas',
  envios: 'Envíos y logística',
  publicidad: 'Publicidad / Marketing',
  operativo: 'Gastos operativos (renta, luz, internet)',
  proveedores: 'Pago a proveedores',
  caja: 'Gasto menor de caja',
  otros: 'Otros gastos',
};

export const AdminExpensesModule: React.FC<AdminExpensesModuleProps> = ({
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [catFilter, setCatFilter] = useState<'all' | ExpenseCategory>('all');
  const [search, setSearch] = useState('');

  const [expDesc, setExpDesc] = useState('');
  const [expCat, setExpCat] = useState<ExpenseCategory>('empaque');
  const [expAmt, setExpAmt] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const list = await fetchAdminExpenses();
      setExpenses(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los gastos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExpenses();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createAdminExpense({
        description: expDesc,
        category: expCat,
        amount: Number(expAmt),
        date: expDate,
        notes: expNotes,
      });
      setExpDesc('');
      setExpAmt('');
      setExpNotes('');
      await loadExpenses();
      onNotice('Gasto registrado correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al registrar gasto.');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((ex) => {
      if (catFilter !== 'all' && ex.category !== catFilter) return false;
      if (!q) return true;
      return (
        ex.description.toLowerCase().includes(q) ||
        (ex.notes || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, catFilter, search]);

  const totalFiltered = useMemo(
    () => filtered.reduce((s, ex) => s + ex.amount, 0),
    [filtered]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando registro de gastos...</p>;
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4"
      >
        <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
          Registrar nuevo gasto
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 text-xs">
          <input
            required
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Descripción del gasto (ej. Compra de cajas, pauta IG)"
            className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-2"
          />
          <select
            value={expCat}
            onChange={(e) => setExpCat(e.target.value as ExpenseCategory)}
            className="rounded-lg border border-[#E2D4D8] px-3 py-2"
          >
            {Object.entries(EXPENSE_LABELS).map(([k, lbl]) => (
              <option key={k} value={k}>
                {lbl}
              </option>
            ))}
          </select>
          <input
            required
            type="number"
            step="0.01"
            min={0.01}
            value={expAmt}
            onChange={(e) => setExpAmt(e.target.value)}
            placeholder="Monto (L)"
            className="rounded-lg border border-[#E2D4D8] px-3 py-2 font-mono"
          />
          <input
            type="date"
            value={expDate}
            onChange={(e) => setExpDate(e.target.value)}
            className="rounded-lg border border-[#E2D4D8] px-3 py-2 font-mono"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B85A74] py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? '...' : 'Agregar'}</span>
          </button>
          <input
            value={expNotes}
            onChange={(e) => setExpNotes(e.target.value)}
            placeholder="Notas adicionales (opcional)"
            className="sm:col-span-6 rounded-lg border border-[#E2D4D8] px-3 py-2"
          />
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
                placeholder="Buscar gasto..."
                className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}
              className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
            >
              <option value="all">Todas las categorías</option>
              {Object.entries(EXPENSE_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </div>
          <div className="text-xs text-[#57464C]">
            Total gastos:{' '}
            <strong className="font-mono text-sm text-[#993333] tabular-nums">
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
                <th className="px-3 py-2.5 text-right font-semibold">Monto</th>
                <th className="px-3 py-2.5 text-right font-semibold">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7EA]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-[#6E5A61]">
                    No hay gastos registrados en esta categoría.
                  </td>
                </tr>
              ) : (
                filtered.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-3 py-2.5 font-mono text-[#6E5A61] whitespace-nowrap">{ex.date}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#2D2226]">{ex.description}</div>
                      {ex.notes && <div className="text-[10px] text-[#6E5A61]">{ex.notes}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-[#57464C]">{EXPENSE_LABELS[ex.category] || ex.category}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#993333] tabular-nums">
                      {formatLempiras(ex.amount)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdminExpense(ex.id);
                          await loadExpenses();
                          onNotice('Gasto eliminado.');
                        }}
                        className="text-[#993333] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
