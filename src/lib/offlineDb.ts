import {type DBSchema, type IDBPDatabase, openDB} from 'idb';
import type {CartItem, Category, CommunityPost, PublicProduct, UserProfile} from '../types';
import type {StorefrontData} from './storeService';
import {dedupeCategoriesCanonical, remapProductCategoryIds} from './catalogTaxonomy';

const DB_NAME = 'nissy-glow-db';
const DB_VERSION = 1;
const MAX_IDB_MEDIA_ENTRIES = 160;

export const LEGACY_STOREFRONT_KEY = 'nissy_glow_storefront_cache';
export const LEGACY_CART_KEY = 'nissy_glow_cart';
export const LEGACY_CART_TS_KEY = 'nissy_glow_cart_updated_at';
export const LEGACY_FAVS_KEY = 'nissy_glow_favs';
export const LEGACY_FAVS_TS_KEY = 'nissy_glow_favs_updated_at';
export const LEGACY_USER_KEY = 'nissy_glow_user_cache';

export interface OfflineCartRecord {
  id: string;
  items: CartItem[];
  selectedZoneId?: string;
  couponCode?: string;
  updatedAt: number;
}

export interface OfflineFavoritesRecord {
  id: string;
  productIds: string[];
  pendingSync: boolean;
  updatedAt: number;
}

interface NissyGlowDBSchema extends DBSchema {
  storefront: {
    key: string;
    value: {
      id: string;
      data: StorefrontData;
      updatedAt: number;
    };
  };
  cart: {
    key: string;
    value: OfflineCartRecord;
  };
  favorites: {
    key: string;
    value: OfflineFavoritesRecord;
  };
  community: {
    key: string;
    value: {
      id: string;
      posts: CommunityPost[];
      updatedAt: number;
    };
  };
  user_profile: {
    key: string;
    value: {
      id: string;
      profile: UserProfile;
      updatedAt: number;
    };
  };
  media: {
    key: string;
    value: {
      key: string;
      dataUrl: string;
      updatedAt: number;
    };
    indexes: {
      'by-updated': number;
    };
  };
}

let dbPromise: Promise<IDBPDatabase<NissyGlowDBSchema> | null> | null = null;

async function getDb(): Promise<IDBPDatabase<NissyGlowDBSchema> | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return null;
  }
  if (!dbPromise) {
    const openAttempt = openDB<NissyGlowDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('storefront')) {
          db.createObjectStore('storefront', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('cart')) {
          db.createObjectStore('cart', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('favorites')) {
          db.createObjectStore('favorites', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('community')) {
          db.createObjectStore('community', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('user_profile')) {
          db.createObjectStore('user_profile', {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains('media')) {
          const mediaStore = db.createObjectStore('media', {keyPath: 'key'});
          mediaStore.createIndex('by-updated', 'updatedAt');
        }
      },
      blocked() {
        dbPromise = null;
      },
      blocking() {
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch(() => {
      dbPromise = null;
      return null;
    });

    const timeoutFallback = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), 1500);
    });

    dbPromise = Promise.race([openAttempt, timeoutFallback]).then((res) => {
      if (!res) dbPromise = null;
      return res;
    });
  }
  return dbPromise;
}

export function sanitizeStorefrontData(raw: unknown): StorefrontData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<StorefrontData>;
  if (!obj.settings || typeof obj.settings !== 'object') return null;
  const rawCategories = Array.isArray(obj.categories) ? (obj.categories as Category[]) : [];
  const rawProducts = Array.isArray(obj.products) ? (obj.products as PublicProduct[]) : [];
  const {categories, duplicateIdToCanonicalId} = dedupeCategoriesCanonical(rawCategories);
  const products = remapProductCategoryIds(rawProducts, duplicateIdToCanonicalId);
  return {
    settings: {
      ...obj.settings,
      banners: Array.isArray(obj.settings.banners) ? obj.settings.banners : [],
      faqs: Array.isArray(obj.settings.faqs) ? obj.settings.faqs : [],
    },
    categories,
    collections: Array.isArray(obj.collections) ? obj.collections : [],
    products,
    paymentMethods: Array.isArray(obj.paymentMethods) ? obj.paymentMethods : [],
    shippingZones: Array.isArray(obj.shippingZones) ? obj.shippingZones : [],
    quantityPromos: Array.isArray(obj.quantityPromos) ? obj.quantityPromos : [],
    seeded: Boolean(obj.seeded),
  };
}

function sanitizeCartItems(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is CartItem =>
      Boolean(
        item &&
          typeof item === 'object' &&
          'product' in item &&
          item.product &&
          typeof item.product === 'object' &&
          typeof (item.product as {id?: unknown}).id === 'string' &&
          typeof (item as {quantity?: unknown}).quantity === 'number' &&
          (item as {quantity: number}).quantity > 0
      )
  );
}

function sanitizeIdList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
  );
}

// ==================== STOREFRONT / CATALOG ====================

function buildCompactStorefrontSnapshot(data: StorefrontData): StorefrontData {
  const trimUrl = (val?: string) =>
    typeof val === 'string' && val.startsWith('data:') && val.length > 2048 ? '' : val || '';
  return {
    ...data,
    settings: {
      ...data.settings,
      logoUrl: trimUrl(data.settings.logoUrl),
      mascotUrl: trimUrl(data.settings.mascotUrl),
      banners: data.settings.banners.map((b) => ({
        ...b,
        imageUrl: trimUrl(b.imageUrl),
      })),
    },
    products: data.products.map((p) => ({
      ...p,
      images: p.images
        .map((img) => trimUrl(img))
        .filter((img): img is string => Boolean(img)),
    })),
  };
}

export async function saveOfflineStorefront(data: StorefrontData): Promise<void> {
  const sanitized = sanitizeStorefrontData(data);
  if (!sanitized) return;

  const db = await getDb();
  if (db) {
    try {
      await db.put('storefront', {
        id: 'current',
        data: sanitized,
        updatedAt: Date.now(),
      });
    } catch {
      // ignore IndexedDB write failure
    }
  }

  try {
    const serialized = JSON.stringify(sanitized);
    if (serialized.length <= 2_200_000) {
      localStorage.setItem(LEGACY_STOREFRONT_KEY, serialized);
    } else {
      localStorage.setItem(
        LEGACY_STOREFRONT_KEY,
        JSON.stringify(buildCompactStorefrontSnapshot(sanitized))
      );
    }
  } catch {
    try {
      localStorage.setItem(
        LEGACY_STOREFRONT_KEY,
        JSON.stringify(buildCompactStorefrontSnapshot(sanitized))
      );
    } catch {
      // ignore localStorage quota limits
    }
  }
}

export async function getOfflineStorefront(): Promise<StorefrontData | null> {
  const db = await getDb();
  if (db) {
    try {
      const record = await db.get('storefront', 'current');
      const valid = sanitizeStorefrontData(record?.data);
      if (valid) return valid;
    } catch {
      // fall through to legacy localStorage migration
    }
  }

  try {
    const raw = localStorage.getItem(LEGACY_STOREFRONT_KEY);
    if (!raw) return null;
    const migrated = sanitizeStorefrontData(JSON.parse(raw));
    if (migrated && db) {
      db.put('storefront', {
        id: 'current',
        data: migrated,
        updatedAt: Date.now(),
      }).catch(() => {});
    }
    return migrated;
  } catch {
    return null;
  }
}

// ==================== CART ====================

export async function saveOfflineCart(payload: {
  items: CartItem[];
  selectedZoneId?: string;
  couponCode?: string;
}): Promise<number> {
  const cleanItems = sanitizeCartItems(payload.items);
  const updatedAt = Date.now();
  const record: OfflineCartRecord = {
    id: 'current',
    items: cleanItems,
    selectedZoneId: payload.selectedZoneId || '',
    couponCode: payload.couponCode || '',
    updatedAt,
  };

  const db = await getDb();
  if (db) {
    try {
      await db.put('cart', record);
    } catch {
      // ignore
    }
  }

  try {
    localStorage.setItem(LEGACY_CART_KEY, JSON.stringify(cleanItems));
    localStorage.setItem(LEGACY_CART_TS_KEY, String(updatedAt));
  } catch {
    // ignore
  }

  return updatedAt;
}

export async function getOfflineCart(): Promise<OfflineCartRecord | null> {
  const db = await getDb();
  if (db) {
    try {
      const record = await db.get('cart', 'current');
      if (record) {
        return {
          ...record,
          items: sanitizeCartItems(record.items),
        };
      }
    } catch {
      // fall through
    }
  }

  try {
    const raw = localStorage.getItem(LEGACY_CART_KEY);
    if (!raw) return null;
    const items = sanitizeCartItems(JSON.parse(raw));
    const ts = Number(localStorage.getItem(LEGACY_CART_TS_KEY) || '0') || Date.now();
    const migrated: OfflineCartRecord = {
      id: 'current',
      items,
      updatedAt: ts,
    };
    if (db) {
      db.put('cart', migrated).catch(() => {});
    }
    return migrated;
  } catch {
    return null;
  }
}

// ==================== FAVORITES (GUEST + OFFLINE AUTH QUEUE) ====================

function favRecordKey(ownerId: string): string {
  return ownerId === 'guest' ? 'guest' : `user:${ownerId}`;
}

export async function saveOfflineFavorites(
  ownerId: string,
  productIds: string[],
  pendingSync = false
): Promise<number> {
  const cleanIds = sanitizeIdList(productIds);
  const updatedAt = Date.now();
  const key = favRecordKey(ownerId);

  const db = await getDb();
  if (db) {
    try {
      await db.put('favorites', {
        id: key,
        productIds: cleanIds,
        pendingSync,
        updatedAt,
      });
    } catch {
      // ignore
    }
  }

  if (ownerId === 'guest') {
    try {
      localStorage.setItem(LEGACY_FAVS_KEY, JSON.stringify(cleanIds));
      localStorage.setItem(LEGACY_FAVS_TS_KEY, String(updatedAt));
    } catch {
      // ignore
    }
  }

  return updatedAt;
}

export async function getOfflineFavorites(
  ownerId: string
): Promise<OfflineFavoritesRecord | null> {
  const key = favRecordKey(ownerId);
  const db = await getDb();
  if (db) {
    try {
      const record = await db.get('favorites', key);
      if (record) {
        return {
          ...record,
          productIds: sanitizeIdList(record.productIds),
        };
      }
    } catch {
      // fall through
    }
  }

  if (ownerId === 'guest') {
    try {
      const raw = localStorage.getItem(LEGACY_FAVS_KEY);
      if (!raw) return null;
      const productIds = sanitizeIdList(JSON.parse(raw));
      const ts = Number(localStorage.getItem(LEGACY_FAVS_TS_KEY) || '0') || Date.now();
      const migrated: OfflineFavoritesRecord = {
        id: 'guest',
        productIds,
        pendingSync: false,
        updatedAt: ts,
      };
      if (db) {
        db.put('favorites', migrated).catch(() => {});
      }
      return migrated;
    } catch {
      return null;
    }
  }

  return null;
}

export async function markUserFavoritesSynced(uid: string): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    const key = favRecordKey(uid);
    const existing = await db.get('favorites', key);
    if (existing && existing.pendingSync) {
      await db.put('favorites', {
        ...existing,
        pendingSync: false,
      });
    }
  } catch {
    // ignore
  }
}

export async function clearGuestOfflineFavorites(): Promise<void> {
  const db = await getDb();
  if (db) {
    try {
      await db.delete('favorites', 'guest');
    } catch {
      // ignore
    }
  }
  try {
    localStorage.removeItem(LEGACY_FAVS_KEY);
    localStorage.removeItem(LEGACY_FAVS_TS_KEY);
  } catch {
    // ignore
  }
}

// ==================== COMMUNITY POSTS ====================

export async function saveOfflineCommunityPosts(posts: CommunityPost[]): Promise<void> {
  if (!Array.isArray(posts)) return;
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('community', {
      id: 'posts',
      posts: posts.slice(0, 80),
      updatedAt: Date.now(),
    });
  } catch {
    // ignore
  }
}

export async function getOfflineCommunityPosts(): Promise<CommunityPost[]> {
  const db = await getDb();
  if (!db) return [];
  try {
    const record = await db.get('community', 'posts');
    return Array.isArray(record?.posts) ? record.posts : [];
  } catch {
    return [];
  }
}

// ==================== USER PROFILE (OFFLINE FALLBACK) ====================

export function getOfflineUserProfileSync(): UserProfile | null {
  try {
    const raw = localStorage.getItem(LEGACY_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile> | null;
    if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string' || !parsed.id) {
      return null;
    }
    return parsed as UserProfile;
  } catch {
    return null;
  }
}

export async function saveOfflineUserProfile(profile: UserProfile): Promise<void> {
  if (!profile?.id) return;
  try {
    localStorage.setItem(LEGACY_USER_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('user_profile', {
      id: profile.id,
      profile,
      updatedAt: Date.now(),
    });
  } catch {
    // ignore
  }
}

export async function getOfflineUserProfile(uid: string): Promise<UserProfile | null> {
  if (!uid) return null;
  const db = await getDb();
  if (db) {
    try {
      const record = await db.get('user_profile', uid);
      if (record?.profile) return record.profile;
    } catch {
      // fall through
    }
  }
  const syncCached = getOfflineUserProfileSync();
  return syncCached?.id === uid ? syncCached : null;
}

export async function clearOfflineUserProfile(uid?: string): Promise<void> {
  try {
    localStorage.removeItem(LEGACY_USER_KEY);
  } catch {
    // ignore
  }
  const db = await getDb();
  if (!db) return;
  try {
    if (uid) {
      await db.delete('user_profile', uid);
    } else {
      await db.clear('user_profile');
    }
  } catch {
    // ignore
  }
}

// ==================== MEDIA CACHE (PRODUCT & COMMUNITY IMAGES) ====================

export async function getOfflineMedia(key: string): Promise<string | null> {
  if (!key) return null;
  const db = await getDb();
  if (!db) return null;
  try {
    const record = await db.get('media', key);
    return record?.dataUrl || null;
  } catch {
    return null;
  }
}

export async function hasOfflineMedia(key: string): Promise<boolean> {
  if (!key) return false;
  const db = await getDb();
  if (!db) return false;
  try {
    const found = await db.getKey('media', key);
    return found !== undefined;
  } catch {
    return false;
  }
}

export async function setOfflineMedia(key: string, dataUrl: string): Promise<void> {
  if (!key || !dataUrl) return;
  const db = await getDb();
  if (!db) return;
  try {
    await db.put('media', {
      key,
      dataUrl,
      updatedAt: Date.now(),
    });

    const count = await db.count('media');
    if (count > MAX_IDB_MEDIA_ENTRIES) {
      const toDelete = count - MAX_IDB_MEDIA_ENTRIES;
      const tx = db.transaction('media', 'readwrite');
      const index = tx.store.index('by-updated');
      let cursor = await index.openCursor();
      let deleted = 0;
      while (cursor && deleted < toDelete) {
        await cursor.delete();
        deleted++;
        cursor = await cursor.continue();
      }
      await tx.done;
    }
  } catch {
    // ignore IndexedDB quota errors
  }
}
