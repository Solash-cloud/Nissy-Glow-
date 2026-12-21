import React, {useEffect, useState} from 'react';
import {
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Info,
  LogIn,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Truck,
} from 'lucide-react';
import type {OrderStatus, StoreSettings, UserProfile} from '../types';
import {
  formatLempiras,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
} from '../lib/api';
import {
  signInWithGooglePopup,
  submitCustomerInquiry,
  trackOrderByReference,
} from '../lib/storeService';
import {sanitizeExternalUrl, sanitizePhoneHref} from '../lib/security';
import {MascotGuide} from './MascotGuide';

interface ContactViewProps {
  settings: StoreSettings;
  user: UserProfile | null;
  mascotUrl?: string;
}

interface TrackResult {
  referenceCode: string;
  status: OrderStatus;
  paymentVerified: boolean;
  deliveryZoneName: string;
  total: number;
  createdAt: string;
  statusHistory: {status: OrderStatus; timestamp: string; note?: string}[];
}

export const ContactView: React.FC<ContactViewProps> = ({settings, user, mascotUrl}) => {
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [sentOk, setSentOk] = useState(false);
  const [formErr, setFormErr] = useState('');

  const [trackCode, setTrackCode] = useState('');
  const [trackResult, setTrackResult] = useState<TrackResult | null>(null);
  const [trackErr, setTrackErr] = useState('');

  const [openFaqId, setOpenFaqId] = useState<string | null>(settings.faqs[0]?.id || null);
  const [linkCopied, setLinkCopied] = useState(false);

  const handleCopyStoreLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2500);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setLinkCopied(true);
        window.setTimeout(() => setLinkCopied(false), 2500);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
      setPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  const cleanWhatsapp = settings.whatsapp.replace(/[^\d]/g, '');
  const safePhoneHref = sanitizePhoneHref(settings.phone);
  const safeFacebookUrl = sanitizeExternalUrl(settings.facebookUrl);
  const safeInstagramUrl = sanitizeExternalUrl(settings.instagramUrl);
  const hasDirectChannels =
    Boolean(safePhoneHref) ||
    Boolean(cleanWhatsapp) ||
    Boolean(safeFacebookUrl) ||
    Boolean(safeInstagramUrl) ||
    Boolean(settings.businessHours) ||
    Boolean(settings.address);

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setFormErr('');
    setSentOk(false);
    try {
      await submitCustomerInquiry({name, email, phone, subject, message});
      setSentOk(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudo enviar tu consulta.');
    } finally {
      setSending(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setFormErr('');
    try {
      await signInWithGooglePopup(false);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackErr('');
    setTrackResult(null);
    if (!trackCode.trim()) return;
    try {
      const res = await trackOrderByReference(trackCode.trim());
      setTrackResult(res);
    } catch (err) {
      setTrackErr(err instanceof Error ? err.message : 'Pedido no encontrado.');
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-10">
      <div>
        <h1 className="font-editorial text-4xl font-semibold text-[#2D2226]">
          Contáctanos
        </h1>
        <p className="mt-1 text-sm text-[#6E5A61]">
          Atención personalizada de Nissy Glow para ayudarte con tus pedidos y consultas.
        </p>
      </div>

      <MascotGuide
        src={mascotUrl || settings.mascotUrl}
        title="¿Tienes alguna duda sobre tu pedido o algún producto?"
        message="Escríbenos mediante el formulario de atención al cliente o verifica el estado de tu compra con tu código de referencia."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left column: Channels & Order Tracker */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-4">
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Canales oficiales
            </h2>

            {!hasDirectChannels ? (
              <p className="text-sm text-[#6E5A61]">
                La administradora aún no ha configurado el número telefónico, WhatsApp ni enlaces de redes sociales en Configuración.
              </p>
            ) : (
              <div className="space-y-3 text-sm text-[#57464C]">
                {safePhoneHref && (
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-[#B85A74] shrink-0" />
                    <a href={`tel:${safePhoneHref}`} className="hover:underline font-mono">
                      {settings.phone}
                    </a>
                  </div>
                )}

                {cleanWhatsapp && (
                  <a
                    href={`https://wa.me/${cleanWhatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#266B48] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1E5539] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Escribir por WhatsApp</span>
                  </a>
                )}

                {settings.businessHours && (
                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-[#C59B5F] shrink-0 mt-0.5" />
                    <span>{settings.businessHours}</span>
                  </div>
                )}

                {settings.address && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-[#C59B5F] shrink-0 mt-0.5" />
                    <span>{settings.address}</span>
                  </div>
                )}

                {(safeFacebookUrl || safeInstagramUrl) && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {safeFacebookUrl && (
                      <a
                        href={safeFacebookUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D4D8] px-3.5 py-2 text-xs font-medium text-[#2D2226] hover:border-[#B85A74]"
                      >
                        <span>Facebook</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {safeInstagramUrl && (
                      <a
                        href={safeInstagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D4D8] px-3.5 py-2 text-xs font-medium text-[#2D2226] hover:border-[#B85A74]"
                      >
                        <span>Instagram</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Order tracker */}
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-4">
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Rastrear pedido
            </h2>
            <form onSubmit={handleTrackOrder} className="flex gap-2">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                placeholder="Ej. NG-2026-0001"
                className="flex-1 rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm font-mono uppercase"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Buscar</span>
              </button>
            </form>

            {trackErr && <p className="text-xs text-[#993333]">{trackErr}</p>}

            {trackResult && (
              <div className="rounded-xl border border-[#F0DDE3] bg-[#FDF7F9] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#2D2226]">
                    {trackResult.referenceCode}
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      ORDER_STATUS_STYLES[trackResult.status]
                    }`}
                  >
                    {ORDER_STATUS_LABELS[trackResult.status]}
                  </span>
                </div>
                <div className="text-[#57464C]">
                  {trackResult.deliveryZoneName} · Total:{' '}
                  <span className="font-mono font-semibold">
                    {formatLempiras(trackResult.total)}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#EFE3E6] space-y-1">
                  {trackResult.statusHistory.map((ev, idx) => (
                    <div key={idx} className="text-[#6E5A61]">
                      <strong>{ORDER_STATUS_LABELS[ev.status]}:</strong> {ev.note}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Inquiry form & FAQs */}
        <div className="lg:col-span-7 space-y-8">
          <form
            onSubmit={handleSubmitInquiry}
            className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-4"
          >
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Formulario de consultas
            </h2>

            {!user && (
              <div className="rounded-xl border border-[#D4AF7A]/70 bg-[#FDF7F9] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#57464C]">
                  Inicia sesión con tu cuenta Google para enviar tu consulta y recibir respuesta segura.
                </p>
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={handleGoogleSignIn}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2D2226] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#443439] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#D4AF7A]" />
                  <span>{signingIn ? 'Conectando...' : 'Entrar con Google'}</span>
                </button>
              </div>
            )}

            {formErr && (
              <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-3 text-xs text-[#993333]">
                {formErr}
              </div>
            )}
            {sentOk && (
              <div className="rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-4 py-3 text-xs text-[#266B48]">
                Tu consulta fue enviada correctamente. Pronto nos comunicaremos contigo.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Nombre completo *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Correo electrónico *
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Asunto
                </label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. Consulta de producto o envío"
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Mensaje *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-6 py-3 text-sm font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Enviando...' : 'Enviar consulta'}</span>
            </button>
          </form>

          {/* FAQs */}
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-3">
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Preguntas frecuentes
            </h2>
            {settings.faqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="border-b border-[#F3E7EA] last:border-b-0 pb-3">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="flex w-full items-center justify-between gap-4 py-2 text-left text-sm font-semibold text-[#2D2226] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#B85A74] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-1 text-sm text-[#57464C] leading-relaxed">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* App Information Section */}
      <div
        id="info-app"
        className="rounded-2xl border border-[#EFE3E6] bg-white p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F3E7EA] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FDF4F7] border border-[#F0DDE3] flex items-center justify-center text-[#B85A74]">
              <Info className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#2D2226]">
                Información de la app · {settings.storeName}
              </h2>
              <p className="text-xs text-[#6E5A61]">
                Todo lo que necesitas saber para comprar con confianza desde tu celular o computadora.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleCopyStoreLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D4D8] bg-[#FFFDFD] px-3 py-1.5 text-xs font-medium text-[#57464C] hover:border-[#B85A74] hover:text-[#2D2226] cursor-pointer"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-[#266B48]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#B85A74]" />
              )}
              <span>{linkCopied ? '¡Enlace copiado!' : 'Compartir enlace de la tienda'}</span>
            </button>
            <span className="text-xs font-mono text-[#8E622B] bg-[#FDF7F9] border border-[#E5C69A]/70 px-3 py-1 rounded-lg">
              Tienda oficial · Honduras
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#EFE3E6] bg-[#FFFDFD] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2D2226]">
              <Sparkles className="w-4 h-4 text-[#B85A74]" />
              <span>Cómo comprar</span>
            </div>
            <p className="text-xs text-[#57464C] leading-relaxed">
              Explora nuestras 14 categorías o colecciones especiales, agrega tus artículos al carrito y confirma tu pedido con entrega a domicilio, punto de entrega o retiro acordado.
            </p>
          </div>

          <div className="rounded-xl border border-[#EFE3E6] bg-[#FFFDFD] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2D2226]">
              <Truck className="w-4 h-4 text-[#B85A74]" />
              <span>Envíos y seguimiento</span>
            </div>
            <p className="text-xs text-[#57464C] leading-relaxed">
              Cada compra genera un código único (ej. NG-2026-0001) para rastrear en tiempo real desde «Mi cuenta» o aquí arriba si tu pedido está confirmado, en preparación o enviado.
            </p>
          </div>

          <div className="rounded-xl border border-[#EFE3E6] bg-[#FFFDFD] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2D2226]">
              <ShieldCheck className="w-4 h-4 text-[#266B48]" />
              <span>Seguridad en todos los teléfonos</span>
            </div>
            <p className="text-xs text-[#57464C] leading-relaxed">
              Conexión cifrada HTTPS, acceso protegido con Google, bloqueo estricto de archivos maliciosos al subir comprobantes o fotos (eliminando metadatos del celular) y sin acceso a cámara, micrófono ni ubicación.
            </p>
          </div>

          <div className="rounded-xl border border-[#EFE3E6] bg-[#FFFDFD] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2D2226]">
              <Smartphone className="w-4 h-4 text-[#C59B5F]" />
              <span>App en Android</span>
            </div>
            <p className="text-xs text-[#57464C] leading-relaxed">
              Puedes instalar {settings.storeName} en la pantalla de inicio de tu celular Android para entrar rápido, consultar tus favoritos incluso sin señal y recibir avisos de tus pedidos.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
