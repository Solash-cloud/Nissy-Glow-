import type {ResolvedSeason} from '../types';

interface SeasonalIconVisual {
  ring: string;
  bg: string;
  badgeBg: string;
  badgeText: string;
  title: string;
  glyphSvg: string;
}

export const SEASONAL_ICON_VISUALS: Record<ResolvedSeason, SeasonalIconVisual> = {
  clasico: {
    ring: '#D4AF7A',
    bg: '#FDF6F8',
    badgeBg: '#B85A74',
    badgeText: '#FFFFFF',
    title: 'Nissy Glow',
    glyphSvg: '',
  },
  navidad: {
    ring: '#D4AF7A',
    bg: '#FDF6F8',
    badgeBg: '#B85A74',
    badgeText: '#FFF8EC',
    title: 'Navidad',
    // Mini Santa hat + gold star
    glyphSvg:
      '<path d="M5 14c1.5-6 8.5-7 11-1.5L5 14z" fill="#E68FA8"/><rect x="4" y="13" width="12" height="3" rx="1.5" fill="#FFFFFF"/><circle cx="16.5" cy="11.5" r="2" fill="#FFFFFF"/>',
  },
  san_valentin: {
    ring: '#B03052',
    bg: '#FFF4F7',
    badgeBg: '#B03052',
    badgeText: '#FFFFFF',
    title: 'San Valentín',
    glyphSvg:
      '<path d="M10 16.2l-1-.9C5.1 11.8 3 9.9 3 7.3 3 5.4 4.5 4 6.4 4c1.1 0 2.2.5 3.6 1.7C11.4 4.5 12.5 4 13.6 4 15.5 4 17 5.4 17 7.3c0 2.6-2.1 4.5-6 8l-1 .9z" fill="#FFFFFF"/>',
  },
  padre: {
    ring: '#24466E',
    bg: '#F4F7FB',
    badgeBg: '#24466E',
    badgeText: '#F7E7C4',
    title: 'Día del Padre',
    // Mini bowtie / gentleman badge
    glyphSvg:
      '<path d="M4 6.5l5 3.5-5 3.5V6.5zm12 0l-5 3.5 5 3.5V6.5z" fill="#F5D08A"/><circle cx="10" cy="10" r="1.9" fill="#FFFFFF"/>',
  },
  primavera: {
    ring: '#4A7C64',
    bg: '#FBF4F6',
    badgeBg: '#C25970',
    badgeText: '#FFFFFF',
    title: 'Primavera',
    glyphSvg:
      '<circle cx="10" cy="6" r="2.3" fill="#FFFDFD"/><circle cx="13.8" cy="8.8" r="2.3" fill="#FFFDFD"/><circle cx="12.3" cy="13.2" r="2.3" fill="#FFFDFD"/><circle cx="7.7" cy="13.2" r="2.3" fill="#FFFDFD"/><circle cx="6.2" cy="8.8" r="2.3" fill="#FFFDFD"/><circle cx="10" cy="10" r="2" fill="#F5C451"/>',
  },
  aniversario: {
    ring: '#D4A446',
    bg: '#FFF5F8',
    badgeBg: '#B83B67',
    badgeText: '#FFF8EC',
    title: 'Aniversario 5 de Mayo',
    // Mini celebration crown + sparkle
    glyphSvg:
      '<path d="M4 14.5L5.2 7l4.8 3.6L14.8 7 16 14.5H4z" fill="#F7D277"/><circle cx="5.2" cy="6.2" r="1.1" fill="#FFFDF8"/><circle cx="10" cy="5.5" r="1.2" fill="#FFFDF8"/><circle cx="14.8" cy="6.2" r="1.1" fill="#FFFDF8"/>',
  },
  madres: {
    ring: '#C59B5F',
    bg: '#FCF5F9',
    badgeBg: '#9C456A',
    badgeText: '#FFFDFB',
    title: 'Día de la Madre',
    glyphSvg:
      '<path d="M10 15.8l-.9-.8C5.5 11.8 3.6 10 3.6 7.7c0-1.7 1.3-3 3-3 1 0 2 .5 3.4 1.6 1.4-1.1 2.4-1.6 3.4-1.6 1.7 0 3 1.3 3 3 0 2.3-1.9 4.1-5.5 7.3l-.9.8z" fill="#F7D277"/>',
  },
  verano: {
    ring: '#D49B43',
    bg: '#FDF7EE',
    badgeBg: '#C45D44',
    badgeText: '#FFF8E8',
    title: 'Verano',
    glyphSvg:
      '<circle cx="10" cy="10" r="3.8" fill="#F7D277"/><path d="M10 3.2v2M10 14.8v2M3.2 10h2M14.8 10h2M5.2 5.2l1.4 1.4M13.4 13.4l1.4 1.4M14.8 5.2l-1.4 1.4M6.6 13.4l-1.4 1.4" stroke="#FFFDF8" stroke-width="1.5" stroke-linecap="round"/>',
  },
  novia: {
    ring: '#C74375',
    bg: '#FFF5F8',
    badgeBg: '#C74375',
    badgeText: '#FFFFFF',
    title: 'Día de la Novia',
    // Mini coquette bow
    glyphSvg:
      '<path d="M4.2 7c2.4 0 4.5 1.8 5.8 3-1.3 1.2-3.4 3-5.8 3-1 0-1.5-1.3-1.5-3s.5-3 1.5-3zm11.6 0c-2.4 0-4.5 1.8-5.8 3 1.3 1.2 3.4 3 5.8 3 1 0 1.5-1.3 1.5-3s-.5-3-1.5-3z" fill="#FFE6EE"/><circle cx="10" cy="10" r="1.7" fill="#FFFFFF"/>',
  },
  nino: {
    ring: '#2B6CB0',
    bg: '#F2F8FD',
    badgeBg: '#D84D6B',
    badgeText: '#FFFFFF',
    title: 'Día del Niño',
    // Cheerful play star
    glyphSvg:
      '<path d="M10 3.5l2 4.1 4.5.7-3.2 3.2.8 4.5-4.1-2.1-4.1 2.1.8-4.5-3.2-3.2 4.5-.7 2-4.1z" fill="#FFD166"/>',
  },
  maestro: {
    ring: '#235948',
    bg: '#F4F8F5',
    badgeBg: '#8F3442',
    badgeText: '#FFF8EC',
    title: 'Día del Maestro',
    // Mini shiny apple
    glyphSvg:
      '<path d="M10 6.2c1.2-.8 2.8-.6 3.7.4 1.3 1.4 1.1 4.6-.3 6.8-.9 1.3-2 2-3.4 1.6-1.4.4-2.5-.3-3.4-1.6-1.4-2.2-1.6-5.4-.3-6.8.9-1 2.5-1.2 3.7-.4z" fill="#FFD5CE"/><path d="M10 5.8c0-1.3.9-2.4 2.2-2.6" stroke="#A7F3D0" stroke-width="1.6" stroke-linecap="round"/>',
  },
  novio: {
    ring: '#235789',
    bg: '#EFF6FC',
    badgeBg: '#235789',
    badgeText: '#FFFFFF',
    title: 'Día del Novio',
    // Blue flower / star blossom
    glyphSvg:
      '<circle cx="10" cy="6" r="2.2" fill="#93C5FD"/><circle cx="13.8" cy="8.8" r="2.2" fill="#93C5FD"/><circle cx="12.3" cy="13.2" r="2.2" fill="#93C5FD"/><circle cx="7.7" cy="13.2" r="2.2" fill="#93C5FD"/><circle cx="6.2" cy="8.8" r="2.2" fill="#93C5FD"/><circle cx="10" cy="10" r="1.9" fill="#FFFFFF"/>',
  },
  otono: {
    ring: '#B87A3D',
    bg: '#FBF6F0',
    badgeBg: '#9A4C46',
    badgeText: '#FFF7EE',
    title: 'Otoño',
    glyphSvg:
      '<path d="M14.5 5.2c-4.2.3-7.4 2.3-8.6 5.4-.5 1.3-.5 2.7-.1 4l-1.3 1.3 1 .9 1.3-1.3c1.3.4 2.7.4 4-.1 3.1-1.2 5.1-4.4 5.4-8.6z" fill="#F5C471"/>',
  },
};

function buildSeasonalSvgIconDataUrl(season: ResolvedSeason): string {
  const v = SEASONAL_ICON_VISUALS[season] || SEASONAL_ICON_VISUALS.clasico;
  const badgeBlock = v.glyphSvg
    ? `<circle cx="48" cy="16" r="12" fill="${v.badgeBg}" stroke="#FFFFFF" stroke-width="2.2"/>
       <g transform="translate(38, 6)">${v.glyphSvg}</g>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${v.bg}"/>
        <stop offset="100%" stop-color="#FFFFFF"/>
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#g)" stroke="${v.ring}" stroke-width="3.5"/>
    <text x="32" y="40" text-anchor="middle" font-family="Georgia, serif" font-size="23" font-weight="700" fill="${v.ring}">NG</text>
    ${badgeBlock}
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Updates the browser tab favicon & touch-icon to align with the active calendar holiday
 * (merging the crisp official logo when available with a holiday crest badge).
 */
export function applySeasonalAppIcon(season: ResolvedSeason, logoSrc?: string): void {
  if (typeof document === 'undefined') return;

  const visual = SEASONAL_ICON_VISUALS[season] || SEASONAL_ICON_VISUALS.clasico;
  const fallbackSvgUrl = buildSeasonalSvgIconDataUrl(season);

  const setFaviconHref = (href: string, type = 'image/svg+xml') => {
    let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!iconLink) {
      iconLink = document.createElement('link');
      iconLink.rel = 'icon';
      document.head.appendChild(iconLink);
    }
    iconLink.type = type;
    iconLink.href = href;

    if (type === 'image/png') {
      const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
      if (appleLink) {
        appleLink.href = href;
      }
    }
  };

  // Classic uses the original static PNG unless custom logo is configured
  if (season === 'clasico' && !logoSrc) {
    setFaviconHref('/pwa-192x192.png', 'image/png');
    const appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleLink) appleLink.href = '/apple-touch-icon.png';
    return;
  }

  // Immediate SVG favicon update so the tab icon changes instantaneously
  setFaviconHref(fallbackSvgUrl, 'image/svg+xml');

  // Also composite the official store logo inside a crisp holiday badge canvas when available
  const imgUrl = logoSrc || '/pwa-192x192.png';
  if (typeof HTMLCanvasElement === 'undefined') return;

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Background rounded badge
        ctx.fillStyle = visual.bg;
        ctx.beginPath();
        ctx.roundRect(4, 4, size - 8, size - 8, 32);
        ctx.fill();

        // Circular clipped logo
        ctx.save();
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.39, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(img, size * 0.11, size * 0.11, size * 0.78, size * 0.78);
        ctx.restore();

        // Holiday accent ring
        ctx.strokeStyle = visual.ring;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
        ctx.stroke();

        // Top-right seasonal crest badge rendered from inline SVG
        if (visual.glyphSvg) {
          const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="10.5" fill="${visual.badgeBg}" stroke="#FFFFFF" stroke-width="2"/>
            <g transform="translate(2, 2)">${visual.glyphSvg}</g>
          </svg>`;
          const badgeImg = new Image();
          badgeImg.onload = () => {
            ctx.drawImage(badgeImg, size - 52, 4, 48, 48);
            try {
              const pngUrl = canvas.toDataURL('image/png');
              setFaviconHref(pngUrl, 'image/png');
            } catch {
              // Keep SVG favicon fallback
            }
          };
          badgeImg.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(badgeSvg)}`;
        } else {
          const pngUrl = canvas.toDataURL('image/png');
          setFaviconHref(pngUrl, 'image/png');
        }
      } catch {
        // Keep SVG favicon fallback
      }
    };
    img.src = imgUrl;
  } catch {
    // Keep SVG favicon fallback
  }
}
