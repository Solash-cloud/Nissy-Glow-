import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Check,
  Heart,
  MessageCircleHeart,
  RotateCcw,
  Send,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Category,
  Order,
  PaymentMethod,
  PublicProduct,
  QuantityPromo,
  ResolvedSeason,
  ShippingZone,
  SpecialCollection,
  UserProfile,
} from '../types';
import {
  formatLempiras,
  getDiscountedPrice,
  MASCOT_IMAGE_URL,
  ORDER_STATUS_LABELS,
} from '../lib/api';
import {SmartImage} from './SmartImage';

type AssistantActionType =
  | 'none'
  | 'open_category'
  | 'open_collection'
  | 'open_offers'
  | 'open_cart'
  | 'open_orders'
  | 'open_contact';

interface AssistantAction {
  type: AssistantActionType;
  targetName: string;
  label: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  matchedProducts?: PublicProduct[];
  quickReplies?: string[];
  action?: AssistantAction;
}

interface ChibiAssistantProps {
  isOpen: boolean;
  onToggle: (open: boolean) => void;
  mascotUrl?: string;
  storeName: string;
  freeShippingThreshold: number;
  categories: Category[];
  collections?: SpecialCollection[];
  products: PublicProduct[];
  shippingZones: ShippingZone[];
  paymentMethods: PaymentMethod[];
  quantityPromos: QuantityPromo[];
  user: UserProfile | null;
  cart?: CartItem[];
  favorites?: string[];
  currentView?: string;
  seasonLabel?: string;
  recentOrder?: Order | null;
  queuedPrompt?: string | null;
  onClearQueuedPrompt?: () => void;
  hideSpeechBubble?: boolean;
  onSelectProduct: (product: PublicProduct) => void;
  onAddToCart?: (product: PublicProduct) => void;
  onToggleFavorite?: (productId: string) => void;
  onOpenCategory?: (categoryId: string) => void;
  onOpenCollection?: (collectionId: string) => void;
  onOpenOffers?: () => void;
  onOpenCart?: () => void;
  onOpenOrders?: () => void;
  onOpenContact?: () => void;
}

const INTERACTIVE_STARTERS: {label: string; prompt: string}[] = [
  {
    label: '🎁 Elegir un regalo',
    prompt: 'Ayúdame a elegir un regalo bonito. Pregúntame para quién es y recomiéndame opciones reales.',
  },
  {
    label: '✨ Skincare y belleza',
    prompt: '¿Qué productos de maquillaje o skincare me recomiendas hoy?',
  },
  {
    label: '🎀 Personajes (Sanrio / Disney / Anime)',
    prompt: '¿Qué productos lindos tienen de personajes como Kuromi, Hello Kitty, Stitch o anime?',
  },
  {
    label: '🔥 Ofertas de hoy',
    prompt: '¿Qué productos tienen descuento u ofertas especiales en este momento?',
  },
  {
    label: '🚚 Envíos y mi pedido',
    prompt: '¿Cuánto cuesta el envío y cómo reviso el estado de mi pedido?',
  },
];

const BUBBLE_DISMISS_KEY = 'nissy_glow_bubble_dismissed_v1';

interface ChatComposerProps {
  sending: boolean;
  onSend: (text: string) => void;
}

const ChatComposer: React.FC<ChatComposerProps> = React.memo(({sending, onSend}) => {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setDraft('');
    onSend(clean);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-[#EFE3E6] bg-white p-3 flex items-center gap-2"
    >
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Escribe o cuéntale a Nissy qué buscas..."
        maxLength={1000}
        className="flex-1 rounded-xl border border-[#E2D4D8] px-3.5 py-2 text-sm text-[#2D2226] placeholder:text-[#9C868E] focus:border-[#B85A74] focus:outline-none"
      />
      <button
        type="submit"
        disabled={sending || !draft.trim()}
        aria-label="Enviar mensaje"
        className="w-10 h-10 rounded-xl bg-[#B85A74] text-white flex items-center justify-center hover:bg-[#9E4860] disabled:bg-[#E7DCE0] disabled:text-[#8C757D] cursor-pointer disabled:cursor-not-allowed shrink-0"
      >
        <Send className="w-4 h-4" />
      </button>
    </form>
  );
});

export const ChibiAssistant: React.FC<ChibiAssistantProps> = ({
  isOpen,
  onToggle,
  mascotUrl = MASCOT_IMAGE_URL,
  storeName,
  freeShippingThreshold,
  categories,
  collections = [],
  products,
  shippingZones,
  paymentMethods,
  quantityPromos,
  user,
  cart = [],
  favorites = [],
  currentView = 'inicio',
  seasonLabel,
  recentOrder = null,
  queuedPrompt = null,
  onClearQueuedPrompt,
  hideSpeechBubble = false,
  onSelectProduct,
  onAddToCart,
  onToggleFavorite,
  onOpenCategory,
  onOpenCollection,
  onOpenOffers,
  onOpenCart,
  onOpenOrders,
  onOpenContact,
}) => {
  const greetingName = user?.nickname?.trim() || user?.name?.split(' ')[0] || '';
  const cartSubtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum +
          getDiscountedPrice(item.product.salePrice, item.product.discountPercent) *
            item.quantity,
        0
      ),
    [cart]
  );

  const missingForFreeShipping =
    freeShippingThreshold > 0 && cartSubtotal > 0 && cartSubtotal < freeShippingThreshold
      ? Math.max(0, Math.round((freeShippingThreshold - cartSubtotal) * 100) / 100)
      : 0;

  const initialGreeting: ChatMessage = useMemo(
    () => ({
      id: 'nissy-welcome',
      role: 'model',
      text: greetingName
        ? `¡Hola ${greetingName}! Soy Nissy 💕 Tu compañera de compras en ${storeName}. Puedo recomendarte productos, agregarlos a tu carrito, guardar tus favoritos o llevarte directo a cualquier colección.`
        : `¡Hola! Soy Nissy 💕 Tu compañera de compras en ${storeName}. Cuéntame qué buscas o elige una opción rápida y te ayudo a encontrarlo al instante.`,
    }),
    [greetingName, storeName]
  );

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFailedText, setLastFailedText] = useState('');
  const [addedFeedbackIds, setAddedFeedbackIds] = useState<Record<string, boolean>>({});
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(BUBBLE_DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sendingRef = useRef(false);
  sendingRef.current = sending;

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'nissy-welcome') {
        return [initialGreeting];
      }
      return prev;
    });
  }, [initialGreeting]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, sending]);

  // Proactive floating speech bubble when user browses quietly
  useEffect(() => {
    if (isOpen || bubbleDismissed || hideSpeechBubble || products.length === 0) {
      setBubbleVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setBubbleVisible(true);
    }, 3800);
    return () => window.clearTimeout(timer);
  }, [isOpen, bubbleDismissed, hideSpeechBubble, products.length]);

  const dismissBubble = () => {
    setBubbleVisible(false);
    setBubbleDismissed(true);
    try {
      sessionStorage.setItem(BUBBLE_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  const bubbleHint = useMemo(() => {
    if (missingForFreeShipping > 0) {
      return {
        text: `¡Te faltan ${formatLempiras(missingForFreeShipping)} para envío gratis! ¿Te recomiendo algo? ✨`,
        prompt: `Tengo ${formatLempiras(cartSubtotal)} en mi carrito y me faltan ${formatLempiras(missingForFreeShipping)} para envío gratis. ¿Qué producto lindo me recomiendas para completar?`,
      };
    }
    if (currentView === 'ofertas') {
      return {
        text: '¿Quieres que te ayude a elegir entre las ofertas de hoy? 🔥',
        prompt: '¿Cuáles son las mejores ofertas disponibles hoy y qué me recomiendas aprovechar?',
      };
    }
    if (recentOrder) {
      return {
        text: `Tu pedido ${recentOrder.referenceCode} está ${ORDER_STATUS_LABELS[recentOrder.status].toLowerCase()}. ¿En qué más te ayudo? 💕`,
        prompt: `Cuéntame sobre mi pedido ${recentOrder.referenceCode} o recomiéndame algo nuevo para combinar.`,
      };
    }
    return {
      text: greetingName
        ? `¡Hola ${greetingName}! ¿Buscas un regalo lindo o algo de tu personaje favorito? 💕`
        : '¡Hola! ¿Te ayudo a buscar un regalo, maquillaje o personaje favorito? ✨',
      prompt: 'Hola Nissy, ayúdame a descubrir algo especial en la tienda hoy.',
    };
  }, [missingForFreeShipping, cartSubtotal, currentView, recentOrder, greetingName]);

  const extractMatchedProducts = useCallback(
    (replyText: string): PublicProduct[] => {
      const skuMatches = replyText.match(/\bNG-?\d{3,6}\b/gi) || [];
      const seen = new Set<string>();
      const found: PublicProduct[] = [];
      for (const raw of skuMatches) {
        const normalized = raw.replace('-', '').toUpperCase();
        const match = products.find((p) => p.sku.replace('-', '').toUpperCase() === normalized);
        if (match && !seen.has(match.id)) {
          seen.add(match.id);
          found.push(match);
        }
      }
      return found.slice(0, 4);
    },
    [products]
  );

  const sendMessage = useCallback(
    async (textOverride?: string) => {
      const cleanText = (textOverride ?? '').trim();
      if (!cleanText || sendingRef.current) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: cleanText,
      };

      const nextHistory = messages
        .filter((m) => m.id !== 'nissy-welcome')
        .map((m) => ({role: m.role, text: m.text}));

      setMessages((prev) => [...prev, userMsg]);
      setErrorMsg('');
      setLastFailedText('');
      setSending(true);
      sendingRef.current = true;

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 42000);

      try {
        const prioritizedProducts = [...products]
          .filter((p) => p.status !== 'descontinuado')
          .sort(
            (a, b) =>
              Number(b.stock > 0) - Number(a.stock > 0) ||
              Number(b.isFeatured) - Number(a.isFeatured) ||
              b.discountPercent - a.discountPercent ||
              b.stock - a.stock
          )
          .slice(0, 75);

        const storeContext = {
          storeName,
          freeShippingThreshold,
          customerName: greetingName || undefined,
          isSignedIn: Boolean(user),
          currentView,
          seasonLabel,
          favoritesCount: favorites.length,
          cartSubtotal: Math.round(cartSubtotal * 100) / 100,
          cartItems: cart.slice(0, 10).map((ci) => ({
            name: ci.product.name.slice(0, 60),
            sku: ci.product.sku,
            quantity: ci.quantity,
            lineTotal:
              Math.round(
                getDiscountedPrice(ci.product.salePrice, ci.product.discountPercent) *
                  ci.quantity *
                  100
              ) / 100,
          })),
          recentOrder: recentOrder
            ? {
                referenceCode: recentOrder.referenceCode,
                status: ORDER_STATUS_LABELS[recentOrder.status],
                total: recentOrder.total,
              }
            : undefined,
          categories: categories.map((c) => ({id: c.id, name: c.name})),
          collections: collections.map((c) => ({id: c.id, name: c.name})),
          products: prioritizedProducts.map((p) => ({
            sku: p.sku,
            name: p.name.slice(0, 80),
            category: categories.find((c) => c.id === p.categoryId)?.name || 'General',
            subcategory: p.subcategory,
            collections: (p.collectionIds || [])
              .map((cid) => collections.find((c) => c.id === cid)?.name)
              .filter(Boolean) as string[],
            characters: p.characters || [],
            brand: p.brand || '',
            tags: p.tags || [],
            salePrice: p.salePrice,
            priceOnConsult: p.priceOnConsult,
            discountPercent: p.discountPercent,
            stock: p.stock,
            status: p.status,
          })),
          shippingZones: shippingZones
            .filter((z) => z.active)
            .map((z) => ({
              name: z.name,
              deliveryType: z.deliveryType,
              cost: z.cost,
              estimatedTime: z.estimatedTime,
            })),
          paymentMethods: paymentMethods
            .filter((pm) => pm.active)
            .map((pm) => ({
              name: pm.name,
              requiresProof: pm.requiresProof,
            })),
          quantityPromos: quantityPromos
            .filter((qp) => qp.active)
            .map((qp) => ({
              name: qp.name,
              minQuantity: qp.minQuantity,
              discountPercent: qp.discountPercent,
            })),
        };

        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: controller.signal,
          body: JSON.stringify({
            message: cleanText,
            history: nextHistory.slice(-6),
            storeContext,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          reply?: string;
          quickReplies?: string[];
          action?: AssistantAction;
          error?: string;
        };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || 'No se pudo obtener respuesta de Nissy.');
        }

        const matchedProducts = extractMatchedProducts(data.reply);
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: data.reply!,
            matchedProducts,
            quickReplies: Array.isArray(data.quickReplies) ? data.quickReplies : [],
            action: data.action && data.action.type !== 'none' ? data.action : undefined,
          },
        ]);
      } catch (err) {
        setLastFailedText(cleanText);
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMsg('Nissy tardó demasiado en responder. Toca reintentar.');
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Error al conectar con Nissy.');
        }
      } finally {
        window.clearTimeout(timeoutId);
        setSending(false);
        sendingRef.current = false;
      }
    },
    [
      messages,
      products,
      storeName,
      freeShippingThreshold,
      greetingName,
      user,
      currentView,
      seasonLabel,
      favorites.length,
      cartSubtotal,
      cart,
      recentOrder,
      categories,
      collections,
      shippingZones,
      paymentMethods,
      quantityPromos,
      extractMatchedProducts,
    ]
  );

  // Trigger queued prompts initiated from Home's MascotGuide or interactive triggers
  useEffect(() => {
    if (isOpen && queuedPrompt && queuedPrompt.trim()) {
      const promptToRun = queuedPrompt.trim();
      onClearQueuedPrompt?.();
      void sendMessage(promptToRun);
    }
  }, [isOpen, queuedPrompt, onClearQueuedPrompt, sendMessage]);

  const handleExecuteStoreAction = (action: AssistantAction) => {
    const norm = (v: string) =>
      v
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim();

    if (action.type === 'open_category' && onOpenCategory) {
      const match =
        categories.find((c) => c.id === action.targetName) ||
        categories.find((c) => norm(c.name) === norm(action.targetName));
      if (match) {
        onOpenCategory(match.id);
        onToggle(false);
        return;
      }
    }
    if (action.type === 'open_collection' && onOpenCollection) {
      const match =
        collections.find((c) => c.id === action.targetName) ||
        collections.find((c) => norm(c.name) === norm(action.targetName));
      if (match) {
        onOpenCollection(match.id);
        onToggle(false);
        return;
      }
    }
    if (action.type === 'open_offers' && onOpenOffers) {
      onOpenOffers();
      onToggle(false);
      return;
    }
    if (action.type === 'open_cart' && onOpenCart) {
      onOpenCart();
      onToggle(false);
      return;
    }
    if (action.type === 'open_orders' && onOpenOrders) {
      onOpenOrders();
      onToggle(false);
      return;
    }
    if (action.type === 'open_contact' && onOpenContact) {
      onOpenContact();
      onToggle(false);
    }
  };

  const getActionDefaultLabel = (action: AssistantAction): string => {
    if (action.label) return action.label;
    switch (action.type) {
      case 'open_category':
        return 'Explorar categoría';
      case 'open_collection':
        return 'Ver colección';
      case 'open_offers':
        return 'Ver ofertas de hoy';
      case 'open_cart':
        return 'Abrir mi carrito';
      case 'open_orders':
        return 'Ver estado de mis pedidos';
      case 'open_contact':
        return 'Ir a Contáctanos';
      default:
        return 'Abrir sección';
    }
  };

  const handleQuickAddProduct = (prod: PublicProduct) => {
    if (!onAddToCart) {
      onSelectProduct(prod);
      return;
    }
    onAddToCart(prod);
    setAddedFeedbackIds((prev) => ({...prev, [prod.id]: true}));
    window.setTimeout(() => {
      setAddedFeedbackIds((prev) => ({...prev, [prod.id]: false}));
    }, 1800);
  };

  const lastModelMsgId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'model') return messages[i].id;
    }
    return '';
  }, [messages]);

  return (
    <>
      {!isOpen && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-40 flex flex-col items-end gap-2">
          {bubbleVisible && !hideSpeechBubble && (
            <div className="max-w-[270px] sm:max-w-[300px] rounded-2xl rounded-br-sm border border-[#E5C69A] bg-[#FFFDFD] p-3 shadow-xl animate-[ngSplashTextIn_240ms_ease-out]">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    dismissBubble();
                    onToggle(true);
                    void sendMessage(bubbleHint.prompt);
                  }}
                  className="text-left text-xs leading-relaxed text-[#2D2226] hover:text-[#B85A74] cursor-pointer"
                >
                  <span className="font-semibold text-[#B85A74] block text-[10px] uppercase tracking-wider mb-0.5">
                    Nissy dice:
                  </span>
                  {bubbleHint.text}
                </button>
                <button
                  type="button"
                  onClick={dismissBubble}
                  aria-label="Cerrar saludo de Nissy"
                  className="p-0.5 rounded text-[#8C757D] hover:text-[#2D2226] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    dismissBubble();
                    onToggle(true);
                    void sendMessage(bubbleHint.prompt);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B85A74] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  <span>Responder</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissBubble();
                    onToggle(true);
                  }}
                  className="text-[11px] font-medium text-[#6E5A61] hover:text-[#2D2226] cursor-pointer"
                >
                  Abrir chat
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setBubbleVisible(false);
              onToggle(true);
            }}
            aria-label="Abrir asistente virtual Nissy"
            className="group flex items-center gap-2.5 rounded-full border border-[#E5C69A] bg-white pr-4 pl-1.5 py-1.5 shadow-lg hover:shadow-xl hover:border-[#B85A74] transition-all cursor-pointer"
          >
            <div className="relative w-11 h-11 rounded-full overflow-hidden border border-[#F0DDE3] bg-[#FDF7F9] shrink-0">
              <SmartImage
                src={mascotUrl}
                alt="Nissy Asistente IA"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                fallback={<Sparkles className="w-5 h-5 text-[#B85A74] m-auto" />}
              />
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#2E9E63] ring-2 ring-white"
              />
            </div>
            <div className="text-left leading-tight">
              <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#B85A74]">
                <Sparkles className="w-3 h-3 text-[#C59B5F]" />
                <span>Nissy IA</span>
              </div>
              <div className="text-xs font-semibold text-[#2D2226] group-hover:text-[#B85A74]">
                ¿Charlamos?
              </div>
            </div>
          </button>
        </div>
      )}

      {isOpen && (
        <div
          role="dialog"
          aria-label="Asistente IA Nissy"
          className="fixed bottom-20 md:bottom-6 right-3 left-3 sm:left-auto sm:right-5 z-50 sm:w-[405px] max-h-[80vh] flex flex-col rounded-2xl border border-[#E9D7DD] bg-[#FFFDFD] shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#EFE3E6] bg-gradient-to-r from-[#FDF4F7] to-[#FFFDFD] px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-11 h-11 rounded-full overflow-hidden border-2 border-[#D4AF7A]/80 bg-white shrink-0">
                <SmartImage
                  src={mascotUrl}
                  alt="Nissy Asistente"
                  className="w-full h-full object-cover"
                  fallback={<MessageCircleHeart className="w-5 h-5 text-[#B85A74]" />}
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#2E9E63] ring-2 ring-white"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-editorial text-lg font-semibold text-[#2D2226] truncate">
                    Nissy · Tu guía personal
                  </h2>
                  <Sparkles className="w-3.5 h-3.5 text-[#C59B5F] shrink-0" />
                </div>
                <p className="text-[11px] text-[#6E5A61] truncate">
                  {cart.length > 0
                    ? `${cart.reduce((s, i) => s + i.quantity, 0)} en carrito · Lista para ayudarte`
                    : `En línea · Asesora interactiva ${storeName}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMessages([initialGreeting]);
                  setErrorMsg('');
                }}
                title="Nueva conversación"
                aria-label="Reiniciar chat"
                className="p-2 rounded-lg text-[#7D6870] hover:bg-[#FDF0F4] hover:text-[#B85A74] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggle(false)}
                aria-label="Cerrar asistente"
                className="p-2 rounded-lg text-[#7D6870] hover:bg-[#FDF0F4] hover:text-[#2D2226] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FFFCFD]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#B85A74] text-white rounded-br-sm'
                      : 'bg-white border border-[#EFE3E6] text-[#2D2226] rounded-bl-sm shadow-xs'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Actionable Product Cards */}
                {msg.matchedProducts && msg.matchedProducts.length > 0 && (
                  <div className="mt-2 w-full max-w-[95%] space-y-1.5">
                    {msg.matchedProducts.map((prod) => {
                      const isConsult = Boolean(prod.priceOnConsult) || prod.salePrice <= 0;
                      const finalPrice = getDiscountedPrice(prod.salePrice, prod.discountPercent);
                      const isFav = favorites.includes(prod.id);
                      const canQuickAdd =
                        !isConsult && prod.status === 'disponible' && prod.stock > 0 && Boolean(onAddToCart);
                      const justAdded = Boolean(addedFeedbackIds[prod.id]);

                      return (
                        <div
                          key={prod.id}
                          className="w-full flex items-center gap-2.5 rounded-xl border border-[#EFE3E6] bg-white p-2 hover:border-[#B85A74] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProduct(prod)}
                            className="flex flex-1 items-center gap-2.5 min-w-0 text-left cursor-pointer"
                          >
                            <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#FAF4F6] border border-[#EFE3E6] shrink-0 flex items-center justify-center">
                              <SmartImage
                                src={prod.images[0]}
                                alt={prod.name}
                                className="w-full h-full object-cover"
                                fallback={<Sparkles className="w-4 h-4 text-[#C59B5F]" />}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-semibold text-[#2D2226] truncate">
                                {prod.name}
                              </div>
                              <div className="text-[11px] text-[#6E5A61] flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono">{prod.sku}</span>
                                <span>·</span>
                                <span className="font-mono font-semibold text-[#B85A74]">
                                  {isConsult ? 'Por consulta' : formatLempiras(finalPrice)}
                                </span>
                                {prod.discountPercent > 0 && !isConsult && (
                                  <span className="rounded bg-[#FDF0F4] px-1 text-[10px] font-semibold text-[#9E4860]">
                                    -{prod.discountPercent}%
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {onToggleFavorite && (
                              <button
                                type="button"
                                onClick={() => onToggleFavorite(prod.id)}
                                aria-label={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                                title={isFav ? 'En tus favoritos' : 'Guardar en favoritos'}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isFav
                                    ? 'border-[#F0C2D0] bg-[#FDF0F4] text-[#B85A74]'
                                    : 'border-[#EFE3E6] text-[#8C757D] hover:text-[#B85A74]'
                                }`}
                              >
                                <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                              </button>
                            )}

                            {canQuickAdd ? (
                              <button
                                type="button"
                                onClick={() => handleQuickAddProduct(prod)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  justAdded
                                    ? 'bg-[#266B48] text-white'
                                    : 'bg-[#B85A74] text-white hover:bg-[#9E4860]'
                                }`}
                              >
                                {justAdded ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Listo</span>
                                  </>
                                ) : (
                                  <>
                                    <ShoppingBag className="w-3 h-3" />
                                    <span>Agregar</span>
                                  </>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onSelectProduct(prod)}
                                className="rounded-lg border border-[#E5D3D9] px-2.5 py-1.5 text-[11px] font-semibold text-[#B85A74] hover:border-[#B85A74] cursor-pointer"
                              >
                                Ver
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Interactive Store Action Button */}
                {msg.role === 'model' && msg.action && msg.action.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => handleExecuteStoreAction(msg.action!)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF7A] bg-[#FDF7F0] px-3 py-1.5 text-xs font-semibold text-[#6E491B] hover:bg-[#F9EDDC] cursor-pointer"
                  >
                    <span>{getActionDefaultLabel(msg.action)}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Interactive Quick Replies for Latest Model Message */}
                {msg.role === 'model' &&
                  msg.id === lastModelMsgId &&
                  !sending &&
                  msg.quickReplies &&
                  msg.quickReplies.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                      {msg.quickReplies.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          onClick={() => sendMessage(qr)}
                          className="rounded-lg border border-[#E5D3D9] bg-white px-2.5 py-1 text-[11px] font-medium text-[#57464C] hover:border-[#B85A74] hover:text-[#B85A74] text-left cursor-pointer transition-colors"
                        >
                          {qr}
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            ))}

            {sending && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-[#EFE3E6] bg-white px-3.5 py-2.5 text-xs text-[#6E5A61]">
                  Nissy está escribiendo...
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3 py-2 text-xs text-[#993333] flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                {lastFailedText && !sending && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedText)}
                    className="rounded-lg bg-[#993333] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#7A2626] shrink-0 cursor-pointer"
                  >
                    Reintentar
                  </button>
                )}
              </div>
            )}

            {messages.length <= 1 && !sending && (
              <div className="pt-1 space-y-2">
                <div className="text-[11px] font-medium text-[#7D6870]">
                  ¿Con qué te ayudo hoy?
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {INTERACTIVE_STARTERS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() => sendMessage(starter.prompt)}
                      className="rounded-lg border border-[#E5D3D9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#57464C] hover:border-[#B85A74] hover:text-[#B85A74] text-left cursor-pointer transition-colors"
                    >
                      {starter.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Isolated Composer Input */}
          <ChatComposer sending={sending} onSend={sendMessage} />
        </div>
      )}
    </>
  );
};
