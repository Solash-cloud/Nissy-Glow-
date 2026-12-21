import type {Category, SpecialCollection} from '../types';

export const CORE_14_CATEGORIES: Category[] = [
  {
    id: 'cat-belleza',
    name: 'Maquillaje y cosméticos',
    slug: 'maquillaje-y-cosmeticos',
    subcategories: [
      'Labiales y gloss',
      'Ojos y pestañas',
      'Cejas',
      'Rostro',
      'Brochas y esponjas',
      'Sets de maquillaje',
    ],
    order: 1,
  },
  {
    id: 'cat-unas',
    name: 'Uñas y manicura',
    slug: 'unas-y-manicura',
    subcategories: [
      'Uñas postizas',
      'Esmaltes y gel',
      'Stickers y decoración',
      'Limas y herramientas',
      'Cuidado de cutículas',
    ],
    order: 2,
  },
  {
    id: 'cat-cabello',
    name: 'Cabello',
    slug: 'cabello',
    subcategories: [
      'Pinzas, lazos y scrunchies',
      'Cepillos y peines',
      'Tratamientos y mascarillas',
      'Accesorios de peinado',
      'Planchas y rizadores',
    ],
    order: 3,
  },
  {
    id: 'cat-cuidado',
    name: 'Belleza y cuidado personal',
    slug: 'belleza-y-cuidado-personal',
    subcategories: [
      'Skincare facial',
      'Mascarillas y parches',
      'Rodillos y gua sha',
      'Cremas e hidratantes',
      'Higiene personal',
      'Accesorios de depilación',
    ],
    order: 4,
  },
  {
    id: 'cat-perfumeria',
    name: 'Perfumería y fragancias',
    slug: 'perfumeria-y-fragancias',
    subcategories: [
      'Perfumes y lociones',
      'Body mist',
      'Aromas árabes y virales',
      'Sets de fragancias',
      'Decants y bolsillo',
    ],
    order: 5,
  },
  {
    id: 'cat-accesorios',
    name: 'Moda y accesorios',
    slug: 'moda-y-accesorios',
    subcategories: [
      'Fajas y moldeadores',
      'Espejos de bolsillo',
      'Llaveros y dijes',
      'Lentes y gorras',
      'Accesorios de moda',
    ],
    order: 6,
  },
  {
    id: 'cat-bolsos',
    name: 'Bolsos y carteras',
    slug: 'bolsos-y-carteras',
    subcategories: [
      'Cosmetiqueras',
      'Carteras y billeteras',
      'Mochilas y loncheras',
      'Bolsos de mano',
      'Organizadores de viaje',
    ],
    order: 7,
  },
  {
    id: 'cat-joyeria',
    name: 'Joyería y bisutería',
    slug: 'joyeria-y-bisuteria',
    subcategories: [
      'Aritos y aretes',
      'Acero inoxidable',
      'Collares y cadenas',
      'Pulseras y brazaletes',
      'Anillos',
      'Sets de joyería',
    ],
    order: 8,
  },
  {
    id: 'cat-juguetes',
    name: 'Juguetes y peluches',
    slug: 'juguetes-y-peluches',
    subcategories: [
      'Peluches kawaii',
      'Bloques y legos',
      'Figuras coleccionables',
      'Bebés y juegos',
      'Didácticos y regalos',
    ],
    order: 9,
  },
  {
    id: 'cat-regalos',
    name: 'Regalos y detalles',
    slug: 'regalos-y-detalles',
    subcategories: [
      'Cajas de regalo',
      'Detalles de temporada',
      'Snacks y dulces asiáticos',
      'Papelería y escolar',
      'Tarjetas y envolturas',
    ],
    order: 10,
  },
  {
    id: 'cat-hogar',
    name: 'Hogar y decoración',
    slug: 'hogar-y-decoracion',
    subcategories: [
      'Luces decorativas',
      'Velas y aromas',
      'Organizadores de tocador',
      'Decoración kawaii',
      'Textiles y ambiente',
    ],
    order: 11,
  },
  {
    id: 'cat-cocina',
    name: 'Cocina y utensilios',
    slug: 'cocina-y-utensilios',
    subcategories: [
      'Tazas y termos',
      'Loncheras y envases',
      'Utensilios prácticos',
      'Repostería y bebidas',
    ],
    order: 12,
  },
  {
    id: 'cat-salud',
    name: 'Salud y bienestar',
    slug: 'salud-y-bienestar',
    subcategories: [
      'Relajación y masajes',
      'Cuidado diario',
      'Monitores y bienestar',
      'Vitaminas y bienestar',
    ],
    order: 13,
  },
  {
    id: 'cat-handmade',
    name: 'Nissy Glow Handmade',
    slug: 'nissy-glow-handmade',
    subcategories: [
      'Hecho a mano',
      'Pulseras artesanales',
      'Lazitos y accesorios',
      'Detalles personalizados',
      'Edición artesanal',
    ],
    order: 14,
  },
  {
    id: 'cat-calzado',
    name: 'Calzado',
    slug: 'calzado',
    subcategories: [
      'Tenis y deportivos',
      'Sandalias y plataformas',
      'Tacones y vestidores',
      'Botas y botines',
      'Flats y mocasines',
      'Calzado casual',
    ],
    order: 15,
  },
];

export const DEFAULT_SPECIAL_COLLECTIONS: SpecialCollection[] = [
  {
    id: 'col-anime',
    name: 'Anime',
    slug: 'anime',
    description: 'Figuras, accesorios, detalles y coleccionables inspirados en tus series de anime.',
    accentColor: '#7C3AED',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 1,
  },
  {
    id: 'col-sanrio',
    name: 'Sanrio',
    slug: 'sanrio',
    description: 'Todo el universo Sanrio: Kuromi, Hello Kitty, Cinnamoroll, My Melody y más.',
    accentColor: '#D9468F',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 2,
  },
  {
    id: 'col-kawaii',
    name: 'Kawaii',
    slug: 'kawaii',
    description: 'Diseños tiernos, colores pastel y detalles encantadores para tu día a día.',
    accentColor: '#EC4899',
    group: 'tematica',
    isFeatured: true,
    active: true,
    order: 3,
  },
  {
    id: 'col-disney',
    name: 'Disney',
    slug: 'disney',
    description: 'Personajes clásicos y favoritos de Disney como Stitch, princesas y más.',
    accentColor: '#2563EB',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 4,
  },
  {
    id: 'col-marvel',
    name: 'Marvel',
    slug: 'marvel',
    description: 'Superhéroes Marvel como Spiderman en legos, figuras y regalos.',
    accentColor: '#DC2626',
    group: 'personajes',
    isFeatured: false,
    active: true,
    order: 5,
  },
  {
    id: 'col-hello-kitty',
    name: 'Hello Kitty',
    slug: 'hello-kitty',
    description: 'Cosmetiqueras, legos, accesorios y regalos especiales de Hello Kitty.',
    accentColor: '#E11D48',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 6,
  },
  {
    id: 'col-kuromi',
    name: 'Kuromi',
    slug: 'kuromi',
    description: 'Colección morada y coqueta con artículos únicos de Kuromi.',
    accentColor: '#7E22CE',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 7,
  },
  {
    id: 'col-my-melody',
    name: 'My Melody',
    slug: 'my-melody',
    description: 'Detalles rosados, dulces y kawaii de My Melody.',
    accentColor: '#F43F5E',
    group: 'personajes',
    isFeatured: false,
    active: true,
    order: 8,
  },
  {
    id: 'col-cinnamoroll',
    name: 'Cinnamoroll',
    slug: 'cinnamoroll',
    description: 'Loncheras, accesorios y ternura en tonos celeste de Cinnamoroll.',
    accentColor: '#0284C7',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 9,
  },
  {
    id: 'col-naruto',
    name: 'Naruto',
    slug: 'naruto',
    description: 'Artículos coleccionables y detalles del mundo ninja de Naruto.',
    accentColor: '#EA580C',
    group: 'personajes',
    isFeatured: false,
    active: true,
    order: 10,
  },
  {
    id: 'col-one-piece',
    name: 'One Piece',
    slug: 'one-piece',
    description: 'Figuras, accesorios y tesoros para fans de One Piece.',
    accentColor: '#D97706',
    group: 'personajes',
    isFeatured: false,
    active: true,
    order: 11,
  },
  {
    id: 'col-demon-slayer',
    name: 'Demon Slayer',
    slug: 'demon-slayer',
    description: 'Figuras y coleccionables de Kimetsu no Yaiba (Muichiro, Nezuko, Tanjiro y más).',
    accentColor: '#0D9488',
    group: 'personajes',
    isFeatured: true,
    active: true,
    order: 12,
  },
  {
    id: 'col-navidad',
    name: 'Navidad',
    slug: 'navidad',
    description: 'Luces festivas, regalos navideños y detalles brillantes para diciembre.',
    accentColor: '#9E1F32',
    group: 'temporada',
    isFeatured: true,
    active: true,
    order: 13,
  },
  {
    id: 'col-halloween',
    name: 'Halloween',
    slug: 'halloween',
    description: 'Accesorios temáticos, uñas, maquillaje y detalles de temporada espeluznante.',
    accentColor: '#C2410C',
    group: 'temporada',
    isFeatured: false,
    active: true,
    order: 14,
  },
  {
    id: 'col-san-valentin',
    name: 'San Valentín',
    slug: 'san-valentin',
    description: 'Ideas románticas, peluches, fragancias y detalles perfectos para regalar.',
    accentColor: '#BE185D',
    group: 'temporada',
    isFeatured: true,
    active: true,
    order: 15,
  },
  {
    id: 'col-escolar',
    name: 'Escolar',
    slug: 'escolar',
    description: 'Loncheras, mochilas, termos y papelería linda para clases y oficina.',
    accentColor: '#4F46E5',
    group: 'temporada',
    isFeatured: false,
    active: true,
    order: 16,
  },
  {
    id: 'col-verano',
    name: 'Verano',
    slug: 'verano',
    description: 'Protectores solares, envases de viaje, fragancias frescas y esenciales de sol.',
    accentColor: '#0EA5E9',
    group: 'temporada',
    isFeatured: false,
    active: true,
    order: 17,
  },
  {
    id: 'col-edicion-limitada',
    name: 'Edición limitada',
    slug: 'edicion-limitada',
    description: 'Piezas exclusivas y novedades con pocas unidades disponibles.',
    accentColor: '#B45309',
    group: 'tematica',
    isFeatured: true,
    active: true,
    order: 18,
  },
  {
    id: 'col-favoritos',
    name: 'Favoritos',
    slug: 'favoritos',
    description: 'Los productos más pedidos y recomendados por nuestras clientas.',
    accentColor: '#B85A74',
    group: 'tematica',
    isFeatured: true,
    active: true,
    order: 19,
  },
];

export const LEGACY_CATEGORY_MIGRATION: Record<
  string,
  {categoryId: string; subcategory?: string; collectionIds?: string[]}
> = {
  'cat-fajas': {categoryId: 'cat-accesorios', subcategory: 'Fajas y moldeadores'},
  'cat-anime': {
    categoryId: 'cat-juguetes',
    subcategory: 'Figuras coleccionables',
    collectionIds: ['col-anime'],
  },
  'cat-snacks': {categoryId: 'cat-regalos', subcategory: 'Snacks y dulces asiáticos'},
  'cat-bebes': {categoryId: 'cat-juguetes', subcategory: 'Bebés y juegos'},
};

export interface SmartClassificationSuggestion {
  categoryId: string;
  subcategory: string;
  collectionIds: string[];
  characters: string[];
  brand: string;
  tags: string[];
  condition?: 'nuevo' | 'segunda_mano';
  generatedDescription?: string;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeCategoryKey(value: string): string {
  return normalizeText(value)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function dedupeSubcategories(subs: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of subs) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) continue;
    const key = normalizeCategoryKey(trimmed);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

const CORE_CATEGORY_BY_KEY = new Map<string, Category>(
  CORE_14_CATEGORIES.map((c) => [normalizeCategoryKey(c.name), c])
);

const CORE_CATEGORY_BY_ID = new Map<string, Category>(
  CORE_14_CATEGORIES.map((c) => [c.id, c])
);

/**
 * Deduplicates categories by canonical core ID / normalized name / slug while
 * preserving and merging unique subcategories and returning an ID map so any
 * product pointing to a merged duplicate ID can be safely remapped.
 */
export function dedupeCategoriesCanonical(rawCategories: Category[]): {
  categories: Category[];
  duplicateIdToCanonicalId: Map<string, string>;
  legacyDuplicateIds: string[];
} {
  const duplicateIdToCanonicalId = new Map<string, string>();
  const legacyDuplicateIds: string[] = [];
  const groups = new Map<string, Category[]>();

  for (const cat of rawCategories) {
    if (!cat || !cat.id) continue;
    const nameKey = normalizeCategoryKey(cat.name || '');
    const slugKey = normalizeCategoryKey(cat.slug || '');

    // If this ID is a legacy split category (e.g. cat-fajas -> cat-accesorios)
    // and its target core category exists in rawCategories, fold it cleanly.
    const legacy = LEGACY_CATEGORY_MIGRATION[cat.id];
    if (legacy && rawCategories.some((other) => other.id === legacy.categoryId)) {
      duplicateIdToCanonicalId.set(cat.id, legacy.categoryId);
      legacyDuplicateIds.push(cat.id);
      continue;
    }

    const coreMatch =
      CORE_CATEGORY_BY_ID.get(cat.id) ||
      CORE_CATEGORY_BY_KEY.get(nameKey) ||
      CORE_CATEGORY_BY_KEY.get(slugKey);

    const groupKey = coreMatch
      ? `core:${coreMatch.id}`
      : `custom:${nameKey || slugKey || cat.id}`;

    const list = groups.get(groupKey) || [];
    list.push(cat);
    groups.set(groupKey, list);
  }

  const deduped: Category[] = [];

  for (const [groupKey, group] of groups.entries()) {
    const coreId = groupKey.startsWith('core:') ? groupKey.slice(5) : null;
    const coreCat = coreId ? CORE_CATEGORY_BY_ID.get(coreId) : undefined;

    const sorted = [...group].sort((a, b) => {
      if (coreId) {
        if (a.id === coreId && b.id !== coreId) return -1;
        if (b.id === coreId && a.id !== coreId) return 1;
      }
      return (a.order || 0) - (b.order || 0);
    });

    const winner = sorted[0];
    const canonicalId = coreCat ? coreCat.id : winner.id;
    const mergedSubs = dedupeSubcategories([
      ...(coreCat?.subcategories || []),
      ...sorted.flatMap((item) => (Array.isArray(item.subcategories) ? item.subcategories : [])),
    ]);

    deduped.push({
      id: canonicalId,
      name: (winner.name || coreCat?.name || '').trim() || coreCat?.name || 'Categoría',
      slug: winner.slug || coreCat?.slug || normalizeCategoryKey(winner.name || '').replace(/\s+/g, '-'),
      subcategories: mergedSubs,
      order: coreCat && winner.id !== coreCat.id ? coreCat.order : winner.order || coreCat?.order || 99,
    });

    for (const item of sorted) {
      if (item.id !== canonicalId) {
        duplicateIdToCanonicalId.set(item.id, canonicalId);
        legacyDuplicateIds.push(item.id);
      }
    }
  }

  deduped.sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name));

  return {
    categories: deduped,
    duplicateIdToCanonicalId,
    legacyDuplicateIds,
  };
}

export function remapProductCategoryIds<T extends {categoryId: string}>(
  products: T[],
  idMap: Map<string, string>
): T[] {
  if (idMap.size === 0) return products;
  return products.map((p) => {
    const mapped = idMap.get(p.categoryId);
    return mapped && mapped !== p.categoryId ? {...p, categoryId: mapped} : p;
  });
}

const CHARACTER_RULES: {
  pattern: RegExp;
  character: string;
  collectionIds: string[];
  brand?: string;
  tags?: string[];
}[] = [
  {
    pattern: /\bhello kitty\b/i,
    character: 'Hello Kitty',
    collectionIds: ['col-hello-kitty', 'col-sanrio', 'col-kawaii'],
    brand: 'Sanrio',
    tags: ['hello kitty', 'sanrio', 'kawaii'],
  },
  {
    pattern: /\bkuromi\b/i,
    character: 'Kuromi',
    collectionIds: ['col-kuromi', 'col-sanrio', 'col-kawaii'],
    brand: 'Sanrio',
    tags: ['kuromi', 'sanrio', 'kawaii', 'lila'],
  },
  {
    pattern: /\bmy melody\b/i,
    character: 'My Melody',
    collectionIds: ['col-my-melody', 'col-sanrio', 'col-kawaii'],
    brand: 'Sanrio',
    tags: ['my melody', 'sanrio', 'kawaii'],
  },
  {
    pattern: /\bcinnamoroll\b/i,
    character: 'Cinnamoroll',
    collectionIds: ['col-cinnamoroll', 'col-sanrio', 'col-kawaii'],
    brand: 'Sanrio',
    tags: ['cinnamoroll', 'sanrio', 'kawaii'],
  },
  {
    pattern: /\bsanrio\b/i,
    character: 'Sanrio',
    collectionIds: ['col-sanrio', 'col-kawaii'],
    brand: 'Sanrio',
    tags: ['sanrio', 'kawaii'],
  },
  {
    pattern: /\bstitch\b/i,
    character: 'Stitch',
    collectionIds: ['col-disney', 'col-kawaii'],
    brand: 'Disney',
    tags: ['stitch', 'disney', 'kawaii'],
  },
  {
    pattern: /\bdisney|mickey|minnie|princess|princesa\b/i,
    character: 'Disney',
    collectionIds: ['col-disney'],
    brand: 'Disney',
    tags: ['disney'],
  },
  {
    pattern: /\bspider\s?-?man|hombre arana\b/i,
    character: 'Spider-Man',
    collectionIds: ['col-marvel'],
    brand: 'Marvel',
    tags: ['spiderman', 'marvel', 'superheroes'],
  },
  {
    pattern: /\bmarvel|avengers|iron man|batman\b/i,
    character: 'Marvel',
    collectionIds: ['col-marvel'],
    brand: 'Marvel',
    tags: ['marvel'],
  },
  {
    pattern: /\bmuichiro|tokito|tanjiro|nezuko|demon slayer|kimetsu\b/i,
    character: 'Muichiro Tokito',
    collectionIds: ['col-demon-slayer', 'col-anime'],
    brand: 'Demon Slayer',
    tags: ['demon slayer', 'kimetsu no yaiba', 'anime', 'figura'],
  },
  {
    pattern: /\bnaruto|sasuke|itachi|kakashi\b/i,
    character: 'Naruto',
    collectionIds: ['col-naruto', 'col-anime'],
    brand: 'Naruto',
    tags: ['naruto', 'anime'],
  },
  {
    pattern: /\bone piece|luffy|zoro|nami\b/i,
    character: 'One Piece',
    collectionIds: ['col-one-piece', 'col-anime'],
    brand: 'One Piece',
    tags: ['one piece', 'anime'],
  },
];

const BRAND_RULES: {pattern: RegExp; brand: string; tags?: string[]}[] = [
  {pattern: /\byara|lattafa\b/i, brand: 'Lattafa Yara', tags: ['yara', 'perfume arabe', 'dulce']},
  {pattern: /\bpocky\b/i, brand: 'Pocky Glico', tags: ['pocky', 'snack asiatico', 'galletas']},
  {pattern: /\blego\b/i, brand: 'Mini Bloques / Lego', tags: ['lego', 'armable', 'regalo']},
  {pattern: /\bnissy glow handmade|hecho a mano|artesanal\b/i, brand: 'Nissy Glow Handmade', tags: ['handmade', 'hecho a mano', 'artesanal']},
];

export function inferSmartClassificationFromText(
  product: {
    name: string;
    description?: string;
    categoryId?: string;
    subcategory?: string;
    isFeatured?: boolean;
    stock?: number;
  },
  categories: Category[],
  collections: SpecialCollection[]
): SmartClassificationSuggestion {
  const fullText = normalizeText(`${product.name} ${product.description || ''}`);
  const colIds = new Set<string>();
  const characters = new Set<string>();
  const tags = new Set<string>();
  let brand = '';

  // 1. Character & theme detection
  for (const rule of CHARACTER_RULES) {
    if (rule.pattern.test(fullText)) {
      characters.add(rule.character);
      rule.collectionIds.forEach((cid) => colIds.add(cid));
      rule.tags?.forEach((t) => tags.add(t));
      if (!brand && rule.brand) brand = rule.brand;
    }
  }

  for (const br of BRAND_RULES) {
    if (br.pattern.test(fullText)) {
      if (!brand) brand = br.brand;
      br.tags?.forEach((t) => tags.add(t));
    }
  }

  // Seasonal & thematic collections
  if (/\bnavid|naviden|santa|arbol|noel|reno|luces\b/.test(fullText)) {
    colIds.add('col-navidad');
    tags.add('navidad');
    tags.add('decoracion');
  }
  if (/\bhalloween|calabaza|fantasma|terror|bruja\b/.test(fullText)) {
    colIds.add('col-halloween');
    tags.add('halloween');
  }
  if (/\bvalentin|amor|corazon|corazones|enamorados\b/.test(fullText)) {
    colIds.add('col-san-valentin');
    tags.add('san valentin');
    tags.add('regalo');
  }
  if (/\blonchera|mochila|escolar|cuaderno|lapiz|lapicero|estuche|regreso a clases\b/.test(fullText)) {
    colIds.add('col-escolar');
    tags.add('escolar');
  }
  if (/\bsolar|protector solar|verano|playa|viaje|rellenable\b/.test(fullText)) {
    colIds.add('col-verano');
    tags.add('verano');
  }
  if (/\bkawaii|linda|tiern|pastel|peluche|stitch|sanrio|kitty|kuromi|cinnamoroll\b/.test(fullText)) {
    colIds.add('col-kawaii');
    tags.add('kawaii');
  }
  if (product.isFeatured) {
    colIds.add('col-favoritos');
  }
  if (typeof product.stock === 'number' && product.stock > 0 && product.stock <= 2) {
    colIds.add('col-edicion-limitada');
  }

  // 2. Category & Subcategory inference
  let suggestedCategoryId = product.categoryId || categories[0]?.id || 'cat-belleza';
  let suggestedSubcategory = product.subcategory || '';

  const pickCat = (preferredId: string, subName: string) => {
    const found = categories.find((c) => c.id === preferredId);
    if (found) {
      suggestedCategoryId = found.id;
      suggestedSubcategory =
        found.subcategories.find((s) => normalizeText(s) === normalizeText(subName)) || subName;
    }
  };

  if (/\b(zapato|zapatos|calzado|tenis|sneaker|sneakers|sandalia|sandalias|tacon|tacones|bota|botas|botin|botines|mocasin|mocasines|flat|flats|loafer|plataforma|plataformas|zapatilla|zapatillas|crocs|alpargata|huarache)\b/.test(fullText)) {
    const sub = /tenis|sneaker|deportiv/.test(fullText)
      ? 'Tenis y deportivos'
      : /sandalia|plataforma|crocs|huarache/.test(fullText)
      ? 'Sandalias y plataformas'
      : /tacon|stiletto|zapatilla/.test(fullText)
      ? 'Tacones y vestidores'
      : /bota|botin/.test(fullText)
      ? 'Botas y botines'
      : /flat|mocasin|loafer|alpargata/.test(fullText)
      ? 'Flats y mocasines'
      : 'Calzado casual';
    pickCat('cat-calzado', sub);
    tags.add('calzado');
    tags.add('segunda mano');
  } else if (/\b(hecho a mano|artesanal|handmade|nissy glow handmade)\b/.test(fullText)) {
    pickCat('cat-handmade', 'Hecho a mano');
  } else if (/\b(una|unas postizas|esmalte|manicura|ojo de gato|sticker.*una|cuticula)\b/.test(fullText)) {
    const sub = /sticker/.test(fullText)
      ? 'Stickers y decoración'
      : /esmalte/.test(fullText)
      ? 'Esmaltes y gel'
      : 'Uñas postizas';
    pickCat('cat-unas', sub);
    tags.add('manicura');
  } else if (/\b(locion|perfume|fragancia|body mist|yara|colonia|aroma)\b/.test(fullText)) {
    const sub = /yara/.test(fullText) ? 'Aromas árabes y virales' : 'Perfumes y lociones';
    pickCat('cat-perfumeria', sub);
    tags.add('fragancia');
  } else if (/\b(labial|gloss|rubor|base|rimel|delineador|encrespadora|pestana|ceja|perfilador|maquillaje|sombras)\b/.test(fullText)) {
    const sub = /gloss|labial/.test(fullText)
      ? 'Labiales y gloss'
      : /pestana|encrespadora/.test(fullText)
      ? 'Ojos y pestañas'
      : /ceja|perfilador/.test(fullText)
      ? 'Cejas'
      : 'Rostro';
    pickCat('cat-belleza', sub);
    tags.add('maquillaje');
  } else if (/\b(cabello|pinza|lazo|scrunchie|cepillo.*cabello|shampoo|tratamiento capilar|peine|plancha|rizo)\b/.test(fullText)) {
    pickCat('cat-cabello', 'Pinzas, lazos y scrunchies');
    tags.add('cabello');
  } else if (/\b(mascarilla|parche|vitamina c|protector solar|gua sha|rodillo|piedra masajeadora|cepillo facial|skincare|crema|peel off)\b/.test(fullText)) {
    const sub = /rodillo|gua sha|piedra/.test(fullText)
      ? 'Rodillos y gua sha'
      : /mascarilla|parche/.test(fullText)
      ? 'Mascarillas y parches'
      : 'Skincare facial';
    pickCat('cat-cuidado', sub);
    tags.add('skincare');
  } else if (/\b(arito|arete|collar|pulsera|anillo|cadena|acero inoxidable|joyeria|bisuteria)\b/.test(fullText)) {
    const sub = /acero inoxidable/.test(fullText) ? 'Acero inoxidable' : 'Aritos y aretes';
    pickCat('cat-joyeria', sub);
    tags.add('joyeria');
  } else if (/\b(cosmetiquera|cartera|bolso|billetera|mochila|envases rellenables|viaje|organizador de viaje)\b/.test(fullText)) {
    const sub = /cosmetiquera/.test(fullText)
      ? 'Cosmetiqueras'
      : /mochila|lonchera/.test(fullText)
      ? 'Mochilas y loncheras'
      : /viaje|rellenable/.test(fullText)
      ? 'Organizadores de viaje'
      : 'Carteras y billeteras';
    pickCat('cat-bolsos', sub);
    tags.add('bolsos');
  } else if (/\b(lonchera|taza|termo|vaso|cocina|utensilio)\b/.test(fullText)) {
    const sub = /lonchera/.test(fullText) ? 'Loncheras y envases' : 'Tazas y termos';
    pickCat('cat-cocina', sub);
    tags.add('cocina');
  } else if (/\b(lego|peluche|figura|coleccionable|corral|juguete|muneco)\b/.test(fullText)) {
    const sub = /lego/.test(fullText)
      ? 'Bloques y legos'
      : /corral/.test(fullText)
      ? 'Bebés y juegos'
      : /peluche/.test(fullText)
      ? 'Peluches kawaii'
      : 'Figuras coleccionables';
    pickCat('cat-juguetes', sub);
    tags.add('coleccionable');
  } else if (/\b(pocky|galleta|dulce|snack|regalo|caja de regalo|detalle)\b/.test(fullText)) {
    const sub = /pocky|galleta|dulce|snack/.test(fullText)
      ? 'Snacks y dulces asiáticos'
      : 'Detalles de temporada';
    pickCat('cat-regalos', sub);
    tags.add('regalo');
  } else if (/\b(luces|vela|espejo de tocador|hogar|decoracion)\b/.test(fullText)) {
    const sub = /luces/.test(fullText) ? 'Luces decorativas' : 'Decoración kawaii';
    pickCat('cat-hogar', sub);
    tags.add('hogar');
  } else if (/\b(faja|moldeadora|lentes|gorra|espejo)\b/.test(fullText)) {
    const sub = /faja/.test(fullText) ? 'Fajas y moldeadores' : 'Accesorios de moda';
    pickCat('cat-accesorios', sub);
    tags.add('moda');
  } else if (/\b(monitor|salud|bienestar|masajeador|relajacion)\b/.test(fullText)) {
    const sub = /monitor/.test(fullText) ? 'Monitores y bienestar' : 'Relajación y masajes';
    pickCat('cat-salud', sub);
    tags.add('bienestar');
  } else if (LEGACY_CATEGORY_MIGRATION[suggestedCategoryId]) {
    const remapped = LEGACY_CATEGORY_MIGRATION[suggestedCategoryId];
    pickCat(remapped.categoryId, remapped.subcategory || suggestedSubcategory);
    remapped.collectionIds?.forEach((cid) => colIds.add(cid));
  }

  // Filter collection IDs to collections that actually exist in store
  const validCollectionIdSet = new Set(collections.map((c) => c.id));
  const finalCollectionIds = Array.from(colIds).filter(
    (id) => validCollectionIdSet.size === 0 || validCollectionIdSet.has(id)
  );

  // Extract useful keywords from product name
  const nameWords = normalizeText(product.name)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['para', 'con', 'effect', 'efecto', 'sabor', 'color'].includes(w));
  nameWords.slice(0, 5).forEach((w) => tags.add(w));

  const catObj = categories.find((c) => c.id === suggestedCategoryId);
  const charText = characters.size > 0 ? ` con diseño de ${Array.from(characters).join(' y ')}` : '';
  const generatedDescription =
    product.description && product.description.trim().length > 12
      ? product.description
      : `${product.name}${charText}, ideal para tu rutina o para sorprender con un detalle especial. Disponible en ${catObj?.name || 'Nissy Glow'} con envío a todo Honduras.`;

  return {
    categoryId: suggestedCategoryId,
    subcategory: suggestedSubcategory,
    collectionIds: finalCollectionIds,
    characters: Array.from(characters),
    brand,
    tags: Array.from(tags).slice(0, 12),
    condition: suggestedCategoryId === 'cat-calzado' ? 'segunda_mano' : undefined,
    generatedDescription,
  };
}
