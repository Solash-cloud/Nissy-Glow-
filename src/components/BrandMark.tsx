import React from 'react';
import type {ResolvedSeason} from '../types';
import {OFFICIAL_LOGO_ASSET} from '../initialCatalog';
import {SEASONAL_ICON_VISUALS} from '../lib/seasonalIcon';
import {SeasonalGlyphSvg} from './SeasonalGlyphSvg';
import {SmartImage} from './SmartImage';

interface BrandMarkProps {
  logoUrl?: string;
  storeName?: string;
  season?: ResolvedSeason;
  onClick?: () => void;
  size?: 'md' | 'lg';
}

export function getCrispLogoUrl(logoUrl?: string, preferCompact = true): string {
  if (!logoUrl) return '';
  if (logoUrl === OFFICIAL_LOGO_ASSET) {
    return preferCompact ? '/pwa-192x192.png' : '/pwa-512x512.png';
  }
  return logoUrl;
}

export const SeasonalBrandBadge: React.FC<{
  season?: ResolvedSeason;
  size?: 'sm' | 'md' | 'lg';
}> = ({season = 'clasico', size = 'sm'}) => {
  if (season === 'clasico') return null;
  const visual = SEASONAL_ICON_VISUALS[season];
  if (!visual || !visual.glyphSvg) return null;

  const dim =
    size === 'lg' ? 'w-9 h-9 -top-1 -right-1' : size === 'md' ? 'w-6 h-6 -top-1 -right-1' : 'w-5 h-5 -top-1 -right-1';

  return (
    <span
      aria-hidden="true"
      title={visual.title}
      className={`absolute ${dim} rounded-full border-2 border-white shadow-sm flex items-center justify-center pointer-events-none`}
      style={{backgroundColor: visual.badgeBg}}
    >
      <SeasonalGlyphSvg season={season} className="w-[78%] h-[78%]" />
    </span>
  );
};

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoUrl,
  storeName = 'Nissy Glow',
  season = 'clasico',
  onClick,
  size = 'md',
}) => {
  const imgSize = size === 'lg' ? 'w-16 h-16' : 'w-11 h-11 sm:w-12 sm:h-12';
  const resolvedLogo = getCrispLogoUrl(logoUrl, size === 'md');
  const visual = SEASONAL_ICON_VISUALS[season] || SEASONAL_ICON_VISUALS.clasico;

  const monogram = (
    <span
      className={`inline-flex items-center justify-center ${imgSize} rounded-full border font-editorial text-sm font-semibold shrink-0`}
      style={{
        borderColor: visual.ring,
        backgroundColor: visual.bg,
        color: visual.ring,
      }}
    >
      NG
    </span>
  );

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ng-accent)] rounded-lg py-0.5"
    >
      <span className="relative inline-flex shrink-0">
        {resolvedLogo ? (
          <SmartImage
            src={resolvedLogo}
            alt={storeName}
            referrerPolicy="no-referrer"
            decoding="async"
            className={`${imgSize} rounded-full object-contain border-2 p-0.5 shadow-xs shrink-0`}
            style={{
              borderColor: visual.ring,
              backgroundColor: visual.bg,
            }}
            fallback={monogram}
          />
        ) : (
          monogram
        )}
        <SeasonalBrandBadge season={season} size={size === 'lg' ? 'md' : 'sm'} />
      </span>
      <span className="font-editorial text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ng-ink)] whitespace-nowrap shrink-0">
        {storeName}
      </span>
    </button>
  );
};
