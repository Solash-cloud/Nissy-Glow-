import {useEffect, useState} from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

const INSTALLED_STORAGE_KEY = 'nissy_glow_pwa_installed_v1';

const DISPLAY_MODE_QUERIES = [
  '(display-mode: standalone)',
  '(display-mode: fullscreen)',
  '(display-mode: minimal-ui)',
  '(display-mode: window-controls-overlay)',
];

function detectStandaloneRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & {standalone?: boolean};
  if (nav.standalone === true) return true;
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return true;
  }
  if (typeof window.matchMedia === 'function') {
    for (const q of DISPLAY_MODE_QUERIES) {
      try {
        if (window.matchMedia(q).matches) return true;
      } catch {
        // ignore unsupported query
      }
    }
  }
  return false;
}

function readStoredInstalledFlag(): boolean {
  try {
    return localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredInstalledFlag(installed: boolean): void {
  try {
    if (installed) {
      localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(INSTALLED_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () => detectStandaloneRuntime() || readStoredInstalledFlag()
  );
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone = detectStandaloneRuntime();
    if (standalone) {
      writeStoredInstalledFlag(true);
      setIsInstalled(true);
    }

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isTouchMac =
      userAgent.includes('macintosh') &&
      typeof window.navigator.maxTouchPoints === 'number' &&
      window.navigator.maxTouchPoints > 1;
    setIsIOS(/iphone|ipad|ipod/.test(userAgent) || isTouchMac);

    // Check Chromium getInstalledRelatedApps when available so installed PWAs stay hidden even in browser tabs
    const navWithApps = window.navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<Array<{id?: string; platform?: string; url?: string}>>;
    };
    if (typeof navWithApps.getInstalledRelatedApps === 'function') {
      navWithApps
        .getInstalledRelatedApps()
        .then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            writeStoredInstalledFlag(true);
            setIsInstalled(true);
            setDeferredPrompt(null);
          }
        })
        .catch(() => {});
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      // If the browser fires beforeinstallprompt while not standalone, the app is not currently installed
      if (!detectStandaloneRuntime()) {
        writeStoredInstalledFlag(false);
        setIsInstalled(false);
      }
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      writeStoredInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleDisplayModeChange = () => {
      if (detectStandaloneRuntime()) {
        writeStoredInstalledFlag(true);
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    const mediaLists: MediaQueryList[] = [];
    if (typeof window.matchMedia === 'function') {
      for (const q of DISPLAY_MODE_QUERIES) {
        try {
          const mql = window.matchMedia(q);
          mql.addEventListener?.('change', handleDisplayModeChange);
          mediaLists.push(mql);
        } catch {
          // ignore
        }
      }
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      for (const mql of mediaLists) {
        mql.removeEventListener?.('change', handleDisplayModeChange);
      }
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const {outcome} = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      writeStoredInstalledFlag(true);
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
