import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import express from 'express';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';
import {getApps as getFirebaseApps, initializeApp as initializeFirebaseApp} from 'firebase/app';
import {
  collection as firestoreCollection,
  getDocs as getFirestoreDocs,
  getFirestore as getClientFirestore,
  limit as firestoreLimit,
  query as firestoreQuery,
  type Firestore,
} from 'firebase/firestore';

const PORT = Number(process.env.PORT || 3000);
const ROOT_DIR = process.cwd();

const AUTHORIZED_ADMIN_EMAILS = new Set([
  'solasalemanramirez@gmail.com',
  'nissyglow09@gmail.com',
]);

interface FirebaseClientConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function readFirebaseClientConfig(): FirebaseClientConfig {
  try {
    const raw = fsSync.readFileSync(path.join(ROOT_DIR, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
    return {
      projectId: String(parsed.projectId || '').trim(),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)').trim() || '(default)',
      apiKey: String(parsed.apiKey || '').trim(),
    };
  } catch {
    return {projectId: '', firestoreDatabaseId: '(default)', apiKey: ''};
  }
}

const FIREBASE_CLIENT_CONFIG = readFirebaseClientConfig();
const FIREBASE_PROJECT_ID = FIREBASE_CLIENT_CONFIG.projectId;

// ==================== GOOGLE FIREBASE ID TOKEN VERIFICATION ====================

let cachedGoogleCerts: Record<string, string> = {};
let cachedCertsExpiresAt = 0;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedCertsExpiresAt && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('No se pudieron validar las credenciales de sesión.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 300_000;
  cachedGoogleCerts = (await res.json()) as Record<string, string>;
  cachedCertsExpiresAt = now + Math.max(60_000, maxAgeMs);
  return cachedGoogleCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const jsonStr = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
  return JSON.parse(jsonStr) as T;
}

async function verifyCustomerFirebaseToken(authHeader?: string): Promise<{uid: string; email: string}> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('AUTH_REQUIRED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('AUTH_INVALID');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{alg?: string; kid?: string}>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('AUTH_INVALID');
  }

  const certs = await getGoogleSecureTokenCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('AUTH_INVALID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigPadded = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigPadLen = (4 - (sigPadded.length % 4)) % 4;
  const sigBuf = Buffer.from(sigPadded + '='.repeat(sigPadLen), 'base64');

  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('AUTH_INVALID');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !FIREBASE_PROJECT_ID ||
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    throw new Error('AUTH_INVALID');
  }

  const email = String(payload.email || '').trim().toLowerCase();
  if (payload.email_verified !== true || !email) {
    throw new Error('AUTH_FORBIDDEN');
  }

  return {uid: payload.sub, email};
}

async function verifyAdminFirebaseToken(authHeader?: string): Promise<string> {
  const {email} = await verifyCustomerFirebaseToken(authHeader);
  if (!AUTHORIZED_ADMIN_EMAILS.has(email)) {
    throw new Error('AUTH_FORBIDDEN');
  }
  return email;
}

// ==================== RATE LIMITER ====================

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (buckets.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Has realizado demasiadas consultas seguidas. Espera unos segundos e intenta de nuevo.',
      });
      return;
    }
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 1500) {
      for (const [key, list] of buckets.entries()) {
        if (list.every((ts) => now - ts >= windowMs)) {
          buckets.delete(key);
        }
      }
    }
    next();
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  const isHttpsRequest =
    req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()'
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (isHttpsRequest) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' data: blob: https://*.googleapis.com https://apis.google.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://accounts.google.com https://www.google.com https://www.gstatic.com https://fonts.googleapis.com https://fonts.gstatic.com",
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://www.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self' https://accounts.google.com",
    ...(isHttpsRequest ? ['upgrade-insecure-requests'] : []),
  ];
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  next();
});

app.use(express.json({limit: '4mb'}));

// Backward-compatible static fallback for preloaded catalog assets
app.use('/uploads', express.static(path.join(ROOT_DIR, 'public', 'catalog-images')));
app.use('/uploads', express.static(path.join(ROOT_DIR, 'dist', 'catalog-images')));

app.get('/api/health', (_req, res) => {
  res.json({ok: true});
});

function resolvePublicOrigin(req: express.Request): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoHeader === 'string' && protoHeader
      ? protoHeader.split(',')[0].trim()
      : req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

app.get('/robots.txt', (req, res) => {
  const origin = resolvePublicOrigin(req);
  res
    .type('text/plain; charset=utf-8')
    .send(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const origin = resolvePublicOrigin(req);
  const lastMod = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
  res.type('application/xml; charset=utf-8').send(xml);
});

const assistantRateLimit = createRateLimiter(25, 60_000);
const adminAiRateLimit = createRateLimiter(30, 60_000);
const customerProofRateLimit = createRateLimiter(20, 60_000);

interface AssistantHistoryItem {
  role: 'user' | 'model';
  text: string;
}

interface AssistantCatalogProduct {
  sku: string;
  name: string;
  category: string;
  subcategory?: string;
  collections?: string[];
  characters?: string[];
  brand?: string;
  tags?: string[];
  salePrice: number;
  priceOnConsult?: boolean;
  discountPercent?: number;
  stock: number;
  status: string;
}

interface AssistantStoreContext {
  storeName?: string;
  freeShippingThreshold?: number;
  categories?: {id: string; name: string}[];
  collections?: {id: string; name: string}[];
  products?: AssistantCatalogProduct[];
  shippingZones?: {name: string; deliveryType: string; cost: number; estimatedTime: string}[];
  paymentMethods?: {name: string; requiresProof: boolean}[];
  quantityPromos?: {name: string; minQuantity: number; discountPercent: number}[];
  customerName?: string;
  isSignedIn?: boolean;
  currentView?: string;
  seasonLabel?: string;
  cartItems?: {name: string; sku: string; quantity: number; lineTotal: number}[];
  cartSubtotal?: number;
  favoritesCount?: number;
  recentOrder?: {referenceCode: string; status: string; total: number};
}

function getGeminiClient(timeoutMs = 14000): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('La clave de Gemini API no está configurada en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callGeminiStructuredChat(
  ai: GoogleGenAI,
  params: {
    model: string;
    contents: {role: 'user' | 'model'; parts: {text: string}[]}[];
    systemInstruction: string;
    thinkingLevel?: ThinkingLevel;
    responseSchema: Record<string, unknown>;
  },
  timeoutMs: number
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await Promise.race([
      ai.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          ...(params.thinkingLevel
            ? {thinkingConfig: {thinkingLevel: params.thinkingLevel}}
            : {}),
          abortSignal: controller.signal,
        },
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`TIMEOUT_${params.model}_${timeoutMs}ms`)), timeoutMs + 250);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

app.post('/api/assistant/chat', assistantRateLimit, async (req, res) => {
  try {
    const body = (req.body || {}) as {
      message?: string;
      history?: AssistantHistoryItem[];
      storeContext?: AssistantStoreContext;
    };

    const userMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!userMessage) {
      res.status(400).json({error: 'Escribe una pregunta para Nissy.'});
      return;
    }
    if (userMessage.length > 1000) {
      res.status(400).json({error: 'Tu mensaje es demasiado largo (máximo 1000 caracteres).'});
      return;
    }

    const ctx = body.storeContext || {};
    const catList = Array.isArray(ctx.categories) ? ctx.categories : [];
    const colList = Array.isArray(ctx.collections) ? ctx.collections : [];

    const productLines = (ctx.products || [])
      .slice(0, 75)
      .map((p) => {
        const priceLabel =
          p.priceOnConsult || p.salePrice <= 0
            ? 'Precio por consulta'
            : p.discountPercent && p.discountPercent > 0
            ? `L ${Math.round(p.salePrice * (1 - p.discountPercent / 100) * 100) / 100} (antes L ${p.salePrice}, -${p.discountPercent}%)`
            : `L ${p.salePrice}`;
        const extras: string[] = [];
        if (p.collections && p.collections.length > 0) extras.push(`Col: ${p.collections.join(', ')}`);
        if (p.characters && p.characters.length > 0) extras.push(`Pers: ${p.characters.join(', ')}`);
        if (p.brand) extras.push(`Marca: ${p.brand}`);
        if (p.tags && p.tags.length > 0) extras.push(`Tags: ${p.tags.slice(0, 4).join(', ')}`);
        return `- [${p.sku}] ${p.name} | ${p.category}${p.subcategory ? ` > ${p.subcategory}` : ''}${extras.length ? ` | ${extras.join(' · ')}` : ''} | ${priceLabel} | Stock: ${p.stock} (${p.status})`;
      })
      .join('\n');

    const zoneLines = (ctx.shippingZones || [])
      .map((z) => `- ${z.name} (${z.deliveryType}): L ${z.cost} · ${z.estimatedTime}`)
      .join('\n');

    const paymentLines = (ctx.paymentMethods || [])
      .map((pm) => `- ${pm.name}${pm.requiresProof ? ' (requiere comprobante)' : ''}`)
      .join('\n');

    const promoLines = (ctx.quantityPromos || [])
      .map((qp) => `- ${qp.name}: ${qp.discountPercent}% de descuento desde ${qp.minQuantity} unidades`)
      .join('\n');

    const cartLines = (ctx.cartItems || [])
      .slice(0, 10)
      .map((ci) => `${ci.quantity}x ${ci.name} [${ci.sku}] (L ${ci.lineTotal})`)
      .join(', ');

    const freeThreshold = Number(ctx.freeShippingThreshold || 0);
    const cartSubtotal = Number(ctx.cartSubtotal || 0);
    const missingForFreeShipping =
      freeThreshold > 0 && cartSubtotal > 0 && cartSubtotal < freeThreshold
        ? Math.max(0, Math.round((freeThreshold - cartSubtotal) * 100) / 100)
        : 0;

    const systemInstruction = `Eres Nissy, la mascota chibi oficial, asesora de compras e interactiva asistente virtual de la tienda hondureña "${ctx.storeName || 'Nissy Glow'}".
Tu personalidad: súper cálida, alegre, cercana, femenina, conversacional y resolutiva. Hablas SIEMPRE en español (usando Lempiras "L" para precios).
${ctx.customerName ? `La clienta con quien conversas se llama: ${ctx.customerName}. Llámala por su nombre de forma natural.` : 'Trata a la clienta con mucha calidez y amabilidad.'}
${ctx.seasonLabel ? `Temporada actual en la tienda: ${ctx.seasonLabel}.` : ''}

Reglas importantes:
1. SOLO recomienda o menciona productos, precios, descuentos y envíos que aparezcan en el catálogo real de abajo. NUNCA inventes precios, productos ni existencias.
2. Cuando menciones o recomiendes un producto del catálogo, incluye SIEMPRE su código exacto entre corchetes (ejemplo: [NG0001]) para que la app muestre su tarjeta interactiva con botones de Ver, Agregar al carrito y Favoritos.
3. Si preguntan por regalos o qué llevar, haz recomendaciones concretas de 2 o 3 productos reales y haz una pregunta amable para seguir conversando o afinar gustos (ej. presupuesto, personaje o tipo de producto).
4. Si la clienta tiene productos en el carrito y le falta poco para envío gratis, recuérdaselo con tacto y sugiérele algo bonito del catálogo que encaje con lo que falta.
5. Si un producto dice "Precio por consulta", indícale que su precio se confirma directo con la tienda en Contáctanos.
6. Mantén "reply" claro, cercano y fácil de leer (2 a 5 líneas o viñetas breves).
7. En "quickReplies", entrega exactamente 2 o 3 opciones cortas (máximo 42 caracteres cada una) escritas como cosas que la clienta te respondería o pediría a continuación (ej. "Muéstrame algo de Kuromi", "Ideas bajo L 350", "Ver promociones").
8. En "action", si conviene abrir una sección real de la tienda para ayudarle, elige un "type" válido:
   - "none": cuando no hace falta navegar.
   - "open_category": usa targetName igual al ID exacto de la categoría en la lista.
   - "open_collection": usa targetName igual al ID exacto de la colección en la lista.
   - "open_offers": para ver todas las ofertas.
   - "open_cart": cuando esté lista para revisar su carrito o finalizar compra.
   - "open_orders": para ver el estado de sus pedidos en Mi cuenta.
   - "open_contact": para hablar directo por WhatsApp / Contáctanos.

Contexto en vivo de la clienta:
- Vista actual: ${ctx.currentView || 'tienda'}
- Carrito actual: ${cartLines ? `${cartLines} (Subtotal: L ${cartSubtotal}${missingForFreeShipping > 0 ? ` — le faltan L ${missingForFreeShipping} para envío gratis` : ''})` : 'Vacío'}
- Favoritos guardados: ${Number(ctx.favoritesCount || 0)}
- Pedido reciente: ${ctx.recentOrder ? `${ctx.recentOrder.referenceCode} (${ctx.recentOrder.status}, L ${ctx.recentOrder.total})` : ctx.isSignedIn ? 'Sesión iniciada (puede revisar pedidos en Mi cuenta)' : 'Visitante'}

Datos reales de la tienda:
- Envío gratis a domicilio desde: ${freeThreshold > 0 ? `L ${freeThreshold}` : 'No configurado actualmente'}
- Categorías (ID | Nombre): ${catList.map((c) => `${c.id}: ${c.name}`).join(' | ') || 'Varias'}
- Colecciones especiales (ID | Nombre): ${colList.map((c) => `${c.id}: ${c.name}`).join(' | ') || 'Varias'}
- Zonas de entrega:
${zoneLines || 'Consultar en carrito'}
- Métodos de pago:
${paymentLines || 'Transferencia y contra entrega'}
- Promociones por cantidad:
${promoLines || 'Ninguna activa en este momento'}
- Catálogo actual:
${productLines || 'Catálogo cargando'}`;

    const recentHistory = Array.isArray(body.history)
      ? body.history
          .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim())
          .slice(-8)
      : [];

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        reply: {type: Type.STRING},
        quickReplies: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
        },
        action: {
          type: Type.OBJECT,
          properties: {
            type: {type: Type.STRING},
            targetName: {type: Type.STRING},
            label: {type: Type.STRING},
          },
          required: ['type', 'targetName', 'label'],
        },
      },
      required: ['reply', 'quickReplies', 'action'],
    };

    const ai = getGeminiClient(15000);
    const contents = [
      ...recentHistory.map((h) => ({
        role: h.role,
        parts: [{text: h.text.slice(0, 1200)}],
      })),
      {
        role: 'user' as const,
        parts: [{text: userMessage}],
      },
    ];

    const attempts: {model: string; thinkingLevel?: ThinkingLevel; timeoutMs: number; delayMs?: number}[] = [
      {model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 11000},
      {model: 'gemini-3.1-flash-lite', timeoutMs: 11000},
      {model: 'gemini-3.1-flash-lite', timeoutMs: 11000, delayMs: 450},
    ];

    let rawJsonText = '';
    let lastError: unknown;
    for (const attempt of attempts) {
      if (attempt.delayMs) {
        await new Promise((r) => setTimeout(r, attempt.delayMs));
      }
      try {
        const resAttempt = await callGeminiStructuredChat(
          ai,
          {
            model: attempt.model,
            contents,
            systemInstruction,
            thinkingLevel: attempt.thinkingLevel,
            responseSchema,
          },
          attempt.timeoutMs
        );
        if (resAttempt.text?.trim()) {
          rawJsonText = resAttempt.text.trim();
          break;
        }
        lastError = new Error(`EMPTY_REPLY_${attempt.model}`);
      } catch (err) {
        lastError = err;
        const rawMsg = err instanceof Error ? err.message : String(err);
        const isAuthErr =
          rawMsg.includes('API_KEY_INVALID') ||
          rawMsg.includes('PERMISSION_DENIED') ||
          rawMsg.includes('no está configurada');
        if (isAuthErr) {
          throw err;
        }
        console.warn(`[Nissy Assistant Fallback ${attempt.model}]`, rawMsg);
      }
    }

    if (!rawJsonText) {
      throw lastError instanceof Error ? lastError : new Error('No se recibió respuesta de Gemini.');
    }

    let parsed: {
      reply?: string;
      quickReplies?: string[];
      action?: {type?: string; targetName?: string; label?: string};
    } = {};

    try {
      parsed = JSON.parse(rawJsonText);
    } catch {
      parsed = {reply: rawJsonText, quickReplies: [], action: {type: 'none', targetName: '', label: ''}};
    }

    const reply = String(parsed.reply || '').trim();
    if (!reply) {
      res.status(502).json({error: 'Nissy no pudo generar una respuesta en este momento. Intenta de nuevo.'});
      return;
    }

    const quickReplies = Array.isArray(parsed.quickReplies)
      ? parsed.quickReplies
          .map((q) => String(q).trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const allowedActionTypes = new Set([
      'none',
      'open_category',
      'open_collection',
      'open_offers',
      'open_cart',
      'open_orders',
      'open_contact',
    ]);
    const rawAction = parsed.action || {};
    const actionType =
      rawAction.type && allowedActionTypes.has(rawAction.type) ? rawAction.type : 'none';
    const action = {
      type: actionType,
      targetName: String(rawAction.targetName || '').trim().slice(0, 120),
      label: String(rawAction.label || '').trim().slice(0, 60),
    };

    res.json({reply, quickReplies, action});
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'Error al conectar con la asistente Nissy.';
    console.error('[Nissy Assistant Error]', err);
    if (rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')) {
      res.status(503).json({error: 'Nissy está recibiendo muchas consultas en este momento. Intenta de nuevo en unos segundos.'});
      return;
    }
    if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
      res.status(429).json({error: 'Se alcanzó temporalmente el límite de consultas de IA. Intenta de nuevo más tarde.'});
      return;
    }
    if (rawMessage.includes('API_KEY') || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('no está configurada')) {
      res.status(500).json({error: 'La clave de Gemini API no está configurada o no tiene permisos en Settings > Secrets.'});
      return;
    }
    res.status(500).json({error: 'No se pudo conectar con Nissy en este momento. Intenta de nuevo.'});
  }
});

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.toLowerCase().trim();
  if (net.isIPv4(clean)) {
    return isPrivateOrReservedIpv4(clean);
  }
  if (net.isIPv6(clean)) {
    if (clean === '::1' || clean === '::') return true;
    if (clean.startsWith('::ffff:')) {
      return isPrivateOrReservedIpv4(clean.slice('::ffff:'.length));
    }
    if (clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
      return true;
    }
    return false;
  }
  return true;
}

function hasValidRasterMagicBuffer(buf: Buffer): boolean {
  if (buf.byteLength < 12) return false;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // GIF
  const head6 = buf.subarray(0, 6).toString('ascii');
  if (head6 === 'GIF87a' || head6 === 'GIF89a') return true;
  // WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return true;
  }
  return false;
}

async function resolveImagePartForGemini(
  imageDataUrl?: string,
  imageUrl?: string
): Promise<{inlineData: {mimeType: string; data: string}} | null> {
  if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
      imageDataUrl.trim()
    );
    if (match && match[2].length <= 1_900_000) {
      const decoded = Buffer.from(match[2], 'base64');
      if (hasValidRasterMagicBuffer(decoded)) {
        const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
        return {inlineData: {mimeType, data: match[2]}};
      }
    }
  }

  if (typeof imageUrl === 'string' && imageUrl.trim()) {
    const cleanUrl = imageUrl.trim();
    if (cleanUrl.startsWith('/catalog-images/') || cleanUrl.startsWith('/uploads/')) {
      const relPart = cleanUrl.replace(/^\/(catalog-images|uploads)\//, '').split('?')[0];
      const baseDir = path.resolve(ROOT_DIR, 'public', 'catalog-images');
      const resolvedPath = path.resolve(baseDir, relPart);
      if (resolvedPath.startsWith(baseDir + path.sep)) {
        try {
          const buf = await fs.readFile(resolvedPath);
          if (buf.byteLength > 0 && buf.byteLength <= 1_500_000 && hasValidRasterMagicBuffer(buf)) {
            const ext = path.extname(resolvedPath).toLowerCase();
            const mimeType =
              ext === '.png'
                ? 'image/png'
                : ext === '.webp'
                ? 'image/webp'
                : ext === '.gif'
                ? 'image/gif'
                : 'image/jpeg';
            return {inlineData: {mimeType, data: buf.toString('base64')}};
          }
        } catch {
          // Local file missing; continue gracefully with text
        }
      }
    } else if (cleanUrl.startsWith('https://')) {
      try {
        const parsedUrl = new URL(cleanUrl);
        const host = parsedUrl.hostname.toLowerCase();
        if (
          parsedUrl.protocol === 'https:' &&
          !parsedUrl.username &&
          !parsedUrl.password &&
          (!parsedUrl.port || parsedUrl.port === '443') &&
          host &&
          host !== 'localhost' &&
          !host.endsWith('.local') &&
          !host.endsWith('.internal')
        ) {
          const resolvedIps = await dns.lookup(host, {all: true});
          if (
            resolvedIps.length > 0 &&
            resolvedIps.every((entry) => !isPrivateOrReservedIp(entry.address))
          ) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3500);
            try {
              const imgRes = await fetch(parsedUrl.toString(), {
                signal: controller.signal,
                redirect: 'error',
              });
              if (imgRes.ok) {
                const contentType = (imgRes.headers.get('content-type') || '').toLowerCase();
                if (
                  contentType.startsWith('image/') &&
                  !contentType.includes('svg')
                ) {
                  const arrayBuf = await imgRes.arrayBuffer();
                  const buf = Buffer.from(arrayBuf);
                  if (buf.byteLength > 0 && buf.byteLength <= 1_500_000 && hasValidRasterMagicBuffer(buf)) {
                    const mimeType = contentType.split(';')[0].trim();
                    return {
                      inlineData: {
                        mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
                        data: buf.toString('base64'),
                      },
                    };
                  }
                }
              }
            } finally {
              clearTimeout(timer);
            }
          }
        }
      } catch {
        // Remote fetch failed or blocked; proceed with text-only classification
      }
    }
  }

  return null;
}

function normalizeMatchText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

app.post('/api/admin/ai-organize-product', adminAiRateLimit, async (req, res) => {
  try {
    try {
      await verifyAdminFirebaseToken(req.headers.authorization);
    } catch (authErr) {
      const code = authErr instanceof Error ? authErr.message : 'AUTH_INVALID';
      if (code === 'AUTH_FORBIDDEN') {
        res.status(403).json({error: 'Solo administradoras autorizadas pueden usar esta función.'});
        return;
      }
      res.status(401).json({error: 'Inicia sesión con tu cuenta de administradora para continuar.'});
      return;
    }
    const body = (req.body || {}) as {
      name?: string;
      imageDataUrl?: string;
      imageUrl?: string;
      currentDescription?: string;
      currentCategory?: string;
      currentSubcategory?: string;
      categories?: {id: string; name: string; subcategories: string[]}[];
      collections?: {id: string; name: string}[];
    };

    const productName = typeof body.name === 'string' ? body.name.trim() : '';
    const imagePart = await resolveImagePartForGemini(body.imageDataUrl, body.imageUrl);

    if ((!productName || productName.length < 2) && !imagePart) {
      res.status(400).json({error: 'Sube una fotografía o escribe el nombre del producto primero para analizarlo con IA.'});
      return;
    }

    const cats = Array.isArray(body.categories) ? body.categories.slice(0, 40) : [];
    const cols = Array.isArray(body.collections) ? body.collections.slice(0, 60) : [];

    const catListText = cats
      .map((c) => `- ID: ${c.id} | Nombre: ${c.name} | Subcategorías: ${(c.subcategories || []).join(', ')}`)
      .join('\n');

    const colListText = cols
      .map((c) => `- ID: ${c.id} | Colección: ${c.name}`)
      .join('\n');

    const currentCatStr = (body.currentCategory || '').trim();
    const currentSubStr = (body.currentSubcategory || '').trim();

    const prompt = `Analiza el siguiente producto de la tienda hondureña Nissy Glow observando cuidadosamente ${
      imagePart
        ? productName
          ? 'tanto la FOTOGRAFÍA adjunta como el NOMBRE del producto'
          : 'la FOTOGRAFÍA adjunta del producto'
        : 'el NOMBRE del producto'
    }. Clasifícalo usando exclusivamente los IDs disponibles, verifica si la categoría o subcategoría actual está equivocada o vacía, sugiere un nombre comercial si hace falta, y redacta una descripción comercial atractiva en español.

Producto: "${productName || 'Sin definir aún (identifícalo observando la foto)'}"
${imagePart ? 'Fotografía del producto: ADJUNTA (observa empaque, diseño, texto visible, personaje, color y tipo de artículo).' : 'Fotografía: No enviada aún.'}
Descripción actual: "${(body.currentDescription || '').trim() || 'Vacía'}"
Categoría elegida actualmente: "${currentCatStr || 'Sin definir'}"
Subcategoría elegida actualmente: "${currentSubStr || 'Sin definir'}"

Categorías disponibles (con sus subcategorías exactas):
${catListText || 'No se enviaron categorías'}

Colecciones especiales disponibles:
${colListText || 'No se enviaron colecciones'}

Instrucciones:
1. suggestedName: Si el producto no tiene nombre todavía (dice "Sin definir"), escribe un nombre comercial atractivo, claro y corto en español ideal para tienda (3 a 7 palabras, ej. "Termo Kuromi Kawaii con Pajilla" o "Set de Uñas Press-On Rosado"). Si ya trae un nombre válido, devuélvelo igual o ligeramente más claro.
2. suggestedCategoryId: El ID exacto de la categoría más apropiada según la foto y el nombre.
3. suggestedSubcategory: El nombre exacto de la subcategoría más adecuada perteneciente a esa categoría elegida. Siempre debe venir llena con la mejor subcategoría disponible.
4. categoryMismatch: true ONLY si "Categoría elegida actualmente" tiene un valor distinto de "Sin definir" y claramente NO coincide con lo que muestra la foto/nombre. Si coincide bien o está sin definir, pon false.
5. subcategoryMismatch: true if "Subcategoría elegida actualmente" tiene un valor que NO corresponde a la foto/nombre o pertenece a una categoría incorrecta (categoryMismatch=true). Si está vacía o coincide bien, pon false.
6. mismatchReason: Si categoryMismatch o subcategoryMismatch es true, escribe una frase corta, amable y clara en español explicando qué parece ser según la foto y el nombre y dónde va mejor (máx 160 caracteres). Si ambos son false, deja "".
7. suggestedCollectionIds: Array de IDs exactos de colecciones especiales que apliquen (pueden ser varias, por ejemplo ["col-kuromi", "col-sanrio", "col-kawaii"], o [] si ninguna aplica).
8. detectedCharacters: Array de personajes o franquicias detectadas en la imagen o nombre (ej. ["Kuromi", "Sanrio"], ["Hello Kitty"], ["Stitch", "Disney"], etc.).
9. detectedBrand: Marca o línea detectada SOLO si es claramente visible en el producto/empaque/logo (ej. "Nike", "Adidas", "Sanrio", "Lattafa Yara", "Pocky", "Disney", "Nissy Glow Handmade", o "" si no se distingue con certeza). NUNCA inventes una marca.
10. suggestedTags: 4 a 8 palabras clave útiles en español para búsqueda (en minúsculas, sin símbolos). Si es calzado, incluye "calzado" y "segunda mano".
11. generatedDescription: Redacta una descripción clara, cálida y vendedora en español de 2 a 3 oraciones (máximo 280 caracteres), destacando diseño visible y uso. Si es calzado, menciona que es calzado de segunda mano en buen estado. NUNCA inventes tallas, marcas ni precios.
12. isFootwear: true si el producto es calzado/zapatos/tenis/sandalias/tacones/botas; false en caso contrario.
13. condition: Si isFootwear es true, SIEMPRE devuelve "segunda_mano" (nunca "nuevo"). Si no es calzado, "".
14. detectedColor: Color(es) principal(es) claramente visibles en la fotografía (ej. "Blanco con rosado", "Negro"), o "" si no aplica.
15. detectedFootwearType: Si isFootwear es true, tipo específico de calzado visible (ej. "Tenis", "Sandalias", "Tacones", "Botines", "Mocasines"), si no "".
16. detectedSize: Si isFootwear es true, busca cuidadosamente en la etiqueta de la lengüeta, plantilla o interior del zapato si aparece una talla legible (ej. "US 7", "38", "EUR 39", "24 cm"). Si NO es claramente visible, devuelve "". NUNCA inventes ni adivines una talla.
17. sizeFound: true SOLO si en la imagen se lee con claridad una talla en etiqueta, plantilla o interior del zapato; false en caso contrario.
18. sizeQuestion: Si isFootwear es true y sizeFound es false, devuelve exactamente "¿Qué talla tiene este par?". Si no aplica o sí se encontró la talla, devuelve "".`;

    const ai = getGeminiClient(16000);
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        suggestedName: {type: Type.STRING},
        suggestedCategoryId: {type: Type.STRING},
        suggestedSubcategory: {type: Type.STRING},
        categoryMismatch: {type: Type.BOOLEAN},
        subcategoryMismatch: {type: Type.BOOLEAN},
        mismatchReason: {type: Type.STRING},
        suggestedCollectionIds: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
        },
        detectedCharacters: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
        },
        detectedBrand: {type: Type.STRING},
        suggestedTags: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
        },
        generatedDescription: {type: Type.STRING},
        isFootwear: {type: Type.BOOLEAN},
        condition: {type: Type.STRING},
        detectedColor: {type: Type.STRING},
        detectedFootwearType: {type: Type.STRING},
        detectedSize: {type: Type.STRING},
        sizeFound: {type: Type.BOOLEAN},
        sizeQuestion: {type: Type.STRING},
      },
      required: [
        'suggestedName',
        'suggestedCategoryId',
        'suggestedSubcategory',
        'categoryMismatch',
        'subcategoryMismatch',
        'mismatchReason',
        'suggestedCollectionIds',
        'detectedCharacters',
        'detectedBrand',
        'suggestedTags',
        'generatedDescription',
        'isFootwear',
        'condition',
        'detectedColor',
        'detectedFootwearType',
        'detectedSize',
        'sizeFound',
        'sizeQuestion',
      ],
    };

    const userParts = imagePart ? [imagePart, {text: prompt}] : [{text: prompt}];

    const modelsToTry: {model: string; thinkingLevel?: ThinkingLevel; timeoutMs: number}[] = [
      {model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 14000},
      {model: 'gemini-3.1-flash-lite', timeoutMs: 14000},
    ];

    let rawJsonText = '';
    let lastError: unknown;
    for (const attempt of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), attempt.timeoutMs);
      try {
        const result = await ai.models.generateContent({
          model: attempt.model,
          contents: [{role: 'user', parts: userParts}],
          config: {
            systemInstruction:
              'Eres un experto organizador visual de catálogos e-commerce y redactor de fichas de producto en español para Nissy Glow. Inspeccionas fotos y nombres con precisión. Responde únicamente JSON válido siguiendo el esquema.',
            responseMimeType: 'application/json',
            responseSchema,
            ...(attempt.thinkingLevel
              ? {thinkingConfig: {thinkingLevel: attempt.thinkingLevel}}
              : {}),
            abortSignal: controller.signal,
          },
        });
        clearTimeout(timer);
        if (result.text?.trim()) {
          rawJsonText = result.text.trim();
          break;
        }
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('no está configurada')) {
          throw err;
        }
      }
    }

    if (!rawJsonText) {
      throw lastError instanceof Error ? lastError : new Error('La IA no pudo analizar el producto.');
    }

    const parsed = JSON.parse(rawJsonText) as {
      suggestedName?: string;
      suggestedCategoryId?: string;
      suggestedSubcategory?: string;
      categoryMismatch?: boolean;
      subcategoryMismatch?: boolean;
      mismatchReason?: string;
      suggestedCollectionIds?: string[];
      detectedCharacters?: string[];
      detectedBrand?: string;
      suggestedTags?: string[];
      generatedDescription?: string;
      isFootwear?: boolean;
      condition?: string;
      detectedColor?: string;
      detectedFootwearType?: string;
      detectedSize?: string;
      sizeFound?: boolean;
      sizeQuestion?: string;
    };

    const validCatIds = new Set(cats.map((c) => c.id));
    const validColIds = new Set(cols.map((c) => c.id));

    const safeCatId =
      parsed.suggestedCategoryId && (validCatIds.size === 0 || validCatIds.has(parsed.suggestedCategoryId))
        ? parsed.suggestedCategoryId
        : cats[0]?.id || 'cat-belleza';

    const matchedCat = cats.find((c) => c.id === safeCatId);
    const rawSub = String(parsed.suggestedSubcategory || '').trim().slice(0, 100);
    const canonicalSub =
      matchedCat?.subcategories.find(
        (s) => normalizeMatchText(s) === normalizeMatchText(rawSub)
      ) ||
      rawSub ||
      matchedCat?.subcategories[0] ||
      '';

    const safeColIds = Array.isArray(parsed.suggestedCollectionIds)
      ? Array.from(new Set(parsed.suggestedCollectionIds.filter((id) => validColIds.size === 0 || validColIds.has(id))))
      : [];

    const isFootwear = Boolean(parsed.isFootwear) || safeCatId === 'cat-calzado';
    const cleanDetectedBrand = (() => {
      const b = String(parsed.detectedBrand || '').trim().slice(0, 100);
      const norm = normalizeMatchText(b);
      if (!b || ['desconocida', 'desconocido', 'sin marca', 'generica', 'generico', 'no visible', 'n/a', 'na', 'ninguna'].includes(norm)) {
        return '';
      }
      return b;
    })();
    const rawSize = String(parsed.detectedSize || '').trim().slice(0, 40);
    const normSize = normalizeMatchText(rawSize);
    const invalidSize =
      !rawSize ||
      ['pendiente', 'no visible', 'desconocida', 'desconocido', 'sin talla', 'n/a', 'na', 'no aplica', 'no se ve'].includes(normSize);
    const sizeFound = Boolean(parsed.sizeFound) && !invalidSize;

    res.json({
      suggestedName: String(parsed.suggestedName || productName).trim().slice(0, 120),
      suggestedCategoryId: safeCatId,
      suggestedSubcategory: canonicalSub,
      categoryMismatch: Boolean(currentCatStr && parsed.categoryMismatch),
      subcategoryMismatch: Boolean((currentSubStr || (currentCatStr && parsed.categoryMismatch)) && parsed.subcategoryMismatch),
      mismatchReason: String(parsed.mismatchReason || '').trim().slice(0, 240),
      suggestedCollectionIds: safeColIds.slice(0, 20),
      detectedCharacters: Array.isArray(parsed.detectedCharacters)
        ? parsed.detectedCharacters.map((s) => String(s).trim()).filter(Boolean).slice(0, 12)
        : [],
      detectedBrand: cleanDetectedBrand,
      suggestedTags: Array.isArray(parsed.suggestedTags)
        ? parsed.suggestedTags.map((s) => String(s).trim().toLowerCase()).filter(Boolean).slice(0, 20)
        : [],
      generatedDescription: String(parsed.generatedDescription || '').trim().slice(0, 1000),
      isFootwear,
      condition: isFootwear ? 'segunda_mano' : '',
      detectedColor: String(parsed.detectedColor || '').trim().slice(0, 80),
      detectedFootwearType: String(parsed.detectedFootwearType || '').trim().slice(0, 80),
      detectedSize: sizeFound ? rawSize : '',
      sizeFound,
      sizeQuestion: isFootwear && !sizeFound ? '¿Qué talla tiene este par?' : '',
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'Error al analizar producto con IA.';
    console.error('[AI Organize Error]', err);
    if (rawMessage.includes('API_KEY') || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('no está configurada')) {
      res.status(500).json({error: 'La clave de Gemini API no está configurada o no tiene permisos en Settings > Secrets.'});
      return;
    }
    res.status(500).json({error: 'No se pudo obtener la sugerencia inteligente en este momento. Intenta de nuevo.'});
  }
});

app.post('/api/admin/pos-identify-product', adminAiRateLimit, async (req, res) => {
  try {
    try {
      await verifyAdminFirebaseToken(req.headers.authorization);
    } catch (authErr) {
      const code = authErr instanceof Error ? authErr.message : 'AUTH_INVALID';
      if (code === 'AUTH_FORBIDDEN') {
        res.status(403).json({error: 'Solo personal autorizado puede usar esta función.'});
        return;
      }
      res.status(401).json({error: 'Inicia sesión con tu cuenta de tienda para continuar.'});
      return;
    }

    const body = (req.body || {}) as {
      imageDataUrl?: string;
      products?: {
        id: string;
        name: string;
        sku?: string;
        barcode?: string;
        brand?: string;
        characters?: string[];
        tags?: string[];
      }[];
    };

    const imagePart = await resolveImagePartForGemini(body.imageDataUrl);
    if (!imagePart) {
      res.status(400).json({error: 'No se recibió una fotografía válida de la cámara.'});
      return;
    }

    const catalog = Array.isArray(body.products) ? body.products.slice(0, 250) : [];
    const validIds = new Set(catalog.map((p) => p.id));
    const catalogLines = catalog
      .map(
        (p) =>
          `- ID:${p.id} | ${String(p.name || '').slice(0, 80)} | SKU:${String(p.sku || '')}${
            p.barcode ? ` | Barras:${p.barcode}` : ''
          }${p.brand ? ` | Marca:${p.brand}` : ''}${
            Array.isArray(p.characters) && p.characters.length > 0
              ? ` | Personajes:${p.characters.slice(0, 4).join(',')}`
              : ''
          }`
      )
      .join('\n');

    const prompt = `Observa la fotografía tomada con la cámara en caja (POS) de Nissy Glow.
1. Si ves un código de barras o texto visible, léelo.
2. Identifica qué producto físico es y devuelve en matchedProductIds hasta 5 IDs exactos del catálogo que mejor coincidan (ordenados del más probable al menos probable). Si ninguno coincide con claridad, devuelve [].
3. En detectedLabel escribe una frase corta (2 a 5 palabras) describiendo lo que ves en la foto.

Catálogo disponible:
${catalogLines || 'Catálogo vacío'}`;

    const ai = getGeminiClient(14000);
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        detectedLabel: {type: Type.STRING},
        matchedProductIds: {
          type: Type.ARRAY,
          items: {type: Type.STRING},
        },
      },
      required: ['detectedLabel', 'matchedProductIds'],
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 13000);
    let rawJsonText = '';
    try {
      const result = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{role: 'user', parts: [imagePart, {text: prompt}]}],
        config: {
          systemInstruction:
            'Eres un identificador visual de productos para punto de venta en español. Devuelve solo JSON válido usando únicamente IDs presentes en el catálogo enviado.',
          responseMimeType: 'application/json',
          responseSchema,
          thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
          abortSignal: controller.signal,
        },
      });
      clearTimeout(timer);
      rawJsonText = result.text?.trim() || '';
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }

    if (!rawJsonText) {
      res.status(500).json({error: 'No se pudo identificar el producto en este momento.'});
      return;
    }

    const parsed = JSON.parse(rawJsonText) as {
      detectedLabel?: string;
      matchedProductIds?: string[];
    };

    const matchedIds = Array.isArray(parsed.matchedProductIds)
      ? Array.from(new Set(parsed.matchedProductIds.filter((id) => validIds.has(id)))).slice(0, 5)
      : [];

    res.json({
      detectedLabel: String(parsed.detectedLabel || '').trim().slice(0, 120),
      matchedProductIds: matchedIds,
    });
  } catch (err) {
    console.error('[POS Photo Identify Error]', err);
    res.status(500).json({error: 'No se pudo analizar la fotografía desde la cámara.'});
  }
});

app.post('/api/admin/ai-analyze-footwear', adminAiRateLimit, async (req, res) => {
  try {
    try {
      await verifyAdminFirebaseToken(req.headers.authorization);
    } catch (authErr) {
      const code = authErr instanceof Error ? authErr.message : 'AUTH_INVALID';
      if (code === 'AUTH_FORBIDDEN') {
        res.status(403).json({error: 'Solo personal autorizado puede usar el asistente de calzado.'});
        return;
      }
      res.status(401).json({error: 'Inicia sesión con tu cuenta de administradora para continuar.'});
      return;
    }

    const body = (req.body || {}) as {
      images?: {imageDataUrl?: string; imageUrl?: string}[];
      availableSubcategories?: string[];
      hintText?: string;
    };

    const rawImages = Array.isArray(body.images) ? body.images.slice(0, 4) : [];
    const imageParts = (
      await Promise.all(rawImages.map((img) => resolveImagePartForGemini(img.imageDataUrl, img.imageUrl)))
    ).filter((p): p is {inlineData: {data: string; mimeType: string}} => Boolean(p));

    if (imageParts.length === 0) {
      res.status(400).json({error: 'Sube al menos una fotografía clara del calzado para analizarlo.'});
      return;
    }

    const subcats = Array.isArray(body.availableSubcategories) && body.availableSubcategories.length > 0
      ? body.availableSubcategories.slice(0, 20)
      : [
          'Tenis y deportivos',
          'Sandalias y plataformas',
          'Tacones y vestidores',
          'Botas y botines',
          'Flats y mocasines',
          'Calzado casual',
        ];
    const hintText = typeof body.hintText === 'string' ? body.hintText.trim().slice(0, 140) : '';

    const prompt = `Analiza cuidadosamente ${
      imageParts.length > 1 ? `las ${imageParts.length} fotografías adjuntas` : 'la fotografía adjunta'
    } para el asistente inteligente de inventario de calzado de Nissy Glow.
${hintText ? `Nota adicional de la vendedora: "${hintText}"` : ''}

Subcategorías disponibles para Calzado:
${subcats.map((s) => `- ${s}`).join('\n')}

REGLAS ESTRICTAS (CUMPLIR AL 100%):
1. CONDICIÓN OBLIGATORIA: Todos los pares de calzado se venden EXCLUSIVAMENTE como SEGUNDA MANO. NUNCA los clasifiques ni los describas como nuevos.
2. NO INVENTAR DATOS: NUNCA inventes tallas, marcas ni precios. Si algo no se distingue con seguridad en las fotografías, déjalo vacío ("").
3. TIPO DE CALZADO Y COLOR: Identifica el tipo de calzado visible (ej. "Tenis deportivos", "Sandalias de plataforma", "Tacones", "Botines", "Mocasines", "Flats") y el color o colores claramente visibles (ej. "Blanco con negro", "Rosado", "Beige").
4. MARCA VISIBLE: Pon la marca en detectedBrand ÚNICAMENTE si ves claramente el logotipo o texto de la marca en el zapato, lengüeta, plantilla o suela. Si no es visible o tienes duda, devuelve "".
5. BÚSQUEDA DE TALLA EN ETIQUETA, PLANTILLA O INTERIOR: Inspecciona cada foto buscando si aparece impresa o grabada la talla en la etiqueta interior, lengüeta, plantilla o suela (ej. "US 7", "EUR 38", "37", "24 cm", "6.5").
   - Si logras leer la talla con claridad, pon sizeFound=true, detectedSize="la talla leída exacta" y explica en sizeEvidence dónde la leíste.
   - Si NO aparece o no se logra leer con claridad en la imagen, pon sizeFound=false, detectedSize="", sizeEvidence="" y en sizeQuestion devuelve EXACTAMENTE: "¿Qué talla tiene este par?".
6. NOMBRE Y DESCRIPCIÓN:
   - suggestedName: Nombre comercial corto y atractivo en español usando solo lo visible (tipo + marca solo si es visible + color, ej. "Tenis Nike Blancos con Negro" o "Sandalias Beige con Tacón"). No pongas precio ni inventes talla.
   - suggestedSubcategory: Elige exactamente una de las subcategorías disponibles arriba.
   - generatedDescription: 2 oraciones claras y honestas en español describiendo que es calzado de segunda mano, el tipo, color visible y detalle del estilo (y marca solo si se ve).
   - suggestedTags: 4 a 8 palabras clave en minúsculas incluyendo siempre "calzado" y "segunda mano".`;

    const ai = getGeminiClient(18000);
    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        isFootwear: {type: Type.BOOLEAN},
        footwearType: {type: Type.STRING},
        color: {type: Type.STRING},
        detectedBrand: {type: Type.STRING},
        sizeFound: {type: Type.BOOLEAN},
        detectedSize: {type: Type.STRING},
        sizeEvidence: {type: Type.STRING},
        sizeQuestion: {type: Type.STRING},
        suggestedName: {type: Type.STRING},
        suggestedSubcategory: {type: Type.STRING},
        suggestedTags: {type: Type.ARRAY, items: {type: Type.STRING}},
        generatedDescription: {type: Type.STRING},
      },
      required: [
        'isFootwear',
        'footwearType',
        'color',
        'detectedBrand',
        'sizeFound',
        'detectedSize',
        'sizeEvidence',
        'sizeQuestion',
        'suggestedName',
        'suggestedSubcategory',
        'suggestedTags',
        'generatedDescription',
      ],
    };

    const modelsToTry: {model: string; thinkingLevel?: ThinkingLevel; timeoutMs: number}[] = [
      {model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 16000},
      {model: 'gemini-3.1-flash-lite', timeoutMs: 16000},
    ];

    let rawJsonText = '';
    let lastError: unknown;
    for (const attempt of modelsToTry) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), attempt.timeoutMs);
      try {
        const result = await ai.models.generateContent({
          model: attempt.model,
          contents: [{role: 'user', parts: [...imageParts, {text: prompt}]}],
          config: {
            systemInstruction:
              'Eres un experto asistente de inventario de calzado de segunda mano para Nissy Glow. Analizas fotos para identificar tipo, color, marca visible y talla legible en etiquetas/plantillas/interior. Nunca inventas tallas, marcas ni precios. Responde únicamente JSON válido.',
            responseMimeType: 'application/json',
            responseSchema,
            ...(attempt.thinkingLevel
              ? {thinkingConfig: {thinkingLevel: attempt.thinkingLevel}}
              : {}),
            abortSignal: controller.signal,
          },
        });
        clearTimeout(timer);
        if (result.text?.trim()) {
          rawJsonText = result.text.trim();
          break;
        }
      } catch (err) {
        clearTimeout(timer);
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('no está configurada')) {
          throw err;
        }
      }
    }

    if (!rawJsonText) {
      throw lastError instanceof Error
        ? lastError
        : new Error('La IA no pudo analizar las fotografías del calzado.');
    }

    const parsed = JSON.parse(rawJsonText) as {
      isFootwear?: boolean;
      footwearType?: string;
      color?: string;
      detectedBrand?: string;
      sizeFound?: boolean;
      detectedSize?: string;
      sizeEvidence?: string;
      sizeQuestion?: string;
      suggestedName?: string;
      suggestedSubcategory?: string;
      suggestedTags?: string[];
      generatedDescription?: string;
    };

    const rawBrand = String(parsed.detectedBrand || '').trim().slice(0, 100);
    const normBrand = normalizeMatchText(rawBrand);
    const safeBrand =
      !rawBrand ||
      ['desconocida', 'desconocido', 'sin marca', 'generica', 'generico', 'no visible', 'n/a', 'na', 'ninguna', 'no identificada'].includes(normBrand)
        ? ''
        : rawBrand;

    const rawSize = String(parsed.detectedSize || '').trim().slice(0, 40);
    const normSize = normalizeMatchText(rawSize);
    const invalidSize =
      !rawSize ||
      ['pendiente', 'no visible', 'desconocida', 'desconocido', 'sin talla', 'n/a', 'na', 'no aplica', 'no se ve', 'por confirmar'].includes(normSize);
    const sizeFound = Boolean(parsed.sizeFound) && !invalidSize;

    const rawSub = String(parsed.suggestedSubcategory || '').trim().slice(0, 100);
    const canonicalSub =
      subcats.find((s) => normalizeMatchText(s) === normalizeMatchText(rawSub)) || subcats[0] || 'Calzado casual';

    const cleanTags = Array.from(
      new Set([
        'calzado',
        'segunda mano',
        ...(Array.isArray(parsed.suggestedTags)
          ? parsed.suggestedTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean)
          : []),
      ])
    ).slice(0, 16);

    res.json({
      isFootwear: parsed.isFootwear !== false,
      condition: 'segunda_mano' as const,
      isNew: false,
      footwearType: String(parsed.footwearType || '').trim().slice(0, 80),
      color: String(parsed.color || '').trim().slice(0, 80),
      detectedBrand: safeBrand,
      sizeFound,
      detectedSize: sizeFound ? rawSize : '',
      sizeEvidence: sizeFound ? String(parsed.sizeEvidence || '').trim().slice(0, 140) : '',
      sizeQuestion: sizeFound ? '' : '¿Qué talla tiene este par?',
      suggestedName: String(parsed.suggestedName || '').trim().slice(0, 140),
      suggestedCategoryId: 'cat-calzado',
      suggestedSubcategory: canonicalSub,
      suggestedTags: cleanTags,
      generatedDescription: String(parsed.generatedDescription || '').trim().slice(0, 1000),
    });
  } catch (err) {
    console.error('[AI Analyze Footwear Error]', err);
    res.status(500).json({error: 'No se pudo analizar la fotografía del calzado en este momento.'});
  }
});

app.post('/api/verify-payment-proof', customerProofRateLimit, async (req, res) => {
  try {
    try {
      await verifyCustomerFirebaseToken(req.headers.authorization);
    } catch {
      res.status(401).json({error: 'Inicia sesión con tu cuenta Google para validar el comprobante.'});
      return;
    }

    const body = (req.body || {}) as {
      imageDataUrl?: string;
      expectedTotal?: number;
    };

    const expectedTotal = Number(body.expectedTotal);
    if (!Number.isFinite(expectedTotal) || expectedTotal <= 0 || expectedTotal > 1_000_000) {
      res.status(400).json({error: 'Monto esperado inválido para verificar el comprobante.'});
      return;
    }

    const imagePart = await resolveImagePartForGemini(body.imageDataUrl);
    if (!imagePart) {
      res.status(400).json({error: 'No se recibió una imagen válida del comprobante.'});
      return;
    }

    const ai = getGeminiClient(14000);
    const prompt = `Analiza esta captura de comprobante de transferencia bancaria o pago electrónico en Honduras (Nissy Glow).
El monto exacto esperado del pedido es L ${expectedTotal.toFixed(2)} (Lempiras HNL).

Instrucciones estrictas:
1. isPaymentReceipt: true SOLO si la imagen es realmente un comprobante de transferencia, depósito, Tigo Money, Tengo, BAC, Atlántida, Ficohsa, Banpaís, Occidente o recibo de pago. false si es otra cosa (selfie, producto, pantalla en blanco, meme, etc.).
2. detectedAmount: El monto numérico transferido/pagado visible en el comprobante (ej. 450 o 450.50, sin símbolo de moneda ni comas de miles). Si no se lee ningún monto con claridad, devuelve -1. NUNCA inventes un número.
3. currency: Moneda detectada ("HNL" o "USD" u otra si aparece, o "HNL" si dice L, Lps, HNL o Lempiras).
4. referenceNumber: Número de referencia, confirmación o transacción si aparece legible, o "".
5. bankOrApp: Nombre del banco o billetera visible (ej. "BAC Credomatic", "Banco Atlántida", "Ficohsa", "Banpaís", "Tigo Money", "Tengo", o "").
6. summary: Resumen breve y amable en español de lo observado en la captura (máx 140 caracteres).`;

    const schema = {
      type: 'object',
      properties: {
        isPaymentReceipt: {type: 'boolean'},
        detectedAmount: {type: 'number'},
        currency: {type: 'string'},
        referenceNumber: {type: 'string'},
        bankOrApp: {type: 'string'},
        summary: {type: 'string'},
      },
      required: [
        'isPaymentReceipt',
        'detectedAmount',
        'currency',
        'referenceNumber',
        'bankOrApp',
        'summary',
      ],
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 13000);
    let rawJsonText = '';
    try {
      const interaction = await ai.interactions.create(
        {
          model: 'gemini-4-hydrogen',
          store: false,
          system_instruction:
            'Eres un verificador preciso de comprobantes bancarios de Honduras para Nissy Glow. Extrae montos reales sin inventar cifras. Responde exclusivamente JSON válido.',
          input: [
            {type: 'text', text: prompt},
            {
              type: 'image',
              mime_type: imagePart.inlineData.mimeType,
              data: imagePart.inlineData.data,
            },
          ],
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema,
          },
        },
        {signal: controller.signal}
      );
      clearTimeout(timer);
      rawJsonText = interaction.output_text?.trim() || '';
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }

    if (!rawJsonText) {
      res.status(502).json({error: 'No se pudo leer el comprobante en este momento.'});
      return;
    }

    const parsed = JSON.parse(rawJsonText) as {
      isPaymentReceipt?: boolean;
      detectedAmount?: number | null;
      currency?: string;
      referenceNumber?: string;
      bankOrApp?: string;
      summary?: string;
    };

    const isPaymentReceipt = Boolean(parsed.isPaymentReceipt);
    const detectedAmount =
      typeof parsed.detectedAmount === 'number' &&
      Number.isFinite(parsed.detectedAmount) &&
      parsed.detectedAmount >= 0
        ? Math.round(parsed.detectedAmount * 100) / 100
        : null;
    const currency = String(parsed.currency || 'HNL').trim().slice(0, 16) || 'HNL';
    const matchesExactTotal =
      isPaymentReceipt &&
      detectedAmount !== null &&
      Math.abs(detectedAmount - expectedTotal) <= 0.5;

    res.json({
      isPaymentReceipt,
      detectedAmount,
      expectedTotal: Math.round(expectedTotal * 100) / 100,
      currency,
      matchesExactTotal,
      referenceNumber: String(parsed.referenceNumber || '').trim().slice(0, 80),
      bankOrApp: String(parsed.bankOrApp || '').trim().slice(0, 60),
      summary: String(parsed.summary || '').trim().slice(0, 180),
    });
  } catch (err) {
    console.error('[Verify Payment Proof Error]', err);
    res.status(500).json({error: 'No se pudo analizar automáticamente el comprobante. La administradora lo revisará.'});
  }
});

// ==================== PUBLIC READ-ONLY PRICE LIST (/precios) ====================

let cachedServerFirestore: Firestore | null = null;

function getServerPublicFirestore(): Firestore | null {
  if (cachedServerFirestore) return cachedServerFirestore;
  const raw = (() => {
    try {
      return fsSync.readFileSync(path.join(ROOT_DIR, 'firebase-applet-config.json'), 'utf8');
    } catch {
      return '';
    }
  })();
  if (!raw) return null;
  const cfg = JSON.parse(raw) as {
    apiKey?: string;
    authDomain?: string;
    projectId?: string;
    appId?: string;
    firestoreDatabaseId?: string;
  };
  if (!cfg.projectId || !cfg.apiKey) return null;
  const existing = getFirebaseApps().find((a) => a.name === 'ng-public-reader');
  const fbApp = existing || initializeFirebaseApp(cfg, 'ng-public-reader');
  const dbId = String(cfg.firestoreDatabaseId || '(default)').trim() || '(default)';
  cachedServerFirestore = getClientFirestore(fbApp, dbId);
  return cachedServerFirestore;
}

interface PublicPriceReviewRow {
  sku: string;
  name: string;
  category: string;
  subcategory: string;
  brand: string;
  condition: string;
  shoeSize: string;
  salePrice: number;
  discountPercent: number;
  finalPrice: number;
  priceOnConsult: boolean;
  stock: number;
  status: string;
}

let cachedPriceList: {items: PublicPriceReviewRow[]; expiresAt: number} | null = null;

async function buildPublicPriceReviewList(): Promise<PublicPriceReviewRow[]> {
  if (cachedPriceList && Date.now() < cachedPriceList.expiresAt) {
    return cachedPriceList.items;
  }

  const db = getServerPublicFirestore();
  if (!db) return [];

  const [catSnap, prodSnap] = await Promise.all([
    getFirestoreDocs(firestoreQuery(firestoreCollection(db, 'categories'), firestoreLimit(100))),
    getFirestoreDocs(firestoreQuery(firestoreCollection(db, 'products'), firestoreLimit(500))),
  ]);

  const catNames = new Map<string, string>();
  catSnap.forEach((docSnap) => {
    const c = docSnap.data() as Record<string, unknown>;
    const id = String(c.id || docSnap.id || '').trim();
    const name = String(c.name || '').trim();
    if (id && name) catNames.set(id, name);
  });

  const rows: PublicPriceReviewRow[] = [];
  prodSnap.forEach((docSnap) => {
    const p = docSnap.data() as Record<string, unknown>;
    const salePrice = Math.max(0, Number(p.salePrice || 0));
    const discountPercent = Math.min(90, Math.max(0, Number(p.discountPercent || 0)));
    const finalPrice =
      discountPercent > 0 ? Math.round(salePrice * (1 - discountPercent / 100) * 100) / 100 : salePrice;
    const catId = String(p.categoryId || '').trim();
    const condRaw = String(p.condition || '').trim();
    rows.push({
      sku: String(p.sku || '').trim(),
      name: String(p.name || 'Producto').trim(),
      category: catNames.get(catId) || catId || 'General',
      subcategory: String(p.subcategory || '').trim(),
      brand: String(p.brand || '').trim(),
      condition: condRaw === 'segunda_mano' || catId === 'cat-calzado' ? 'Segunda mano' : 'Nuevo',
      shoeSize: String(p.shoeSize || '').trim(),
      salePrice,
      discountPercent,
      finalPrice,
      priceOnConsult: Boolean(p.priceOnConsult),
      stock: Math.max(0, Number(p.stock || 0)),
      status: String(p.status || 'disponible').trim(),
    });
  });

  rows.sort((a, b) => a.category.localeCompare(b.category, 'es') || a.name.localeCompare(b.name, 'es'));
  cachedPriceList = {items: rows, expiresAt: Date.now() + 60_000};
  return rows;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const publicPricesRateLimit = createRateLimiter(30, 60_000);

app.get('/api/public-prices', publicPricesRateLimit, async (_req, res) => {
  try {
    const items = await buildPublicPriceReviewList();
    res.json({
      store: 'Nissy Glow',
      currency: 'HNL (Lempiras)',
      totalProducts: items.length,
      generatedAt: new Date().toISOString(),
      items,
    });
  } catch {
    res.status(500).json({error: 'No se pudo consultar la lista pública de precios.'});
  }
});

app.get('/precios', publicPricesRateLimit, async (_req, res) => {
  try {
    const items = await buildPublicPriceReviewList();
    const withDiscount = items.filter((i) => i.discountPercent > 0).length;
    const onConsult = items.filter((i) => i.priceOnConsult || i.salePrice <= 0).length;
    const rowsHtml = items
      .map((item, idx) => {
        const priceCell = item.priceOnConsult
          ? 'Consultar'
          : `L ${item.finalPrice.toFixed(2)}${
              item.discountPercent > 0 ? ` (Antes L ${item.salePrice.toFixed(2)}, -${item.discountPercent}%)` : ''
            }`;
        const details = [
          item.subcategory,
          item.brand,
          item.shoeSize ? `Talla ${item.shoeSize}` : '',
          item.condition === 'Segunda mano' ? 'Segunda mano' : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return `<tr>
          <td>${idx + 1}</td>
          <td><code>${escapeHtml(item.sku || '-')}</code></td>
          <td><strong>${escapeHtml(item.name)}</strong>${details ? `<br><small>${escapeHtml(details)}</small>` : ''}</td>
          <td>${escapeHtml(item.category)}</td>
          <td>${escapeHtml(priceCell)}</td>
          <td>${item.stock}</td>
          <td>${escapeHtml(item.status)}</td>
        </tr>`;
      })
      .join('\n');

    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Lista de Precios — Nissy Glow</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #FFFDFD; color: #2D2226; margin: 0; padding: 24px 16px; line-height: 1.5; }
    main { max-width: 1100px; margin: 0 auto; }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #EFE3E6; padding-bottom: 16px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 1.65rem; }
    p.meta { margin: 4px 0 0; color: #57464C; font-size: 0.9rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; }
    .btn { display: inline-block; padding: 10px 14px; border-radius: 10px; font-size: 0.85rem; font-weight: 600; text-decoration: none; cursor: pointer; border: 1px solid #E2D4D8; background: #fff; color: #2D2226; }
    .btn-primary { background: #B85A74; color: #fff; border-color: #B85A74; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #EFE3E6; border-radius: 12px; overflow: hidden; font-size: 0.9rem; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #F3E7EA; vertical-align: top; }
    th { background: #FDF6F8; font-weight: 600; color: #57464C; }
    small { color: #6E5A61; }
    code { font-family: ui-monospace, monospace; font-size: 0.82rem; color: #7D3A4F; }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Lista Pública de Precios — Nissy Glow</h1>
        <p class="meta">Total: ${items.length} productos · Con descuento: ${withDiscount} · Precio a consultar / L 0: ${onConsult} · Moneda: Lempiras (HNL)</p>
      </div>
      <div class="actions">
        <button type="button" class="btn btn-primary" id="copyListBtn">Copiar lista para Chat</button>
        <a class="btn" href="/?vista=catalogo">Ver catálogo visual</a>
        <a class="btn" href="/api/public-prices">Ver en JSON</a>
      </div>
    </header>
    ${
      items.length === 0
        ? '<p>No se encontraron productos públicos en este momento.</p>'
        : `<table id="priceTable">
      <thead>
        <tr>
          <th>#</th>
          <th>SKU</th>
          <th>Producto</th>
          <th>Categoría</th>
          <th>Precio (HNL)</th>
          <th>Stock</th>
          <th>Estado</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>`
    }
  </main>
  <script>
    (function () {
      var btn = document.getElementById('copyListBtn');
      var table = document.getElementById('priceTable');
      if (!btn || !table) return;
      function fallbackCopy(text) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        return ok;
      }
      function markCopied() {
        btn.textContent = '¡Lista copiada!';
        setTimeout(function () { btn.textContent = 'Copiar lista para Chat'; }, 2500);
      }
      btn.addEventListener('click', function () {
        var lines = ['Lista de Precios - Nissy Glow (HNL):'];
        var rows = table.querySelectorAll('tbody tr');
        rows.forEach(function (tr) {
          var cells = tr.querySelectorAll('td');
          if (cells.length >= 7) {
            var num = cells[0].innerText.trim();
            var sku = cells[1].innerText.trim();
            var prod = cells[2].innerText.replace(/\\s+/g, ' ').trim();
            var cat = cells[3].innerText.trim();
            var price = cells[4].innerText.trim();
            var stock = cells[5].innerText.trim();
            lines.push(num + '. [' + sku + '] ' + prod + ' | ' + cat + ' | ' + price + ' | Stock: ' + stock);
          }
        });
        var text = lines.join('\\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(markCopied).catch(function () {
            if (fallbackCopy(text)) markCopied();
          });
        } else if (fallbackCopy(text)) {
          markCopied();
        }
      });
    })();
  </script>
</body>
</html>`;

    res.setHeader('Cache-Control', 'no-cache');
    res.type('text/html; charset=utf-8').send(html);
  } catch {
    res.status(500).type('text/plain; charset=utf-8').send('No se pudo cargar la lista de precios.');
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    // Serve a clean HMR-free client shim so Cloud Run / proxy disconnects or mobile
    // backgrounding never trigger Vite WebSocket ping loops or location.reload().
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
  }
  sheetsMap.delete(id);
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay {}
`);
    });

    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use('/src/assets', express.static(path.join(distDir, 'src', 'assets')));
    app.get('*', (req, res) => {
      const reqPath = req.path || '';
      if (
        reqPath.startsWith('/assets/') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/uploads/') ||
        reqPath.startsWith('/splash/') ||
        /\.(?:js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json|webmanifest)$/i.test(
          reqPath
        )
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nissy Glow server running at http://localhost:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection in Nissy Glow server:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in Nissy Glow server:', err);
});

startServer();
