import React, {useState} from 'react';
import type {ResolvedSeason} from '../types';
import {getSeasonalThemeMeta} from '../lib/seasonalTheme';

interface ParticleSpec {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  drift: string;
  variant?: 'glyph' | 'dot' | 'rect' | 'diamond' | 'supply' | 'balloon';
  paletteIdx: number;
}

const PARTICLES: ParticleSpec[] = [
  {id: 1, left: '6%', size: 11, duration: '15s', delay: '-2s', opacity: 0.68, drift: '14px', variant: 'glyph', paletteIdx: 0},
  {id: 2, left: '16%', size: 9, duration: '17s', delay: '-7s', opacity: 0.64, drift: '-12px', variant: 'rect', paletteIdx: 1},
  {id: 3, left: '28%', size: 12, duration: '16s', delay: '-11s', opacity: 0.68, drift: '-14px', variant: 'balloon', paletteIdx: 2},
  {id: 4, left: '41%', size: 10, duration: '18s', delay: '-4s', opacity: 0.64, drift: '12px', variant: 'supply', paletteIdx: 3},
  {id: 5, left: '55%', size: 11, duration: '16.5s', delay: '-8s', opacity: 0.66, drift: '-12px', variant: 'glyph', paletteIdx: 0},
  {id: 6, left: '68%', size: 10, duration: '17.5s', delay: '-12s', opacity: 0.68, drift: '14px', variant: 'diamond', paletteIdx: 1},
  {id: 7, left: '80%', size: 11, duration: '15.5s', delay: '-5s', opacity: 0.66, drift: '-13px', variant: 'balloon', paletteIdx: 2},
  {id: 8, left: '92%', size: 9, duration: '17.2s', delay: '-9s', opacity: 0.64, drift: '11px', variant: 'rect', paletteIdx: 3},
];

const SnowflakeGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M12 2v20M4.93 7l14.14 10M19.07 7L4.93 17" />
    <path d="M10 4l2 2 2-2M10 20l2-2 2 2" />
  </svg>
);

const PetalGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor">
    <path d="M10 2c3.8 2.8 5.5 6.3 4.6 9.8-.7 2.8-3.2 4.9-4.6 6.2-1.4-1.3-3.9-3.4-4.6-6.2C4.5 8.3 6.2 4.8 10 2z" />
  </svg>
);

const HeartGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor">
    <path d="M10 17.2l-1.2-1.1C4.4 12.1 2 9.9 2 6.9 2 4.6 3.8 2.8 6.1 2.8c1.4 0 2.8.7 3.9 1.9 1.1-1.2 2.5-1.9 3.9-1.9 2.3 0 4.1 1.8 4.1 4.1 0 3-2.4 5.2-6.8 9.2L10 17.2z" />
  </svg>
);

const LeafGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 4c-6.5.5-11.5 3.6-13.6 8.4-.9 2-.9 4.2-.2 6.2l-1.9 1.9 1.4 1.4 1.9-1.9c2 .7 4.2.7 6.2-.2C17.6 17.7 19.6 11.7 19 4z" />
  </svg>
);

const SunSparkGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor">
    <path d="M10 1.5l1.9 6.6L18.5 10l-6.6 1.9L10 18.5l-1.9-6.6L1.5 10l6.6-1.9L10 1.5z" />
  </svg>
);

const StarGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor">
    <path d="M10 2l2.3 4.8 5.3.7-3.8 3.7.9 5.3L10 14l-4.7 2.5.9-5.3L2.4 7.5l5.3-.7L10 2z" />
  </svg>
);

const BalloonGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size + 2} height={size + 4} viewBox="0 0 20 24" fill="none">
    <ellipse cx="10" cy="8.5" rx="5.5" ry="7" fill="currentColor" />
    <ellipse cx="8" cy="6.2" rx="1.3" ry="2.2" fill="#FFFFFF" fillOpacity="0.45" />
    <polygon points="8.5,15.5 11.5,15.5 10,17.2" fill="currentColor" />
    <path d="M10 17.2q-1.5 2.5.5 4.8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const PencilGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size + 2} height={size + 2} viewBox="0 0 22 22" fill="none">
    <polygon points="4,18 6,12.5 15.5,3 19,6.5 9.5,16" fill="currentColor" fillOpacity="0.88" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
    <line x1="13.5" y1="5" x2="17" y2="8.5" stroke="#FFFFFF" strokeWidth="1.3" />
    <polygon points="4,18 5.6,15 7,16.4" fill="#2D2226" />
  </svg>
);

const CrayonGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size + 2} height={size + 2} viewBox="0 0 22 22" fill="none">
    <path d="M4 18l2-5L15.5 3.5l3 3L9 16l-5 2z" fill="currentColor" />
    <line x1="13" y1="6" x2="16" y2="9" stroke="#FFFFFF" strokeWidth="1.4" />
    <line x1="8" y1="11" x2="11" y2="14" stroke="#FFFFFF" strokeWidth="1.4" />
  </svg>
);

const ConfettiSerpentineGlyph: React.FC<{size: number}> = ({size}) => (
  <svg width={size + 2} height={size + 2} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M5 4c4 2 2 6 6 8s2 4 4 5" />
  </svg>
);

const FireworkBurstGlyph: React.FC<{size: number; color?: string}> = ({
  size,
  color = 'currentColor',
}) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
    <g stroke={color} strokeWidth="2" strokeLinecap="round">
      <line x1="18" y1="3" x2="18" y2="10" />
      <line x1="18" y1="26" x2="18" y2="33" />
      <line x1="3" y1="18" x2="10" y2="18" />
      <line x1="26" y1="18" x2="33" y2="18" />
      <line x1="7.4" y1="7.4" x2="12.4" y2="12.4" />
      <line x1="23.6" y1="23.6" x2="28.6" y2="28.6" />
      <line x1="28.6" y1="7.4" x2="23.6" y2="12.4" />
      <line x1="12.4" y1="23.6" x2="7.4" y2="28.6" />
    </g>
    <circle cx="18" cy="18" r="2.6" fill={color} />
    <circle cx="18" cy="2" r="1.4" fill="#FFF3C4" />
    <circle cx="34" cy="18" r="1.4" fill="#FFF3C4" />
    <circle cx="2" cy="18" r="1.4" fill="#FFF3C4" />
  </svg>
);

interface BackdropConfig {
  wash1: string;
  wash2: string;
  wash3: string;
  opacity: number;
  patternId: string;
  renderTile: () => React.ReactNode;
}

function getBackdropConfig(season: ResolvedSeason): BackdropConfig | null {
  switch (season) {
    case 'navidad':
      return {
        wash1: 'rgba(244,192,209,0.22)',
        wash2: 'rgba(212,175,122,0.16)',
        wash3: 'rgba(184,90,116,0.10)',
        opacity: 0.14,
        patternId: 'ng-bg-navidad',
        renderTile: () => null,
      };

    case 'aniversario':
      return {
        wash1: 'rgba(212,164,70,0.20)',
        wash2: 'rgba(184,59,103,0.14)',
        wash3: 'rgba(244,174,198,0.18)',
        opacity: 0.22,
        patternId: 'ng-bg-aniversario',
        renderTile: () => (
          <>
            {/* Birthday Cake Outline */}
            <g stroke="#B83B67" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" transform="translate(22, 20)">
              <rect x="4" y="16" width="24" height="12" rx="2" />
              <rect x="8" y="9" width="16" height="7" rx="1.5" />
              <line x1="16" y1="3" x2="16" y2="9" stroke="#D4A446" />
              <circle cx="16" cy="2" r="1.5" fill="#D4A446" stroke="none" />
            </g>
            {/* Festive Balloons */}
            <g stroke="#D4A446" strokeWidth="1.2" fill="none" transform="translate(114, 18)">
              <ellipse cx="10" cy="12" rx="7" ry="9" />
              <ellipse cx="22" cy="15" rx="6" ry="8" stroke="#B83B67" />
              <path d="M10 21q-2 6 1 11M22 23q2 5 -1 10" />
            </g>
            {/* Party Hat (Gorrito de Cumpleaños) + Mini Gift */}
            <g stroke="#B83B67" strokeWidth="1.2" fill="none" strokeLinejoin="round" transform="translate(26, 110)">
              <polygon points="12,3 3,24 21,24" />
              <circle cx="12" cy="2" r="2" fill="#D4A446" stroke="none" />
              <line x1="7" y1="14" x2="17" y2="14" stroke="#D4A446" />
            </g>
            {/* Stage Garland / Bunting Flags */}
            <g stroke="#B83B67" strokeWidth="1.2" fill="none" transform="translate(112, 114)">
              <path d="M0 4h36" stroke="#D4A446" />
              <polygon points="4,4 9,14 14,4" />
              <polygon points="15,4 20,14 25,4" stroke="#D4A446" />
              <polygon points="26,4 31,14 36,4" />
            </g>
            {/* Confetti & Serpentines */}
            <rect x="82" y="68" width="6" height="3" rx="1" transform="rotate(24 85 69)" fill="#B83B67" />
            <rect x="94" y="144" width="6" height="3" rx="1" transform="rotate(-18 97 145)" fill="#D4A446" />
            <path d="M72 24c4 3 1 7 5 10" stroke="#D4A446" strokeWidth="1.3" fill="none" strokeLinecap="round" />
            <circle cx="160" cy="84" r="2" fill="#B83B67" />
          </>
        ),
      };

    case 'san_valentin':
    case 'novia':
      return {
        wash1: 'rgba(229,152,178,0.20)',
        wash2: 'rgba(176,48,82,0.13)',
        wash3: 'rgba(216,169,133,0.16)',
        opacity: 0.2,
        patternId: `ng-bg-${season}`,
        renderTile: () => (
          <>
            <path d="M40 50l-2-1.8C31 41.8 27 38.2 27 33.4c0-3.8 3-6.8 6.8-6.8 2.2 0 4.4 1.1 6.2 3 1.8-1.9 4-3 6.2-3 3.8 0 6.8 3 6.8 6.8 0 4.8-4 8.4-11 14.8L40 50z" fill="none" stroke="#C74375" strokeWidth="1.3" />
            <g stroke="#B03052" strokeWidth="1.2" fill="none" transform="translate(114, 26)">
              <path d="M6 12c4-5 10-5 14 0-4 5-10 5-14 0z" />
              <path d="M20 12c4-5 10-5 14 0-4 5-10 5-14 0z" />
              <circle cx="20" cy="12" r="2.2" fill="#D8A985" stroke="none" />
              <path d="M18 14l-4 9M22 14l4 9" />
            </g>
            <g stroke="#D8A985" strokeWidth="1.2" fill="none" transform="translate(30, 114)">
              <rect x="2" y="4" width="24" height="16" rx="2" />
              <path d="M2 5l12 9 12-9" />
            </g>
            <path d="M132 120l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2 2-5.5z" fill="none" stroke="#C74375" strokeWidth="1.2" />
            <circle cx="88" cy="80" r="1.8" fill="#C74375" />
            <circle cx="155" cy="95" r="1.6" fill="#D8A985" />
          </>
        ),
      };

    case 'padre':
      return {
        wash1: 'rgba(36,70,110,0.15)',
        wash2: 'rgba(197,155,95,0.16)',
        wash3: 'rgba(27,39,56,0.11)',
        opacity: 0.2,
        patternId: 'ng-bg-padre',
        renderTile: () => (
          <>
            <g stroke="#24466E" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(32, 24)">
              <polygon points="10,2 16,2 15,7 11,7" />
              <polygon points="11,7 15,7 18,24 13,30 8,24" />
            </g>
            <g stroke="#C59B5F" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(114, 30)">
              <polygon points="2,4 13,11 2,18" />
              <polygon points="28,4 17,11 28,18" />
              <circle cx="15" cy="11" r="2.6" />
            </g>
            <g stroke="#24466E" strokeWidth="1.2" fill="none" transform="translate(30, 114)">
              <path d="M6 4h14v7a7 7 0 0 1-14 0V4z" />
              <path d="M6 6H3a3 3 0 0 0 3 5M20 6h3a3 3 0 0 1-3 5M13 18v5M8 23h10" />
            </g>
            <path d="M118 134l3-11 7 5 6-7 6 7 7-5 3 11H118z" fill="none" stroke="#C59B5F" strokeWidth="1.2" strokeLinejoin="round" />
            <circle cx="88" cy="76" r="1.7" fill="#C59B5F" />
            <circle cx="160" cy="88" r="1.6" fill="#24466E" />
          </>
        ),
      };

    case 'primavera':
    case 'madres':
      return {
        wash1: 'rgba(194,89,112,0.16)',
        wash2: 'rgba(74,124,100,0.13)',
        wash3: 'rgba(197,155,95,0.15)',
        opacity: 0.19,
        patternId: `ng-bg-${season}`,
        renderTile: () => (
          <>
            <g stroke="#C25970" strokeWidth="1.2" fill="none" transform="translate(26, 26)">
              <circle cx="14" cy="7" r="4.5" />
              <circle cx="21" cy="12" r="4.5" />
              <circle cx="18" cy="20" r="4.5" />
              <circle cx="10" cy="20" r="4.5" />
              <circle cx="7" cy="12" r="4.5" />
              <circle cx="14" cy="14" r="3.2" fill="#C59B5F" stroke="none" />
            </g>
            <g stroke="#4A7C64" strokeWidth="1.2" fill="none" transform="translate(116, 28)">
              <path d="M14 14C8 4 2 8 6 16c-3 4 2 9 8 4 6 5 11 0 8-4 4-8-2-12-8-2z" />
              <line x1="14" y1="8" x2="14" y2="23" />
            </g>
            <g stroke="#4A7C64" strokeWidth="1.2" fill="none" transform="translate(30, 114)">
              <path d="M4 22C10 14 18 10 26 4" />
              <path d="M11 15c-4-4-2-9 3-8M17 11c4 4 9 2 8-3" />
            </g>
            <path d="M132 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="none" stroke="#C59B5F" strokeWidth="1.15" />
            <circle cx="88" cy="78" r="1.6" fill="#C25970" />
          </>
        ),
      };

    case 'verano':
      return {
        wash1: 'rgba(212,155,67,0.18)',
        wash2: 'rgba(196,93,68,0.13)',
        wash3: 'rgba(47,79,79,0.09)',
        opacity: 0.19,
        patternId: 'ng-bg-verano',
        renderTile: () => (
          <>
            <g stroke="#D49B43" strokeWidth="1.25" fill="none" transform="translate(26, 26)">
              <circle cx="14" cy="14" r="6" />
              <path d="M14 2v3M14 23v3M2 14h3M23 14h3M5.5 5.5l2.2 2.2M20.3 20.3l2.2 2.2M22.5 5.5l-2.2 2.2M7.7 20.3l-2.2 2.2" strokeLinecap="round" />
            </g>
            <g stroke="#C45D44" strokeWidth="1.2" fill="none" transform="translate(114, 30)">
              <path d="M2 14q6-6 12 0t12 0t12 0" strokeLinecap="round" />
              <path d="M2 22q6-6 12 0t12 0t12 0" strokeLinecap="round" strokeOpacity="0.65" />
            </g>
            <g stroke="#D49B43" strokeWidth="1.2" fill="none" transform="translate(30, 114)">
              <path d="M14 4c7 0 12 6 12 13H2C2 10 7 4 14 4z" />
              <path d="M14 4l-3 13M14 4l3 13" />
            </g>
            <circle cx="130" cy="130" r="2.2" fill="#D49B43" />
            <circle cx="84" cy="78" r="1.8" fill="#C45D44" />
          </>
        ),
      };

    case 'nino':
      return {
        wash1: 'rgba(216,77,107,0.16)',
        wash2: 'rgba(43,108,176,0.16)',
        wash3: 'rgba(233,168,37,0.18)',
        opacity: 0.22,
        patternId: 'ng-bg-nino',
        renderTile: () => (
          <>
            {/* School Desk (Pupitre) */}
            <g stroke="#2B6CB0" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(22, 22)">
              <rect x="2" y="10" width="26" height="4.5" rx="1" />
              <line x1="6" y1="14.5" x2="6" y2="27" />
              <line x1="24" y1="14.5" x2="24" y2="27" />
              {/* Cup of crayons on desk */}
              <rect x="17" y="4" width="6" height="6" rx="1" stroke="#D84D6B" />
              <line x1="19" y1="1" x2="19" y2="4" stroke="#E9A825" />
              <line x1="21.5" y1="1.5" x2="21.5" y2="4" stroke="#2B6CB0" />
            </g>
            {/* Birthday Balloons */}
            <g stroke="#D84D6B" strokeWidth="1.25" fill="none" transform="translate(114, 18)">
              <ellipse cx="11" cy="12" rx="7" ry="9" />
              <path d="M11 21q-3 6 1 11" />
              <ellipse cx="24" cy="14" rx="6" ry="8" stroke="#2B6CB0" />
              <path d="M24 22q2 5-1 10" stroke="#2B6CB0" />
            </g>
            {/* School Supplies: Pencil & Ruler */}
            <g stroke="#E9A825" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(24, 112)">
              <polygon points="3,22 7,11 20,2 24,6 11,19" />
              <line x1="17" y1="5" x2="21" y2="9" />
              <rect x="2" y="2" width="12" height="5" rx="0.8" stroke="#4DAE8F" transform="rotate(-12 8 4)" />
            </g>
            {/* Stage Bunting Flags & Confetti */}
            <g stroke="#D84D6B" strokeWidth="1.2" fill="none" transform="translate(110, 114)">
              <path d="M0 4h36" stroke="#2B6CB0" />
              <polygon points="4,4 9,14 14,4" />
              <polygon points="15,4 20,14 25,4" stroke="#E9A825" />
              <polygon points="26,4 31,14 36,4" stroke="#2B6CB0" />
            </g>
            <circle cx="88" cy="76" r="2.2" fill="#E9A825" />
            <rect x="84" y="144" width="6" height="3" rx="1" fill="#D84D6B" transform="rotate(20 87 145)" />
            <rect x="148" y="84" width="6" height="3" rx="1" fill="#2B6CB0" transform="rotate(-16 151 85)" />
          </>
        ),
      };

    case 'maestro':
      return {
        wash1: 'rgba(143,52,66,0.14)',
        wash2: 'rgba(35,89,72,0.16)',
        wash3: 'rgba(201,154,73,0.16)',
        opacity: 0.21,
        patternId: 'ng-bg-maestro',
        renderTile: () => (
          <>
            {/* Chalkboard (Pizarra Escolar) */}
            <g stroke="#235948" strokeWidth="1.3" fill="none" strokeLinejoin="round" transform="translate(22, 22)">
              <rect x="2" y="2" width="30" height="20" rx="2" />
              <line x1="0" y1="22" x2="34" y2="22" stroke="#C99A49" strokeWidth="1.6" />
              <path d="M7 9h10M7 14h16" strokeOpacity="0.65" strokeLinecap="round" />
            </g>
            {/* School Desk + Open Book */}
            <g stroke="#8F3442" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(110, 24)">
              <path d="M2 6c5-2 10 0 13 3 3-3 8-5 13-3v15c-5-2-10 0-13 3-3-3-8-5-13-3V6z" />
              <line x1="15" y1="9" x2="15" y2="24" />
            </g>
            {/* Ruler Triangle & Pencil */}
            <g stroke="#C99A49" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(24, 112)">
              <polygon points="4,22 8,10 22,2 26,6 12,18" />
              <polygon points="18,24 32,24 32,10" stroke="#235948" />
            </g>
            {/* Apple on Desk */}
            <g stroke="#8F3442" strokeWidth="1.25" fill="none" transform="translate(118, 114)">
              <path d="M12 7c2-2 5-1.5 6.5 1 2 3 1.5 9-1.5 12-1.8 2-3.5 2.5-5 1.7-1.5.8-3.2.3-5-1.7-3-3-3.5-9-1.5-12 1.5-2.5 4.5-3 6.5-1z" />
              <path d="M12 6c0-2.5 2-4.5 4.5-4.5" stroke="#235948" />
            </g>
            <circle cx="88" cy="76" r="1.8" fill="#C99A49" />
          </>
        ),
      };

    case 'novio':
      return {
        wash1: 'rgba(116,168,216,0.20)',
        wash2: 'rgba(35,87,137,0.14)',
        wash3: 'rgba(200,168,107,0.14)',
        opacity: 0.2,
        patternId: 'ng-bg-novio',
        renderTile: () => (
          <>
            <g stroke="#235789" strokeWidth="1.25" fill="none" transform="translate(26, 24)">
              <circle cx="14" cy="7" r="4.5" />
              <circle cx="21" cy="12" r="4.5" />
              <circle cx="18" cy="20" r="4.5" />
              <circle cx="10" cy="20" r="4.5" />
              <circle cx="7" cy="12" r="4.5" />
              <circle cx="14" cy="14" r="3" fill="#74A8D8" stroke="none" />
            </g>
            <g stroke="#235789" strokeWidth="1.2" fill="none" transform="translate(116, 26)">
              <rect x="2" y="8" width="22" height="16" rx="2" />
              <line x1="13" y1="8" x2="13" y2="24" />
              <line x1="2" y1="15" x2="24" y2="15" />
              <path d="M13 8c-3-4-7-2-5 0M13 8c3-4 7-2 5 0" stroke="#C8A86B" />
            </g>
            <path d="M40 138l-1.8-1.6C31.5 130.5 28 127.4 28 123c0-3.4 2.7-6 6-6 2 0 3.9 1 5.5 2.7 1.6-1.7 3.5-2.7 5.5-2.7 3.3 0 6 2.6 6 6 0 4.4-3.5 7.5-10.2 13.4L40 138z" fill="none" stroke="#74A8D8" strokeWidth="1.3" />
            <path d="M132 120l2.2 5.8 5.8 2.2-5.8 2.2-2.2 5.8-2.2-5.8-5.8-2.2 5.8-2.2 2.2-5.8z" fill="none" stroke="#C8A86B" strokeWidth="1.2" />
            <circle cx="88" cy="78" r="1.8" fill="#235789" />
          </>
        ),
      };

    case 'otono':
      return {
        wash1: 'rgba(184,122,61,0.18)',
        wash2: 'rgba(154,76,70,0.13)',
        wash3: 'rgba(207,152,96,0.15)',
        opacity: 0.19,
        patternId: 'ng-bg-otono',
        renderTile: () => (
          <>
            <g stroke="#B87A3D" strokeWidth="1.25" fill="none" strokeLinejoin="round" transform="translate(26, 26)">
              <path d="M14 2l3 7 8-2-4 7 6 5-8 1 1 7-6-3-6 3 1-7-8-1 6-5-4-7 8 2 3-7z" />
              <line x1="14" y1="8" x2="14" y2="29" />
            </g>
            <g stroke="#9A4C46" strokeWidth="1.2" fill="none" transform="translate(118, 28)">
              <path d="M4 12h16v3a8 8 0 0 1-16 0v-3z" />
              <path d="M2 12c0-4 4-6 10-6s10 2 10 6H2z" />
              <line x1="12" y1="2" x2="12" y2="6" />
            </g>
            <g stroke="#B87A3D" strokeWidth="1.2" fill="none" transform="translate(30, 114)">
              <path d="M4 10h16v8a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-8z" />
              <path d="M20 12h3a2.5 2.5 0 0 1 0 5h-3" />
              <path d="M9 4q2 2 0 4M15 4q2 2 0 4" strokeLinecap="round" />
            </g>
            <circle cx="132" cy="128" r="2" fill="#B87A3D" />
          </>
        ),
      };

    default:
      return null;
  }
}

/**
 * Delicate translucent "ghost" background pattern tailored to EVERY calendar celebration,
 * featuring school desks/supplies, birthday balloons/cake/confetti, flowers, hearts, or winter motifs.
 */
export const SeasonalBackdropPattern: React.FC<{season: ResolvedSeason}> = React.memo(({season}) => {
  const cfg = getBackdropConfig(season);
  if (!cfg) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
    >
      <div
        className="absolute -top-28 -left-24 w-96 h-96 rounded-full"
        style={{background: `radial-gradient(circle, ${cfg.wash1} 0%, transparent 72%)`}}
      />
      <div
        className="absolute top-1/3 -right-24 w-96 h-96 rounded-full"
        style={{background: `radial-gradient(circle, ${cfg.wash2} 0%, transparent 72%)`}}
      />
      <div
        className="absolute -bottom-24 left-1/4 w-[28rem] h-72 rounded-full"
        style={{background: `radial-gradient(circle, ${cfg.wash3} 0%, transparent 72%)`}}
      />
    </div>
  );
});

const CONFETTI_PALETTES: Record<string, [string, string, string, string]> = {
  confetti_party: ['#D84D6B', '#D4A446', '#2B6CB0', '#58B19F'],
  confetti_school: ['#8F3442', '#235948', '#C99A49', '#E07A5F'],
  confetti_royal: ['#24466E', '#C59B5F', '#4A6FA5', '#8DA9C4'],
  petals_blue: ['#235789', '#74A8D8', '#C8A86B', '#4E82B4'],
};

/**
 * Animated seasonal falling particles — school supplies, balloons, confetti & serpentines on
 * Día del Niño / Día del Maestro / Aniversario / Día del Padre, snowflakes on Navidad,
 * petals/hearts on floral & romantic holidays, sun sparks on Verano, and leaves on Otoño.
 */
export const SeasonalAtmosphere: React.FC<{season: ResolvedSeason}> = React.memo(({season}) => {
  const meta = getSeasonalThemeMeta(season);
  const kind = meta.atmosphereKind;
  if (kind === 'none') return null;

  const isConfetti =
    kind === 'confetti_party' ||
    kind === 'confetti_school' ||
    kind === 'confetti_royal' ||
    kind === 'petals_blue';
  const palette = CONFETTI_PALETTES[kind];

  const singleColorClass =
    season === 'navidad'
      ? 'text-[#C99D52]/80'
      : season === 'san_valentin'
      ? 'text-[#D66A86]'
      : season === 'novia'
      ? 'text-[#D85A8B]'
      : season === 'primavera' || season === 'madres'
      ? 'text-[#D68499]'
      : season === 'verano'
      ? 'text-[#D49B43]'
      : 'text-[#B87A3D]';

  return (
    <div
      aria-hidden="true"
      className="ng-seasonal-atmosphere fixed inset-0 pointer-events-none z-20 overflow-hidden select-none"
      style={{contain: 'strict'}}
    >
      {/* Subtle corner accents for celebratory seasons */}
      {(season === 'aniversario' || season === 'nino') && (
        <>
          <span className="ng-firework-burst hidden sm:inline-block absolute top-24 left-[5%] opacity-45" style={{animationDelay: '0.2s'}}>
            <FireworkBurstGlyph
              size={24}
              color={season === 'aniversario' ? '#D4A446' : '#2B6CB0'}
            />
          </span>
          <span className="ng-firework-burst hidden sm:inline-block absolute top-32 right-[6%] opacity-45" style={{animationDelay: '1.0s'}}>
            <FireworkBurstGlyph
              size={24}
              color={season === 'aniversario' ? '#B83B67' : '#D84D6B'}
            />
          </span>
        </>
      )}

      {PARTICLES.map((p, idx) => {
        const confettiColor = palette ? palette[p.paletteIdx % palette.length] : undefined;
        return (
          <span
            key={p.id}
            className={`ng-seasonal-particle absolute -top-8 ${idx % 2 === 1 ? 'hidden sm:block' : 'block'} ${confettiColor ? '' : singleColorClass}`}
            style={
              {
                left: p.left,
                color: confettiColor,
                opacity: season === 'navidad' ? Math.round(p.opacity * 65) / 100 : p.opacity,
                animationDuration: p.duration,
                animationDelay: p.delay,
                '--ng-drift': p.drift,
              } as React.CSSProperties
            }
          >
            {isConfetti ? (
              p.variant === 'rect' ? (
                <span
                  className="block rounded-[2px]"
                  style={{
                    width: p.size + 1,
                    height: Math.max(5, Math.round(p.size * 0.55)),
                    backgroundColor: confettiColor,
                  }}
                />
              ) : p.variant === 'diamond' ? (
                <ConfettiSerpentineGlyph size={p.size} />
              ) : p.variant === 'balloon' && (season === 'nino' || season === 'aniversario') ? (
                <BalloonGlyph size={p.size} />
              ) : p.variant === 'supply' && season === 'nino' ? (
                <CrayonGlyph size={p.size} />
              ) : p.variant === 'supply' && season === 'maestro' ? (
                <PencilGlyph size={p.size} />
              ) : kind === 'confetti_school' ? (
                <PencilGlyph size={p.size} />
              ) : kind === 'petals_blue' ? (
                p.id % 2 === 0 ? (
                  <PetalGlyph size={p.size + 1} />
                ) : (
                  <HeartGlyph size={p.size} />
                )
              ) : (
                <StarGlyph size={p.size} />
              )
            ) : p.variant === 'rect' && season === 'navidad' ? (
              <span
                className="block rounded-full bg-white/85 border border-[#C99D52]/25"
                style={{width: p.size, height: p.size}}
              />
            ) : (
              <>
                {kind === 'snow' && <SnowflakeGlyph size={p.size + 2} />}
                {kind === 'hearts' && <HeartGlyph size={p.size} />}
                {kind === 'petals' && (season === 'novia' && p.id % 2 === 0 ? <HeartGlyph size={p.size} /> : <PetalGlyph size={p.size + 1} />)}
                {kind === 'sun' && <SunSparkGlyph size={p.size} />}
                {kind === 'leaves' && <LeafGlyph size={p.size + 2} />}
              </>
            )}
          </span>
        );
      })}
    </div>
  );
});

/**
 * Crisp 3px seasonal editorial top hairline for the header.
 */
export const SeasonalHeaderTrim: React.FC<{season: ResolvedSeason}> = React.memo(({season}) => {
  if (season === 'clasico') return null;

  const gradients: Record<Exclude<ResolvedSeason, 'clasico'>, string> = {
    navidad: 'linear-gradient(90deg, #D98FA5 0%, #D4AF7A 35%, #F4C2D2 65%, #D98FA5 100%)',
    san_valentin: 'linear-gradient(90deg, #B03052 0%, #E598B2 50%, #B03052 100%)',
    padre: 'linear-gradient(90deg, #1B2738 0%, #C59B5F 50%, #24466E 100%)',
    primavera: 'linear-gradient(90deg, #4A7C64 0%, #C25970 50%, #E5C69A 100%)',
    aniversario: 'linear-gradient(90deg, #B83B67 0%, #D4A446 35%, #F3A2BE 68%, #B83B67 100%)',
    madres: 'linear-gradient(90deg, #9C456A 0%, #C59B5F 50%, #9C456A 100%)',
    verano: 'linear-gradient(90deg, #C45D44 0%, #D49B43 50%, #C45D44 100%)',
    novia: 'linear-gradient(90deg, #C74375 0%, #F3B4CA 50%, #C74375 100%)',
    nino: 'linear-gradient(90deg, #D84D6B 0%, #E9A825 33%, #2B6CB0 66%, #58B19F 100%)',
    maestro: 'linear-gradient(90deg, #235948 0%, #C99A49 50%, #8F3442 100%)',
    novio: 'linear-gradient(90deg, #1B365D 0%, #74A8D8 50%, #235789 100%)',
    otono: 'linear-gradient(90deg, #9A4C46 0%, #B87A3D 50%, #9A4C46 100%)',
  };

  return <div aria-hidden="true" className="h-[3px] w-full" style={{background: gradients[season]}} />;
});

const NAVIDAD_GARLAND_BULBS = [
  {color: '#F2B8CA', glow: 'rgba(242,184,202,0.55)', delay: '0s', drop: 'mt-1.5'},
  {color: '#F4D58D', glow: 'rgba(244,213,141,0.6)', delay: '0.35s', drop: 'mt-2.5'},
  {color: '#FFF4DA', glow: 'rgba(255,244,218,0.65)', delay: '0.7s', drop: 'mt-1.5'},
  {color: '#E69BB3', glow: 'rgba(230,155,179,0.55)', delay: '1.05s', drop: 'mt-2.5'},
  {color: '#F2B8CA', glow: 'rgba(242,184,202,0.55)', delay: '0.2s', drop: 'mt-1.5'},
  {color: '#F4D58D', glow: 'rgba(244,213,141,0.6)', delay: '0.55s', drop: 'mt-2.5'},
  {color: '#FFF4DA', glow: 'rgba(255,244,218,0.65)', delay: '0.9s', drop: 'mt-1.5'},
  {color: '#E69BB3', glow: 'rgba(230,155,179,0.55)', delay: '1.25s', drop: 'mt-2.5'},
  {color: '#F2B8CA', glow: 'rgba(242,184,202,0.55)', delay: '0.4s', drop: 'mt-1.5'},
  {color: '#F4D58D', glow: 'rgba(244,213,141,0.6)', delay: '0.75s', drop: 'mt-2.5'},
  {color: '#FFF4DA', glow: 'rgba(255,244,218,0.65)', delay: '1.1s', drop: 'mt-1.5'},
  {color: '#E69BB3', glow: 'rgba(230,155,179,0.55)', delay: '1.45s', drop: 'mt-2.5'},
  {color: '#F2B8CA', glow: 'rgba(242,184,202,0.55)', delay: '0.3s', drop: 'mt-1.5'},
  {color: '#F4D58D', glow: 'rgba(244,213,141,0.6)', delay: '0.65s', drop: 'mt-2.5'},
  {color: '#FFF4DA', glow: 'rgba(255,244,218,0.65)', delay: '1.0s', drop: 'mt-1.5'},
  {color: '#E69BB3', glow: 'rgba(230,155,179,0.55)', delay: '1.35s', drop: 'mt-2.5'},
];

const BUNTING_PALETTES: Record<string, {cord: string; colors: string[]; accentDot: string}> = {
  bunting_party_aniversario: {
    cord: '#C59B5F',
    colors: ['#B83B67', '#F2B5C8', '#D4A446', '#FFF2DF'],
    accentDot: '#FFF7E8',
  },
  bunting_party_nino: {
    cord: '#2B6CB0',
    colors: ['#D84D6B', '#F4B942', '#3B82C4', '#4DAE8F', '#9B72CF'],
    accentDot: '#FFFFFF',
  },
  bunting_school: {
    cord: '#235948',
    colors: ['#8F3442', '#F4EAD5', '#235948', '#D4A446'],
    accentDot: '#FFFDF7',
  },
  bunting_gentleman_padre: {
    cord: '#24466E',
    colors: ['#24466E', '#D4B483', '#3D6491', '#F4F7FB'],
    accentDot: '#C59B5F',
  },
  bunting_gentleman_novio: {
    cord: '#235789',
    colors: ['#235789', '#74A8D8', '#E2EEF9', '#C8A86B'],
    accentDot: '#FFFFFF',
  },
};

/**
 * Header hanging decoration underneath the sticky top bar:
 * - Navidad -> glowing Christmas bulb garland
 * - Verano -> warm amber café fairy lights
 * - Día del Niño & Aniversario -> festive persianitas + hanging birthday balloons & stars (no lights)
 * - Día del Maestro -> school stage persianitas + hanging paper stars & bookmark ribbons
 * - Día del Padre & Día del Novio -> classic gentleman bunting pennants
 * - San Valentín & Día de la Novia -> hanging hearts & ribbons garland
 * - Primavera & Día de la Madre -> hanging floral petals garland
 * - Otoño -> hanging amber autumn leaf garland
 */
export const SeasonalHeaderLights: React.FC<{season: ResolvedSeason}> = React.memo(({season}) => {
  const meta = getSeasonalThemeMeta(season);
  const kind = meta.headerDecorKind;
  if (kind === 'none') return null;

  // 1) Navidad glowing bulbs
  if (kind === 'lights') {
    return (
      <div
        aria-hidden="true"
        className="ng-seasonal-lights pointer-events-none absolute inset-x-0 top-full z-40 h-7 overflow-hidden select-none"
      >
        <svg viewBox="0 0 1200 18" preserveAspectRatio="none" className="absolute inset-x-0 top-0 w-full h-4" fill="none">
          <path
            d="M0 1 Q 60 15 120 2 T 240 2 T 360 2 T 480 2 T 600 2 T 720 2 T 840 2 T 960 2 T 1080 2 T 1200 2"
            stroke="#D4AF7A"
            strokeOpacity="0.65"
            strokeWidth="1.6"
          />
        </svg>
        <div className="relative mx-auto flex max-w-7xl items-start justify-between px-3 sm:px-6">
          {NAVIDAD_GARLAND_BULBS.map((b, idx) => (
            <div key={idx} className={`flex flex-col items-center ${b.drop} ${idx > 7 ? 'hidden sm:flex' : 'flex'}`}>
              <span className="h-1.5 w-1.5 rounded-t-xs bg-[#C59B5F]" />
              <span
                className="ng-light-twinkle relative block h-2.5 w-2.5 rounded-full"
                style={{backgroundColor: b.color, boxShadow: `0 0 6px 1px ${b.glow}`, animationDelay: b.delay}}
              >
                <span className="absolute top-0.5 left-0.5 h-1 w-1 rounded-full bg-white/85" />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2) Verano warm fairy terrace lights
  if (kind === 'fairy_warm') {
    return (
      <div
        aria-hidden="true"
        className="ng-seasonal-lights pointer-events-none absolute inset-x-0 top-full z-40 h-5 overflow-hidden select-none"
      >
        <svg viewBox="0 0 1200 20" preserveAspectRatio="none" className="w-full h-5" fill="none">
          <path
            d="M0 1 Q 100 13 200 2 T 400 2 T 600 2 T 800 2 T 1000 2 T 1200 2"
            stroke="#C45D44"
            strokeOpacity="0.38"
            strokeWidth="1.4"
          />
          {[75, 225, 375, 525, 675, 825, 975, 1125].map((x, idx) => (
            <g key={x} className="ng-light-twinkle" style={{animationDelay: `${idx * 0.3}s`, transformOrigin: `${x}px 11px`}}>
              <circle cx={x} cy={idx % 2 === 0 ? 11 : 9} r="4.5" fill="#F5C76B" fillOpacity="0.32" />
              <circle cx={x} cy={idx % 2 === 0 ? 11 : 9} r="2.6" fill="#E6A946" />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // 3) Persianitas / Banderines escolares & de cumpleaños (with hanging balloons/stars on Niño/Aniversario/Maestro!)
  if (kind === 'bunting_party' || kind === 'bunting_school' || kind === 'bunting_gentleman') {
    const paletteKey =
      kind === 'bunting_school'
        ? 'bunting_school'
        : kind === 'bunting_gentleman'
        ? season === 'padre'
          ? 'bunting_gentleman_padre'
          : 'bunting_gentleman_novio'
        : season === 'nino'
        ? 'bunting_party_nino'
        : 'bunting_party_aniversario';
    const pal = BUNTING_PALETTES[paletteKey];
    const flagCount = 22;
    const isBirthdayOrChildrens = kind === 'bunting_party';
    const isSchoolStage = kind === 'bunting_school';

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-full z-40 h-10 overflow-hidden select-none"
      >
        <svg
          viewBox="0 0 1200 40"
          preserveAspectRatio="none"
          className="w-full h-10"
          fill="none"
        >
          {/* Draped festive string cord */}
          <path
            d="M0 2 Q 300 12 600 3 T 1200 2"
            stroke={pal.cord}
            strokeOpacity="0.82"
            strokeWidth="2.1"
          />
          {Array.from({length: flagCount}).map((_, idx) => {
            const x1 = idx * (1200 / flagCount) + 3;
            const width = 1200 / flagCount - 5;
            const xm = x1 + width / 2;
            const x2 = x1 + width;
            const dip = idx % 2 === 0 ? 31 : 27;
            const fillColor = pal.colors[idx % pal.colors.length];
            const topY = 3 + Math.sin((idx / flagCount) * Math.PI * 2) * 1.5;

            // Every 5th slot on Birthday/Children's Day renders a dangling mini party balloon;
            // every 5th slot on School Day renders a gold honor star pennant!
            const showHangingBalloon = isBirthdayOrChildrens && idx % 5 === 2;
            const showSchoolStar = isSchoolStage && idx % 5 === 2;

            return (
              <g
                key={idx}
                className="ng-bunting-sway"
                style={{
                  animationDelay: `${(idx % 5) * 0.25}s`,
                  transformOrigin: `${xm}px ${topY}px`,
                }}
              >
                {showHangingBalloon ? (
                  <>
                    <line x1={xm} y1={topY} x2={xm} y2={topY + 8} stroke={pal.cord} strokeWidth="1.2" />
                    <ellipse cx={xm} cy={topY + 18} rx="7.5" ry="9.5" fill={fillColor} stroke={pal.cord} strokeOpacity="0.35" strokeWidth="1" />
                    <ellipse cx={xm - 2.3} cy={topY + 14.5} rx="2" ry="3.2" fill="#FFFFFF" fillOpacity="0.55" />
                    <polygon points={`${xm - 2.5},${topY + 27.5} ${xm + 2.5},${topY + 27.5} ${xm},${topY + 29.8}`} fill={fillColor} />
                  </>
                ) : showSchoolStar ? (
                  <>
                    <polygon
                      points={`${x1},${topY} ${x2},${topY} ${xm},${dip}`}
                      fill={fillColor}
                      fillOpacity="0.95"
                      stroke={pal.cord}
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                    <polygon
                      points={`${xm},${dip - 7} ${xm + 2},${dip - 2.5} ${xm + 6.5},${dip - 2} ${xm + 3},${dip + 1.2} ${xm + 4},${dip + 5.8} ${xm},${dip + 3.4} ${xm - 4},${dip + 5.8} ${xm - 3},${dip + 1.2} ${xm - 6.5},${dip - 2} ${xm - 2},${dip - 2.5}`}
                      fill="#E5B95C"
                    />
                  </>
                ) : (
                  <>
                    <polygon
                      points={`${x1},${topY} ${x2},${topY} ${xm},${dip}`}
                      fill={fillColor}
                      fillOpacity="0.95"
                      stroke={pal.cord}
                      strokeOpacity="0.35"
                      strokeWidth="1"
                    />
                    <circle cx={xm} cy={topY + (dip - topY) * 0.44} r="2.4" fill={pal.accentDot} fillOpacity="0.92" />
                    {idx % 2 === 0 && (
                      <circle cx={xm} cy={dip + 1.8} r="1.6" fill={pal.cord} fillOpacity="0.7" />
                    )}
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  // 4) Hearts & ribbons garland (San Valentín & Día de la Novia)
  if (kind === 'hearts_garland' || (kind === 'floral_garland' && season === 'novia')) {
    const colors = season === 'novia' ? ['#C74375', '#F3B4CA', '#D8A985'] : ['#B03052', '#E598B2', '#C99368'];
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full z-40 h-6 overflow-hidden select-none">
        <svg viewBox="0 0 1200 24" preserveAspectRatio="none" className="w-full h-6" fill="none">
          <path d="M0 2 Q 150 11 300 2 T 600 2 T 900 2 T 1200 2" stroke={colors[0]} strokeOpacity="0.4" strokeWidth="1.3" />
          {[75, 225, 375, 525, 675, 825, 975, 1125].map((x, idx) => (
            <g
              key={x}
              className="ng-bunting-sway"
              style={{animationDelay: `${idx * 0.25}s`, transformOrigin: `${x}px 4px`}}
            >
              <line x1={x} y1="3" x2={x} y2="9" stroke={colors[0]} strokeOpacity="0.45" strokeWidth="1" />
              <path
                d={`M${x} 19l-1-.9c-3-2.6-4.7-4.1-4.7-6.1 0-1.6 1.2-2.8 2.8-2.8 1 0 1.9.5 2.9 1.4 1-.9 1.9-1.4 2.9-1.4 1.6 0 2.8 1.2 2.8 2.8 0 2-1.7 3.5-4.7 6.1l-1 .9z`}
                fill={colors[idx % colors.length]}
              />
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // 5) Floral garland (Primavera & Día de la Madre) or Leaf garland (Otoño)
  const isAutumn = kind === 'leaf_garland';
  const garlandPalette = isAutumn
    ? ['#9A4C46', '#B87A3D', '#CF9860']
    : season === 'madres'
    ? ['#9C456A', '#C59B5F', '#D882A4']
    : ['#C25970', '#4A7C64', '#E5C69A'];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full z-40 h-6 overflow-hidden select-none">
      <svg viewBox="0 0 1200 24" preserveAspectRatio="none" className="w-full h-6" fill="none">
        <path
          d="M0 2 Q 150 11 300 2 T 600 2 T 900 2 T 1200 2"
          stroke={garlandPalette[1]}
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />
        {[75, 225, 375, 525, 675, 825, 975, 1125].map((x, idx) => (
          <g
            key={x}
            className="ng-bunting-sway"
            style={{animationDelay: `${idx * 0.25}s`, transformOrigin: `${x}px 4px`}}
          >
            <line x1={x} y1="3" x2={x} y2="8" stroke={garlandPalette[1]} strokeOpacity="0.45" strokeWidth="1" />
            {isAutumn ? (
              <path
                d={`M${x} 8l2 3.5 3.8-.5-2 3 2.5 2.5-3.5.7.5 3-3.3-1.4-3.3 1.4.5-3-3.5-.7 2.5-2.5-2-3 3.8.5L${x} 8z`}
                fill={garlandPalette[idx % garlandPalette.length]}
              />
            ) : (
              <g transform={`translate(${x - 6}, 8)`}>
                <circle cx="6" cy="2.5" r="2.2" fill={garlandPalette[idx % garlandPalette.length]} />
                <circle cx="9.2" cy="5" r="2.2" fill={garlandPalette[idx % garlandPalette.length]} />
                <circle cx="8" cy="8.5" r="2.2" fill={garlandPalette[idx % garlandPalette.length]} />
                <circle cx="4" cy="8.5" r="2.2" fill={garlandPalette[idx % garlandPalette.length]} />
                <circle cx="2.8" cy="5" r="2.2" fill={garlandPalette[idx % garlandPalette.length]} />
                <circle cx="6" cy="5.8" r="1.8" fill="#F7D277" />
              </g>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
});

/**
 * Refined seasonal corner motif used in the Hero kicker framing.
 * Uses celebration-specific crafts: stage bunting + balloons, school pencil + ruler, pine sprig, etc.
 */
export const SeasonalCornerFlourish: React.FC<{season: ResolvedSeason; className?: string}> = ({
  season,
  className = '',
}) => {
  if (season === 'clasico') return null;

  if (season === 'navidad') {
    return (
      <svg aria-hidden="true" viewBox="0 0 126 48" fill="none" className={`pointer-events-none ${className}`}>
        <path d="M8 22C28 20 52 16 86 14" stroke="#1E4D3B" strokeWidth="2" strokeLinecap="round" />
        <path d="M22 20L16 10M30 19L28 8M40 17L38 6M52 16L52 5M64 15L66 6M28 21L24 31M40 19L38 30M52 18L54 29M64 17L68 27" stroke="#1E4D3B" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="34" cy="18" r="3.2" fill="#9E2A3B" />
        <circle cx="48" cy="17" r="2.8" fill="#9E2A3B" />
        <g className="ng-ornament-swing" style={{transformOrigin: '78px 15px'}}>
          <line x1="78" y1="15" x2="78" y2="23" stroke="#C99D52" strokeWidth="1.3" />
          <circle cx="78" cy="29" r="5.5" fill="#9E2A3B" stroke="#C99D52" strokeWidth="1.3" />
        </g>
        <g className="ng-light-twinkle" style={{transformOrigin: '104px 16px'}}>
          <path d="M104 6l2.4 6.5 6.6 2.1-6.6 2.1-2.4 6.5-2.4-6.5-6.6-2.1 6.6-2.1L104 6z" fill="#C99D52" />
        </g>
      </svg>
    );
  }

  if (season === 'aniversario' || season === 'nino') {
    const c1 = season === 'aniversario' ? '#B83B67' : '#D84D6B';
    const c2 = season === 'aniversario' ? '#D4A446' : '#2B6CB0';
    const c3 = season === 'aniversario' ? '#F2B5C8' : '#E9A825';
    return (
      <svg aria-hidden="true" viewBox="0 0 112 36" fill="none" className={`pointer-events-none ${className}`}>
        <path d="M6 6h54" stroke={c2} strokeOpacity="0.65" strokeWidth="1.4" />
        <polygon points="10,6 20,6 15,17" fill={c1} />
        <polygon points="24,6 34,6 29,17" fill={c3} />
        <polygon points="38,6 48,6 43,17" fill={c2} />
        {/* Mini Party Balloon */}
        <g className="ng-balloon-float" style={{transformOrigin: '76px 14px'}}>
          <ellipse cx="76" cy="13" rx="6.5" ry="8.5" fill={c1} />
          <ellipse cx="74" cy="10.5" rx="1.6" ry="2.6" fill="#FFFFFF" fillOpacity="0.5" />
          <path d="M76 21.5q-1.5 5 1 10" stroke={c2} strokeWidth="1.3" />
        </g>
        <circle cx="96" cy="13" r="2.2" fill={c3} />
      </svg>
    );
  }

  if (season === 'maestro') {
    return (
      <svg aria-hidden="true" viewBox="0 0 112 36" fill="none" className={`pointer-events-none ${className}`}>
        {/* School Ruler + Pencil */}
        <rect x="6" y="12" width="44" height="9" rx="1.5" fill="#E6C378" stroke="#8F3442" strokeWidth="1.2" />
        <line x1="14" y1="12" x2="14" y2="16" stroke="#8F3442" strokeWidth="1" />
        <line x1="22" y1="12" x2="22" y2="17" stroke="#8F3442" strokeWidth="1" />
        <line x1="30" y1="12" x2="30" y2="16" stroke="#8F3442" strokeWidth="1" />
        <line x1="38" y1="12" x2="38" y2="17" stroke="#8F3442" strokeWidth="1" />
        <polygon points="58,24 63,11 76,4 80,8 67,20" fill="#235948" stroke="#183E32" strokeWidth="1.1" />
        <polygon points="94,7 96,12 101.5,12.5 97.5,16 98.5,21.5 94,18.8 89.5,21.5 90.5,16 86.5,12.5 92,12" fill="#C99A49" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 96 32" fill="none" className={`pointer-events-none ${className}`}>
      <path d="M8 16h54" stroke="var(--ng-accent)" strokeOpacity="0.4" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M78 6l1.9 5.9L85.8 14l-5.9 1.9L78 22l-1.9-5.9L70.2 14l5.9-1.9L78 6z" fill="var(--ng-gold)" />
    </svg>
  );
};

/**
 * Animated seasonal vignette placed cleanly inside the Hero banner frame.
 * Combines school/stage props (desks, chalkboards, school supplies, curtains) and
 * birthday props (balloons, cakes, confetti, pinwheels) tailored to each holiday.
 */
export const SeasonalHeroVignette: React.FC<{season: ResolvedSeason}> = ({season}) => {
  if (season === 'clasico') return null;

  if (season === 'navidad') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="174" height="122" viewBox="0 0 174 122" fill="none" className="drop-shadow-md">
          <ellipse cx="88" cy="112" rx="80" ry="9" fill="#FFFDFB" fillOpacity="0.94" />
          <ellipse cx="88" cy="113" rx="72" ry="6" fill="#EAF2F6" fillOpacity="0.72" />
          <g className="ng-firework-burst" style={{transformOrigin: '24px 20px'}}>
            <line x1="24" y1="11" x2="24" y2="29" stroke="#F5C451" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="15" y1="20" x2="33" y2="20" stroke="#F5C451" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="18" y1="14" x2="30" y2="26" stroke="#D93848" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="30" y1="14" x2="18" y2="26" stroke="#D93848" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <g>
            <rect x="33" y="96" width="7" height="13" rx="1.5" fill="#6F4731" />
            <polygon points="36.5,38 16,70 57,70" fill="#1E4D3B" />
            <polygon points="36.5,51 13,85 60,85" fill="#255C47" />
            <polygon points="36.5,64 9,99 64,99" fill="#1E4D3B" />
            <g className="ng-light-twinkle" style={{transformOrigin: '36.5px 35px'}}>
              <path d="M36.5 27l2 4.8 5.2.5-4 3.4 1.2 5-4.4-2.6-4.4 2.6 1.2-5-4-3.4 5.2-.5 2-4.8z" fill="#F5C451" />
            </g>
            <circle cx="29" cy="63" r="2.8" fill="#E12D39" className="ng-light-twinkle" />
            <circle cx="44" cy="74" r="2.8" fill="#F5C451" className="ng-light-twinkle" style={{animationDelay: '0.6s'}} />
            <circle cx="25" cy="87" r="3" fill="#FFF3C4" className="ng-light-twinkle" style={{animationDelay: '1s'}} />
          </g>
          <g className="ng-float-gentle" style={{animationDuration: '3.6s'}}>
            <rect x="65" y="83" width="24" height="23" rx="9" fill="#C92A3E" />
            <rect x="75" y="84" width="4" height="22" fill="#FFFFFF" />
            <rect x="65" y="95" width="24" height="3.5" fill="#261C1E" />
            <rect x="74.5" y="94.5" width="5" height="4.5" rx="0.8" fill="#F5C451" />
            <circle cx="77" cy="71" r="10.5" fill="#F4C5A3" />
            <path d="M67 74c2 9 18 9 20 0-3 4-17 4-20 0z" fill="#FFFFFF" />
            <circle cx="73.5" cy="69.5" r="1.4" fill="#261C1E" />
            <circle cx="80.5" cy="69.5" r="1.4" fill="#261C1E" />
            <path d="M67 66c3-11 17-12 21-1l-21 1z" fill="#C92A3E" />
            <rect x="65.5" y="63.5" width="23" height="4.5" rx="2.25" fill="#FFFFFF" />
          </g>
          <g className="ng-snowman-sway" style={{transformOrigin: '124px 110px'}}>
            <g className="ng-snowman-wave" style={{transformOrigin: '108px 80px'}}>
              <path d="M108 80L94 67" stroke="#6F4731" strokeWidth="2.4" strokeLinecap="round" />
            </g>
            <path d="M140 80L154 71" stroke="#6F4731" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="124" cy="92" r="18" fill="#FFFFFF" stroke="#DCE6EC" strokeWidth="1.4" />
            <circle cx="124" cy="87" r="1.9" fill="#2D2226" />
            <circle cx="124" cy="94" r="1.9" fill="#2D2226" />
            <circle cx="124" cy="65" r="13.5" fill="#FFFFFF" stroke="#DCE6EC" strokeWidth="1.4" />
            <circle cx="119.5" cy="62" r="1.7" fill="#261C1E" />
            <circle cx="128.5" cy="62" r="1.7" fill="#261C1E" />
            <polygon points="124,64 133,66.5 124,68" fill="#E87A30" />
            <rect x="112.5" y="74" width="23" height="5.5" rx="2.75" fill="#9E2A3B" />
            <rect x="111" y="51" width="26" height="3.5" rx="1.75" fill="#261C1E" />
            <rect x="115.5" y="38" width="17" height="14" rx="2" fill="#261C1E" />
          </g>
        </svg>
      </div>
    );
  }

  if (season === 'aniversario') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="186" height="130" viewBox="0 0 186 130" fill="none" className="drop-shadow-md">
          {/* Celebration Stage Base + Framed Stage Curtains */}
          <rect x="10" y="14" width="166" height="106" rx="14" fill="#FFF8FA" fillOpacity="0.93" stroke="#E2BE74" strokeWidth="1.5" />
          <path d="M10 24c14 14 14 36 0 54V24z" fill="#B83B67" fillOpacity="0.88" />
          <path d="M176 24c-14 14-14 36 0 54V24z" fill="#B83B67" fillOpacity="0.88" />
          <path d="M10 18q44 12 83 0t83 0" stroke="#D4A446" strokeWidth="2.2" fill="none" />

          {/* Floating Birthday Balloons left & right */}
          <g className="ng-balloon-float" style={{animationDuration: '3.6s'}}>
            <ellipse cx="32" cy="44" rx="12" ry="15" fill="#B83B67" />
            <ellipse cx="28" cy="39" rx="3" ry="4.5" fill="#F8C8D8" fillOpacity="0.6" />
            <path d="M32 59q-4 15 3 32" stroke="#D4A446" strokeWidth="1.4" />
            <ellipse cx="48" cy="52" rx="10" ry="13" fill="#D4A446" />
            <ellipse cx="45" cy="47" rx="2.5" ry="3.8" fill="#FFF7DE" fillOpacity="0.65" />
            <path d="M48 65q3 14-2 28" stroke="#B83B67" strokeWidth="1.3" />
          </g>

          <g className="ng-balloon-float" style={{animationDelay: '0.8s', animationDuration: '4s'}}>
            <ellipse cx="152" cy="44" rx="11.5" ry="14.5" fill="#F08EAE" />
            <ellipse cx="148" cy="39" rx="2.6" ry="4.2" fill="#FFFFFF" fillOpacity="0.6" />
            <path d="M152 58.5q-3 15 2 32" stroke="#D4A446" strokeWidth="1.3" />
          </g>

          {/* Wrapped Birthday Gift next to cake */}
          <g>
            <rect x="128" y="88" width="26" height="22" rx="3" fill="#D4A446" stroke="#9A7228" strokeWidth="1.2" />
            <rect x="139" y="88" width="4.5" height="22" fill="#B83B67" />
            <rect x="128" y="96.5" width="26" height="4.5" fill="#B83B67" />
            <path d="M141 88c-4-5-10-3-7 0M141 88c4-5 10-3 7 0" stroke="#B83B67" strokeWidth="1.8" strokeLinecap="round" />
          </g>

          {/* 2-Tier Anniversary Cake on stage stand */}
          <g>
            <rect x="52" y="109" width="76" height="5" rx="2.5" fill="#D4A446" />
            <rect x="58" y="82" width="64" height="27" rx="6" fill="#F7C7D8" stroke="#B83B67" strokeWidth="1.5" />
            <path d="M58 91q8 6 16 0t16 0t16 0t16 0" stroke="#FFFDFD" strokeWidth="4" strokeLinecap="round" />
            <rect x="69" y="59" width="42" height="24" rx="5" fill="#FFFDFD" stroke="#D4A446" strokeWidth="1.5" />
            <path d="M69 67q7 5 14 0t14 0t14 0" stroke="#B83B67" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="90" cy="96" r="9.5" fill="#D4A446" />
            <text x="90" y="99.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF" fontFamily="sans-serif">
              5M
            </text>
            <rect x="87.5" y="42" width="5" height="17" rx="1.5" fill="#B83B67" />
            <path d="M90 30c3.2 4 3.5 8 0 11-3.5-3-3.2-7 0-11z" fill="#F5C451" className="ng-light-twinkle" style={{transformOrigin: '90px 36px'}} />
            <circle cx="90" cy="37" r="2.2" fill="#FFF7D6" />
          </g>

          {/* Confetti pieces */}
          <rect x="115" y="25" width="6" height="3.5" rx="1" fill="#D4A446" transform="rotate(24 118 26)" />
          <rect x="64" y="26" width="6" height="3.5" rx="1" fill="#B83B67" transform="rotate(-18 67 27)" />
          <circle cx="105" cy="34" r="2" fill="#58B19F" />
        </svg>
      </div>
    );
  }

  if (season === 'nino') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="186" height="128" viewBox="0 0 186 128" fill="none" className="drop-shadow-md">
          {/* School Stage Backdrop & Scalloped Curtains */}
          <rect x="8" y="12" width="170" height="106" rx="14" fill="#F2F8FD" fillOpacity="0.95" stroke="#C5D9EC" strokeWidth="1.5" />
          {/* Left & Right Stage Curtains (Escenario escolar) */}
          <path d="M8 22c15 16 15 44 0 64V22z" fill="#D84D6B" fillOpacity="0.9" />
          <path d="M178 22c-15 16-15 44 0 64V22z" fill="#2B6CB0" fillOpacity="0.9" />
          {/* Mini Stage Bunting Garland */}
          <path d="M16 18h154" stroke="#2B6CB0" strokeOpacity="0.55" strokeWidth="1.4" />
          <polygon points="34,18 44,18 39,28" fill="#D84D6B" />
          <polygon points="52,18 62,18 57,28" fill="#E9A825" />
          <polygon points="70,18 80,18 75,28" fill="#2B6CB0" />
          <polygon points="88,18 98,18 93,28" fill="#4DAE8F" />
          <polygon points="106,18 116,18 111,28" fill="#D84D6B" />
          <polygon points="124,18 134,18 129,28" fill="#E9A825" />
          <polygon points="142,18 152,18 147,28" fill="#2B6CB0" />

          {/* Floating Birthday Balloons */}
          <g className="ng-balloon-float">
            <ellipse cx="32" cy="48" rx="11.5" ry="14" fill="#D84D6B" />
            <ellipse cx="49" cy="39" rx="10.5" ry="13" fill="#2B6CB0" />
            <ellipse cx="64" cy="50" rx="9.5" ry="12" fill="#E9A825" />
            <ellipse cx="29" cy="44" rx="2.5" ry="4" fill="#FFFFFF" fillOpacity="0.5" />
            <ellipse cx="46" cy="35" rx="2.2" ry="3.5" fill="#FFFFFF" fillOpacity="0.5" />
            <path d="M32 62q4 16 8 34M49 52q0 18-5 44M64 62q-5 15-10 34" stroke="#576B82" strokeWidth="1.2" />
          </g>

          {/* School Desk (Pupitre) + School Supplies (Útiles escolares: lápices, cuaderno, crayones) */}
          <g>
            {/* Desk metal legs */}
            <line x1="76" y1="88" x2="76" y2="112" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="126" y1="88" x2="126" y2="112" stroke="#475569" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="78" y="92" width="46" height="8" rx="1.5" fill="#B88456" />
            {/* Desk wooden desktop */}
            <rect x="68" y="82" width="66" height="8" rx="2.5" fill="#D9A066" stroke="#8C5A32" strokeWidth="1.4" />
            {/* Open colorful notebook on desk */}
            <polygon points="75,82 88,79 100,82 87,85" fill="#FFFFFF" stroke="#2B6CB0" strokeWidth="1.2" />
            {/* Pencil & crayon cup on desk */}
            <rect x="108" y="69" width="12" height="13" rx="2" fill="#E9A825" stroke="#B37D14" strokeWidth="1.2" />
            <line x1="111" y1="60" x2="111" y2="69" stroke="#D84D6B" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="114.5" y1="58" x2="114.5" y2="69" stroke="#2B6CB0" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="118" y1="61" x2="118" y2="69" stroke="#4DAE8F" strokeWidth="2.6" strokeLinecap="round" />
          </g>

          {/* Spinning Pinwheel (Rehilete) */}
          <g>
            <line x1="154" y1="64" x2="154" y2="112" stroke="#7A5A42" strokeWidth="2.6" strokeLinecap="round" />
            <g className="ng-sun-spin" style={{transformOrigin: '154px 60px'}}>
              <polygon points="154,60 154,43 166,52" fill="#D84D6B" />
              <polygon points="154,60 171,60 162,72" fill="#E9A825" />
              <polygon points="154,60 154,77 142,68" fill="#2B6CB0" />
              <polygon points="154,60 137,60 146,48" fill="#4DAE8F" />
              <circle cx="154" cy="60" r="3.4" fill="#FFFFFF" stroke="#2D2226" strokeWidth="1" />
            </g>
          </g>

          {/* Confetti Dots & Rects */}
          <rect x="94" y="38" width="6" height="3.2" rx="1" fill="#D84D6B" transform="rotate(20 97 39)" />
          <rect x="122" y="45" width="6" height="3.2" rx="1" fill="#4DAE8F" transform="rotate(-22 125 46)" />
          <circle cx="82" cy="52" r="2.2" fill="#E9A825" />
        </svg>
      </div>
    );
  }

  if (season === 'maestro') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="178" height="126" viewBox="0 0 178 126" fill="none" className="drop-shadow-md">
          {/* Classroom Stage Frame + Drape */}
          <rect x="8" y="12" width="162" height="104" rx="14" fill="#F4F8F5" fillOpacity="0.96" stroke="#C3D3C8" strokeWidth="1.5" />
          <path d="M8 22c14 14 14 40 0 58V22z" fill="#8F3442" fillOpacity="0.88" />
          <path d="M170 22c-14 14-14 40 0 58V22z" fill="#8F3442" fillOpacity="0.88" />

          {/* Green Classroom Chalkboard (Pizarra Escolar) */}
          <rect x="34" y="22" width="110" height="50" rx="4" fill="#235948" stroke="#9C6B3F" strokeWidth="3.5" />
          <rect x="32" y="70" width="114" height="5" rx="2" fill="#B88456" />
          {/* Chalk & Eraser on ledge */}
          <rect x="44" y="67" width="10" height="3" rx="1" fill="#FFFFFF" />
          <rect x="118" y="66.5" width="14" height="3.5" rx="1" fill="#8F3442" />
          {/* Chalkboard Lesson Art */}
          <text x="50" y="47" fontSize="13" fontWeight="700" fill="#FAF6EA" fontFamily="sans-serif" letterSpacing="1.2">
            A · B · C
          </text>
          <path d="M50 56h52" stroke="#F4EAD5" strokeOpacity="0.7" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="4 4" />
          <polygon points="122,34 124.2,39 129.5,39.6 125.6,43.2 126.6,48.5 122,45.8 117.4,48.5 118.4,43.2 114.5,39.6 119.8,39" fill="#E6C378" />

          {/* Teacher's Desk (Escritorio) */}
          <g>
            <rect x="34" y="92" width="110" height="22" rx="3" fill="#C98F5B" stroke="#7A4F2B" strokeWidth="1.5" />
            <rect x="28" y="88" width="122" height="6" rx="2" fill="#DDA672" stroke="#7A4F2B" strokeWidth="1.4" />
            {/* Desk Drawer Pulls */}
            <rect x="42" y="99" width="24" height="8" rx="1.5" fill="#B57B48" />
            <rect x="112" y="99" width="24" height="8" rx="1.5" fill="#B57B48" />
            <circle cx="54" cy="103" r="1.4" fill="#E6C378" />
            <circle cx="124" cy="103" r="1.4" fill="#E6C378" />

            {/* Open Book on Desk */}
            <path d="M46 77c9-3 18-1 27 3 9-4 18-6 27-3v11c-9-3-18-1-27 3-9-4-18-6-27-3V77z" fill="#FFFDF8" stroke="#235948" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="73" y1="80" x2="73" y2="91" stroke="#235948" strokeWidth="1.4" />

            {/* Shiny Red Apple */}
            <g className="ng-float-gentle">
              <path d="M116 74c2.5-2.5 7-2 9 1.2 2.4 3.6 1.5 10.5-1.8 14-2.2 2.2-4.6 2.8-7.2 1.7-2.6 1.1-5 .5-7.2-1.7-3.3-3.5-4.2-10.4-1.8-14 2-3.2 6.5-3.7 9-1.2z" fill="#B83B4A" stroke="#732632" strokeWidth="1.2" />
              <path d="M116 73c0-3 2.4-5.5 5.5-5.5" stroke="#235948" strokeWidth="2" strokeLinecap="round" />
              <ellipse cx="122" cy="68" rx="3.8" ry="2" transform="rotate(-22 122 68)" fill="#3E8E6E" />
            </g>

            {/* Pencil & Ruler Cup on Desk */}
            <rect x="134" y="75" width="11" height="13" rx="2" fill="#235948" />
            <line x1="137" y1="65" x2="137" y2="75" stroke="#E6C378" strokeWidth="2.4" strokeLinecap="round" />
            <line x1="141.5" y1="67" x2="141.5" y2="75" stroke="#8F3442" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </svg>
      </div>
    );
  }

  if (season === 'padre') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="132" height="106" viewBox="0 0 132 106" fill="none" className="drop-shadow-sm">
          <ellipse cx="68" cy="96" rx="54" ry="8" fill="#F2F6FB" fillOpacity="0.94" />
          <g className="ng-float-gentle">
            <rect x="26" y="54" width="42" height="36" rx="4" fill="#24466E" />
            <rect x="44" y="54" width="6" height="36" fill="#C59B5F" />
            <rect x="26" y="69" width="42" height="6" fill="#C59B5F" />
            <path d="M47 54c-7-9-16-4-11 0M47 54c7-9 16-4 11 0" stroke="#C59B5F" strokeWidth="2.5" strokeLinecap="round" />
          </g>
          <g>
            <path d="M78 46h26v14a13 13 0 0 1-26 0V46z" fill="#D4AF6A" stroke="#9A7434" strokeWidth="1.4" />
            <path d="M78 50h-5a5 5 0 0 0 5 9M104 50h5a5 5 0 0 1-5 9" stroke="#C59B5F" strokeWidth="2" />
            <rect x="88" y="73" width="6" height="12" fill="#C59B5F" />
            <rect x="80" y="84" width="22" height="5" rx="2" fill="#1B2738" />
          </g>
          <path d="M91 20l2.2 5 5.4.8-3.9 3.8.9 5.3-4.6-2.4-4.6 2.4.9-5.3-3.9-3.8 5.4-.8 2.2-5z" fill="#C59B5F" className="ng-light-twinkle" style={{transformOrigin: '91px 28px'}} />
        </svg>
      </div>
    );
  }

  if (season === 'novio') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="112" height="96" viewBox="0 0 112 96" fill="none" className="ng-float-gentle drop-shadow-sm">
          <circle cx="56" cy="50" r="36" fill="#EFF6FC" fillOpacity="0.92" />
          <path d="M56 80V44M56 64c-9-3-14-9-15-16 8 1 13 6 15 16zM56 60c9-3 14-9 15-16-8 1-13 6-15 16z" stroke="#2D6A4F" strokeWidth="2.2" strokeLinecap="round" />
          <g>
            <circle cx="56" cy="26" r="6" fill="#235789" />
            <circle cx="66" cy="33" r="6" fill="#3B82C4" />
            <circle cx="62" cy="44" r="6" fill="#235789" />
            <circle cx="50" cy="44" r="6" fill="#3B82C4" />
            <circle cx="46" cy="33" r="6" fill="#74A8D8" />
            <circle cx="56" cy="35" r="4.5" fill="#F7D277" />
          </g>
          <path d="M46 72l10 5-10 5v-10zm20 0l-10 5 10 5v-10z" fill="#235789" />
          <circle cx="56" cy="77" r="2.5" fill="#C8A86B" />
        </svg>
      </div>
    );
  }

  if (season === 'san_valentin' || season === 'novia') {
    const mainHeart = season === 'novia' ? '#C74375' : '#B03052';
    const secColor = season === 'novia' ? '#F3B4CA' : '#E598B2';
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="98" height="88" viewBox="0 0 98 88" fill="none" className="ng-float-gentle drop-shadow-sm">
          <circle cx="49" cy="46" r="34" fill="#FFF4F7" fillOpacity="0.9" />
          <path d="M49 67L32 51.5C25 45 25 35 32 29.5c4.7-3.8 11.7-2.8 17 3 5.3-5.8 12.3-6.8 17-3 7 5.5 7 15.5 0 22L49 67z" fill={mainHeart} />
          <path d="M40 36c-3 0-5.5 2.4-5.5 5.4" stroke="#FFF4F7" strokeWidth="2.2" strokeLinecap="round" strokeOpacity="0.72" />
          {season === 'novia' && (
            <g transform="translate(34, 62)">
              <path d="M2 2l13 5-13 5V2zm26 0L15 7l13 5V2z" fill="#F3B4CA" stroke="#C74375" strokeWidth="1" />
              <circle cx="15" cy="7" r="2.4" fill="#FFFDFD" />
            </g>
          )}
          <path d="M76 18l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6L76 18z" fill={secColor} className="ng-light-twinkle" style={{transformOrigin: '76px 23.6px'}} />
        </svg>
      </div>
    );
  }

  if (season === 'primavera' || season === 'madres') {
    const petalColor = season === 'madres' ? '#9C456A' : '#C25970';
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="94" height="88" viewBox="0 0 94 88" fill="none" className="ng-float-gentle drop-shadow-sm">
          <circle cx="47" cy="46" r="32" fill="#FFFDFD" fillOpacity="0.9" />
          <path d="M47 72V42M47 59c-8-2-12-7-13-13 7 1 11 5 13 13zM47 55c8-2 12-7 13-13-7 1-11 5-13 13z" stroke="#4A7C64" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="47" cy="21" r="6.5" fill={petalColor} />
          <circle cx="56" cy="27" r="6.5" fill={petalColor} />
          <circle cx="53" cy="37" r="6.5" fill={petalColor} />
          <circle cx="41" cy="37" r="6.5" fill={petalColor} />
          <circle cx="38" cy="27" r="6.5" fill={petalColor} />
          <circle cx="47" cy="30" r="4.8" fill="#F8D99B" />
        </svg>
      </div>
    );
  }

  if (season === 'verano') {
    return (
      <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
        <svg width="88" height="88" viewBox="0 0 88 88" fill="none" className="drop-shadow-sm">
          <circle cx="44" cy="44" r="32" fill="#FFF9F0" fillOpacity="0.88" />
          <g className="ng-sun-spin" style={{transformOrigin: '44px 44px'}}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line key={deg} x1="44" y1="14" x2="44" y2="21" stroke="#D49B43" strokeWidth="3" strokeLinecap="round" transform={`rotate(${deg} 44 44)`} />
            ))}
          </g>
          <circle cx="44" cy="44" r="15" fill="#E6A946" />
          <circle cx="44" cy="44" r="11" fill="#F5C76B" />
        </svg>
      </div>
    );
  }

  // Otoño
  return (
    <div aria-hidden="true" className="ng-seasonal-char pointer-events-none absolute bottom-3 right-3 z-10 select-none">
      <svg width="88" height="84" viewBox="0 0 88 84" fill="none" className="ng-float-gentle drop-shadow-sm">
        <circle cx="44" cy="42" r="31" fill="#FDF7F1" fillOpacity="0.9" />
        <path d="M44 18l4 10 11-3-5 10 9 7-11 2 2 9-10-4-10 4 2-9-11-2 9-7-5-10 11 3 4-10z" fill="#B87A3D" />
        <path d="M44 25v38" stroke="#7D3B36" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
};

/**
 * Seasonal skyline silhouette placed delicately above the footer for EVERY holiday:
 * uses authentic school desks, stage curtains & chalkboards, birthday balloons/cakes/confetti,
 * floral meadows, hearts, coastal waves, or winter evergreens—never just generic lights!
 */
export const SeasonalFooterScene: React.FC<{season: ResolvedSeason}> = React.memo(({season}) => {
  if (season === 'clasico') return null;

  if (season === 'navidad') {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden select-none -mt-6">
        <svg viewBox="0 0 1200 46" preserveAspectRatio="none" className="w-full h-10 sm:h-12" fill="none">
          <path d="M0 46V30C160 14 320 38 490 26C650 15 830 37 1010 22C1090 16 1150 24 1200 28V46H0Z" fill="var(--ng-footer-bg)" />
          <path d="M0 30C160 14 320 38 490 26C650 15 830 37 1010 22C1090 16 1150 24 1200 28" stroke="#DFD0C4" strokeWidth="1.2" />
          <polygon points="110,10 100,28 120,28" fill="#1E4D3B" fillOpacity="0.8" />
          <polygon points="130,14 122,29 138,29" fill="#255C47" fillOpacity="0.75" />
          <polygon points="1060,9 1049,27 1071,27" fill="#1E4D3B" fillOpacity="0.8" />
          <g className="ng-snowman-sway" style={{transformOrigin: '1095px 30px'}}>
            <circle cx="1095" cy="24" r="6" fill="#FFFFFF" stroke="#D5C7BC" strokeWidth="1" />
            <circle cx="1095" cy="15" r="4.3" fill="#FFFFFF" stroke="#D5C7BC" strokeWidth="1" />
            <rect x="1091" y="18.2" width="8" height="2" rx="1" fill="#9E2A3B" />
            <rect x="1092" y="9" width="6" height="2.4" fill="#261C1E" />
          </g>
          <circle cx="340" cy="18" r="2" fill="#C99D52" className="ng-light-twinkle" />
          <circle cx="620" cy="14" r="2.2" fill="#9E2A3B" className="ng-light-twinkle" style={{animationDelay: '0.6s'}} />
          <circle cx="880" cy="19" r="2" fill="#C99D52" className="ng-light-twinkle" style={{animationDelay: '1.1s'}} />
        </svg>
      </div>
    );
  }

  // Día del Niño: School Stage Curtains + School Desk & Supplies + Birthday Balloons & Confetti
  if (season === 'nino') {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden select-none -mt-6">
        <svg viewBox="0 0 1200 50" preserveAspectRatio="none" className="w-full h-11 sm:h-12" fill="none">
          <path d="M0 50V32C190 22 360 36 560 28C760 20 940 35 1200 28V50H0Z" fill="var(--ng-footer-bg)" />
          <path d="M0 32C190 22 360 36 560 28C760 20 940 35 1200 28" stroke="#C5D9EC" strokeWidth="1.2" />

          {/* Left & Right Stage Curtain Swags (Escenario escolar) */}
          <path d="M0 4Q28 24 0 40V4z" fill="#D84D6B" fillOpacity="0.85" />
          <path d="M1200 4Q1172 24 1200 40V4z" fill="#2B6CB0" fillOpacity="0.85" />

          {/* Left School Desk (Pupitre) + Crayon Cup */}
          <rect x="112" y="21" width="34" height="4.5" rx="1.5" fill="#D9A066" />
          <line x1="116" y1="25.5" x2="116" y2="37" stroke="#475569" strokeWidth="2" />
          <line x1="142" y1="25.5" x2="142" y2="37" stroke="#475569" strokeWidth="2" />
          <rect x="133" y="13" width="6.5" height="8" rx="1" fill="#E9A825" />
          <line x1="135" y1="8" x2="135" y2="13" stroke="#D84D6B" strokeWidth="1.8" />
          <line x1="137.8" y1="7" x2="137.8" y2="13" stroke="#2B6CB0" strokeWidth="1.8" />

          {/* Birthday Balloons Clusters */}
          <ellipse cx="290" cy="14" rx="6" ry="7.8" fill="#D84D6B" />
          <ellipse cx="304" cy="17" rx="5.5" ry="7" fill="#E9A825" />
          <ellipse cx="318" cy="13" rx="5.5" ry="7" fill="#2B6CB0" />

          <ellipse cx="900" cy="15" rx="6" ry="7.8" fill="#4DAE8F" />
          <ellipse cx="914" cy="13" rx="5.5" ry="7" fill="#D84D6B" />
          <ellipse cx="928" cy="17" rx="5.5" ry="7" fill="#E9A825" />

          {/* Center Stacked Notebooks & Confetti */}
          <rect x="576" y="22" width="24" height="5" rx="1.2" fill="#2B6CB0" />
          <rect x="580" y="17" width="22" height="5" rx="1.2" fill="#D84D6B" />
          <rect x="430" y="16" width="8" height="4" rx="1" fill="#E9A825" transform="rotate(18 434 18)" />
          <rect x="740" y="14" width="8" height="4" rx="1" fill="#4DAE8F" transform="rotate(-16 744 16)" />

          {/* Right School Pencils / Ruler */}
          <rect x="1040" y="19" width="26" height="6" rx="1" fill="#E6C378" />
          <polygon points="1076,28 1094,16 1098,20 1080,31" fill="#D84D6B" />
        </svg>
      </div>
    );
  }

  // Día del Maestro: Classroom Stage, Teacher's Desk, Chalkboard & School Supplies
  if (season === 'maestro') {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden select-none -mt-6">
        <svg viewBox="0 0 1200 50" preserveAspectRatio="none" className="w-full h-11 sm:h-12" fill="none">
          <path d="M0 50V32C200 24 380 34 600 28C820 22 980 34 1200 28V50H0Z" fill="var(--ng-footer-bg)" />
          <path d="M0 32C200 24 380 34 600 28C820 22 980 34 1200 28" stroke="#C3D3C8" strokeWidth="1.2" />

          {/* Stage Curtains */}
          <path d="M0 4Q28 24 0 40V4z" fill="#8F3442" fillOpacity="0.88" />
          <path d="M1200 4Q1172 24 1200 40V4z" fill="#8F3442" fillOpacity="0.88" />

          {/* Classroom Chalkboard (Pizarra) */}
          <rect x="120" y="9" width="44" height="24" rx="2" fill="#235948" stroke="#9C6B3F" strokeWidth="2" />
          <line x1="126" y1="18" x2="152" y2="18" stroke="#F4EAD5" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="126" y1="24" x2="146" y2="24" stroke="#F4EAD5" strokeOpacity="0.55" strokeWidth="1.4" />

          {/* Teacher's Desk + Books & Apple */}
          <rect x="556" y="18" width="58" height="14" rx="2" fill="#C98F5B" stroke="#7A4F2B" strokeWidth="1.2" />
          <rect x="552" y="15" width="66" height="4.5" rx="1.5" fill="#DDA672" />
          <circle cx="598" cy="11" r="4.2" fill="#B83B4A" />
          <rect x="564" y="10" width="18" height="5" rx="1" fill="#235948" />

          {/* Ruler & Achievement Stars */}
          <rect x="1030" y="21" width="32" height="5.5" rx="1" fill="#E6C378" />
          <polygon points="350,11 352,16 357.5,16.5 353.5,20 354.5,25.5 350,22.8 345.5,25.5 346.5,20 342.5,16.5 348,16" fill="#C99A49" />
          <polygon points="860,11 862,16 867.5,16.5 863.5,20 864.5,25.5 860,22.8 855.5,25.5 856.5,20 852.5,16.5 858,16" fill="#C99A49" />
        </svg>
      </div>
    );
  }

  // Aniversario 5 de Mayo: Birthday Stage Curtains, Cake, Gifts, Balloons & Confetti
  if (season === 'aniversario') {
    return (
      <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden select-none -mt-6">
        <svg viewBox="0 0 1200 50" preserveAspectRatio="none" className="w-full h-11 sm:h-12" fill="none">
          <path d="M0 50V32C190 18 380 34 600 26C820 18 1000 34 1200 26V50H0Z" fill="var(--ng-footer-bg)" />
          <path d="M0 32C190 18 380 34 600 26C820 18 1000 34 1200 26" stroke="#E4B9CA" strokeWidth="1.2" />

          {/* Stage Curtains */}
          <path d="M0 4Q28 24 0 40V4z" fill="#B83B67" fillOpacity="0.88" />
          <path d="M1200 4Q1172 24 1200 40V4z" fill="#B83B67" fillOpacity="0.88" />

          {/* Birthday Balloons */}
          <ellipse cx="145" cy="14" rx="6" ry="8" fill="#B83B67" />
          <ellipse cx="160" cy="18" rx="5.5" ry="7" fill="#D4A446" />
          <ellipse cx="1045" cy="14" rx="6" ry="8" fill="#F08EAE" />
          <ellipse cx="1060" cy="18" rx="5.5" ry="7" fill="#D4A446" />

          {/* Center Cake + Gifts Silhouette */}
          <rect x="572" y="19" width="28" height="12" rx="2.5" fill="#F7C7D8" stroke="#B83B67" strokeWidth="1.2" />
          <rect x="577" y="11" width="18" height="8" rx="2" fill="#FFFDFD" stroke="#D4A446" strokeWidth="1.2" />
          <line x1="586" y1="6" x2="586" y2="11" stroke="#B83B67" strokeWidth="1.8" />
          <rect x="610" y="19" width="16" height="12" rx="2" fill="#D4A446" />
          <line x1="618" y1="19" x2="618" y2="31" stroke="#B83B67" strokeWidth="2.2" />

          {/* Confetti pieces */}
          <rect x="350" y="14" width="8" height="4" rx="1" fill="#D4A446" transform="rotate(20 354 16)" />
          <rect x="820" y="15" width="8" height="4" rx="1" fill="#B83B67" transform="rotate(-18 824 17)" />
        </svg>
      </div>
    );
  }

  // Remaining holidays: tailored horizon silhouettes with authentic theme accents (no generic lights!)
  return (
    <div aria-hidden="true" className="pointer-events-none w-full overflow-hidden select-none -mt-5">
      <svg viewBox="0 0 1200 40" preserveAspectRatio="none" className="w-full h-9 sm:h-10" fill="none">
        <path
          d="M0 40V26C190 12 360 32 540 22C740 12 910 32 1080 20C1140 16 1175 20 1200 24V40H0Z"
          fill="var(--ng-footer-bg)"
        />
        <path
          d="M0 26C190 12 360 32 540 22C740 12 910 32 1080 20C1140 16 1175 20 1200 24"
          stroke="var(--ng-border-strong)"
          strokeWidth="1.2"
        />
        {season === 'padre' && (
          <>
            <rect x="290" y="10" width="18" height="14" rx="2" fill="#24466E" />
            <line x1="299" y1="10" x2="299" y2="24" stroke="#C59B5F" strokeWidth="2.5" />
            <path d="M590 9h14v7a7 7 0 0 1-14 0V9z" fill="#D4AF6A" />
            <rect x="895" y="11" width="16" height="13" rx="2" fill="#C59B5F" />
          </>
        )}
        {(season === 'san_valentin' || season === 'novia') && (
          <>
            <path d="M320 20l-2-1.8c-4.5-4-7-6.2-7-9.2 0-2.4 1.8-4.2 4.2-4.2 1.4 0 2.8.8 4.8 2.4 2-1.6 3.4-2.4 4.8-2.4 2.4 0 4.2 1.8 4.2 4.2 0 3-2.5 5.2-7 9.2l-2 1.8z" fill="var(--ng-accent)" />
            <path d="M620 18l-2-1.8c-4.5-4-7-6.2-7-9.2 0-2.4 1.8-4.2 4.2-4.2 1.4 0 2.8.8 4.8 2.4 2-1.6 3.4-2.4 4.8-2.4 2.4 0 4.2 1.8 4.2 4.2 0 3-2.5 5.2-7 9.2l-2 1.8z" fill="var(--ng-gold)" />
            <path d="M910 21l-2-1.8c-4.5-4-7-6.2-7-9.2 0-2.4 1.8-4.2 4.2-4.2 1.4 0 2.8.8 4.8 2.4 2-1.6 3.4-2.4 4.8-2.4 2.4 0 4.2 1.8 4.2 4.2 0 3-2.5 5.2-7 9.2l-2 1.8z" fill="var(--ng-accent)" />
          </>
        )}
        {(season === 'primavera' || season === 'madres' || season === 'novio') && (
          <>
            {[310, 610, 900].map((cx) => (
              <g key={cx} transform={`translate(${cx}, 10)`}>
                <circle cx="6" cy="2" r="2.6" fill="var(--ng-accent)" />
                <circle cx="9.8" cy="5" r="2.6" fill="var(--ng-accent)" />
                <circle cx="8.4" cy="9.2" r="2.6" fill="var(--ng-accent)" />
                <circle cx="3.6" cy="9.2" r="2.6" fill="var(--ng-accent)" />
                <circle cx="2.2" cy="5" r="2.6" fill="var(--ng-accent)" />
                <circle cx="6" cy="6" r="2" fill="var(--ng-gold)" />
              </g>
            ))}
          </>
        )}
        {season === 'verano' && (
          <>
            <circle cx="320" cy="14" r="5" fill="#E6A946" />
            <path d="M580 18q10-6 20 0t20 0" stroke="#C45D44" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="910" cy="14" r="4.5" fill="#E6A946" />
          </>
        )}
        {season === 'otono' && (
          <>
            {[315, 615, 905].map((cx) => (
              <path
                key={cx}
                d={`M${cx} 9l2 4.5 5-.7-2.4 4.2 3.8 3-4.8 1 1 4-4.6-1.8-4.6 1.8 1-4-4.8-1 3.8-3-2.4-4.2 5 .7L${cx} 9z`}
                fill="var(--ng-gold)"
              />
            ))}
          </>
        )}
      </svg>
    </div>
  );
});

interface SeasonalGreetingContent {
  kicker: string;
  headlineWithName: (name: string) => string;
  headlineGuest: string;
  messages: string[];
  ctaLabel: string;
  nextLabel: string;
}

const SEASONAL_GREETINGS: Record<ResolvedSeason, SeasonalGreetingContent> = {
  navidad: {
    kicker: 'Despedida de temporada · Edición Navidad',
    headlineWithName: (name) => `¡Feliz Navidad, ${name}! Que cada detalle brille contigo`,
    headlineGuest: '¡Feliz Navidad! Que cada detalle ilumine tus fiestas',
    messages: [
      'En Nissy Glow preparamos cada pedido con cariño para que sorprendas a quienes más quieres o te regales un momento especial bajo las luces de diciembre.',
      'Deseamos que esta Navidad esté llena de paz, abrazos cálidos en familia y pequeños detalles kawaii y de belleza que te hagan sonreír.',
      '¿Buscas el regalo perfecto? Cada artículo de nuestra tienda viaja protegido y listo para llenar de magia tu arbolito en Honduras.',
    ],
    ctaLabel: 'Ver regalos navideños',
    nextLabel: 'Otro deseo navideño',
  },
  aniversario: {
    kicker: 'Aniversario Nissy Glow · 5 de Mayo',
    headlineWithName: (name) => `¡Gracias por celebrar nuestro Aniversario, ${name}!`,
    headlineGuest: '¡Celebramos nuestro Aniversario este 5 de Mayo contigo!',
    messages: [
      'Hoy celebramos nuestro aniversario lleno de confeti, gratitud y promociones especiales. Usa el cupón NISSY5MAYO para 15% de descuento en tu compra.',
      'Cada pedido que haces en nuestra tienda online hace crecer este sueño en Honduras. ¡Aprovecha también nuestro 10% adicional llevando 2 o más artículos!',
      '¿Compras desde L 600? También puedes usar el cupón GLOW5ANIV y ahorrar L 100.00 directos en tu carrito.',
    ],
    ctaLabel: 'Ver ofertas de Aniversario',
    nextLabel: 'Ver otro beneficio',
  },
  san_valentin: {
    kicker: 'Mensaje de temporada · San Valentín',
    headlineWithName: (name) => `Con todo nuestro cariño para ti, ${name}`,
    headlineGuest: 'Detalles pensados para celebrar el amor y la amistad',
    messages: [
      'Regalar un detalle bonito también es una forma de decir te quiero: fragancias, peluches y cuidado personal elegidos con amor.',
      'Consiéntete hoy con tu rutina favorita o arma una cajita especial para esa persona inolvidable.',
    ],
    ctaLabel: 'Explorar detalles',
    nextLabel: 'Otro mensaje',
  },
  padre: {
    kicker: 'Especial Día del Padre · 19 de Marzo',
    headlineWithName: (name) => `¡Feliz Día del Padre! Sorpréndelo hoy, ${name}`,
    headlineGuest: 'Detalles especiales para celebrar a papá en su día',
    messages: [
      'Este 19 de marzo celebramos a papá en Honduras con detalles prácticos, cuidado personal y regalos pensados con admiración.',
      'Elige ese detalle útil y elegante que le demuestre cuánto valoras todo su esfuerzo diario.',
    ],
    ctaLabel: 'Ver regalos para papá',
    nextLabel: 'Otro mensaje',
  },
  primavera: {
    kicker: 'Mensaje de temporada · Primavera',
    headlineWithName: (name) => `Renueva tu brillo esta primavera, ${name}`,
    headlineGuest: 'Colores frescos y cuidado suave para florecer cada día',
    messages: [
      'La temporada más alegre llega con tonos pastel, skincare refrescante y accesorios llenos de vida para tu día a día.',
      'Cada pequeño cuidado diario es una forma linda de florecer a tu propio ritmo.',
    ],
    ctaLabel: 'Ver novedades',
    nextLabel: 'Otro mensaje',
  },
  madres: {
    kicker: 'Mensaje especial · Día de la Madre',
    headlineWithName: (name) => `Un abrazo lleno de gratitud para ti, ${name}`,
    headlineGuest: 'Homenaje a quienes nos regalan amor incondicional',
    messages: [
      'Celebra a mamá con aromas suaves, detalles de autocuidado y regalos preparados especialmente para consentirla como merece.',
      'Porque cada gesto de cariño se recuerda siempre, aquí encuentras ese detalle único para agradecerle todo.',
    ],
    ctaLabel: 'Regalos para mamá',
    nextLabel: 'Otro mensaje',
  },
  verano: {
    kicker: 'Mensaje de temporada · Verano',
    headlineWithName: (name) => `¡Brilla bajo el sol de verano, ${name}!`,
    headlineGuest: 'Frescura, protección y estilo radiante para días soleados',
    messages: [
      'Lleva contigo lo esencial para tus paseos y días de calor: envases de viaje, brumas refrescantes y accesorios llenos de color.',
      'Disfruta la temporada con una rutina ligera, fresca y práctica adonde vayas.',
    ],
    ctaLabel: 'Ver esenciales',
    nextLabel: 'Otro mensaje',
  },
  novia: {
    kicker: 'Especial Día de la Novia · 1 de Agosto',
    headlineWithName: (name) => `Detalles que enamoran hoy, ${name}`,
    headlineGuest: 'Celebramos el Día de la Novia con sorpresas románticas',
    messages: [
      'Sorprende a tu novia con detalles coquette, fragancias dulces, peluches y sets de belleza empacados con cariño.',
      'Un pequeño detalle inesperado convierte cualquier día en un recuerdo hermoso.',
    ],
    ctaLabel: 'Elegir sorpresa',
    nextLabel: 'Otro mensaje',
  },
  nino: {
    kicker: 'Especial Día del Niño · 10 de Septiembre',
    headlineWithName: (name) => `¡Feliz Día del Niño! Celebra con alegría, ${name}`,
    headlineGuest: 'Globos, confeti, escuela y sonrisas este Día del Niño',
    messages: [
      'Este 10 de septiembre celebramos la niñez en Honduras con peluches kawaii, útiles escolares divertidos y sorpresas llenas de color.',
      'Regala ilusión, mochilas, libretas y detalles tiernos para llenar su día de juegos y sonrisas.',
    ],
    ctaLabel: 'Ver sorpresas kawaii',
    nextLabel: 'Otro mensaje',
  },
  maestro: {
    kicker: 'Especial Día del Maestro · 17 de Septiembre',
    headlineWithName: (name) => `Gracias por inspirar cada día, ${name}`,
    headlineGuest: 'Homenaje especial a quienes enseñan con vocación',
    messages: [
      'Este 17 de septiembre agradecemos a los maestros de Honduras su paciencia, entrega y cariño en cada aula.',
      'Encuentra agendas, tazas, útiles elegantes y sets de cuidado personal para agradecerles su labor.',
    ],
    ctaLabel: 'Regalos para maestros',
    nextLabel: 'Otro mensaje',
  },
  novio: {
    kicker: 'Especial Día del Novio · 3 de Octubre',
    headlineWithName: (name) => `Sorpréndelo este Día del Novio, ${name}`,
    headlineGuest: 'Detalles azules y regalos especiales para celebrar al novio',
    messages: [
      'El 3 de octubre es el momento ideal para consentirlo con cuidado personal, accesorios y detalles acompañados de un toque azul.',
      'Arma un regalo inolvidable desde tu celular y recíbelo listo para entregar.',
    ],
    ctaLabel: 'Regalos para él',
    nextLabel: 'Otro mensaje',
  },
  otono: {
    kicker: 'Mensaje de temporada · Otoño',
    headlineWithName: (name) => `Calidez y estilo acogedor para ti, ${name}`,
    headlineGuest: 'Tonos cálidos y cuidado nutritivo para esta temporada',
    messages: [
      'Consiente tu piel y tu hogar con detalles en tonos cálidos que hacen cada tarde más acogedora.',
      'Pequeños gustos diarios para disfrutar con calma esta temporada.',
    ],
    ctaLabel: 'Explorar catálogo',
    nextLabel: 'Otro mensaje',
  },
  clasico: {
    kicker: 'Nissy Glow · Contigo todo el año',
    headlineWithName: (name) => `Gracias por visitarnos, ${name}`,
    headlineGuest: 'Detalles que iluminan tu estilo todos los días',
    messages: [
      'Descubre belleza, cuidado personal, accesorios y detalles únicos con envío seguro a todo Honduras.',
      'Cada producto está seleccionado pensando en tu estilo y en los momentos especiales que quieres regalar.',
    ],
    ctaLabel: 'Explorar catálogo',
    nextLabel: 'Otro mensaje',
  },
};

interface SeasonalBottomGreetingProps {
  season: ResolvedSeason;
  storeName: string;
  userName?: string;
  onExplore: () => void;
}

/**
 * Compact personalized seasonal greeting card placed at the bottom of the Home view.
 */
export const SeasonalBottomGreeting: React.FC<SeasonalBottomGreetingProps> = React.memo(({
  season,
  storeName,
  userName,
  onExplore,
}) => {
  const [messageIndex, setMessageIndex] = useState(0);
  const content = SEASONAL_GREETINGS[season] || SEASONAL_GREETINGS.clasico;
  const cleanName = userName?.trim() || '';
  const headline = cleanName ? content.headlineWithName(cleanName) : content.headlineGuest;
  const activeMessage = content.messages[messageIndex % content.messages.length];

  return (
    <section aria-label="Mensaje de temporada" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div
        className="relative overflow-hidden rounded-2xl border border-[var(--ng-gold-border)]/75 px-6 py-7 sm:px-10 sm:py-8"
        style={{
          background:
            season === 'navidad'
              ? 'linear-gradient(135deg, var(--ng-tint) 0%, #FFFDFD 55%, var(--ng-tint-soft) 100%)'
              : 'linear-gradient(135deg, var(--ng-tint) 0%, var(--ng-bg) 55%, var(--ng-tint-soft) 100%)',
        }}
      >
        <div aria-hidden="true" className="pointer-events-none absolute top-3 left-4 text-[var(--ng-gold)] opacity-85">
          <span className="inline-block ng-float-gentle">
            {season === 'nino' ? (
              <BalloonGlyph size={14} />
            ) : season === 'maestro' ? (
              <PencilGlyph size={15} />
            ) : season === 'aniversario' ? (
              <BalloonGlyph size={14} />
            ) : (
              <SunSparkGlyph size={16} />
            )}
          </span>
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute top-4 right-5 flex items-center gap-2.5 text-[var(--ng-gold)]">
          <span className="inline-block text-[var(--ng-accent)]/75 ng-float-gentle" style={{animationDuration: '4.2s'}}>
            {season === 'navidad' ? (
              <SnowflakeGlyph size={18} />
            ) : season === 'san_valentin' || season === 'novia' || season === 'novio' ? (
              <HeartGlyph size={16} />
            ) : season === 'otono' ? (
              <LeafGlyph size={18} />
            ) : season === 'nino' ? (
              <CrayonGlyph size={16} />
            ) : season === 'maestro' ? (
              <PencilGlyph size={16} />
            ) : season === 'aniversario' || season === 'padre' ? (
              <StarGlyph size={17} />
            ) : (
              <PetalGlyph size={16} />
            )}
          </span>
          <span className="inline-block ng-light-twinkle" style={{animationDelay: '0.6s'}}>
            <SunSparkGlyph size={18} />
          </span>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
              <span>{content.kicker}</span>
              <span aria-hidden="true" className="text-[var(--ng-gold)]">·</span>
              <span className="text-[var(--ng-muted)] normal-case tracking-normal font-medium">{storeName}</span>
            </div>

            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--ng-ink)] text-balance leading-snug">
              {headline}
            </h2>

            <p className="text-sm text-[var(--ng-muted)] leading-relaxed">{activeMessage}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {content.messages.length > 1 && (
              <button
                type="button"
                onClick={() => setMessageIndex((prev) => (prev + 1) % content.messages.length)}
                className="rounded-xl border border-[var(--ng-gold-border)] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {content.nextLabel}
              </button>
            )}
            <button
              type="button"
              onClick={onExplore}
              className="rounded-xl bg-[var(--ng-accent)] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--ng-accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {content.ctaLabel}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});
