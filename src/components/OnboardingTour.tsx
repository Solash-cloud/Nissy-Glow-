import React, {useCallback, useEffect, useLayoutEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {MASCOT_IMAGE_URL} from '../lib/api';
import {SmartImage} from './SmartImage';

export interface TourStep {
  id: 'welcome' | 'search' | 'cart' | 'orders';
  stepLabel: string;
  title: string;
  description: string;
  tip: string;
  targetSelector?: string;
  requiredView?: 'inicio';
  icon: React.ReactNode;
  quickActionLabel?: string;
}

interface OnboardingTourProps {
  isOpen: boolean;
  mascotUrl?: string;
  userName?: string;
  onEnsureHomeView: () => void;
  onOpenCatalog: () => void;
  onOpenCart: () => void;
  onOpenAccount: () => void;
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    stepLabel: 'Bienvenida',
    title: '¡Hola! Soy Nissy, tu guía en la tienda',
    description:
      'Te enseñaré en menos de un minuto cómo encontrar tus productos favoritos, usar el carrito y darle seguimiento a tus pedidos.',
    tip: 'Puedes avanzar paso a paso o saltar este recorrido cuando quieras.',
    icon: <Sparkles className="w-4 h-4 text-[#C59B5F]" />,
  },
  {
    id: 'search',
    stepLabel: 'Paso 1 de 3',
    title: 'Busca productos en segundos',
    description:
      'Escribe aquí lo que buscas (maquillaje, skincare, cabello, hogar o código SKU) o explora por categorías y ofertas desde el menú.',
    tip: 'También puedes abrir mi chat de ayuda IA si quieres recomendaciones según tu presupuesto.',
    targetSelector: '[data-tour="hero-search"]',
    requiredView: 'inicio',
    icon: <Search className="w-4 h-4 text-[#B85A74]" />,
    quickActionLabel: 'Ir al catálogo',
  },
  {
    id: 'cart',
    stepLabel: 'Paso 2 de 3',
    title: 'Usa tu carrito y calcula el envío',
    description:
      'Cada vez que tocas "Agregar al carrito", tus productos se guardan aquí arriba. Desde el carrito ajustas cantidades, aplicas cupones y ves tu envío en Lempiras.',
    tip: 'Al finalizar tu compra eliges tu zona de entrega y subes o confirmas tu método de pago.',
    targetSelector: '[data-tour="cart-button"]',
    icon: <ShoppingBag className="w-4 h-4 text-[#B85A74]" />,
    quickActionLabel: 'Abrir carrito',
  },
  {
    id: 'orders',
    stepLabel: 'Paso 3 de 3',
    title: 'Revisa el estado de tus pedidos',
    description:
      'Entra en "Mi cuenta" con tu correo de Google para ver tus compras al instante: Pendiente, En camino o Entregado, además de guardar direcciones y foto de perfil.',
    tip: 'Si activas los avisos de la campanita, te notificaré cada vez que tu pedido avance.',
    targetSelector: '[data-tour="account-button"]',
    icon: <Package className="w-4 h-4 text-[#B85A74]" />,
    quickActionLabel: 'Ver Mi cuenta',
  },
];

function findVisibleTarget(selector?: string): HTMLElement | null {
  if (!selector || typeof document === 'undefined') return null;
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden'
    ) {
      return el;
    }
  }
  return null;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  isOpen,
  mascotUrl = MASCOT_IMAGE_URL,
  userName,
  onEnsureHomeView,
  onOpenCatalog,
  onOpenCart,
  onOpenAccount,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const currentStep = TOUR_STEPS[stepIndex] || TOUR_STEPS[0];

  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (currentStep.requiredView === 'inicio') {
      onEnsureHomeView();
    }
  }, [isOpen, currentStep.requiredView, onEnsureHomeView]);

  const measureTarget = useCallback(
    (scrollIfNeeded: boolean) => {
      if (!isOpen) return;
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });

      const target = findVisibleTarget(currentStep.targetSelector);
      if (!target) {
        setSpotlight(null);
        return;
      }

      if (scrollIfNeeded) {
        const initialRect = target.getBoundingClientRect();
        const isInView =
          initialRect.top >= 72 && initialRect.bottom <= window.innerHeight - 90;
        if (!isInView) {
          target.scrollIntoView({behavior: 'smooth', block: 'center'});
        }
      }

      const rect = target.getBoundingClientRect();
      const pad = 8;
      setSpotlight({
        top: Math.max(4, rect.top - pad),
        left: Math.max(4, rect.left - pad),
        width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
        height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
      });
    },
    [isOpen, currentStep.targetSelector]
  );

  useLayoutEffect(() => {
    if (!isOpen) return;
    measureTarget(true);
    const t1 = window.setTimeout(() => measureTarget(false), 260);
    const t2 = window.setTimeout(() => measureTarget(false), 550);

    let rafId = 0;
    const handleReposition = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => measureTarget(false));
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, stepIndex, measureTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, stepIndex, onClose]);

  if (!isOpen) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;
  const progressPercent = ((stepIndex + 1) / TOUR_STEPS.length) * 100;

  const handleQuickAction = () => {
    onClose();
    if (currentStep.id === 'search') {
      onOpenCatalog();
    } else if (currentStep.id === 'cart') {
      onOpenCart();
    } else if (currentStep.id === 'orders') {
      onOpenAccount();
    }
  };

  // Compute non-overlapping anchored position on desktop/tablet when spotlight exists
  const isMobile = viewportSize.width < 640;
  let cardStyle: React.CSSProperties | undefined;

  if (spotlight && !isMobile) {
    const cardWidth = Math.min(430, viewportSize.width - 32);
    const estimatedCardHeight = 290;
    const spaceBelow = viewportSize.height - (spotlight.top + spotlight.height);
    const placeBelow = spaceBelow >= estimatedCardHeight + 16 || spotlight.top < estimatedCardHeight;

    const top = placeBelow
      ? Math.min(viewportSize.height - estimatedCardHeight - 16, spotlight.top + spotlight.height + 14)
      : Math.max(16, spotlight.top - estimatedCardHeight - 14);

    const idealLeft = spotlight.left + spotlight.width / 2 - cardWidth / 2;
    const left = Math.max(16, Math.min(viewportSize.width - cardWidth - 16, idealLeft));

    cardStyle = {
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
      width: `${cardWidth}px`,
    };
  } else if (spotlight && isMobile) {
    const targetInBottomHalf = spotlight.top + spotlight.height / 2 > viewportSize.height * 0.5;
    cardStyle = {
      position: 'fixed',
      left: '12px',
      right: '12px',
      ...(targetInBottomHalf ? {top: '76px'} : {bottom: '80px'}),
    };
  }

  const personalizedTitle =
    currentStep.id === 'welcome' && userName
      ? `¡Hola, ${userName}! Soy Nissy, tu guía en la tienda`
      : currentStep.title;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
      className="fixed inset-0 z-[70]"
    >
      {/* Backdrop or Spotlight Cutout */}
      {spotlight ? (
        <div
          aria-hidden="true"
          onClick={onClose}
          style={{
            top: `${spotlight.top}px`,
            left: `${spotlight.left}px`,
            width: `${spotlight.width}px`,
            height: `${spotlight.height}px`,
            boxShadow: '0 0 0 9999px rgba(45, 34, 38, 0.58)',
          }}
          className="fixed rounded-2xl border-2 border-[#E5C69A] ring-4 ring-[#B85A74]/35 transition-all duration-300 pointer-events-auto"
        />
      ) : (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-[#2D2226]/60"
        />
      )}

      {/* Guided Card */}
      <div
        style={cardStyle}
        className={
          spotlight
            ? 'z-[75] rounded-2xl border border-[#E5C69A] bg-[#FFFDFD] p-5 shadow-2xl transition-all duration-200'
            : 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[75] w-[calc(100%-24px)] max-w-md rounded-2xl border border-[#E5C69A] bg-[#FFFDFD] p-5 sm:p-6 shadow-2xl'
        }
      >
        {/* Top Progress Hairline */}
        <div className="h-1 w-full rounded-full bg-[#F3E7EA] overflow-hidden mb-4">
          <div
            className="h-full bg-[#B85A74] transition-all duration-300"
            style={{width: `${progressPercent}%`}}
          />
        </div>

        {/* Header Row with Mascot */}
        <div className="flex items-start gap-3.5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#E5C69A] bg-[#FDF7F9] shrink-0 flex items-center justify-center">
            <SmartImage
              src={mascotUrl}
              alt="Mascota Nissy"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              fallback={<Sparkles className="w-6 h-6 text-[#B85A74]" />}
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85A74]">
                {currentStep.icon}
                <span>Guía Nissy Glow</span>
                <span aria-hidden="true" className="text-[#C8B2BA]">
                  ·
                </span>
                <span className="text-[#6E5A61] font-medium">{currentStep.stepLabel}</span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar guía"
                className="p-1.5 rounded-lg text-[#8C757D] hover:bg-[#FDF5F7] hover:text-[#2D2226] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2
              id="onboarding-tour-title"
              className="mt-1 font-editorial text-2xl font-semibold text-[#2D2226] leading-tight text-balance"
            >
              {personalizedTitle}
            </h2>
          </div>
        </div>

        {/* Description & Tip */}
        <div className="mt-3.5 space-y-2.5">
          <p className="text-sm text-[#57464C] leading-relaxed">
            {currentStep.description}
          </p>
          <p className="text-xs text-[#6E5A61] bg-[#FDF7F9] border border-[#F0DDE3] rounded-xl px-3.5 py-2.5 leading-relaxed">
            {currentStep.tip}
          </p>
        </div>

        {/* Step Dots Indicator */}
        <div className="mt-4 flex items-center justify-between gap-3 pt-3 border-t border-[#F3E7EA]">
          <div className="flex items-center gap-1.5" aria-label="Progreso de pasos">
            {TOUR_STEPS.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                aria-label={`Ir a ${st.stepLabel}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? 'w-6 bg-[#B85A74]'
                    : idx < stepIndex
                    ? 'w-2 bg-[#D4AF7A]'
                    : 'w-2 bg-[#E8D8DD] hover:bg-[#D4AF7A]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {isFirst ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3 py-2 text-xs font-semibold text-[#6E5A61] hover:text-[#2D2226] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Saltar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-semibold text-[#57464C] hover:border-[#B85A74] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
            )}

            {currentStep.quickActionLabel && (
              <button
                type="button"
                onClick={handleQuickAction}
                className="hidden sm:inline-flex items-center rounded-xl border border-[#D4AF7A] bg-[#FFF9FA] px-3 py-2 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF0F4] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {currentStep.quickActionLabel}
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>¡Entendido!</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isFirst ? 'Empezar guía' : 'Siguiente'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
