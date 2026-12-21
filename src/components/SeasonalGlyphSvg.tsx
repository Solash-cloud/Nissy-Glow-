import React from 'react';
import type {ResolvedSeason} from '../types';

interface SeasonalGlyphSvgProps {
  season: ResolvedSeason;
  className?: string;
}

export const SeasonalGlyphSvg: React.FC<SeasonalGlyphSvgProps> = ({
  season,
  className = 'w-[78%] h-[78%]',
}) => {
  switch (season) {
    case 'navidad':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path d="M5 14c1.5-6 8.5-7 11-1.5L5 14z" fill="#C92A3E" />
          <rect x="4" y="13" width="12" height="3" rx="1.5" fill="#FFFFFF" />
          <circle cx="16.5" cy="11.5" r="2" fill="#FFFFFF" />
        </svg>
      );
    case 'san_valentin':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M10 16.2l-1-.9C5.1 11.8 3 9.9 3 7.3 3 5.4 4.5 4 6.4 4c1.1 0 2.2.5 3.6 1.7C11.4 4.5 12.5 4 13.6 4 15.5 4 17 5.4 17 7.3c0 2.6-2.1 4.5-6 8l-1 .9z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'padre':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M4 6.5l5 3.5-5 3.5V6.5zm12 0l-5 3.5 5 3.5V6.5z"
            fill="#F5D08A"
          />
          <circle cx="10" cy="10" r="1.9" fill="#FFFFFF" />
        </svg>
      );
    case 'primavera':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <circle cx="10" cy="6" r="2.3" fill="#FFFDFD" />
          <circle cx="13.8" cy="8.8" r="2.3" fill="#FFFDFD" />
          <circle cx="12.3" cy="13.2" r="2.3" fill="#FFFDFD" />
          <circle cx="7.7" cy="13.2" r="2.3" fill="#FFFDFD" />
          <circle cx="6.2" cy="8.8" r="2.3" fill="#FFFDFD" />
          <circle cx="10" cy="10" r="2" fill="#F5C451" />
        </svg>
      );
    case 'aniversario':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path d="M4 14.5L5.2 7l4.8 3.6L14.8 7 16 14.5H4z" fill="#F7D277" />
          <circle cx="5.2" cy="6.2" r="1.1" fill="#FFFDF8" />
          <circle cx="10" cy="5.5" r="1.2" fill="#FFFDF8" />
          <circle cx="14.8" cy="6.2" r="1.1" fill="#FFFDF8" />
        </svg>
      );
    case 'madres':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M10 15.8l-.9-.8C5.5 11.8 3.6 10 3.6 7.7c0-1.7 1.3-3 3-3 1 0 2 .5 3.4 1.6 1.4-1.1 2.4-1.6 3.4-1.6 1.7 0 3 1.3 3 3 0 2.3-1.9 4.1-5.5 7.3l-.9.8z"
            fill="#F7D277"
          />
        </svg>
      );
    case 'verano':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <circle cx="10" cy="10" r="3.8" fill="#F7D277" />
          <path
            d="M10 3.2v2M10 14.8v2M3.2 10h2M14.8 10h2M5.2 5.2l1.4 1.4M13.4 13.4l1.4 1.4M14.8 5.2l-1.4 1.4M6.6 13.4l-1.4 1.4"
            stroke="#FFFDF8"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'novia':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M4.2 7c2.4 0 4.5 1.8 5.8 3-1.3 1.2-3.4 3-5.8 3-1 0-1.5-1.3-1.5-3s.5-3 1.5-3zm11.6 0c-2.4 0-4.5 1.8-5.8 3 1.3 1.2 3.4 3 5.8 3 1 0 1.5-1.3 1.5-3s-.5-3-1.5-3z"
            fill="#FFE6EE"
          />
          <circle cx="10" cy="10" r="1.7" fill="#FFFFFF" />
        </svg>
      );
    case 'nino':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M10 3.5l2 4.1 4.5.7-3.2 3.2.8 4.5-4.1-2.1-4.1 2.1.8-4.5-3.2-3.2 4.5-.7 2-4.1z"
            fill="#FFD166"
          />
        </svg>
      );
    case 'maestro':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M10 6.2c1.2-.8 2.8-.6 3.7.4 1.3 1.4 1.1 4.6-.3 6.8-.9 1.3-2 2-3.4 1.6-1.4.4-2.5-.3-3.4-1.6-1.4-2.2-1.6-5.4-.3-6.8.9-1 2.5-1.2 3.7-.4z"
            fill="#FFD5CE"
          />
          <path
            d="M10 5.8c0-1.3.9-2.4 2.2-2.6"
            stroke="#A7F3D0"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'novio':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <circle cx="10" cy="6" r="2.2" fill="#93C5FD" />
          <circle cx="13.8" cy="8.8" r="2.2" fill="#93C5FD" />
          <circle cx="12.3" cy="13.2" r="2.2" fill="#93C5FD" />
          <circle cx="7.7" cy="13.2" r="2.2" fill="#93C5FD" />
          <circle cx="6.2" cy="8.8" r="2.2" fill="#93C5FD" />
          <circle cx="10" cy="10" r="1.9" fill="#FFFFFF" />
        </svg>
      );
    case 'otono':
      return (
        <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
          <path
            d="M14.5 5.2c-4.2.3-7.4 2.3-8.6 5.4-.5 1.3-.5 2.7-.1 4l-1.3 1.3 1 .9 1.3-1.3c1.3.4 2.7.4 4-.1 3.1-1.2 5.1-4.4 5.4-8.6z"
            fill="#F5C471"
          />
        </svg>
      );
    default:
      return null;
  }
};
