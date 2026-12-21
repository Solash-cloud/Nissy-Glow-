import {signInWithPopup, signOut, type User as FirebaseUser} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BACKUP_ADMIN_EMAIL,
  DEFAULT_BACKUP_PERMISSIONS,
  DEFAULT_PAYMENT_METHODS,
  DEFAULT_SHIPPING_ZONES,
  DEFAULT_SPECIAL_COLLECTIONS,
  DEFAULT_STORE_SETTINGS,
  EMPTY_PERMISSIONS,
  FULL_PERMISSIONS,
  INITIAL_CATEGORIES,
  INITIAL_PRODUCTS,
  SUPER_ADMIN_EMAIL,
  isStaffRole,
  mergeAdminPermissions,
} from '../initialCatalog';
import {
  CORE_14_CATEGORIES,
  LEGACY_CATEGORY_MIGRATION,
  dedupeCategoriesCanonical,
  normalizeCategoryKey,
  remapProductCategoryIds,
} from './catalogTaxonomy';
import {
  ANNIVERSARY_COUPONS,
  ANNIVERSARY_QUANTITY_PROMO,
  normalizeSeasonalMode,
} from './seasonalTheme';
import type {
  AdminPermissions,
  AdminProduct,
  AdminReportData,
  AdminSummaryAccount,
  Category,
  CollectionGroup,
  CommunityPost,
  CommunityPostType,
  Coupon,
  DeliveryType,
  Expense,
  Inquiry,
  InventoryMovement,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  ProductCondition,
  ProductStatus,
  PublicProduct,
  QuantityPromo,
  ResolvedSeason,
  SavedAddress,
  ShippingZone,
  SpecialCollection,
  StoreSettings,
  UserProfile,
} from '../types';
import {
  OperationType,
  auth,
  db,
  firebaseConfig,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import {isLowStockProduct} from './api';
import {
  clearOfflineUserProfile,
  getOfflineMedia,
  getOfflineUserProfileSync,
  hasOfflineMedia,
  setOfflineMedia,
} from './offlineDb';
import {
  detectRasterMimeFromBytes,
  inspectAndValidateImageBytes,
  inspectAndValidateImageFile,
  isHeifImageBytes,
  sanitizeExternalUrl,
  sanitizeImageSrc,
} from './security';

export interface StorefrontData {
  settings: StoreSettings;
  categories: Category[];
  collections: SpecialCollection[];
  products: PublicProduct[];
  paymentMethods: PaymentMethod[];
  shippingZones: ShippingZone[];
  quantityPromos: QuantityPromo[];
  seeded: boolean;
}

export interface TrackOrderResult {
  referenceCode: string;
  status: OrderStatus;
  paymentVerified: boolean;
  deliveryType: DeliveryType;
  deliveryZoneName: string;
  total: number;
  createdAt: string;
  statusHistory: {status: OrderStatus; timestamp: string; note?: string}[];
}

const mediaMemoryCache = new Map<string, string>();
const MEDIA_CACHE_PREFIX = 'ng_media_cache_';

// Purge legacy base64 image entries from localStorage so critical app state never hits quota
if (typeof window !== 'undefined') {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(MEDIA_CACHE_PREFIX)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

function randomId(len = 8): string {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function tsToIso(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as {toDate: () => Date}).toDate === 'function') {
    return (value as {toDate: () => Date}).toDate().toISOString();
  }
  if (typeof value === 'string' && value) return value;
  return fallback || new Date().toISOString();
}

function generateOrderReference(): string {
  const year = new Date().getFullYear();
  const suffix = String(Math.floor(10000 + Math.random() * 90000));
  return `NG-${year}-${suffix}`;
}

export function generateNextProductSku(existingProducts: {sku: string}[]): string {
  let maxNum = 0;
  for (const p of existingProducts) {
    const match = /^NG-?(\d+)$/i.exec((p.sku || '').trim());
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let candidateNum = maxNum + 1;
  while (
    existingProducts.some(
      (p) => p.sku.toLowerCase() === `ng${String(candidateNum).padStart(4, '0')}`
    )
  ) {
    candidateNum++;
  }
  return `NG${String(candidateNum).padStart(4, '0')}`;
}

// ==================== IMAGE COMPRESSION & PERMANENT CLOUD STORAGE ====================

async function readFileBytesOnce(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength > 0) return new Uint8Array(buf);
    } catch {
      // Fallback to FileReader below
    }
  }
  return await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer && reader.result.byteLength > 0) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('No se pudo leer la fotografía seleccionada.'));
      }
    };
    reader.onerror = () =>
      reject(new Error('No se pudo leer la fotografía desde la galería. Usa "Tomar foto (Cámara)" o intenta con otra foto.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function compressImageToDataUrl(file: File, maxChars = 280000): Promise<string> {
  let rawBytes: Uint8Array | null = null;
  try {
    rawBytes = await readFileBytesOnce(file);
    inspectAndValidateImageBytes(file, rawBytes);
  } catch (err) {
    // If OS content:// handle refused arrayBuffer read, verify header via fallback inspect
    const msg = err instanceof Error ? err.message : '';
    if (!msg.includes('No se pudo leer')) {
      throw err;
    }
    await inspectAndValidateImageFile(file);
  }

  const steps = [
    {maxDim: 900, quality: 0.82},
    {maxDim: 720, quality: 0.74},
    {maxDim: 580, quality: 0.66},
    {maxDim: 440, quality: 0.58},
    {maxDim: 340, quality: 0.52},
  ];

  const renderResized = (source: CanvasImageSource, srcWidth: number, srcHeight: number): string => {
    const safeW = Math.max(1, srcWidth);
    const safeH = Math.max(1, srcHeight);
    for (const step of steps) {
      const scale = Math.min(1, step.maxDim / Math.max(safeW, safeH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(safeW * scale));
      canvas.height = Math.max(1, Math.round(safeH * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL('image/jpeg', step.quality);
      canvas.width = 0;
      canvas.height = 0;
      if (compressed.length <= maxChars) {
        return compressed;
      }
    }
    throw new Error('La imagen es demasiado pesada incluso comprimida. Elige otra fotografía más ligera.');
  };

  const decodeBlobToDataUrl = async (blob: Blob): Promise<string> => {
    if (typeof createImageBitmap === 'function') {
      for (const opts of [{resizeWidth: 1100, resizeQuality: 'medium' as const}, undefined]) {
        try {
          const bitmap = opts ? await createImageBitmap(blob, opts) : await createImageBitmap(blob);
          try {
            return renderResized(bitmap, bitmap.width, bitmap.height);
          } finally {
            bitmap.close();
          }
        } catch {
          // Try next decode strategy
        }
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    try {
      return await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            resolve(renderResized(img, img.naturalWidth || img.width, img.naturalHeight || img.height));
          } catch (err) {
            reject(err instanceof Error ? err : new Error('No se pudo comprimir la imagen.'));
          }
        };
        img.onerror = () => reject(new Error('object_url_decode_failed'));
        img.src = objectUrl;
      });
    } catch (err) {
      if (!(err instanceof Error && err.message === 'object_url_decode_failed')) {
        throw err;
      }
      const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('decode_failed'));
        reader.readAsDataURL(blob);
      });
      return await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          try {
            resolve(renderResized(img, img.naturalWidth || img.width, img.naturalHeight || img.height));
          } catch (resizeErr) {
            reject(resizeErr instanceof Error ? resizeErr : new Error('No se pudo comprimir la imagen.'));
          }
        };
        img.onerror = () => reject(new Error('decode_failed'));
        img.src = rawDataUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const isHeif = rawBytes
    ? isHeifImageBytes(rawBytes, file)
    : `${file.name || ''} ${file.type || ''}`.toLowerCase().includes('heic') ||
      `${file.name || ''} ${file.type || ''}`.toLowerCase().includes('heif');

  const workingBlob: Blob = rawBytes
    ? new Blob([Uint8Array.from(rawBytes)], {
        type: isHeif
          ? 'image/heic'
          : detectRasterMimeFromBytes(rawBytes, file.type || 'image/jpeg'),
      })
    : file;

  try {
    return await decodeBlobToDataUrl(workingBlob);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (isHeif || msg === 'decode_failed') {
      try {
        const heic2anyMod = (await import('heic2any')) as {
          default?: (opts: {blob: Blob; toType: string; quality: number}) => Promise<Blob | Blob[]>;
        };
        const converter = heic2anyMod.default;
        if (typeof converter === 'function') {
          const converted = await converter({
            blob: workingBlob,
            toType: 'image/jpeg',
            quality: 0.88,
          });
          const jpegBlob = Array.isArray(converted) ? converted[0] : converted;
          if (jpegBlob instanceof Blob && jpegBlob.size > 0) {
            return await decodeBlobToDataUrl(jpegBlob);
          }
        }
      } catch {
        // Fall through to helpful error below
      }
    }
    if (isHeif) {
      throw new Error(
        'No se pudo convertir esta foto HEIC en tu teléfono. Usa el botón "Tomar foto (Cámara)" o sube una captura de pantalla.'
      );
    }
    throw new Error(
      'No se pudo leer esa foto desde tu teléfono. Prueba con el botón "Tomar foto (Cámara)" o elige otra imagen JPG/PNG.'
    );
  }
}

export async function uploadCatalogMedia(file: File): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error(
      'Tu sesión de Google no está activa en esta pestaña. Recarga o vuelve a iniciar sesión para subir fotografías.'
    );
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Sin conexión a internet. Conéctate para subir fotografías al catálogo.');
  }
  const dataUrl = await compressImageToDataUrl(file, 280000);
  const mediaId = `med-${randomId(10)}`;
  const path = `product_media/${mediaId}`;
  try {
    await Promise.race([
      setDoc(doc(db, 'product_media', mediaId), {
        id: mediaId,
        dataUrl,
        createdBy: uid,
        createdAt: serverTimestamp(),
      }),
      new Promise<never>((_, reject) =>
        setTimeout(
          () =>
            reject(
              new Error(
                'La subida de la fotografía tardó demasiado. Verifica tu internet e inténtalo de nuevo.'
              )
            ),
          20000
        )
      ),
    ]);
    const uri = `ngmedia://${mediaId}`;
    mediaMemoryCache.set(uri, dataUrl);
    setOfflineMedia(uri, dataUrl).catch(() => {});
    return uri;
  } catch (err) {
    if (
      err instanceof Error &&
      err.message.includes('La subida de la fotografía tardó demasiado')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function uploadAndPreparePaymentProof(file: File): Promise<{
  url: string;
  dataUrl: string;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google primero para adjuntar tu comprobante de forma segura.');
  }
  const dataUrl = await compressImageToDataUrl(file, 280000);
  const proofId = `prf-${randomId(10)}`;
  const path = `order_proofs/${proofId}`;
  try {
    await setDoc(doc(db, 'order_proofs', proofId), {
      id: proofId,
      userId: uid,
      dataUrl,
      createdAt: serverTimestamp(),
    });
    const url = `ngproof://${proofId}`;
    mediaMemoryCache.set(url, dataUrl);
    return {url, dataUrl};
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function uploadPaymentProofMedia(file: File): Promise<string> {
  const res = await uploadAndPreparePaymentProof(file);
  return res.url;
}

export interface PaymentProofCheckResult {
  isPaymentReceipt: boolean;
  detectedAmount: number | null;
  expectedTotal: number;
  currency: string;
  matchesExactTotal: boolean;
  referenceNumber: string;
  bankOrApp: string;
  summary: string;
}

export async function verifyPaymentProofAmount(params: {
  imageDataUrl: string;
  expectedTotal: number;
}): Promise<PaymentProofCheckResult | null> {
  const user = auth.currentUser;
  if (!user || !params.imageDataUrl || !(params.expectedTotal > 0)) {
    return null;
  }
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/verify-payment-proof', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        imageDataUrl: params.imageDataUrl,
        expectedTotal: params.expectedTotal,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<PaymentProofCheckResult>;
    return {
      isPaymentReceipt: Boolean(data.isPaymentReceipt),
      detectedAmount:
        typeof data.detectedAmount === 'number' && Number.isFinite(data.detectedAmount)
          ? data.detectedAmount
          : null,
      expectedTotal: Number(data.expectedTotal ?? params.expectedTotal),
      currency: String(data.currency || 'HNL'),
      matchesExactTotal: Boolean(data.matchesExactTotal),
      referenceNumber: String(data.referenceNumber || ''),
      bankOrApp: String(data.bankOrApp || ''),
      summary: String(data.summary || ''),
    };
  } catch {
    return null;
  }
}

export async function uploadCommunityMedia(file: File, maxChars = 240000): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google primero para subir tu foto.');
  }
  const dataUrl = await compressImageToDataUrl(file, maxChars);
  const mediaId = `cmed-${randomId(10)}`;
  const path = `community_media/${mediaId}`;
  try {
    await setDoc(doc(db, 'community_media', mediaId), {
      id: mediaId,
      userId: uid,
      dataUrl,
      createdAt: serverTimestamp(),
    });
    const uri = `ngcmedia://${mediaId}`;
    mediaMemoryCache.set(uri, dataUrl);
    setOfflineMedia(uri, dataUrl).catch(() => {});
    return uri;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function resolveMediaUrl(url: string): Promise<string> {
  if (!url) return '';
  if (!url.startsWith('ngmedia://') && !url.startsWith('ngproof://') && !url.startsWith('ngcmedia://')) {
    return sanitizeImageSrc(url);
  }
  const cached = mediaMemoryCache.get(url);
  if (cached) return sanitizeImageSrc(cached);

  if (url.startsWith('ngmedia://')) {
    const mediaId = url.slice('ngmedia://'.length);
    const idbCached = await getOfflineMedia(url);
    if (idbCached) {
      mediaMemoryCache.set(url, idbCached);
      return idbCached;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return '';
    }
    const path = `product_media/${mediaId}`;
    try {
      const snap = await getDoc(doc(db, 'product_media', mediaId));
      if (!snap.exists()) return '';
      const dataUrl = String(snap.data().dataUrl || '');
      if (dataUrl) {
        mediaMemoryCache.set(url, dataUrl);
        setOfflineMedia(url, dataUrl).catch(() => {});
      }
      return dataUrl;
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return '';
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  if (url.startsWith('ngcmedia://')) {
    const mediaId = url.slice('ngcmedia://'.length);
    const idbCached = await getOfflineMedia(url);
    if (idbCached) {
      mediaMemoryCache.set(url, idbCached);
      return idbCached;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return '';
    }
    const path = `community_media/${mediaId}`;
    try {
      const snap = await getDoc(doc(db, 'community_media', mediaId));
      if (!snap.exists()) return '';
      const dataUrl = String(snap.data().dataUrl || '');
      if (dataUrl) {
        mediaMemoryCache.set(url, dataUrl);
        setOfflineMedia(url, dataUrl).catch(() => {});
      }
      return dataUrl;
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return '';
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  const proofId = url.slice('ngproof://'.length);
  const path = `order_proofs/${proofId}`;
  try {
    const snap = await getDoc(doc(db, 'order_proofs', proofId));
    if (!snap.exists()) return '';
    const dataUrl = String(snap.data().dataUrl || '');
    if (dataUrl) mediaMemoryCache.set(url, dataUrl);
    return dataUrl;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function warmCatalogMediaOffline(products: PublicProduct[], limit = 8): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const candidateUrls: string[] = [];
  for (const p of products) {
    const first = p.images?.[0];
    if (first && first.startsWith('ngmedia://') && !candidateUrls.includes(first)) {
      candidateUrls.push(first);
      if (candidateUrls.length >= limit) break;
    }
  }
  for (const url of candidateUrls) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) break;
    if (mediaMemoryCache.has(url)) continue;
    const alreadyInIdb = await hasOfflineMedia(url);
    if (alreadyInIdb) continue;
    try {
      await resolveMediaUrl(url);
    } catch {
      // ignore individual image prefetch failures
    }
    await new Promise((r) => window.setTimeout(r, 90));
  }
}

export function emailToEmployeeDocId(email: string): string {
  return `emp-${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`.slice(0, 128);
}

// ==================== AUTH & SEEDING ====================

export async function signInWithGooglePopup(adminOnly = false): Promise<UserProfile> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await syncSignedInUser(cred.user);
    if (adminOnly && (!isStaffRole(profile.role) || !profile.active)) {
      await signOut(auth);
      throw new Error('Esta cuenta de Google no está autorizada para acceder al Panel Administrativo.');
    }
    return profile;
  } catch (err: unknown) {
    const code = (err as {code?: string})?.code;
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Tu navegador bloqueó la ventana de Google. Si estás dentro de WhatsApp o Instagram, abre el enlace en Chrome o Safari e intenta de nuevo.'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Se cerró la ventana de inicio de sesión antes de completar.');
    }
    throw err instanceof Error ? err : new Error('No se pudo iniciar sesión con Google.');
  }
}

export async function signOutAccount(): Promise<void> {
  const uid = auth.currentUser?.uid;
  await clearOfflineUserProfile(uid);
  await signOut(auth);
}

export async function seedInitialStoreIfEmpty(): Promise<void> {
  const email = (auth.currentUser?.email || '').trim().toLowerCase();
  if (email !== SUPER_ADMIN_EMAIL) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const settingsRef = doc(db, 'store_settings', 'public');
  let existingSettings;
  try {
    existingSettings = await withTimeout(
      getDoc(settingsRef),
      5000,
      'Tiempo de espera agotado verificando configuración inicial.'
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      (err instanceof Error && err.name === 'TimeoutError') ||
      msg.includes('offline') ||
      msg.includes('unavailable')
    ) {
      return;
    }
    handleFirestoreError(err, OperationType.GET, 'store_settings/public');
  }
  if (existingSettings.exists()) return;

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'admins', 'primary'), {
      id: 'primary',
      name: 'Administradora Principal',
      email: SUPER_ADMIN_EMAIL,
      role: 'super_admin',
      permissions: {...FULL_PERMISSIONS},
      active: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'admins', 'backup'), {
      id: 'backup',
      name: 'Administradora de Respaldo',
      email: BACKUP_ADMIN_EMAIL,
      role: 'backup_admin',
      permissions: {...DEFAULT_BACKUP_PERMISSIONS},
      active: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(settingsRef, {
      ...DEFAULT_STORE_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    for (const cat of INITIAL_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        ...cat,
        updatedAt: serverTimestamp(),
      });
    }

    for (const col of DEFAULT_SPECIAL_COLLECTIONS) {
      batch.set(doc(db, 'collections', col.id), {
        ...col,
        updatedAt: serverTimestamp(),
      });
    }

    for (const prod of INITIAL_PRODUCTS) {
      const {costPrice, createdAt: _c, updatedAt: _u, ...publicFields} = prod;
      batch.set(doc(db, 'products', prod.id), {
        ...publicFields,
        priceOnConsult: Boolean(prod.priceOnConsult),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'product_costs', prod.id), {
        productId: prod.id,
        costPrice: Number(costPrice || 0),
        updatedAt: serverTimestamp(),
      });
    }

    for (const pm of DEFAULT_PAYMENT_METHODS) {
      batch.set(doc(db, 'payment_methods', pm.id), {
        ...pm,
        updatedAt: serverTimestamp(),
      });
    }

    for (const zone of DEFAULT_SHIPPING_ZONES) {
      batch.set(doc(db, 'shipping_zones', zone.id), {
        ...zone,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'initial_seed_batch');
  }
}

export async function syncSignedInUser(
  firebaseUser: FirebaseUser,
  guestFavorites: string[] = []
): Promise<UserProfile> {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  let role: UserProfile['role'] = 'customer';
  let permissions: AdminPermissions = {...EMPTY_PERMISSIONS};
  let adminActive = true;

  if (email === SUPER_ADMIN_EMAIL) {
    role = 'super_admin';
    permissions = {...FULL_PERMISSIONS};
    await seedInitialStoreIfEmpty();
  } else if (email === BACKUP_ADMIN_EMAIL) {
    try {
      const backupSnap = await withTimeout(
        getDoc(doc(db, 'admins', 'backup')),
        6000,
        'Tiempo de espera agotado verificando administrador secundario.'
      );
      if (backupSnap.exists()) {
        const d = backupSnap.data();
        adminActive = Boolean(d.active);
        if (adminActive) {
          role = 'backup_admin';
          permissions = mergeAdminPermissions(
            d.permissions as Partial<AdminPermissions>,
            DEFAULT_BACKUP_PERMISSIONS
          );
        }
      } else {
        role = 'backup_admin';
        permissions = {...DEFAULT_BACKUP_PERMISSIONS};
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        (err instanceof Error && err.name === 'TimeoutError') ||
        msg.includes('offline') ||
        msg.includes('unavailable')
      ) {
        role = 'backup_admin';
        permissions = {...DEFAULT_BACKUP_PERMISSIONS};
      } else {
        handleFirestoreError(err, OperationType.GET, 'admins/backup');
      }
    }
  } else if (email) {
    try {
      const empId = emailToEmployeeDocId(email);
      const empSnap = await withTimeout(
        getDoc(doc(db, 'employees', empId)),
        4500,
        'Tiempo de espera agotado verificando cuenta de colaborador.'
      );
      if (empSnap.exists()) {
        const ed = empSnap.data();
        if (Boolean(ed.active)) {
          role = 'employee';
          permissions = mergeAdminPermissions(
            ed.permissions as Partial<AdminPermissions>,
            EMPTY_PERMISSIONS
          );
          adminActive = true;
        }
      }
    } catch {
      // Standard customer accounts do not have an employees doc or may hit offline/not-found
    }
  }

  const userRef = doc(db, 'users', firebaseUser.uid);
  const path = `users/${firebaseUser.uid}`;
  try {
    const snap = await withTimeout(
      getDoc(userRef),
      7000,
      'Tiempo de espera agotado cargando perfil de usuario.'
    );
    if (!snap.exists()) {
      const initialName = (firebaseUser.displayName || email.split('@')[0] || 'Cliente').slice(0, 120);
      const initialAvatar = (firebaseUser.photoURL || '').slice(0, 500);
      const favs = [...new Set(guestFavorites.filter(Boolean))].slice(0, 200);
      await setDoc(userRef, {
        id: firebaseUser.uid,
        name: initialName,
        email,
        phone: '',
        avatarUrl: initialAvatar,
        active: true,
        addresses: [],
        favorites: favs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: firebaseUser.uid,
        name: initialName,
        email,
        phone: '',
        avatarUrl: initialAvatar,
        role,
        permissions,
        active: adminActive,
        addresses: [],
        favorites: favs,
        createdAt: new Date().toISOString(),
      };
    }

    const d = snap.data();
    const existingFavs = Array.isArray(d.favorites) ? (d.favorites as string[]) : [];
    const mergedFavs = [...new Set([...existingFavs, ...guestFavorites])].slice(0, 200);
    if (mergedFavs.length !== existingFavs.length) {
      await updateDoc(userRef, {
        favorites: mergedFavs,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: firebaseUser.uid,
      name: String(d.name || firebaseUser.displayName || 'Cliente'),
      email: String(d.email || email),
      phone: String(d.phone || ''),
      avatarUrl: String(d.avatarUrl ?? firebaseUser.photoURL ?? ''),
      nickname: String(d.nickname || ''),
      department: String(d.department || ''),
      city: String(d.city || ''),
      birthday: String(d.birthday || ''),
      preferredDelivery: (d.preferredDelivery as UserProfile['preferredDelivery']) || '',
      preferredCategories: Array.isArray(d.preferredCategories)
        ? (d.preferredCategories as string[])
        : [],
      profileNotes: String(d.profileNotes || ''),
      role,
      permissions,
      active: Boolean(d.active) && adminActive,
      addresses: Array.isArray(d.addresses) ? (d.addresses as SavedAddress[]) : [],
      favorites: mergedFavs,
      createdAt: tsToIso(d.createdAt),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      (err instanceof Error && err.name === 'TimeoutError') ||
      msg.includes('offline') ||
      msg.includes('unavailable')
    ) {
      const cached = getOfflineUserProfileSync();
      if (cached && cached.id === firebaseUser.uid) {
        return cached;
      }
      return {
        id: firebaseUser.uid,
        name: (firebaseUser.displayName || email.split('@')[0] || 'Cliente').slice(0, 120),
        email,
        phone: '',
        avatarUrl: (firebaseUser.photoURL || '').slice(0, 500),
        role,
        permissions,
        active: adminActive,
        addresses: [],
        favorites: [...new Set(guestFavorites.filter(Boolean))].slice(0, 200),
        createdAt: new Date().toISOString(),
      };
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCurrentUserProfile(updates: {
  name?: string;
  phone?: string;
  avatarUrl?: string;
  nickname?: string;
  department?: string;
  city?: string;
  birthday?: string;
  preferredDelivery?: '' | DeliveryType;
  preferredCategories?: string[];
  profileNotes?: string;
  addresses?: SavedAddress[];
  favorites?: string[];
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicia sesión primero.');
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {updatedAt: serverTimestamp()};
    if (typeof updates.name === 'string' && updates.name.trim()) {
      payload.name = updates.name.trim().slice(0, 120);
    }
    if (typeof updates.phone === 'string') {
      payload.phone = updates.phone.trim().slice(0, 40);
    }
    if (typeof updates.avatarUrl === 'string') {
      payload.avatarUrl = updates.avatarUrl.trim().slice(0, 500);
    }
    if (typeof updates.nickname === 'string') {
      payload.nickname = updates.nickname.trim().slice(0, 60);
    }
    if (typeof updates.department === 'string') {
      payload.department = updates.department.trim().slice(0, 80);
    }
    if (typeof updates.city === 'string') {
      payload.city = updates.city.trim().slice(0, 80);
    }
    if (typeof updates.birthday === 'string') {
      const cleanBday = updates.birthday.trim();
      if (cleanBday === '' || /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(cleanBday)) {
        payload.birthday = cleanBday;
      }
    }
    if (
      updates.preferredDelivery === '' ||
      updates.preferredDelivery === 'domicilio' ||
      updates.preferredDelivery === 'punto_entrega' ||
      updates.preferredDelivery === 'retiro_acordado'
    ) {
      payload.preferredDelivery = updates.preferredDelivery;
    }
    if (Array.isArray(updates.preferredCategories)) {
      payload.preferredCategories = [
        ...new Set(updates.preferredCategories.filter((c) => typeof c === 'string' && c.trim())),
      ].slice(0, 20);
    }
    if (typeof updates.profileNotes === 'string') {
      payload.profileNotes = updates.profileNotes.trim().slice(0, 400);
    }
    if (Array.isArray(updates.addresses)) {
      payload.addresses = updates.addresses.slice(0, 10);
    }
    if (Array.isArray(updates.favorites)) {
      payload.favorites = [...new Set(updates.favorites)].slice(0, 200);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ==================== PUBLIC STOREFRONT ====================

function mapProductDoc(id: string, d: Record<string, unknown>): PublicProduct {
  return {
    id,
    sku: String(d.sku || ''),
    barcode: String(d.barcode || ''),
    name: String(d.name || ''),
    description: String(d.description || ''),
    images: Array.isArray(d.images) ? (d.images as string[]) : [],
    categoryId: String(d.categoryId || ''),
    subcategory: String(d.subcategory || ''),
    collectionIds: Array.isArray(d.collectionIds)
      ? (d.collectionIds.filter((x) => typeof x === 'string') as string[])
      : [],
    tags: Array.isArray(d.tags)
      ? (d.tags.filter((x) => typeof x === 'string') as string[])
      : [],
    characters: Array.isArray(d.characters)
      ? (d.characters.filter((x) => typeof x === 'string') as string[])
      : [],
    brand: String(d.brand || ''),
    condition:
      d.condition === 'segunda_mano' || String(d.categoryId || '') === 'cat-calzado'
        ? 'segunda_mano'
        : d.condition === 'nuevo'
        ? 'nuevo'
        : undefined,
    shoeSize: String(d.shoeSize || ''),
    sizePending: Boolean(d.sizePending),
    color: String(d.color || ''),
    footwearType: String(d.footwearType || ''),
    salePrice: Number(d.salePrice || 0),
    priceOnConsult: Boolean(d.priceOnConsult),
    stock: Number(d.stock || 0),
    minStockAlert:
      d.minStockAlert !== undefined &&
      d.minStockAlert !== null &&
      Number.isFinite(Number(d.minStockAlert))
        ? Math.max(0, Number(d.minStockAlert))
        : 5,
    status: (d.status as PublicProduct['status']) || 'disponible',
    discountPercent: Number(d.discountPercent || 0),
    isFeatured: Boolean(d.isFeatured),
    isNew:
      d.condition === 'segunda_mano' || String(d.categoryId || '') === 'cat-calzado'
        ? false
        : Boolean(d.isNew),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export function buildFallbackStorefrontData(): StorefrontData {
  return {
    settings: DEFAULT_STORE_SETTINGS,
    categories: [...INITIAL_CATEGORIES].sort((a, b) => a.order - b.order),
    collections: [...DEFAULT_SPECIAL_COLLECTIONS].sort((a, b) => a.order - b.order),
    products: INITIAL_PRODUCTS.map(({costPrice: _c, ...rest}) => rest),
    paymentMethods: DEFAULT_PAYMENT_METHODS.filter((p) => p.active),
    shippingZones: DEFAULT_SHIPPING_ZONES.filter((z) => z.active),
    quantityPromos: [],
    seeded: false,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      const err = new Error(timeoutMessage);
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function decodeFirestoreRestValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue ?? 0);
  if ('doubleValue' in v) return Number(v.doubleValue ?? 0);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const arr = (v.arrayValue as {values?: unknown[]}).values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as {fields?: Record<string, unknown>}).fields;
    return decodeFirestoreRestFields(fields);
  }
  return undefined;
}

function decodeFirestoreRestFields(fields?: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [key, rawVal] of Object.entries(fields)) {
    out[key] = decodeFirestoreRestValue(rawVal);
  }
  return out;
}

async function fetchRestCollectionDocs(
  baseUrl: string,
  collectionName: string
): Promise<{id: string; data: Record<string, unknown>}[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7500);
  try {
    const res = await fetch(`${baseUrl}:runQuery`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        structuredQuery: {
          from: [{collectionId: collectionName}],
        },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`REST ${collectionName} HTTP ${res.status}`);
    const rows = (await res.json()) as {
      document?: {
        name?: string;
        fields?: Record<string, unknown>;
        createTime?: string;
        updateTime?: string;
      };
    }[];
    const docs: {id: string; data: Record<string, unknown>}[] = [];
    if (!Array.isArray(rows)) return docs;
    for (const row of rows) {
      const docObj = row.document;
      if (!docObj?.name) continue;
      const id = String(docObj.name).split('/').pop() || '';
      if (!id) continue;
      const data = decodeFirestoreRestFields(docObj.fields);
      if (!data.createdAt && docObj.createTime) data.createdAt = docObj.createTime;
      if (!data.updatedAt && docObj.updateTime) data.updatedAt = docObj.updateTime;
      docs.push({id, data});
    }
    return docs;
  } finally {
    window.clearTimeout(timer);
  }
}

function mapCollectionDoc(id: string, d: Record<string, unknown>): SpecialCollection {
  return {
    id,
    name: String(d.name || ''),
    slug: String(d.slug || ''),
    description: String(d.description || ''),
    accentColor: String(d.accentColor || '#B85A74'),
    group: (d.group as CollectionGroup) || 'tematica',
    isFeatured: Boolean(d.isFeatured),
    active: d.active !== false,
    order: Number(d.order || 0),
  };
}

function mapStorefrontRawData(params: {
  sd: Record<string, unknown>;
  catDocs: {id: string; data: Record<string, unknown>}[];
  colDocs: {id: string; data: Record<string, unknown>}[];
  prodDocs: {id: string; data: Record<string, unknown>}[];
  pmDocs: {id: string; data: Record<string, unknown>}[];
  zoneDocs: {id: string; data: Record<string, unknown>}[];
  promoDocs: {id: string; data: Record<string, unknown>}[];
}): StorefrontData {
  const {sd, catDocs, colDocs, prodDocs, pmDocs, zoneDocs, promoDocs} = params;
  const settings: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    storeName: String(sd.storeName || DEFAULT_STORE_SETTINGS.storeName),
    welcomeMessage: String(sd.welcomeMessage || ''),
    logoUrl: String(sd.logoUrl || DEFAULT_STORE_SETTINGS.logoUrl),
    mascotUrl: String(sd.mascotUrl || DEFAULT_STORE_SETTINGS.mascotUrl),
    phone: String(sd.phone || DEFAULT_STORE_SETTINGS.phone),
    whatsapp: String(sd.whatsapp || DEFAULT_STORE_SETTINGS.whatsapp),
    facebookUrl: String(sd.facebookUrl || ''),
    instagramUrl: String(sd.instagramUrl || ''),
    address: String(sd.address || ''),
    businessHours: String(sd.businessHours || ''),
    freeShippingThreshold: Number(sd.freeShippingThreshold ?? 1200),
    defaultMinStockAlert: Number(sd.defaultMinStockAlert ?? 5),
    seasonalTheme: normalizeSeasonalMode(sd.seasonalTheme),
    legalName: String(sd.legalName || DEFAULT_STORE_SETTINGS.legalName || 'Nissy Glow'),
    rtn: String(sd.rtn || ''),
    invoicePrefix: String(sd.invoicePrefix || DEFAULT_STORE_SETTINGS.invoicePrefix || 'FAC'),
    invoiceFooterNote: String(sd.invoiceFooterNote ?? DEFAULT_STORE_SETTINGS.invoiceFooterNote ?? ''),
    banners: Array.isArray(sd.banners) ? (sd.banners as StoreSettings['banners']) : DEFAULT_STORE_SETTINGS.banners,
    faqs: Array.isArray(sd.faqs) ? (sd.faqs as StoreSettings['faqs']) : DEFAULT_STORE_SETTINGS.faqs,
  };

  const rawCategories: Category[] = catDocs
    .map((c) => {
      const d = c.data;
      return {
        id: c.id,
        name: String(d.name || ''),
        slug: String(d.slug || ''),
        subcategories: Array.isArray(d.subcategories) ? (d.subcategories as string[]) : [],
        order: Number(d.order || 0),
      };
    })
    .sort((a, b) => a.order - b.order);

  const {categories, duplicateIdToCanonicalId} = dedupeCategoriesCanonical(rawCategories);

  const collections: SpecialCollection[] =
    colDocs.length > 0
      ? colDocs
          .map((c) => mapCollectionDoc(c.id, c.data))
          .filter((c) => c.active)
          .sort((a, b) => a.order - b.order)
      : [...DEFAULT_SPECIAL_COLLECTIONS].sort((a, b) => a.order - b.order);

  const rawProducts: PublicProduct[] = prodDocs
    .map((p) => mapProductDoc(p.id, p.data))
    .filter((p) => p.status !== 'descontinuado');
  const products = remapProductCategoryIds(rawProducts, duplicateIdToCanonicalId);

  const paymentMethods: PaymentMethod[] = pmDocs
    .map((m) => m.data as unknown as PaymentMethod)
    .filter((m) => m.active);

  const shippingZones: ShippingZone[] = zoneDocs
    .map((z) => z.data as unknown as ShippingZone)
    .filter((z) => z.active);

  const quantityPromos: QuantityPromo[] = promoDocs
    .map((qp) => qp.data as unknown as QuantityPromo)
    .filter((qp) => qp.active);

  return {
    settings,
    categories,
    collections,
    products,
    paymentMethods,
    shippingZones,
    quantityPromos,
    seeded: true,
  };
}

async function fetchStorefrontViaRest(): Promise<StorefrontData> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 6500);
  let settingsRes: Response;
  try {
    settingsRes = await fetch(`${baseUrl}/store_settings/public`, {signal: controller.signal});
  } finally {
    window.clearTimeout(timer);
  }
  if (settingsRes.status === 404) {
    return buildFallbackStorefrontData();
  }
  if (!settingsRes.ok) {
    throw new Error(`REST store_settings HTTP ${settingsRes.status}`);
  }
  const settingsJson = (await settingsRes.json()) as {fields?: Record<string, unknown>};
  const sd = decodeFirestoreRestFields(settingsJson.fields);

  const [catDocs, colDocs, prodDocs, pmDocs, zoneDocs, promoDocs] = await Promise.all([
    fetchRestCollectionDocs(baseUrl, 'categories'),
    fetchRestCollectionDocs(baseUrl, 'collections').catch(() => []),
    fetchRestCollectionDocs(baseUrl, 'products'),
    fetchRestCollectionDocs(baseUrl, 'payment_methods'),
    fetchRestCollectionDocs(baseUrl, 'shipping_zones'),
    fetchRestCollectionDocs(baseUrl, 'quantity_promos'),
  ]);

  return mapStorefrontRawData({sd, catDocs, colDocs, prodDocs, pmDocs, zoneDocs, promoDocs});
}

export async function fetchStorefront(): Promise<StorefrontData> {
  try {
    const settingsSnap = await withTimeout(
      getDoc(doc(db, 'store_settings', 'public')),
      5000,
      'La conexión con la tienda tardó demasiado. Verifica tu internet e intenta de nuevo.'
    );
    if (!settingsSnap.exists()) {
      return buildFallbackStorefrontData();
    }

    const [catSnap, colSnap, prodSnap, pmSnap, zoneSnap, promoSnap] = await withTimeout(
      Promise.all([
        getDocs(collection(db, 'categories')),
        getDocs(collection(db, 'collections')).catch(() => null),
        getDocs(collection(db, 'products')),
        getDocs(collection(db, 'payment_methods')),
        getDocs(collection(db, 'shipping_zones')),
        getDocs(collection(db, 'quantity_promos')),
      ]),
      5500,
      'El catálogo tardó demasiado en responder. Verifica tu conexión e intenta de nuevo.'
    );

    return mapStorefrontRawData({
      sd: settingsSnap.data() as Record<string, unknown>,
      catDocs: catSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})),
      colDocs: colSnap ? colSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})) : [],
      prodDocs: prodSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})),
      pmDocs: pmSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})),
      zoneDocs: zoneSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})),
      promoDocs: promoSnap.docs.map((d) => ({id: d.id, data: d.data() as Record<string, unknown>})),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransientTransportErr =
      (err instanceof Error && err.name === 'TimeoutError') ||
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('tardó demasiado');

    if (isTransientTransportErr) {
      try {
        return await fetchStorefrontViaRest();
      } catch {
        // Transient network unavailability; throw without triggering fatal Firestore console.error
        throw new Error('No se pudo actualizar el catálogo desde la nube en este momento.');
      }
    }
    handleFirestoreError(err, OperationType.GET, 'storefront');
  }
}

// ==================== QUOTE, ORDERS & INQUIRIES ====================

export interface CartQuoteResult {
  errors: string[];
  lineItems: OrderItem[];
  zone?: ShippingZone;
  validCoupon?: Coupon;
  isBuiltinCoupon?: boolean;
  subtotal: number;
  discountTotal: number;
  quantityDiscountTotal: number;
  couponDiscountTotal: number;
  shippingCost: number;
  total: number;
}

export async function calculateCartQuote(params: {
  items: {productId: string; quantity: number}[];
  couponCode?: string;
  shippingZoneId: string;
  products: PublicProduct[];
  shippingZones: ShippingZone[];
  quantityPromos: QuantityPromo[];
  freeShippingThreshold: number;
  resolvedSeason?: ResolvedSeason;
}): Promise<CartQuoteResult> {
  const errors: string[] = [];
  const lineItems: OrderItem[] = [];
  let subtotal = 0;
  let discountTotal = 0;

  for (const reqItem of params.items) {
    const qty = Math.floor(Number(reqItem.quantity));
    if (!qty || qty <= 0) {
      errors.push('Cantidad inválida en el carrito.');
      continue;
    }
    const product = params.products.find((p) => p.id === reqItem.productId);
    if (!product) {
      errors.push('Uno de los productos del carrito ya no existe.');
      continue;
    }
    if (product.status !== 'disponible') {
      errors.push(`"${product.name}" no está disponible actualmente.`);
      continue;
    }
    if (product.priceOnConsult || product.salePrice <= 0) {
      errors.push(`"${product.name}" tiene precio por consulta. Contáctanos antes de ordenar.`);
      continue;
    }
    if (product.stock < qty) {
      errors.push(`Existencias insuficientes para "${product.name}" (disponibles: ${product.stock}).`);
      continue;
    }

    const baseLine = product.salePrice * qty;
    const itemDiscount =
      product.discountPercent > 0
        ? Math.round(((baseLine * product.discountPercent) / 100) * 100) / 100
        : 0;
    const lineTotal = Math.max(0, Math.round((baseLine - itemDiscount) * 100) / 100);
    subtotal += baseLine;
    discountTotal += itemDiscount;

    lineItems.push({
      productId: product.id,
      sku: product.sku,
      name: product.name,
      image: product.images[0] || '',
      unitPrice: product.salePrice,
      quantity: qty,
      discountPercent: product.discountPercent,
      lineTotal,
    });
  }

  const afterProductDiscount = Math.max(0, subtotal - discountTotal);
  const regularItemsSubtotal = lineItems.reduce(
    (sum, item) => (item.discountPercent > 0 ? sum : sum + item.lineTotal),
    0,
  );

  const effectivePromos: QuantityPromo[] =
    params.resolvedSeason === 'aniversario' &&
    !params.quantityPromos.some((q) => q.id === ANNIVERSARY_QUANTITY_PROMO.id)
      ? [...params.quantityPromos, ANNIVERSARY_QUANTITY_PROMO]
      : params.quantityPromos;

  let quantityDiscountTotal = 0;
  for (const qp of effectivePromos.filter((q) => q.active)) {
    const matchingQty = lineItems.reduce((acc, item) => {
      const prod = params.products.find((p) => p.id === item.productId);
      if (!prod) return acc;
      if (qp.categoryId === 'all' || prod.categoryId === qp.categoryId) return acc + item.quantity;
      return acc;
    }, 0);
    if (matchingQty >= qp.minQuantity) {
      const matchingAmount = lineItems.reduce((acc, item) => {
        const prod = params.products.find((p) => p.id === item.productId);
        if (!prod) return acc;
        if (qp.categoryId === 'all' || prod.categoryId === qp.categoryId) return acc + item.lineTotal;
        return acc;
      }, 0);
      const promoSaving = Math.round(((matchingAmount * qp.discountPercent) / 100) * 100) / 100;
      if (promoSaving > quantityDiscountTotal) quantityDiscountTotal = promoSaving;
    }
  }

  let couponDiscountTotal = 0;
  let validCoupon: Coupon | undefined;
  let isBuiltinCoupon = false;
  const cleanCode = (params.couponCode || '').trim().toUpperCase();

  const applyProtectedCoupon = (resolvedCup: Coupon) => {
    if (!resolvedCup.active) {
      errors.push('Este cupón ya no está activo.');
      return;
    }
    if (resolvedCup.expiresAt && new Date(resolvedCup.expiresAt).getTime() < Date.now()) {
      errors.push('Este cupón ya ha expirado.');
      return;
    }
    if (afterProductDiscount < resolvedCup.minSubtotal) {
      errors.push(`Este cupón requiere una compra mínima de L ${resolvedCup.minSubtotal.toFixed(2)}.`);
      return;
    }
    if (regularItemsSubtotal <= 0) {
      errors.push('Este cupón aplica solo a productos a precio regular (los de tu carrito ya tienen oferta).');
      return;
    }

    const candidateCouponDiscount =
      resolvedCup.discountType === 'percent'
        ? Math.round(((regularItemsSubtotal * resolvedCup.value) / 100) * 100) / 100
        : Math.min(regularItemsSubtotal, resolvedCup.value);

    validCoupon = resolvedCup;
    if (quantityDiscountTotal >= candidateCouponDiscount) {
      couponDiscountTotal = 0;
    } else {
      quantityDiscountTotal = 0;
      couponDiscountTotal = candidateCouponDiscount;
    }
  };

  if (cleanCode) {
    const builtinAniv =
      params.resolvedSeason === 'aniversario'
        ? ANNIVERSARY_COUPONS.find((c) => c.code === cleanCode)
        : undefined;
    try {
      const cupSnap = await getDoc(doc(db, 'coupons', cleanCode));
      let resolvedCup: Coupon | undefined;
      if (cupSnap.exists()) {
        resolvedCup = cupSnap.data() as Coupon;
        isBuiltinCoupon = false;
      } else if (builtinAniv) {
        resolvedCup = builtinAniv;
        isBuiltinCoupon = true;
      }

      if (!resolvedCup) {
        errors.push('El cupón ingresado no es válido.');
      } else {
        applyProtectedCoupon(resolvedCup);
      }
    } catch {
      if (builtinAniv) {
        isBuiltinCoupon = true;
        applyProtectedCoupon(builtinAniv);
      } else {
        errors.push('No se pudo validar el cupón ingresado.');
      }
    }
  }

  const zone = params.shippingZones.find((z) => z.id === params.shippingZoneId && z.active);
  if (!zone) {
    errors.push('Selecciona una zona o método de entrega válido.');
  }

  const netMerchandise = Math.max(0, afterProductDiscount - quantityDiscountTotal - couponDiscountTotal);
  let shippingCost = zone ? zone.cost : 0;
  if (
    zone &&
    zone.deliveryType === 'domicilio' &&
    params.freeShippingThreshold > 0 &&
    netMerchandise >= params.freeShippingThreshold
  ) {
    shippingCost = 0;
  }

  const total = Math.round((netMerchandise + shippingCost) * 100) / 100;

  return {
    errors,
    lineItems,
    zone,
    validCoupon,
    isBuiltinCoupon,
    subtotal: Math.round(subtotal * 100) / 100,
    discountTotal: Math.round(discountTotal * 100) / 100,
    quantityDiscountTotal: Math.round(quantityDiscountTotal * 100) / 100,
    couponDiscountTotal: Math.round(couponDiscountTotal * 100) / 100,
    shippingCost: Math.round(shippingCost * 100) / 100,
    total,
  };
}

export async function createCustomerOrder(params: {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingZoneId: string;
  deliveryAddress: string;
  deliveryReference: string;
  paymentMethod: PaymentMethod;
  paymentProofUrl: string;
  transferReference: string;
  couponCode: string;
  notes: string;
  items: {productId: string; quantity: number}[];
  products: PublicProduct[];
  shippingZones: ShippingZone[];
  quantityPromos: QuantityPromo[];
  freeShippingThreshold: number;
  resolvedSeason?: ResolvedSeason;
}): Promise<Order> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google para confirmar tu pedido.');
  }

  const customerName = params.customerName.trim().slice(0, 120);
  const customerEmail = params.customerEmail.trim().toLowerCase().slice(0, 160);
  const customerPhone = params.customerPhone.trim().slice(0, 40);
  const deliveryAddress = params.deliveryAddress.trim().slice(0, 400);

  if (customerName.length < 2) throw new Error('Ingresa el nombre completo del destinatario.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) throw new Error('Ingresa un correo electrónico válido.');
  if (customerPhone.length < 7) throw new Error('Ingresa un número de teléfono válido.');

  const quote = await calculateCartQuote({
    items: params.items,
    couponCode: params.couponCode,
    shippingZoneId: params.shippingZoneId,
    products: params.products,
    shippingZones: params.shippingZones,
    quantityPromos: params.quantityPromos,
    freeShippingThreshold: params.freeShippingThreshold,
    resolvedSeason: params.resolvedSeason,
  });

  if (quote.errors.length > 0 || !quote.zone) {
    throw new Error(quote.errors[0] || 'No se pudo procesar el pedido.');
  }
  if (quote.zone.deliveryType === 'domicilio' && deliveryAddress.length < 6) {
    throw new Error('Ingresa la dirección completa para entrega a domicilio.');
  }
  if (params.paymentMethod.requiresProof && !params.paymentProofUrl && !params.transferReference.trim()) {
    throw new Error('Primero solicita el número de cuenta por WhatsApp, realiza la transferencia y adjunta tu comprobante o referencia.');
  }
  const orderId = `ord-${randomId(10)}`;
  const referenceCode = generateOrderReference();
  const initialStatus: OrderStatus = params.paymentMethod.requiresProof ? 'pendiente_pago' : 'pedido_recibido';
  const nowIso = new Date().toISOString();
  const initialNote = params.paymentMethod.requiresProof
    ? 'Pedido registrado con comprobante. En espera de verificación por parte de Nissy Glow.'
    : 'Pedido recibido para pago contra entrega.';
  const statusHistory = [{status: initialStatus, timestamp: nowIso, note: initialNote}];

  const orderDocPayload = {
    id: orderId,
    referenceCode,
    userId: uid,
    customerName,
    customerEmail,
    customerPhone,
    deliveryType: quote.zone.deliveryType,
    deliveryZoneId: quote.zone.id,
    deliveryZoneName: quote.zone.name.slice(0, 160),
    deliveryAddress: (deliveryAddress || quote.zone.name).slice(0, 400),
    deliveryReference: params.deliveryReference.trim().slice(0, 300),
    paymentMethodId: params.paymentMethod.id,
    paymentMethodName: params.paymentMethod.name.slice(0, 160),
    paymentRequiresProof: params.paymentMethod.requiresProof,
    paymentProofUrl: (params.paymentProofUrl || '').slice(0, 500),
    transferReference: params.transferReference.trim().slice(0, 100),
    paymentVerified: false,
    status: initialStatus,
    items: quote.lineItems,
    subtotal: quote.subtotal,
    discountTotal: quote.discountTotal,
    quantityDiscountTotal: quote.quantityDiscountTotal,
    couponCode: quote.validCoupon ? quote.validCoupon.code : '',
    couponDiscountTotal: quote.couponDiscountTotal,
    shippingCost: quote.shippingCost,
    total: quote.total,
    stockDeducted: false,
    notes: params.notes.trim().slice(0, 1000),
    statusHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const trackingPayload = {
    orderId,
    userId: uid,
    referenceCode,
    status: initialStatus,
    paymentVerified: false,
    deliveryType: quote.zone.deliveryType,
    deliveryZoneName: quote.zone.name.slice(0, 160),
    total: quote.total,
    statusHistory,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', orderId), orderDocPayload);
    batch.set(doc(db, 'order_tracking', referenceCode), trackingPayload);
    if (quote.validCoupon && !quote.isBuiltinCoupon) {
      batch.update(doc(db, 'coupons', quote.validCoupon.id), {
        usageCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      ...orderDocPayload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function fetchMyOrders(userId: string): Promise<Order[]> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return [];
  }
  const path = 'orders';
  try {
    const q = query(collection(db, 'orders'), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Order),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('offline') || msg.includes('unavailable')) {
      return [];
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function attachCustomerOrderProof(params: {
  orderId: string;
  paymentProofUrl: string;
  transferReference: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google para adjuntar tu comprobante.');
  }
  const cleanProof = (params.paymentProofUrl || '').trim().slice(0, 500);
  const cleanRef = (params.transferReference || '').trim().slice(0, 100);
  if (!cleanProof && !cleanRef) {
    throw new Error('Sube una captura del comprobante o escribe el número de referencia.');
  }
  if (cleanProof && !/^(ngproof:\/\/|https:\/\/)/.test(cleanProof)) {
    throw new Error('El formato del comprobante no es válido.');
  }
  const path = `orders/${params.orderId}`;
  try {
    await updateDoc(doc(db, 'orders', params.orderId), {
      paymentProofUrl: cleanProof,
      transferReference: cleanRef,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function trackOrderByReference(referenceCode: string): Promise<TrackOrderResult> {
  const ref = referenceCode.trim().toUpperCase();
  const path = `order_tracking/${ref}`;
  try {
    const snap = await getDoc(doc(db, 'order_tracking', ref));
    if (!snap.exists()) {
      throw new Error('No encontramos un pedido con ese código de referencia.');
    }
    const d = snap.data();
    return {
      referenceCode: String(d.referenceCode),
      status: d.status as OrderStatus,
      paymentVerified: Boolean(d.paymentVerified),
      deliveryType: d.deliveryType as DeliveryType,
      deliveryZoneName: String(d.deliveryZoneName),
      total: Number(d.total || 0),
      createdAt: tsToIso(d.createdAt),
      statusHistory: Array.isArray(d.statusHistory) ? d.statusHistory : [],
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('No encontramos')) throw err;
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function submitCustomerInquiry(params: {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google para enviar tu consulta de forma segura.');
  }
  const name = params.name.trim().slice(0, 120);
  const email = params.email.trim().toLowerCase().slice(0, 160);
  const message = params.message.trim().slice(0, 2000);
  if (name.length < 2) throw new Error('Ingresa tu nombre.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Ingresa un correo electrónico válido.');
  if (message.length < 5) throw new Error('Escribe tu consulta con más detalle.');

  const id = `inq-${randomId(8)}`;
  try {
    await setDoc(doc(db, 'inquiries', id), {
      id,
      userId: uid,
      name,
      email,
      phone: params.phone.trim().slice(0, 40),
      subject: (params.subject || 'Consulta general').trim().slice(0, 200),
      message,
      status: 'pendiente',
      adminReply: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `inquiries/${id}`);
  }
}

// ==================== ADMIN DATA OPERATIONS ====================

export async function fetchAdminProductsAndCategories(): Promise<{
  products: AdminProduct[];
  categories: Category[];
  collections: SpecialCollection[];
}> {
  try {
    await seedInitialStoreIfEmpty();
    const [prodSnap, costSnap, catSnap, colSnap] = await Promise.all([
      getDocs(collection(db, 'products')),
      getDocs(collection(db, 'product_costs')),
      getDocs(collection(db, 'categories')),
      getDocs(collection(db, 'collections')).catch(() => null),
    ]);

    const costMap = new Map<string, number>();
    for (const c of costSnap.docs) {
      costMap.set(c.id, Number(c.data().costPrice || 0));
    }

    const rawProducts: AdminProduct[] = prodSnap.docs
      .map((p) => ({
        ...mapProductDoc(p.id, p.data()),
        costPrice: costMap.get(p.id) ?? 0,
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const rawCategories: Category[] = catSnap.docs
      .map((c) => {
        const d = c.data();
        return {
          id: c.id,
          name: String(d.name || ''),
          slug: String(d.slug || ''),
          subcategories: Array.isArray(d.subcategories) ? (d.subcategories as string[]) : [],
          order: Number(d.order || 0),
        };
      })
      .sort((a, b) => a.order - b.order);

    const {categories, duplicateIdToCanonicalId, legacyDuplicateIds} =
      dedupeCategoriesCanonical(rawCategories);
    const products = remapProductCategoryIds(rawProducts, duplicateIdToCanonicalId);

    // Silently clean up exact duplicate category docs in Firestore once an admin loads the catalog
    if (legacyDuplicateIds.length > 0 && auth.currentUser) {
      void (async () => {
        try {
          const cleanupBatch = writeBatch(db);
          for (const cat of categories) {
            if (rawCategories.some((rc) => duplicateIdToCanonicalId.get(rc.id) === cat.id)) {
              cleanupBatch.set(doc(db, 'categories', cat.id), {
                ...cat,
                updatedAt: serverTimestamp(),
              });
            }
          }
          for (const p of rawProducts) {
            const canonical = duplicateIdToCanonicalId.get(p.categoryId);
            if (canonical && canonical !== p.categoryId) {
              cleanupBatch.update(doc(db, 'products', p.id), {
                categoryId: canonical,
                updatedAt: serverTimestamp(),
              });
            }
          }
          for (const dupId of legacyDuplicateIds) {
            cleanupBatch.delete(doc(db, 'categories', dupId));
          }
          await cleanupBatch.commit();
        } catch {
          // Non-blocking background cleanup; manual sync also runs this cleanly
        }
      })();
    }

    const collections: SpecialCollection[] = colSnap
      ? colSnap.docs
          .map((c) => mapCollectionDoc(c.id, c.data() as Record<string, unknown>))
          .sort((a, b) => a.order - b.order)
      : [];

    const footwearCoreCat = CORE_14_CATEGORIES.find((c) => c.id === 'cat-calzado');
    if (footwearCoreCat && !categories.some((c) => c.id === 'cat-calzado')) {
      categories.push(footwearCoreCat);
      categories.sort((a, b) => a.order - b.order);
    }

    return {products, categories, collections};
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'products');
  }
}

export async function saveAdminProduct(
  input: Partial<AdminProduct>,
  allProducts: AdminProduct[],
  actorEmail: string
): Promise<void> {
  const name = (input.name || '').trim().slice(0, 200);
  if (name.length < 2) throw new Error('El nombre del producto es obligatorio.');

  const priceOnConsult = Boolean(input.priceOnConsult);
  const salePrice = priceOnConsult ? 0 : Number(input.salePrice || 0);
  const costPrice = Math.max(0, Number(input.costPrice || 0));
  const stock = Math.max(0, Math.floor(Number(input.stock || 0)));

  if (!priceOnConsult && salePrice <= 0) {
    throw new Error('El precio de venta debe ser mayor a L 0 o marca "Precio por consulta".');
  }

  const sku = ((input.sku && input.sku.trim()) || generateNextProductSku(allProducts)).slice(0, 40);
  const barcode = (input.barcode || '').trim().slice(0, 64);
  const dupSku = allProducts.some(
    (p) => p.id !== input.id && p.sku.toLowerCase() === sku.toLowerCase()
  );
  if (dupSku) throw new Error('Ya existe otro producto con ese código.');
  if (
    barcode &&
    allProducts.some((p) => p.id !== input.id && (p.barcode || '').toLowerCase() === barcode.toLowerCase())
  ) {
    throw new Error('Ya existe otro producto con ese código de barras.');
  }

  const isEdit = Boolean(input.id);
  const productId = input.id || `prod-${randomId(8)}`;
  const existingProd = isEdit ? allProducts.find((p) => p.id === productId) : undefined;

  let nextStatus = input.status || 'disponible';
  if (stock === 0 && nextStatus === 'disponible') nextStatus = 'agotado';
  if (isEdit && existingProd && stock > 0 && existingProd.stock === 0 && nextStatus === 'agotado') {
    nextStatus = 'disponible';
  }

  const images = Array.isArray(input.images)
    ? input.images.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 500).slice(0, 8)
    : [];

  const collectionIds = Array.isArray(input.collectionIds)
    ? Array.from(new Set(input.collectionIds.map((x) => String(x).trim()).filter(Boolean))).slice(0, 25)
    : [];
  const tags = Array.isArray(input.tags)
    ? Array.from(new Set(input.tags.map((x) => String(x).trim().toLowerCase()).filter(Boolean))).slice(0, 30)
    : [];
  const characters = Array.isArray(input.characters)
    ? Array.from(new Set(input.characters.map((x) => String(x).trim()).filter(Boolean))).slice(0, 15)
    : [];
  const brand = String(input.brand || '').trim().slice(0, 100);
  const categoryId = (input.categoryId || 'cat-belleza').slice(0, 128);
  const footwearType = String(input.footwearType || '').trim().slice(0, 80);
  const color = String(input.color || '').trim().slice(0, 80);
  const shoeSize = String(input.shoeSize || '').trim().slice(0, 40);
  const isFootwear = categoryId === 'cat-calzado' || Boolean(footwearType);
  const condition: ProductCondition =
    isFootwear || input.condition === 'segunda_mano' ? 'segunda_mano' : 'nuevo';
  const sizePending =
    condition === 'segunda_mano' && isFootwear
      ? !shoeSize || Boolean(input.sizePending)
      : Boolean(input.sizePending);
  const finalIsNew = condition === 'segunda_mano' ? false : input.isNew !== false;

  try {
    const batch = writeBatch(db);
    let createdAtField: unknown = serverTimestamp();

    if (isEdit) {
      const existingDoc = await getDoc(doc(db, 'products', productId));
      if (existingDoc.exists() && existingDoc.data().createdAt) {
        createdAtField = existingDoc.data().createdAt;
      }
    }

    if (categoryId === 'cat-calzado') {
      const calCat = CORE_14_CATEGORIES.find((c) => c.id === 'cat-calzado');
      if (calCat) {
        const calSnap = await getDoc(doc(db, 'categories', 'cat-calzado')).catch(() => null);
        if (!calSnap || !calSnap.exists()) {
          batch.set(doc(db, 'categories', 'cat-calzado'), {
            ...calCat,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.set(doc(db, 'products', productId), {
      id: productId,
      sku,
      barcode,
      name,
      description: (input.description || '').trim().slice(0, 2000),
      images,
      categoryId,
      subcategory: (input.subcategory || '').trim().slice(0, 100),
      collectionIds,
      tags,
      characters,
      brand,
      condition,
      shoeSize,
      sizePending,
      color,
      footwearType,
      salePrice,
      priceOnConsult,
      stock,
      minStockAlert: Math.max(0, Number(input.minStockAlert ?? 5)),
      status: nextStatus,
      discountPercent: Math.min(90, Math.max(0, Number(input.discountPercent || 0))),
      isFeatured: Boolean(input.isFeatured),
      isNew: finalIsNew,
      createdAt: createdAtField,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'product_costs', productId), {
      productId,
      costPrice,
      updatedAt: serverTimestamp(),
    });

    if (!isEdit && stock > 0) {
      const movId = `mov-${randomId(8)}`;
      batch.set(doc(db, 'inventory_movements', movId), {
        id: movId,
        productId,
        productName: name,
        sku,
        type: 'entrada',
        channel: 'manual',
        quantityDelta: stock,
        previousStock: 0,
        newStock: stock,
        reason: 'Registro inicial de producto',
        actorEmail,
        createdAt: serverTimestamp(),
      });
    } else if (isEdit && existingProd && stock !== existingProd.stock) {
      const delta = stock - existingProd.stock;
      const movId = `mov-${randomId(8)}`;
      batch.set(doc(db, 'inventory_movements', movId), {
        id: movId,
        productId,
        productName: name,
        sku,
        type: delta > 0 ? 'entrada' : 'ajuste',
        channel: 'manual',
        quantityDelta: delta,
        previousStock: existingProd.stock,
        newStock: stock,
        reason: 'Edición directa de existencias',
        actorEmail,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${productId}`);
  }
}

export async function deleteAdminProduct(productId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'products', productId));
    batch.delete(doc(db, 'product_costs', productId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
  }
}

export interface BulkExcelImportItem {
  mode: 'create' | 'update';
  existingProduct?: AdminProduct;
  sku: string;
  barcode: string;
  name: string;
  categoryId: string;
  subcategory: string;
  condition?: ProductCondition;
  shoeSize?: string;
  sizePending?: boolean;
  color?: string;
  footwearType?: string;
  costPrice: number;
  salePrice: number;
  priceOnConsult: boolean;
  discountPercent: number;
  stock: number;
  minStockAlert: number;
  status: ProductStatus;
  brand: string;
  characters: string[];
  tags: string[];
  collectionIds: string[];
  description: string;
}

export async function bulkImportAdminProductsFromExcel(
  items: BulkExcelImportItem[],
  actorEmail: string
): Promise<{createdCount: number; updatedCount: number; movementsCount: number}> {
  if (items.length === 0) {
    return {createdCount: 0, updatedCount: 0, movementsCount: 0};
  }
  let createdCount = 0;
  let updatedCount = 0;
  let movementsCount = 0;

  try {
    // Ensure Calzado category exists in Firestore if any imported row targets it
    if (items.some((item) => item.categoryId === 'cat-calzado')) {
      const calCat = CORE_14_CATEGORIES.find((c) => c.id === 'cat-calzado');
      if (calCat) {
        const calSnap = await getDoc(doc(db, 'categories', 'cat-calzado')).catch(() => null);
        if (!calSnap || !calSnap.exists()) {
          await setDoc(doc(db, 'categories', 'cat-calzado'), {
            ...calCat,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    // Up to 3 Firestore writes per item (product + product_costs + optional movement) => 100 items/batch <= 300 ops (<500 limit)
    for (let i = 0; i < items.length; i += 100) {
      const chunk = items.slice(i, i + 100);
      const batch = writeBatch(db);

      for (const item of chunk) {
        const cleanName = item.name.trim().slice(0, 200);
        const cleanSku = item.sku.trim().slice(0, 40);
        const cleanBarcode = item.barcode.trim().slice(0, 64);
        const stock = Math.max(0, Math.floor(Number(item.stock || 0)));
        const costPrice = Math.max(0, Number(item.costPrice || 0));
        const priceOnConsult = Boolean(item.priceOnConsult);
        const salePrice = priceOnConsult ? 0 : Math.max(0, Number(item.salePrice || 0));
        const discountPercent = Math.min(90, Math.max(0, Number(item.discountPercent || 0)));
        const minStockAlert = Math.max(0, Math.floor(Number(item.minStockAlert ?? 3)));
        let nextStatus: ProductStatus = item.status || 'disponible';
        if (stock === 0 && nextStatus === 'disponible') nextStatus = 'agotado';

        const resolvedCatId = (
          item.categoryId ||
          item.existingProduct?.categoryId ||
          'cat-belleza'
        ).slice(0, 128);
        const cleanFootwearType = String(
          item.footwearType ?? item.existingProduct?.footwearType ?? ''
        )
          .trim()
          .slice(0, 80);
        const cleanColor = String(item.color ?? item.existingProduct?.color ?? '')
          .trim()
          .slice(0, 80);
        const cleanShoeSize = String(item.shoeSize ?? item.existingProduct?.shoeSize ?? '')
          .trim()
          .slice(0, 40);
        const isFootwear =
          resolvedCatId === 'cat-calzado' ||
          Boolean(cleanFootwearType) ||
          item.condition === 'segunda_mano' ||
          item.existingProduct?.condition === 'segunda_mano';
        const resolvedCondition: ProductCondition = isFootwear ? 'segunda_mano' : 'nuevo';
        const resolvedSizePending =
          isFootwear && resolvedCatId === 'cat-calzado'
            ? !cleanShoeSize || Boolean(item.sizePending)
            : Boolean(item.sizePending);
        const resolvedTags = Array.from(
          new Set([
            ...(item.tags.length > 0 ? item.tags : item.existingProduct?.tags || [])
              .map((t) => t.trim().toLowerCase())
              .filter(Boolean),
            ...(isFootwear ? ['segunda mano'] : []),
          ])
        ).slice(0, 30);

        if (item.mode === 'update' && item.existingProduct) {
          const existing = item.existingProduct;
          const productId = existing.id;
          if (stock > 0 && existing.stock === 0 && nextStatus === 'agotado') {
            nextStatus = 'disponible';
          }

          batch.update(doc(db, 'products', productId), {
            sku: cleanSku || existing.sku,
            barcode: cleanBarcode,
            name: cleanName || existing.name,
            description: (item.description || existing.description || '').trim().slice(0, 2000),
            images: Array.isArray(existing.images) ? existing.images.slice(0, 8) : [],
            categoryId: resolvedCatId,
            subcategory: (item.subcategory || existing.subcategory || '').trim().slice(0, 100),
            collectionIds: Array.from(
              new Set([...(existing.collectionIds || []), ...(item.collectionIds || [])])
            ).slice(0, 25),
            tags: resolvedTags,
            characters: Array.from(
              new Set((item.characters.length > 0 ? item.characters : existing.characters || []).map((c) => c.trim()).filter(Boolean))
            ).slice(0, 15),
            brand: (item.brand || existing.brand || '').trim().slice(0, 100),
            condition: resolvedCondition,
            shoeSize: cleanShoeSize,
            sizePending: resolvedSizePending,
            color: cleanColor,
            footwearType: cleanFootwearType,
            salePrice,
            priceOnConsult,
            stock,
            minStockAlert,
            status: nextStatus,
            discountPercent,
            isNew: resolvedCondition === 'segunda_mano' ? false : existing.isNew,
            updatedAt: serverTimestamp(),
          });

          batch.set(doc(db, 'product_costs', productId), {
            productId,
            costPrice,
            updatedAt: serverTimestamp(),
          });

          if (stock !== existing.stock) {
            const delta = stock - existing.stock;
            const movId = `mov-${randomId(8)}`;
            batch.set(doc(db, 'inventory_movements', movId), {
              id: movId,
              productId,
              productName: cleanName || existing.name,
              sku: cleanSku || existing.sku,
              type: delta > 0 ? 'entrada' : 'ajuste',
              channel: 'manual',
              quantityDelta: delta,
              previousStock: existing.stock,
              newStock: stock,
              reason: 'Importación masiva desde Excel',
              actorEmail: actorEmail.slice(0, 160),
              createdAt: serverTimestamp(),
            });
            movementsCount += 1;
          }

          updatedCount += 1;
        } else {
          const productId = `prod-${randomId(8)}`;
          batch.set(doc(db, 'products', productId), {
            id: productId,
            sku: cleanSku,
            barcode: cleanBarcode,
            name: cleanName,
            description: (item.description || '').trim().slice(0, 2000),
            images: [],
            categoryId: resolvedCatId,
            subcategory: (item.subcategory || '').trim().slice(0, 100),
            collectionIds: Array.from(new Set(item.collectionIds || [])).slice(0, 25),
            tags: resolvedTags,
            characters: Array.from(new Set((item.characters || []).map((c) => c.trim()).filter(Boolean))).slice(0, 15),
            brand: (item.brand || '').trim().slice(0, 100),
            condition: resolvedCondition,
            shoeSize: cleanShoeSize,
            sizePending: resolvedSizePending,
            color: cleanColor,
            footwearType: cleanFootwearType,
            salePrice,
            priceOnConsult,
            stock,
            minStockAlert,
            status: nextStatus,
            discountPercent,
            isFeatured: false,
            isNew: resolvedCondition === 'segunda_mano' ? false : true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          batch.set(doc(db, 'product_costs', productId), {
            productId,
            costPrice,
            updatedAt: serverTimestamp(),
          });

          if (stock > 0) {
            const movId = `mov-${randomId(8)}`;
            batch.set(doc(db, 'inventory_movements', movId), {
              id: movId,
              productId,
              productName: cleanName,
              sku: cleanSku,
              type: 'entrada',
              channel: 'manual',
              quantityDelta: stock,
              previousStock: 0,
              newStock: stock,
              reason: 'Alta inicial desde Excel',
              actorEmail: actorEmail.slice(0, 160),
              createdAt: serverTimestamp(),
            });
            movementsCount += 1;
          }

          createdCount += 1;
        }
      }

      await batch.commit();
    }

    return {createdCount, updatedCount, movementsCount};
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products_excel_import');
  }
}

export async function createAdminCategory(
  name: string,
  subcategories: string[],
  existingCategories: Category[]
): Promise<void> {
  return saveAdminCategory({name, subcategories}, existingCategories);
}

export async function saveAdminCategory(
  input: {id?: string; name: string; subcategories: string[]; order?: number},
  existingCategories: Category[]
): Promise<void> {
  const cleanName = input.name.trim().slice(0, 100);
  if (cleanName.length < 2) throw new Error('Ingresa un nombre para la categoría.');
  const slug = slugify(cleanName).slice(0, 120);
  const cleanKey = normalizeCategoryKey(cleanName);
  if (
    existingCategories.some(
      (c) => c.id !== input.id && (c.slug === slug || normalizeCategoryKey(c.name) === cleanKey)
    )
  ) {
    throw new Error('Ya existe una categoría con ese nombre.');
  }
  const id = input.id || `cat-${randomId(6)}`;
  const cleanSubs = Array.from(
    new Set(input.subcategories.map((s) => s.trim()).filter(Boolean))
  ).slice(0, 30);
  const existing = existingCategories.find((c) => c.id === id);
  const order = typeof input.order === 'number' ? input.order : existing?.order ?? existingCategories.length + 1;

  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      name: cleanName,
      slug,
      subcategories: cleanSubs,
      order: Math.max(0, order),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `categories/${id}`);
  }
}

export async function reorderAdminCategories(orderedCategories: Category[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    orderedCategories.forEach((cat, idx) => {
      batch.set(doc(db, 'categories', cat.id), {
        id: cat.id,
        name: cat.name,
        slug: cat.slug || slugify(cat.name),
        subcategories: cat.subcategories,
        order: idx + 1,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'categories');
  }
}

export async function deleteAdminCategory(categoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
  }
}

export async function saveAdminCollection(
  input: Partial<SpecialCollection> & {name: string},
  existingCollections: SpecialCollection[]
): Promise<SpecialCollection> {
  const cleanName = input.name.trim().slice(0, 100);
  if (cleanName.length < 2) throw new Error('Ingresa un nombre para la colección.');
  const slug = slugify(cleanName).slice(0, 120);
  if (existingCollections.some((c) => c.id !== input.id && c.slug === slug)) {
    throw new Error('Ya existe una colección con ese nombre.');
  }
  const id = input.id || `col-${slug.slice(0, 40)}-${randomId(4)}`;
  const existing = existingCollections.find((c) => c.id === id);
  const record: SpecialCollection = {
    id,
    name: cleanName,
    slug,
    description: (input.description ?? existing?.description ?? '').trim().slice(0, 400),
    accentColor: (input.accentColor ?? existing?.accentColor ?? '#B85A74').trim().slice(0, 24),
    group: input.group ?? existing?.group ?? 'personalizada',
    isFeatured: input.isFeatured ?? existing?.isFeatured ?? true,
    active: input.active ?? existing?.active ?? true,
    order: typeof input.order === 'number' ? input.order : existing?.order ?? existingCollections.length + 1,
  };

  try {
    await setDoc(doc(db, 'collections', id), {
      ...record,
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `collections/${id}`);
  }
}

export async function deleteAdminCollection(collectionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'collections', collectionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `collections/${collectionId}`);
  }
}

export async function syncCatalogTaxonomyNonDestructive(params: {
  existingCategories: Category[];
  existingCollections: SpecialCollection[];
  existingProducts: AdminProduct[];
}): Promise<{categoriesUpdated: number; collectionsAdded: number; productsMigrated: number}> {
  const {existingCollections, existingProducts} = params;
  const colMap = new Map(existingCollections.map((c) => [c.id, c]));

  let categoriesUpdated = 0;
  let collectionsAdded = 0;
  let productsMigrated = 0;

  try {
    // Always inspect live Firestore category documents so any duplicated docs are consolidated safely
    const liveCatSnap = await getDocs(collection(db, 'categories'));
    const liveRawCategories: Category[] = liveCatSnap.docs.map((c) => {
      const d = c.data();
      return {
        id: c.id,
        name: String(d.name || ''),
        slug: String(d.slug || ''),
        subcategories: Array.isArray(d.subcategories) ? (d.subcategories as string[]) : [],
        order: Number(d.order || 0),
      };
    });

    const {categories: dedupedLive, duplicateIdToCanonicalId, legacyDuplicateIds} =
      dedupeCategoriesCanonical(liveRawCategories);
    const catMap = new Map(dedupedLive.map((c) => [c.id, c]));

    const batch = writeBatch(db);

    for (const coreCat of CORE_14_CATEGORIES) {
      const existing = catMap.get(coreCat.id);
      if (!existing) {
        batch.set(doc(db, 'categories', coreCat.id), {
          ...coreCat,
          updatedAt: serverTimestamp(),
        });
        categoriesUpdated++;
      } else {
        const mergedSubs = Array.from(new Set([...coreCat.subcategories, ...existing.subcategories])).slice(0, 30);
        const needsUpdate =
          existing.name !== coreCat.name ||
          existing.order !== coreCat.order ||
          mergedSubs.length !== existing.subcategories.length ||
          liveRawCategories.some((rc) => duplicateIdToCanonicalId.get(rc.id) === coreCat.id);
        if (needsUpdate) {
          batch.set(doc(db, 'categories', coreCat.id), {
            id: coreCat.id,
            name: coreCat.name,
            slug: coreCat.slug,
            subcategories: mergedSubs,
            order: coreCat.order,
            updatedAt: serverTimestamp(),
          });
          categoriesUpdated++;
        }
      }
    }

    for (const coreCol of DEFAULT_SPECIAL_COLLECTIONS) {
      if (!colMap.has(coreCol.id)) {
        batch.set(doc(db, 'collections', coreCol.id), {
          ...coreCol,
          updatedAt: serverTimestamp(),
        });
        collectionsAdded++;
      }
    }

    // Safely migrate legacy or duplicated category IDs without altering prices, stock, photos, or existing descriptions
    for (const prod of existingProducts) {
      const legacy = LEGACY_CATEGORY_MIGRATION[prod.categoryId];
      const canonicalFromDup = duplicateIdToCanonicalId.get(prod.categoryId);
      if (legacy) {
        const nextCollectionIds = Array.from(
          new Set([...(prod.collectionIds || []), ...(legacy.collectionIds || [])])
        ).slice(0, 25);
        batch.update(doc(db, 'products', prod.id), {
          categoryId: legacy.categoryId,
          subcategory: prod.subcategory || legacy.subcategory || '',
          collectionIds: nextCollectionIds,
          updatedAt: serverTimestamp(),
        });
        productsMigrated++;
      } else if (canonicalFromDup && canonicalFromDup !== prod.categoryId) {
        batch.update(doc(db, 'products', prod.id), {
          categoryId: canonicalFromDup,
          updatedAt: serverTimestamp(),
        });
        productsMigrated++;
      }
    }

    // Remove duplicated/legacy category docs after products are migrated
    for (const dupId of legacyDuplicateIds) {
      batch.delete(doc(db, 'categories', dupId));
      categoriesUpdated++;
    }

    if (categoriesUpdated > 0 || collectionsAdded > 0 || productsMigrated > 0) {
      await batch.commit();
    }
    return {categoriesUpdated, collectionsAdded, productsMigrated};
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'taxonomy_sync');
  }
}

export async function bulkApplyProductOrganization(
  updates: {
    id: string;
    categoryId: string;
    subcategory: string;
    collectionIds: string[];
    characters: string[];
    brand: string;
    tags: string[];
    description?: string;
  }[]
): Promise<number> {
  if (updates.length === 0) return 0;
  try {
    for (let i = 0; i < updates.length; i += 350) {
      const chunk = updates.slice(i, i + 350);
      const batch = writeBatch(db);
      for (const u of chunk) {
        const payload: Record<string, unknown> = {
          categoryId: u.categoryId.slice(0, 128),
          subcategory: u.subcategory.trim().slice(0, 100),
          collectionIds: Array.from(new Set(u.collectionIds)).slice(0, 25),
          characters: Array.from(new Set(u.characters)).slice(0, 15),
          brand: u.brand.trim().slice(0, 100),
          tags: Array.from(new Set(u.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))).slice(0, 30),
          updatedAt: serverTimestamp(),
        };
        if (typeof u.description === 'string') {
          payload.description = u.description.trim().slice(0, 2000);
        }
        batch.update(doc(db, 'products', u.id), payload);
      }
      await batch.commit();
    }
    return updates.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products_bulk_organize');
  }
}

export interface AiOrganizeProductResponse {
  suggestedName: string;
  suggestedCategoryId: string;
  suggestedSubcategory: string;
  categoryMismatch: boolean;
  subcategoryMismatch: boolean;
  mismatchReason: string;
  suggestedCollectionIds: string[];
  detectedCharacters: string[];
  detectedBrand: string;
  suggestedTags: string[];
  generatedDescription: string;
  isFootwear?: boolean;
  condition?: 'segunda_mano' | '';
  detectedColor?: string;
  detectedFootwearType?: string;
  detectedSize?: string;
  sizeFound?: boolean;
  sizeQuestion?: string;
}

export async function requestAiProductOrganization(params: {
  name?: string;
  imageSrc?: string;
  currentDescription?: string;
  currentCategory?: string;
  currentSubcategory?: string;
  categories: Category[];
  collections: SpecialCollection[];
}): Promise<AiOrganizeProductResponse> {
  let imageDataUrl = '';
  let imageUrl = '';

  if (params.imageSrc && params.imageSrc.trim()) {
    try {
      const resolved = await resolveMediaUrl(params.imageSrc.trim());
      if (resolved.startsWith('data:image/')) {
        imageDataUrl = resolved;
      } else if (resolved.startsWith('/') || resolved.startsWith('https://')) {
        imageUrl = resolved;
      }
    } catch {
      // Proceed cleanly with text analysis if media resolution fails
    }
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Inicia sesión como administradora para usar el asistente de organización.');
  }
  const idToken = await currentUser.getIdToken();

  const res = await fetch('/api/admin/ai-organize-product', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      name: params.name || '',
      imageDataUrl: imageDataUrl || undefined,
      imageUrl: imageUrl || undefined,
      currentDescription: params.currentDescription || '',
      currentCategory: params.currentCategory || '',
      currentSubcategory: params.currentSubcategory || '',
      categories: params.categories.map((c) => ({
        id: c.id,
        name: c.name,
        subcategories: c.subcategories,
      })),
      collections: params.collections.map((c) => ({
        id: c.id,
        name: c.name,
      })),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AiOrganizeProductResponse> & {
    error?: string;
  };
  if (!res.ok || !data.suggestedCategoryId) {
    throw new Error(data.error || 'No se pudo obtener la sugerencia de IA.');
  }
  return {
    suggestedName: data.suggestedName || '',
    suggestedCategoryId: data.suggestedCategoryId,
    suggestedSubcategory: data.suggestedSubcategory || '',
    categoryMismatch: Boolean(data.categoryMismatch),
    subcategoryMismatch: Boolean(data.subcategoryMismatch),
    mismatchReason: String(data.mismatchReason || ''),
    suggestedCollectionIds: Array.isArray(data.suggestedCollectionIds) ? data.suggestedCollectionIds : [],
    detectedCharacters: Array.isArray(data.detectedCharacters) ? data.detectedCharacters : [],
    detectedBrand: data.detectedBrand || '',
    suggestedTags: Array.isArray(data.suggestedTags) ? data.suggestedTags : [],
    generatedDescription: data.generatedDescription || '',
    isFootwear: Boolean(data.isFootwear),
    condition: data.condition === 'segunda_mano' ? 'segunda_mano' : '',
    detectedColor: data.detectedColor || '',
    detectedFootwearType: data.detectedFootwearType || '',
    detectedSize: data.detectedSize || '',
    sizeFound: Boolean(data.sizeFound),
    sizeQuestion: data.sizeQuestion || '',
  };
}

export interface AiFootwearAnalysisResponse {
  isFootwear: boolean;
  condition: 'segunda_mano';
  isNew: false;
  footwearType: string;
  color: string;
  detectedBrand: string;
  sizeFound: boolean;
  detectedSize: string;
  sizeEvidence: string;
  sizeQuestion: string;
  suggestedName: string;
  suggestedCategoryId: string;
  suggestedSubcategory: string;
  suggestedTags: string[];
  generatedDescription: string;
}

export async function requestAiFootwearAnalysis(params: {
  imageSrcs: string[];
  availableSubcategories?: string[];
  hintText?: string;
}): Promise<AiFootwearAnalysisResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Inicia sesión como administradora para usar el asistente de calzado.');
  }
  const idToken = await currentUser.getIdToken();

  const resolvedImages = await Promise.all(
    params.imageSrcs.slice(0, 4).map(async (src) => {
      try {
        const resolved = await resolveMediaUrl(src.trim());
        if (resolved.startsWith('data:image/')) {
          return {imageDataUrl: resolved};
        }
        if (resolved.startsWith('/') || resolved.startsWith('https://')) {
          return {imageUrl: resolved};
        }
      } catch {
        // ignore failed individual resolve
      }
      return null;
    })
  );

  const validPayloadImages = resolvedImages.filter(Boolean);
  if (validPayloadImages.length === 0) {
    throw new Error('No se pudo leer la fotografía del calzado.');
  }

  const res = await fetch('/api/admin/ai-analyze-footwear', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      images: validPayloadImages,
      availableSubcategories: params.availableSubcategories,
      hintText: params.hintText || '',
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<AiFootwearAnalysisResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo analizar el calzado con IA.');
  }

  return {
    isFootwear: data.isFootwear !== false,
    condition: 'segunda_mano',
    isNew: false,
    footwearType: data.footwearType || '',
    color: data.color || '',
    detectedBrand: data.detectedBrand || '',
    sizeFound: Boolean(data.sizeFound),
    detectedSize: data.detectedSize || '',
    sizeEvidence: data.sizeEvidence || '',
    sizeQuestion: data.sizeQuestion || (data.sizeFound ? '' : '¿Qué talla tiene este par?'),
    suggestedName: data.suggestedName || '',
    suggestedCategoryId: data.suggestedCategoryId || 'cat-calzado',
    suggestedSubcategory: data.suggestedSubcategory || 'Calzado casual',
    suggestedTags: Array.isArray(data.suggestedTags) ? data.suggestedTags : ['calzado', 'segunda mano'],
    generatedDescription: data.generatedDescription || '',
  };
}

export async function identifyPosProductFromCameraPhoto(
  imageDataUrl: string,
  products: AdminProduct[]
): Promise<{detectedLabel: string; matchedProductIds: string[]}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Inicia sesión primero para usar el escáner por cámara.');
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/admin/pos-identify-product', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      imageDataUrl,
      products: products
        .filter((p) => p.status !== 'descontinuado')
        .slice(0, 250)
        .map((p) => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode || '',
          brand: p.brand || '',
          characters: p.characters || [],
          tags: p.tags || [],
        })),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    detectedLabel?: string;
    matchedProductIds?: string[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo identificar el producto.');
  }
  return {
    detectedLabel: data.detectedLabel || '',
    matchedProductIds: Array.isArray(data.matchedProductIds) ? data.matchedProductIds : [],
  };
}

// ==================== INVENTORY ====================

export async function fetchAdminInventory(): Promise<{
  products: AdminProduct[];
  movements: InventoryMovement[];
}> {
  try {
    const [{products}, movSnap] = await Promise.all([
      fetchAdminProductsAndCategories(),
      getDocs(query(collection(db, 'inventory_movements'), orderBy('createdAt', 'desc'))),
    ]);
    const movements: InventoryMovement[] = movSnap.docs.slice(0, 200).map((m) => {
      const d = m.data();
      return {
        ...(d as InventoryMovement),
        id: m.id,
        createdAt: tsToIso(d.createdAt),
      };
    });
    return {products, movements};
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inventory_movements');
  }
}

export async function registerAdminInventoryMovement(params: {
  productId: string;
  type: 'entrada' | 'ajuste' | 'devolucion' | 'perdida';
  quantity: number;
  reason: string;
  actorEmail: string;
  channel?: 'online' | 'pos' | 'manual';
}): Promise<void> {
  const qty = Math.floor(Number(params.quantity || 0));
  if (qty === 0) throw new Error('La cantidad debe ser distinta de cero.');
  try {
    const prodSnap = await getDoc(doc(db, 'products', params.productId));
    if (!prodSnap.exists()) throw new Error('Producto no encontrado.');
    const pd = prodSnap.data();
    const prevStock = Number(pd.stock || 0);
    let delta = qty;
    if (params.type === 'entrada' || params.type === 'devolucion') {
      delta = Math.abs(qty);
    } else if (params.type === 'perdida') {
      delta = -Math.abs(qty);
    }
    const nextStock = Math.max(0, prevStock + delta);
    let nextStatus = String(pd.status || 'disponible');
    if (nextStock === 0 && nextStatus === 'disponible') nextStatus = 'agotado';
    if (nextStock > 0 && nextStatus === 'agotado') nextStatus = 'disponible';

    const defaultReason =
      params.type === 'entrada'
        ? 'Entrada de mercancía'
        : params.type === 'devolucion'
          ? 'Devolución a inventario'
          : params.type === 'perdida'
            ? 'Pérdida o merma registrada'
            : 'Ajuste de inventario';

    const movId = `mov-${randomId(8)}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'products', params.productId), {
      stock: nextStock,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventory_movements', movId), {
      id: movId,
      productId: params.productId,
      productName: String(pd.name || ''),
      sku: String(pd.sku || ''),
      type: params.type,
      channel: params.channel || 'manual',
      quantityDelta: nextStock - prevStock,
      previousStock: prevStock,
      newStock: nextStock,
      reason: (params.reason || defaultReason).trim().slice(0, 300),
      actorEmail: params.actorEmail,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `products/${params.productId}`);
  }
}

export async function normalizeLowStockAlerts(
  productIds: string[],
  nextThreshold = 3
): Promise<number> {
  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  const cleanThreshold = Math.max(0, Math.floor(Number(nextThreshold)));
  try {
    for (let i = 0; i < uniqueIds.length; i += 400) {
      const chunk = uniqueIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'products', id), {
          minStockAlert: cleanThreshold,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return uniqueIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products');
  }
}

export async function setAdminProductsStockBatch(params: {
  items: {productId: string; targetStock: number}[];
  reason: string;
  actorEmail: string;
}): Promise<number> {
  if (params.items.length === 0) return 0;
  try {
    let updatedCount = 0;
    for (let i = 0; i < params.items.length; i += 200) {
      const chunk = params.items.slice(i, i + 200);
      const batch = writeBatch(db);
      let opsInBatch = 0;
      for (const entry of chunk) {
        const snap = await getDoc(doc(db, 'products', entry.productId));
        if (!snap.exists()) continue;
        const pd = snap.data();
        const prevStock = Math.max(0, Number(pd.stock || 0));
        const nextStock = Math.max(0, Math.floor(Number(entry.targetStock || 0)));
        const currStatus = String(pd.status || 'disponible');
        let nextStatus = currStatus;
        if (nextStock === 0 && nextStatus === 'disponible') nextStatus = 'agotado';
        if (nextStock > 0 && nextStatus === 'agotado') nextStatus = 'disponible';

        if (prevStock === nextStock && currStatus === nextStatus) continue;

        batch.update(doc(db, 'products', entry.productId), {
          stock: nextStock,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov-${randomId(8)}`;
        batch.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: entry.productId,
          productName: String(pd.name || ''),
          sku: String(pd.sku || ''),
          type: 'ajuste',
          channel: 'manual',
          quantityDelta: nextStock - prevStock,
          previousStock: prevStock,
          newStock: nextStock,
          reason: (params.reason || 'Ajuste rápido de inventario').trim().slice(0, 300),
          actorEmail: params.actorEmail,
          createdAt: serverTimestamp(),
        });
        opsInBatch += 1;
        updatedCount += 1;
      }
      if (opsInBatch > 0) {
        await batch.commit();
      }
    }
    return updatedCount;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'products');
  }
}

// ==================== ORDERS ADMIN ====================

export async function fetchAdminOrders(): Promise<Order[]> {
  try {
    const snap = await getDocs(collection(db, 'orders'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ...(data as Order),
          id: d.id,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function confirmAdminOrderPayment(order: Order, actorName: string, actorEmail: string): Promise<void> {
  if (order.status === 'cancelado') throw new Error('No se puede confirmar el pago de un pedido cancelado.');
  const nowIso = new Date().toISOString();
  const nextStatus: OrderStatus =
    order.status === 'pendiente_pago' || order.status === 'pedido_recibido'
      ? 'pago_confirmado'
      : order.status;
  const nextHistory = [
    ...order.statusHistory,
    {status: nextStatus, timestamp: nowIso, note: `Pago verificado y confirmado por ${actorName}.`},
  ].slice(-30);

  try {
    const batch = writeBatch(db);
    if (!order.stockDeducted) {
      for (const item of order.items) {
        const pSnap = await getDoc(doc(db, 'products', item.productId));
        if (!pSnap.exists()) continue;
        const pd = pSnap.data();
        const prevStock = Number(pd.stock || 0);
        const nextStock = Math.max(0, prevStock - item.quantity);
        let pStatus = String(pd.status || 'disponible');
        if (nextStock === 0 && pStatus === 'disponible') pStatus = 'agotado';
        batch.update(doc(db, 'products', item.productId), {
          stock: nextStock,
          status: pStatus,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov-${randomId(8)}`;
        batch.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          type: 'venta',
          channel: 'online',
          quantityDelta: -item.quantity,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `Venta online confirmada (${order.referenceCode})`,
          orderId: order.id,
          actorEmail,
          createdAt: serverTimestamp(),
        });
      }
    }

    if (!order.paymentVerified && order.total > 0) {
      batch.set(doc(db, 'incomes', `inc-ord-${order.id}`), {
        id: `inc-ord-${order.id}`,
        description: `Pedido online ${order.referenceCode} (${order.customerName})`,
        category: 'venta_online',
        amount: Math.round(order.total * 100) / 100,
        paymentMethod: 'transferencia_bancaria',
        date: nowIso.slice(0, 10),
        referenceCode: order.referenceCode,
        sourceId: order.id,
        notes: order.paymentMethodName || 'Pago online verificado',
        actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'orders', order.id), {
      paymentVerified: true,
      status: nextStatus,
      stockDeducted: true,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'order_tracking', order.referenceCode), {
      paymentVerified: true,
      status: nextStatus,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function updateAdminOrderStatus(
  order: Order,
  status: OrderStatus,
  actorEmail: string
): Promise<void> {
  if (
    (status === 'preparando_pedido' || status === 'enviado' || status === 'entregado') &&
    order.paymentRequiresProof &&
    !order.paymentVerified
  ) {
    throw new Error('Debes confirmar el pago primero antes de preparar o enviar este pedido.');
  }

  const nowIso = new Date().toISOString();
  const nextHistory = [
    ...order.statusHistory,
    {status, timestamp: nowIso, note: `Estado actualizado a ${status.replace('_', ' ')}`},
  ].slice(-30);

  let nextPaymentVerified = order.paymentVerified;
  let nextStockDeducted = order.stockDeducted;

  try {
    const batch = writeBatch(db);

    if (status === 'pago_confirmado') {
      nextPaymentVerified = true;
    }

    if (
      (status === 'pago_confirmado' ||
        status === 'preparando_pedido' ||
        status === 'enviado' ||
        status === 'entregado') &&
      !order.stockDeducted
    ) {
      nextStockDeducted = true;
      for (const item of order.items) {
        const pSnap = await getDoc(doc(db, 'products', item.productId));
        if (!pSnap.exists()) continue;
        const pd = pSnap.data();
        const prevStock = Number(pd.stock || 0);
        const nextStock = Math.max(0, prevStock - item.quantity);
        let pStatus = String(pd.status || 'disponible');
        if (nextStock === 0 && pStatus === 'disponible') pStatus = 'agotado';
        batch.update(doc(db, 'products', item.productId), {
          stock: nextStock,
          status: pStatus,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov-${randomId(8)}`;
        batch.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          type: 'venta',
          channel: 'online',
          quantityDelta: -item.quantity,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `Venta online confirmada (${order.referenceCode})`,
          orderId: order.id,
          actorEmail,
          createdAt: serverTimestamp(),
        });
      }
    }

    if (status === 'pago_confirmado' && !order.paymentVerified && order.total > 0) {
      batch.set(doc(db, 'incomes', `inc-ord-${order.id}`), {
        id: `inc-ord-${order.id}`,
        description: `Pedido online ${order.referenceCode} (${order.customerName})`,
        category: 'venta_online',
        amount: Math.round(order.total * 100) / 100,
        paymentMethod: 'transferencia_bancaria',
        date: nowIso.slice(0, 10),
        referenceCode: order.referenceCode,
        sourceId: order.id,
        notes: order.paymentMethodName || 'Pago online confirmado',
        actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (status === 'cancelado' && order.stockDeducted) {
      nextStockDeducted = false;
      for (const item of order.items) {
        const pSnap = await getDoc(doc(db, 'products', item.productId));
        if (!pSnap.exists()) continue;
        const pd = pSnap.data();
        const prevStock = Number(pd.stock || 0);
        const nextStock = prevStock + item.quantity;
        let pStatus = String(pd.status || 'disponible');
        if (nextStock > 0 && pStatus === 'agotado') pStatus = 'disponible';
        batch.update(doc(db, 'products', item.productId), {
          stock: nextStock,
          status: pStatus,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov-${randomId(8)}`;
        batch.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          type: 'devolucion',
          channel: 'online',
          quantityDelta: item.quantity,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `Devolución por cancelación online (${order.referenceCode})`,
          orderId: order.id,
          actorEmail,
          createdAt: serverTimestamp(),
        });
      }
    }

    batch.update(doc(db, 'orders', order.id), {
      status,
      paymentVerified: nextPaymentVerified,
      stockDeducted: nextStockDeducted,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'order_tracking', order.referenceCode), {
      status,
      paymentVerified: nextPaymentVerified,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ==================== FINANCES & REPORTS ====================

export async function fetchAdminExpenses(): Promise<Expense[]> {
  try {
    const snap = await getDocs(collection(db, 'expenses'));
    return snap.docs
      .map((e) => {
        const d = e.data();
        return {
          ...(d as Expense),
          id: e.id,
          createdAt: tsToIso(d.createdAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expenses');
  }
}

export async function createAdminExpense(input: {
  description: string;
  category: Expense['category'];
  amount: number;
  date: string;
  notes?: string;
}): Promise<void> {
  if (!input.description || input.description.trim().length < 2) {
    throw new Error('Ingresa una descripción del gasto.');
  }
  if (input.amount <= 0) throw new Error('El monto del gasto debe ser mayor a L 0.');
  const id = `exp-${randomId(8)}`;
  try {
    await setDoc(doc(db, 'expenses', id), {
      id,
      description: input.description.trim().slice(0, 240),
      category: input.category || 'otros',
      amount: Math.round(input.amount * 100) / 100,
      date: input.date || new Date().toISOString().slice(0, 10),
      notes: (input.notes || '').trim().slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`);
  }
}

export async function deleteAdminExpense(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'expenses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
  }
}

export async function computeAdminReports(fromStr: string, toStr: string): Promise<AdminReportData> {
  const [{products}, orders, expenses] = await Promise.all([
    fetchAdminProductsAndCategories(),
    fetchAdminOrders(),
    fetchAdminExpenses(),
  ]);

  const fromTime = new Date(`${fromStr || '2020-01-01'}T00:00:00.000Z`).getTime();
  const toTime = new Date(`${toStr || '2099-12-31'}T23:59:59.999Z`).getTime();

  const ordersInRange = orders.filter((o) => {
    const t = new Date(o.createdAt).getTime();
    return t >= fromTime && t <= toTime;
  });

  const validSalesOrders = ordersInRange.filter((o) => o.status !== 'cancelado');
  const confirmedOrders = ordersInRange.filter(
    (o) =>
      o.status !== 'cancelado' &&
      (o.paymentVerified || o.status === 'pago_confirmado' || o.status === 'entregado')
  );
  const expensesInRange = expenses.filter((e) => {
    const t = new Date(`${e.date}T12:00:00.000Z`).getTime();
    return t >= fromTime && t <= toTime;
  });

  let totalRevenue = 0;
  let confirmedRevenue = 0;
  let totalCostOfGoods = 0;
  const salesByDayMap = new Map<string, {total: number; orders: number}>();
  const salesByMonthMap = new Map<string, {revenue: number; cost: number; profit: number; orders: number}>();
  const productSalesMap = new Map<string, {productId: string; name: string; sku: string; unitsSold: number; revenue: number}>();

  for (const o of validSalesOrders) {
    totalRevenue += o.total;
    const dayKey = o.createdAt.slice(0, 10);
    const dayEntry = salesByDayMap.get(dayKey) || {total: 0, orders: 0};
    dayEntry.total += o.total;
    dayEntry.orders += 1;
    salesByDayMap.set(dayKey, dayEntry);
  }

  for (const o of confirmedOrders) {
    confirmedRevenue += o.total;
    let orderCost = 0;
    for (const item of o.items) {
      const prod = products.find((p) => p.id === item.productId);
      const unitCost = item.costPrice ?? prod?.costPrice ?? 0;
      orderCost += unitCost * item.quantity;

      const existingProdStat = productSalesMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        unitsSold: 0,
        revenue: 0,
      };
      existingProdStat.unitsSold += item.quantity;
      existingProdStat.revenue += item.lineTotal;
      productSalesMap.set(item.productId, existingProdStat);
    }
    totalCostOfGoods += orderCost;

    const monthKey = o.createdAt.slice(0, 7);
    const mEntry = salesByMonthMap.get(monthKey) || {revenue: 0, cost: 0, profit: 0, orders: 0};
    mEntry.revenue += o.total;
    mEntry.cost += orderCost;
    mEntry.profit += o.total - o.shippingCost - orderCost;
    mEntry.orders += 1;
    salesByMonthMap.set(monthKey, mEntry);
  }

  const shippingCollected = confirmedOrders.reduce((s, o) => s + o.shippingCost, 0);
  const grossProfit = Math.round((confirmedRevenue - shippingCollected - totalCostOfGoods) * 100) / 100;
  const totalExpenses = Math.round(expensesInRange.reduce((s, e) => s + e.amount, 0) * 100) / 100;
  const netProfit = Math.round((grossProfit - totalExpenses) * 100) / 100;

  const allProductStats = products.map((p) => {
    const stat = productSalesMap.get(p.id);
    return {
      productId: p.id,
      name: p.name,
      sku: p.sku,
      unitsSold: stat ? stat.unitsSold : 0,
      revenue: stat ? Math.round(stat.revenue * 100) / 100 : 0,
      stock: p.stock,
    };
  });

  return {
    range: {from: fromStr, to: toStr},
    kpis: {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      confirmedRevenue: Math.round(confirmedRevenue * 100) / 100,
      totalCostOfGoods: Math.round(totalCostOfGoods * 100) / 100,
      grossProfit,
      totalExpenses,
      netProfit,
      totalOrders: ordersInRange.length,
      pendingOrders: ordersInRange.filter((o) => o.status !== 'entregado' && o.status !== 'cancelado').length,
      deliveredOrders: ordersInRange.filter((o) => o.status === 'entregado').length,
      cancelledOrders: ordersInRange.filter((o) => o.status === 'cancelado').length,
    },
    salesByDay: [...salesByDayMap.entries()]
      .map(([date, v]) => ({date, total: Math.round(v.total * 100) / 100, orders: v.orders}))
      .sort((a, b) => a.date.localeCompare(b.date)),
    salesByMonth: [...salesByMonthMap.entries()]
      .map(([month, v]) => ({
        month,
        revenue: Math.round(v.revenue * 100) / 100,
        cost: Math.round(v.cost * 100) / 100,
        profit: Math.round(v.profit * 100) / 100,
        orders: v.orders,
      }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    topProducts: [...allProductStats]
      .filter((p) => p.unitsSold > 0)
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 10),
    leastProducts: [...allProductStats].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 10),
    lowStockProducts: products.filter((p) => isLowStockProduct(p)),
    outOfStockProducts: products.filter((p) => p.stock === 0 || p.status === 'agotado'),
  };
}

// ==================== CUSTOMERS & INQUIRIES ADMIN ====================

export interface AdminCustomerSummary extends UserProfile {
  orderCount: number;
  totalSpent: number;
}

export async function fetchAdminInquiries(): Promise<Inquiry[]> {
  try {
    const inqSnap = await getDocs(collection(db, 'inquiries'));
    return inqSnap.docs
      .map((i) => {
        const d = i.data();
        return {
          id: i.id,
          name: String(d.name || ''),
          email: String(d.email || ''),
          phone: String(d.phone || ''),
          subject: String(d.subject || ''),
          message: String(d.message || ''),
          status: (d.status as Inquiry['status']) || 'pendiente',
          adminReply: String(d.adminReply || ''),
          createdAt: tsToIso(d.createdAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inquiries');
  }
}

export async function fetchAdminCustomersAndInquiries(): Promise<{
  customers: AdminCustomerSummary[];
  inquiries: Inquiry[];
}> {
  try {
    const [usersSnap, orders, inquiries] = await Promise.all([
      getDocs(collection(db, 'users')),
      fetchAdminOrders(),
      fetchAdminInquiries(),
    ]);

    const customers: AdminCustomerSummary[] = usersSnap.docs
      .map((u): AdminCustomerSummary | null => {
        const d = u.data();
        const email = String(d.email || '').toLowerCase();
        if (email === SUPER_ADMIN_EMAIL || email === BACKUP_ADMIN_EMAIL) return null;
        const custOrders = orders.filter(
          (o) => o.userId === u.id || o.customerEmail.toLowerCase() === email
        );
        return {
          id: u.id,
          name: String(d.name || ''),
          email,
          phone: String(d.phone || ''),
          role: 'customer',
          permissions: {...EMPTY_PERMISSIONS},
          active: Boolean(d.active),
          addresses: Array.isArray(d.addresses) ? (d.addresses as SavedAddress[]) : [],
          favorites: Array.isArray(d.favorites) ? (d.favorites as string[]) : [],
          createdAt: tsToIso(d.createdAt),
          orderCount: custOrders.length,
          totalSpent: custOrders
            .filter((o) => o.status !== 'cancelado')
            .reduce((sum, o) => sum + o.total, 0),
        };
      })
      .filter((x): x is AdminCustomerSummary => x !== null);

    return {customers, inquiries};
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function toggleAdminCustomerActive(customerId: string, currentActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', customerId), {
      active: !currentActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${customerId}`);
  }
}

export async function replyAdminInquiry(inquiryId: string, adminReply: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'inquiries', inquiryId), {
      adminReply: adminReply.trim().slice(0, 2000),
      status: 'respondida',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `inquiries/${inquiryId}`);
  }
}

// ==================== SETTINGS, PROMOS, COUPONS & ADMIN SECURITY ====================

export async function fetchAdminSettingsBundle(): Promise<{
  settings: StoreSettings;
  paymentMethods: PaymentMethod[];
  shippingZones: ShippingZone[];
  coupons: Coupon[];
  quantityPromos: QuantityPromo[];
}> {
  try {
    await withTimeout(seedInitialStoreIfEmpty(), 4500, 'Timeout seeding settings').catch(() => {});
    const [sfSnap, pmSnap, zoneSnap, cupSnap, promoSnap] = await withTimeout(
      Promise.all([
        getDoc(doc(db, 'store_settings', 'public')),
        getDocs(collection(db, 'payment_methods')),
        getDocs(collection(db, 'shipping_zones')),
        getDocs(collection(db, 'coupons')),
        getDocs(collection(db, 'quantity_promos')),
      ]),
      6000,
      'Tiempo de espera agotado al cargar configuración.'
    );

    const sd = sfSnap.exists() ? sfSnap.data() : DEFAULT_STORE_SETTINGS;
    const rawSd = sd as Partial<StoreSettings>;
    return {
      settings: {
        ...DEFAULT_STORE_SETTINGS,
        ...rawSd,
        phone: String(rawSd.phone || DEFAULT_STORE_SETTINGS.phone),
        whatsapp: String(rawSd.whatsapp || DEFAULT_STORE_SETTINGS.whatsapp),
        seasonalTheme: normalizeSeasonalMode(rawSd.seasonalTheme),
      },
      paymentMethods: pmSnap.docs.map((d) => d.data() as PaymentMethod),
      shippingZones: zoneSnap.docs.map((d) => d.data() as ShippingZone),
      coupons: cupSnap.docs.map((d) => d.data() as Coupon),
      quantityPromos: promoSnap.docs.map((d) => d.data() as QuantityPromo),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransient =
      (err instanceof Error && err.name === 'TimeoutError') ||
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('agotado');
    if (isTransient) {
      try {
        const rest = await fetchStorefrontViaRest();
        return {
          settings: rest.settings,
          paymentMethods: rest.paymentMethods,
          shippingZones: rest.shippingZones,
          coupons: [...ANNIVERSARY_COUPONS],
          quantityPromos: rest.quantityPromos,
        };
      } catch {
        const fallback = buildFallbackStorefrontData();
        return {
          settings: fallback.settings,
          paymentMethods: fallback.paymentMethods,
          shippingZones: fallback.shippingZones,
          coupons: [...ANNIVERSARY_COUPONS],
          quantityPromos: fallback.quantityPromos,
        };
      }
    }
    handleFirestoreError(err, OperationType.GET, 'store_settings/public');
  }
}

export async function saveAdminStoreSettings(settings: StoreSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'store_settings', 'public'), {
      storeName: (settings.storeName || 'Nissy Glow').trim().slice(0, 100),
      welcomeMessage: (settings.welcomeMessage || '').trim().slice(0, 800),
      logoUrl: sanitizeImageSrc(settings.logoUrl).slice(0, 500),
      mascotUrl: sanitizeImageSrc(settings.mascotUrl).slice(0, 500),
      phone: (settings.phone || '').trim().slice(0, 40),
      whatsapp: (settings.whatsapp || '').trim().slice(0, 40),
      facebookUrl: sanitizeExternalUrl(settings.facebookUrl).slice(0, 300),
      instagramUrl: sanitizeExternalUrl(settings.instagramUrl).slice(0, 300),
      address: (settings.address || '').trim().slice(0, 300),
      businessHours: (settings.businessHours || '').trim().slice(0, 200),
      freeShippingThreshold: Math.max(0, Number(settings.freeShippingThreshold || 0)),
      defaultMinStockAlert: Math.max(1, Number(settings.defaultMinStockAlert || 5)),
      seasonalTheme: normalizeSeasonalMode(settings.seasonalTheme),
      legalName: (settings.legalName || settings.storeName || 'Nissy Glow').trim().slice(0, 160),
      rtn: (settings.rtn || '').trim().slice(0, 40),
      invoicePrefix: (settings.invoicePrefix || 'FAC').trim().toUpperCase().slice(0, 16),
      invoiceFooterNote: (settings.invoiceFooterNote || '').trim().slice(0, 400),
      banners: (settings.banners || []).slice(0, 12),
      faqs: (settings.faqs || []).slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'store_settings/public');
  }
}

export async function saveAdminPaymentMethods(methods: PaymentMethod[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const pm of methods) {
      batch.set(doc(db, 'payment_methods', pm.id), {
        id: pm.id,
        name: pm.name.trim().slice(0, 120),
        type: pm.type || 'otro',
        instructions: (pm.instructions || '').trim().slice(0, 600),
        accountDetails: (pm.accountDetails || '').trim().slice(0, 600),
        requiresProof: Boolean(pm.requiresProof),
        active: Boolean(pm.active),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'payment_methods');
  }
}

export async function saveAdminShippingZones(zones: ShippingZone[]): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const z of zones) {
      batch.set(doc(db, 'shipping_zones', z.id), {
        id: z.id,
        name: z.name.trim().slice(0, 160),
        deliveryType: z.deliveryType || 'domicilio',
        cost: Math.max(0, Number(z.cost || 0)),
        estimatedTime: (z.estimatedTime || '').trim().slice(0, 120),
        active: Boolean(z.active),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'shipping_zones');
  }
}

export async function createAdminCoupon(input: {
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
}): Promise<Coupon> {
  const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3) throw new Error('El código del cupón debe tener al menos 3 caracteres alfanuméricos.');
  try {
    const existing = await getDoc(doc(db, 'coupons', code));
    if (existing.exists()) throw new Error('Ya existe un cupón con ese código.');
    const coupon: Coupon = {
      id: code,
      code,
      discountType: input.discountType === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(1, Number(input.value || 10)),
      minSubtotal: Math.max(0, Number(input.minSubtotal || 0)),
      active: true,
      expiresAt: '',
      usageCount: 0,
    };
    await setDoc(doc(db, 'coupons', code), {
      ...coupon,
      updatedAt: serverTimestamp(),
    });
    return coupon;
  } catch (err) {
    if (err instanceof Error && err.message.includes('Ya existe')) throw err;
    handleFirestoreError(err, OperationType.CREATE, `coupons/${code}`);
  }
}

export async function deleteAdminCoupon(couponId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'coupons', couponId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `coupons/${couponId}`);
  }
}

export async function createAdminQuantityPromo(input: {
  name: string;
  minQuantity: number;
  discountPercent: number;
}): Promise<QuantityPromo> {
  const name = input.name.trim().slice(0, 160);
  if (name.length < 2) throw new Error('Ingresa un nombre para la promoción.');
  const id = `qp-${randomId(6)}`;
  const promo: QuantityPromo = {
    id,
    name,
    minQuantity: Math.max(2, Math.floor(Number(input.minQuantity || 2))),
    discountPercent: Math.min(80, Math.max(1, Number(input.discountPercent || 10))),
    categoryId: 'all',
    active: true,
  };
  try {
    await setDoc(doc(db, 'quantity_promos', id), {
      ...promo,
      updatedAt: serverTimestamp(),
    });
    return promo;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `quantity_promos/${id}`);
  }
}

export async function deleteAdminQuantityPromo(promoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'quantity_promos', promoId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `quantity_promos/${promoId}`);
  }
}

export async function publishAnniversaryPromosToCloud(): Promise<{
  createdCoupons: Coupon[];
  createdPromo?: QuantityPromo;
}> {
  const createdCoupons: Coupon[] = [];
  let createdPromo: QuantityPromo | undefined;
  try {
    for (const c of ANNIVERSARY_COUPONS) {
      const ref = doc(db, 'coupons', c.code);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const couponPayload: Coupon = {
          id: c.code,
          code: c.code,
          discountType: c.discountType,
          value: c.value,
          minSubtotal: c.minSubtotal,
          active: true,
          expiresAt: '',
          usageCount: 0,
        };
        await setDoc(ref, {
          ...couponPayload,
          updatedAt: serverTimestamp(),
        });
        createdCoupons.push(couponPayload);
      }
    }

    const promoRef = doc(db, 'quantity_promos', ANNIVERSARY_QUANTITY_PROMO.id);
    const promoSnap = await getDoc(promoRef);
    if (!promoSnap.exists()) {
      await setDoc(promoRef, {
        ...ANNIVERSARY_QUANTITY_PROMO,
        updatedAt: serverTimestamp(),
      });
      createdPromo = ANNIVERSARY_QUANTITY_PROMO;
    }

    return {createdCoupons, createdPromo};
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'anniversary_promos');
  }
}

export async function fetchAdminSecurityAccounts(): Promise<AdminSummaryAccount[]> {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    if (snap.empty) {
      return [
        {
          id: 'primary',
          name: 'Administradora Principal',
          email: SUPER_ADMIN_EMAIL,
          role: 'super_admin',
          permissions: {...FULL_PERMISSIONS},
          active: true,
        },
        {
          id: 'backup',
          name: 'Administradora de Respaldo',
          email: BACKUP_ADMIN_EMAIL,
          role: 'backup_admin',
          permissions: {...DEFAULT_BACKUP_PERMISSIONS},
          active: true,
        },
      ];
    }
    return snap.docs.map((d) => {
      const data = d.data();
      const role = (data.role as 'super_admin' | 'backup_admin') || 'backup_admin';
      const fallback = role === 'super_admin' ? FULL_PERMISSIONS : DEFAULT_BACKUP_PERMISSIONS;
      return {
        id: d.id,
        name: String(data.name || ''),
        email: String(data.email || ''),
        role,
        permissions: mergeAdminPermissions(
          data.permissions as Partial<AdminPermissions>,
          fallback
        ),
        active: Boolean(data.active),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function saveAdminSecurityAccount(acc: AdminSummaryAccount): Promise<void> {
  const docId = acc.id === 'primary' ? 'primary' : 'backup';
  try {
    await setDoc(doc(db, 'admins', docId), {
      id: docId,
      name: acc.name.trim().slice(0, 100),
      email: acc.email.trim().toLowerCase().slice(0, 160),
      role: docId === 'primary' ? 'super_admin' : 'backup_admin',
      permissions:
        docId === 'primary'
          ? {...FULL_PERMISSIONS}
          : mergeAdminPermissions(acc.permissions, DEFAULT_BACKUP_PERMISSIONS),
      active: docId === 'primary' ? true : Boolean(acc.active),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${docId}`);
  }
}

export async function exportFullCloudBackupJson(): Promise<Record<string, unknown>> {
  const [{products, categories}, orders, expenses, settingsBundle, customersBundle] =
    await Promise.all([
      fetchAdminProductsAndCategories(),
      fetchAdminOrders(),
      fetchAdminExpenses(),
      fetchAdminSettingsBundle(),
      fetchAdminCustomersAndInquiries(),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    store: settingsBundle.settings.storeName,
    categories,
    products,
    orders,
    expenses,
    paymentMethods: settingsBundle.paymentMethods,
    shippingZones: settingsBundle.shippingZones,
    coupons: settingsBundle.coupons,
    quantityPromos: settingsBundle.quantityPromos,
    inquiries: customersBundle.inquiries,
    settings: settingsBundle.settings,
    customers: customersBundle.customers,
  };
}

// ==================== COMMUNITY: REVIEWS, ROUTINES & UNBOXING ====================

export async function fetchCommunityPosts(): Promise<CommunityPost[]> {
  try {
    const snap = await withTimeout(
      getDocs(query(collection(db, 'community_posts'), orderBy('createdAt', 'desc'))),
      9000,
      'La comunidad tardó demasiado en responder.'
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        authorName: String(data.authorName || 'Cliente'),
        authorAvatar: String(data.authorAvatar || ''),
        postType: (data.postType as CommunityPostType) || 'resena_app',
        productId: String(data.productId || ''),
        productName: String(data.productName || ''),
        rating: Math.min(5, Math.max(1, Number(data.rating || 5))),
        title: String(data.title || ''),
        content: String(data.content || ''),
        routineSteps: Array.isArray(data.routineSteps)
          ? (data.routineSteps as string[])
          : [],
        images: Array.isArray(data.images) ? (data.images as string[]) : [],
        likesCount: Math.max(0, Number(data.likesCount || 0)),
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      (err instanceof Error && err.name === 'TimeoutError') ||
      msg.includes('offline') ||
      msg.includes('unavailable') ||
      msg.includes('tardó demasiado')
    ) {
      throw new Error('No se pudo actualizar la comunidad en este momento.');
    }
    handleFirestoreError(err, OperationType.LIST, 'community_posts');
  }
}

export async function fetchMyCommunityLikes(userId: string): Promise<string[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'community_likes'), where('userId', '==', userId))
    );
    return snap.docs.map((d) => String(d.data().postId || '')).filter(Boolean);
  } catch {
    return [];
  }
}

export async function createCommunityPost(input: {
  authorName: string;
  authorAvatar: string;
  postType: CommunityPostType;
  productId?: string;
  productName?: string;
  rating: number;
  title: string;
  content: string;
  routineSteps?: string[];
  images?: string[];
}): Promise<CommunityPost> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google para publicar en la comunidad.');
  }

  const title = input.title.trim().slice(0, 120);
  const content = input.content.trim().slice(0, 1500);
  if (title.length < 2) throw new Error('Escribe un título corto para tu publicación.');
  if (content.length < 5) throw new Error('Cuéntanos un poquito más en tu reseña o rutina.');

  const postId = `post-${randomId(10)}`;
  const nowIso = new Date().toISOString();
  const cleanSteps = (input.routineSteps || [])
    .map((s) => s.trim().slice(0, 200))
    .filter(Boolean)
    .slice(0, 8);
  const cleanImages = (input.images || [])
    .map((s) => s.trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, 4);

  const payload = {
    id: postId,
    userId: uid,
    authorName: (input.authorName || 'Cliente').trim().slice(0, 80),
    authorAvatar: (input.authorAvatar || '').trim().slice(0, 500),
    postType: input.postType,
    productId: (input.productId || '').trim().slice(0, 128),
    productName: (input.productName || '').trim().slice(0, 200),
    rating: Math.min(5, Math.max(1, Math.round(Number(input.rating || 5)))),
    title,
    content,
    routineSteps: cleanSteps,
    images: cleanImages,
    likesCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'community_posts', postId), payload);
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `community_posts/${postId}`);
  }
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'community_posts', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `community_posts/${postId}`);
  }
}

export async function toggleCommunityPostLike(
  postId: string,
  currentlyLiked: boolean
): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Inicia sesión con Google para dar Me encanta.');
  }
  const likeId = `${postId}__${uid}`;
  const likeRef = doc(db, 'community_likes', likeId);
  const postRef = doc(db, 'community_posts', postId);

  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        id: likeId,
        postId,
        userId: uid,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyLiked;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `community_likes/${likeId}`);
  }
}

