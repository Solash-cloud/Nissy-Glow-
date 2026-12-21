import React, {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {BarChart3, Calendar, Package, TrendingUp} from 'lucide-react';
import type {Order} from '../types';
import {formatLempiras} from '../lib/api';

interface AdminSalesStatsSectionProps {
  orders: Order[];
}

const CHART_COLORS = [
  '#B85A74',
  '#D4AF7A',
  '#2D2226',
  '#7D3A4F',
  '#4A8B6F',
  '#9A6324',
  '#6E5A61',
  '#C88B9D',
];

const MONTH_NAMES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const idx = Number.parseInt(m || '1', 10) - 1;
  return `${MONTH_NAMES[idx] || m} ${y}`;
}

export const AdminSalesStatsSection: React.FC<AdminSalesStatsSectionProps> = ({
  orders,
}) => {
  const [onlyConfirmed, setOnlyConfirmed] = useState(false);
  const [metric, setMetric] = useState<'units' | 'revenue'>('units');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  const eligibleOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'cancelado') return false;
      if (onlyConfirmed) {
        return (
          o.paymentVerified ||
          o.status === 'pago_confirmado' ||
          o.status === 'entregado'
        );
      }
      return true;
    });
  }, [orders, onlyConfirmed]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const o of eligibleOrders) {
      if (o.createdAt) set.add(o.createdAt.slice(0, 7));
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [eligibleOrders]);

  // Overall top 5 products across eligible orders (for stacked monthly comparison)
  const {
    topProductNames,
    monthlyStackedData,
    monthlyRevenueTrend,
    topProductsRanking,
    totalUnitsAll,
    totalRevenueAll,
  } = useMemo(() => {
    const prodTotals = new Map<
      string,
      {name: string; sku: string; units: number; revenue: number}
    >();
    const byMonthProd = new Map<string, Map<string, {units: number; revenue: number}>>();
    const byMonthTrend = new Map<string, {revenue: number; units: number; orders: number}>();

    for (const order of eligibleOrders) {
      const mKey = (order.createdAt || '').slice(0, 7);
      if (!mKey) continue;

      const tEntry = byMonthTrend.get(mKey) || {revenue: 0, units: 0, orders: 0};
      tEntry.revenue += order.total;
      tEntry.orders += 1;

      if (!byMonthProd.has(mKey)) byMonthProd.set(mKey, new Map());
      const monthMap = byMonthProd.get(mKey)!;

      for (const item of order.items) {
        tEntry.units += item.quantity;

        const key = item.name;
        const pTotal = prodTotals.get(key) || {
          name: item.name,
          sku: item.sku,
          units: 0,
          revenue: 0,
        };
        pTotal.units += item.quantity;
        pTotal.revenue += item.lineTotal;
        prodTotals.set(key, pTotal);

        const mp = monthMap.get(key) || {units: 0, revenue: 0};
        mp.units += item.quantity;
        mp.revenue += item.lineTotal;
        monthMap.set(key, mp);
      }

      byMonthTrend.set(mKey, tEntry);
    }

    const sortedAll = [...prodTotals.values()].sort((a, b) =>
      metric === 'units' ? b.units - a.units : b.revenue - a.revenue
    );
    const top5Names = sortedAll.slice(0, 5).map((p) => p.name);

    const sortedMonthKeys = [...byMonthTrend.keys()].sort((a, b) => a.localeCompare(b));
    const stackedData = sortedMonthKeys.map((mKey) => {
      const monthMap = byMonthProd.get(mKey) || new Map();
      const row: Record<string, string | number> = {
        monthKey: mKey,
        monthLabel: formatMonthLabel(mKey),
      };
      for (const pName of top5Names) {
        const stat = monthMap.get(pName);
        row[pName] = stat
          ? metric === 'units'
            ? stat.units
            : Math.round(stat.revenue * 100) / 100
          : 0;
      }
      return row;
    });

    const trendData = sortedMonthKeys.map((mKey) => {
      const val = byMonthTrend.get(mKey)!;
      return {
        monthKey: mKey,
        monthLabel: formatMonthLabel(mKey),
        ingresos: Math.round(val.revenue * 100) / 100,
        unidades: val.units,
        pedidos: val.orders,
      };
    });

    // Ranking filtered by selectedMonth ('all' or specific YYYY-MM)
    const filteredTotals = new Map<
      string,
      {name: string; sku: string; units: number; revenue: number}
    >();
    for (const order of eligibleOrders) {
      const mKey = (order.createdAt || '').slice(0, 7);
      if (selectedMonth !== 'all' && mKey !== selectedMonth) continue;
      for (const item of order.items) {
        const cur = filteredTotals.get(item.name) || {
          name: item.name,
          sku: item.sku,
          units: 0,
          revenue: 0,
        };
        cur.units += item.quantity;
        cur.revenue += item.lineTotal;
        filteredTotals.set(item.name, cur);
      }
    }

    const ranking = [...filteredTotals.values()]
      .map((r) => ({
        ...r,
        shortName: r.name.length > 26 ? `${r.name.slice(0, 24)}…` : r.name,
        revenue: Math.round(r.revenue * 100) / 100,
      }))
      .sort((a, b) => (metric === 'units' ? b.units - a.units : b.revenue - a.revenue))
      .slice(0, 8);

    const sumUnits = ranking.reduce((acc, r) => acc + r.units, 0);
    const sumRev = ranking.reduce((acc, r) => acc + r.revenue, 0);

    return {
      topProductNames: top5Names,
      monthlyStackedData: stackedData,
      monthlyRevenueTrend: trendData,
      topProductsRanking: ranking,
      totalUnitsAll: sumUnits,
      totalRevenueAll: sumRev,
    };
  }, [eligibleOrders, metric, selectedMonth]);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="rounded-2xl border border-[#EFE3E6] bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2226] flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#B85A74]" />
            <span>Estadísticas de Venta por Mes</span>
          </h2>
          <p className="text-xs text-[#6E5A61] mt-0.5">
            Visualiza qué productos se venden más cada mes y la evolución de tus pedidos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {/* Month selector */}
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] bg-[#FFFDFD] px-3 py-2 font-medium text-[#57464C]">
            <Calendar className="w-3.5 h-3.5 text-[#B85A74]" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent focus:outline-none font-semibold text-[#2D2226]"
            >
              <option value="all">Todos los meses</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
            </select>
          </label>

          {/* Metric toggle */}
          <div className="inline-flex rounded-xl border border-[#E2D4D8] bg-[#FDF9FA] p-1">
            <button
              type="button"
              onClick={() => setMetric('units')}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                metric === 'units'
                  ? 'bg-[#B85A74] text-white'
                  : 'text-[#57464C] hover:text-[#2D2226]'
              }`}
            >
              Unidades
            </button>
            <button
              type="button"
              onClick={() => setMetric('revenue')}
              className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                metric === 'revenue'
                  ? 'bg-[#B85A74] text-white'
                  : 'text-[#57464C] hover:text-[#2D2226]'
              }`}
            >
              Ingresos (L)
            </button>
          </div>

          {/* Confirmed vs All non-cancelled toggle */}
          <label className="inline-flex items-center gap-2 rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyConfirmed}
              onChange={(e) => setOnlyConfirmed(e.target.checked)}
              className="accent-[#B85A74]"
            />
            <span className="font-medium text-[#57464C]">Solo pagos confirmados</span>
          </label>
        </div>
      </div>

      {eligibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#EFE3E6] bg-white p-10 text-center space-y-2">
          <BarChart3 className="w-10 h-10 text-[#D8BCC5] mx-auto" />
          <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Aún no hay ventas registradas para graficar
          </h3>
          <p className="text-xs sm:text-sm text-[#6E5A61] max-w-md mx-auto">
            {onlyConfirmed
              ? 'No hay pedidos con pago confirmado todavía. Desmarca "Solo pagos confirmados" para ver todos los pedidos recibidos.'
              : 'En cuanto ingresen pedidos en Nissy Glow, verás aquí las gráficas mensuales de tus productos más vendidos.'}
          </p>
        </div>
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Top Products by Month (Stacked BarChart) */}
            <div className="rounded-2xl border border-[#EFE3E6] bg-white p-5 space-y-4">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  Top productos vendidos por mes
                </h3>
                <p className="text-xs text-[#6E5A61]">
                  Comparación mensual de los 5 productos con mayor salida ({metric === 'units' ? 'unidades' : 'Lempiras'}).
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyStackedData}
                    margin={{top: 10, right: 12, left: 0, bottom: 5}}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E7EA" />
                    <XAxis dataKey="monthLabel" tick={{fontSize: 11, fill: '#6E5A61'}} />
                    <YAxis tick={{fontSize: 11, fill: '#6E5A61'}} />
                    <Tooltip
                      formatter={(value: unknown) =>
                        metric === 'units'
                          ? [`${value} uds`, '']
                          : [formatLempiras(Number(value || 0)), '']
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: '#E5C69A',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{fontSize: '11px'}} />
                    {topProductNames.map((name, idx) => (
                      <Bar
                        key={name}
                        dataKey={name}
                        stackId="sales"
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        radius={idx === topProductNames.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Ranking Top Products for Selected Month */}
            <div className="rounded-2xl border border-[#EFE3E6] bg-white p-5 space-y-4">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  Ranking{' '}
                  {selectedMonth === 'all'
                    ? 'general acumulado'
                    : `de ${formatMonthLabel(selectedMonth)}`}
                </h3>
                <p className="text-xs text-[#6E5A61]">
                  Productos líderes según {metric === 'units' ? 'cantidad vendida' : 'ingresos en Lempiras'}.
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={topProductsRanking}
                    margin={{top: 5, right: 20, left: 10, bottom: 5}}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E7EA" horizontal={false} />
                    <XAxis type="number" tick={{fontSize: 11, fill: '#6E5A61'}} />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={130}
                      tick={{fontSize: 11, fill: '#2D2226'}}
                    />
                    <Tooltip
                      formatter={(value: unknown) =>
                        metric === 'units'
                          ? [`${value} unidades`, 'Vendidas']
                          : [formatLempiras(Number(value || 0)), 'Ingresos']
                      }
                      contentStyle={{
                        borderRadius: '12px',
                        borderColor: '#E5C69A',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey={metric === 'units' ? 'units' : 'revenue'}
                      radius={[0, 8, 8, 0]}
                    >
                      {topProductsRanking.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Chart 3: Monthly Revenue & Volume Trend */}
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  Tendencia mensual de ventas
                </h3>
                <p className="text-xs text-[#6E5A61]">
                  Evolución total de ingresos en Lempiras y unidades vendidas por mes.
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyRevenueTrend}
                  margin={{top: 10, right: 20, left: 0, bottom: 5}}
                >
                  <defs>
                    <linearGradient id="nissyGlowGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#B85A74" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#B85A74" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E7EA" />
                  <XAxis dataKey="monthLabel" tick={{fontSize: 11, fill: '#6E5A61'}} />
                  <YAxis tick={{fontSize: 11, fill: '#6E5A61'}} />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => {
                      if (name === 'ingresos') {
                        return [formatLempiras(Number(value || 0)), 'Ingresos'];
                      }
                      return [`${value} uds`, 'Unidades'];
                    }}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#E5C69A',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="ingresos"
                    stroke="#B85A74"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#nissyGlowGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Detailed Ranking Table */}
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#B85A74]" />
                <span>Detalle de productos líderes</span>
              </h3>
              <span className="text-xs text-[#6E5A61] font-mono">
                Total listado: {totalUnitsAll} uds · {formatLempiras(totalRevenueAll)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EFE3E6] text-[#6E5A61]">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">#</th>
                    <th className="py-2.5 pr-4 font-semibold">Producto</th>
                    <th className="py-2.5 pr-4 font-semibold">SKU</th>
                    <th className="py-2.5 pr-4 font-semibold text-right">Unidades</th>
                    <th className="py-2.5 font-semibold text-right">Ingresos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7EA]">
                  {topProductsRanking.map((row, idx) => (
                    <tr key={row.name}>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-[#B85A74]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 pr-4 font-medium text-[#2D2226]">
                        {row.name}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#6E5A61]">
                        {row.sku || '—'}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono font-semibold">
                        {row.units}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-[#266B48]">
                        {formatLempiras(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
