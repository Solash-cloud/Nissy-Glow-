import React, {useEffect, useRef, useState} from 'react';
import {Check, RotateCw, Sparkles, Sun, Undo2, X, ZoomIn} from 'lucide-react';
import {resolveMediaUrl} from '../../lib/storeService';

interface PhotoStudioEnhancerProps {
  imageSrc: string;
  onApply: (enhancedFile: File) => Promise<void>;
  onCancel: () => void;
}

type StudioPresetId = 'studio-light' | 'nissy-glow' | 'fill-crop' | 'natural';

interface StudioAdjustments {
  brightness: number; // 70 - 150 (%)
  contrast: number; // 75 - 150 (%)
  saturate: number; // 70 - 160 (%)
  zoom: number; // 1 - 1.8
  rotation: number; // 0, 90, 180, 270
  fitMode: 'contain' | 'cover';
  frameBg: '#FFFDFD' | '#FDF7F9' | '#FFFFFF';
}

const PRESETS: {
  id: StudioPresetId;
  label: string;
  adjustments: StudioAdjustments;
}[] = [
  {
    id: 'studio-light',
    label: 'Luz Estudio',
    adjustments: {
      brightness: 116,
      contrast: 112,
      saturate: 112,
      zoom: 1,
      rotation: 0,
      fitMode: 'contain',
      frameBg: '#FFFDFD',
    },
  },
  {
    id: 'nissy-glow',
    label: 'Brillo Nissy',
    adjustments: {
      brightness: 114,
      contrast: 108,
      saturate: 120,
      zoom: 1.04,
      rotation: 0,
      fitMode: 'contain',
      frameBg: '#FDF7F9',
    },
  },
  {
    id: 'fill-crop',
    label: 'Zoom Sin Bordes',
    adjustments: {
      brightness: 114,
      contrast: 115,
      saturate: 114,
      zoom: 1.15,
      rotation: 0,
      fitMode: 'cover',
      frameBg: '#FFFFFF',
    },
  },
  {
    id: 'natural',
    label: 'Original',
    adjustments: {
      brightness: 100,
      contrast: 100,
      saturate: 100,
      zoom: 1,
      rotation: 0,
      fitMode: 'contain',
      frameBg: '#FFFFFF',
    },
  },
];

function renderPhotoToCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  adj: StudioAdjustments,
  size: number
) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = adj.frameBg;
  ctx.fillRect(0, 0, size, size);

  const rad = (adj.rotation * Math.PI) / 180;
  const isRotatedOdd = adj.rotation % 180 !== 0;
  const natW = Math.max(1, img.naturalWidth || img.width);
  const natH = Math.max(1, img.naturalHeight || img.height);
  const effW = isRotatedOdd ? natH : natW;
  const effH = isRotatedOdd ? natW : natH;

  const paddingRatio = adj.fitMode === 'contain' ? 0.92 : 1;
  const baseScale =
    adj.fitMode === 'cover'
      ? Math.max(size / effW, size / effH)
      : Math.min((size * paddingRatio) / effW, (size * paddingRatio) / effH);

  const scale = baseScale * adj.zoom;
  const drawW = natW * scale;
  const drawH = natH * scale;

  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.rotate(rad);
  ctx.filter = `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturate}%)`;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

export const PhotoStudioEnhancer: React.FC<PhotoStudioEnhancerProps> = ({
  imageSrc,
  onApply,
  onCancel,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [activePreset, setActivePreset] = useState<StudioPresetId>('studio-light');
  const [adjustments, setAdjustments] = useState<StudioAdjustments>(PRESETS[0].adjustments);
  const [loadingImage, setLoadingImage] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingImage(true);
    setLoadError('');
    loadedImageRef.current = null;

    (async () => {
      try {
        const resolved = await resolveMediaUrl(imageSrc);
        if (!resolved) throw new Error('No se encontró la fotografía.');

        const img = new Image();
        if (resolved.startsWith('http://') || resolved.startsWith('https://')) {
          img.crossOrigin = 'anonymous';
        }
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new Error('No se pudo abrir esta foto para editarla aquí.'));
          img.src = resolved;
        });

        if (cancelled) return;
        loadedImageRef.current = img;
        setLoadingImage(false);
        if (previewCanvasRef.current) {
          renderPhotoToCanvas(img, previewCanvasRef.current, adjustments, 480);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadingImage(false);
          setLoadError(
            err instanceof Error ? err.message : 'No se pudo cargar la fotografía.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  useEffect(() => {
    const img = loadedImageRef.current;
    const canvas = previewCanvasRef.current;
    if (!img || !canvas || loadingImage) return;
    renderPhotoToCanvas(img, canvas, adjustments, 480);
  }, [adjustments, loadingImage]);

  const applyPreset = (presetId: StudioPresetId) => {
    const found = PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(presetId);
    setAdjustments((prev) => ({
      ...found.adjustments,
      rotation: prev.rotation,
    }));
  };

  const handleConfirmSave = async () => {
    const img = loadedImageRef.current;
    if (!img || applying) return;
    setApplying(true);
    setLoadError('');
    try {
      const exportCanvas = document.createElement('canvas');
      renderPhotoToCanvas(img, exportCanvas, adjustments, 900);
      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else reject(new Error('No se pudo generar la foto mejorada.'));
          },
          'image/jpeg',
          0.9
        );
      });
      exportCanvas.width = 0;
      exportCanvas.height = 0;
      const file = new File([blob], `nissy-studio-${Date.now()}.jpg`, {
        type: 'image/jpeg',
      });
      await onApply(file);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la foto mejorada.'
      );
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#D4AF7A]/70 bg-[#FDF7F9] p-3.5 sm:p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#B85A74]" />
          <div>
            <p className="text-xs font-semibold text-[#2D2226]">
              Estudio de Foto (Gratis)
            </p>
            <p className="text-[11px] text-[#6E5A61]">
              Aclara iluminación, recorta bordes y cuadra tu foto al instante
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-1.5 rounded-full text-[#6E5A61] hover:bg-white cursor-pointer"
          aria-label="Cerrar estudio de foto"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-[#E5B4BF] bg-white px-3 py-2 text-xs text-[#9E2B46]">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-4 items-start">
        <div className="mx-auto w-[210px] h-[210px] rounded-xl border border-[#E2D4D8] bg-white overflow-hidden flex items-center justify-center shadow-sm">
          {loadingImage ? (
            <span className="text-xs text-[#6E5A61]">Cargando vista...</span>
          ) : (
            <canvas
              ref={previewCanvasRef}
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-semibold text-[#57464C] mb-1.5">
              Estilos rápidos de un toque
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => {
                const selected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#B85A74] border-[#B85A74] text-white'
                        : 'bg-white border-[#E2D4D8] text-[#57464C] hover:border-[#B85A74]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setAdjustments((prev) => ({
                    ...prev,
                    rotation: (prev.rotation + 90) % 360,
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border bg-white border-[#E2D4D8] text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Girar 90°</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-[#57464C]">
            <label className="space-y-0.5">
              <span className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Sun className="w-3 h-3 text-[#B85A74]" /> Luz
                </span>
                <span className="font-mono">{adjustments.brightness}%</span>
              </span>
              <input
                type="range"
                min={80}
                max={145}
                value={adjustments.brightness}
                onChange={(e) =>
                  setAdjustments((prev) => ({
                    ...prev,
                    brightness: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#B85A74]"
              />
            </label>

            <label className="space-y-0.5">
              <span className="flex items-center justify-between">
                <span>Contraste</span>
                <span className="font-mono">{adjustments.contrast}%</span>
              </span>
              <input
                type="range"
                min={85}
                max={145}
                value={adjustments.contrast}
                onChange={(e) =>
                  setAdjustments((prev) => ({
                    ...prev,
                    contrast: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#B85A74]"
              />
            </label>

            <label className="space-y-0.5">
              <span className="flex items-center justify-between">
                <span>Color vivo</span>
                <span className="font-mono">{adjustments.saturate}%</span>
              </span>
              <input
                type="range"
                min={75}
                max={155}
                value={adjustments.saturate}
                onChange={(e) =>
                  setAdjustments((prev) => ({
                    ...prev,
                    saturate: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#B85A74]"
              />
            </label>

            <label className="space-y-0.5">
              <span className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <ZoomIn className="w-3 h-3 text-[#B85A74]" /> Zoom
                </span>
                <span className="font-mono">{adjustments.zoom.toFixed(2)}x</span>
              </span>
              <input
                type="range"
                min={1}
                max={1.75}
                step={0.05}
                value={adjustments.zoom}
                onChange={(e) =>
                  setAdjustments((prev) => ({
                    ...prev,
                    zoom: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#B85A74]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => applyPreset('natural')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E5A61] hover:text-[#2D2226] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="rounded-lg border border-[#E2D4D8] bg-white px-3 py-1.5 text-xs font-medium text-[#57464C] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={loadingImage || applying}
                onClick={handleConfirmSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{applying ? 'Guardando...' : 'Aplicar a la foto'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
