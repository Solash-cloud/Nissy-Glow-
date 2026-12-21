import React from 'react';
import {Calendar, Check, Eye, Sparkles, Tag, X} from 'lucide-react';
import type {ResolvedSeason, SeasonalThemeMode} from '../types';
import {
  ANNIVERSARY_COUPONS,
  ANNIVERSARY_QUANTITY_PROMO,
  getSeasonalThemeMeta,
} from '../lib/seasonalTheme';
import {SEASONAL_ICON_VISUALS} from '../lib/seasonalIcon';
import {SEASONAL_MASCOT_IMAGES} from '../lib/api';
import {SeasonalGlyphSvg} from './SeasonalGlyphSvg';

export const CALENDAR_HOLIDAY_ORDER: ResolvedSeason[] = [
  'san_valentin',
  'padre',
  'primavera',
  'aniversario',
  'madres',
  'verano',
  'novia',
  'nino',
  'maestro',
  'novio',
  'otono',
  'navidad',
  'clasico',
];

function getDecorSummary(season: ResolvedSeason): string {
  const meta = getSeasonalThemeMeta(season);
  switch (meta.headerDecorKind) {
    case 'lights':
      return 'Luces navideñas + nieve y muñeco de nieve';
    case 'fairy_warm':
      return 'Luces cálidas de terraza + sol radiante';
    case 'bunting_party':
      return season === 'aniversario'
        ? 'Escenario con telón, pastel, globos, persianitas, confeti y cupones 5M'
        : 'Escenario escolar, pupitre, útiles, globos de cumpleaños, persianitas y confeti';
    case 'bunting_school':
      return 'Escenario escolar con pizarra, escritorio, libro, útiles, manzana y persianitas';
    case 'bunting_gentleman':
      return season === 'padre'
        ? 'Banderines azul y oro + confeti + trofeo y regalo'
        : 'Banderines azul zafiro + flores azules + pétalos';
    case 'hearts_garland':
      return 'Guirnalda de corazones + lluvia romántica';
    case 'floral_garland':
      return season === 'novia'
        ? 'Guirnalda de lazos y flores + pétalos rosados'
        : 'Guirnalda floral + pétalos de temporada';
    case 'leaf_garland':
      return 'Guirnalda de hojas otoñales + hojas doradas';
    default:
      return 'Diseño clásico rosa y oro sin adornos estacionales';
  }
}

interface SeasonalHolidayCalendarGridProps {
  activeSeason: ResolvedSeason;
  configuredMode?: SeasonalThemeMode;
  isAdmin?: boolean;
  savingMode?: boolean;
  onPreviewSeason: (season: ResolvedSeason) => void;
  onActivateSeason?: (mode: SeasonalThemeMode) => void;
}

export const SeasonalHolidayCalendarGrid: React.FC<SeasonalHolidayCalendarGridProps> = ({
  activeSeason,
  configuredMode,
  isAdmin = false,
  savingMode = false,
  onPreviewSeason,
  onActivateSeason,
}) => {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--ng-gold-border)]/70 bg-[var(--ng-tint)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ng-accent)]">
            <Tag className="w-3.5 h-3.5" />
            <span>Especial Aniversario Nissy Glow · 5 de Mayo</span>
          </div>
          <p className="text-xs text-[var(--ng-muted)]">
            Incluye decoración festiva con persianitas, pastel y confeti,{' '}
            <strong className="text-[var(--ng-ink)]">
              {ANNIVERSARY_QUANTITY_PROMO.discountPercent}% automático en {ANNIVERSARY_QUANTITY_PROMO.minQuantity}+ piezas
            </strong>{' '}
            y cupones{' '}
            <span className="font-mono font-bold text-[var(--ng-accent)]">
              {ANNIVERSARY_COUPONS.map((c) => c.code).join(' / ')}
            </span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onPreviewSeason('aniversario')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ng-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--ng-accent-hover)] shrink-0 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>Probar Aniversario 5M</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {CALENDAR_HOLIDAY_ORDER.map((seasonId) => {
          const meta = getSeasonalThemeMeta(seasonId);
          const iconVisual = SEASONAL_ICON_VISUALS[seasonId];
          const isCurrentlyDisplayed = activeSeason === seasonId;
          const isSavedSetting = configuredMode === seasonId;

          return (
            <div
              key={seasonId}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                isCurrentlyDisplayed
                  ? 'border-[var(--ng-accent)] bg-[var(--ng-tint)]/75 ring-1 ring-[var(--ng-accent)]'
                  : 'border-[var(--ng-border)] bg-white hover:border-[var(--ng-gold-border)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {/* Mini Seasonal App Icon Crest */}
                    <div
                      className="relative w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 font-editorial text-xs font-bold"
                      style={{
                        borderColor: iconVisual.ring,
                        backgroundColor: iconVisual.bg,
                        color: iconVisual.ring,
                      }}
                    >
                      NG
                      {iconVisual.glyphSvg && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full border-2 border-white flex items-center justify-center shadow-xs"
                          style={{backgroundColor: iconVisual.badgeBg}}
                        >
                          <SeasonalGlyphSvg season={seasonId} className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    {/* Mini Nissy Chibi Seasonal Outfit Portrait */}
                    <img
                      src={SEASONAL_MASCOT_IMAGES[seasonId]}
                      alt={`Nissy Chibi ${meta.label}`}
                      className="w-10 h-10 rounded-xl object-cover border border-[var(--ng-gold-border)]/70 bg-[var(--ng-bg)] shrink-0"
                    />

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--ng-ink)] truncate">
                        {meta.label}
                      </div>
                      <div className="text-[11px] font-medium text-[var(--ng-accent)]">
                        {meta.dateNote}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 pt-1" aria-hidden="true">
                    {meta.swatchColors.map((hex, idx) => (
                      <span
                        key={idx}
                        className="w-3 h-3 rounded-full border border-black/10"
                        style={{backgroundColor: hex}}
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs text-[var(--ng-muted)] leading-snug">
                  {getDecorSummary(seasonId)}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-[var(--ng-border)]/70">
                <button
                  type="button"
                  onClick={() => onPreviewSeason(seasonId)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    isCurrentlyDisplayed
                      ? 'bg-[var(--ng-secondary)] text-white'
                      : 'border border-[var(--ng-border-strong)] bg-white text-[var(--ng-ink)] hover:border-[var(--ng-accent)]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{isCurrentlyDisplayed ? 'Viendo ahora' : 'Vista previa'}</span>
                </button>

                {isAdmin && onActivateSeason && (
                  <button
                    type="button"
                    disabled={savingMode}
                    onClick={() => onActivateSeason(seasonId)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      isSavedSetting
                        ? 'bg-[#266B48] text-white'
                        : 'bg-[var(--ng-accent)] text-white hover:bg-[var(--ng-accent-hover)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isSavedSetting ? 'Activa' : 'Fijar'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface SeasonalCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSeason: ResolvedSeason;
  configuredMode: SeasonalThemeMode;
  isAdmin: boolean;
  onPreviewSeason: (season: ResolvedSeason) => void;
  onResetPreview: () => void;
  isPreviewActive: boolean;
  onActivateSeason?: (mode: SeasonalThemeMode) => Promise<void>;
}

export const SeasonalCalendarModal: React.FC<SeasonalCalendarModalProps> = ({
  isOpen,
  onClose,
  activeSeason,
  configuredMode,
  isAdmin,
  onPreviewSeason,
  onResetPreview,
  isPreviewActive,
  onActivateSeason,
}) => {
  const [saving, setSaving] = React.useState(false);

  if (!isOpen) return null;

  const handleActivate = async (mode: SeasonalThemeMode) => {
    if (!onActivateSeason) return;
    setSaving(true);
    try {
      await onActivateSeason(mode);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Calendario de celebraciones de Nissy Glow"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-[var(--ng-gold-border)] bg-[var(--ng-bg)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--ng-border)] bg-[var(--ng-tint)] px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendario de Festividades · Honduras</span>
            </div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--ng-ink)] truncate">
              Celebraciones, fondos e íconos del año
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onActivateSeason && configuredMode !== 'auto' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleActivate('auto')}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--ng-gold-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--ng-accent)]" />
                <span>Volver a Automático</span>
              </button>
            )}
            {isPreviewActive && (
              <button
                type="button"
                onClick={onResetPreview}
                className="rounded-lg border border-[var(--ng-border-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ng-ink)] hover:bg-[var(--ng-tint)] cursor-pointer"
              >
                Salir vista previa
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar calendario de festividades"
              className="p-2 rounded-lg text-[var(--ng-muted)] hover:bg-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <SeasonalHolidayCalendarGrid
            activeSeason={activeSeason}
            configuredMode={configuredMode}
            isAdmin={isAdmin}
            savingMode={saving}
            onPreviewSeason={(s) => {
              onPreviewSeason(s);
              onClose();
            }}
            onActivateSeason={isAdmin && onActivateSeason ? handleActivate : undefined}
          />
        </div>
      </div>
    </div>
  );
};
