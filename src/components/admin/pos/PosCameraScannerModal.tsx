import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {AdminProduct} from '../../../types';
import {formatLempiras} from '../../../lib/api';
import {identifyPosProductFromCameraPhoto} from '../../../lib/storeService';
import {SmartImage} from '../../SmartImage';
import {getPosUnitEffectivePrice} from './posTypes';

interface PosCameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  /** 'pos' supports continuous barcode scanning + AI photo product matching; 'barcode-only' captures one barcode and closes */
  mode?: 'pos' | 'barcode-only';
  products?: AdminProduct[];
  onBarcodeScanned: (code: string) => {matched: boolean; productName?: string} | void;
  onAddProductToCart?: (product: AdminProduct) => void;
  onAssignBarcodeToProduct?: (product: AdminProduct, code: string) => Promise<void>;
}

export const PosCameraScannerModal: React.FC<PosCameraScannerModalProps> = ({
  open,
  onClose,
  mode = 'pos',
  products = [],
  onBarcodeScanned,
  onAddProductToCart,
  onAssignBarcodeToProduct,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{code: string; at: number}>({code: '', at: 0});
  const onBarcodeRef = useRef(onBarcodeScanned);
  onBarcodeRef.current = onBarcodeScanned;

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [scanFeedback, setScanFeedback] = useState<{
    type: 'success' | 'unmatched';
    text: string;
    code: string;
  } | null>(null);

  const [identifyingPhoto, setIdentifyingPhoto] = useState(false);
  const [photoMatches, setPhotoMatches] = useState<AdminProduct[]>([]);
  const [detectedLabel, setDetectedLabel] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [assignPickerOpen, setAssignPickerOpen] = useState(false);
  const [assignSearch, setAssignSearch] = useState('');
  const [assigningProductId, setAssigningProductId] = useState<string | null>(null);

  const handleDetectedCode = (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const now = Date.now();
    if (
      lastScanRef.current.code.toLowerCase() === code.toLowerCase() &&
      now - lastScanRef.current.at < 1800
    ) {
      return;
    }
    lastScanRef.current = {code, at: now};

    const result = onBarcodeRef.current(code);
    if (mode === 'barcode-only') {
      onClose();
      return;
    }

    setAssignPickerOpen(false);
    setAssignSearch('');

    if (result && result.matched) {
      setScanFeedback({
        type: 'success',
        code,
        text: `Agregado: ${result.productName || code}`,
      });
    } else {
      setScanFeedback({
        type: 'unmatched',
        code,
        text: `Código leído (${code}) no está asignado a ningún producto aún.`,
      });
    }
  };

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let rafTimer: number | null = null;
    let zxingStop: (() => void) | null = null;

    const stopMedia = () => {
      if (rafTimer !== null) {
        window.clearTimeout(rafTimer);
        rafTimer = null;
      }
      if (zxingStop) {
        try {
          zxingStop();
        } catch {
          // ignore
        }
        zxingStop = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setCameraReady(false);
    };

    const startCamera = async () => {
      setCameraError('');
      setCameraReady(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Tu navegador no permite abrir la cámara en vivo aquí. Usa el botón "Tomar foto" de abajo.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: facingMode},
            width: {ideal: 1280},
            height: {ideal: 720},
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => {});
        if (cancelled) return;
        setCameraReady(true);

        const NativeDetector = (
          window as unknown as {
            BarcodeDetector?: new (opts?: {formats?: string[]}) => {
              detect: (src: ImageBitmapSource) => Promise<{rawValue?: string}[]>;
            };
          }
        ).BarcodeDetector;

        if (NativeDetector) {
          const detector = new NativeDetector({
            formats: [
              'ean_13',
              'ean_8',
              'upc_a',
              'upc_e',
              'code_128',
              'code_39',
              'qr_code',
            ],
          });

          const tick = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                const first = codes.find((c) => c.rawValue && c.rawValue.trim().length >= 3);
                if (first?.rawValue) {
                  handleDetectedCode(first.rawValue);
                }
              }
            } catch {
              // ignore individual frame errors
            }
            if (!cancelled) {
              rafTimer = window.setTimeout(tick, 220);
            }
          };
          rafTimer = window.setTimeout(tick, 300);
        } else {
          // Cross-browser fallback (iPhone Safari, Firefox, etc.) via @zxing/browser
          const {BrowserMultiFormatReader} = await import('@zxing/browser');
          if (cancelled || !videoRef.current) return;
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromStream(
            stream,
            videoRef.current,
            (res) => {
              const txt = res?.getText();
              if (txt && txt.trim().length >= 3) {
                handleDetectedCode(txt);
              }
            }
          );
          if (cancelled) {
            controls.stop();
          } else {
            zxingStop = () => controls.stop();
          }
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'No se pudo abrir la cámara en vivo (verifica el permiso de cámara). También puedes usar "Tomar foto del producto" abajo.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopMedia();
    };
  }, [open, facingMode]);

  if (!open || typeof document === 'undefined') return null;

  const runPhotoMatchFromDataUrl = async (dataUrl: string) => {
    setIdentifyingPhoto(true);
    setPhotoError('');
    setPhotoMatches([]);
    setDetectedLabel('');
    try {
      const res = await identifyPosProductFromCameraPhoto(dataUrl, products);
      setDetectedLabel(res.detectedLabel);
      const found = res.matchedProductIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is AdminProduct => Boolean(p));
      setPhotoMatches(found);
      if (found.length === 0) {
        setPhotoError(
          res.detectedLabel
            ? `Vi "${res.detectedLabel}", pero no encontré coincidencia exacta en tu catálogo.`
            : 'No pude encontrar una coincidencia en tu catálogo. Prueba acercar más el producto.'
        );
      }
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'No se pudo identificar el producto.'
      );
    } finally {
      setIdentifyingPhoto(false);
    }
  };

  const handleCaptureLiveFrameForAi = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement('canvas');
    const maxDim = 760;
    const vw = Math.max(1, video.videoWidth || 640);
    const vh = Math.max(1, video.videoHeight || 480);
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    canvas.width = Math.round(vw * scale);
    canvas.height = Math.round(vh * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    canvas.width = 0;
    canvas.height = 0;
    await runPhotoMatchFromDataUrl(dataUrl);
  };

  const handleFallbackPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('No se pudo leer la foto.'));
        img.src = objUrl;
      });
      const canvas = document.createElement('canvas');
      const maxDim = 760;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      canvas.width = 0;
      canvas.height = 0;

      // Also try barcode detection on the uploaded photo if barcode-only mode
      const NativeDetector = (
        window as unknown as {
          BarcodeDetector?: new (opts?: {formats?: string[]}) => {
            detect: (src: ImageBitmapSource) => Promise<{rawValue?: string}[]>;
          };
        }
      ).BarcodeDetector;
      if (NativeDetector) {
        try {
          const codes = await new NativeDetector().detect(img);
          const first = codes.find((c) => c.rawValue && c.rawValue.trim().length >= 3);
          if (first?.rawValue) {
            handleDetectedCode(first.rawValue);
            return;
          }
        } catch {
          // continue to AI match
        }
      }

      if (mode === 'pos') {
        await runPhotoMatchFromDataUrl(dataUrl);
      } else {
        setCameraError('No se detectó un código de barras legible en esa fotografía.');
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Error al procesar foto.');
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/70 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-4 sm:p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 border-b border-[#EFE3E6] pb-3">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#B85A74]" />
            <div>
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                {mode === 'barcode-only'
                  ? 'Escanear código con cámara'
                  : 'Escáner y Cámara POS'}
              </h3>
              <p className="text-[11px] text-[#6E5A61]">
                {mode === 'barcode-only'
                  ? 'Apunta la cámara al código de barras del producto'
                  : 'Apunta a un código de barras o captura el producto con foto'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              title="Cambiar cámara"
              className="p-2 rounded-lg border border-[#E2D4D8] text-[#57464C] hover:bg-[#FDF3F5] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
              aria-label="Cerrar escáner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Camera Viewfinder */}
        <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#1D1518] border border-[#E2D4D8]">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
          />
          {cameraReady && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-3/4 h-28 rounded-xl border-2 border-[#D4AF7A]/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)] flex items-center justify-center">
                <ScanLine className="w-6 h-6 text-[#D4AF7A]/80" />
              </div>
            </div>
          )}
          {!cameraReady && !cameraError && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-white/80">
              Iniciando cámara...
            </div>
          )}
        </div>

        {cameraError && (
          <div className="rounded-xl border border-[#E5C69A] bg-[#FFF8EB] px-3.5 py-2.5 text-xs text-[#5E4116] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cameraError}</span>
          </div>
        )}

        {scanFeedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-2.5 ${
              scanFeedback.type === 'success'
                ? 'border-[#C5E3D2] bg-[#EEF7F2] text-[#266B48]'
                : 'border-[#E5C69A] bg-[#FFF8EB] text-[#5E4116]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {scanFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <Barcode className="w-4 h-4 shrink-0" />
                )}
                <span className="font-medium">{scanFeedback.text}</span>
              </div>
              {scanFeedback.type === 'unmatched' &&
                mode === 'pos' &&
                onAssignBarcodeToProduct && (
                  <button
                    type="button"
                    onClick={() => setAssignPickerOpen((prev) => !prev)}
                    className="rounded-lg bg-[#2D2226] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#443439] cursor-pointer"
                  >
                    {assignPickerOpen ? 'Ocultar lista' : 'Asignar a un producto'}
                  </button>
                )}
            </div>

            {scanFeedback.type === 'unmatched' &&
              assignPickerOpen &&
              onAssignBarcodeToProduct && (
                <div className="rounded-lg border border-[#E5D3B8] bg-white p-2.5 space-y-2 text-[#2D2226]">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#8E767E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={assignSearch}
                      onChange={(e) => setAssignSearch(e.target.value)}
                      placeholder="Busca el producto para vincular este código..."
                      className="w-full rounded-lg border border-[#E2D4D8] pl-8 pr-2.5 py-1.5 text-xs focus:border-[#B85A74] focus:outline-none"
                    />
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {products
                      .filter((p) => {
                        if (p.status === 'descontinuado') return false;
                        const q = assignSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          p.name.toLowerCase().includes(q) ||
                          p.sku.toLowerCase().includes(q) ||
                          (p.brand || '').toLowerCase().includes(q)
                        );
                      })
                      .slice(0, 12)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-[#F3E7EA] px-2 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold truncate">{p.name}</div>
                            <div className="text-[10px] font-mono text-[#6E5A61]">
                              {p.sku} · {formatLempiras(getPosUnitEffectivePrice(p))}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={assigningProductId === p.id}
                            onClick={async () => {
                              setAssigningProductId(p.id);
                              try {
                                await onAssignBarcodeToProduct(p, scanFeedback.code);
                                setAssignPickerOpen(false);
                                setAssignSearch('');
                                setScanFeedback({
                                  type: 'success',
                                  code: scanFeedback.code,
                                  text: `Código guardado en "${p.name}" y agregado al carrito.`,
                                });
                              } finally {
                                setAssigningProductId(null);
                              }
                            }}
                            className="rounded-md bg-[#B85A74] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#9E4860] disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {assigningProductId === p.id ? 'Guardando...' : 'Asignar y agregar'}
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
          </div>
        )}

        {/* Action buttons: AI Photo capture (when item has no barcode) or fallback camera file input */}
        <div className="flex flex-wrap gap-2">
          {mode === 'pos' && cameraReady && (
            <button
              type="button"
              disabled={identifyingPhoto}
              onClick={handleCaptureLiveFrameForAi}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {identifyingPhoto
                  ? 'Identificando producto...'
                  : '¿Sin código? Capturar producto'}
              </span>
            </button>
          )}

          <label className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] px-3.5 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Tomar / Subir foto</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFallbackPhotoUpload}
              className="hidden"
            />
          </label>
        </div>

        {photoError && (
          <div className="rounded-xl border border-[#E5B4BF] bg-[#FFF5F7] px-3 py-2 text-xs text-[#9E2B46]">
            {photoError}
          </div>
        )}

        {photoMatches.length > 0 && (
          <div className="space-y-2 rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-3">
            <div className="text-xs font-semibold text-[#2D2226]">
              Coincidencias encontradas{detectedLabel ? ` (“${detectedLabel}”)` : ''}:
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {photoMatches.map((prod) => {
                const effPrice = getPosUnitEffectivePrice(prod);
                const out = prod.stock <= 0;
                return (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-[#EFE3E6] bg-white p-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#FAF4F6] border border-[#EFE3E6] shrink-0">
                        {prod.images[0] ? (
                          <SmartImage
                            src={prod.images[0]}
                            alt={prod.name}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#2D2226] truncate">
                          {prod.name}
                        </div>
                        <div className="text-[11px] font-mono text-[#6E5A61] tabular-nums">
                          {prod.priceOnConsult ? 'Por consulta' : formatLempiras(effPrice)} · Stock:{' '}
                          {prod.stock}
                        </div>
                      </div>
                    </div>
                    {onAddProductToCart && (
                      <button
                        type="button"
                        disabled={out}
                        onClick={() => {
                          onAddProductToCart(prod);
                          setScanFeedback({
                            type: 'success',
                            code: prod.sku,
                            text: `Agregado: ${prod.name}`,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2D2226] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{out ? 'Agotado' : 'Agregar'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
