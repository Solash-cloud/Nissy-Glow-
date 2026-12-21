import type {Coupon, QuantityPromo, ResolvedSeason, SeasonalThemeMode} from '../types';

export const VALID_SEASONAL_MODES: readonly SeasonalThemeMode[] = [
  'auto',
  'clasico',
  'navidad',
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
] as const;

export function normalizeSeasonalMode(value: unknown): SeasonalThemeMode {
  if (typeof value === 'string' && (VALID_SEASONAL_MODES as readonly string[]).includes(value)) {
    return value as SeasonalThemeMode;
  }
  return 'auto';
}

/**
 * Resolves the active seasonal theme.
 * In 'auto' mode, matches the Honduras & Nissy Glow calendar dates cleanly
 * without overlapping date windows.
 */
export function resolveSeasonalTheme(
  mode?: SeasonalThemeMode | string | null,
  date: Date = new Date()
): ResolvedSeason {
  const normalized = normalizeSeasonalMode(mode);
  if (normalized !== 'auto') {
    return normalized;
  }

  const month = date.getMonth() + 1; // 1..12
  const day = date.getDate(); // 1..31

  // Navidad: 15 de noviembre al 7 de enero
  if ((month === 11 && day >= 15) || month === 12 || (month === 1 && day <= 7)) {
    return 'navidad';
  }
  // San Valentín: 1 al 16 de febrero
  if (month === 2 && day >= 1 && day <= 16) {
    return 'san_valentin';
  }
  // Día del Padre (Honduras - 19 de marzo): 14 al 20 de marzo
  if (month === 3 && day >= 14 && day <= 20) {
    return 'padre';
  }
  // Primavera: 21 de marzo al 30 de abril
  if ((month === 3 && day >= 21) || month === 4) {
    return 'primavera';
  }
  // Aniversario Nissy Glow (5 de mayo): 1 al 6 de mayo
  if (month === 5 && day >= 1 && day <= 6) {
    return 'aniversario';
  }
  // Día de la Madre (Honduras - segundo domingo de mayo): 7 al 20 de mayo
  if (month === 5 && day >= 7 && day <= 20) {
    return 'madres';
  }
  // Día de la Novia (1 de agosto): 1 al 2 de agosto
  if (month === 8 && day >= 1 && day <= 2) {
    return 'novia';
  }
  // Verano: 15 de junio al 31 de agosto
  if ((month === 6 && day >= 15) || month === 7 || month === 8) {
    return 'verano';
  }
  // Día del Niño (Honduras - 10 de septiembre): 6 al 12 de septiembre
  if (month === 9 && day >= 6 && day <= 12) {
    return 'nino';
  }
  // Día del Maestro (Honduras - 17 de septiembre): 14 al 20 de septiembre
  if (month === 9 && day >= 14 && day <= 20) {
    return 'maestro';
  }
  // Día del Novio (3 de octubre): 1 al 5 de octubre
  if (month === 10 && day >= 1 && day <= 5) {
    return 'novio';
  }
  // Otoño: 15 de octubre al 2 de noviembre
  if ((month === 10 && day >= 15) || (month === 11 && day <= 2)) {
    return 'otono';
  }

  return 'clasico';
}

export type HeaderDecorKind =
  | 'none'
  | 'lights'
  | 'fairy_warm'
  | 'bunting_party'
  | 'bunting_school'
  | 'bunting_gentleman'
  | 'hearts_garland'
  | 'floral_garland'
  | 'leaf_garland';

export type AtmosphereKind =
  | 'none'
  | 'snow'
  | 'hearts'
  | 'petals'
  | 'petals_blue'
  | 'sun'
  | 'leaves'
  | 'confetti_party'
  | 'confetti_school'
  | 'confetti_royal';

export interface SeasonalThemeMeta {
  id: ResolvedSeason;
  label: string;
  shortTag: string;
  dateNote: string;
  heroKicker: string;
  heroSeasonalSubtitle: string;
  splashTagline: string;
  mascotBadge: string;
  mascotTitle: string;
  footerLabel: string;
  themeColor: string;
  swatchColors: [string, string, string];
  headerDecorKind: HeaderDecorKind;
  atmosphereKind: AtmosphereKind;
  badgeEmojiLabel: string;
}

export const ANNIVERSARY_COUPONS: (Coupon & {badge: string; headline: string})[] = [
  {
    id: 'NISSY5MAYO',
    code: 'NISSY5MAYO',
    discountType: 'percent',
    value: 15,
    minSubtotal: 0,
    active: true,
    expiresAt: '',
    usageCount: 0,
    badge: '15% OFF',
    headline: '15% de descuento en toda la tienda por nuestro Aniversario 5 de Mayo',
  },
  {
    id: 'GLOW5ANIV',
    code: 'GLOW5ANIV',
    discountType: 'fixed',
    value: 100,
    minSubtotal: 600,
    active: true,
    expiresAt: '',
    usageCount: 0,
    badge: 'L 100 OFF',
    headline: 'L 100.00 de descuento en pedidos desde L 600.00',
  },
];

export const ANNIVERSARY_QUANTITY_PROMO: QuantityPromo = {
  id: 'qp-aniv-5mayo',
  name: 'Especial Aniversario 5 de Mayo (2+ productos)',
  minQuantity: 2,
  discountPercent: 10,
  categoryId: 'all',
  active: true,
};

export const SEASONAL_THEME_META: Record<ResolvedSeason, SeasonalThemeMeta> = {
  clasico: {
    id: 'clasico',
    label: 'Clásico Nissy Glow',
    shortTag: 'Estilo Clásico',
    dateNote: 'Todo el año',
    heroKicker: 'Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Detalles que iluminan tu estilo',
    splashTagline: 'Belleza, cuidado personal y detalles que iluminan tu estilo',
    mascotBadge: 'Ayudante IA de Nissy Glow',
    mascotTitle: 'Hola, soy Nissy — tu ayudante virtual',
    footerLabel: 'Honduras (L)',
    themeColor: '#F7CEDB',
    swatchColors: ['#F7CEDB', '#3A272E', '#C59B5F'],
    headerDecorKind: 'none',
    atmosphereKind: 'none',
    badgeEmojiLabel: 'Estilo clásico',
  },
  navidad: {
    id: 'navidad',
    label: 'Navidad',
    shortTag: 'Edición Navidad',
    dateNote: '15 nov – 7 ene',
    heroKicker: 'Edición Navidad · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Regalos, brillo y detalles especiales para esta Navidad',
    splashTagline: 'Edición Navidad · Regalos y detalles que iluminan tus fiestas',
    mascotBadge: 'Ayudante Navideña de Nissy Glow',
    mascotTitle: '¡Felices fiestas! Soy Nissy — tu ayudante navideña',
    footerLabel: 'Edición Navidad · Honduras (L)',
    themeColor: '#F7CEDB',
    swatchColors: ['#F7CEDB', '#3A272E', '#C59B5F'],
    headerDecorKind: 'lights',
    atmosphereKind: 'snow',
    badgeEmojiLabel: 'Navidad',
  },
  san_valentin: {
    id: 'san_valentin',
    label: 'San Valentín',
    shortTag: 'Edición San Valentín',
    dateNote: '1 – 16 feb',
    heroKicker: 'Edición San Valentín · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Detalles románticos y regalos pensados con cariño',
    splashTagline: 'Edición San Valentín · Detalles con amor para regalar o consentirte',
    mascotBadge: 'Ayudante de San Valentín',
    mascotTitle: 'Hola, soy Nissy — encuentra el regalo ideal',
    footerLabel: 'Edición San Valentín · Honduras (L)',
    themeColor: '#B03052',
    swatchColors: ['#B03052', '#E598B2', '#FFF4F7'],
    headerDecorKind: 'hearts_garland',
    atmosphereKind: 'hearts',
    badgeEmojiLabel: 'San Valentín',
  },
  padre: {
    id: 'padre',
    label: 'Día del Padre',
    shortTag: 'Especial Día del Padre',
    dateNote: '14 – 20 mar (19 mar HN)',
    heroKicker: 'Especial Día del Padre · 19 de Marzo · Honduras',
    heroSeasonalSubtitle: 'Regalos con estilo y detalles para consentir al mejor papá',
    splashTagline: 'Especial Día del Padre · Detalles pensados para sorprender a papá',
    mascotBadge: 'Especial Día del Padre',
    mascotTitle: 'Hola, soy Nissy — armemos el regalo perfecto para papá',
    footerLabel: 'Día del Padre · Honduras (L)',
    themeColor: '#24466E',
    swatchColors: ['#24466E', '#C59B5F', '#F4F7FB'],
    headerDecorKind: 'bunting_gentleman',
    atmosphereKind: 'confetti_royal',
    badgeEmojiLabel: 'Día del Padre',
  },
  primavera: {
    id: 'primavera',
    label: 'Primavera',
    shortTag: 'Edición Primavera',
    dateNote: '21 mar – 30 abr',
    heroKicker: 'Edición Primavera · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Tonos frescos, cuidado floral y energía de temporada',
    splashTagline: 'Edición Primavera · Frescura y belleza para renovar tu rutina',
    mascotBadge: 'Ayudante de Primavera',
    mascotTitle: 'Hola, soy Nissy — descubre las novedades de primavera',
    footerLabel: 'Edición Primavera · Honduras (L)',
    themeColor: '#C25970',
    swatchColors: ['#C25970', '#4A7C64', '#F8ECEF'],
    headerDecorKind: 'floral_garland',
    atmosphereKind: 'petals',
    badgeEmojiLabel: 'Primavera',
  },
  aniversario: {
    id: 'aniversario',
    label: 'Aniversario Nissy Glow (5 de Mayo)',
    shortTag: 'Aniversario · 5 de Mayo',
    dateNote: '1 – 6 may (5 de mayo)',
    heroKicker: '¡Feliz Aniversario! · 5 de Mayo · Cupones y Descuentos',
    heroSeasonalSubtitle: 'Celebramos nuestro aniversario con confeti, regalos y descuentos especiales',
    splashTagline: '¡Aniversario Nissy Glow · 5 de Mayo! Confeti, cupones y promos para ti',
    mascotBadge: 'Fiesta de Aniversario · 5 de Mayo',
    mascotTitle: '¡Estamos de Aniversario! Soy Nissy — aprovecha los cupones del 5 de mayo',
    footerLabel: 'Aniversario 5 de Mayo · Honduras (L)',
    themeColor: '#B83B67',
    swatchColors: ['#B83B67', '#D4A446', '#FFF5F8'],
    headerDecorKind: 'bunting_party',
    atmosphereKind: 'confetti_party',
    badgeEmojiLabel: 'Aniversario 5M',
  },
  madres: {
    id: 'madres',
    label: 'Día de la Madre',
    shortTag: 'Especial Día de la Madre',
    dateNote: '7 – 20 may',
    heroKicker: 'Especial Día de la Madre · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Un homenaje lleno de flores y detalles para consentir a mamá',
    splashTagline: 'Especial Día de la Madre · Regalos que abrazan con cariño',
    mascotBadge: 'Especial Día de la Madre',
    mascotTitle: 'Hola, soy Nissy — armemos el regalo perfecto para mamá',
    footerLabel: 'Especial Día de la Madre · Honduras (L)',
    themeColor: '#9C456A',
    swatchColors: ['#9C456A', '#C59B5F', '#FCF5F9'],
    headerDecorKind: 'floral_garland',
    atmosphereKind: 'petals',
    badgeEmojiLabel: 'Día de la Madre',
  },
  verano: {
    id: 'verano',
    label: 'Verano',
    shortTag: 'Edición Verano',
    dateNote: '15 jun – 31 ago',
    heroKicker: 'Edición Verano · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Glow radiante, frescura y esenciales para días soleados',
    splashTagline: 'Edición Verano · Brillo, frescura y estilo bajo el sol',
    mascotBadge: 'Ayudante de Verano',
    mascotTitle: 'Hola, soy Nissy — tus esenciales de verano te esperan',
    footerLabel: 'Edición Verano · Honduras (L)',
    themeColor: '#C45D44',
    swatchColors: ['#C45D44', '#D49B43', '#FFF9F0'],
    headerDecorKind: 'fairy_warm',
    atmosphereKind: 'sun',
    badgeEmojiLabel: 'Verano',
  },
  novia: {
    id: 'novia',
    label: 'Día de la Novia',
    shortTag: 'Especial Día de la Novia',
    dateNote: '1 – 2 ago (1 ago)',
    heroKicker: 'Especial Día de la Novia · 1 de Agosto · Honduras',
    heroSeasonalSubtitle: 'Flores, lazos coquette y sorpresas románticas para ella',
    splashTagline: 'Día de la Novia · Detalles lindos que enamoran a primera vista',
    mascotBadge: 'Especial Día de la Novia',
    mascotTitle: 'Hola, soy Nissy — elige una sorpresa hermosa para tu novia',
    footerLabel: 'Día de la Novia · Honduras (L)',
    themeColor: '#C74375',
    swatchColors: ['#C74375', '#F3B4CA', '#FFF5F8'],
    headerDecorKind: 'floral_garland',
    atmosphereKind: 'petals',
    badgeEmojiLabel: 'Día de la Novia',
  },
  nino: {
    id: 'nino',
    label: 'Día del Niño',
    shortTag: 'Especial Día del Niño',
    dateNote: '6 – 12 sep (10 sep HN)',
    heroKicker: '¡Feliz Día del Niño! · 10 de Septiembre · Honduras',
    heroSeasonalSubtitle: 'Confeti, globos, peluches y detalles llenos de alegría infantil',
    splashTagline: '¡Feliz Día del Niño! Confeti, colores y regalos mágicos para disfrutar',
    mascotBadge: 'Fiesta del Día del Niño',
    mascotTitle: '¡Feliz Día del Niño! Soy Nissy — descubre sorpresas coloridas y kawaii',
    footerLabel: 'Día del Niño · Honduras (L)',
    themeColor: '#D84D6B',
    swatchColors: ['#D84D6B', '#2B6CB0', '#E9A825'],
    headerDecorKind: 'bunting_party',
    atmosphereKind: 'confetti_party',
    badgeEmojiLabel: 'Día del Niño',
  },
  maestro: {
    id: 'maestro',
    label: 'Día del Maestro',
    shortTag: 'Especial Día del Maestro',
    dateNote: '14 – 20 sep (17 sep HN)',
    heroKicker: 'Especial Día del Maestro · 17 de Septiembre · Honduras',
    heroSeasonalSubtitle: 'Celebramos con gratitud a quienes enseñan e inspiran cada día',
    splashTagline: 'Especial Día del Maestro · Detalles bonitos para agradecer su vocación',
    mascotBadge: 'Especial Día del Maestro',
    mascotTitle: 'Hola, soy Nissy — encontremos un detalle lindo para tu profe favorito',
    footerLabel: 'Día del Maestro · Honduras (L)',
    themeColor: '#8F3442',
    swatchColors: ['#8F3442', '#235948', '#C99A49'],
    headerDecorKind: 'bunting_school',
    atmosphereKind: 'confetti_school',
    badgeEmojiLabel: 'Día del Maestro',
  },
  novio: {
    id: 'novio',
    label: 'Día del Novio',
    shortTag: 'Especial Día del Novio',
    dateNote: '1 – 5 oct (3 oct)',
    heroKicker: 'Especial Día del Novio · 3 de Octubre · Honduras',
    heroSeasonalSubtitle: 'Flores azules, regalos y detalles especiales para sorprenderlo',
    splashTagline: 'Día del Novio · Flores azules y detalles pensados para él',
    mascotBadge: 'Especial Día del Novio',
    mascotTitle: 'Hola, soy Nissy — armemos una sorpresa con detalles azules para tu novio',
    footerLabel: 'Día del Novio · Honduras (L)',
    themeColor: '#235789',
    swatchColors: ['#235789', '#74A8D8', '#EFF6FC'],
    headerDecorKind: 'bunting_gentleman',
    atmosphereKind: 'petals_blue',
    badgeEmojiLabel: 'Día del Novio',
  },
  otono: {
    id: 'otono',
    label: 'Otoño',
    shortTag: 'Edición Otoño',
    dateNote: '15 oct – 2 nov',
    heroKicker: 'Edición Otoño · Tienda Oficial · Honduras',
    heroSeasonalSubtitle: 'Tonos cálidos, cuidado nutritivo y detalles acogedores',
    splashTagline: 'Edición Otoño · Calidez y elegancia para tu día a día',
    mascotBadge: 'Ayudante de Otoño',
    mascotTitle: 'Hola, soy Nissy — descubre los tonos cálidos de temporada',
    footerLabel: 'Edición Otoño · Honduras (L)',
    themeColor: '#9A4C46',
    swatchColors: ['#9A4C46', '#B87A3D', '#FDF7F1'],
    headerDecorKind: 'leaf_garland',
    atmosphereKind: 'leaves',
    badgeEmojiLabel: 'Otoño',
  },
};

export interface SeasonalAdminOption {
  value: SeasonalThemeMode;
  label: string;
  description: string;
  swatches: [string, string, string];
}

export const SEASONAL_ADMIN_OPTIONS: SeasonalAdminOption[] = [
  {
    value: 'auto',
    label: 'Automático según calendario',
    description:
      'Activa automáticamente cada festividad según su fecha (Navidad, San Valentín, Padre, Primavera, Aniversario 5 May, Madres, Verano, Novia, Niño, Maestro, Novio, Otoño).',
    swatches: ['#B83B67', '#24466E', '#D4A446'],
  },
  {
    value: 'aniversario',
    label: 'Aniversario · 5 de Mayo',
    description: 'Persianitas de cumpleaños, confeti multicolor, pastel festivo, cupones y descuentos.',
    swatches: ['#B83B67', '#D4A446', '#FFF5F8'],
  },
  {
    value: 'navidad',
    label: 'Navidad (15 nov – 7 ene)',
    description: 'Luces cálidas rosadas y doradas, copos de nieve y detalles navideños.',
    swatches: ['#F7CEDB', '#3A272E', '#C59B5F'],
  },
  {
    value: 'san_valentin',
    label: 'San Valentín (1 – 16 feb)',
    description: 'Guirnalda de corazones, pétalos románticos y rosa elegante.',
    swatches: ['#B03052', '#E598B2', '#FFF4F7'],
  },
  {
    value: 'padre',
    label: 'Día del Padre (19 mar HN)',
    description: 'Banderines azul y oro, confeti festivo y fondo elegante de corbatas y regalos.',
    swatches: ['#24466E', '#C59B5F', '#F4F7FB'],
  },
  {
    value: 'primavera',
    label: 'Primavera (21 mar – 30 abr)',
    description: 'Guirnalda floral pastel, pétalos suaves y mariposas en el fondo.',
    swatches: ['#C25970', '#4A7C64', '#F8ECEF'],
  },
  {
    value: 'madres',
    label: 'Día de la Madre (7 – 20 may)',
    description: 'Orquídeas, guirnalda floral dorada y detalles con amor para mamá.',
    swatches: ['#9C456A', '#C59B5F', '#FCF5F9'],
  },
  {
    value: 'verano',
    label: 'Verano (15 jun – 31 ago)',
    description: 'Luces cálidas de terraza, sol radiante y brisa veraniega.',
    swatches: ['#C45D44', '#D49B43', '#FFF9F0'],
  },
  {
    value: 'novia',
    label: 'Día de la Novia (1 ago)',
    description: 'Rosas coquette, guirnalda de lazos y perlas, pétalos rosados.',
    swatches: ['#C74375', '#F3B4CA', '#FFF5F8'],
  },
  {
    value: 'nino',
    label: 'Día del Niño (10 sep HN)',
    description: 'Persianitas de colores, confeti alegre, globos y rehiletes.',
    swatches: ['#D84D6B', '#2B6CB0', '#E9A825'],
  },
  {
    value: 'maestro',
    label: 'Día del Maestro (17 sep HN)',
    description: 'Persianitas escolares tricolores, confeti dorado, manzanas y libros.',
    swatches: ['#8F3442', '#235948', '#C99A49'],
  },
  {
    value: 'novio',
    label: 'Día del Novio (3 oct)',
    description: 'Banderines azul zafiro, flores azules y detalles pensados para él.',
    swatches: ['#235789', '#74A8D8', '#EFF6FC'],
  },
  {
    value: 'otono',
    label: 'Otoño (15 oct – 2 nov)',
    description: 'Guirnalda de hojitas otoñales, terracota cálido y hojas doradas.',
    swatches: ['#9A4C46', '#B87A3D', '#FDF7F1'],
  },
  {
    value: 'clasico',
    label: 'Clásico Nissy Glow',
    description: 'El estilo rosa pastel, cacao y oro original durante todo el año.',
    swatches: ['#F7CEDB', '#3A272E', '#C59B5F'],
  },
];

export function getSeasonalThemeMeta(season: ResolvedSeason): SeasonalThemeMeta {
  return SEASONAL_THEME_META[season] || SEASONAL_THEME_META.clasico;
}
