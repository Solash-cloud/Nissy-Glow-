import React from 'react';
import {Bell, BellRing, Check, MessageCircle, Package, Sparkles, Tag, X} from 'lucide-react';
import type {Inquiry, Order, PublicProduct, UserProfile} from '../types';
import {formatLempiras, getDiscountedPrice, MASCOT_IMAGE_URL, ORDER_STATUS_LABELS} from '../lib/api';
import {SmartImage} from './SmartImage';

export type NotificationFrequency = 'suave' | 'solo_pedidos' | 'activa';

export interface ChibiNotificationItem {
  id: string;
  kind: 'product' | 'offer' | 'order' | 'admin_order' | 'admin_inquiry';
  headline: string;
  body: string;
  ctaLabel: string;
  imageUrl?: string;
  product?: PublicProduct;
  orderId?: string;
  createdAt: string;
  read: boolean;
}

export function buildRealChibiNotifications(params: {
  products: PublicProduct[];
  orders: Order[];
  adminOrders?: Order[];
  adminInquiries?: Inquiry[];
  user: UserProfile | null;
  mascotUrl: string;
  previousOrderStatuses: Record<string, string>;
}): {items: ChibiNotificationItem[]; nextOrderStatuses: Record<string, string>} {
  const {
    products,
    orders,
    adminOrders = [],
    adminInquiries = [],
    user,
    previousOrderStatuses,
  } = params;
  const userName = user?.nickname?.trim() || user?.name?.split(' ')[0] || 'amiga';
  const nowIso = new Date().toISOString();
  const items: ChibiNotificationItem[] = [];
  const nextOrderStatuses: Record<string, string> = {...previousOrderStatuses};

  // 0a. Staff alert for private bank-account requests (sent before customer completes checkout)
  const pendingAccountInqs = adminInquiries.filter(
    (inq) => inq.status === 'pendiente' && inq.subject.includes('[Solicita cuenta]')
  );
  if (pendingAccountInqs.length > 0) {
    const focus = pendingAccountInqs[0];
    items.push({
      id: `notif-admin-acc-${focus.id}-${pendingAccountInqs.length}`,
      kind: 'admin_inquiry',
      headline:
        pendingAccountInqs.length === 1
          ? `¡${focus.name} pide tu número de cuenta!`
          : `¡${pendingAccountInqs.length} clientas piden número de cuenta!`,
      body: `${focus.subject.replace('[Solicita cuenta]', '').trim() || 'Transferencia'} · Toca para ver todos los detalles del pedido y enviarle la cuenta por WhatsApp.`,
      ctaLabel: 'Ver solicitud y enviar cuenta',
      createdAt: focus.createdAt || nowIso,
      read: false,
    });
  }

  // 0b. Staff alert for incoming online orders waiting for review
  const adminPending = adminOrders.filter(
    (o) => (o.status === 'pendiente_pago' || o.status === 'pedido_recibido') && !o.paymentVerified
  );
  if (adminPending.length > 0) {
    const awaitingAccount = adminPending.filter(
      (o) =>
        o.status === 'pendiente_pago' &&
        o.paymentRequiresProof &&
        !o.paymentProofUrl &&
        !o.transferReference
    );
    const focus = awaitingAccount[0] || adminPending[0];
    items.push({
      id: `notif-admin-pending-${focus.id}-${adminPending.length}`,
      kind: 'admin_order',
      headline:
        awaitingAccount.length > 0
          ? `¡Pedido nuevo! ${awaitingAccount.length} esperando número de cuenta`
          : `Tienes ${adminPending.length} pedido(s) online por atender`,
      body: `${focus.customerName} (${focus.referenceCode}) · ${formatLempiras(focus.total)}. Toca para abrir Pedidos Online y revisarlo.`,
      ctaLabel: 'Ir a Pedidos Online',
      orderId: focus.id,
      createdAt: focus.createdAt || nowIso,
      read: false,
    });
  }

  // 1. Real order status updates
  for (const order of orders) {
    const prev = previousOrderStatuses[order.id];
    nextOrderStatuses[order.id] = order.status;
    if (prev && prev !== order.status) {
      items.push({
        id: `notif-ord-${order.id}-${order.status}`,
        kind: 'order',
        headline: `¡Mira ${userName}! Tu pedido ${order.referenceCode} cambió de estado`,
        body: `Estado actual: ${ORDER_STATUS_LABELS[order.status]}. Toca aquí para ver el avance completo.`,
        ctaLabel: 'Ver mi pedido',
        orderId: order.id,
        createdAt: nowIso,
        read: false,
      });
    } else if (order.status === 'enviado' && !prev) {
      items.push({
        id: `notif-ord-ship-${order.id}`,
        kind: 'order',
        headline: `¡Buenas noticias, ${userName}! Tu pedido va en camino`,
        body: `Tu orden ${order.referenceCode} ya fue enviada (${order.deliveryZoneName}).`,
        ctaLabel: 'Seguir pedido',
        orderId: order.id,
        createdAt: order.updatedAt || nowIso,
        read: false,
      });
    }
  }

  // 2. Real storefront product recommendations (preferred categories, offers, or featured/popular)
  const available = products.filter((p) => p.status === 'disponible' && p.stock > 0);
  if (available.length > 0) {
    const favCatKeywords = (user?.preferredCategories || []).map((c) => c.toLowerCase());

    const offerPick = available
      .filter((p) => p.discountPercent > 0)
      .sort((a, b) => b.discountPercent - a.discountPercent)[0];

    if (offerPick) {
      const discounted = getDiscountedPrice(offerPick.salePrice, offerPick.discountPercent);
      items.push({
        id: `notif-offer-${offerPick.id}`,
        kind: 'offer',
        headline: `Mira ${userName}, esto te interesará hoy`,
        body: `${offerPick.name} tiene ${offerPick.discountPercent}% de descuento (${formatLempiras(discounted)}).`,
        ctaLabel: 'Ver oferta',
        imageUrl: offerPick.images[0],
        product: offerPick,
        createdAt: nowIso,
        read: false,
      });
    }

    const featuredPick =
      available.find((p) => {
        if (!p.isFeatured) return false;
        if (favCatKeywords.length === 0) return true;
        return favCatKeywords.some(
          (kw) => p.name.toLowerCase().includes(kw) || p.subcategory.toLowerCase().includes(kw)
        );
      }) ||
      available.find((p) => p.isFeatured && p.images.length > 0) ||
      available.find((p) => p.images.length > 0) ||
      available[0];

    if (featuredPick && featuredPick.id !== offerPick?.id) {
      const priceText =
        featuredPick.priceOnConsult || featuredPick.salePrice <= 0
          ? 'Precio por consulta'
          : formatLempiras(getDiscountedPrice(featuredPick.salePrice, featuredPick.discountPercent));
      items.push({
        id: `notif-prod-${featuredPick.id}`,
        kind: 'product',
        headline: `Mira ${userName}, lo más buscado en Nissy Glow`,
        body: `${featuredPick.name} (${featuredPick.sku}) · ${priceText}. ¡Quedan ${featuredPick.stock} disponibles!`,
        ctaLabel: 'Ver producto',
        imageUrl: featuredPick.images[0],
        product: featuredPick,
        createdAt: nowIso,
        read: false,
      });
    }
  }

  return {items, nextOrderStatuses};
}

export async function triggerSystemNotification(
  item: ChibiNotificationItem,
  mascotUrl = MASCOT_IMAGE_URL
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const icon = mascotUrl.startsWith('/') ? mascotUrl : '/pwa-192x192.png';
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(item.headline, {
          body: item.body,
          icon,
          badge: '/pwa-192x192.png',
          tag: item.id,
        });
        return true;
      }
    }
    new Notification(item.headline, {
      body: item.body,
      icon,
      tag: item.id,
    });
    return true;
  } catch {
    return false;
  }
}

interface ChibiNotificationToastProps {
  notification: ChibiNotificationItem | null;
  mascotUrl?: string;
  onDismiss: () => void;
  onAction: (item: ChibiNotificationItem) => void;
}

export const ChibiNotificationToast: React.FC<ChibiNotificationToastProps> = ({
  notification,
  mascotUrl = MASCOT_IMAGE_URL,
  onDismiss,
  onAction,
}) => {
  if (!notification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 right-3 left-3 sm:left-auto sm:right-5 z-[60] sm:w-[370px] rounded-2xl border-2 border-[#E5C69A] bg-gradient-to-br from-[#FFF9FB] via-[#FFFDFD] to-[#FDF2F6] p-3.5 shadow-xl transition-all"
    >
      <div className="flex items-start gap-3">
        {/* Chibi Avatar */}
        <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#D4AF7A] bg-white shrink-0 shadow-xs">
          <SmartImage
            src={mascotUrl}
            alt="Nissy Chibi"
            className="w-full h-full object-contain"
            fallback={<Sparkles className="w-6 h-6 text-[#B85A74] m-auto" />}
          />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#B85A74]">
              <Sparkles className="w-3 h-3 text-[#C59B5F]" />
              <span>Nissy te avisa</span>
            </span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar notificación"
              className="p-1 rounded-md text-[#8C757D] hover:bg-[#FDF0F4] hover:text-[#2D2226] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="mt-0.5 text-xs sm:text-sm font-semibold text-[#2D2226] leading-snug">
            {notification.headline}
          </p>
          <p className="mt-1 text-xs text-[#57464C] leading-relaxed">
            {notification.body}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            {notification.imageUrl && (
              <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#EFE3E6] bg-white shrink-0">
                <SmartImage
                  src={notification.imageUrl}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => onAction(notification)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              {notification.kind === 'order' || notification.kind === 'admin_order' ? (
                <Package className="w-3.5 h-3.5" />
              ) : notification.kind === 'admin_inquiry' ? (
                <MessageCircle className="w-3.5 h-3.5" />
              ) : notification.kind === 'offer' ? (
                <Tag className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{notification.ctaLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface NotificationCenterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: ChibiNotificationItem[];
  mascotUrl?: string;
  permissionStatus: NotificationPermission | 'unsupported';
  notificationsEnabled: boolean;
  frequency?: NotificationFrequency;
  onChangeFrequency?: (freq: NotificationFrequency) => void;
  onEnableNotifications: () => Promise<void>;
  onDisableNotifications: () => void;
  onPreviewChibiNotification: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (item: ChibiNotificationItem) => void;
}

export const NotificationCenterDrawer: React.FC<NotificationCenterDrawerProps> = ({
  isOpen,
  onClose,
  notifications,
  mascotUrl = MASCOT_IMAGE_URL,
  permissionStatus,
  notificationsEnabled,
  frequency = 'suave',
  onChangeFrequency,
  onEnableNotifications,
  onDisableNotifications,
  onPreviewChibiNotification,
  onMarkAllRead,
  onSelectNotification,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Centro de notificaciones Nissy Glow"
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="w-full max-w-md h-full bg-[#FFFDFD] border-l border-[#EFE3E6] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#EFE3E6] bg-[#FDF7F9] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full overflow-hidden border border-[#D4AF7A] bg-white shrink-0">
              <SmartImage
                src={mascotUrl}
                alt="Nissy"
                className="w-full h-full object-cover"
                fallback={<Bell className="w-5 h-5 text-[#B85A74]" />}
              />
            </div>
            <div>
              <h2 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Avisos de Nissy
              </h2>
              <p className="text-[11px] text-[#6E5A61]">
                Recomendaciones, ofertas y estado de tus pedidos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar notificaciones"
            className="p-2 rounded-lg text-[#6E5A61] hover:bg-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Permission & Preferences Card */}
        <div className="p-4 border-b border-[#F3E7EA] bg-white space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#2D2226] flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-[#B85A74]" />
                <span>Notificaciones de la app</span>
              </div>
              <p className="text-[11px] text-[#6E5A61] mt-0.5">
                {permissionStatus === 'unsupported'
                  ? 'En este navegador verás las tarjetas chibi dentro de la tienda.'
                  : permissionStatus === 'denied'
                  ? 'Permiso bloqueado en tu navegador. Actívalo en configuración del sitio o usa las tarjetas en pantalla.'
                  : notificationsEnabled
                  ? 'Activadas: Nissy te avisará ofertas, novedades y cambios de tus pedidos.'
                  : 'Actívalas para recibir avisos con Nissy cuando haya novedades.'}
              </p>
            </div>
            {notificationsEnabled ? (
              <button
                type="button"
                onClick={onDisableNotifications}
                className="rounded-lg border border-[#E2D4D8] px-3 py-1.5 text-xs font-semibold text-[#57464C] hover:border-[#993333] hover:text-[#993333] shrink-0 cursor-pointer"
              >
                Pausar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onEnableNotifications()}
                className="rounded-lg bg-[#B85A74] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] shrink-0 cursor-pointer"
              >
                Activar
              </button>
            )}
          </div>

          {onChangeFrequency && (
            <div className="rounded-xl border border-[#F3E7EA] bg-[#FFF9FB] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#2D2226]">
                  Frecuencia de avisos automáticos
                </span>
                <span className="text-[#8C757D]">Sin abrumar</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {id: 'suave', label: 'Suave (1/día)'},
                    {id: 'solo_pedidos', label: 'Solo pedidos'},
                    {id: 'activa', label: 'Activa (6h)'},
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeFrequency(opt.id)}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      frequency === opt.id
                        ? 'bg-[#B85A74] text-white'
                        : 'bg-white border border-[#EFE3E6] text-[#57464C] hover:border-[#D4AF7A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onPreviewChibiNotification}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-[#FFF9FA] px-3 py-1.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF0F4] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C59B5F]" />
              <span>Probar aviso con Nissy</span>
            </button>
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#6E5A61] hover:text-[#2D2226] cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Marcar leídas</span>
              </button>
            )}
          </div>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-[#EFE3E6] bg-white p-8 text-center space-y-2">
              <Bell className="w-8 h-8 text-[#D8BCC5] mx-auto" />
              <p className="text-sm text-[#6E5A61]">
                No tienes avisos pendientes por ahora.
              </p>
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNotification(item)}
                className={`w-full text-left rounded-2xl border p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                  item.read
                    ? 'border-[#EFE3E6] bg-white hover:border-[#D4AF7A]'
                    : 'border-[#E5C69A] bg-[#FFF8FA] hover:border-[#B85A74]'
                }`}
              >
                <div className="w-11 h-11 rounded-xl overflow-hidden border border-[#EFE3E6] bg-[#FDF7F9] shrink-0 flex items-center justify-center">
                  {item.imageUrl ? (
                    <SmartImage
                      src={item.imageUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <SmartImage
                      src={mascotUrl}
                      alt="Nissy"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {!item.read && (
                      <span className="w-2 h-2 rounded-full bg-[#B85A74] shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#2D2226] truncate">
                      {item.headline}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#57464C] leading-relaxed">
                    {item.body}
                  </p>
                  <span className="mt-1.5 inline-block text-[11px] font-semibold text-[#B85A74]">
                    {item.ctaLabel} →
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
