import React, {useEffect, useState} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Heart,
  Package,
  Sparkles,
} from 'lucide-react';
import type {ResolvedSeason, UserProfile} from '../types';
import {getSeasonalThemeMeta} from '../lib/seasonalTheme';
import {signInWithGooglePopup} from '../lib/storeService';
import {getCrispLogoUrl, SeasonalBrandBadge} from './BrandMark';
import {SeasonalHeaderLights, SeasonalHeaderTrim} from './SeasonalDecor';
import {SmartImage} from './SmartImage';

interface FullScreenAuthViewProps {
  storeName?: string;
  logoUrl?: string;
  mascotUrl?: string;
  season?: ResolvedSeason;
  onSignedIn: (user: UserProfile, openAdmin: boolean) => void;
  onContinueAsGuest: () => void;
}

const GoogleMark: React.FC<{className?: string}> = ({className = 'w-5 h-5'}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.39v3.09A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.38 14.33a7.21 7.21 0 0 1 0-4.66V6.58H1.39a12 12 0 0 0 0 10.84l3.99-3.09Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A12 12 0 0 0 1.39 6.58l3.99 3.09A7.17 7.17 0 0 1 12 4.77Z"
    />
  </svg>
);

export const FullScreenAuthView: React.FC<FullScreenAuthViewProps> = ({
  storeName = 'Nissy Glow',
  logoUrl,
  mascotUrl,
  season = 'clasico',
  onSignedIn,
  onContinueAsGuest,
}) => {
  const [busy, setBusy] = useState(false);
  const [authErr, setAuthErr] = useState('');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onContinueAsGuest();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [busy, onContinueAsGuest]);

  const seasonMeta = getSeasonalThemeMeta(season);
  const resolvedLogo = getCrispLogoUrl(logoUrl, false) || '/pwa-512x512.png';

  const handleGoogleLogin = async () => {
    setBusy(true);
    setAuthErr('');
    try {
      const loggedUser = await signInWithGooglePopup(false);
      onSignedIn(loggedUser, false);
    } catch (err) {
      setAuthErr(
        err instanceof Error
          ? err.message
          : 'No se pudo iniciar sesión con Google. Intenta nuevamente.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Iniciar sesión en ${storeName}`}
      className="fixed inset-0 z-[105] flex min-h-[100dvh] w-full flex-col justify-between overflow-y-auto overscroll-contain bg-[var(--ng-bg)] text-[var(--ng-ink)] pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 18%, var(--ng-splash-glow) 0%, rgba(255, 253, 253, 0) 62%)',
      }}
    >
      {/* Top seasonal trim + header bar */}
      <div className="relative w-full">
        <SeasonalHeaderTrim season={season} />
        <SeasonalHeaderLights season={season} />
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-8 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative inline-flex shrink-0">
              <SmartImage
                src={resolvedLogo}
                alt={storeName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-contain border-2 border-[var(--ng-gold-border)] bg-[var(--ng-tint)] p-0.5"
                fallback={
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-full border-2 border-[var(--ng-gold-border)] bg-[var(--ng-tint)] font-editorial text-sm font-semibold text-[var(--ng-accent)]">
                    NG
                  </span>
                }
              />
              <SeasonalBrandBadge season={season} size="sm" />
            </span>
            <span className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ng-ink)] truncate">
              {storeName}
            </span>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onContinueAsGuest}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-[var(--ng-border-strong)] bg-white/90 px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--ng-ink)] hover:border-[var(--ng-accent)] hover:text-[var(--ng-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ng-accent)] disabled:opacity-60"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Explorar tienda</span>
          </button>
        </div>
      </div>

      {/* Main full-screen centered editorial layout */}
      <div className="mx-auto my-auto w-full max-w-5xl px-4 sm:px-8 py-6 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left column: Brand welcome & highlights */}
          <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5">
            {mascotUrl && (
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-[var(--ng-gold-border)] bg-[var(--ng-tint)] shadow-sm shrink-0">
                  <SmartImage
                    src={mascotUrl}
                    alt={`Asistente de ${storeName}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-left">
                  <span className="block text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--ng-accent)]">
                    {seasonMeta.heroKicker}
                  </span>
                  <span className="block font-editorial text-lg font-semibold text-[var(--ng-ink)] mt-0.5">
                    Hola, bienvenida
                  </span>
                </div>
              </div>
            )}

            {!mascotUrl && (
              <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ng-accent)]">
                {seasonMeta.heroKicker}
              </span>
            )}

            <h1 className="font-editorial text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--ng-ink)] text-balance leading-[1.08]">
              Inicia sesión en {storeName}
            </h1>

            <p className="text-sm sm:text-base text-[var(--ng-muted)] leading-relaxed max-w-md">
              Guarda tus favoritos, crea tu perfil personalizado, revisa el estado de tus pedidos en tiempo real y finaliza tus compras en un toque.
            </p>

            <div className="hidden lg:block w-full max-w-md border-t border-[var(--ng-border)] pt-5">
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Heart className="w-4 h-4 text-[var(--ng-accent)] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[var(--ng-ink)]">
                      Favoritos y direcciones guardadas
                    </div>
                    <p className="text-xs text-[var(--ng-muted)] mt-0.5">
                      Conserva tus productos elegidos y datos de envío listos para tu próximo pedido.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Package className="w-4 h-4 text-[var(--ng-accent)] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[var(--ng-ink)]">
                      Seguimiento claro de cada compra
                    </div>
                    <p className="text-xs text-[var(--ng-muted)] mt-0.5">
                      Consulta en cualquier momento si tu pedido está pendiente, en preparación o en camino.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Sparkles className="w-4 h-4 text-[var(--ng-gold)] mt-0.5 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[var(--ng-ink)]">
                      Comunidad y recomendaciones
                    </div>
                    <p className="text-xs text-[var(--ng-muted)] mt-0.5">
                      Comparte tus reseñas y descubre novedades exclusivas de la tienda.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Focused Customer Sign-In Surface */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="rounded-2xl border border-[var(--ng-border)] bg-white p-6 sm:p-8 shadow-md space-y-5">
              {authErr && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-3 text-xs font-medium text-[#993333]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authErr}</span>
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-1 text-center sm:text-left">
                  <h2 className="font-editorial text-2xl font-semibold text-[var(--ng-ink)]">
                    Entrar a mi cuenta
                  </h2>
                  <p className="text-xs text-[var(--ng-muted)] leading-relaxed">
                    Usa tu correo de Google para acceder de forma segura sin recordar contraseñas.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleLogin}
                  className="w-full min-h-[50px] inline-flex items-center justify-center gap-3 rounded-xl bg-[var(--ng-accent)] px-5 py-3.5 text-sm font-semibold text-white shadow-xs hover:bg-[var(--ng-accent-hover)] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ng-accent)] focus-visible:ring-offset-2 disabled:opacity-60"
                >
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-white shrink-0">
                    <GoogleMark className="w-4 h-4" />
                  </span>
                  <span>{busy ? 'Conectando con Google...' : 'Continuar con Google'}</span>
                </button>
              </div>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[var(--ng-border)]" />
                <span className="px-3 text-[11px] font-medium text-[var(--ng-muted)]">
                  o si prefieres
                </span>
                <div className="flex-1 border-t border-[var(--ng-border)]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={onContinueAsGuest}
                className="w-full min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[var(--ng-border-strong)] bg-[var(--ng-bg)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--ng-ink)] hover:border-[var(--ng-accent)] hover:text-[var(--ng-accent)] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ng-accent)] disabled:opacity-60"
              >
                Explorar tienda sin cuenta
              </button>

              <p className="text-[11px] text-center text-[var(--ng-muted)] leading-relaxed">
                Solo usamos tu cuenta de Google para proteger tu perfil y el seguimiento de tus pedidos.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet bottom bar */}
      <div className="text-center text-[11px] text-[var(--ng-muted)] px-4">
        © {new Date().getFullYear()} {storeName} · Honduras
      </div>
    </div>
  );
};
