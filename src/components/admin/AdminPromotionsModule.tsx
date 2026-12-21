import React, {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, CheckCircle2, Plus, Save, ShieldCheck, Trash2, Upload} from 'lucide-react';
import type {
  AdminProduct,
  Coupon,
  QuantityPromo,
  ResolvedSeason,
  SeasonalThemeMode,
  StoreSettings,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {
  createAdminCoupon,
  createAdminQuantityPromo,
  deleteAdminCoupon,
  deleteAdminQuantityPromo,
  fetchAdminProductsAndCategories,
  fetchAdminSettingsBundle,
  publishAnniversaryPromosToCloud,
  saveAdminStoreSettings,
  uploadCatalogMedia,
} from '../../lib/storeService';
import {AdminSocialCalendarSection} from '../AdminSocialCalendarSection';
import {SmartImage} from '../SmartImage';

interface AdminPromotionsModuleProps {
  activeSeason: ResolvedSeason;
  configuredSeasonalMode: SeasonalThemeMode;
  onPreviewSeason: (season: ResolvedSeason) => void;
  onActivateSeasonalMode: (mode: SeasonalThemeMode) => Promise<void>;
  onDataMutated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminPromotionsModule: React.FC<AdminPromotionsModuleProps> = ({
  activeSeason,
  configuredSeasonalMode,
  onPreviewSeason,
  onActivateSeasonalMode,
  onDataMutated,
  onNotice,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [quantityPromos, setQuantityPromos] = useState<QuantityPromo[]>([]);
  const [adminProducts, setAdminProducts] = useState<AdminProduct[]>([]);
  const [uploadingBannerId, setUploadingBannerId] = useState<string | null>(null);

  const [cupCode, setCupCode] = useState('');
  const [cupType, setCupType] = useState<'percent' | 'fixed'>('percent');
  const [cupVal, setCupVal] = useState(10);
  const [cupMin, setCupMin] = useState(600);

  const [qpName, setQpName] = useState('');
  const [qpMinQty, setQpMinQty] = useState(3);
  const [qpPct, setQpPct] = useState(10);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [res, catRes] = await Promise.all([
          fetchAdminSettingsBundle(),
          fetchAdminProductsAndCategories().catch(() => null),
        ]);
        setSettings(res.settings);
        setCoupons(res.coupons);
        setQuantityPromos(res.quantityPromos);
        if (catRes) setAdminProducts(catRes.products);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Error al cargar promociones.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const couponSafety = useMemo(() => {
    const regularAvailable = adminProducts.filter(
      (p) => p.status === 'disponible' && !p.priceOnConsult && p.salePrice > 0 && p.discountPercent === 0,
    );
    const withCost = regularAvailable.filter((p) => p.costPrice > 0);
    const missingCostCount = Math.max(0, regularAvailable.length - withCost.length);

    const effectivePercent =
      cupType === 'percent'
        ? Math.max(0, Math.min(90, Number(cupVal) || 0))
        : cupMin > 0
          ? Math.min(100, (Math.max(0, Number(cupVal) || 0) / cupMin) * 100)
          : 100;

    const evaluated = withCost.map((p) => {
      const priceAfterCoupon = p.salePrice * (1 - effectivePercent / 100);
      const netProfit = priceAfterCoupon - p.costPrice;
      const profitMarginPct = priceAfterCoupon > 0 ? (netProfit / priceAfterCoupon) * 100 : -100;
      const maxNoLossPct = Math.max(0, Math.floor(((p.salePrice - p.costPrice) / p.salePrice) * 100));
      return {
        product: p,
        priceAfterCoupon,
        netProfit,
        profitMarginPct,
        maxNoLossPct,
      };
    });

    const lossItems = evaluated.filter((x) => x.netProfit < 0).sort((a, b) => a.netProfit - b.netProfit);
    const thinItems = evaluated.filter((x) => x.netProfit >= 0 && x.profitMarginPct < 10);
    const avgNetProfit =
      evaluated.length > 0
        ? evaluated.reduce((s, x) => s + x.netProfit, 0) / evaluated.length
        : 0;
    const avgMarginPct =
      evaluated.length > 0
        ? evaluated.reduce((s, x) => s + x.profitMarginPct, 0) / evaluated.length
        : 0;

    const maxSafePercentAll =
      evaluated.length > 0
        ? Math.max(0, Math.min(...evaluated.map((x) => x.maxNoLossPct)))
        : 15;
    const recommendedPercent = Math.max(5, Math.min(15, maxSafePercentAll > 5 ? maxSafePercentAll - 5 : maxSafePercentAll));
    const fixedMissingMin = cupType === 'fixed' && (cupMin <= 0 || cupMin < cupVal * 2);

    return {
      totalRegular: regularAvailable.length,
      withCostCount: withCost.length,
      missingCostCount,
      effectivePercent: Math.round(effectivePercent * 10) / 10,
      lossItems,
      thinItems,
      avgNetProfit: Math.round(avgNetProfit * 100) / 100,
      avgMarginPct: Math.round(avgMarginPct * 10) / 10,
      maxSafePercentAll,
      recommendedPercent,
      fixedMissingMin,
    };
  }, [adminProducts, cupType, cupVal, cupMin]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createAdminCoupon({
        code: cupCode,
        discountType: cupType,
        value: cupVal,
        minSubtotal: cupMin,
      });
      setCoupons([created, ...coupons]);
      setCupCode('');
      onDataMutated();
      onNotice('Cupón creado correctamente.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al crear cupón.');
    }
  };

  const handleCreateQtyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createAdminQuantityPromo({
        name: qpName,
        minQuantity: qpMinQty,
        discountPercent: qpPct,
      });
      setQuantityPromos([created, ...quantityPromos]);
      setQpName('');
      onDataMutated();
      onNotice('Descuento por cantidad creado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al crear descuento por cantidad.');
    }
  };

  const handlePublishAnniversary = async () => {
    try {
      const res = await publishAnniversaryPromosToCloud();
      if (res.createdCoupons.length > 0) setCoupons((prev) => [...res.createdCoupons, ...prev]);
      if (res.createdPromo) {
        const promo = res.createdPromo;
        setQuantityPromos((prev) => [promo, ...prev]);
      }
      onDataMutated();
      onNotice('Promociones de Aniversario (5 de Mayo) verificadas y publicadas.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudieron activar las promociones.');
    }
  };

  const handleSaveBanners = async () => {
    if (!settings) return;
    try {
      await saveAdminStoreSettings(settings);
      onDataMutated();
      onNotice('Banners promocionales actualizados.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al guardar banners.');
    }
  };

  const handleUploadBannerImage = async (bannerId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !settings) return;
    setUploadingBannerId(bannerId);
    try {
      const url = await uploadCatalogMedia(file);
      const next = {
        ...settings,
        banners: settings.banners.map((b) => (b.id === bannerId ? {...b, imageUrl: url} : b)),
      };
      setSettings(next);
      await saveAdminStoreSettings(next);
      onDataMutated();
      onNotice('Imagen de banner guardada.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo subir imagen de banner.');
    } finally {
      setUploadingBannerId(null);
    }
  };

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando promociones y campañas...</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Coupons */}
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Cupones de descuento
            </h3>
            <button
              type="button"
              onClick={handlePublishAnniversary}
              className="rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-1.5 text-[11px] font-semibold text-[#7D3A4F] cursor-pointer"
            >
              Publicar cupones 5 de Mayo
            </button>
          </div>

          {/* Quick margin-safe presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#6E5A61]">
              Opciones seguras recomendadas (clic para rellenar):
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCupCode('NISSY10');
                  setCupType('percent');
                  setCupVal(10);
                  setCupMin(600);
                }}
                className="rounded-lg border border-[#E2D4D8] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-medium text-[#7D3A4F] hover:border-[#B85A74] cursor-pointer"
              >
                10% desde L 600
              </button>
              <button
                type="button"
                onClick={() => {
                  setCupCode('NISSY15');
                  setCupType('percent');
                  setCupVal(15);
                  setCupMin(900);
                }}
                className="rounded-lg border border-[#E2D4D8] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-medium text-[#7D3A4F] hover:border-[#B85A74] cursor-pointer"
              >
                15% desde L 900
              </button>
              <button
                type="button"
                onClick={() => {
                  setCupCode('REGALO50');
                  setCupType('fixed');
                  setCupVal(50);
                  setCupMin(600);
                }}
                className="rounded-lg border border-[#E2D4D8] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-medium text-[#7D3A4F] hover:border-[#B85A74] cursor-pointer"
              >
                L 50 desde L 600 (máx. 8.3%)
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Código (Ej. NISSY10)"
              value={cupCode}
              onChange={(e) => setCupCode(e.target.value.toUpperCase())}
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono uppercase"
            />
            <select
              value={cupType}
              onChange={(e) => setCupType(e.target.value as 'percent' | 'fixed')}
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
            >
              <option value="percent">Porcentaje (%)</option>
              <option value="fixed">Monto fijo (L)</option>
            </select>
            <input
              type="number"
              min={1}
              value={cupVal}
              onChange={(e) => setCupVal(Number(e.target.value))}
              placeholder="Valor"
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              min={0}
              value={cupMin}
              onChange={(e) => setCupMin(Number(e.target.value))}
              placeholder="Compra mínima (L)"
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono"
            />

            {/* Live Profit & Cost Guardrail */}
            <div className="col-span-2 rounded-xl border border-[#EFE3E6] bg-[#FAF5F6] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2D2226]">
                  <ShieldCheck className="w-4 h-4 text-[#B85A74]" />
                  <span>Protección de costo y ganancia</span>
                </span>
                {cupType === 'fixed' && cupMin > 0 && (
                  <span className="font-mono text-[11px] text-[#6E5A61]">
                    Máx. {couponSafety.effectivePercent}% en L {cupMin}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-[#6E5A61]">
                En el carrito, los cupones solo aplican a productos a precio regular y nunca se acumulan con ofertas ni descuentos por cantidad.
              </p>

              {couponSafety.fixedMissingMin && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    En monto fijo pon una compra mínima (ej. {formatLempiras(Math.max(500, cupVal * 8))}) para que no usen el cupón en un artículo barato y te quiten ganancia.
                  </span>
                </div>
              )}

              {couponSafety.withCostCount === 0 ? (
                <p className="text-[11px] text-[#7D3A4F]">
                  Aún no tienes costo guardado en tus productos regulares ({couponSafety.totalRegular} activos). Si agregas el costo en <strong>Productos</strong>, aquí verás tu ganancia exacta antes de publicar un cupón.
                </p>
              ) : couponSafety.lossItems.length > 0 ? (
                <div className="rounded-lg border border-[#F5C6CB] bg-[#FFF5F6] p-2.5 space-y-1.5 text-[11px] text-[#993333]">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        ¡Cuidado! {couponSafety.lossItems.length} producto(s) quedarían bajo su costo con {couponSafety.effectivePercent}%:
                      </span>
                    </span>
                    {cupType === 'percent' && couponSafety.maxSafePercentAll > 0 && (
                      <button
                        type="button"
                        onClick={() => setCupVal(couponSafety.recommendedPercent)}
                        className="rounded-md bg-[#993333] px-2 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                      >
                        Ajustar a {couponSafety.recommendedPercent}% seguro
                      </button>
                    )}
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {couponSafety.lossItems.slice(0, 4).map((x) => (
                      <li key={x.product.id}>
                        {x.product.name}: costo {formatLempiras(x.product.costPrice)} → queda en {formatLempiras(x.priceAfterCoupon)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-lg border border-[#C6E6D4] bg-[#F2FBF6] p-2.5 text-[11px] text-[#266B48] space-y-0.5">
                  <div className="inline-flex items-center gap-1.5 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Cubres el costo en los {couponSafety.withCostCount} productos con costo registrado.
                    </span>
                  </div>
                  <div>
                    Ganancia promedio restante después del cupón:{' '}
                    <strong className="font-mono">
                      {formatLempiras(couponSafety.avgNetProfit)} ({couponSafety.avgMarginPct}%)
                    </strong>
                    {couponSafety.thinItems.length > 0 &&
                      ` · ${couponSafety.thinItems.length} producto(s) quedarían con margen menor al 10%.`}
                  </div>
                  {couponSafety.missingCostCount > 0 && (
                    <div className="text-[#57464C]">
                      Nota: {couponSafety.missingCostCount} productos aún no tienen costo registrado (L 0).
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="col-span-2 rounded-lg bg-[#B85A74] py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Crear cupón
            </button>
          </form>

          <div className="space-y-2">
            {coupons.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-[#EFE3E6] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-[#2D2226]">{c.code}</span>
                  <span className="mx-1.5 text-[#C8B2BA]">·</span>
                  <span>
                    {c.discountType === 'percent' ? `${c.value}%` : formatLempiras(c.value)}
                  </span>
                  <span className="mx-1.5 text-[#C8B2BA]">·</span>
                  <span className="text-[#6E5A61]">Mín: {formatLempiras(c.minSubtotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAdminCoupon(c.id);
                    setCoupons(coupons.filter((x) => x.id !== c.id));
                    onDataMutated();
                  }}
                  className="text-[#993333] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Quantity Discounts */}
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4">
          <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Descuentos por cantidad
          </h3>
          <form onSubmit={handleCreateQtyPromo} className="grid grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Nombre (Ej. Lleva 3 y ahorra 15%)"
              value={qpName}
              onChange={(e) => setQpName(e.target.value)}
              className="col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={2}
              value={qpMinQty}
              onChange={(e) => setQpMinQty(Number(e.target.value))}
              placeholder="Cantidad mínima"
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono"
            />
            <input
              type="number"
              min={1}
              max={80}
              value={qpPct}
              onChange={(e) => setQpPct(Number(e.target.value))}
              placeholder="% descuento"
              className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-[#B85A74] py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Agregar regla por cantidad
            </button>
          </form>

          <div className="space-y-2">
            {quantityPromos.map((qp) => (
              <div
                key={qp.id}
                className="flex items-center justify-between rounded-lg border border-[#EFE3E6] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#2D2226]">{qp.name}</span>
                  <span className="ml-2 text-[#6E5A61]">
                    ({qp.minQuantity}+ uds · {qp.discountPercent}% dto.)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteAdminQuantityPromo(qp.id);
                    setQuantityPromos(quantityPromos.filter((x) => x.id !== qp.id));
                    onDataMutated();
                  }}
                  className="text-[#993333] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Banners */}
      {settings && (
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Banners promocionales
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSettings({
                    ...settings,
                    banners: [
                      ...settings.banners,
                      {
                        id: `ban-${Date.now()}`,
                        title: 'Nueva promoción',
                        subtitle: 'Descripción breve de la oferta',
                        ctaText: 'Ver productos',
                        imageUrl: settings.banners[0]?.imageUrl || '',
                        targetCategoryId: 'all',
                        active: true,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar banner</span>
              </button>
              <button
                type="button"
                onClick={handleSaveBanners}
                className="inline-flex items-center gap-1 rounded-lg bg-[#2D2226] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar banners</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {settings.banners.map((b, idx) => (
              <div
                key={b.id}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-lg border border-[#EFE3E6] p-3"
              >
                <input
                  value={b.title}
                  onChange={(e) => {
                    const next = [...settings.banners];
                    next[idx] = {...b, title: e.target.value};
                    setSettings({...settings, banners: next});
                  }}
                  placeholder="Título"
                  className="rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
                />
                <input
                  value={b.subtitle}
                  onChange={(e) => {
                    const next = [...settings.banners];
                    next[idx] = {...b, subtitle: e.target.value};
                    setSettings({...settings, banners: next});
                  }}
                  placeholder="Subtítulo"
                  className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
                />
                <div className="flex items-center justify-between gap-2">
                  {b.imageUrl && (
                    <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#EFE3E6] shrink-0">
                      <SmartImage src={b.imageUrl} alt={b.title} className="w-full h-full object-cover" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1 text-xs text-[#B85A74] underline cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingBannerId === b.id ? '...' : 'Foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingBannerId === b.id}
                      onChange={(e) => handleUploadBannerImage(b.id, e)}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={b.active}
                      onChange={(e) => {
                        const next = [...settings.banners];
                        next[idx] = {...b, active: e.target.checked};
                        setSettings({...settings, banners: next});
                      }}
                    />
                    Activo
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        banners: settings.banners.filter((x) => x.id !== b.id),
                      })
                    }
                    className="text-[#993333] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seasonal & Social Calendar */}
      <AdminSocialCalendarSection
        activeSeason={activeSeason}
        configuredMode={configuredSeasonalMode}
        isAdmin={true}
        onPreviewSeason={onPreviewSeason}
        onActivateSeason={onActivateSeasonalMode}
      />
    </div>
  );
};
