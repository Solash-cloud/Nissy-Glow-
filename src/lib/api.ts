import type {OrderStatus, ResolvedSeason} from '../types';

export function formatLempiras(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `L ${safe.toLocaleString('es-HN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getDiscountedPrice(salePrice: number, discountPercent: number): number {
  if (!discountPercent || discountPercent <= 0) return salePrice;
  return Math.round(salePrice * (1 - discountPercent / 100) * 100) / 100;
}

export function buildWhatsAppLink(phone?: string | null, message?: string): string {
  const digits = (phone || '').replace(/[^\d]/g, '');
  if (digits.length < 8) return '';
  const normalized = digits.length === 8 ? `504${digits}` : digits;
  if (!message) return `https://wa.me/${normalized}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function isLowStockProduct(product: {
  stock: number;
  minStockAlert: number;
  status?: string;
  categoryId?: string;
  condition?: string;
}): boolean {
  if (product.stock <= 0 || product.status === 'agotado') return false;
  if (product.minStockAlert <= 0) return false;
  const isUniquePiece =
    product.condition === 'segunda_mano' || product.categoryId === 'cat-calzado';
  if (isUniquePiece && product.stock === 1 && product.minStockAlert <= 1) {
    return false;
  }
  return product.stock <= product.minStockAlert;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pedido_recibido: 'Pedido recibido',
  pendiente_pago: 'Pendiente de pago',
  pago_confirmado: 'Pago confirmado',
  preparando_pedido: 'Preparando pedido',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  pedido_recibido: 'bg-[#FDF3F5] text-[#8E3F57] border-[#F0CCD7]',
  pendiente_pago: 'bg-[#FEF7EC] text-[#9A6324] border-[#F3DCB8]',
  pago_confirmado: 'bg-[#EEF7F2] text-[#266B48] border-[#C5E3D2]',
  preparando_pedido: 'bg-[#F4F2FA] text-[#5B4591] border-[#DBD4F0]',
  enviado: 'bg-[#EEF5FC] text-[#285E8E] border-[#C6DDF2]',
  entregado: 'bg-[#ECF6F0] text-[#1D5E3C] border-[#BBE0CA]',
  cancelado: 'bg-[#FDF0F0] text-[#993333] border-[#F2CACA]',
};

export const LEGACY_MASCOT_IMAGE_URL = '/src/assets/images/chibi_nissy_mascot_1795020627566.jpg';
export const MASCOT_IMAGE_URL = '/src/assets/images/nissy_chibi_clasico_1795358607952.jpg';
export const MASCOT_NAVIDAD_IMAGE_URL = '/src/assets/images/nissy_chibi_navidad_1795358608753.jpg';
export const HERO_FALLBACK_IMAGE = '/src/assets/images/hero_nissy_glow_1795020627652.jpg';

export const SEASONAL_MASCOT_IMAGES: Record<ResolvedSeason, string> = {
  clasico: MASCOT_IMAGE_URL,
  navidad: MASCOT_NAVIDAD_IMAGE_URL,
  san_valentin: '/src/assets/images/nissy_chibi_valentin_1795652301334.jpg',
  padre: '/src/assets/images/nissy_chibi_padre_1795652302112.jpg',
  primavera: '/src/assets/images/nissy_chibi_primavera_1795652303489.jpg',
  aniversario: '/src/assets/images/nissy_chibi_aniversario_1795652304756.jpg',
  madres: '/src/assets/images/nissy_chibi_madres_1795652305233.jpg',
  verano: '/src/assets/images/nissy_chibi_verano_1795652306300.jpg',
  novia: '/src/assets/images/nissy_chibi_novia_1795652306510.jpg',
  nino: '/src/assets/images/nissy_chibi_nino_1795652308540.jpg',
  maestro: '/src/assets/images/nissy_chibi_maestro_1795652308727.jpg',
  novio: '/src/assets/images/nissy_chibi_novio_1795652309775.jpg',
  otono: '/src/assets/images/nissy_chibi_otono_1795652309765.jpg',
};

const BUILTIN_MASCOT_SET = new Set<string>([
  LEGACY_MASCOT_IMAGE_URL,
  ...Object.values(SEASONAL_MASCOT_IMAGES),
]);

export function resolveSeasonalMascotUrl(
  configuredUrl?: string | null,
  season?: ResolvedSeason
): string {
  const trimmed = (configuredUrl || '').trim();
  const isBuiltinDefault = !trimmed || BUILTIN_MASCOT_SET.has(trimmed);

  if (!isBuiltinDefault) {
    return trimmed;
  }
  return SEASONAL_MASCOT_IMAGES[season || 'clasico'] || MASCOT_IMAGE_URL;
}
