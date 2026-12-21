import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Camera, Check, RefreshCw, RotateCcw, X} from 'lucide-react';

interface CameraPhotoCaptureModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onCaptureFile: (file: File) => void | Promise<void>;
}

export const CameraPhotoCaptureModal: React.FC<CameraPhotoCaptureModalProps> = ({
  open,
  title = 'Tomar fotografía',
  subtitle = 'Enfoca bien el producto o la etiqueta interior y presiona capturar.',
  onClose,
  onCaptureFile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [starting, setStarting] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState('');
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      setPreviewDataUrl('');
      setCapturedFile(null);
      setCameraError('');
      return;
    }

    let cancelled = false;
    const startCamera = async () => {
      if (previewDataUrl) return;
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Tu navegador no permite abrir la cámara en directo aquí. Usa "Cámara del teléfono" abajo.'
        );
        return;
      }
      setStarting(true);
      setCameraError('');
      stopStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {ideal: facingMode},
            width: {ideal: 1280},
            height: {ideal: 960},
          },
          audio: false,
        });
        if (cancelled) {
          for (const t of stream.getTracks()) t.stop();
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'No se pudo abrir la cámara en directo (permiso bloqueado o no disponible). Usa el botón "Cámara del teléfono" abajo.'
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, previewDataUrl]);

  if (!open || typeof document === 'undefined') return null;

  const handleSnap = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `nissy-foto-${Date.now()}.jpg`, {type: 'image/jpeg'});
        setCapturedFile(file);
        setPreviewDataUrl(dataUrl);
        stopStream();
      },
      'image/jpeg',
      0.88
    );
  };

  const handleConfirm = async () => {
    if (!capturedFile || submitting) return;
    setSubmitting(true);
    try {
      await onCaptureFile(capturedFile);
      setCapturedFile(null);
      setPreviewDataUrl('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[135] flex items-center justify-center bg-black/75 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-4 sm:p-5 space-y-4 shadow-2xl my-auto">
        <div className="flex items-start justify-between gap-2 border-b border-[#EFE3E6] pb-3">
          <div>
            <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">{title}</h3>
            <p className="text-xs text-[#6E5A61] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
            aria-label="Cerrar cámara"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#1D1518] border border-[#EFE3E6] flex items-center justify-center">
          {previewDataUrl ? (
            <img src={previewDataUrl} alt="Foto capturada" className="w-full h-full object-contain" />
          ) : cameraError ? (
            <div className="p-5 text-center space-y-3 text-xs text-white/90">
              <p>{cameraError}</p>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              {starting && (
                <div className="absolute inset-0 bg-black/45 flex items-center justify-center text-xs font-medium text-white">
                  Abriendo cámara...
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {previewDataUrl ? (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setPreviewDataUrl('');
                  setCapturedFile(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] px-4 py-2.5 text-xs font-semibold text-[#57464C] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Tomar otra</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{submitting ? 'Subiendo y analizando...' : 'Usar esta foto'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#57464C] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Cambiar cámara</span>
              </button>

              <label className="relative inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] px-3.5 py-2.5 text-xs font-semibold text-[#7D3A4F] cursor-pointer">
                <Camera className="w-4 h-4 text-[#B85A74]" />
                <span>Cámara del teléfono</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    const f = input.files?.[0];
                    if (f) {
                      try {
                        await onCaptureFile(f);
                        onClose();
                      } finally {
                        input.value = '';
                      }
                    }
                  }}
                />
              </label>

              {!cameraError && (
                <button
                  type="button"
                  disabled={starting}
                  onClick={handleSnap}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Capturar foto</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
