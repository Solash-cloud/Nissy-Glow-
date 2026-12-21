import React, {useEffect, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {Download} from 'lucide-react';
import type {Order, PhysicalStoreReportData} from '../../types';
import {formatLempiras, isLowStockProduct} from '../../lib/api';
import {fetchAdminOrders} from '../../lib/storeService';
import {computeEnterpriseReports} from '../../lib/erpService';
import {AdminSalesStatsSection} from '../AdminSalesStatsSection';

interface AdminReportsModuleProps {
  onError: (msg: string) => void;
}

export const AdminReportsModule: React.FC<AdminReportsModuleProps> = ({onError}) => {
  const [subTab, setSubTab] = useState<'tienda_fisica' | 'online'>('tienda_fisica');
  const [periodMode, setPeriodMode] = useState<'day' | 'week' | 'month'>('day');
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [report, setReport] = useState<PhysicalStoreReportData | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [rep, ordList] = await Promise.all([
          computeEnterpriseReports(dateFrom, dateTo),
          fetchAdminOrders().catch(() => [] as Order[]),
        ]);
        if (!active) return;
        setReport(rep);
        setOrders(ordList);
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err.message : 'No se pudieron calcular los reportes.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [dateFrom, dateTo]);

  const handleExportCsv = () => {
    if (!report) return;
    const rows: string[] = [
      'Seccion,Concepto,Valor',
      `KPI,Ventas Tienda Fisica (POS),${report.kpis.posRevenue}`,
      `KPI,Tickets POS Completados,${report.kpis.posSalesCount}`,
      `KPI,Devoluciones/Cancelaciones POS,${report.kpis.posReturnedCount}`,
      `KPI,Costo Mercancia POS,${report.kpis.posCostOfGoods}`,
      `KPI,Ganancia Bruta POS,${report.kpis.posGrossProfit}`,
      `KPI,Ventas Online,${report.kpis.onlineRevenue}`,
      `KPI,Otros Ingresos,${report.kpis.otherIncomes}`,
      `KPI,Gastos Totales,${report.kpis.totalExpenses}`,
      `KPI,Ganancia Neta Estimada,${report.kpis.estimatedNetProfit}`,
      `KPI,Diferencias Netas de Caja,${report.kpis.cashDifferencesNet}`,
      `KPI,Inventario Restante (Unidades),${report.kpis.totalStockUnits}`,
      `KPI,Inventario al Costo,${report.kpis.inventoryCostValue}`,
      `KPI,Inventario Valor Venta,${report.kpis.inventoryRetailValue}`,
      '',
      'Cajero,Tickets,Total Vendido,Ticket Promedio,Devoluciones',
      ...report.salesByCashier.map(
        (c) =>
          `"${c.cashierName.replace(/"/g, '""')}",${c.salesCount},${c.totalSales},${c.averageTicket},${c.returnedCount}`
      ),
      '',
      'Metodo de Pago,Cantidad,Total (L)',
      ...report.salesByPaymentMethod.map((pm) => `${pm.label},${pm.count},${pm.total}`),
      '',
      'SKU,Producto POS Mas Vendido,Unidades,Ingresos (L)',
      ...report.topPosProducts.map(
        (p) => `${p.sku},"${p.name.replace(/"/g, '""')}",${p.unitsSold},${p.revenue}`
      ),
    ];
    const blob = new Blob([rows.join('\n')], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-empresarial-nissy-glow-${dateFrom}-a-${dateTo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartData =
    !report
      ? []
      : periodMode === 'day'
      ? report.salesByDay.map((d) => ({
          label: d.date,
          POS: d.posTotal,
          Online: d.onlineTotal,
        }))
      : periodMode === 'week'
      ? report.salesByWeek.map((w) => ({
          label: w.week,
          POS: w.posTotal,
          Online: 0,
        }))
      : report.salesByMonth.map((m) => ({
          label: m.month,
          POS: m.posTotal,
          Online: m.onlineTotal,
        }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-[#F5EBEE] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('tienda_fisica')}
            className={`rounded-lg px-3.5 py-2 cursor-pointer ${
              subTab === 'tienda_fisica' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            Reportes Tienda Física y Consolidado
          </button>
          <button
            type="button"
            onClick={() => setSubTab('online')}
            className={`rounded-lg px-3.5 py-2 cursor-pointer ${
              subTab === 'online' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            Estadísticas Tienda Online
          </button>
        </div>

        {subTab === 'tienda_fisica' && (
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <label className="font-medium text-[#57464C]">
              Desde:
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="ml-1.5 rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="font-medium text-[#57464C]">
              Hasta:
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="ml-1.5 rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            {report && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3.5 py-1.5 font-semibold text-[#7D3A4F] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            )}
          </div>
        )}
      </div>

      {subTab === 'online' ? (
        <AdminSalesStatsSection orders={orders} />
      ) : loading || !report ? (
        <p className="text-sm text-[#6E5A61]">Calculando reportes de tienda física...</p>
      ) : (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
              <div className="text-xs text-[#6E5A61]">Ventas Tienda Física (POS)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
                {formatLempiras(report.kpis.posRevenue)}
              </div>
              <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
                {report.kpis.posSalesCount} tickets · {report.kpis.posReturnedCount} dev./canc.
              </div>
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
              <div className="text-xs text-[#6E5A61]">Ingresos totales (POS + Online + Otros)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#266B48] tabular-nums">
                {formatLempiras(report.kpis.combinedRevenue + report.kpis.otherIncomes)}
              </div>
              <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
                Online: {formatLempiras(report.kpis.onlineRevenue)}
              </div>
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-4">
              <div className="text-xs text-[#6E5A61]">Gastos y diferencias de caja</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#993333] tabular-nums">
                {formatLempiras(report.kpis.totalExpenses)}
              </div>
              <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
                Dif. caja neta: {formatLempiras(report.kpis.cashDifferencesNet)}
              </div>
            </div>

            <div className="rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] p-4">
              <div className="text-xs font-semibold text-[#7D3A4F]">Ganancia estimada neta</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#B85A74] tabular-nums">
                {formatLempiras(report.kpis.estimatedNetProfit)}
              </div>
              <div className="text-[11px] text-[#6E5A61] font-mono tabular-nums">
                Margen bruto POS: {formatLempiras(report.kpis.posGrossProfit)}
              </div>
            </div>
          </div>

          {/* Sales Chart: Daily / Weekly / Monthly */}
          <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  Ventas diarias, semanales y mensuales
                </h3>
                <p className="text-xs text-[#6E5A61]">
                  Comparativa de ventas de Tienda Física (POS) y Tienda Online
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-[#F5EBEE] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPeriodMode('day')}
                  className={`rounded-md px-3 py-1 cursor-pointer ${
                    periodMode === 'day' ? 'bg-white text-[#2D2226]' : 'text-[#57464C]'
                  }`}
                >
                  Diarias
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('week')}
                  className={`rounded-md px-3 py-1 cursor-pointer ${
                    periodMode === 'week' ? 'bg-white text-[#2D2226]' : 'text-[#57464C]'
                  }`}
                >
                  Semanales
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('month')}
                  className={`rounded-md px-3 py-1 cursor-pointer ${
                    periodMode === 'month' ? 'bg-white text-[#2D2226]' : 'text-[#57464C]'
                  }`}
                >
                  Mensuales
                </button>
              </div>
            </div>

            {chartData.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6E5A61]">
                Sin ventas registradas en este rango de fechas.
              </p>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E7EA" />
                    <XAxis dataKey="label" tick={{fontSize: 11, fill: '#6E5A61'}} />
                    <YAxis tick={{fontSize: 11, fill: '#6E5A61'}} />
                    <Tooltip
                      formatter={(val) => formatLempiras(Number(val || 0))}
                      contentStyle={{fontSize: 12, borderRadius: 10, borderColor: '#EFE3E6'}}
                    />
                    <Bar dataKey="POS" fill="#B85A74" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Online" fill="#D4AF7A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* By Cashier & Payment Method */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Ventas por cajero
              </h3>
              {report.salesByCashier.length === 0 ? (
                <p className="text-xs text-[#6E5A61]">Sin ventas por cajero en este período.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Cajero</th>
                      <th className="py-2 pr-3 text-right font-semibold">Tickets</th>
                      <th className="py-2 pr-3 text-right font-semibold">Prom.</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3E7EA]">
                    {report.salesByCashier.map((c) => (
                      <tr key={c.cashierEmail || c.cashierName}>
                        <td className="py-2 pr-3 font-medium text-[#2D2226]">{c.cashierName}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums">{c.salesCount}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-[#6E5A61]">
                          {formatLempiras(c.averageTicket)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold tabular-nums text-[#B85A74]">
                          {formatLempiras(c.totalSales)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Ventas por método de pago (POS)
              </h3>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Método</th>
                    <th className="py-2 pr-3 text-right font-semibold">Operaciones</th>
                    <th className="py-2 text-right font-semibold">Monto total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7EA]">
                  {report.salesByPaymentMethod.map((pm) => (
                    <tr key={pm.method}>
                      <td className="py-2.5 pr-3 font-medium text-[#2D2226]">{pm.label}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{pm.count}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatLempiras(pm.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Top Products Sold & Cash Closings */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Productos más vendidos en tienda física
              </h3>
              {report.topPosProducts.length === 0 ? (
                <p className="text-xs text-[#6E5A61]">Aún no hay productos vendidos en POS en este rango.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {report.topPosProducts.map((p) => (
                    <div
                      key={p.productId}
                      className="flex justify-between border-b border-[#F3E7EA] pb-1.5"
                    >
                      <span className="truncate pr-3">
                        <strong className="font-mono text-[#6E5A61]">{p.sku}</strong> · {p.name}
                      </span>
                      <span className="font-mono font-semibold shrink-0 tabular-nums">
                        {p.unitsSold} uds · {formatLempiras(p.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Cierres y diferencias de caja ({report.closedSessions.length})
              </h3>
              {report.closedSessions.length === 0 ? (
                <p className="text-xs text-[#6E5A61]">No hay cierres de caja en este período.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {report.closedSessions.slice(0, 8).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between border-b border-[#F3E7EA] pb-1.5"
                    >
                      <div>
                        <div className="font-semibold text-[#2D2226]">
                          {s.registerName} · {s.cashierName}
                        </div>
                        <div className="text-[10px] font-mono text-[#6E5A61]">
                          Cierre: {new Date(s.closedAt || s.openedAt).toLocaleString('es-HN')} · Esp:{' '}
                          {formatLempiras(s.expectedCash)} / Cont: {formatLempiras(s.countedCash)}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          s.difference === 0
                            ? 'text-[#266B48]'
                            : s.difference > 0
                            ? 'text-[#24466E]'
                            : 'text-[#993333]'
                        }`}
                      >
                        {formatLempiras(s.difference)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Remaining Inventory Snapshot */}
          <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Inventario restante y valoración
              </h3>
              <div className="text-xs font-mono text-[#57464C] tabular-nums">
                {report.kpis.totalStockUnits} uds · Costo: {formatLempiras(report.kpis.inventoryCostValue)} · Venta:{' '}
                {formatLempiras(report.kpis.inventoryRetailValue)}
              </div>
            </div>
            <div className="overflow-x-auto max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61] sticky top-0">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">SKU</th>
                    <th className="py-2 pr-3 font-semibold">Producto</th>
                    <th className="py-2 pr-3 text-right font-semibold">Stock restante</th>
                    <th className="py-2 pr-3 text-right font-semibold">Costo unit.</th>
                    <th className="py-2 text-right font-semibold">Valor costo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7EA]">
                  {report.remainingInventory.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono text-[#6E5A61]">{p.sku}</td>
                      <td className="py-2 pr-3 font-medium text-[#2D2226]">{p.name}</td>
                      <td
                        className={`py-2 pr-3 text-right font-mono font-bold tabular-nums ${
                          p.stock <= 0 ? 'text-[#993333]' : isLowStockProduct(p) ? 'text-[#9A6324]' : ''
                        }`}
                      >
                        {p.stock}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {formatLempiras(p.costPrice)}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold tabular-nums">
                        {formatLempiras(Math.max(0, p.stock) * Math.max(0, p.costPrice))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
