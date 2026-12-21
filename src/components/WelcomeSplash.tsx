import React, {useEffect, useRef, useState} from 'react';
import type {ResolvedSeason} from '../types';
import {getCrispLogoUrl, SeasonalBrandBadge} from './BrandMark';
import {SeasonalHeaderLights, SeasonalHeaderTrim} from './SeasonalDecor';

interface WelcomeSplashProps {
  visible: boolean;
  isStoreReady: boolean;
  logoUrl?: string;
  storeName?: string;
  season?: ResolvedSeason;
  tagline?: string;
  seasonKicker?: string;
  onFinish: () => void;
}

const MIN_DISPLAY_MS = 900;
const MAX_WAIT_MS = 2000;
const EXIT_FADE_MS = 320;

export function isStandaloneLaunch(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & {standalone?: boolean};
  if (nav.standalone === true) return true;
  if (
    window.matchMedia &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches)
  ) {
    return true;
  }
  return false;
}

export const WelcomeSplash: React.FC<WelcomeSplashProps> = ({
  visible,
  isStoreReady,
  logoUrl,
  storeName = 'Nissy Glow',
  season = 'clasico',
  tagline = 'Belleza, cuidado personal y detalles que iluminan tu estilo',
  seasonKicker = 'Tienda Virtual · Honduras',
  onFinish,
}) => {
  const [exiting, setExiting] = useState(false);
  const [minElapsed, setMinElapsed] = useState(false);
  const [maxElapsed, setMaxElapsed] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const finishedRef = useRef(false);

  const resolvedLogo = getCrispLogoUrl(logoUrl, false) || '/pwa-512x512.png';

  // Remove the pre-hydration HTML boot splash once React renders this component
  useEffect(() => {
    const bootEl = document.getElementById('ng-boot-splash');
    if (bootEl) {
      bootEl.remove();
    }
  }, []);

  const startExit = () => {
    if (finishedRef.current || exiting) return;
    setExiting(true);
    window.setTimeout(() => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinish();
    }, EXIT_FADE_MS);
  };

  useEffect(() => {
    if (!visible) return;

    const minTimer = window.setTimeout(() => setMinElapsed(true), MIN_DISPLAY_MS);
    const maxTimer = window.setTimeout(() => setMaxElapsed(true), MAX_WAIT_MS);
    const hardStopTimer = window.setTimeout(() => {
      if (!finishedRef.current) {
        finishedRef.current = true;
        onFinish();
      }
    }, MAX_WAIT_MS + 650);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
      window.clearTimeout(hardStopTimer);
    };
  }, [visible, onFinish]);

  useEffect(() => {
    if (!visible) return;
    if ((minElapsed && isStoreReady) || maxElapsed) {
      startExit();
    }
  }, [visible, minElapsed, maxElapsed, isStoreReady]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label={`Bienvenida a ${storeName}`}
      onClick={startExit}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-between bg-[var(--ng-bg)] px-6 text-center select-none transition-all duration-350 ease-out pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2.25rem,env(safe-area-inset-bottom))] cursor-pointer ${
        exiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, var(--ng-splash-glow) 0%, rgba(255, 253, 253, 0) 64%)',
      }}
    >
      {/* Top seasonal hairline & hanging decoration */}
      <div className="relative w-full max-w-4xl">
        <SeasonalHeaderTrim season={season} />
        <SeasonalHeaderLights season={season} />
      </div>

      {/* Center Emblem + Editorial Brand Title */}
      <div className="flex flex-col items-center max-w-sm">
        <div className="ng-splash-logo relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute -inset-2.5 rounded-full border border-[var(--ng-gold-border)]/55"
          />
          <div className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-full overflow-hidden border-2 border-[var(--ng-gold-border)] bg-[var(--ng-tint)] shadow-md flex items-center justify-center p-1">
            {!logoError ? (
              <img
                src={resolvedLogo}
                alt={`Logo oficial de ${storeName}`}
                onError={() => setLogoError(true)}
                className="w-full h-full rounded-full object-contain"
              />
            ) : (
              <span className="font-editorial text-4xl font-semibold text-[var(--ng-accent)]">
                NG
              </span>
            )}
          </div>
          <SeasonalBrandBadge season={season} size="lg" />
        </div>

        <div className="ng-splash-text mt-7 flex flex-col items-center">
          <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--ng-accent)]">
            {seasonKicker}
          </span>
          <h1 className="mt-2 font-editorial text-4xl sm:text-5xl font-semibold tracking-tight text-[var(--ng-ink)] leading-none">
            {storeName}
          </h1>
          <p className="mt-3 text-sm text-[var(--ng-muted)] leading-relaxed max-w-xs">
            {tagline}
          </p>
        </div>
      </div>

      {/* Bottom Subtle Progress Hairline */}
      <div className="flex flex-col items-center gap-3 w-full max-w-xs">
        <div
          aria-hidden="true"
          className="w-36 h-[2.5px] rounded-full bg-[var(--ng-border)] overflow-hidden"
        >
          <div
            className="ng-splash-progress h-full w-full rounded-full"
            style={{
              backgroundImage:
                'linear-gradient(90deg, var(--ng-gold) 0%, var(--ng-accent) 50%, var(--ng-gold) 100%)',
            }}
          />
        </div>
        <span className="text-[11px] font-medium text-[var(--ng-muted)] tracking-wide">
          {isStoreReady ? 'Bienvenida a tu tienda' : 'Cargando tu tienda...'}
        </span>
      </div>
    </div>
  );
};
