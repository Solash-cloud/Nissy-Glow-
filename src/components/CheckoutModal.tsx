import React, {useEffect, useRef, useState} from 'react';
import {AlertTriangle, CheckCircle2, Loader2, LogIn, MessageCircle, Package, Sparkles, Upload, X} from 'lucide-react';
import type {
  CartItem,
  Order,
  PaymentMethod,
  PublicProduct,
  QuantityPromo,
  ResolvedSeason,
  ShippingZone,
  UserProfile,
} from '../types';
import {buildWhatsAppLink, formatLempiras, getDiscountedPrice, resolveSeasonalMascotUrl, ORDER_STATUS_LABELS} from '../lib/api';
import {
  calculateCartQuote,
  createCustomerOrder,
  type PaymentProofCheckResult,
  signInWithGooglePopup,
  submitCustomerInquiry,
  uploadAndPreparePaymentProof,
  verifyPaymentProofAmount,
} from '../lib/storeService';
import {MascotGuide} from './MascotGuide';
import {SmartImage} from './SmartImage';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  products: PublicProduct[];
  quantityPromos: QuantityPromo[];
  freeShippingThreshold: number;
  user: UserProfile | null;
  paymentMethods: PaymentMethod[];
  shippingZones: ShippingZone[];
  selectedZoneId: string;
  couponCode: string;
  onOrderCreated: (order: Order) => void;
  onViewOrders?: () => void;
  season?: ResolvedSeason;
  mascotUrl?: string;
  storeWhatsapp?: string;
  storeName?: string;
}

const CHECKOUT_DRAFT_KEY = 'nissy_glow_checkout_draft_v1';

interface CheckoutDraft {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  zoneId?: string;
  deliveryAddress?: string;
  deliveryReference?: string;
  paymentMethodId?: string;
  paymentProofUrl?: string;
  transferReference?: string;
  notes?: string;
  accountRequested?: boolean;
  accountInquiryId?: string;
}

function readCheckoutDraft(): CheckoutDraft | null {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CheckoutDraft) : null;
  } catch {
    return null;
  }
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  items,
  products,
  quantityPromos,
  freeShippingThreshold,
  user,
  paymentMethods,
  shippingZones,
  selectedZoneId,
  couponCode,
  onOrderCreated,
  onViewOrders,
  season = 'clasico',
  mascotUrl,
  storeWhatsapp,
  storeName = 'Nissy Glow',
}) => {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [zoneId, setZoneId] = useState(selectedZoneId || shippingZones[0]?.id || '');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryReference, setDeliveryReference] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0]?.id || '');
  const [paymentProofUrl, setPaymentProofUrl] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [notes, setNotes] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [verifyingProof, setVerifyingProof] = useState(false);
  const [proofCheck, setProofCheck] = useState<PaymentProofCheckResult | null>(null);
  const [requestingAccount, setRequestingAccount] = useState(false);
  const [accountRequested, setAccountRequested] = useState(false);
  const [accountInquiryId, setAccountInquiryId] = useState('');
  const [accountRequestError, setAccountRequestError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [quote, setQuote] = useState<{
    subtotal: number;
    discountTotal: number;
    quantityDiscountTotal: number;
    couponDiscountTotal: number;
    shippingCost: number;
    total: number;
  } | null>(null);
  const wasOpenRef = useRef(false);

  // Only restore checkout state when the modal transitions from closed -> open
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const draft = readCheckoutDraft();
    const defaultAddr = user?.addresses.find((a) => a.isDefault) || user?.addresses[0];
    const userAddr = defaultAddr
      ? `${defaultAddr.city ? defaultAddr.city + ', ' : ''}${defaultAddr.addressLine}`
      : '';

    setCompletedOrder(null);
    setError('');
    setPaymentProofUrl(draft?.paymentProofUrl || '');
    setTransferReference(draft?.transferReference || '');
    setProofCheck(null);
    setVerifyingProof(false);
    setAccountRequested(Boolean(draft?.accountRequested && draft?.accountInquiryId));
    setAccountInquiryId(draft?.accountInquiryId || '');
    setAccountRequestError('');
    setNotes(draft?.notes || '');
    setCustomerName(draft?.customerName || user?.name || '');
    setCustomerEmail(draft?.customerEmail || user?.email || '');
    setCustomerPhone(draft?.customerPhone || user?.phone || '');
    setDeliveryAddress(draft?.deliveryAddress || userAddr);
    setDeliveryReference(draft?.deliveryReference || defaultAddr?.reference || '');
    if (draft?.zoneId) setZoneId(draft.zoneId);
    else if (selectedZoneId) setZoneId(selectedZoneId);
    else if (shippingZones[0]?.id) setZoneId(shippingZones[0].id);
    if (draft?.paymentMethodId) setPaymentMethodId(draft.paymentMethodId);
    else if (paymentMethods[0]?.id && !paymentMethodId) setPaymentMethodId(paymentMethods[0].id);
  }, [isOpen, user, selectedZoneId, shippingZones, paymentMethods, paymentMethodId]);

  useEffect(() => {
    if (!isOpen || !wasOpenRef.current || completedOrder) return;
    const timer = window.setTimeout(() => {
      try {
        const safeProofUrl =
          paymentProofUrl &&
          (paymentProofUrl.startsWith('ngproof://') || paymentProofUrl.length <= 280_000)
            ? paymentProofUrl
            : '';
        const draft: CheckoutDraft = {
          customerName,
          customerEmail,
          customerPhone,
          zoneId,
          deliveryAddress,
          deliveryReference,
          paymentMethodId,
          paymentProofUrl: safeProofUrl,
          transferReference,
          notes,
          accountRequested,
          accountInquiryId,
        };
        localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
      } catch {
        // ignore storage quota errors
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    completedOrder,
    customerName,
    customerEmail,
    customerPhone,
    zoneId,
    deliveryAddress,
    deliveryReference,
    paymentMethodId,
    paymentProofUrl,
    transferReference,
    notes,
    accountRequested,
    accountInquiryId,
  ]);

  // If user signs in inside the modal before submitting, prefill empty fields without wiping completedOrder
  useEffect(() => {
    if (!isOpen || completedOrder) return;
    if (user) {
      setCustomerName((prev) => prev || user.name || '');
      setCustomerEmail((prev) => prev || user.email || '');
      setCustomerPhone((prev) => prev || user.phone || '');
      const defaultAddr = user.addresses.find((a) => a.isDefault) || user.addresses[0];
      if (defaultAddr) {
        setDeliveryAddress(
          (prev) => prev || `${defaultAddr.city ? defaultAddr.city + ', ' : ''}${defaultAddr.addressLine}`
        );
        setDeliveryReference((prev) => prev || defaultAddr.reference || '');
      }
    }
    if (!zoneId && (selectedZoneId || shippingZones[0]?.id)) {
      setZoneId(selectedZoneId || shippingZones[0].id);
    }
    if (!paymentMethodId && paymentMethods[0]?.id) {
      setPaymentMethodId(paymentMethods[0].id);
    }
  }, [isOpen, completedOrder, user, selectedZoneId, shippingZones, paymentMethods, zoneId, paymentMethodId]);

  useEffect(() => {
    if (!isOpen || completedOrder || items.length === 0 || !zoneId) return;
    calculateCartQuote({
      items: items.map((i) => ({productId: i.product.id, quantity: i.quantity})),
      couponCode,
      shippingZoneId: zoneId,
      products,
      shippingZones,
      quantityPromos,
      freeShippingThreshold,
      resolvedSeason: season,
    })
      .then(setQuote)
      .catch(() => {});
  }, [isOpen, completedOrder, items, zoneId, couponCode, products, shippingZones, quantityPromos, freeShippingThreshold, season]);

  if (!isOpen) return null;

  const selectedZone = shippingZones.find((z) => z.id === zoneId);
  const selectedPayment = paymentMethods.find((p) => p.id === paymentMethodId);
  const effectiveMascotUrl = mascotUrl || resolveSeasonalMascotUrl(undefined, season);
  const cleanAiCustomerMessage = `Hola ${storeName} 🌸 Quisiera pedir el número de cuenta para realizar mi pago por transferencia 💕`;
  const privateAdminLink =
    accountInquiryId && typeof window !== 'undefined'
      ? `${window.location.origin}/?solicitud=${encodeURIComponent(accountInquiryId)}`
      : '';
  const waPayloadMessage = privateAdminLink
    ? `${cleanAiCustomerMessage}\nVer solicitud (solo tienda): ${privateAdminLink}`
    : cleanAiCustomerMessage;
  const preOrderWaUrl = selectedPayment?.requiresProof
    ? buildWhatsAppLink(storeWhatsapp, waPayloadMessage)
    : '';

  const buildPrivateOrderInquiryMessage = (): string => {
    const itemLines = items
      .map((i) => {
        const unit = getDiscountedPrice(i.product.salePrice, i.product.discountPercent);
        return `• ${i.quantity}x ${i.product.name} (${formatLempiras(unit * i.quantity)})`;
      })
      .join('\n');
    const totalLabel = quote ? formatLempiras(quote.total) : 'Por calcular';
    const parts = [
      `Solicitud de número de cuenta (${selectedPayment?.name || 'Transferencia'})`,
      `Cliente: ${(customerName || user?.name || 'Sin especificar').trim()}`,
      `Teléfono: ${(customerPhone || user?.phone || 'Sin especificar').trim()}`,
      `Correo: ${(customerEmail || user?.email || 'Sin especificar').trim()}`,
      `Zona de entrega: ${selectedZone?.name || 'Sin especificar'}`,
      deliveryAddress.trim() ? `Dirección: ${deliveryAddress.trim()}` : '',
      deliveryReference.trim() ? `Referencia dirección: ${deliveryReference.trim()}` : '',
      `Productos:\n${itemLines}`,
      `TOTAL EXACTO A PAGAR: ${totalLabel}`,
    ].filter(Boolean);
    return parts.join('\n').slice(0, 1950);
  };

  const handleRequestBankAccount = async () => {
    if (!selectedPayment) return;
    setAccountRequestError('');
    if (!user) {
      setAccountRequestError(
        'Primero inicia sesión con Google arriba para que Nissy pueda enviar tu solicitud en privado.'
      );
      return;
    }
    const cleanPhone = (customerPhone || user.phone || '').trim();
    const cleanName = (customerName || user.name || '').trim();
    const cleanEmail = (customerEmail || user.email || '').trim();
    if (cleanName.length < 2 || !cleanEmail) {
      setAccountRequestError('Completa tu nombre y correo arriba antes de pedir la cuenta.');
      return;
    }
    setRequestingAccount(true);
    try {
      if (!accountRequested) {
        const totalLabel = quote ? formatLempiras(quote.total) : '';
        const newInquiryId = await submitCustomerInquiry({
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          subject: `[Solicita cuenta] ${selectedPayment.name}${totalLabel ? ` · ${totalLabel}` : ''}`,
          message: buildPrivateOrderInquiryMessage(),
        });
        setAccountInquiryId(newInquiryId);
        setAccountRequested(true);
      }
    } catch (err) {
      setAccountRequestError(
        err instanceof Error ? err.message : 'No se pudo enviar la solicitud a la tienda.'
      );
    } finally {
      setRequestingAccount(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setError('');
    try {
      await signInWithGooglePopup(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingProof(true);
    setProofCheck(null);
    setError('');
    try {
      const {url, dataUrl} = await uploadAndPreparePaymentProof(file);
      setPaymentProofUrl(url);
      setUploadingProof(false);

      const expectedTotal = quote?.total || 0;
      if (expectedTotal > 0 && dataUrl) {
        setVerifyingProof(true);
        try {
          const check = await verifyPaymentProofAmount({
            imageDataUrl: dataUrl,
            expectedTotal,
          });
          if (check) {
            setProofCheck(check);
            if (check.referenceNumber && !transferReference.trim()) {
              setTransferReference(check.referenceNumber);
            }
          }
        } finally {
          setVerifyingProof(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el comprobante.');
      setUploadingProof(false);
      setVerifyingProof(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Inicia sesión con tu cuenta Google primero para guardar y proteger tu pedido.');
      return;
    }
    if (!selectedPayment) {
      setError('Selecciona un método de pago.');
      return;
    }
    if (selectedPayment.requiresProof && !paymentProofUrl && !transferReference.trim()) {
      setError(
        'Primero pide el número de cuenta con Nissy, realiza la transferencia y adjunta la captura o número de referencia para confirmar tu pedido.'
      );
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (submitting || completedOrder) return;
      const proofNoteTag = (() => {
        if (!selectedPayment.requiresProof) return '';
        if (proofCheck?.matchesExactTotal) {
          const amt = formatLempiras(proofCheck.detectedAmount ?? (quote?.total || 0));
          const extra = [proofCheck.bankOrApp, proofCheck.referenceNumber ? `Ref ${proofCheck.referenceNumber}` : '']
            .filter(Boolean)
            .join(' · ');
          return `[Captura IA: Total exacto verificado ${amt}${extra ? ` (${extra})` : ''}]`;
        }
        if (proofCheck && proofCheck.detectedAmount !== null && quote) {
          return `[Captura IA: Monto detectado ${formatLempiras(proofCheck.detectedAmount)} vs Total ${formatLempiras(quote.total)}]`;
        }
        if (proofCheck && !proofCheck.isPaymentReceipt) {
          return '[Captura IA: Imagen requiere revisión manual]';
        }
        if (paymentProofUrl) {
          return '[Captura adjunta pendiente de revisión manual]';
        }
        return '';
      })();

      const combinedNotes = [notes.trim(), proofNoteTag]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1000);

      const order = await createCustomerOrder({
        customerName,
        customerEmail,
        customerPhone,
        shippingZoneId: zoneId,
        deliveryAddress,
        deliveryReference,
        paymentMethod: selectedPayment,
        paymentProofUrl,
        transferReference,
        couponCode,
        notes: combinedNotes,
        items: items.map((i) => ({productId: i.product.id, quantity: i.quantity})),
        products,
        shippingZones,
        quantityPromos,
        freeShippingThreshold,
        resolvedSeason: season,
      });
      setCompletedOrder(order);
      setPaymentProofUrl('');
      setTransferReference('');
      setProofCheck(null);
      setAccountRequested(false);
      setAccountInquiryId('');
      setNotes('');
      try {
        localStorage.removeItem(CHECKOUT_DRAFT_KEY);
      } catch {
        // ignore
      }
      onOrderCreated(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Finalizar compra"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-3xl rounded-2xl bg-[#FFFDFD] border border-[#EFE3E6] shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-[#EFE3E6] px-6 py-4">
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            {completedOrder ? '¡Pedido Registrado con Éxito!' : 'Finalizar Compra'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {completedOrder ? (
            <div className="space-y-6">
              <div className="flex flex-col items-center text-center py-2">
                <div className="w-14 h-14 rounded-full bg-[#E9F7EF] border border-[#C5E3D2] flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-[#266B48]" />
                </div>
                <h3 className="mt-3 font-editorial text-3xl font-semibold text-[#2D2226]">
                  ¡Tu pedido se realizó con éxito!
                </h3>
                <p className="mt-1 text-sm text-[#57464C]">
                  Tu compra ya quedó guardada. Tu número de referencia único es:
                </p>
                <div className="mt-2 rounded-xl border border-[#D4AF7A]/70 bg-[#FDF7F9] px-5 py-2.5 font-mono text-lg font-semibold text-[#B85A74]">
                  {completedOrder.referenceCode}
                </div>
              </div>

              <MascotGuide
                src={mascotUrl || resolveSeasonalMascotUrl(undefined, season)}
                title="Estado actual de tu pedido"
                message={
                  completedOrder.paymentRequiresProof
                    ? `Tu pedido está en "${ORDER_STATUS_LABELS[completedOrder.status]}". Nuestra administradora verificará tu comprobante antes de marcar el pago como confirmado y preparar el envío.`
                    : `Tu pedido fue recibido con método "${completedOrder.paymentMethodName}". Te notificaremos en cuanto comencemos a prepararlo.`
                }
                size="sm"
              />

              <div className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E5A61]">Estado:</span>
                  <span className="font-semibold text-[#266B48]">
                    {ORDER_STATUS_LABELS[completedOrder.status]}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E5A61]">Destinatario:</span>
                  <span className="font-medium text-[#2D2226] text-right">{completedOrder.customerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E5A61]">Entrega:</span>
                  <span className="font-medium text-[#2D2226] text-right">{completedOrder.deliveryZoneName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6E5A61]">Método de pago:</span>
                  <span className="font-medium text-[#2D2226] text-right">{completedOrder.paymentMethodName}</span>
                </div>
                {completedOrder.items.length > 0 && (
                  <div className="border-t border-[#F3E7EA] pt-2.5 space-y-1.5">
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#6E5A61]">
                      Productos incluidos ({completedOrder.items.reduce((s, it) => s + it.quantity, 0)})
                    </div>
                    {completedOrder.items.map((item) => (
                      <div key={item.productId} className="flex justify-between gap-3 text-xs text-[#2D2226]">
                        <span className="truncate">
                          {item.quantity}x {item.name}
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {formatLempiras(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between border-t border-[#F3E7EA] pt-2 font-semibold">
                  <span>Total del pedido:</span>
                  <span className="font-mono text-[#B85A74] tabular-nums">
                    {formatLempiras(completedOrder.total)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                {onViewOrders && (
                  <button
                    type="button"
                    onClick={onViewOrders}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D2226] py-3 px-4 text-sm font-semibold text-white hover:bg-[#443439] cursor-pointer"
                  >
                    <Package className="w-4 h-4 text-[#D4AF7A]" />
                    <span>Ver estado de mi pedido</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 rounded-xl bg-[#B85A74] py-3 px-4 text-sm font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  Seguir explorando Nissy Glow
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center space-y-4">
              <p className="text-sm text-[#57464C]">
                Tu carrito está vacío en este momento.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {onViewOrders && (
                  <button
                    type="button"
                    onClick={onViewOrders}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Package className="w-4 h-4 text-[#D4AF7A]" />
                    <span>Ver mis pedidos</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Volver a la tienda
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {!user && (
                <div className="rounded-xl border border-[#D4AF7A]/70 bg-[#FDF7F9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#57464C]">
                    <strong className="block text-sm text-[#2D2226] mb-0.5">
                      Inicia sesión en 1 clic con Google
                    </strong>
                    <span>
                      Para proteger tus pedidos y comprobantes en la nube, confirma tu compra con tu cuenta Google.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-[#D4AF7A]" />
                    <span>{signingIn ? 'Conectando...' : 'Entrar con Google'}</span>
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-3 text-sm text-[#993333]">
                  {error}
                </div>
              )}

              {/* Saved addresses shortcut */}
              {user && user.addresses.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1.5">
                    Usar una dirección guardada
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {user.addresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setCustomerName(addr.recipientName || user.name);
                          setCustomerPhone(addr.phone || user.phone);
                          setDeliveryAddress(`${addr.city ? addr.city + ', ' : ''}${addr.addressLine}`);
                          setDeliveryReference(addr.reference || '');
                        }}
                        className="rounded-lg border border-[#E2D4D8] bg-[#FDF7F9] px-3 py-1.5 text-xs font-medium text-[#57464C] hover:border-[#B85A74] cursor-pointer"
                      >
                        {addr.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Customer info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Nombre completo del destinatario *
                  </label>
                  <input
                    required
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    required
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Correo electrónico *
                  </label>
                  <input
                    required
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              {/* Delivery zone & address */}
              <div className="space-y-3 border-t border-[#F3E7EA] pt-4">
                <h3 className="text-sm font-semibold text-[#2D2226]">Entrega y cobertura</h3>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                >
                  {shippingZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} — {z.cost === 0 ? 'Gratis' : formatLempiras(z.cost)} ({z.estimatedTime})
                    </option>
                  ))}
                </select>

                {selectedZone?.deliveryType === 'domicilio' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#57464C] mb-1">
                        Dirección exacta de entrega *
                      </label>
                      <input
                        required
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Colonia, calle, número de casa o edificio"
                        className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#57464C] mb-1">
                        Referencias adicionales
                      </label>
                      <input
                        type="text"
                        value={deliveryReference}
                        onChange={(e) => setDeliveryReference(e.target.value)}
                        placeholder="Punto de referencia o indicación para el repartidor"
                        className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Payment method & proof */}
              <div className="space-y-3 border-t border-[#F3E7EA] pt-4">
                <h3 className="text-sm font-semibold text-[#2D2226]">Método de pago</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {paymentMethods.map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethodId(pm.id)}
                      className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                        paymentMethodId === pm.id
                          ? 'border-[#B85A74] bg-[#FDF4F7]'
                          : 'border-[#E2D4D8] bg-white hover:border-[#D4AF7A]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#2D2226]">{pm.name}</div>
                      <p className="mt-0.5 text-xs text-[#6E5A61]">{pm.instructions}</p>
                    </button>
                  ))}
                </div>

                {selectedPayment && (
                  <div className="rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-4 space-y-3">
                    {selectedPayment.accountDetails ? (
                      <div className="text-xs text-[#2D2226] whitespace-pre-line">
                        <strong className="block text-[#7D3A4F] mb-1">Datos para realizar el pago:</strong>
                        {selectedPayment.accountDetails}
                      </div>
                    ) : selectedPayment.requiresProof ? (
                      <div className="rounded-xl border border-[#E5C69A] bg-gradient-to-br from-[#FFF9FB] to-[#EEF7F2] p-3.5 space-y-3 text-xs text-[#2D2226]">
                        <div className="flex items-start gap-2.5">
                          <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#D4AF7A] bg-white shrink-0">
                            <SmartImage
                              src={effectiveMascotUrl}
                              alt="Nissy IA"
                              className="w-full h-full object-contain"
                              fallback={<Sparkles className="w-5 h-5 text-[#B85A74] m-auto" />}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <strong className="flex items-center gap-1.5 text-[#7D3A4F] mb-0.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#C59B5F]" />
                              <span>Paso 1: Pide el número de cuenta con Nissy</span>
                            </strong>
                            <p className="text-[#4E4246] leading-relaxed">
                              Nissy enviará tus datos y el detalle del pedido en privado a la administradora sin que tengas que copiar nada.
                            </p>
                          </div>
                        </div>

                        {accountRequestError && (
                          <p className="rounded-lg border border-[#F2CACA] bg-[#FDF0F0] px-3 py-2 text-[11px] text-[#993333]">
                            {accountRequestError}
                          </p>
                        )}

                        {!accountRequested ? (
                          <button
                            type="button"
                            disabled={requestingAccount}
                            onClick={handleRequestBankAccount}
                            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] py-2.5 px-4 text-xs font-semibold text-white hover:bg-[#9E4860] transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {requestingAccount ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Avisando en privado a {storeName}...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-4 h-4" />
                                <span>Quisiera pedir el número de cuenta</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <div className="space-y-2.5 rounded-xl border border-[#C5E3D2] bg-white p-3">
                            <div className="flex items-center gap-1.5 font-semibold text-[#1D5E3C]">
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>¡Listo! Tu solicitud ya le llegó a {storeName}.</span>
                            </div>
                            <div className="rounded-lg bg-[#FDF7F9] border border-[#EFE3E6] px-3 py-2 text-[11px] text-[#57464C] space-y-1">
                              <span className="block font-semibold text-[#7D3A4F]">
                                Mensaje de Nissy para WhatsApp:
                              </span>
                              <div>“{cleanAiCustomerMessage}”</div>
                              {privateAdminLink && (
                                <span className="block text-[10px] text-[#8C757D]">
                                  Incluye un enlace privado que solo {storeName} puede abrir para ver el detalle de tu pedido.
                                </span>
                              )}
                            </div>
                            {preOrderWaUrl && (
                              <a
                                href={preOrderWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#266B48] py-2.5 px-4 text-xs font-semibold text-white hover:bg-[#1E5539] transition-colors"
                              >
                                <MessageCircle className="w-4 h-4" />
                                <span>Enviar mensaje corto por WhatsApp</span>
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ) : null}

                    {selectedPayment.requiresProof && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#57464C] mb-1">
                              {selectedPayment.accountDetails
                                ? 'Adjuntar comprobante (imagen) *'
                                : 'Paso 2: Sube la captura de tu pago *'}
                            </label>
                            <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[#C99BA8] bg-white px-3 py-2.5 text-xs font-medium text-[#7D3A4F] hover:bg-[#FDF3F5] cursor-pointer">
                              <Upload className="w-4 h-4" />
                              <span>
                                {uploadingProof
                                  ? 'Subiendo...'
                                  : paymentProofUrl
                                  ? 'Comprobante adjunto (cambiar)'
                                  : 'Subir captura del comprobante'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleUploadProof}
                                className="hidden"
                              />
                            </label>
                            {paymentProofUrl && (
                              <SmartImage
                                src={paymentProofUrl}
                                alt="Comprobante"
                                className="mt-2 h-24 rounded-lg border border-[#EFE3E6] object-cover"
                              />
                            )}
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#57464C] mb-1">
                              Número de referencia de transferencia
                            </label>
                            <input
                              type="text"
                              value={transferReference}
                              onChange={(e) => setTransferReference(e.target.value)}
                              placeholder="Ej. 00459128"
                              className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2.5 text-sm font-mono"
                            />
                          </div>
                        </div>

                        {verifyingProof && (
                          <div className="flex items-center gap-2 rounded-xl border border-[#EFE3E6] bg-white px-3.5 py-2.5 text-xs text-[#6E5A61]">
                            <Loader2 className="w-4 h-4 animate-spin text-[#B85A74]" />
                            <span>Nissy está revisando tu captura para comprobar que pagaste el total exacto...</span>
                          </div>
                        )}

                        {!verifyingProof && paymentProofUrl && proofCheck && (
                          proofCheck.matchesExactTotal ? (
                            <div className="rounded-xl border border-[#C5E3D2] bg-[#E9F7EF] px-3.5 py-2.5 text-xs text-[#1D5E3C] space-y-0.5">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>
                                  ¡Pago exacto verificado! Se detectó {formatLempiras(proofCheck.detectedAmount ?? proofCheck.expectedTotal)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#266B48]">
                                Coincide con el total exacto del pedido ({formatLempiras(proofCheck.expectedTotal)})
                                {proofCheck.bankOrApp ? ` · ${proofCheck.bankOrApp}` : ''}
                                {proofCheck.referenceNumber ? ` · Ref. ${proofCheck.referenceNumber}` : ''}.
                              </p>
                            </div>
                          ) : !proofCheck.isPaymentReceipt ? (
                            <div className="rounded-xl border border-[#F3DCB8] bg-[#FEF7EC] px-3.5 py-2.5 text-xs text-[#7D4B16] space-y-0.5">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>Esta imagen no parece un comprobante bancario</span>
                              </div>
                              <p className="text-[11px]">
                                Asegúrate de subir la captura de la transferencia para que podamos aprobar tu pedido rápido.
                              </p>
                            </div>
                          ) : proofCheck.detectedAmount !== null ? (
                            <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs text-[#993333] space-y-0.5">
                              <div className="flex items-center gap-1.5 font-semibold">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>
                                  El monto en la captura ({formatLempiras(proofCheck.detectedAmount)}) no coincide con el total exacto ({formatLempiras(proofCheck.expectedTotal)})
                                </span>
                              </div>
                              <p className="text-[11px]">
                                Verifica que transferiste el monto completo o adjunta la captura correcta.
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-xl border border-[#EFE3E6] bg-white px-3.5 py-2.5 text-[11px] text-[#6E5A61]">
                              Captura adjunta. No se alcanzó a leer el monto automático; la administradora lo confirmará al revisar el pedido.
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Notas del pedido (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2 text-sm"
                />
              </div>

              {quote && (
                <div className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#57464C]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatLempiras(quote.subtotal)}</span>
                  </div>
                  {quote.discountTotal + quote.quantityDiscountTotal + quote.couponDiscountTotal > 0 && (
                    <div className="flex justify-between text-[#266B48]">
                      <span>Descuentos aplicados</span>
                      <span className="font-mono tabular-nums">
                        -{formatLempiras(quote.discountTotal + quote.quantityDiscountTotal + quote.couponDiscountTotal)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#57464C]">
                    <span>Envío</span>
                    <span className="font-mono tabular-nums">
                      {quote.shippingCost === 0 ? 'Gratis' : formatLempiras(quote.shippingCost)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#EFE3E6] pt-2 text-base font-semibold text-[#2D2226]">
                    <span>Total a pagar</span>
                    <span className="font-mono text-[#B85A74] tabular-nums">
                      {formatLempiras(quote.total)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || uploadingProof}
                className="w-full rounded-xl bg-[#B85A74] py-3.5 text-sm font-semibold text-white hover:bg-[#9E4860] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Registrando pedido...' : 'Confirmar pedido'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
