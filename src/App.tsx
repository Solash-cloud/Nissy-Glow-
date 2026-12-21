import React, {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Heart,
  Package,
  Search,
  Sparkles,
  Star,
  Tag,
  X,
} from 'lucide-react';
import {onAuthStateChanged} from 'firebase/auth';
import type {
  CartItem,
  CommunityPost,
  Inquiry,
  Order,
  PublicProduct,
  ResolvedSeason,
  SeasonalThemeMode,
  UserProfile,
} from './types';
import {
  formatLempiras,
  getDiscountedPrice,
  HERO_FALLBACK_IMAGE,
  ORDER_STATUS_LABELS,
  resolveSeasonalMascotUrl,
} from './lib/api';
import {auth} from './lib/firebase';
import {
  type StorefrontData,
  buildFallbackStorefrontData,
  fetchAdminInquiries,
  fetchAdminOrders,
  fetchCommunityPosts,
  fetchMyCommunityLikes,
  fetchMyOrders,
  fetchStorefront,
  resolveMediaUrl,
  saveAdminStoreSettings,
  syncSignedInUser,
  updateCurrentUserProfile,
  warmCatalogMediaOffline,
} from './lib/storeService';
import {
  LEGACY_CART_KEY,
  LEGACY_CART_TS_KEY,
  LEGACY_FAVS_KEY,
  LEGACY_FAVS_TS_KEY,
  LEGACY_STOREFRONT_KEY,
  clearGuestOfflineFavorites,
  clearOfflineUserProfile,
  getOfflineCart,
  getOfflineCommunityPosts,
  getOfflineFavorites,
  getOfflineStorefront,
  getOfflineUserProfile,
  getOfflineUserProfileSync,
  markUserFavoritesSynced,
  sanitizeStorefrontData,
  saveOfflineCart,
  saveOfflineCommunityPosts,
  saveOfflineFavorites,
  saveOfflineStorefront,
  saveOfflineUserProfile,
} from './lib/offlineDb';
import {StoreHeader, type ActiveView} from './components/StoreHeader';
import {ProductCard} from './components/ProductCard';
import {ProductDetailModal} from './components/ProductDetailModal';
import {CartDrawer} from './components/CartDrawer';
import {CheckoutModal} from './components/CheckoutModal';
import {AccountView} from './components/AccountView';
import {FullScreenAuthView} from './components/FullScreenAuthView';
import {CustomerWelcomeModal} from './components/CustomerWelcomeModal';
import {ContactView} from './components/ContactView';
import {CommunityView} from './components/CommunityView';
import {AdminPanel} from './components/AdminPanel';
import {MascotGuide, MascotLoadingScreen} from './components/MascotGuide';
import {getCrispLogoUrl, SeasonalBrandBadge} from './components/BrandMark';
import {ChibiAssistant} from './components/ChibiAssistant';
import {
  buildRealChibiNotifications,
  type ChibiNotificationItem,
  ChibiNotificationToast,
  NotificationCenterDrawer,
  type NotificationFrequency,
  triggerSystemNotification,
} from './components/ChibiNotifications';
import {PWAInstallButton} from './components/PWAInstallButton';
import {OfflineIndicator} from './components/OfflineIndicator';
import {SmartImage} from './components/SmartImage';
import {OnboardingTour} from './components/OnboardingTour';
import {WelcomeSplash} from './components/WelcomeSplash';
import {
  SeasonalAtmosphere,
  SeasonalBackdropPattern,
  SeasonalBottomGreeting,
  SeasonalCornerFlourish,
  SeasonalFooterScene,
  SeasonalHeroVignette,
} from './components/SeasonalDecor';
import {
  ANNIVERSARY_COUPONS,
  ANNIVERSARY_QUANTITY_PROMO,
  getSeasonalThemeMeta,
  normalizeSeasonalMode,
  resolveSeasonalTheme,
} from './lib/seasonalTheme';
import {applySeasonalAppIcon} from './lib/seasonalIcon';
import {SeasonalCalendarModal} from './components/SeasonalCalendarModal';
import {inferSmartClassificationFromText} from './lib/catalogTaxonomy';
import {isStaffRole} from './initialCatalog';

const NOTIF_ENABLED_KEY = 'nissy_glow_notif_enabled';
const NOTIF_FREQ_KEY = 'nissy_glow_notif_frequency';
const NOTIF_READ_IDS_KEY = 'nissy_glow_notif_read_ids';
const NOTIF_ORDER_STATUS_KEY = 'nissy_glow_notif_order_statuses';
const NOTIF_LAST_TOAST_KEY = 'nissy_glow_notif_last_toast';
const ONBOARDING_TOUR_KEY = 'nissy_glow_tour_completed_v1';
const WELCOME_PROFILE_DONE_PREFIX = 'nissy_glow_welcome_profile_v1_';
const SPLASH_SEEN_KEY = 'nissy_glow_splash_seen';
const SPLASH_SEEN_TS_KEY = 'nissy_glow_splash_seen_ts_v1';
const GUEST_AUTH_DISMISSED_KEY = 'nissy_glow_guest_auth_dismissed_v1';
const ACTIVE_VIEW_KEY = 'nissy_glow_active_view_v1';
const CATALOG_STATE_KEY = 'nissy_glow_catalog_state_v1';
const SCROLL_Y_KEY = 'nissy_glow_scroll_y_v1';
const DETAIL_PRODUCT_ID_KEY = 'nissy_glow_detail_product_id_v1';
const OVERLAY_STATE_KEY = 'nissy_glow_overlay_state_v1';

interface SavedCatalogState {
  searchQuery?: string;
  selectedCategoryId?: string;
  selectedSubcategory?: string;
  selectedCollectionId?: string;
  sortBy?: 'featured' | 'newest' | 'price_asc' | 'price_desc';
  onlyOffers?: boolean;
  onlyInStock?: boolean;
  priceBracket?: 'all' | 'under250' | '250to500' | 'over500';
}

function normalizeSearchText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function singularizeToken(token: string): string {
  if (token.length > 4 && token.endsWith('es')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s')) return token.slice(0, -1);
  return token;
}

function readSavedCatalogState(): SavedCatalogState {
  try {
    const raw = localStorage.getItem(CATALOG_STATE_KEY);
    return raw ? (JSON.parse(raw) as SavedCatalogState) : {};
  } catch {
    return {};
  }
}

const VALID_VIEWS: ActiveView[] = [
  'inicio',
  'catalogo',
  'ofertas',
  'comunidad',
  'favoritos',
  'contacto',
  'cuenta',
  'admin',
];

export default function App() {
  const initialCachedStorefrontRef = useRef<StorefrontData | null | undefined>(undefined);
  if (initialCachedStorefrontRef.current === undefined) {
    try {
      const cached = localStorage.getItem(LEGACY_STOREFRONT_KEY);
      initialCachedStorefrontRef.current = cached
        ? sanitizeStorefrontData(JSON.parse(cached))
        : null;
    } catch {
      initialCachedStorefrontRef.current = null;
    }
  }
  const [loading, setLoading] = useState(() => !Boolean(initialCachedStorefrontRef.current));
  const [showBootLoader, setShowBootLoader] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [user, setUser] = useState<UserProfile | null>(() => getOfflineUserProfileSync());
  const [authChecked, setAuthChecked] = useState(false);
  const hasDirectCatalogParam =
    typeof window !== 'undefined' &&
    /[?&](?:vista=(?:catalogo|ofertas)|precios=1)(?:&|$)/.test(window.location.search);
  const [focusedInquiryId, setFocusedInquiryId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const val = new URLSearchParams(window.location.search).get('solicitud') || '';
      return /^inq-[a-z0-9]{4,32}$/i.test(val) ? val : '';
    } catch {
      return '';
    }
  });
  const hasDirectEntryParam = hasDirectCatalogParam || Boolean(focusedInquiryId);

  const [guestAuthDismissed, setGuestAuthDismissed] = useState<boolean>(() => {
    if (hasDirectCatalogParam || (typeof window !== 'undefined' && /[?&]solicitud=inq-/i.test(window.location.search))) return true;
    try {
      return (
        localStorage.getItem(GUEST_AUTH_DISMISSED_KEY) === '1' ||
        sessionStorage.getItem(GUEST_AUTH_DISMISSED_KEY) === '1' ||
        localStorage.getItem(SPLASH_SEEN_KEY) === '1' ||
        Number(localStorage.getItem(SPLASH_SEEN_TS_KEY) || '0') > 0 ||
        Boolean(localStorage.getItem(ACTIVE_VIEW_KEY)) ||
        localStorage.getItem(ONBOARDING_TOUR_KEY) === 'done'
      );
    } catch {
      return false;
    }
  });
  const userRef = useRef<UserProfile | null>(user);
  userRef.current = user;
  const lastBrowseViewRef = useRef<ActiveView>('inicio');
  const [activeView, setActiveView] = useState<ActiveView>(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search);
        const vista = params.get('vista');
        if (vista === 'catalogo' || vista === 'ofertas') {
          return vista;
        }
        if (params.get('precios') === '1') {
          return 'catalogo';
        }
      } catch {
        // ignore
      }
    }
    try {
      const saved = localStorage.getItem(ACTIVE_VIEW_KEY) as ActiveView | null;
      if (saved && VALID_VIEWS.includes(saved)) {
        if (saved === 'admin') {
          const cachedUser = getOfflineUserProfileSync();
          const isCachedAdmin = isStaffRole(cachedUser?.role);
          return isCachedAdmin ? 'admin' : 'inicio';
        }
        return saved;
      }
    } catch {
      // ignore
    }
    return 'inicio';
  });
  const [storefront, setStorefront] = useState<StorefrontData | null>(
    () => initialCachedStorefrontRef.current || null
  );
  const storefrontRef = useRef<StorefrontData | null>(storefront);
  storefrontRef.current = storefront;
  const networkLoadedRef = useRef(false);

  // Catalog filters (restored across mobile app suspends)
  const initialCatalogState = useRef<SavedCatalogState | null>(null);
  if (initialCatalogState.current === null) {
    initialCatalogState.current = readSavedCatalogState();
  }
  const [searchQuery, setSearchQuery] = useState(
    () => initialCatalogState.current?.searchQuery || ''
  );
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => initialCatalogState.current?.selectedCategoryId || 'all'
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(
    () => initialCatalogState.current?.selectedSubcategory || 'all'
  );
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    () => initialCatalogState.current?.selectedCollectionId || 'all'
  );
  const [sortBy, setSortBy] = useState<'featured' | 'newest' | 'price_asc' | 'price_desc'>(
    () => initialCatalogState.current?.sortBy || 'featured'
  );
  const [onlyOffers, setOnlyOffers] = useState(
    () => Boolean(initialCatalogState.current?.onlyOffers)
  );
  const [onlyInStock, setOnlyInStock] = useState(
    () => Boolean(initialCatalogState.current?.onlyInStock)
  );
  const [priceBracket, setPriceBracket] = useState<'all' | 'under250' | '250to500' | 'over500'>(
    () => initialCatalogState.current?.priceBracket || 'all'
  );
  const [heroSearchOpen, setHeroSearchOpen] = useState(false);
  const [visibleCatalogCount, setVisibleCatalogCount] = useState(24);
  const catalogLoadMoreRef = useRef<HTMLDivElement | null>(null);
  const lastAppliedIconKeyRef = useRef('');

  // Cart & Favorites (instant local fallback + authoritative IndexedDB hydration)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(LEGACY_CART_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [guestFavorites, setGuestFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LEGACY_FAVS_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const guestFavoritesRef = useRef<string[]>(guestFavorites);
  guestFavoritesRef.current = guestFavorites;
  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  const cartHydratedRef = useRef(false);
  const cartDirtyBeforeHydrationRef = useRef(false);
  const guestFavsHydratedRef = useRef(false);
  const guestFavsDirtyBeforeHydrationRef = useRef(false);

  const [cartOpen, setCartOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(OVERLAY_STATE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {cartOpen?: boolean};
      return Boolean(parsed.cartOpen);
    } catch {
      return false;
    }
  });
  const [checkoutOpen, setCheckoutOpen] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(OVERLAY_STATE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as {checkoutOpen?: boolean};
      return Boolean(parsed.checkoutOpen) && cart.length > 0;
    } catch {
      return false;
    }
  });
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const selectedZoneIdRef = useRef(selectedZoneId);
  selectedZoneIdRef.current = selectedZoneId;
  const couponCodeRef = useRef(couponCode);
  couponCodeRef.current = couponCode;
  const [detailProduct, setDetailProduct] = useState<PublicProduct | null>(() => {
    if (!initialCachedStorefrontRef.current) return null;
    try {
      const savedPid = localStorage.getItem(DETAIL_PRODUCT_ID_KEY);
      if (!savedPid) return null;
      return initialCachedStorefrontRef.current.products.find((p) => p.id === savedPid) || null;
    } catch {
      return null;
    }
  });
  const detailRestoredRef = useRef(Boolean(detailProduct));
  const lastNetworkSyncRef = useRef<number>(0);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQueuedPrompt, setAssistantQueuedPrompt] = useState<string | null>(null);
  const openNissyWithPrompt = useCallback((prompt: string) => {
    setAssistantQueuedPrompt(prompt);
    setAssistantOpen(true);
  }, []);
  const [toastMsg, setToastMsg] = useState('');
  const [recentCompletedOrder, setRecentCompletedOrder] = useState<Order | null>(null);
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);
  const [previewSeason, setPreviewSeason] = useState<ResolvedSeason | null>(null);

  // Community (Reviews, Routines & Unboxing)
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [communityPreselectedProduct, setCommunityPreselectedProduct] =
    useState<PublicProduct | null>(null);

  // Chibi Notifications
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState<ChibiNotificationItem[]>([]);
  const [activeChibiToast, setActiveChibiToast] = useState<ChibiNotificationItem | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(NOTIF_ENABLED_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      if (typeof window !== 'undefined' && 'Notification' in window) {
        return Notification.permission === 'granted';
      }
      return true;
    } catch {
      return false;
    }
  });
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(NOTIF_READ_IDS_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });
  const readNotifIdsRef = useRef<string[]>(readNotifIds);
  readNotifIdsRef.current = readNotifIds;
  const [notifFrequency, setNotifFrequency] = useState<NotificationFrequency>(() => {
    try {
      const saved = localStorage.getItem(NOTIF_FREQ_KEY);
      if (saved === 'suave' || saved === 'solo_pedidos' || saved === 'activa') {
        return saved;
      }
      return 'suave';
    } catch {
      return 'suave';
    }
  });
  const notifFrequencyRef = useRef<NotificationFrequency>(notifFrequency);
  notifFrequencyRef.current = notifFrequency;
  const autoToastShownRef = useRef(false);
  const [tourOpen, setTourOpen] = useState(false);
  const tourOpenRef = useRef(tourOpen);
  tourOpenRef.current = tourOpen;
  const tourAutoCheckedRef = useRef(false);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const welcomeModalOpenRef = useRef(welcomeModalOpen);
  welcomeModalOpenRef.current = welcomeModalOpen;
  const welcomeAutoCheckedRef = useRef('');

  const [showWelcomeSplash, setShowWelcomeSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const forcePreview = /[?&]splash=1(?:&|$)/.test(window.location.search);
    if (forcePreview) return true;
    if (hasDirectEntryParam) return false;
    try {
      const wasDiscarded = Boolean((document as Document & {wasDiscarded?: boolean}).wasDiscarded);
      if (wasDiscarded) return false;
      if (
        sessionStorage.getItem(SPLASH_SEEN_KEY) === '1' ||
        localStorage.getItem(SPLASH_SEEN_KEY) === '1' ||
        Number(localStorage.getItem(SPLASH_SEEN_TS_KEY) || '0') > 0 ||
        localStorage.getItem(GUEST_AUTH_DISMISSED_KEY) === '1' ||
        Boolean(localStorage.getItem(ACTIVE_VIEW_KEY)) ||
        localStorage.getItem(ONBOARDING_TOUR_KEY) === 'done'
      ) {
        return false;
      }
      localStorage.setItem(SPLASH_SEEN_KEY, '1');
      localStorage.setItem(SPLASH_SEEN_TS_KEY, String(Date.now()));
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
      return true;
    } catch {
      return false;
    }
  });
  const showWelcomeSplashRef = useRef(showWelcomeSplash);
  showWelcomeSplashRef.current = showWelcomeSplash;
  const scrollRestoredRef = useRef(false);

  useEffect(() => {
    try {
      const origin = window.location.origin;
      const canonicalHref = `${origin}${window.location.pathname}`;
      let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      canonical.href = canonicalHref;

      const ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (ogUrl) {
        ogUrl.content = canonicalHref;
      } else {
        const meta = document.createElement('meta');
        meta.setAttribute('property', 'og:url');
        meta.content = canonicalHref;
        document.head.appendChild(meta);
      }

      const absImage = `${origin}/pwa-512x512.png`;
      const ogImg = document.querySelector<HTMLMetaElement>('meta[property="og:image"]');
      if (ogImg) ogImg.content = absImage;
      const twImg = document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]');
      if (twImg) twImg.content = absImage;
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (activeView !== 'cuenta' && activeView !== 'admin') {
      lastBrowseViewRef.current = activeView;
    }
    try {
      localStorage.setItem(ACTIVE_VIEW_KEY, activeView);
    } catch {
      // ignore
    }
  }, [activeView]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          CATALOG_STATE_KEY,
          JSON.stringify({
            searchQuery,
            selectedCategoryId,
            selectedSubcategory,
            selectedCollectionId,
            sortBy,
            onlyOffers,
            onlyInStock,
            priceBracket,
          })
        );
      } catch {
        // ignore
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    searchQuery,
    selectedCategoryId,
    selectedSubcategory,
    selectedCollectionId,
    sortBy,
    onlyOffers,
    onlyInStock,
    priceBracket,
  ]);

  useEffect(() => {
    let scrollTimer: number | null = null;
    const persistScroll = () => {
      try {
        localStorage.setItem(SCROLL_Y_KEY, String(Math.round(window.scrollY || 0)));
      } catch {
        // ignore
      }
    };
    const handleScroll = () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(persistScroll, 220);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        persistScroll();
      }
    };
    window.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('pagehide', persistScroll);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('pagehide', persistScroll);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (scrollRestoredRef.current || loading || !storefront || showWelcomeSplash) return;
    scrollRestoredRef.current = true;
    try {
      const savedY = Number(localStorage.getItem(SCROLL_Y_KEY) || '0');
      if (savedY > 40) {
        window.requestAnimationFrame(() => {
          window.scrollTo({top: savedY, behavior: 'auto'});
          window.setTimeout(() => {
            if (Math.abs((window.scrollY || 0) - savedY) > 40) {
              window.scrollTo({top: savedY, behavior: 'auto'});
            }
          }, 140);
        });
      }
    } catch {
      // ignore
    }
  }, [loading, storefront, showWelcomeSplash]);

  useEffect(() => {
    if (!storefront?.products || storefront.products.length === 0) return;
    if (!detailRestoredRef.current) {
      detailRestoredRef.current = true;
      try {
        const savedPid = localStorage.getItem(DETAIL_PRODUCT_ID_KEY);
        if (savedPid && !detailProduct) {
          const found = storefront.products.find((p) => p.id === savedPid);
          if (found) setDetailProduct(found);
        }
      } catch {
        // ignore
      }
    }
  }, [storefront, detailProduct]);

  useEffect(() => {
    if (!detailRestoredRef.current && !detailProduct) return;
    try {
      if (detailProduct?.id) {
        localStorage.setItem(DETAIL_PRODUCT_ID_KEY, detailProduct.id);
      } else {
        localStorage.removeItem(DETAIL_PRODUCT_ID_KEY);
      }
    } catch {
      // ignore
    }
  }, [detailProduct]);

  useEffect(() => {
    try {
      localStorage.setItem(
        OVERLAY_STATE_KEY,
        JSON.stringify({cartOpen, checkoutOpen})
      );
    } catch {
      // ignore
    }
  }, [cartOpen, checkoutOpen]);

  useEffect(() => {
    if (!loading || storefront) {
      setShowBootLoader(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowBootLoader(true);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [loading, storefront]);

  useEffect(() => {
    if (!showWelcomeSplash) {
      document.getElementById('ng-boot-splash')?.remove();
    }
  }, [showWelcomeSplash]);

  const handleFinishSplash = useCallback(() => {
    setShowWelcomeSplash(false);
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
      localStorage.setItem(SPLASH_SEEN_KEY, '1');
      localStorage.setItem(SPLASH_SEEN_TS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined' && /[?&]splash=1(?:&|$)/.test(window.location.search)) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('splash');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      } catch {
        // ignore
      }
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const loadData = useCallback(async () => {
    setLoadError('');
    const sf = await fetchStorefront();
    networkLoadedRef.current = true;
    lastNetworkSyncRef.current = Date.now();
    setStorefront(sf);
    saveOfflineStorefront(sf).catch(() => {});
    window.setTimeout(() => {
      warmCatalogMediaOffline(sf.products, 4).catch(() => {});
    }, 4500);

    fetchCommunityPosts()
      .then((posts) => {
        setCommunityPosts(posts);
        if (posts.length > 0) {
          saveOfflineCommunityPosts(posts).catch(() => {});
        }
      })
      .catch(async () => {
        const cached = await getOfflineCommunityPosts();
        if (cached.length > 0) setCommunityPosts(cached);
      });

    if (sf.shippingZones[0] && !selectedZoneIdRef.current) {
      setSelectedZoneId(sf.shippingZones[0].id);
    }
    // Sync cart items with latest prices/stock
    setCart((prev) =>
      prev
        .map((item) => {
          const fresh = sf.products.find((p) => p.id === item.product.id);
          if (!fresh || fresh.status !== 'disponible' || fresh.stock <= 0 || fresh.priceOnConsult || fresh.salePrice <= 0) return null;
          return {product: fresh, quantity: Math.min(item.quantity, fresh.stock)};
        })
        .filter((x): x is CartItem => x !== null)
    );
  }, []);

  const enterStoreImmediately = useCallback(() => {
    setStorefront((prev) => prev || buildFallbackStorefrontData());
    setLoading(false);
    setLoadError('');
  }, []);

  const initialBootstrap = useCallback(async () => {
    const hasCachedStorefront = Boolean(storefrontRef.current);
    setLoading(!hasCachedStorefront);
    setLoadError('');

    // Hydrate IndexedDB state right away so offline/slow sessions never block
    const [idbStorefront, idbCart, idbFavs, idbPosts] = await Promise.all([
      getOfflineStorefront(),
      getOfflineCart(),
      getOfflineFavorites('guest'),
      getOfflineCommunityPosts(),
    ]);

    const restoredStorefront = storefrontRef.current || idbStorefront;
    if (idbStorefront && !networkLoadedRef.current) {
      setStorefront((prev) => prev || idbStorefront);
      if (idbStorefront.shippingZones[0] && !selectedZoneIdRef.current) {
        setSelectedZoneId(idbStorefront.shippingZones[0].id);
      }
    }

    if (idbPosts.length > 0) {
      setCommunityPosts((prev) => (prev.length > 0 ? prev : idbPosts));
    }

    if (!cartDirtyBeforeHydrationRef.current && idbCart) {
      let localCartTs = 0;
      try {
        localCartTs = Number(localStorage.getItem(LEGACY_CART_TS_KEY) || '0');
      } catch {
        localCartTs = 0;
      }
      if (idbCart.items.length > 0 || idbCart.updatedAt >= localCartTs) {
        setCart(idbCart.items);
      }
      if (idbCart.selectedZoneId && !selectedZoneIdRef.current) {
        setSelectedZoneId(idbCart.selectedZoneId);
      }
      if (idbCart.couponCode && !couponCodeRef.current) {
        setCouponCode(idbCart.couponCode);
      }
    }
    cartHydratedRef.current = true;
    if (cartDirtyBeforeHydrationRef.current) {
      saveOfflineCart({
        items: cartRef.current,
        selectedZoneId: selectedZoneIdRef.current,
        couponCode: couponCodeRef.current,
      }).catch(() => {});
    }

    if (!guestFavsDirtyBeforeHydrationRef.current && idbFavs) {
      let localFavTs = 0;
      try {
        localFavTs = Number(localStorage.getItem(LEGACY_FAVS_TS_KEY) || '0');
      } catch {
        localFavTs = 0;
      }
      if (idbFavs.productIds.length > 0 || idbFavs.updatedAt >= localFavTs) {
        setGuestFavorites(idbFavs.productIds);
      }
    }
    guestFavsHydratedRef.current = true;
    if (guestFavsDirtyBeforeHydrationRef.current) {
      saveOfflineFavorites('guest', guestFavoritesRef.current, false).catch(() => {});
    }

    // If we already have cached catalog in localStorage or IndexedDB, let user in immediately
    if (restoredStorefront) {
      setLoading(false);
      if (typeof navigator === 'undefined' || navigator.onLine) {
        loadData().catch(() => {});
      }
      return;
    }

    // If completely offline without cache, open fallback catalog immediately
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enterStoreImmediately();
      return;
    }

    // Never trap the user longer than 3.5s on initial boot: open fallback catalog and keep syncing
    let unlocked = false;
    const quickUnlockTimer = window.setTimeout(() => {
      if (unlocked) return;
      unlocked = true;
      enterStoreImmediately();
    }, 3500);

    try {
      await loadData();
      unlocked = true;
      window.clearTimeout(quickUnlockTimer);
      setLoading(false);
    } catch (err) {
      window.clearTimeout(quickUnlockTimer);
      if (!unlocked) {
        unlocked = true;
        // Let user enter right away with local catalog instead of locking the screen
        enterStoreImmediately();
      }
      void err;
    }
  }, [loadData, enterStoreImmediately]);

  useEffect(() => {
    initialBootstrap();
  }, [initialBootstrap]);

  useEffect(() => {
    const syncPendingAndRefresh = async () => {
      try {
        const fbUser = auth.currentUser;
        if (fbUser) {
          const offlineFavs = await getOfflineFavorites(fbUser.uid);
          if (offlineFavs?.pendingSync) {
            await updateCurrentUserProfile({favorites: offlineFavs.productIds});
            await markUserFavoritesSynced(fbUser.uid);
          }
        }
      } catch {
        // ignore if still intermittent
      }
      loadData().catch(() => {});
    };

    const handleResumeCheck = () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (Date.now() - lastNetworkSyncRef.current < 3 * 60 * 1000) return;
      syncPendingAndRefresh().catch(() => {});
    };

    window.addEventListener('online', syncPendingAndRefresh);
    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('pageshow', handleResumeCheck);
    return () => {
      window.removeEventListener('online', syncPendingAndRefresh);
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('pageshow', handleResumeCheck);
    };
  }, [loadData]);

  useEffect(() => {
    if (auth.currentUser) {
      setAuthChecked(true);
    }
    const authTimeout = window.setTimeout(() => {
      setAuthChecked(true);
    }, 4500);
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      window.clearTimeout(authTimeout);
      setAuthChecked(true);
      if (!fbUser) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false && userRef.current) {
          return;
        }
        const prevUid = userRef.current?.id;
        setUser(null);
        setLikedPostIds([]);
        welcomeAutoCheckedRef.current = '';
        setWelcomeModalOpen(false);
        clearOfflineUserProfile(prevUid).catch(() => {});
        setActiveView((curr) => (curr === 'admin' ? 'inicio' : curr));
        return;
      }

      const [cachedProfile, offlineUserFavs] = await Promise.all([
        getOfflineUserProfile(fbUser.uid),
        getOfflineFavorites(fbUser.uid),
      ]);

      // Provide immediate offline profile hydration if not already hydrated for this UID
      if (cachedProfile && userRef.current?.id !== fbUser.uid) {
        const hydratedFavs = offlineUserFavs
          ? Array.from(new Set([...offlineUserFavs.productIds, ...guestFavoritesRef.current]))
          : Array.from(new Set([...cachedProfile.favorites, ...guestFavoritesRef.current]));
        setUser({...cachedProfile, favorites: hydratedFavs});
      }

      try {
        const hadGuestFavs = guestFavoritesRef.current.length > 0;
        const offlinePendingFavs = offlineUserFavs?.pendingSync ? offlineUserFavs.productIds : [];
        const mergedPendingGuest = Array.from(
          new Set([...offlinePendingFavs, ...guestFavoritesRef.current])
        );
        const [synced, likes] = await Promise.all([
          syncSignedInUser(fbUser, mergedPendingGuest),
          fetchMyCommunityLikes(fbUser.uid),
        ]);

        let finalUser = synced;
        if (offlineUserFavs?.pendingSync) {
          const reconciledFavs = offlineUserFavs.productIds;
          if (
            reconciledFavs.length !== synced.favorites.length ||
            reconciledFavs.some((id) => !synced.favorites.includes(id))
          ) {
            await updateCurrentUserProfile({favorites: reconciledFavs});
            finalUser = {...synced, favorites: reconciledFavs};
          }
          await markUserFavoritesSynced(fbUser.uid);
        }

        setUser(finalUser);
        setLikedPostIds(likes);
        await Promise.all([
          saveOfflineUserProfile(finalUser),
          saveOfflineFavorites(finalUser.id, finalUser.favorites, false),
        ]);

        if (hadGuestFavs) {
          setGuestFavorites([]);
          clearGuestOfflineFavorites().catch(() => {});
        }
        // If super_admin just signed in and cloud storefront hasn't synced yet, refresh storefront
        if (
          finalUser.role === 'super_admin' &&
          (!networkLoadedRef.current || !storefrontRef.current?.seeded)
        ) {
          loadData().catch(() => {});
        }
      } catch {
        // Offline / Firestore unavailable: cachedProfile already restored above if available
      }
    });
    return () => {
      window.clearTimeout(authTimeout);
      unsub();
    };
  }, [loadData]);

  useEffect(() => {
    if (!cartHydratedRef.current) return;
    saveOfflineCart({
      items: cart,
      selectedZoneId,
      couponCode,
    }).catch(() => {});
  }, [cart, selectedZoneId, couponCode]);

  useEffect(() => {
    if (!guestFavsHydratedRef.current) return;
    saveOfflineFavorites('guest', guestFavorites, false).catch(() => {});
  }, [guestFavorites]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIF_READ_IDS_KEY, JSON.stringify(readNotifIds));
    } catch {
      // ignore
    }
  }, [readNotifIds]);

  useEffect(() => {
    if (!activeChibiToast) return;
    const timer = window.setTimeout(() => {
      setActiveChibiToast(null);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [activeChibiToast]);

  const isShowingFullScreenAuth =
    !user &&
    (activeView === 'cuenta' ||
      (authChecked && !loading && !showWelcomeSplash && !guestAuthDismissed));
  const showFullScreenAuthRef = useRef(isShowingFullScreenAuth);
  showFullScreenAuthRef.current = isShowingFullScreenAuth;

  useEffect(() => {
    if (!authChecked || !focusedInquiryId) return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('solicitud')) {
        url.searchParams.delete('solicitud');
        const nextSearch = url.searchParams.toString();
        window.history.replaceState(
          null,
          '',
          `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`
        );
      }
    } catch {
      // ignore
    }

    if (user && isStaffRole(user.role)) {
      const targetMod =
        user.role === 'super_admin' || user.permissions?.canManageOrders ? 'pedidos' : 'clientes';
      try {
        localStorage.setItem('nissy_glow_admin_module_v2', targetMod);
      } catch {
        // ignore
      }
      setActiveView('admin');
      return;
    }
    if (!user) {
      setActiveView('cuenta');
      setToastMsg('Inicia sesión con tu cuenta de administradora para ver esa solicitud privada.');
      return;
    }
    setFocusedInquiryId('');
    setToastMsg('Ese enlace es privado y solo puede abrirlo la administradora de Nissy Glow.');
  }, [authChecked, user, focusedInquiryId]);

  useEffect(() => {
    if (
      hasDirectEntryParam ||
      loading ||
      !storefront?.settings ||
      showWelcomeSplash ||
      isShowingFullScreenAuth ||
      checkoutOpen
    ) {
      return;
    }
    if (activeView === 'admin' || !user) return;
    if (welcomeAutoCheckedRef.current === user.id) return;
    welcomeAutoCheckedRef.current = user.id;
    try {
      if (localStorage.getItem(WELCOME_PROFILE_DONE_PREFIX + user.id) === 'done') {
        return;
      }
    } catch {
      // ignore
    }
    setTourOpen(false);
    setWelcomeModalOpen(true);
  }, [user, loading, storefront, showWelcomeSplash, isShowingFullScreenAuth, checkoutOpen, activeView, hasDirectEntryParam]);

  useEffect(() => {
    if (tourAutoCheckedRef.current) return;
    if (hasDirectEntryParam) {
      tourAutoCheckedRef.current = true;
      return;
    }
    if (
      loading ||
      !storefront?.settings ||
      showWelcomeSplash ||
      isShowingFullScreenAuth ||
      welcomeModalOpen
    ) {
      return;
    }
    if (activeView === 'admin') return;
    if (user) {
      try {
        if (localStorage.getItem(WELCOME_PROFILE_DONE_PREFIX + user.id) !== 'done') {
          return;
        }
      } catch {
        // ignore
      }
    }
    try {
      if (localStorage.getItem(ONBOARDING_TOUR_KEY) === 'done') {
        tourAutoCheckedRef.current = true;
        return;
      }
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      tourAutoCheckedRef.current = true;
      setTourOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [loading, storefront, showWelcomeSplash, isShowingFullScreenAuth, welcomeModalOpen, activeView, user]);

  useEffect(() => {
    if (!storefront?.products || storefront.products.length === 0 || showWelcomeSplash) return;
    let cancelled = false;

    const refreshNotifications = async () => {
      let orders: Order[] = [];
      let adminOrders: Order[] = [];
      let adminInquiries: Inquiry[] = [];
      if (user?.id) {
        try {
          orders = await fetchMyOrders(user.id);
        } catch {
          orders = [];
        }
        if (
          isStaffRole(user.role) &&
          (user.role === 'super_admin' || user.permissions?.canManageOrders)
        ) {
          try {
            adminOrders = await fetchAdminOrders();
          } catch {
            adminOrders = [];
          }
        }
        if (
          isStaffRole(user.role) &&
          (user.role === 'super_admin' ||
            user.permissions?.canManageCustomers ||
            user.permissions?.canManageOrders)
        ) {
          try {
            adminInquiries = await fetchAdminInquiries();
          } catch {
            adminInquiries = [];
          }
        }
      }
      if (cancelled) return;

      let prevStatuses: Record<string, string> = {};
      try {
        const raw = localStorage.getItem(NOTIF_ORDER_STATUS_KEY);
        prevStatuses = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      } catch {
        prevStatuses = {};
      }

      const mascot = resolveSeasonalMascotUrl(
        storefront.settings.mascotUrl,
        resolveSeasonalTheme(storefront.settings.seasonalTheme)
      );
      const {items, nextOrderStatuses} = buildRealChibiNotifications({
        products: storefront.products,
        orders,
        adminOrders,
        adminInquiries,
        user,
        mascotUrl: mascot,
        previousOrderStatuses: prevStatuses,
      });

      try {
        localStorage.setItem(NOTIF_ORDER_STATUS_KEY, JSON.stringify(nextOrderStatuses));
      } catch {
        // ignore
      }

      const readSet = new Set(readNotifIdsRef.current);
      const merged = items.map((item) => ({
        ...item,
        read: readSet.has(item.id),
      }));
      setNotifications(merged);

      const unreadOrderUpdate = merged.find(
        (n) =>
          (n.kind === 'order' || n.kind === 'admin_order' || n.kind === 'admin_inquiry') &&
          !n.read
      );
      if (unreadOrderUpdate) {
        setActiveChibiToast(unreadOrderUpdate);
        if (notificationsEnabled && permissionStatus === 'granted') {
          triggerSystemNotification(unreadOrderUpdate, mascot).catch(() => {});
        }
        return;
      }

      if (!autoToastShownRef.current && notifFrequencyRef.current !== 'solo_pedidos') {
        const hasPaused = (() => {
          try {
            return localStorage.getItem(NOTIF_ENABLED_KEY) === 'false';
          } catch {
            return false;
          }
        })();
        const topUnread = merged.find((n) => !n.read);
        if (!hasPaused && topUnread) {
          let lastShown = 0;
          try {
            lastShown = Number(localStorage.getItem(NOTIF_LAST_TOAST_KEY) || '0');
          } catch {
            lastShown = 0;
          }
          const cooldownMs =
            notifFrequencyRef.current === 'activa'
              ? 6 * 60 * 60 * 1000
              : 24 * 60 * 60 * 1000;
          if (Date.now() - lastShown > cooldownMs) {
            autoToastShownRef.current = true;
            window.setTimeout(() => {
              if (
                cancelled ||
                tourOpenRef.current ||
                welcomeModalOpenRef.current ||
                showWelcomeSplashRef.current ||
                showFullScreenAuthRef.current
              ) {
                return;
              }
              setActiveChibiToast(topUnread);
              try {
                localStorage.setItem(NOTIF_LAST_TOAST_KEY, String(Date.now()));
              } catch {
                // ignore
              }
            }, 3000);
          }
        }
      }
    };

    refreshNotifications();
    return () => {
      cancelled = true;
    };
  }, [storefront, user, notificationsEnabled, permissionStatus, showWelcomeSplash]);

  const activeFavorites = user ? user.favorites : guestFavorites;
  const activeFavoritesSet = useMemo(() => new Set(activeFavorites), [activeFavorites]);

  const handleToggleFavorite = useCallback(async (productId: string) => {
    if (user) {
      const nextFavs = user.favorites.includes(productId)
        ? user.favorites.filter((id) => id !== productId)
        : [...user.favorites, productId];
      const nextUser = {...user, favorites: nextFavs};
      setUser(nextUser);
      await Promise.all([
        saveOfflineFavorites(user.id, nextFavs, true),
        saveOfflineUserProfile(nextUser),
      ]).catch(() => {});
      try {
        await updateCurrentUserProfile({favorites: nextFavs});
        await markUserFavoritesSynced(user.id);
      } catch {
        // Remains flagged as pendingSync in IndexedDB until connectivity returns
      }
    } else {
      if (!guestFavsHydratedRef.current) {
        guestFavsDirtyBeforeHydrationRef.current = true;
      }
      setGuestFavorites((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
    }
  }, [user]);

  const handleAddToCart = useCallback((product: PublicProduct, qty = 1) => {
    if (product.status !== 'disponible' || product.stock <= 0) return;
    if (product.priceOnConsult || product.salePrice <= 0) {
      setDetailProduct(product);
      return;
    }
    if (!cartHydratedRef.current) {
      cartDirtyBeforeHydrationRef.current = true;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        const nextQty = Math.min(product.stock, existing.quantity + qty);
        return prev.map((i) => (i.product.id === product.id ? {...i, product, quantity: nextQty} : i));
      }
      return [...prev, {product, quantity: Math.min(product.stock, qty)}];
    });
    showToast(`Agregado al carrito: ${product.name}`);
  }, [showToast]);

  const handleAddOneToCart = useCallback((product: PublicProduct) => {
    handleAddToCart(product, 1);
  }, [handleAddToCart]);

  const handleUpdateCartQuantity = (productId: string, quantity: number) => {
    if (!cartHydratedRef.current) {
      cartDirtyBeforeHydrationRef.current = true;
    }
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) =>
        i.product.id === productId
          ? {...i, quantity: Math.min(i.product.stock, quantity)}
          : i
      )
    );
  };

  const handleRemoveCartItem = (productId: string) => {
    if (!cartHydratedRef.current) {
      cartDirtyBeforeHydrationRef.current = true;
    }
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const handleNavigate = (view: ActiveView) => {
    if (view === 'ofertas') {
      setOnlyOffers(true);
      setSelectedCategoryId('all');
      setSelectedSubcategory('all');
      setSelectedCollectionId('all');
    } else if (view === 'catalogo') {
      setOnlyOffers(false);
    }
    setActiveView(view);
    try {
      localStorage.setItem(SCROLL_Y_KEY, '0');
    } catch {
      // ignore
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenCollection = (colId: string) => {
    setSelectedCategoryId('all');
    setSelectedSubcategory('all');
    setSelectedCollectionId(colId);
    setOnlyOffers(false);
    setActiveView('catalogo');
    try {
      localStorage.setItem(SCROLL_Y_KEY, '0');
    } catch {
      // ignore
    }
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleOpenAppInfo = () => {
    setActiveView('contacto');
    window.setTimeout(() => {
      document.getElementById('info-app')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }, 120);
  };

  const handleUserUpdated = useCallback((nextUser: UserProfile | null) => {
    const prevUid = userRef.current?.id;
    setUser(nextUser);
    if (nextUser) {
      saveOfflineUserProfile(nextUser).catch(() => {});
      saveOfflineFavorites(nextUser.id, nextUser.favorites, false).catch(() => {});
    } else {
      clearOfflineUserProfile(prevUid).catch(() => {});
    }
    if (!nextUser && activeView === 'admin') {
      setActiveView('inicio');
    }
  }, [activeView]);

  const handleDismissFullScreenAuth = useCallback(() => {
    setGuestAuthDismissed(true);
    try {
      localStorage.setItem(GUEST_AUTH_DISMISSED_KEY, '1');
      sessionStorage.setItem(GUEST_AUTH_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
    setActiveView((curr) => (curr === 'cuenta' ? lastBrowseViewRef.current || 'inicio' : curr));
  }, []);

  const handleFullScreenSignedIn = useCallback(
    (loggedUser: UserProfile, openAdmin: boolean) => {
      handleUserUpdated(loggedUser);
      if (openAdmin) {
        setActiveView('admin');
        return;
      }
      setActiveView((curr) => (curr === 'cuenta' ? 'inicio' : curr));
      let alreadyWelcomed = false;
      try {
        alreadyWelcomed = localStorage.getItem(WELCOME_PROFILE_DONE_PREFIX + loggedUser.id) === 'done';
      } catch {
        alreadyWelcomed = false;
      }
      if (!alreadyWelcomed) {
        welcomeAutoCheckedRef.current = loggedUser.id;
        setTourOpen(false);
        setWelcomeModalOpen(true);
      }
    },
    [handleUserUpdated]
  );

  const handleCompleteCustomerWelcome = useCallback(
    ({startTour}: {startTour: boolean}) => {
      const uid = userRef.current?.id;
      if (uid) {
        try {
          localStorage.setItem(WELCOME_PROFILE_DONE_PREFIX + uid, 'done');
        } catch {
          // ignore
        }
      }
      setWelcomeModalOpen(false);
      if (startTour) {
        tourAutoCheckedRef.current = true;
        setActiveView('inicio');
        window.setTimeout(() => {
          setTourOpen(true);
          window.scrollTo({top: 0, behavior: 'smooth'});
        }, 180);
      }
    },
    []
  );

  const handleOrderCreated = (order: Order) => {
    if (!cartHydratedRef.current) {
      cartDirtyBeforeHydrationRef.current = true;
    }
    setRecentCompletedOrder(order);
    setCart([]);
    setCouponCode('');
    loadData().catch(() => {});
  };

  const markNotificationRead = (id: string) => {
    setReadNotifIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setNotifications((prev) => prev.map((n) => (n.id === id ? {...n, read: true} : n)));
  };

  const handleMarkAllNotificationsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadNotifIds((prev) => Array.from(new Set([...prev, ...allIds])));
    setNotifications((prev) => prev.map((n) => ({...n, read: true})));
  };

  const handleSelectNotification = (item: ChibiNotificationItem) => {
    markNotificationRead(item.id);
    setActiveChibiToast(null);
    setNotifDrawerOpen(false);
    if (item.kind === 'admin_order' || item.kind === 'admin_inquiry') {
      const targetModule =
        item.kind === 'admin_inquiry' &&
        user?.role !== 'super_admin' &&
        !user?.permissions?.canManageOrders
          ? 'clientes'
          : 'pedidos';
      try {
        localStorage.setItem('nissy_glow_admin_module_v2', targetModule);
      } catch {
        // ignore
      }
      handleNavigate('admin');
      return;
    }
    if (item.kind === 'order') {
      handleNavigate('cuenta');
      return;
    }
    if (item.product) {
      setDetailProduct(item.product);
      return;
    }
    if (item.kind === 'offer') {
      handleNavigate('ofertas');
      return;
    }
    handleNavigate('catalogo');
  };

  const handleEnableNotifications = async () => {
    let nextPerm: NotificationPermission | 'unsupported' = permissionStatus;
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        if (Notification.permission === 'default') {
          nextPerm = await Notification.requestPermission();
        } else {
          nextPerm = Notification.permission;
        }
      } catch {
        nextPerm = Notification.permission;
      }
      setPermissionStatus(nextPerm);
    }

    setNotificationsEnabled(true);
    try {
      localStorage.setItem(NOTIF_ENABLED_KEY, 'true');
    } catch {
      // ignore
    }

    const mascot = resolveSeasonalMascotUrl(
      storefront?.settings.mascotUrl,
      resolveSeasonalTheme(storefront?.settings.seasonalTheme)
    );
    const sample =
      notifications[0] ||
      ({
        id: `notif-welcome-${Date.now()}`,
        kind: 'product',
        headline: `¡Mira ${user?.nickname?.trim() || user?.name?.split(' ')[0] || 'amiga'}, avisos activados!`,
        body: 'Nissy te avisará cuando lleguen ofertas especiales, productos destacados o cambios en tus pedidos.',
        ctaLabel: 'Explorar tienda',
        createdAt: new Date().toISOString(),
        read: false,
      } satisfies ChibiNotificationItem);

    setActiveChibiToast(sample);
    if (nextPerm === 'granted') {
      triggerSystemNotification(sample, mascot).catch(() => {});
    }
  };

  const handleDisableNotifications = () => {
    setNotificationsEnabled(false);
    setActiveChibiToast(null);
    try {
      localStorage.setItem(NOTIF_ENABLED_KEY, 'false');
    } catch {
      // ignore
    }
    showToast('Notificaciones pausadas');
  };

  const handleChangeNotifFrequency = (nextFreq: NotificationFrequency) => {
    setNotifFrequency(nextFreq);
    try {
      localStorage.setItem(NOTIF_FREQ_KEY, nextFreq);
    } catch {
      // ignore
    }
    const label =
      nextFreq === 'solo_pedidos'
        ? 'Solo avisos de tus pedidos'
        : nextFreq === 'activa'
        ? 'Frecuencia activa (cada 6h)'
        : 'Frecuencia suave (máx. 1 al día)';
    showToast(label);
  };

  const handlePreviewChibiNotification = () => {
    const mascot = resolveSeasonalMascotUrl(
      storefront?.settings.mascotUrl,
      resolveSeasonalTheme(storefront?.settings.seasonalTheme)
    );
    const sample =
      notifications[0] ||
      ({
        id: `notif-preview-${Date.now()}`,
        kind: 'product',
        headline: `Mira ${user?.nickname?.trim() || user?.name?.split(' ')[0] || 'amiga'}, te interesará lo nuevo de Nissy Glow`,
        body: 'Descubre nuestros productos disponibles con envío a todo Honduras.',
        ctaLabel: 'Ver catálogo',
        createdAt: new Date().toISOString(),
        read: false,
      } satisfies ChibiNotificationItem);

    setNotifDrawerOpen(false);
    setActiveChibiToast(sample);
    if (notificationsEnabled && permissionStatus === 'granted') {
      triggerSystemNotification(sample, mascot).catch(() => {});
    }
  };

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    try {
      localStorage.setItem(ONBOARDING_TOUR_KEY, 'done');
    } catch {
      // ignore
    }
  }, []);

  const handleOpenTourFromInicio = useCallback(() => {
    setActiveView('inicio');
    setTourOpen(true);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const handleEnsureHomeForTour = useCallback(() => {
    setActiveView((prev) => (prev === 'inicio' ? prev : 'inicio'));
  }, []);

  const categories = storefront?.categories || [];
  const collections = storefront?.collections || [];
  const products = storefront?.products || [];
  const settings = storefront?.settings;

  const productCollectionsMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of products) {
      if (Array.isArray(p.collectionIds) && p.collectionIds.length > 0) {
        map.set(p.id, p.collectionIds);
      } else {
        const inferred = inferSmartClassificationFromText(p, categories, collections);
        map.set(p.id, inferred.collectionIds);
      }
    }
    return map;
  }, [products, categories, collections]);

  const categoryByIdMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const productSearchIndexMap = useMemo(() => {
    const colById = new Map(collections.map((col) => [col.id, col.name]));
    const index = new Map<string, {normName: string; normMeta: string; combined: string}>();
    for (const p of products) {
      const pColIds = productCollectionsMap.get(p.id) || [];
      const catName = categoryByIdMap.get(p.categoryId)?.name || '';
      const colNames = pColIds.map((cid) => colById.get(cid) || '').join(' ');
      const normName = normalizeSearchText(p.name);
      const normMeta = normalizeSearchText(
        [
          p.sku,
          p.brand || '',
          p.shoeSize || '',
          p.color || '',
          p.footwearType || '',
          p.condition === 'segunda_mano' || p.categoryId === 'cat-calzado'
            ? 'segunda mano usado calzado'
            : '',
          catName,
          p.subcategory,
          ...(p.characters || []),
          ...(p.tags || []),
          colNames,
        ].join(' ')
      );
      const normDesc = normalizeSearchText(p.description || '');
      index.set(p.id, {
        normName,
        normMeta,
        combined: `${normName} ${normMeta} ${normDesc}`,
      });
    }
    return index;
  }, [products, collections, categoryByIdMap, productCollectionsMap]);

  const scoreProductQuery = useCallback(
    (p: PublicProduct, tokens: string[]): number => {
      if (tokens.length === 0) return 1;
      const entry = productSearchIndexMap.get(p.id);
      if (!entry) return 0;
      const {normName, normMeta, combined} = entry;

      for (const rawTok of tokens) {
        const sing = singularizeToken(rawTok);
        if (!combined.includes(rawTok) && (sing === rawTok || !combined.includes(sing))) {
          return 0;
        }
      }

      let score = 1;
      const joinedQuery = tokens.join(' ');
      if (normName === joinedQuery) score += 120;
      else if (normName.startsWith(joinedQuery)) score += 70;
      else if (normName.includes(joinedQuery)) score += 45;
      for (const tok of tokens) {
        const sing = singularizeToken(tok);
        if (normName.includes(tok) || normName.includes(sing)) score += 20;
        else if (normMeta.includes(tok) || normMeta.includes(sing)) score += 10;
        else score += 3;
      }
      if (p.stock > 0) score += 5;
      return score;
    },
    [productSearchIndexMap]
  );

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const searchTokens = useMemo(() => {
    const norm = normalizeSearchText(deferredSearchQuery);
    return norm ? norm.split(' ').filter(Boolean) : [];
  }, [deferredSearchQuery]);

  const matchesPriceAndStock = useCallback(
    (p: PublicProduct): boolean => {
      if (onlyInStock && (p.stock <= 0 || p.status === 'agotado')) return false;
      if (priceBracket !== 'all') {
        if (p.priceOnConsult) return false;
        const eff = getDiscountedPrice(p.salePrice, p.discountPercent);
        if (priceBracket === 'under250' && eff > 250) return false;
        if (priceBracket === '250to500' && (eff < 250 || eff > 500)) return false;
        if (priceBracket === 'over500' && eff <= 500) return false;
      }
      return true;
    },
    [onlyInStock, priceBracket]
  );

  const instantSearchResults = useMemo(() => {
    if (searchTokens.length === 0) return [];
    const scored: {product: PublicProduct; score: number}[] = [];
    for (const p of products) {
      const score = scoreProductQuery(p, searchTokens);
      if (score > 0) scored.push({product: p, score});
    }
    scored.sort((a, b) => b.score - a.score || Number(b.product.isFeatured) - Number(a.product.isFeatured));
    return scored.map((entry) => entry.product);
  }, [products, searchTokens, scoreProductQuery]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    const seenIds = new Set<string>();
    for (const p of products) {
      if (seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      if (onlyOffers && p.discountPercent <= 0) continue;
      if (!matchesPriceAndStock(p)) continue;
      const pColIds = productCollectionsMap.get(p.id) || [];
      if (selectedCollectionId !== 'all' && !pColIds.includes(selectedCollectionId)) continue;
      if (searchTokens.length > 0 && scoreProductQuery(p, searchTokens) === 0) continue;
      total += 1;
      counts.set(p.categoryId, (counts.get(p.categoryId) || 0) + 1);
    }
    return {total, counts};
  }, [
    products,
    onlyOffers,
    matchesPriceAndStock,
    productCollectionsMap,
    selectedCollectionId,
    searchTokens,
    scoreProductQuery,
  ]);

  const quickCharacterTopics = useMemo(() => {
    const freq = new Map<string, number>();
    for (const p of products) {
      if (p.stock <= 0 || p.status === 'agotado') continue;
      for (const ch of p.characters || []) {
        const clean = ch.trim();
        if (clean.length >= 2) {
          freq.set(clean, (freq.get(clean) || 0) + 1);
        }
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([name]) => name);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const seenIds = new Set<string>();
    const scoredList: {product: PublicProduct; score: number}[] = [];

    for (const p of products) {
      if (seenIds.has(p.id)) continue;
      seenIds.add(p.id);
      if (onlyOffers && p.discountPercent <= 0) continue;
      if (!matchesPriceAndStock(p)) continue;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) continue;
      if (selectedSubcategory !== 'all' && p.subcategory !== selectedSubcategory) continue;
      const pColIds = productCollectionsMap.get(p.id) || [];
      if (selectedCollectionId !== 'all' && !pColIds.includes(selectedCollectionId)) continue;
      const score = scoreProductQuery(p, searchTokens);
      if (score === 0) continue;
      scoredList.push({product: p, score});
    }

    return scoredList
      .sort((aEntry, bEntry) => {
        const a = aEntry.product;
        const b = bEntry.product;
        if (sortBy === 'price_asc') {
          return (
            getDiscountedPrice(a.salePrice, a.discountPercent) -
            getDiscountedPrice(b.salePrice, b.discountPercent)
          );
        }
        if (sortBy === 'price_desc') {
          return (
            getDiscountedPrice(b.salePrice, b.discountPercent) -
            getDiscountedPrice(a.salePrice, a.discountPercent)
          );
        }
        if (sortBy === 'newest') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        if (searchTokens.length > 0 && bEntry.score !== aEntry.score) {
          return bEntry.score - aEntry.score;
        }
        const aInStock = a.stock > 0 ? 1 : 0;
        const bInStock = b.stock > 0 ? 1 : 0;
        if (bInStock !== aInStock) return bInStock - aInStock;
        return Number(b.isFeatured) - Number(a.isFeatured);
      })
      .map((entry) => entry.product);
  }, [
    products,
    productCollectionsMap,
    searchTokens,
    scoreProductQuery,
    matchesPriceAndStock,
    selectedCategoryId,
    selectedSubcategory,
    selectedCollectionId,
    sortBy,
    onlyOffers,
  ]);

  const handleSeasonModeImmediate = useCallback((mode: SeasonalThemeMode) => {
    setPreviewSeason(null);
    setStorefront((prev) => {
      if (!prev) return prev;
      const next: StorefrontData = {
        ...prev,
        settings: {
          ...prev.settings,
          seasonalTheme: mode,
        },
      };
      saveOfflineStorefront(next).catch(() => {});
      return next;
    });
  }, []);

  const handleActivateSeasonalMode = useCallback(
    async (mode: SeasonalThemeMode) => {
      const prevSettings = storefrontRef.current?.settings;
      handleSeasonModeImmediate(mode);
      const targetMeta = getSeasonalThemeMeta(resolveSeasonalTheme(mode));
      if (!prevSettings) return;
      try {
        await saveAdminStoreSettings({
          ...prevSettings,
          seasonalTheme: mode,
        });
        showToast(
          mode === 'auto'
            ? `Modo automático activo (${targetMeta.label})`
            : `Celebración "${targetMeta.label}" fijada en la tienda`
        );
        loadData().catch(() => {});
      } catch {
        showToast(
          `Vista "${targetMeta.label}" aplicada en pantalla (conéctate para guardar en la nube)`
        );
      }
    },
    [handleSeasonModeImmediate, loadData, showToast]
  );

  const handlePreviewSeason = useCallback((season: ResolvedSeason) => {
    setPreviewSeason(season);
    setActiveView('inicio');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const isAdmin = isStaffRole(user?.role);
  const isStoreBootReady = Boolean(storefront && settings && !loading);
  const configuredSeasonalMode: SeasonalThemeMode = normalizeSeasonalMode(settings?.seasonalTheme);
  const configuredSeason = useMemo(
    () => resolveSeasonalTheme(configuredSeasonalMode),
    [configuredSeasonalMode]
  );
  const resolvedSeason = isAdmin && previewSeason ? previewSeason : configuredSeason;
  const seasonMeta = useMemo(() => getSeasonalThemeMeta(resolvedSeason), [resolvedSeason]);
  const effectiveMascotUrl = useMemo(
    () => resolveSeasonalMascotUrl(settings?.mascotUrl, resolvedSeason),
    [settings?.mascotUrl, resolvedSeason]
  );

  useEffect(() => {
    if (!isAdmin) {
      setCalendarModalOpen(false);
      setPreviewSeason(null);
    }
  }, [isAdmin]);

  useEffect(() => {
    document.documentElement.dataset.season = resolvedSeason;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', seasonMeta.themeColor);
    }
    const rawLogo = getCrispLogoUrl(settings?.logoUrl, true);
    const iconKey = `${resolvedSeason}::${rawLogo || ''}`;
    if (lastAppliedIconKeyRef.current === iconKey) return;
    lastAppliedIconKeyRef.current = iconKey;

    if (rawLogo && rawLogo.startsWith('ngmedia://')) {
      let cancelled = false;
      resolveMediaUrl(rawLogo)
        .then((resolved) => {
          if (!cancelled) {
            applySeasonalAppIcon(resolvedSeason, resolved || undefined);
          }
        })
        .catch(() => {
          if (!cancelled) {
            applySeasonalAppIcon(resolvedSeason, undefined);
          }
        });
      return () => {
        cancelled = true;
      };
    }
    applySeasonalAppIcon(resolvedSeason, rawLogo || undefined);
  }, [resolvedSeason, seasonMeta.themeColor, settings?.logoUrl]);

  useEffect(() => {
    setVisibleCatalogCount(24);
  }, [
    activeView,
    searchQuery,
    selectedCategoryId,
    selectedSubcategory,
    selectedCollectionId,
    sortBy,
    onlyOffers,
    onlyInStock,
    priceBracket,
  ]);

  useEffect(() => {
    if (activeView !== 'catalogo' && activeView !== 'ofertas') return;
    const target = catalogLoadMoreRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCatalogCount((curr) => curr + 24);
        }
      },
      {rootMargin: '420px'}
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [activeView, visibleCatalogCount]);

  const welcomeSplashNode = (
    <WelcomeSplash
      visible={showWelcomeSplash && !(loadError && !storefront)}
      isStoreReady={isStoreBootReady}
      logoUrl={settings?.logoUrl}
      storeName={settings?.storeName || 'Nissy Glow'}
      season={resolvedSeason}
      tagline={seasonMeta.splashTagline}
      seasonKicker={seasonMeta.heroKicker}
      onFinish={handleFinishSplash}
    />
  );

  if ((loading && !storefront) || !storefront || !settings) {
    if (!showBootLoader && !loadError) {
      return (
        <>
          {welcomeSplashNode}
          <div className="min-h-screen bg-[var(--ng-bg)]" />
        </>
      );
    }
    return (
      <>
        {welcomeSplashNode}
        <MascotLoadingScreen
          error={loadError || undefined}
          onRetry={() => initialBootstrap()}
          onSkip={enterStoreImmediately}
        />
      </>
    );
  }

  const activeBanner = settings.banners.find((b) => b.active) || settings.banners[0];
  const featuredProducts = products.filter((p) => p.isFeatured).slice(0, 6);
  const newProducts = products
    .filter((p) => p.isNew && p.condition !== 'segunda_mano' && p.categoryId !== 'cat-calzado')
    .slice(0, 3);
  const offerProducts = products.filter((p) => p.discountPercent > 0);
  const favoriteProducts = products.filter((p) => activeFavorites.includes(p.id));
  const selectedCategoryObj = categories.find((c) => c.id === selectedCategoryId);
  const selectedCollectionObj = collections.find((c) => c.id === selectedCollectionId);
  const activeCollections = collections.filter((c) => c.active !== false);
  const totalCartUnits = cart.reduce((sum, i) => sum + i.quantity, 0);
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  return (
    <>
      {welcomeSplashNode}
      {isShowingFullScreenAuth && !showWelcomeSplash && (
        <FullScreenAuthView
          storeName={settings.storeName}
          logoUrl={settings.logoUrl}
          mascotUrl={effectiveMascotUrl}
          season={resolvedSeason}
          onSignedIn={handleFullScreenSignedIn}
          onContinueAsGuest={handleDismissFullScreenAuth}
        />
      )}
      <div className="relative min-h-screen flex flex-col bg-[var(--ng-bg)] text-[var(--ng-ink)] pb-20 md:pb-0">
      <SeasonalBackdropPattern season={resolvedSeason} />
      <SeasonalAtmosphere season={resolvedSeason} />
      <StoreHeader
        storeName={settings.storeName}
        logoUrl={settings.logoUrl}
        season={resolvedSeason}
        activeView={activeView}
        onNavigate={handleNavigate}
        cartCount={totalCartUnits}
        favoritesCount={activeFavorites.length}
        onOpenCart={() => setCartOpen(true)}
        user={user}
        unreadNotificationsCount={unreadNotificationsCount}
        onOpenNotifications={() => setNotifDrawerOpen(true)}
      />

      <main className="relative z-10 flex-1">
        {isAdmin && previewSeason && (
          <div className="border-b border-[var(--ng-gold-border)] bg-[var(--ng-tint)]">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--ng-ink)]">
                <Sparkles className="w-4 h-4 text-[var(--ng-accent)] shrink-0" />
                <span>
                  Vista previa del calendario:{' '}
                  <strong className="text-[var(--ng-accent)]">{seasonMeta.label}</strong>
                  {seasonMeta.dateNote ? ` · ${seasonMeta.dateNote}` : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalendarModalOpen(true)}
                  className="rounded-lg border border-[var(--ng-border-strong)] bg-white px-2.5 py-1.5 font-semibold text-[var(--ng-ink)] hover:border-[var(--ng-accent)] cursor-pointer"
                >
                  Cambiar fecha
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleActivateSeasonalMode(previewSeason)}
                    className="rounded-lg bg-[var(--ng-accent)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--ng-accent-hover)] cursor-pointer"
                  >
                    Fijar en la tienda
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewSeason(null)}
                  className="rounded-lg border border-[var(--ng-gold-border)] bg-white px-2.5 py-1.5 font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] cursor-pointer"
                >
                  Salir vista previa
                </button>
              </div>
            </div>
          </div>
        )}
        {recentCompletedOrder && !checkoutOpen && (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-4">
            <div
              role="status"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#C5E3D2] bg-[#F3FBF6] p-4 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#266B48] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-[#1F4E35]">
                  <div className="font-semibold">
                    ¡Tu pedido <span className="font-mono">{recentCompletedOrder.referenceCode}</span> se realizó con éxito!
                  </div>
                  <p className="mt-0.5 text-xs text-[#346A4D]">
                    Estado: <strong>{ORDER_STATUS_LABELS[recentCompletedOrder.status]}</strong> · Total:{' '}
                    <strong className="font-mono">{formatLempiras(recentCompletedOrder.total)}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => handleNavigate('cuenta')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#266B48] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E563A] cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>Ver mi pedido</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRecentCompletedOrder(null)}
                  aria-label="Cerrar aviso de pedido"
                  className="p-2 rounded-lg text-[#346A4D] hover:bg-[#E1F3E8] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
        {/* ==================== VIEW: INICIO ==================== */}
        {activeView === 'inicio' && (
          <div className="space-y-14 pb-12">
            {/* Hero Section */}
            <section
              className="border-b border-[var(--ng-border)]"
              style={{
                background:
                  'linear-gradient(180deg, color-mix(in srgb, var(--ng-tint) 62%, transparent) 0%, color-mix(in srgb, var(--ng-bg) 28%, transparent) 100%)',
              }}
            >
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
                        {seasonMeta.heroKicker}
                      </span>
                      <SeasonalCornerFlourish season={resolvedSeason} className="w-20 h-7 shrink-0" />
                    </div>

                    <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-[var(--ng-ink)] text-balance leading-[1.08]">
                      {activeBanner?.title || seasonMeta.heroSeasonalSubtitle}
                    </h1>

                    <p className="text-base sm:text-lg text-[var(--ng-muted)] leading-relaxed max-w-xl">
                      {settings.welcomeMessage}
                    </p>

                    {/* Search Bar with Instant Results */}
                    <div className="relative max-w-lg">
                      <form
                        data-tour="hero-search"
                        onSubmit={(e) => {
                          e.preventDefault();
                          setHeroSearchOpen(false);
                          setActiveView('catalogo');
                        }}
                        className="flex gap-2"
                      >
                        <div className="relative flex-1">
                          <Search className="w-4 h-4 text-[#8E7A80] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="search"
                            value={searchQuery}
                            onFocus={() => setHeroSearchOpen(true)}
                            onBlur={() => window.setTimeout(() => setHeroSearchOpen(false), 160)}
                            onChange={(e) => {
                              setSearchQuery(e.target.value);
                              setHeroSearchOpen(true);
                            }}
                            placeholder="Buscar maquillaje, Kuromi, skincare, hogar..."
                            className="w-full rounded-xl border border-[var(--ng-border-strong)] bg-white pl-10 pr-9 py-3 text-sm text-[var(--ng-ink)] placeholder:text-[#8E7A80] focus:border-[var(--ng-accent)] focus:outline-none"
                          />
                          {searchQuery && (
                            <button
                              type="button"
                              aria-label="Limpiar búsqueda"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setSearchQuery('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#8E7A80] hover:text-[var(--ng-ink)] cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                        <button
                          type="submit"
                          className="rounded-xl bg-[var(--ng-accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--ng-accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Buscar
                        </button>
                      </form>

                      {heroSearchOpen && searchTokens.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-2 z-30 rounded-2xl border border-[var(--ng-border)] bg-white shadow-xl overflow-hidden">
                          {instantSearchResults.length === 0 ? (
                            <div className="px-4 py-3 text-xs text-[var(--ng-muted)]">
                              No encontramos coincidencias para "{searchQuery.trim()}".
                            </div>
                          ) : (
                            <>
                              <div className="divide-y divide-[var(--ng-border)]/70">
                                {instantSearchResults.slice(0, 5).map((item) => {
                                  const catName =
                                    categories.find((c) => c.id === item.categoryId)?.name || 'Catálogo';
                                  const effPrice = getDiscountedPrice(item.salePrice, item.discountPercent);
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => {
                                        setHeroSearchOpen(false);
                                        setDetailProduct(item);
                                      }}
                                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[var(--ng-tint)]/60 transition-colors cursor-pointer"
                                    >
                                      <div className="w-10 h-10 rounded-lg overflow-hidden border border-[var(--ng-border)] bg-[var(--ng-tint)] shrink-0">
                                        <SmartImage
                                          src={item.images[0] || HERO_FALLBACK_IMAGE}
                                          alt={item.name}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-semibold text-[var(--ng-ink)] truncate">
                                          {item.name}
                                        </div>
                                        <div className="text-[11px] text-[var(--ng-muted)] truncate">
                                          {catName}
                                          {item.stock <= 0 ? ' · Agotado' : ''}
                                        </div>
                                      </div>
                                      <div className="text-xs font-semibold text-[var(--ng-accent)] font-mono tabular-nums shrink-0">
                                        {item.priceOnConsult ? 'Consulta' : formatLempiras(effPrice)}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setHeroSearchOpen(false);
                                  setActiveView('catalogo');
                                }}
                                className="w-full border-t border-[var(--ng-border)] bg-[var(--ng-tint)]/55 px-4 py-2.5 text-xs font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint)] text-center cursor-pointer"
                              >
                                Ver los {instantSearchResults.length} resultados en el catálogo
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleNavigate('catalogo')}
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--ng-secondary)] px-5 py-3 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <span>{activeBanner?.ctaText || 'Ver todo el catálogo'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('comunidad')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ng-gold-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint)] transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[var(--ng-accent)]" />
                        <span>Unboxing y Reseñas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNavigate('contacto')}
                        className="rounded-xl border border-[var(--ng-border-strong)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ng-muted)] hover:bg-[var(--ng-tint)] transition-colors cursor-pointer"
                      >
                        Contáctanos
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenTourFromInicio}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] px-4 py-3 text-sm font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[var(--ng-accent)]" />
                        <span>Guía / Instrucciones</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setCalendarModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--ng-gold-border)] bg-white px-4 py-3 text-sm font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint)] transition-colors cursor-pointer"
                        >
                          <Calendar className="w-4 h-4 text-[var(--ng-accent)]" />
                          <span>Calendario festivo</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-[var(--ng-gold-border)]/70 bg-[var(--ng-tint)] shadow-xs">
                      <SmartImage
                        src={activeBanner?.imageUrl || HERO_FALLBACK_IMAGE}
                        alt={activeBanner?.title || 'Colección Nissy Glow'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {resolvedSeason !== 'clasico' && (
                        <>
                          <SeasonalHeroVignette season={resolvedSeason} />
                          <div className="absolute bottom-3 left-3 max-w-[calc(100%-156px)] rounded-lg bg-[var(--ng-bg)]/95 border border-[var(--ng-gold-border)]/70 px-3 py-1.5 text-xs font-medium text-[var(--ng-ink)] shadow-xs">
                            <span className="font-semibold text-[var(--ng-accent)]">{seasonMeta.shortTag}</span>
                            <span className="mx-1.5 text-[var(--ng-gold)]">·</span>
                            <span>{seasonMeta.heroSeasonalSubtitle}</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Mascot Welcome & Quantity Promotions */}
            <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <MascotGuide
                src={effectiveMascotUrl}
                badge={seasonMeta.mascotBadge}
                title={seasonMeta.mascotTitle}
                onMascotClick={() => setAssistantOpen(true)}
                message={
                  storefront.quantityPromos.length > 0
                    ? `Promoción activa: ${storefront.quantityPromos[0].name} (${storefront.quantityPromos[0].discountPercent}% de descuento desde ${storefront.quantityPromos[0].minQuantity} unidades). Pregúntame lo que necesites sobre productos o envíos.`
                    : '¿Buscas algo especial? Puedo recomendarte productos, agregarlos directo a tu carrito, guardar tus favoritos y ayudarte a revisar tus pedidos.'
                }
                action={
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAssistantOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ng-secondary)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[var(--ng-gold)]" />
                      <span>Charlar con Nissy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openNissyWithPrompt(
                          'Ayúdame a elegir un regalo bonito. Pregúntame para quién es y recomiéndame opciones reales.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ng-gold-border)] bg-[var(--ng-bg)] px-3 py-2 text-xs font-semibold text-[var(--ng-ink)] hover:border-[var(--ng-accent)] cursor-pointer"
                    >
                      <span>🎁 Elegir regalo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openNissyWithPrompt(
                          '¿Qué productos populares o de personajes lindos me recomiendas hoy?'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ng-gold-border)] bg-[var(--ng-bg)] px-3 py-2 text-xs font-semibold text-[var(--ng-ink)] hover:border-[var(--ng-accent)] cursor-pointer"
                    >
                      <span>✨ Recomiéndame algo</span>
                    </button>
                    {offerProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleNavigate('ofertas')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ng-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--ng-accent-hover)] cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Ver ofertas ({offerProducts.length})</span>
                      </button>
                    )}
                    <PWAInstallButton />
                  </div>
                }
              />
            </section>

            {/* May 5th Anniversary Celebration Discounts & Coupons Strip */}
            {resolvedSeason === 'aniversario' && (
              <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div
                  className="rounded-2xl border border-[var(--ng-gold-border)] p-5 sm:p-6 shadow-xs space-y-4"
                  style={{
                    background:
                      'linear-gradient(135deg, var(--ng-tint) 0%, var(--ng-bg) 55%, var(--ng-tint-soft) 100%)',
                  }}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
                        Celebración Especial · 5 de Mayo
                      </div>
                      <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[var(--ng-ink)]">
                        ¡Descuentos y Cupones de Aniversario Nissy Glow!
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--ng-muted)]">
                        Además disfruta automáticamente{' '}
                        <strong className="text-[var(--ng-accent-ink)]">
                          {ANNIVERSARY_QUANTITY_PROMO.discountPercent}% de descuento adicional
                        </strong>{' '}
                        llevando {ANNIVERSARY_QUANTITY_PROMO.minQuantity} o más productos en tu carrito.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('ofertas')}
                      className="rounded-xl bg-[var(--ng-accent)] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[var(--ng-accent-hover)] self-start md:self-center shrink-0 cursor-pointer"
                    >
                      Ver ofertas de aniversario
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ANNIVERSARY_COUPONS.map((cup) => {
                      const isApplied = couponCode === cup.code;
                      return (
                        <div
                          key={cup.code}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[var(--ng-gold-border)] bg-white px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[var(--ng-accent)]">
                                {cup.code}
                              </span>
                              <span className="rounded-md bg-[var(--ng-tint-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ng-accent-ink)]">
                                {cup.badge}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--ng-muted)]">{cup.headline}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCouponCode(cup.code);
                              setToastMsg(`Cupón ${cup.code} listo en tu carrito.`);
                            }}
                            className={`rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              isApplied
                                ? 'bg-[#266B48] text-white'
                                : 'border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)]'
                            }`}
                          >
                            {isApplied ? 'Aplicado' : 'Aplicar cupón'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* Categories Strip */}
            <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-3xl font-semibold text-[var(--ng-ink)]">
                    Explora por categorías
                  </h2>
                  <p className="text-sm text-[var(--ng-muted)] mt-1">
                    Belleza, cuidado personal, accesorios, hogar y más.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('catalogo')}
                  className="text-xs font-semibold text-[var(--ng-accent)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Ver todas
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-2">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId(cat.id);
                      setSelectedSubcategory('all');
                      setSelectedCollectionId('all');
                      setOnlyOffers(false);
                      setActiveView('catalogo');
                    }}
                    className="rounded-xl border border-[var(--ng-border)] bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-[var(--ng-ink)] hover:border-[var(--ng-accent)] hover:bg-[var(--ng-tint)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </section>

            {/* Featured Collection Grid */}
            <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="font-editorial text-3xl font-semibold text-[#2D2226]">
                    {featuredProducts.length > 0 ? 'Productos destacados' : 'Nuestros productos'}
                  </h2>
                  <p className="text-sm text-[#6E5A61] mt-1">
                    Selección recomendada disponible para entrega inmediata.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleNavigate('catalogo')}
                  className="text-xs font-semibold text-[var(--ng-accent)] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Explorar catálogo
                </button>
              </div>

              {(featuredProducts.length > 0 ? featuredProducts : products.slice(0, 6)).length === 0 ? (
                <div className="rounded-2xl border border-[var(--ng-border)] bg-white p-10 text-center text-sm text-[var(--ng-muted)]">
                  Aún no hay productos publicados en la tienda.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {(featuredProducts.length > 0 ? featuredProducts : products.slice(0, 6)).map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      category={categoryByIdMap.get(product.categoryId)}
                      isFavorite={activeFavoritesSet.has(product.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onAddToCart={handleAddOneToCart}
                      onSelect={setDetailProduct}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* New Arrivals */}
            {newProducts.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <h2 className="font-editorial text-3xl font-semibold text-[var(--ng-ink)]">
                      Recién llegados
                    </h2>
                    <p className="text-sm text-[var(--ng-muted)] mt-1">
                      Novedades incorporadas recientemente a la tienda.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {newProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      category={categoryByIdMap.get(product.categoryId)}
                      isFavorite={activeFavoritesSet.has(product.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onAddToCart={handleAddOneToCart}
                      onSelect={setDetailProduct}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Community Showcase (Unboxing, Routines & Reviews) */}
            <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div
                className="rounded-2xl border border-[var(--ng-border)] p-6 sm:p-8 space-y-5"
                style={{
                  background: 'linear-gradient(135deg, var(--ng-tint) 0%, var(--ng-bg) 100%)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
                      <Camera className="w-3.5 h-3.5" />
                      <span>Comunidad Nissy Glow</span>
                    </div>
                    <h2 className="font-editorial text-3xl font-semibold text-[var(--ng-ink)] mt-1">
                      Unboxing, rutinas y reseñas
                    </h2>
                    <p className="text-sm text-[var(--ng-muted)] mt-1">
                      Mira fotos reales de pedidos recibidos, rutinas de belleza y opiniones sobre la tienda.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNavigate('comunidad')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--ng-accent)] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--ng-accent-hover)] self-start sm:self-auto cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {communityPosts.length > 0
                        ? `Explorar comunidad (${communityPosts.length})`
                        : 'Subir mi primer unboxing'}
                    </span>
                  </button>
                </div>

                {communityPosts.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {communityPosts.slice(0, 3).map((post) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => handleNavigate('comunidad')}
                        className="text-left rounded-xl border border-[var(--ng-border)] bg-white p-4 space-y-2.5 hover:border-[var(--ng-accent)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 rounded-full overflow-hidden border border-[var(--ng-gold-border)] bg-[var(--ng-tint-soft)] flex items-center justify-center text-xs font-semibold text-[var(--ng-accent)] shrink-0">
                              {post.authorAvatar ? (
                                <SmartImage
                                  src={post.authorAvatar}
                                  alt={post.authorName}
                                  className="w-full h-full object-cover"
                                  fallback={<span>{post.authorName.slice(0, 1).toUpperCase()}</span>}
                                />
                              ) : (
                                <span>{post.authorName.slice(0, 1).toUpperCase()}</span>
                              )}
                            </div>
                            <span className="text-xs font-semibold text-[var(--ng-ink)] truncate">
                              {post.authorName}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--ng-gold)] shrink-0">
                            <Star className="w-3 h-3 fill-[var(--ng-gold)] text-[var(--ng-gold)]" />
                            {post.rating}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[var(--ng-ink)] truncate">
                          {post.title}
                        </div>
                        <p className="text-xs text-[var(--ng-muted)] line-clamp-2">{post.content}</p>
                        {post.images[0] && (
                          <div className="h-28 w-full rounded-lg overflow-hidden border border-[var(--ng-border)] bg-[var(--ng-tint)]">
                            <SmartImage
                              src={post.images[0]}
                              alt={post.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Personalized Seasonal Greeting at bottom of Home */}
            <SeasonalBottomGreeting
              season={resolvedSeason}
              storeName={settings.storeName}
              userName={user?.nickname?.trim() || user?.name?.split(' ')[0]}
              onExplore={() => handleNavigate('catalogo')}
            />
          </div>
        )}

        {/* ==================== VIEW: CATÁLOGO / OFERTAS ==================== */}
        {(activeView === 'catalogo' || activeView === 'ofertas') && (
          <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-5">
            <div className="space-y-4 border-b border-[#EFE3E6] pb-5">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h1 className="font-editorial text-4xl font-semibold text-[#2D2226]">
                    {onlyOffers ? 'Ofertas especiales' : 'Catálogo completo'}
                  </h1>
                  <p className="text-sm text-[#6E5A61] mt-1 tabular-nums">
                    {filteredProducts.length}{' '}
                    {filteredProducts.length === 1 ? 'producto encontrado' : 'productos encontrados'}
                  </p>
                </div>

                <div className="relative w-full md:w-80">
                  <Search className="w-4 h-4 text-[#9C868E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar producto, personaje, marca o código..."
                    className="w-full rounded-xl border border-[#E2D4D8] bg-white pl-10 pr-9 py-2.5 text-sm text-[var(--ng-ink)] placeholder:text-[#8E7A80] focus:border-[var(--ng-accent)] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      aria-label="Limpiar búsqueda"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#8E7A80] hover:text-[var(--ng-ink)] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Filter & Sort Controls Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                {activeCollections.length > 0 && (
                  <select
                    aria-label="Filtrar por colección"
                    value={selectedCollectionId}
                    onChange={(e) => setSelectedCollectionId(e.target.value)}
                    className="rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs sm:text-sm text-[var(--ng-ink)]"
                  >
                    <option value="all">Todas las colecciones</option>
                    {activeCollections.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.name}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  aria-label="Filtrar por presupuesto"
                  value={priceBracket}
                  onChange={(e) => setPriceBracket(e.target.value as typeof priceBracket)}
                  className="rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs sm:text-sm text-[var(--ng-ink)]"
                >
                  <option value="all">Cualquier precio</option>
                  <option value="under250">Hasta L 250</option>
                  <option value="250to500">L 250 – L 500</option>
                  <option value="over500">Más de L 500</option>
                </select>

                <select
                  aria-label="Ordenar productos"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs sm:text-sm text-[var(--ng-ink)]"
                >
                  <option value="featured">
                    {searchTokens.length > 0 ? 'Más relevantes' : 'Destacados'}
                  </option>
                  <option value="newest">Más recientes</option>
                  <option value="price_asc">Menor precio</option>
                  <option value="price_desc">Mayor precio</option>
                </select>

                <button
                  type="button"
                  onClick={() => setOnlyInStock((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                    onlyInStock
                      ? 'bg-[var(--ng-secondary)] border-[var(--ng-secondary)] text-white'
                      : 'bg-white border-[#E2D4D8] text-[var(--ng-muted)] hover:border-[var(--ng-accent)]'
                  }`}
                >
                  {onlyInStock && <Check className="w-3.5 h-3.5" />}
                  <span>Solo disponibles</span>
                </button>

                {activeView === 'catalogo' && (
                  <button
                    type="button"
                    onClick={() => setOnlyOffers((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                      onlyOffers
                        ? 'bg-[var(--ng-accent)] border-[var(--ng-accent)] text-white'
                        : 'bg-white border-[#E2D4D8] text-[var(--ng-muted)] hover:border-[var(--ng-accent)]'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" />
                    <span>En oferta</span>
                  </button>
                )}
              </div>
            </div>

            {onlyOffers && resolvedSeason === 'aniversario' && (
              <div className="rounded-2xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-widest text-[var(--ng-accent)]">
                    Aniversario · 5 de Mayo
                  </div>
                  <p className="text-sm font-medium text-[var(--ng-ink)]">
                    Activa el cupón <span className="font-mono font-bold text-[var(--ng-accent)]">NISSY5MAYO</span> para{' '}
                    <strong>15% de descuento extra</strong> o <span className="font-mono font-bold text-[var(--ng-accent)]">GLOW5ANIV</span> (L 100 OFF desde L 600).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {ANNIVERSARY_COUPONS.map((cup) => (
                    <button
                      key={cup.code}
                      type="button"
                      onClick={() => {
                        setCouponCode(cup.code);
                        setToastMsg(`Cupón ${cup.code} aplicado a tu carrito.`);
                      }}
                      className={`rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        couponCode === cup.code
                          ? 'bg-[#266B48] text-white'
                          : 'bg-[var(--ng-accent)] text-white hover:bg-[var(--ng-accent-hover)]'
                      }`}
                    >
                      {couponCode === cup.code ? `${cup.code} aplicado` : `Aplicar ${cup.code}`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category filter bar with product counts */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId('all');
                    setSelectedSubcategory('all');
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    selectedCategoryId === 'all'
                      ? 'bg-[var(--ng-accent)] text-white'
                      : 'border border-[var(--ng-border)] bg-white text-[var(--ng-muted)] hover:border-[var(--ng-accent)]'
                  }`}
                >
                  Todas ({categoryCounts.total})
                </button>
                {categories.map((cat) => {
                  const catCount = categoryCounts.counts.get(cat.id) || 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(cat.id);
                        setSelectedSubcategory('all');
                      }}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        selectedCategoryId === cat.id
                          ? 'bg-[var(--ng-accent)] text-white'
                          : 'border border-[var(--ng-border)] bg-white text-[var(--ng-muted)] hover:border-[var(--ng-accent)]'
                      }`}
                    >
                      {cat.name} ({catCount})
                    </button>
                  );
                })}
              </div>

              {selectedCategoryObj && selectedCategoryObj.subcategories.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedSubcategory('all')}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                      selectedSubcategory === 'all'
                        ? 'bg-[var(--ng-secondary)] text-white'
                        : 'bg-[var(--ng-tint)] text-[var(--ng-muted)]'
                    }`}
                  >
                    Todas las subcategorías
                  </button>
                  {selectedCategoryObj.subcategories.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSelectedSubcategory(sub)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                        selectedSubcategory === sub
                          ? 'bg-[var(--ng-secondary)] text-white'
                          : 'bg-[var(--ng-tint)] text-[var(--ng-muted)]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              )}

              {quickCharacterTopics.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <span className="text-[11px] font-medium text-[var(--ng-muted)] whitespace-nowrap shrink-0">
                    Populares:
                  </span>
                  {quickCharacterTopics.map((topic) => {
                    const isActive =
                      normalizeSearchText(searchQuery) === normalizeSearchText(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => {
                          if (isActive) {
                            setSearchQuery('');
                          } else {
                            setSearchQuery(topic);
                            setSelectedCategoryId('all');
                            setSelectedSubcategory('all');
                          }
                        }}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[var(--ng-tint-soft)] border-[var(--ng-accent)] text-[var(--ng-accent-ink)]'
                            : 'bg-white border-[var(--ng-border)] text-[var(--ng-muted)] hover:border-[var(--ng-accent)]'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {(searchQuery.trim() ||
              selectedCategoryId !== 'all' ||
              selectedSubcategory !== 'all' ||
              selectedCollectionId !== 'all' ||
              onlyInStock ||
              priceBracket !== 'all' ||
              (activeView === 'catalogo' && onlyOffers)) && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--ng-border)]/70 py-2.5 text-xs text-[var(--ng-muted)]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium text-[var(--ng-ink)]">Filtros activos:</span>
                  {searchQuery.trim() && <span>Búsqueda “{searchQuery.trim()}”</span>}
                  {selectedCategoryObj && (
                    <span>
                      {searchQuery.trim() ? '· ' : ''}
                      {selectedCategoryObj.name}
                      {selectedSubcategory !== 'all' ? ` / ${selectedSubcategory}` : ''}
                    </span>
                  )}
                  {selectedCollectionObj && (
                    <span>· Colección: {selectedCollectionObj.name}</span>
                  )}
                  {priceBracket !== 'all' && (
                    <span>
                      ·{' '}
                      {priceBracket === 'under250'
                        ? 'Hasta L 250'
                        : priceBracket === '250to500'
                        ? 'L 250 – L 500'
                        : 'Más de L 500'}
                    </span>
                  )}
                  {onlyInStock && <span>· Solo disponibles</span>}
                  {onlyOffers && activeView === 'catalogo' && <span>· En oferta</span>}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategoryId('all');
                    setSelectedSubcategory('all');
                    setSelectedCollectionId('all');
                    setOnlyInStock(false);
                    setPriceBracket('all');
                    if (activeView === 'catalogo') setOnlyOffers(false);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--ng-accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Limpiar todo</span>
                </button>
              </div>
            )}

            {selectedCollectionObj && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--ng-border)] bg-[var(--ng-tint)]/60 px-4 py-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 mt-1"
                    style={{backgroundColor: selectedCollectionObj.accentColor || 'var(--ng-accent)'}}
                  />
                  <div>
                    <div className="text-sm font-semibold text-[var(--ng-ink)]">
                      Colección: {selectedCollectionObj.name}
                    </div>
                    {selectedCollectionObj.description && (
                      <p className="text-xs text-[var(--ng-muted)] mt-0.5">
                        {selectedCollectionObj.description}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId('all')}
                  className="self-start sm:self-center inline-flex items-center gap-1 rounded-lg border border-[var(--ng-border-strong)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ng-ink)] hover:bg-[var(--ng-tint)] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Quitar filtro</span>
                </button>
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--ng-border)] bg-white p-10 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-[var(--ng-gold)] mx-auto" />
                <p className="text-sm text-[var(--ng-muted)]">
                  No encontramos productos con los filtros seleccionados.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {searchQuery.trim() &&
                    (selectedCategoryId !== 'all' || selectedCollectionId !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategoryId('all');
                          setSelectedSubcategory('all');
                          setSelectedCollectionId('all');
                        }}
                        className="rounded-lg bg-[var(--ng-accent)] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Buscar “{searchQuery.trim()}” en todo el catálogo
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryId('all');
                      setSelectedSubcategory('all');
                      setSelectedCollectionId('all');
                      setOnlyInStock(false);
                      setPriceBracket('all');
                      if (activeView === 'catalogo') setOnlyOffers(false);
                    }}
                    className="rounded-lg border border-[var(--ng-gold-border)] px-4 py-2 text-xs font-semibold text-[var(--ng-accent-ink)] cursor-pointer"
                  >
                    Restablecer filtros
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.slice(0, visibleCatalogCount).map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      category={categoryByIdMap.get(product.categoryId)}
                      isFavorite={activeFavoritesSet.has(product.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onAddToCart={handleAddOneToCart}
                      onSelect={setDetailProduct}
                    />
                  ))}
                </div>
                {filteredProducts.length > visibleCatalogCount && (
                  <div ref={catalogLoadMoreRef} className="pt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCatalogCount((curr) => curr + 24)}
                      className="rounded-xl border border-[var(--ng-gold-border)] bg-[var(--ng-tint)] px-6 py-2.5 text-xs sm:text-sm font-semibold text-[var(--ng-accent-ink)] hover:bg-[var(--ng-tint-soft)] cursor-pointer"
                    >
                      Mostrar más productos ({filteredProducts.length - visibleCatalogCount} restantes)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* ==================== VIEW: FAVORITOS ==================== */}
        {activeView === 'favoritos' && (
          <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <div className="border-b border-[var(--ng-border)] pb-5">
              <h1 className="font-editorial text-4xl font-semibold text-[var(--ng-ink)]">
                Tus Favoritos ({favoriteProducts.length})
              </h1>
              <p className="text-sm text-[var(--ng-muted)] mt-1">
                Guarda los artículos que más te gustan para encontrarlos rápidamente.
              </p>
            </div>

            {favoriteProducts.length === 0 ? (
              <div className="rounded-2xl border border-[var(--ng-border)] bg-white p-10 text-center space-y-4">
                <Heart className="w-10 h-10 text-[var(--ng-border-strong)] mx-auto" />
                <p className="text-sm text-[var(--ng-muted)]">
                  Aún no has marcado productos como favoritos.
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigate('catalogo')}
                  className="rounded-xl bg-[var(--ng-accent)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--ng-accent-hover)] cursor-pointer"
                >
                  Explorar productos
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {favoriteProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    category={categoryByIdMap.get(product.categoryId)}
                    isFavorite={true}
                    onToggleFavorite={handleToggleFavorite}
                    onAddToCart={handleAddOneToCart}
                    onSelect={setDetailProduct}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ==================== VIEW: COMUNIDAD ==================== */}
        {activeView === 'comunidad' && (
          <CommunityView
            posts={communityPosts}
            likedPostIds={likedPostIds}
            products={products}
            user={user}
            mascotUrl={effectiveMascotUrl}
            initialProductForComposer={communityPreselectedProduct}
            onClearInitialProduct={() => setCommunityPreselectedProduct(null)}
            onUserUpdated={handleUserUpdated}
            onPostsUpdated={setCommunityPosts}
            onLikesUpdated={setLikedPostIds}
            onSelectProduct={setDetailProduct}
          />
        )}

        {/* ==================== VIEW: CONTÁCTANOS ==================== */}
        {activeView === 'contacto' && (
          <ContactView settings={settings} user={user} mascotUrl={effectiveMascotUrl} />
        )}

        {/* ==================== VIEW: MI CUENTA ==================== */}
        {activeView === 'cuenta' && (
          <AccountView
            user={user}
            categories={categories}
            latestCreatedOrder={recentCompletedOrder}
            storeWhatsapp={settings.whatsapp}
            storeName={settings.storeName}
            onUserUpdated={handleUserUpdated}
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenAdminPos={() => {
              try {
                localStorage.setItem('nissy_glow_admin_module_v2', 'pos');
              } catch {
                // ignore
              }
              handleNavigate('admin');
            }}
            onOpenFavorites={() => handleNavigate('favoritos')}
            onOpenCommunity={() => handleNavigate('comunidad')}
            onReplayWelcome={() => {
              setTourOpen(false);
              setWelcomeModalOpen(true);
            }}
          />
        )}

        {/* ==================== VIEW: PANEL PRIVADO ADMIN ==================== */}
        {activeView === 'admin' && isAdmin && user && (
          <AdminPanel
            user={user}
            onDataMutated={() => loadData().catch(() => {})}
            activeSeason={resolvedSeason}
            configuredSeasonalMode={configuredSeasonalMode}
            onPreviewSeason={handlePreviewSeason}
            onActivateSeasonalMode={handleActivateSeasonalMode}
            onSeasonModeImmediate={handleSeasonModeImmediate}
            focusedInquiryId={focusedInquiryId}
            onClearFocusedInquiry={() => setFocusedInquiryId('')}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[var(--ng-border)] bg-[var(--ng-footer-bg)] mt-12">
        <SeasonalFooterScene season={resolvedSeason} />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--ng-muted)]">
          <div className="flex items-center gap-3">
            {settings.logoUrl && (
              <span className="relative inline-flex shrink-0">
                <SmartImage
                  src={getCrispLogoUrl(settings.logoUrl, true)}
                  alt={settings.storeName}
                  decoding="async"
                  className="w-12 h-12 rounded-full object-contain border border-[var(--ng-gold-border)]/80 bg-[var(--ng-bg)] p-0.5 shrink-0"
                />
                <SeasonalBrandBadge season={resolvedSeason} size="sm" />
              </span>
            )}
            <div>
              <span className="font-editorial text-lg font-semibold text-[var(--ng-ink)]">
                {settings.storeName}
              </span>
              <span className="mx-2">·</span>
              <span>{seasonMeta.footerLabel}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => handleNavigate('catalogo')} className="hover:text-[var(--ng-ink)] cursor-pointer">
              Catálogo
            </button>
            <button type="button" onClick={() => handleNavigate('comunidad')} className="hover:text-[var(--ng-ink)] cursor-pointer">
              Comunidad
            </button>
            <button type="button" onClick={() => handleNavigate('contacto')} className="hover:text-[var(--ng-ink)] cursor-pointer">
              Contáctanos
            </button>
            <button type="button" onClick={() => handleNavigate('cuenta')} className="hover:text-[var(--ng-ink)] cursor-pointer">
              {user ? 'Mi cuenta' : 'Iniciar sesión'}
            </button>
            <button type="button" onClick={handleOpenAppInfo} className="hover:text-[var(--ng-ink)] cursor-pointer">
              Información de la app
            </button>
            <button type="button" onClick={handleOpenTourFromInicio} className="hover:text-[var(--ng-accent)] font-medium cursor-pointer">
              Guía de la tienda
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCalendarModalOpen(true)}
                className="hover:text-[var(--ng-accent)] font-medium cursor-pointer"
              >
                Calendario festivo
              </button>
            )}
            <PWAInstallButton compact />
          </div>
          <div>© {new Date().getFullYear()} {settings.storeName}</div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <ProductDetailModal
        product={detailProduct}
        category={categories.find((c) => c.id === detailProduct?.categoryId)}
        collections={collections}
        isFavorite={detailProduct ? activeFavorites.includes(detailProduct.id) : false}
        reviews={
          detailProduct
            ? communityPosts.filter((p) => p.productId === detailProduct.id)
            : []
        }
        onClose={() => setDetailProduct(null)}
        onToggleFavorite={handleToggleFavorite}
        onAddToCart={handleAddToCart}
        onConsult={() => handleNavigate('contacto')}
        onSelectCollection={handleOpenCollection}
        onOpenCommunityForProduct={(prod) => {
          setCommunityPreselectedProduct(prod);
          handleNavigate('comunidad');
        }}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        products={products}
        quantityPromos={storefront.quantityPromos}
        shippingZones={storefront.shippingZones}
        freeShippingThreshold={settings.freeShippingThreshold}
        selectedZoneId={selectedZoneId}
        onSelectZone={setSelectedZoneId}
        couponCode={couponCode}
        onChangeCoupon={setCouponCode}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        season={resolvedSeason}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        items={cart}
        products={products}
        quantityPromos={storefront.quantityPromos}
        freeShippingThreshold={settings.freeShippingThreshold}
        user={user}
        paymentMethods={storefront.paymentMethods}
        shippingZones={storefront.shippingZones}
        selectedZoneId={selectedZoneId}
        couponCode={couponCode}
        season={resolvedSeason}
        mascotUrl={effectiveMascotUrl}
        storeWhatsapp={settings.whatsapp}
        storeName={settings.storeName}
        onOrderCreated={handleOrderCreated}
        onViewOrders={() => {
          setCheckoutOpen(false);
          handleNavigate('cuenta');
        }}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 z-50 flex items-center gap-2 rounded-xl border border-[#C5E3D2] bg-white px-4 py-3 text-xs font-semibold text-[#266B48] shadow-lg"
        >
          <Check className="w-4 h-4" />
          <span>{toastMsg}</span>
        </div>
      )}

      <ChibiAssistant
        isOpen={assistantOpen}
        onToggle={setAssistantOpen}
        mascotUrl={effectiveMascotUrl}
        storeName={settings.storeName}
        freeShippingThreshold={settings.freeShippingThreshold}
        categories={categories}
        collections={collections}
        products={products}
        shippingZones={storefront.shippingZones}
        paymentMethods={storefront.paymentMethods}
        quantityPromos={storefront.quantityPromos}
        user={user}
        cart={cart}
        favorites={activeFavorites}
        currentView={activeView}
        seasonLabel={seasonMeta.shortTag}
        recentOrder={recentCompletedOrder}
        queuedPrompt={assistantQueuedPrompt}
        onClearQueuedPrompt={() => setAssistantQueuedPrompt(null)}
        hideSpeechBubble={
          showWelcomeSplash ||
          welcomeModalOpen ||
          tourOpen ||
          Boolean(activeChibiToast) ||
          isShowingFullScreenAuth
        }
        onSelectProduct={setDetailProduct}
        onAddToCart={handleAddOneToCart}
        onToggleFavorite={handleToggleFavorite}
        onOpenCategory={(catId) => {
          setSelectedCategoryId(catId);
          setSelectedSubcategory('all');
          setSelectedCollectionId('all');
          setOnlyOffers(false);
          setActiveView('catalogo');
          window.scrollTo({top: 0, behavior: 'smooth'});
        }}
        onOpenCollection={handleOpenCollection}
        onOpenOffers={() => handleNavigate('ofertas')}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => handleNavigate('cuenta')}
        onOpenContact={() => handleNavigate('contacto')}
      />

      <NotificationCenterDrawer
        isOpen={notifDrawerOpen}
        onClose={() => setNotifDrawerOpen(false)}
        notifications={notifications}
        mascotUrl={effectiveMascotUrl}
        permissionStatus={permissionStatus}
        notificationsEnabled={notificationsEnabled}
        frequency={notifFrequency}
        onChangeFrequency={handleChangeNotifFrequency}
        onEnableNotifications={handleEnableNotifications}
        onDisableNotifications={handleDisableNotifications}
        onPreviewChibiNotification={handlePreviewChibiNotification}
        onMarkAllRead={handleMarkAllNotificationsRead}
        onSelectNotification={handleSelectNotification}
      />

      <ChibiNotificationToast
        notification={activeChibiToast}
        mascotUrl={effectiveMascotUrl}
        onDismiss={() => setActiveChibiToast(null)}
        onAction={handleSelectNotification}
      />

      <CustomerWelcomeModal
        isOpen={welcomeModalOpen}
        user={user}
        categories={categories}
        mascotUrl={effectiveMascotUrl}
        storeName={settings.storeName}
        onUserUpdated={handleUserUpdated}
        onComplete={handleCompleteCustomerWelcome}
      />

      <OnboardingTour
        isOpen={tourOpen}
        mascotUrl={effectiveMascotUrl}
        userName={user?.nickname?.trim() || user?.name?.split(' ')[0]}
        onEnsureHomeView={handleEnsureHomeForTour}
        onOpenCatalog={() => handleNavigate('catalogo')}
        onOpenCart={() => setCartOpen(true)}
        onOpenAccount={() => handleNavigate('cuenta')}
        onClose={handleCloseTour}
      />

      {isAdmin && (
        <SeasonalCalendarModal
          isOpen={calendarModalOpen}
          onClose={() => setCalendarModalOpen(false)}
          activeSeason={resolvedSeason}
          configuredMode={configuredSeasonalMode}
          isAdmin={true}
          onPreviewSeason={handlePreviewSeason}
          onResetPreview={() => setPreviewSeason(null)}
          isPreviewActive={previewSeason !== null}
          onActivateSeason={handleActivateSeasonalMode}
        />
      )}

      <OfflineIndicator />
    </div>
    </>
  );
}
