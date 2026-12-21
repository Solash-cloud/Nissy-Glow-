import React, {useEffect, useMemo, useState} from 'react';
import {Edit3, Plus, Search, Trash2, Truck, X} from 'lucide-react';
import type {DebtRecord, Supplier} from '../../types';
import {formatLempiras} from '../../lib/api';
import {
  deleteSupplier,
  fetchDebtsAndPayments,
  fetchSuppliers,
  saveSupplier,
} from '../../lib/erpService';

interface AdminSuppliersModuleProps {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminSuppliersModule: React.FC<AdminSuppliersModuleProps> = ({
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [supList, debtRes] = await Promise.all([
        fetchSuppliers(),
        fetchDebtsAndPayments().catch(() => ({debts: [] as DebtRecord[], payments: []})),
      ]);
      setSuppliers(supList);
      setDebts(debtRes.debts);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron cargar los proveedores.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await saveSupplier({
        id: editing.id,
        name: editing.name || '',
        contactName: editing.contactName,
        phone: editing.phone,
        email: editing.email,
        rtn: editing.rtn,
        address: editing.address,
        category: editing.category,
        notes: editing.notes,
        active: editing.active !== false,
      });
      setEditing(null);
      await loadData();
      onNotice('Proveedor guardado correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al guardar proveedor.');
    } finally {
      setSaving(false);
    }
  };

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.contactName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.rtn.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando proveedores...</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar proveedor, contacto, categoría o RTN..."
            className="w-full rounded-lg border border-[#E2D4D8] pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({
              name: '',
              contactName: '',
              phone: '',
              email: '',
              rtn: '',
              address: '',
              category: 'Cosméticos / Skincare',
              notes: '',
              active: true,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo proveedor</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-[#D4AF7A]/70 bg-[#FDF9FA] p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-2.5">
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
              {editing.id ? 'Editar proveedor' : 'Registrar proveedor'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1 text-[#57464C] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Empresa / Proveedor *</label>
              <input
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({...editing, name: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Contacto principal</label>
              <input
                value={editing.contactName || ''}
                onChange={(e) => setEditing({...editing, contactName: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Rubro / Categoría</label>
              <input
                value={editing.category || ''}
                onChange={(e) => setEditing({...editing, category: e.target.value})}
                placeholder="Ej. Maquillaje, Empaques, Ropa"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Teléfono / WhatsApp</label>
              <input
                value={editing.phone || ''}
                onChange={(e) => setEditing({...editing, phone: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">Correo electrónico</label>
              <input
                type="email"
                value={editing.email || ''}
                onChange={(e) => setEditing({...editing, email: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-[#57464C] mb-1">RTN</label>
              <input
                value={editing.rtn || ''}
                onChange={(e) => setEditing({...editing, rtn: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#57464C] mb-1">Dirección</label>
              <input
                value={editing.address || ''}
                onChange={(e) => setEditing({...editing, address: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.active !== false}
                  onChange={(e) => setEditing({...editing, active: e.target.checked})}
                />
                <span>Proveedor activo</span>
              </label>
            </div>
            <div className="sm:col-span-3">
              <label className="block font-medium text-[#57464C] mb-1">Notas comerciales</label>
              <input
                value={editing.notes || ''}
                onChange={(e) => setEditing({...editing, notes: e.target.value})}
                placeholder="Días de crédito, cuentas bancarias, condiciones de entrega..."
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-[#E2D4D8] bg-white px-4 py-2 text-xs font-medium cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#B85A74] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar proveedor'}
            </button>
          </div>
        </form>
      )}

      {filteredSuppliers.length === 0 ? (
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-8 text-center text-sm text-[#6E5A61] space-y-2">
          <Truck className="w-7 h-7 text-[#B85A74] mx-auto" />
          <p>No hay proveedores registrados todavía. Agrega tus proveedores de mercancía, empaques y envíos.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#EFE3E6] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
              <tr>
                <th className="px-4 py-3 font-semibold">Proveedor</th>
                <th className="px-4 py-3 font-semibold">Contacto</th>
                <th className="px-4 py-3 font-semibold">Rubro</th>
                <th className="px-4 py-3 text-right font-semibold">Saldo por pagar</th>
                <th className="px-4 py-3 font-semibold">Estado</th>
                <th className="px-4 py-3 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7EA]">
              {filteredSuppliers.map((s) => {
                const payable = debts
                  .filter(
                    (d) =>
                      d.tipo === 'por_pagar' &&
                      d.status !== 'pagada' &&
                      (d.partyId === s.id || d.partyName.toLowerCase() === s.name.toLowerCase())
                  )
                  .reduce((sum, d) => sum + d.balance, 0);
                return (
                  <tr key={s.id} className="hover:bg-[#FDF9FA]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#2D2226]">{s.name}</div>
                      {s.rtn && <div className="text-[10px] font-mono text-[#6E5A61]">RTN: {s.rtn}</div>}
                    </td>
                    <td className="px-4 py-3 text-[#57464C]">
                      <div>{s.contactName || '—'}</div>
                      <div className="text-[11px] font-mono text-[#6E5A61]">
                        {[s.phone, s.email].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#57464C]">{s.category || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#993333]">
                      {payable > 0 ? formatLempiras(payable) : 'L 0.00'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={s.active ? 'font-semibold text-[#266B48]' : 'text-[#8E767E]'}>
                        {s.active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-2.5 py-1 text-[11px] font-medium hover:border-[#B85A74] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSupplier(s.id);
                            await loadData();
                            onNotice('Proveedor eliminado.');
                          }}
                          className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] hover:bg-[#FDF0F0] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
