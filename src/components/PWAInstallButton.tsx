import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {Check, Copy, Download, ExternalLink, Smartphone, X} from 'lucide-react';
import type {ResolvedSeason} from '../types';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {resolveSeasonalMascotUrl} from '../lib/api';
import {resolveSeasonalTheme} from '../lib/seasonalTheme';

export const PWAInstallButton: React.FC<{compact?: boolean}> = ({compact = false}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const activeDomSeason =
    typeof document !== 'undefined'
      ? (document.documentElement.dataset.season as ResolvedSeason | undefined)
      : undefined;
  const seasonalMascot = resolveSeasonalMascotUrl(
    undefined,
    activeDomSeason || resolveSeasonalTheme('auto')
  );

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = currentUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // ignore
      }
    }
  };

  const modalContent =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Instalar aplicación Nissy Glow"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          >
            <div className="w-full max-w-md rounded-2xl bg-[#FFFDFD] p-5 sm:p-6 shadow-2xl border border-[#EFE3E6] my-auto space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={seasonalMascot}
                    alt="Nissy Glow"
                    className="w-12 h-12 rounded-full object-cover border border-[#E5C69A] shrink-0"
                  />
                  <div>
                    <h3 className="font-editorial text-2xl font-semibold text-[#2D2226] leading-tight">
                      Instalar Nissy Glow como App
                    </h3>
                    <p className="text-xs text-[#6E5A61]">
                      Acceso directo desde tu pantalla de inicio
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Always-available direct download / open link */}
              <div className="rounded-xl border border-[#E5C69A]/85 bg-[#FDF7F9] p-3.5 text-xs text-[#57464C] space-y-2.5">
                <div className="font-semibold text-[#2D2226]">
                  Enlace directo para descargar o compartir la app:
                </div>
                {currentUrl && (
                  <div className="rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#7D3A4F] break-all select-all">
                    {currentUrl}
                  </div>
                )}
                {isInIframe && (
                  <p>
                    Si estás viendo la vista previa, abre primero este enlace en Chrome o Safari para ver la opción de instalar.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <a
                    href={currentUrl || '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9E4860]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir enlace directo</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-medium text-[#2D2226] cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#266B48]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? '¡Enlace copiado!' : 'Copiar enlace'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 text-xs text-[#57464C]">
                {!isIOS && (
                  <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 space-y-1.5">
                    <div className="flex items-center gap-2 font-semibold text-[#2D2226]">
                      <Smartphone className="w-4 h-4 text-[#B85A74]" />
                      <span>En Android (Google Chrome)</span>
                    </div>
                    <ol className="space-y-1 pl-1">
                      <li>
                        1. Abre el enlace público de Nissy Glow directamente en <strong>Google Chrome</strong> (si lo abriste desde WhatsApp o Instagram, toca <strong>⋮ → Abrir en Chrome</strong>).
                      </li>
                      <li>
                        2. Toca el menú de los tres puntos <strong>(⋮)</strong> arriba a la derecha.
                      </li>
                      <li>
                        3. Selecciona <strong>Instalar aplicación</strong> o{' '}
                        <strong>Agregar a la pantalla principal</strong>.
                      </li>
                    </ol>
                  </div>
                )}

                <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-[#2D2226]">
                    <Smartphone className="w-4 h-4 text-[#B85A74]" />
                    <span>En iPhone / iPad (Safari)</span>
                  </div>
                  <ol className="space-y-1.5 pl-1">
                    <li>
                      1. Si abriste el enlace desde WhatsApp o Instagram, toca primero el ícono de <strong>Safari (brújula)</strong> abajo a la derecha o <strong>Abrir en Safari</strong>.
                    </li>
                    <li>
                      2. Ya en <strong>Safari</strong>, toca el botón <strong>Compartir</strong> (cuadro con flecha hacia arriba ↑).
                    </li>
                    <li>
                      3. Desliza hacia abajo y toca <strong>Agregar a inicio</strong> (o <em>Add to Home Screen</em>).
                    </li>
                  </ol>
                </div>

                {!isIOS && (
                  <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 space-y-1.5">
                    <div className="font-semibold text-[#2D2226]">
                      En computadora (Chrome o Edge)
                    </div>
                    <p>
                      Haz clic en el ícono de <strong>Instalar</strong> en el extremo derecho de la barra de direcciones o en el menú del navegador → <strong>Instalar Nissy Glow</strong>.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {!isInIframe && (
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] bg-white px-4 py-2.5 text-xs font-medium text-[#2D2226] cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#266B48]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copied ? 'Enlace copiado' : 'Copiar enlace'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="flex-1 rounded-xl bg-[#B85A74] py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  // Hide all install/download prompts once the app is already installed
  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A]/60 bg-[#FDF5F7] font-medium text-[#7D3A4F] hover:bg-[#F9E8EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-[#B5894C] shrink-0" />
        <span>{compact ? 'Instalar app' : 'Instalar Nissy Glow'}</span>
      </button>
      {modalContent}
    </>
  );
};
