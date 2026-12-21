import React, {useEffect, useState} from 'react';
import {Download, FileText, Save, Upload} from 'lucide-react';
import type {
  PaymentMethod,
  SeasonalThemeMode,
  ShippingZone,
  StoreSettings,
  UserProfile,
} from '../types';
import {
  SEASONAL_ADMIN_OPTIONS,
  getSeasonalThemeMeta,
  normalizeSeasonalMode,
  resolveSeasonalTheme,
} from '../lib/seasonalTheme';
import {
  fetchAdminSettingsBundle,
  saveAdminPaymentMethods,
  saveAdminShippingZones,
  saveAdminStoreSettings,
  uploadCatalogMedia,
} from '../lib/storeService';
import {exportEnterpriseCloudBackupJson} from '../lib/erpService';
import {OFFICIAL_LOGO_ASSET} from '../initialCatalog';
import {getCrispLogoUrl} from './BrandMark';
import {SmartImage} from './SmartImage';

function formatSettingsError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : fallback;
  try {
    const parsed = JSON.parse(raw) as {error?: string};
    if (parsed && parsed.error) {
      return parsed.error;
    }
  } catch {
    // not JSON
  }
  return raw || fallback;
}

interface AdminSettingsSectionProps {
  user: UserProfile;
  onSettingsUpdated: () => void;
  onSeasonModeApplied?: (mode: SeasonalThemeMode) => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  user,
  onSettingsUpdated,
  onSeasonModeApplied,
}) => {
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [shippingZones, setShippingZones] = useState<ShippingZone[]>([]);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadAll = async () => {
    try {
      const res = await fetchAdminSettingsBundle();
      setSettings(res.settings);
      setPaymentMethods(res.paymentMethods);
      setShippingZones(res.shippingZones);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo cargar la configuración.');
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user.role]);

  const flashMsg = (text: string) => {
    setMsg(text);
    setErr('');
    setTimeout(() => setMsg(''), 4000);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setErr('');
    try {
      await saveAdminStoreSettings(settings);
      onSettingsUpdated();
      flashMsg('Configuración general y fiscal guardada en la nube.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error al guardar.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSelectSeasonalTheme = async (mode: SeasonalThemeMode) => {
    if (!settings) return;
    const next = {...settings, seasonalTheme: mode};
    setSettings(next);
    onSeasonModeApplied?.(mode);
    const resolved = getSeasonalThemeMeta(resolveSeasonalTheme(mode));
    try {
      await saveAdminStoreSettings(next);
      onSettingsUpdated();
      flashMsg(
        mode === 'auto'
          ? `Estilo automático activado (hoy aplica: ${resolved.label}).`
          : `Estilo de temporada "${resolved.label}" aplicado en toda la tienda.`
      );
    } catch {
      flashMsg(
        `Estilo "${resolved.label}" aplicado localmente (se sincronizará cuando haya conexión).`
      );
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !settings) return;
    setUploadingLogo(true);
    setErr('');
    try {
      const url = await uploadCatalogMedia(file);
      const next = {...settings, logoUrl: url};
      setSettings(next);
      await saveAdminStoreSettings(next);
      onSettingsUpdated();
      flashMsg('Logotipo subido y guardado permanentemente.');
    } catch (error) {
      setErr(formatSettingsError(error, 'No se pudo subir el logotipo.'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRestoreOfficialLogo = async () => {
    if (!settings) return;
    setUploadingLogo(true);
    setErr('');
    try {
      const next = {...settings, logoUrl: OFFICIAL_LOGO_ASSET};
      setSettings(next);
      await saveAdminStoreSettings(next);
      onSettingsUpdated();
      flashMsg('Logotipo oficial de Nissy Glow restaurado y guardado.');
    } catch (error) {
      setErr(formatSettingsError(error, 'No se pudo restaurar el logotipo oficial.'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSavePayments = async () => {
    try {
      await saveAdminPaymentMethods(paymentMethods);
      onSettingsUpdated();
      flashMsg('Métodos de pago actualizados.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error al guardar métodos de pago.');
    }
  };

  const handleSaveShipping = async () => {
    try {
      await saveAdminShippingZones(shippingZones);
      onSettingsUpdated();
      flashMsg('Zonas y costos de envío actualizados.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Error al guardar envíos.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await exportEnterpriseCloudBackupJson();
      const blob = new Blob([JSON.stringify(res, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nissy-glow-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flashMsg('Copia de seguridad descargada correctamente.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'No se pudo generar la copia de seguridad.');
    }
  };

  if (!settings) {
    return <p className="text-sm text-[#6E5A61]">Cargando configuración...</p>;
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-4 py-3 text-sm text-[#266B48]">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-3 text-sm text-[#993333]">
          {err}
        </div>
      )}

      {/* Store Info, Logo & Fiscal Data */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Configuración General y Datos Fiscales
            </h2>
            <p className="text-xs text-[#6E5A61]">
              Identidad comercial, contacto oficial, parámetros de facturación y estilo visual.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === 'super_admin' || user.permissions.canManageSettings) && (
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] px-3.5 py-2 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9E8EE] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Respaldo JSON</span>
              </button>
            )}
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Guardando...' : 'Guardar configuración'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">Nombre de la tienda</label>
            <input
              value={settings.storeName}
              onChange={(e) => setSettings({...settings, storeName: e.target.value})}
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">
              Logotipo oficial (imagen)
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {settings.logoUrl && (
                <div className="w-10 h-10 rounded-full overflow-hidden border border-[#E5C69A] bg-[#FFF9FA] shrink-0">
                  <SmartImage
                    src={getCrispLogoUrl(settings.logoUrl, true) || settings.logoUrl}
                    alt="Logo actual"
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
              <label className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-2 text-xs font-medium text-[#7D3A4F] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingLogo ? 'Subiendo...' : 'Subir logotipo'}</span>
                <input type="file" accept="image/*" disabled={uploadingLogo} onChange={handleUploadLogo} className="hidden" />
              </label>
              {settings.logoUrl !== OFFICIAL_LOGO_ASSET && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={handleRestoreOfficialLogo}
                  className="text-xs text-[#7D3A4F] hover:underline cursor-pointer"
                >
                  Usar logo oficial
                </button>
              )}
              {settings.logoUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={() => setSettings({...settings, logoUrl: ''})}
                  className="text-xs text-[#993333] hover:underline cursor-pointer"
                >
                  Quitar logo
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#57464C] mb-1">
              Mensaje de bienvenida
            </label>
            <textarea
              rows={2}
              value={settings.welcomeMessage}
              onChange={(e) => setSettings({...settings, welcomeMessage: e.target.value})}
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">Teléfono oficial</label>
            <input
              value={settings.phone}
              onChange={(e) => setSettings({...settings, phone: e.target.value})}
              placeholder="Ej. +504 0000-0000"
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">
              Número de WhatsApp (con código de país)
            </label>
            <input
              value={settings.whatsapp}
              onChange={(e) => setSettings({...settings, whatsapp: e.target.value})}
              placeholder="Ej. 50499999999"
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">Enlace Facebook</label>
            <input
              type="url"
              value={settings.facebookUrl}
              onChange={(e) => setSettings({...settings, facebookUrl: e.target.value})}
              placeholder="https://facebook.com/..."
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">Enlace Instagram</label>
            <input
              type="url"
              value={settings.instagramUrl}
              onChange={(e) => setSettings({...settings, instagramUrl: e.target.value})}
              placeholder="https://instagram.com/..."
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">Horarios de atención</label>
            <input
              value={settings.businessHours}
              onChange={(e) => setSettings({...settings, businessHours: e.target.value})}
              placeholder="Ej. Lunes a sábado, 8:00 AM - 6:00 PM"
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1">
              Monto para envío gratis a domicilio (L)
            </label>
            <input
              type="number"
              min={0}
              value={settings.freeShippingThreshold}
              onChange={(e) =>
                setSettings({...settings, freeShippingThreshold: Number(e.target.value)})
              }
              className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        {/* Fiscal & Invoicing Settings */}
        <div className="border-t border-[#F3E7EA] pt-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#B85A74]" />
            <div>
              <h4 className="text-sm font-semibold text-[#2D2226]">
                Datos Fiscales y de Facturación / Tickets POS
              </h4>
              <p className="text-xs text-[#6E5A61]">
                Se muestran automáticamente en facturas Carta/PDF y tickets térmicos de 80mm.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Razón social / Nombre legal
              </label>
              <input
                value={settings.legalName || ''}
                onChange={(e) => setSettings({...settings, legalName: e.target.value})}
                placeholder={settings.storeName || 'Nissy Glow Honduras'}
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">RTN del negocio</label>
              <input
                value={settings.rtn || ''}
                onChange={(e) => setSettings({...settings, rtn: e.target.value})}
                placeholder="Ej. 0801-0000-000000"
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Prefijo de factura
              </label>
              <input
                value={settings.invoicePrefix || 'FAC'}
                onChange={(e) =>
                  setSettings({...settings, invoicePrefix: e.target.value.toUpperCase()})
                }
                placeholder="FAC"
                maxLength={12}
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono uppercase"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Dirección comercial (tienda física / entregas)
              </label>
              <input
                value={settings.address || ''}
                onChange={(e) => setSettings({...settings, address: e.target.value})}
                placeholder="Ej. Barrio Centro / Local #..., Honduras"
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Nota al pie de factura / ticket
              </label>
              <input
                value={settings.invoiceFooterNote || ''}
                onChange={(e) => setSettings({...settings, invoiceFooterNote: e.target.value})}
                placeholder="Ej. Gracias por su compra en Nissy Glow. Conserve este comprobante."
                className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Estilo por temporada */}
        <div className="border-t border-[#F3E7EA] pt-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[#2D2226]">
                Estilo visual por temporada
              </h4>
              <p className="text-xs text-[#6E5A61]">
                Adapta colores y detalles de la tienda según la época. Hoy según el calendario toca:{' '}
                <strong className="text-[#2D2226]">
                  {getSeasonalThemeMeta(resolveSeasonalTheme('auto')).label}
                </strong>.
              </p>
            </div>
            <span className="text-xs font-semibold text-[var(--ng-accent)]">
              Activo: {getSeasonalThemeMeta(resolveSeasonalTheme(settings.seasonalTheme)).label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SEASONAL_ADMIN_OPTIONS.map((opt) => {
              const currentMode = normalizeSeasonalMode(settings.seasonalTheme);
              const isSelected = currentMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelectSeasonalTheme(opt.value)}
                  className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--ng-accent)] bg-[var(--ng-tint)] ring-1 ring-[var(--ng-accent)]'
                      : 'border-[#EFE3E6] bg-white hover:border-[#D4AF7A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#2D2226] truncate">
                      {opt.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      {opt.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3 h-3 rounded-full border border-black/10"
                          style={{backgroundColor: hex}}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-[#6E5A61] leading-snug line-clamp-2">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </form>

      {/* Payment Methods */}
      <div className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Métodos de pago (Tienda Online)
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                setPaymentMethods([
                  ...paymentMethods,
                  {
                    id: `pm-${Date.now()}`,
                    name: 'Nuevo método de pago',
                    type: 'otro',
                    instructions: 'Instrucciones para el cliente',
                    accountDetails: '',
                    requiresProof: true,
                    active: true,
                  },
                ])
              }
              className="rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              + Agregar método
            </button>
            <button
              type="button"
              onClick={handleSavePayments}
              className="rounded-lg bg-[#B85A74] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Guardar métodos
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {paymentMethods.map((pm, idx) => (
            <div key={pm.id} className="rounded-xl border border-[#EFE3E6] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={pm.name}
                onChange={(e) => {
                  const next = [...paymentMethods];
                  next[idx] = {...pm, name: e.target.value};
                  setPaymentMethods(next);
                }}
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-medium"
              />
              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pm.requiresProof}
                    onChange={(e) => {
                      const next = [...paymentMethods];
                      next[idx] = {...pm, requiresProof: e.target.checked};
                      setPaymentMethods(next);
                    }}
                  />
                  Requiere comprobante
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pm.active}
                    onChange={(e) => {
                      const next = [...paymentMethods];
                      next[idx] = {...pm, active: e.target.checked};
                      setPaymentMethods(next);
                    }}
                  />
                  Activo
                </label>
              </div>
              <input
                value={pm.instructions}
                onChange={(e) => {
                  const next = [...paymentMethods];
                  next[idx] = {...pm, instructions: e.target.value};
                  setPaymentMethods(next);
                }}
                placeholder="Instrucciones visibles al cliente"
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={pm.accountDetails}
                onChange={(e) => {
                  const next = [...paymentMethods];
                  next[idx] = {...pm, accountDetails: e.target.value};
                  setPaymentMethods(next);
                }}
                placeholder="Número de cuenta, banco o detalles de transferencia"
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Shipping Zones */}
      <div className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Zonas de cobertura y costos de envío
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                setShippingZones([
                  ...shippingZones,
                  {
                    id: `ship-${Date.now()}`,
                    name: 'Nueva zona de cobertura',
                    deliveryType: 'domicilio',
                    cost: 100,
                    estimatedTime: '24-48 horas',
                    active: true,
                  },
                ])
              }
              className="rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-medium cursor-pointer"
            >
              + Agregar zona
            </button>
            <button
              type="button"
              onClick={handleSaveShipping}
              className="rounded-lg bg-[#B85A74] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Guardar envíos
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {shippingZones.map((z, idx) => (
            <div key={z.id} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-xl border border-[#EFE3E6] p-3 items-center">
              <input
                value={z.name}
                onChange={(e) => {
                  const next = [...shippingZones];
                  next[idx] = {...z, name: e.target.value};
                  setShippingZones(next);
                }}
                className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs"
              />
              <select
                value={z.deliveryType}
                onChange={(e) => {
                  const next = [...shippingZones];
                  next[idx] = {...z, deliveryType: e.target.value as ShippingZone['deliveryType']};
                  setShippingZones(next);
                }}
                className="rounded-lg border border-[#E2D4D8] px-2.5 py-1.5 text-xs"
              >
                <option value="domicilio">A domicilio</option>
                <option value="punto_entrega">Punto de entrega</option>
                <option value="retiro_acordado">Retiro acordado</option>
              </select>
              <input
                type="number"
                min={0}
                value={z.cost}
                onChange={(e) => {
                  const next = [...shippingZones];
                  next[idx] = {...z, cost: Number(e.target.value)};
                  setShippingZones(next);
                }}
                className="rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-mono tabular-nums"
              />
              <label className="inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={z.active}
                  onChange={(e) => {
                    const next = [...shippingZones];
                    next[idx] = {...z, active: e.target.checked};
                    setShippingZones(next);
                  }}
                />
                Activa
              </label>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
