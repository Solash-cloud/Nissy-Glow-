import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  HelpCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {AdminProduct, Category, SpecialCollection, UserProfile} from '../../types';
import {
  CORE_14_CATEGORIES,
  dedupeCategoriesCanonical,
} from '../../lib/catalogTaxonomy';
import {
  type AiFootwearAnalysisResponse,
  requestAiFootwearAnalysis,
  saveAdminProduct,
  uploadCatalogMedia,
} from '../../lib/storeService';
import {SmartImage} from '../SmartImage';
import {CameraPhotoCaptureModal} from './CameraPhotoCaptureModal';
import {PhotoStudioEnhancer} from './PhotoStudioEnhancer';
import {PosCameraScannerModal} from './pos/PosCameraScannerModal';

interface FootwearAssistantModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  products: AdminProduct[];
  categories: Category[];
  collections: SpecialCollection[];
  onSaved: () => Promise<void> | void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const QUICK_SHOE_SIZES = [
  '35',
  '36',
  '37',
  '38',
  '39',
  '40',
  '41',
  'US 6',
  'US 7',
  'US 8',
  'US 9',
];

function createEmptyDraft(subcats: string[]) {
  return {
    name: '',
    brand: '',
    footwearType: '',
    color: '',
    shoeSize: '',
    sizePending: true,
    categoryId: 'cat-calzado',
    subcategory: subcats[0] || 'Calzado casual',
    salePrice: 0,
    priceOnConsult: false,
    costPrice: 0,
    stock: 1,
    minStockAlert: 0,
    barcode: '',
    sku: '',
    description: '',
    tagsDraft: 'calzado, segunda mano',
    images: [] as string[],
  };
}

export const FootwearAssistantModal: React.FC<FootwearAssistantModalProps> = ({
  open,
  onClose,
  user,
  products,
  categories,
  collections: _collections,
  onSaved,
  onNotice,
  onError,
}) => {
  const uniqueCategories = useMemo(() => {
    const merged = dedupeCategoriesCanonical(categories).categories;
    const footwearCore = CORE_14_CATEGORIES.find((c) => c.id === 'cat-calzado');
    if (footwearCore && !merged.some((c) => c.id === 'cat-calzado')) {
      merged.push(footwearCore);
    }
    return merged;
  }, [categories]);

  const footwearSubcategories = useMemo(() => {
    return (
      uniqueCategories.find((c) => c.id === 'cat-calzado')?.subcategories ||
      CORE_14_CATEGORIES.find((c) => c.id === 'cat-calzado')?.subcategories || [
        'Tenis y deportivos',
        'Sandalias y plataformas',
        'Tacones y vestidores',
        'Botas y botines',
        'Flats y mocasines',
        'Calzado casual',
      ]
    );
  }, [uniqueCategories]);

  const [draft, setDraft] = useState(() => createEmptyDraft(footwearSubcategories));
  const [hintText, setHintText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiResult, setAiResult] = useState<AiFootwearAnalysisResponse | null>(null);
  const [studioEditIndex, setStudioEditIndex] = useState<number | null>(null);
  const [barcodeCameraOpen, setBarcodeCameraOpen] = useState(false);
  const [photoCameraOpen, setPhotoCameraOpen] = useState(false);
  const [localError, setLocalError] = useState('');

  if (!open || typeof document === 'undefined') return null;

  const reportError = (msg: string) => {
    setLocalError(msg);
    onError(msg);
  };

  const selectedCatSubcategories =
    uniqueCategories.find((c) => c.id === draft.categoryId)?.subcategories ||
    footwearSubcategories;

  const runAnalysis = async (imagesToInspect: string[], overwriteTextFields = true) => {
    if (imagesToInspect.length === 0) {
      reportError('Sube al menos una fotografía del calzado primero.');
      return;
    }
    setAnalyzing(true);
    reportError('');
    try {
      const res = await requestAiFootwearAnalysis({
        imageSrcs: imagesToInspect,
        availableSubcategories: footwearSubcategories,
        hintText,
      });
      setAiResult(res);

      setDraft((prev) => {
        const mergedTags = Array.from(
          new Set([
            ...prev.tagsDraft
              .split(',')
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean),
            ...res.suggestedTags,
            'calzado',
            'segunda mano',
          ])
        );
        const resolvedSize = prev.shoeSize.trim() || (res.sizeFound ? res.detectedSize : '');
        return {
          ...prev,
          categoryId: res.suggestedCategoryId || prev.categoryId || 'cat-calzado',
          subcategory: res.suggestedSubcategory || prev.subcategory,
          footwearType: overwriteTextFields || !prev.footwearType ? res.footwearType : prev.footwearType,
          color: overwriteTextFields || !prev.color ? res.color : prev.color,
          brand: res.detectedBrand ? (overwriteTextFields || !prev.brand ? res.detectedBrand : prev.brand) : prev.brand,
          name: overwriteTextFields || !prev.name ? res.suggestedName : prev.name,
          description: overwriteTextFields || !prev.description ? res.generatedDescription : prev.description,
          shoeSize: resolvedSize,
          sizePending: !resolvedSize,
          tagsDraft: mergedTags.join(', '),
        };
      });
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'No se pudo analizar la fotografía del calzado.');
    } finally {
      setAnalyzing(false);
    }
  };

  const uploadFilesAndAnalyze = async (rawFiles: File[]) => {
    const files = rawFiles.slice(0, Math.max(0, 4 - draft.images.length));
    if (files.length === 0) return;

    setUploading(true);
    reportError('');
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const url = await uploadCatalogMedia(file);
        uploadedUrls.push(url);
      }
      const nextImages = [...draft.images, ...uploadedUrls].slice(0, 4);
      setDraft((prev) => ({...prev, images: nextImages}));
      await runAnalysis(nextImages, draft.images.length === 0 || !draft.name.trim());
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'No se pudo subir la fotografía.');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const files = Array.from(inputEl.files || []);
    try {
      await uploadFilesAndAnalyze(files);
    } finally {
      inputEl.value = '';
    }
  };

  const resetFormForNextPair = () => {
    setDraft(createEmptyDraft(footwearSubcategories));
    setHintText('');
    setAiResult(null);
    setStudioEditIndex(null);
    setLocalError('');
  };

  const persistFootwearProduct = async (addAnotherAfter: boolean) => {
    const cleanName = draft.name.trim();
    if (cleanName.length < 2) {
      reportError('Escribe o confirma el nombre del calzado antes de guardar.');
      return;
    }
    if (!draft.priceOnConsult && Number(draft.salePrice || 0) <= 0) {
      reportError('Ingresa el precio de venta en Lempiras o marca "Precio por consulta".');
      return;
    }

    setSaving(true);
    reportError('');
    try {
      const cleanSize = draft.shoeSize.trim();
      const parsedTags = Array.from(
        new Set([
          ...draft.tagsDraft
            .split(',')
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean),
          'calzado',
          'segunda mano',
        ])
      );

      await saveAdminProduct(
        {
          name: cleanName,
          sku: draft.sku.trim(),
          barcode: draft.barcode.trim().toUpperCase(),
          brand: draft.brand.trim(),
          footwearType: draft.footwearType.trim(),
          color: draft.color.trim(),
          shoeSize: cleanSize,
          sizePending: !cleanSize,
          condition: 'segunda_mano',
          isNew: false,
          categoryId: draft.categoryId || 'cat-calzado',
          subcategory: draft.subcategory || footwearSubcategories[0] || 'Calzado casual',
          salePrice: draft.priceOnConsult ? 0 : Number(draft.salePrice || 0),
          priceOnConsult: draft.priceOnConsult,
          costPrice: Math.max(0, Number(draft.costPrice || 0)),
          stock: Math.max(0, Math.floor(Number(draft.stock || 0))),
          minStockAlert: Math.max(0, Math.floor(Number(draft.minStockAlert ?? 1))),
          status: Math.max(0, Math.floor(Number(draft.stock || 0))) > 0 ? 'disponible' : 'agotado',
          discountPercent: 0,
          isFeatured: false,
          collectionIds: [],
          characters: [],
          tags: parsedTags,
          description: draft.description.trim(),
          images: draft.images,
        },
        products,
        user.email
      );

      await onSaved();
      onNotice(
        cleanSize
          ? `Calzado "${cleanName}" (Talla ${cleanSize} · Segunda mano) guardado.`
          : `Calzado "${cleanName}" guardado con talla pendiente por confirmar.`
      );

      if (addAnotherAfter) {
        resetFormForNextPair();
      } else {
        resetFormForNextPair();
        onClose();
      }
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'No se pudo guardar el calzado.');
    } finally {
      setSaving(false);
    }
  };

  const sizeMissing = !draft.shoeSize.trim();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/60 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-5 sm:p-6 space-y-5 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFE3E6] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#B85A74]" />
              <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                Asistente Inteligente de Calzado
              </h3>
            </div>
            <p className="text-xs text-[#6E5A61] mt-0.5">
              Clasificado siempre como <strong className="text-[#2D2226]">Segunda Mano</strong> · Reconoce tipo, color, marca visible y busca la talla sin inventar datos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
            aria-label="Cerrar asistente de calzado"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {localError && (
          <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs text-[#993333] flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{localError}</span>
            </div>
            <button
              type="button"
              onClick={() => setLocalError('')}
              className="text-[#993333] hover:opacity-70 cursor-pointer shrink-0"
              aria-label="Ocultar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Step 1: Photo Upload + Tag Close-up */}
        <div className="rounded-xl border border-[#EFE3E6] bg-[#FDF7F9] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#2D2226]">
                1. Sube fotografía(s) del calzado (máx. 4)
              </div>
              <p className="text-[11px] text-[#6E5A61]">
                Tip: Si puedes, agrega una segunda foto de la etiqueta, plantilla o interior para leer la talla automáticamente.
              </p>
            </div>
            {draft.images.length > 0 && (
              <button
                type="button"
                disabled={analyzing}
                onClick={() => void runAnalysis(draft.images, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D2226] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#443439] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
                <span>{analyzing ? 'Analizando fotos...' : 'Volver a analizar con IA'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {draft.images.map((img, i) => (
              <div
                key={`${img}-${i}`}
                className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#EFE3E6] bg-white"
              >
                <SmartImage src={img} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    if (studioEditIndex === i) setStudioEditIndex(null);
                    setDraft((prev) => ({
                      ...prev,
                      images: prev.images.filter((_, idx) => idx !== i),
                    }));
                  }}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white text-xs leading-none cursor-pointer"
                  aria-label="Quitar foto"
                >
                  ×
                </button>
                <button
                  type="button"
                  onClick={() => setStudioEditIndex(i)}
                  className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/60 py-0.5 text-[10px] font-medium text-white hover:bg-[#B85A74] cursor-pointer"
                >
                  <Wand2 className="w-2.5 h-2.5" />
                  <span>Mejorar</span>
                </button>
              </div>
            ))}

            {draft.images.length < 4 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setPhotoCameraOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-4 py-3 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {uploading
                      ? 'Subiendo foto...'
                      : analyzing
                      ? 'IA analizando...'
                      : draft.images.length === 0
                      ? 'Tomar foto con cámara'
                      : 'Foto de etiqueta con cámara'}
                  </span>
                </button>
                <label className="relative inline-flex items-center gap-2 rounded-xl border border-dashed border-[#C99BA8] bg-white px-4 py-3 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer">
                  <Upload className="w-4 h-4 text-[#B85A74]" />
                  <span>
                    {uploading
                      ? 'Subiendo...'
                      : draft.images.length === 0
                      ? 'Subir de galería'
                      : 'Agregar de galería'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handleUploadPhotos}
                    className="sr-only"
                  />
                </label>
              </div>
            )}
          </div>

          {studioEditIndex !== null && draft.images[studioEditIndex] && (
            <PhotoStudioEnhancer
              imageSrc={draft.images[studioEditIndex]}
              onCancel={() => setStudioEditIndex(null)}
              onApply={async (enhancedFile) => {
                const url = await uploadCatalogMedia(enhancedFile);
                setDraft((prev) => {
                  const next = [...prev.images];
                  next[studioEditIndex] = url;
                  return {...prev, images: next};
                });
                setStudioEditIndex(null);
                onNotice('Fotografía mejorada.');
              }}
            />
          )}

          {aiResult && !aiResult.isFootwear && (
            <div className="rounded-xl border border-[#E5C69A] bg-[#FFF8EB] px-3 py-2 text-xs text-[#5E4116] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Esta foto no parece mostrar calzado con claridad, pero igual puedes editar los campos manualmente antes de guardar.
              </span>
            </div>
          )}
        </div>

        {/* Size Discovery / Exact Question Banner */}
        {(aiResult || draft.images.length > 0) && (
          <div
            className={`rounded-xl border px-4 py-3 space-y-2.5 ${
              sizeMissing
                ? 'border-[#D4AF7A] bg-[#FFF9EF]'
                : 'border-[#C5E3D2] bg-[#EEF7F2]'
            }`}
          >
            {sizeMissing ? (
              <>
                <div className="flex items-start gap-2 text-[#5E4116]">
                  <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <div>
                    <div className="text-xs font-bold">
                      {aiResult?.sizeQuestion || '¿Qué talla tiene este par?'}
                    </div>
                    <p className="text-[11px] text-[#7B521F] mt-0.5">
                      No se distingue la talla en etiqueta, plantilla ni interior. Escríbela aquí o déjala en blanco para guardar el par con talla pendiente de confirmar.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_SHOE_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          shoeSize: sz,
                          sizePending: false,
                        }))
                      }
                      className="rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1 text-[11px] font-mono font-semibold text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-[#266B48]">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Talla: <strong className="font-mono">{draft.shoeSize}</strong>
                    {aiResult?.sizeFound && aiResult.sizeEvidence
                      ? ` (${aiResult.sizeEvidence})`
                      : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({...prev, shoeSize: '', sizePending: true}))
                  }
                  className="text-[11px] underline cursor-pointer"
                >
                  Marcar pendiente
                </button>
              </div>
            )}
          </div>
        )}

        {/* Editable Product Fields */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void persistFootwearProduct(false);
          }}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE3E6] bg-[#FAF6F7] px-3.5 py-2 text-xs">
            <span className="font-semibold text-[#2D2226]">
              Condición: <span className="text-[#B85A74]">Segunda mano</span> (nunca nuevo)
            </span>
            <span className="text-[11px] text-[#6E5A61]">
              Puedes editar cualquier dato antes de guardar
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Nombre del producto *
              </label>
              <input
                required
                value={draft.name}
                onChange={(e) => setDraft({...draft, name: e.target.value})}
                placeholder="Ej. Tenis Nike Blancos o Sandalias Beiges"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Marca (solo si es visible)
              </label>
              <input
                value={draft.brand}
                onChange={(e) => setDraft({...draft, brand: e.target.value})}
                placeholder="Sin marca / no visible"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Tipo de calzado
              </label>
              <input
                value={draft.footwearType}
                onChange={(e) => setDraft({...draft, footwearType: e.target.value})}
                placeholder="Ej. Tenis, Sandalias, Tacones"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Color visible
              </label>
              <input
                value={draft.color}
                onChange={(e) => setDraft({...draft, color: e.target.value})}
                placeholder="Ej. Blanco con rosado"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Talla (puede quedar pendiente)
              </label>
              <input
                value={draft.shoeSize}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    shoeSize: e.target.value,
                    sizePending: !e.target.value.trim(),
                  })
                }
                placeholder="Pendiente por confirmar"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Categoría
              </label>
              <select
                value={draft.categoryId}
                onChange={(e) => {
                  const nextCat = uniqueCategories.find((c) => c.id === e.target.value);
                  setDraft({
                    ...draft,
                    categoryId: e.target.value,
                    subcategory: nextCat?.subcategories[0] || '',
                  });
                }}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
              >
                {uniqueCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Subcategoría
              </label>
              <input
                list="footwear-subcats"
                value={draft.subcategory}
                onChange={(e) => setDraft({...draft, subcategory: e.target.value})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
              />
              <datalist id="footwear-subcats">
                {selectedCatSubcategories.map((sub) => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Precio venta (L) *
              </label>
              <input
                required={!draft.priceOnConsult}
                disabled={draft.priceOnConsult}
                type="number"
                step="0.01"
                min={draft.priceOnConsult ? 0 : 1}
                value={draft.priceOnConsult ? 0 : draft.salePrice || ''}
                onChange={(e) =>
                  setDraft({...draft, salePrice: Number(e.target.value), priceOnConsult: false})
                }
                placeholder="Ej. 450"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono disabled:bg-[#F5EEF0]"
              />
              <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#6E5A61] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.priceOnConsult}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      priceOnConsult: e.target.checked,
                      salePrice: e.target.checked ? 0 : draft.salePrice,
                    })
                  }
                />
                <span>Precio por consulta</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Precio compra (L)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={draft.costPrice || ''}
                onChange={(e) => setDraft({...draft, costPrice: Number(e.target.value)})}
                placeholder="0"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Cantidad (pares)
              </label>
              <input
                type="number"
                min={0}
                value={draft.stock}
                onChange={(e) => setDraft({...draft, stock: Number(e.target.value)})}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Código de barras (opcional)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  value={draft.barcode}
                  onChange={(e) =>
                    setDraft({...draft, barcode: e.target.value.toUpperCase()})
                  }
                  placeholder="Escanea etiqueta o genera un código interno"
                  className="flex-1 min-w-[150px] rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-mono uppercase"
                />
                <button
                  type="button"
                  onClick={() => setBarcodeCameraOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2D2226] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Cámara</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      barcode: `NG${String(Math.floor(100000 + Math.random() * 899999))}`,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-2 text-xs font-semibold text-[#7D3A4F] cursor-pointer"
                >
                  <Barcode className="w-3.5 h-3.5" />
                  <span>Generar</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Descripción
              </label>
              <textarea
                rows={2}
                value={draft.description}
                onChange={(e) => setDraft({...draft, description: e.target.value})}
                placeholder="Calzado de segunda mano en excelente estado..."
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#EFE3E6]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E2D4D8] px-4 py-2 text-xs font-medium text-[#57464C] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving || uploading || analyzing}
              onClick={() => void persistFootwearProduct(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#B85A74] bg-[#FDF7F9] px-4 py-2 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] disabled:opacity-55 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{saving ? 'Guardando...' : 'Guardar y subir otro par'}</span>
            </button>
            <button
              type="submit"
              disabled={saving || uploading || analyzing}
              className="rounded-xl bg-[#B85A74] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
            >
              {saving
                ? 'Guardando...'
                : sizeMissing
                ? 'Guardar (talla pendiente)'
                : 'Guardar calzado'}
            </button>
          </div>
        </form>
      </div>

      <PosCameraScannerModal
        open={barcodeCameraOpen}
        mode="barcode-only"
        onClose={() => setBarcodeCameraOpen(false)}
        onBarcodeScanned={(code) => {
          setDraft((prev) => ({...prev, barcode: code.trim().toUpperCase()}));
          setBarcodeCameraOpen(false);
          return {matched: true};
        }}
      />

      <CameraPhotoCaptureModal
        open={photoCameraOpen}
        title="Fotografiar calzado"
        subtitle="Toma foto del zapato o acércate a la etiqueta/plantilla para detectar la talla."
        onClose={() => setPhotoCameraOpen(false)}
        onCaptureFile={async (file) => {
          await uploadFilesAndAnalyze([file]);
        }}
      />
    </div>,
    document.body
  );
};
