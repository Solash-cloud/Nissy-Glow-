import React, {useState} from 'react';
import {Sparkles} from 'lucide-react';
import {MASCOT_IMAGE_URL, resolveSeasonalMascotUrl} from '../lib/api';
import {resolveSeasonalTheme} from '../lib/seasonalTheme';
import {SmartImage} from './SmartImage';

interface MascotGuideProps {
  src?: string;
  title?: string;
  message: string;
  badge?: string;
  size?: 'sm' | 'md' | 'lg';
  action?: React.ReactNode;
  onMascotClick?: () => void;
  animateMascot?: boolean;
  reactionText?: string;
}

export const MascotGuide: React.FC<MascotGuideProps> = ({
  src = MASCOT_IMAGE_URL,
  title,
  message,
  badge,
  size = 'md',
  action,
  onMascotClick,
  animateMascot = false,
  reactionText,
}) => {
  const [isHopping, setIsHopping] = useState(false);

  const imgDimensions =
    size === 'sm' ? 'w-16 h-16' : size === 'lg' ? 'w-32 h-32 md:w-36 md:h-36' : 'w-22 h-22';

  const fallbackEl = (
    <div className="flex flex-col items-center justify-center text-[var(--ng-accent)] p-2">
      <Sparkles className="w-6 h-6 text-[var(--ng-gold)]" />
      <span className="text-[11px] font-medium mt-1">Nissy</span>
    </div>
  );

  const avatarImg = (
    <SmartImage
      src={src}
      alt="Mascota oficial chibi de Nissy Glow"
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover"
      fallback={fallbackEl}
    />
  );

  const handlePortraitClick = () => {
    if (animateMascot) {
      setIsHopping(true);
      window.setTimeout(() => setIsHopping(false), 850);
    }
    onMascotClick?.();
  };

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 rounded-2xl border border-[var(--ng-border)] bg-[var(--ng-tint)] p-4 sm:p-5">
      <div className="relative shrink-0">
        {onMascotClick ? (
          <button
            type="button"
            onClick={handlePortraitClick}
            title="Charlar con Nissy"
            aria-label="Charlar con Nissy"
            className={`${imgDimensions} shrink-0 overflow-hidden rounded-2xl border border-[var(--ng-gold-border)]/70 bg-[var(--ng-bg)] flex items-center justify-center hover:scale-105 hover:border-[var(--ng-accent)] transition-all cursor-pointer shadow-xs ${
              isHopping ? 'scale-105' : ''
            }`}
          >
            {avatarImg}
          </button>
        ) : (
          <div
            className={`${imgDimensions} shrink-0 overflow-hidden rounded-2xl border border-[var(--ng-gold-border)]/70 bg-[var(--ng-bg)] flex items-center justify-center`}
          >
            {avatarImg}
          </div>
        )}
      </div>
      <div className="flex-1 text-center sm:text-left">
        {badge && (
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ng-accent)] mb-1">
            <Sparkles className="w-3 h-3 text-[var(--ng-gold)]" />
            <span>{badge}</span>
          </div>
        )}
        {title && (
          <h3 className="font-editorial text-xl font-semibold text-[var(--ng-ink)] leading-snug">
            {title}
          </h3>
        )}
        {reactionText ? (
          <div className="mt-1.5 inline-block rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-bg)] px-3 py-1.5 text-sm font-medium text-[var(--ng-ink)] shadow-xs animate-[ngSplashTextIn_220ms_ease-out]">
            {reactionText}
          </div>
        ) : (
          <p className="text-sm text-[var(--ng-muted)] leading-relaxed mt-0.5">{message}</p>
        )}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
};

export const MascotLoadingScreen: React.FC<{
  label?: string;
  error?: string;
  onRetry?: () => void;
  onSkip?: () => void;
}> = ({
  label = 'Preparando tu experiencia Nissy Glow...',
  error,
  onRetry,
  onSkip,
}) => {
  const [showEnterNow, setShowEnterNow] = React.useState(false);
  const seasonalMascot = React.useMemo(
    () => resolveSeasonalMascotUrl(undefined, resolveSeasonalTheme('auto')),
    []
  );

  React.useEffect(() => {
    const timer = window.setTimeout(() => setShowEnterNow(true), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--ng-bg)] px-6 text-center">
      <div className="relative flex items-center justify-center">
        <div className="w-32 h-32 rounded-full overflow-hidden border-2 border-[var(--ng-gold-border)] bg-[var(--ng-tint)] shadow-md p-1 flex items-center justify-center">
          <img
            src="/pwa-512x512.png"
            alt="Logo Nissy Glow"
            className="w-full h-full rounded-full object-contain"
          />
        </div>
        <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white bg-[var(--ng-tint)] shadow-md -ml-5 mt-20 flex items-center justify-center">
          <SmartImage
            src={seasonalMascot}
            alt="Mascota Nissy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            fallback={<Sparkles className="w-5 h-5 text-[var(--ng-accent)]" />}
          />
        </div>
      </div>
      <span className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--ng-accent)]">
        Tienda Virtual · Honduras
      </span>
      <h1 className="mt-1.5 font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ng-ink)]">
        Nissy Glow
      </h1>
      <p className="mt-2 text-sm text-[var(--ng-muted)] max-w-sm">
        {error || label}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        {error && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-xl bg-[var(--ng-accent)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--ng-accent-hover)] cursor-pointer"
          >
            Reintentar conexión
          </button>
        )}
        {(showEnterNow || error) && onSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] px-5 py-2.5 text-xs font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] cursor-pointer"
          >
            Entrar a la tienda ahora
          </button>
        )}
      </div>
    </div>
  );
};
