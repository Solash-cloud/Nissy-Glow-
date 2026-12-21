import React, {useDeferredValue, useEffect, useMemo, useState} from 'react';
import {AlertTriangle, Boxes, FileSpreadsheet, Search} from 'lucide-react';
import type {
  AdminProduct,
  Category,
  InventoryMovement,
  SpecialCollection,
  UserProfile,
} from '../../types';
import {formatLempiras, isLowStockProduct} from '../../lib/api';
import {
  fetchAdminInventory,
  fetchAdminProductsAndCategories,
  normalizeLowStockAlerts,
  registerAdminInventoryMovement,
  setAdminProductsStockBatch,
} from '../../lib/storeService';
import {ExcelInventoryModal} from './ExcelInventoryModal';

interface AdminInventoryModuleProps {
  user: UserProfile;
  onDataMutated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminInventoryModule: React.FC<AdminInventoryModuleProps> = ({
  user,
  onDataMutated,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<SpecialCollection[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');
  const [search, setSearch] = useState('');
  const [visibleStockLimit, setVisibleStockLimit] = useState(30);
  const [channelFilter, setChannelFilter] = useState<'all' | 'pos' | 'online' | 'manual'>('all');

  const [movProductId, setMovProductId] = useState('');
  const [movType, setMovType] = useState<'entrada' | 'ajuste' | 'devolucion' | 'perdida'>('entrada');
  const [movQty, setMovQty] = useState(5);
  const [movReason, setMovReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resettingAlerts, setResettingAlerts] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  const loadInventory = async () => {
    setLoading(true);
    try {
      const [res, catRes] = await Promise.all([
        fetchAdminInventory(),
        fetchAdminProductsAndCategories(),
      ]);
      setProducts(res.products);
      setMovements(res.movements);
      setCategories(catRes.categories);
      setCollections(catRes.collections);
      if (!movProductId && res.products[0]) setMovProductId(res.products[0].id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo cargar el inventario.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInventory();
  }, []);

  const lowStockProducts = useMemo(
    () => products.filter((p) => isLowStockProduct(p)),
    [products]
  );
  const outOfStockProducts = useMemo(
    () => products.filter((p) => p.stock <= 0 || p.status === 'agotado'),
    [products]
  );
  const highAlerts = useMemo(
    () => lowStockProducts.filter((p) => p.minStockAlert > 3),
    [lowStockProducts]
  );
  const singleUnitLowAlerts = useMemo(
    () => lowStockProducts.filter((p) => p.stock === 1),
    [lowStockProducts]
  );

  const inventoryStats = useMemo(() => {
    const totalUnits = products.reduce((s, p) => s + Math.max(0, p.stock), 0);
    const costValue = products.reduce((s, p) => s + Math.max(0, p.stock) * Math.max(0, p.costPrice), 0);
    const retailValue = products.reduce((s, p) => s + Math.max(0, p.stock) * Math.max(0, p.salePrice), 0);
    return {totalUnits, costValue, retailValue};
  }, [products]);

  const handleRegisterMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movProductId) return;
    setSubmitting(true);
    try {
      await registerAdminInventoryMovement({
        productId: movProductId,
        type: movType,
        quantity: movQty,
        reason: movReason,
        actorEmail: user.email,
        channel: 'manual',
      });
      setMovReason('');
      await loadInventory();
      onDataMutated();
      onNotice('Movimiento de inventario registrado correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al registrar movimiento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNormalizeHighAlerts = async () => {
    if (highAlerts.length === 0) return;
    setResettingAlerts(true);
    try {
      const updated = await normalizeLowStockAlerts(
        highAlerts.map((p) => p.id),
        3
      );
      await loadInventory();
      onDataMutated();
      onNotice(`Límite de alerta ajustado a ≤ 3 uds en ${updated} producto(s).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron ajustar las alertas.');
    } finally {
      setResettingAlerts(false);
    }
  };

  const handleSilenceSingleUnitAlerts = async () => {
    if (singleUnitLowAlerts.length === 0) return;
    setResettingAlerts(true);
    try {
      const updated = await normalizeLowStockAlerts(
        singleUnitLowAlerts.map((p) => p.id),
        0
      );
      await loadInventory();
      onDataMutated();
      onNotice(`Alerta desactivada para ${updated} pieza(s) única(s) con stock 1.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron actualizar las alertas.');
    } finally {
      setResettingAlerts(false);
    }
  };

  const handleSetSingleAlertsToTen = async () => {
    const targets = singleUnitLowAlerts.filter(
      (p) => p.categoryId !== 'cat-calzado' && p.condition !== 'segunda_mano'
    );
    if (targets.length === 0) return;
    setResettingAlerts(true);
    try {
      const updated = await setAdminProductsStockBatch({
        items: targets.map((p) => ({productId: p.id, targetStock: 10})),
        reason: 'Stock estándar de 10 unidades asignado',
        actorEmail: user.email,
      });
      await loadInventory();
      onDataMutated();
      onNotice(`Se asignaron 10 unidades en stock a ${updated} producto(s).`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setResettingAlerts(false);
    }
  };

  const handleQuickSetStock = async (p: AdminProduct, targetStock: number, reason: string) => {
    setResettingAlerts(true);
    try {
      await setAdminProductsStockBatch({
        items: [{productId: p.id, targetStock}],
        reason,
        actorEmail: user.email,
      });
      await loadInventory();
      onDataMutated();
      onNotice(`${p.name} actualizado a ${targetStock} en stock.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
    } finally {
      setResettingAlerts(false);
    }
  };

  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setVisibleStockLimit(30);
  }, [deferredSearch, stockFilter]);

  const filteredStockRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === 'low' && !isLowStockProduct(p)) return false;
      if (stockFilter === 'out' && !(p.stock <= 0 || p.status === 'agotado')) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [products, stockFilter, deferredSearch]);

  const visibleStockRows = useMemo(
    () => filteredStockRows.slice(0, visibleStockLimit),
    [filteredStockRows, visibleStockLimit]
  );

  const stockTableRows = useMemo(
    () =>
      visibleStockRows.map((p) => {
        const isFootwear = p.categoryId === 'cat-calzado' || p.condition === 'segunda_mano';
        return (
          <tr key={p.id}>
            <td className="py-2 pr-3 font-mono text-[#6E5A61]">
              {p.sku}
              {p.barcode ? ` / ${p.barcode}` : ''}
            </td>
            <td className="py-2 pr-3 font-medium text-[#2D2226]">{p.name}</td>
            <td className="py-2 pr-3 text-right font-mono font-bold tabular-nums">
              {p.stock}
            </td>
            <td className="py-2 pr-3 text-right font-mono text-[#6E5A61] tabular-nums">
              {p.minStockAlert}
            </td>
            <td className="py-2 pr-3">
              {p.stock <= 0 || p.status === 'agotado' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#993333]">
                  <AlertTriangle className="w-3 h-3" /> Agotado
                </span>
              ) : isLowStockProduct(p) ? (
                <span className="font-semibold text-[#9A6324]">Stock bajo</span>
              ) : (
                <span className="text-[#266B48]">Normal</span>
              )}
            </td>
            <td className="py-2 pr-3 text-right font-mono tabular-nums text-[#57464C]">
              {formatLempiras(Math.max(0, p.stock) * Math.max(0, p.costPrice))}
            </td>
            <td className="py-2 text-right whitespace-nowrap">
              {p.stock > 0 && p.status === 'agotado' ? (
                <button
                  type="button"
                  disabled={resettingAlerts}
                  onClick={() =>
                    handleQuickSetStock(p, p.stock, 'Reactivado como disponible con stock existente')
                  }
                  className="rounded-md border border-[#C5E3D2] bg-[#EEF7F2] px-2 py-1 text-[11px] font-semibold text-[#266B48] hover:bg-[#DCF0E4] cursor-pointer disabled:opacity-50"
                >
                  Activar ({p.stock})
                </button>
              ) : !isFootwear && p.stock !== 10 ? (
                <button
                  type="button"
                  disabled={resettingAlerts}
                  onClick={() => handleQuickSetStock(p, 10, 'Ajuste rápido a 10 unidades')}
                  className="rounded-md border border-[#E2D4D8] bg-[#FDF9FA] px-2 py-1 text-[11px] font-semibold text-[#57464C] hover:border-[#B85A74] hover:text-[#B85A74] cursor-pointer disabled:opacity-50"
                >
                  Poner 10
                </button>
              ) : (
                <span className="text-[11px] text-[#9C868E]">—</span>
              )}
            </td>
          </tr>
        );
      }),
    [visibleStockRows, resettingAlerts]
  );

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      if (channelFilter !== 'all' && (m.channel || 'manual') !== channelFilter) return false;
      return true;
    });
  }, [movements, channelFilter]);

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando inventario unificado...</p>;
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
          <div className="text-xs text-[#6E5A61]">Existencias totales</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
            {inventoryStats.totalUnits} uds
          </div>
          <div className="text-[11px] text-[#6E5A61]">{products.length} referencias</div>
        </div>
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
          <div className="text-xs text-[#6E5A61]">Valor al costo</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
            {formatLempiras(inventoryStats.costValue)}
          </div>
        </div>
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
          <div className="text-xs text-[#6E5A61]">Valor potencial de venta</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#B85A74] tabular-nums">
            {formatLempiras(inventoryStats.retailValue)}
          </div>
        </div>
        <div className="rounded-xl border border-[#F3DCB8] bg-[#FEF7EC] p-4">
          <div className="text-xs font-semibold text-[#9A6324]">Alertas activas</div>
          <div className="mt-1 font-mono text-xl font-bold text-[#9A6324] tabular-nums">
            {lowStockProducts.length} bajos · {outOfStockProducts.length} agotados
          </div>
          {highAlerts.length > 0 && (
            <button
              type="button"
              disabled={resettingAlerts}
              onClick={handleNormalizeHighAlerts}
              className="mt-1 block text-[11px] font-semibold text-[#7B521F] underline cursor-pointer"
            >
              {resettingAlerts ? 'Ajustando...' : 'Ajustar alertas altas a ≤ 3 uds'}
            </button>
          )}
          {singleUnitLowAlerts.length > 0 && (
            <div className="mt-1.5 space-y-1">
              <button
                type="button"
                disabled={resettingAlerts}
                onClick={handleSetSingleAlertsToTen}
                className="block text-[11px] font-semibold text-[#B85A74] underline cursor-pointer"
              >
                {resettingAlerts
                  ? 'Actualizando...'
                  : `Poner stock 10 a estos ${singleUnitLowAlerts.length} productos`}
              </button>
              <button
                type="button"
                disabled={resettingAlerts}
                onClick={handleSilenceSingleUnitAlerts}
                className="block text-[11px] font-semibold text-[#7B521F] underline cursor-pointer"
              >
                {resettingAlerts
                  ? 'Actualizando...'
                  : `O quitar alerta si solo hay 1 (${singleUnitLowAlerts.length})`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Excel quick bar */}
      <div className="rounded-xl border border-[#D4AF7A]/60 bg-[#FDF7F9] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold text-[#2D2226]">
            Trabaja tu inventario desde Excel (.xlsx / .csv)
          </div>
          <p className="text-[11px] text-[#6E5A61]">
            Descarga tus {products.length} productos, actualiza stock o precios en Excel y vuelve a subir el archivo en segundos.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExcelModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer whitespace-nowrap"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#D4AF7A]" />
          <span>Excel (Exportar / Subir)</span>
        </button>
      </div>

      {/* Movement Form */}
      <form
        onSubmit={handleRegisterMovement}
        className="rounded-xl border border-[#EFE3E6] bg-white p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-[#57464C] mb-1">Producto</label>
          <select
            value={movProductId}
            onChange={(e) => setMovProductId(e.target.value)}
            className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku} · Stock: {p.stock})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57464C] mb-1">Tipo</label>
          <select
            value={movType}
            onChange={(e) => setMovType(e.target.value as typeof movType)}
            className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
          >
            <option value="entrada">Entrada (+)</option>
            <option value="devolucion">Devolución (+)</option>
            <option value="perdida">Pérdida / Merma (-)</option>
            <option value="ajuste">Ajuste (+/-)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[#57464C] mb-1">Unidades</label>
          <input
            type="number"
            value={movQty}
            onChange={(e) => setMovQty(Number(e.target.value))}
            className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono tabular-nums"
          />
        </div>
        <div className="sm:col-span-2 flex gap-2">
          <input
            required
            placeholder="Motivo (ej. Ingreso proveedor, daño, conteo)"
            value={movReason}
            onChange={(e) => setMovReason(e.target.value)}
            className="flex-1 rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {submitting ? '...' : 'Registrar'}
          </button>
        </div>
      </form>

      {/* Current Unified Stock Table */}
      <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Boxes className="w-4 h-4 text-[#B85A74]" />
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
              Existencias en tiempo real (Online + Tienda Física)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#9C868E] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar SKU / producto..."
                className="rounded-lg border border-[#E2D4D8] pl-8 pr-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="inline-flex rounded-lg bg-[#F5EBEE] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setStockFilter('all')}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  stockFilter === 'all' ? 'bg-white text-[#2D2226]' : 'text-[#57464C]'
                }`}
              >
                Todos ({products.length})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('low')}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  stockFilter === 'low' ? 'bg-white text-[#9A6324]' : 'text-[#57464C]'
                }`}
              >
                Stock bajo ({lowStockProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('out')}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  stockFilter === 'out' ? 'bg-white text-[#993333]' : 'text-[#57464C]'
                }`}
              >
                Agotados ({outOfStockProducts.length})
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61] sticky top-0">
              <tr>
                <th className="py-2 pr-3 font-semibold">SKU / Barras</th>
                <th className="py-2 pr-3 font-semibold">Producto</th>
                <th className="py-2 pr-3 text-right font-semibold">Stock actual</th>
                <th className="py-2 pr-3 text-right font-semibold">Mín. alerta</th>
                <th className="py-2 pr-3 font-semibold">Estado</th>
                <th className="py-2 pr-3 text-right font-semibold">Valor costo</th>
                <th className="py-2 text-right font-semibold">Acción rápida</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7EA]">
              {stockTableRows}
            </tbody>
          </table>
        </div>
        {filteredStockRows.length > visibleStockLimit && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setVisibleStockLimit((prev) => prev + 30)}
              className="rounded-lg border border-[#E2D4D8] bg-[#FDF9FA] px-4 py-1.5 text-xs font-semibold text-[#57464C] hover:border-[#B85A74] hover:text-[#B85A74] cursor-pointer"
            >
              Ver más existencias ({filteredStockRows.length - visibleStockLimit} restantes)
            </button>
          </div>
        )}
      </div>

      {/* Unified Movements Log */}
      <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Kardex de movimientos unificado ({filteredMovements.length})
          </h3>
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}
            className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-1.5 text-xs"
          >
            <option value="all">Todos los canales</option>
            <option value="pos">Tienda Física (POS)</option>
            <option value="online">Tienda Online</option>
            <option value="manual">Ajustes / Entradas Manuales</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Fecha</th>
                <th className="px-3 py-2.5 font-semibold">Producto</th>
                <th className="px-3 py-2.5 font-semibold">Canal</th>
                <th className="px-3 py-2.5 font-semibold">Tipo</th>
                <th className="px-3 py-2.5 text-right font-semibold">Cambio</th>
                <th className="px-3 py-2.5 text-right font-semibold">Stock final</th>
                <th className="px-3 py-2.5 font-semibold">Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E7EA]">
              {filteredMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-[#6E5A61]">
                    No hay movimientos registrados para este filtro.
                  </td>
                </tr>
              ) : (
                filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#6E5A61] whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString('es-HN')}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#2D2226]">
                      {m.productName} <span className="font-mono text-[10px] text-[#8E767E]">({m.sku})</span>
                    </td>
                    <td className="px-3 py-2.5 text-[#57464C]">
                      {m.channel === 'pos'
                        ? 'Tienda Física (POS)'
                        : m.channel === 'online'
                        ? 'Tienda Online'
                        : 'Manual'}
                    </td>
                    <td className="px-3 py-2.5 capitalize">{m.type}</td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono font-semibold tabular-nums ${
                        m.quantityDelta >= 0 ? 'text-[#266B48]' : 'text-[#993333]'
                      }`}
                    >
                      {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{m.newStock}</td>
                    <td className="px-3 py-2.5 text-[#57464C]">{m.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ExcelInventoryModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        user={user}
        products={products}
        categories={categories}
        collections={collections}
        onImported={async () => {
          await loadInventory();
          onDataMutated();
        }}
        onNotice={onNotice}
        onError={onError}
      />
    </div>
  );
};
