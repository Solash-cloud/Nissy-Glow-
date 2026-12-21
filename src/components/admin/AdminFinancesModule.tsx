import React, {useEffect, useState} from 'react';
import {
  ArrowRight,
  BarChart3,
  DollarSign,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  AdminModuleId,
  AdminPermissions,
  DebtRecord,
  PhysicalStoreReportData,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {computeEnterpriseReports, fetchDebtsAndPayments} from '../../lib/erpService';

interface AdminFinancesModuleProps {
  hasPerm: (perm: keyof AdminPermissions) => boolean;
  onNavigateModule: (mod: AdminModuleId) => void;
  onError: (msg: string) => void;
}

export const AdminFinancesModule: React.FC<AdminFinancesModuleProps> = ({
  hasPerm,
  onNavigateModule,
  onError,
}) => {
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState<PhysicalStoreReportData | null>(null);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [rep, debtRes] = await Promise.all([
          computeEnterpriseReports(dateFrom, dateTo),
          hasPerm('canManageDebts')
            ? fetchDebtsAndPayments().catch(() => ({debts: [] as DebtRecord[], payments: []}))
            : Promise.resolve({debts: [] as DebtRecord[], payments: []}),
        ]);
        if (!active) return;
        setReport(rep);
        setDebts(debtRes.debts);
      } catch (err) {
        if (active) {
          onError(err instanceof Error ? err.message : 'Error al cargar resumen financiero.');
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

  const receivables = debts
    .filter((d) => d.tipo === 'por_cobrar' && d.status !== 'pagada')
    .reduce((s, d) => s + d.balance, 0);
  const payables = debts
    .filter((d) => d.tipo === 'por_pagar' && d.status !== 'pagada')
    .reduce((s, d) => s + d.balance, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-white p-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <label className="font-medium text-[#57464C]">
            Desde:
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="ml-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 font-mono"
            />
          </label>
          <label className="font-medium text-[#57464C]">
            Hasta:
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="ml-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateModule('ingresos')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-3 py-1.5 font-semibold text-[#266B48] hover:border-[#266B48] cursor-pointer"
          >
            <span>Ver ingresos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateModule('gastos')}
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-3 py-1.5 font-semibold text-[#993333] hover:border-[#993333] cursor-pointer"
          >
            <span>Ver gastos</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          {hasPerm('canManageDebts') && (
            <button
              type="button"
              onClick={() => onNavigateModule('deudas')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-3 py-1.5 font-semibold text-[#7D3A4F] hover:border-[#B85A74] cursor-pointer"
            >
              <span>Deudas y abonos</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {loading || !report ? (
        <p className="text-sm text-[#6E5A61]">Calculando estado financiero...</p>
      ) : (
        <>
          {/* Main P&L KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#6E5A61]">
                <span>Ingresos por ventas (POS + Online)</span>
                <TrendingUp className="w-4 h-4 text-[#266B48]" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#2D2226] tabular-nums">
                {formatLempiras(report.kpis.combinedRevenue)}
              </div>
              <div className="text-[11px] font-mono text-[#6E5A61] tabular-nums">
                POS: {formatLempiras(report.kpis.posRevenue)} · Online:{' '}
                {formatLempiras(report.kpis.onlineRevenue)}
              </div>
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#6E5A61]">
                <span>Otros ingresos (abonos / capital)</span>
                <DollarSign className="w-4 h-4 text-[#B85A74]" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#266B48] tabular-nums">
                {formatLempiras(report.kpis.otherIncomes)}
              </div>
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-[#6E5A61]">
                <span>Gastos registrados</span>
                <TrendingDown className="w-4 h-4 text-[#993333]" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#993333] tabular-nums">
                {formatLempiras(report.kpis.totalExpenses)}
              </div>
            </div>

            <div className="rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] p-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#7D3A4F]">
                <span>Ganancia neta estimada</span>
                <BarChart3 className="w-4 h-4 text-[#B85A74]" />
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#B85A74] tabular-nums">
                {formatLempiras(report.kpis.estimatedNetProfit)}
              </div>
              <div className="text-[11px] text-[#6E5A61]">
                Descontando costo de mercancía y gastos
              </div>
            </div>
          </div>

          {/* Statement Breakdown & Balances */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-3 text-xs">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Estado de resultados del período
              </h3>
              <div className="space-y-2">
                <div className="flex justify-between py-1.5 border-b border-[#F3E7EA]">
                  <span>Ventas Tienda Física (POS)</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatLempiras(report.kpis.posRevenue)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F3E7EA]">
                  <span>Ventas Tienda Online confirmadas</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatLempiras(report.kpis.onlineRevenue)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F3E7EA]">
                  <span>Otros ingresos registrados</span>
                  <span className="font-mono font-semibold tabular-nums text-[#266B48]">
                    +{formatLempiras(report.kpis.otherIncomes)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F3E7EA]">
                  <span>Costo de mercancía vendida (POS)</span>
                  <span className="font-mono font-semibold tabular-nums text-[#993333]">
                    -{formatLempiras(report.kpis.posCostOfGoods)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#F3E7EA]">
                  <span>Gastos operativos / proveedores / caja</span>
                  <span className="font-mono font-semibold tabular-nums text-[#993333]">
                    -{formatLempiras(report.kpis.totalExpenses)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 text-sm font-bold text-[#2D2226]">
                  <span>Utilidad neta estimada</span>
                  <span className="font-mono text-[#B85A74] tabular-nums">
                    {formatLempiras(report.kpis.estimatedNetProfit)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#EFE3E6] bg-white p-5 space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#B85A74]" />
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  Activos en inventario y cuentas pendientes
                </h3>
              </div>

              <div className="space-y-2.5">
                <div className="flex justify-between rounded-lg bg-[#FDF9FA] px-3.5 py-2.5">
                  <span>Cuentas por cobrar a clientes</span>
                  <strong className="font-mono text-[#266B48] tabular-nums">
                    {formatLempiras(receivables)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-[#FDF9FA] px-3.5 py-2.5">
                  <span>Cuentas por pagar a proveedores</span>
                  <strong className="font-mono text-[#993333] tabular-nums">
                    {formatLempiras(payables)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-[#FDF9FA] px-3.5 py-2.5">
                  <span>Capital invertido en inventario actual (al costo)</span>
                  <strong className="font-mono text-[#2D2226] tabular-nums">
                    {formatLempiras(report.kpis.inventoryCostValue)}
                  </strong>
                </div>
                <div className="flex justify-between rounded-lg bg-[#FDF9FA] px-3.5 py-2.5">
                  <span>Valor comercial del inventario restante</span>
                  <strong className="font-mono text-[#B85A74] tabular-nums">
                    {formatLempiras(report.kpis.inventoryRetailValue)}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
