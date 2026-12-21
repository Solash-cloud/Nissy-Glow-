import React, {useCallback, useDeferredValue, useEffect, useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FolderKanban,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AdminModuleId,
  AdminProduct,
  Category,
  ProductStatus,
  SpecialCollection,
  UserProfile,
} from '../../types';
import {formatLempiras, isLowStockProduct} from '../../lib/api';
import {
  DEFAULT_SPECIAL_COLLECTIONS,
  dedupeCategoriesCanonical,
  inferSmartClassificationFromText,
} from '../../lib/catalogTaxonomy';
import {
  deleteAdminProduct,
  fetchAdminProductsAndCategories,
  requestAiProductOrganization,
  saveAdminProduct,
  uploadCatalogMedia,
} from '../../lib/storeService';
import {SmartImage} from '../SmartImage';
import {BarcodeGraphic} from './BarcodeGraphic';
import {CameraPhotoCaptureModal} from './CameraPhotoCaptureModal';
import {PhotoStudioEnhancer} from './PhotoStudioEnhancer';
import {ExcelInventoryModal} from './ExcelInventoryModal';
import {FootwearAssistantModal} from './FootwearAssistantModal';
import {PosCameraScannerModal} from './pos/PosCameraScannerModal';

interface AdminProductsModuleProps {
  user: UserProfile;
  initialEditProduct?: Partial<AdminProduct> | null;
  onClearInitialEdit?: () => void;
  onDataMutated: () => void;
  onNavigateModule: (mod: AdminModuleId) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminProductsModule: React.FC<AdminProductsModuleProps> = ({
  user,
  initialEditProduct,
  onClearInitialEdit,
  onDataMutated,
  onNavigateModule,
  onNotice,
  onError,
}) => {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<SpecialCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(25);

  const [editingProduct, setEditingProduct] = useState<Partial<AdminProduct> | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');
  const [charactersDraft, setCharactersDraft] = useState('');
  const [aiOrganizing, setAiOrganizing] = useState(false);
  const [checkingCategoryAi, setCheckingCategoryAi] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [studioEditIndex, setStudioEditIndex] = useState<number | null>(null);
  const [quickUploadingId, setQuickUploadingId] = useState<string | null>(null);
  const [labelPreviewProduct, setLabelPreviewProduct] = useState<AdminProduct | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [footwearModalOpen, setFootwearModalOpen] = useState(false);
  const [onlySizePendingFilter, setOnlySizePendingFilter] = useState(false);
  const [barcodeCameraOpen, setBarcodeCameraOpen] = useState(false);
  const [photoCameraOpen, setPhotoCameraOpen] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [aiClassHint, setAiClassHint] = useState<{
    suggestedCategoryId: string;
    suggestedCategoryName: string;
    suggestedSubcategory: string;
    categoryMismatch: boolean;
    subcategoryMismatch: boolean;
    mismatchReason: string;
    autoFilled: boolean;
    usedImage: boolean;
    sizeQuestion?: string;
  } | null>(null);

  const uniqueCategories = useMemo(
    () => dedupeCategoriesCanonical(categories).categories,
    [categories]
  );

  const loadProducts = async () => {
    setLoading(true);
    try {
      const res = await fetchAdminProductsAndCategories();
      setProducts(res.products);
      setCategories(res.categories);
      setCollections(res.collections);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al cargar productos.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts();
  }, []);

  const openProductEditor = (prod: Partial<AdminProduct>) => {
    setEditingProduct(prod);
    setTagsDraft((prod.tags || []).join(', '));
    setCharactersDraft((prod.characters || []).join(', '));
    setAiClassHint(null);
    setEditorError('');
    setStudioEditIndex(null);
    setBarcodeCameraOpen(false);
  };

  useEffect(() => {
    if (initialEditProduct) {
      openProductEditor(initialEditProduct);
      onClearInitialEdit?.();
    }
  }, [initialEditProduct]);

  const runSmartCategoryCheck = async (
    targetProd: Partial<AdminProduct>,
    options: {autoFillIfEmpty: boolean; silent?: boolean}
  ) => {
    const cleanName = (targetProd.name || '').trim();
    const hasImage = Boolean(targetProd.images?.[0]);
    if (cleanName.length < 2 && !hasImage) {
      if (!options.silent) {
        onError('Sube una fotografía o escribe el nombre del producto primero.');
      }
      return;
    }
    setCheckingCategoryAi(true);
    if (!options.silent) onError('');
    try {
      const currentCatObj = uniqueCategories.find((c) => c.id === targetProd.categoryId);
      const isNewDefaultCategory = !targetProd.id && targetProd.categoryId === (uniqueCategories[0]?.id || '');
      const hasExplicitCategory =
        Boolean(targetProd.categoryId) &&
        (!isNewDefaultCategory || Boolean(targetProd.subcategory?.trim()));
      const currentCatName = hasExplicitCategory ? currentCatObj?.name || '' : '';
      const activeCols = collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS;

      const suggestion = await requestAiProductOrganization({
        name: cleanName,
        imageSrc: targetProd.images?.[0],
        currentDescription: targetProd.description,
        currentCategory: currentCatName,
        currentSubcategory: targetProd.subcategory,
        categories: uniqueCategories,
        collections: activeCols,
      });

      const suggestedCatName =
        uniqueCategories.find((c) => c.id === suggestion.suggestedCategoryId)?.name || 'Categoría';

      let didAutoFill = false;
      const shouldAutoFillBoth =
        options.autoFillIfEmpty &&
        (!targetProd.categoryId || (!targetProd.id && isNewDefaultCategory && !targetProd.subcategory?.trim()));
      const shouldAutoFillSubOnly =
        options.autoFillIfEmpty &&
        !shouldAutoFillBoth &&
        !targetProd.subcategory?.trim() &&
        !suggestion.categoryMismatch;

      if (shouldAutoFillBoth || shouldAutoFillSubOnly || (!cleanName && suggestion.suggestedName) || suggestion.isFootwear) {
        didAutoFill = true;
        setEditingProduct((prev) => {
          if (!prev) return prev;
          const nextCatId = shouldAutoFillBoth
            ? suggestion.suggestedCategoryId || prev.categoryId
            : prev.categoryId;
          const isFootwearProduct =
            suggestion.isFootwear || nextCatId === 'cat-calzado' || prev.condition === 'segunda_mano';
          const resolvedSize = prev.shoeSize?.trim() || (suggestion.sizeFound ? suggestion.detectedSize : '') || '';
          return {
            ...prev,
            name: prev.name?.trim() ? prev.name : suggestion.suggestedName || prev.name,
            categoryId: nextCatId,
            subcategory:
              suggestion.suggestedSubcategory ||
              prev.subcategory ||
              uniqueCategories.find((c) => c.id === nextCatId)?.subcategories[0] ||
              '',
            condition: isFootwearProduct ? 'segunda_mano' : prev.condition || 'nuevo',
            isNew: isFootwearProduct ? false : prev.isNew,
            color: prev.color || suggestion.detectedColor || '',
            footwearType: prev.footwearType || suggestion.detectedFootwearType || '',
            shoeSize: resolvedSize,
            sizePending: isFootwearProduct ? !resolvedSize : Boolean(prev.sizePending),
          };
        });
      }

      const mismatchFlag = !didAutoFill && (suggestion.categoryMismatch || suggestion.subcategoryMismatch);
      setAiClassHint({
        suggestedCategoryId: suggestion.suggestedCategoryId,
        suggestedCategoryName: suggestedCatName,
        suggestedSubcategory: suggestion.suggestedSubcategory,
        categoryMismatch: mismatchFlag && suggestion.categoryMismatch,
        subcategoryMismatch: mismatchFlag && suggestion.subcategoryMismatch,
        mismatchReason: suggestion.mismatchReason,
        autoFilled: didAutoFill,
        usedImage: hasImage,
        sizeQuestion: suggestion.isFootwear && !suggestion.sizeFound ? suggestion.sizeQuestion || '¿Qué talla tiene este par?' : '',
      });
    } catch (err) {
      if (!options.silent) {
        onError(err instanceof Error ? err.message : 'No se pudo verificar la categoría con IA.');
      }
    } finally {
      setCheckingCategoryAi(false);
    }
  };

  const handleAiOrganizeEditor = async (
    overwriteDescription: boolean,
    targetOverride?: Partial<AdminProduct>,
    options?: {overwriteName?: boolean}
  ) => {
    const target = targetOverride || editingProduct;
    if (!target) return;
    const cleanName = (target.name || '').trim();
    const hasImage = Boolean(target.images?.[0]);
    if (cleanName.length < 2 && !hasImage) {
      onError('Sube una fotografía o escribe el nombre del producto para que la IA lo analice.');
      return;
    }
    setAiOrganizing(true);
    onError('');
    try {
      const catName = uniqueCategories.find((c) => c.id === target.categoryId)?.name || '';
      const activeCols = collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS;
      const suggestion = await requestAiProductOrganization({
        name: cleanName,
        imageSrc: target.images?.[0],
        currentDescription: target.description,
        currentCategory: catName,
        currentSubcategory: target.subcategory,
        categories: uniqueCategories,
        collections: activeCols,
      });

      const currentTags = tagsDraft.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const mergedTags = Array.from(new Set([...currentTags, ...suggestion.suggestedTags]));
      const currentChars = charactersDraft.split(',').map((s) => s.trim()).filter(Boolean);
      const mergedChars = Array.from(new Set([...currentChars, ...suggestion.detectedCharacters]));
      const mergedCols = Array.from(
        new Set([...(target.collectionIds || []), ...suggestion.suggestedCollectionIds])
      );
      const suggestedCatName =
        uniqueCategories.find((c) => c.id === suggestion.suggestedCategoryId)?.name || '';

      setTagsDraft(mergedTags.join(', '));
      setCharactersDraft(mergedChars.join(', '));
      const nextCatId = suggestion.suggestedCategoryId || target.categoryId || '';
      const isFootwearResult =
        suggestion.isFootwear || nextCatId === 'cat-calzado' || target.condition === 'segunda_mano';
      const resolvedSize = (target.shoeSize || '').trim() || (suggestion.sizeFound ? suggestion.detectedSize : '') || '';
      const askSizeMsg = isFootwearResult && !resolvedSize ? suggestion.sizeQuestion || '¿Qué talla tiene este par?' : '';

      setEditingProduct((prev) =>
        prev
          ? {
              ...prev,
              name:
                options?.overwriteName || !prev.name?.trim()
                  ? suggestion.suggestedName || prev.name || ''
                  : prev.name,
              categoryId: suggestion.suggestedCategoryId || prev.categoryId,
              subcategory: suggestion.suggestedSubcategory || prev.subcategory || '',
              collectionIds: mergedCols,
              brand: prev.brand || suggestion.detectedBrand || '',
              condition: isFootwearResult ? 'segunda_mano' : prev.condition || 'nuevo',
              isNew: isFootwearResult ? false : prev.isNew,
              color: prev.color || suggestion.detectedColor || '',
              footwearType: prev.footwearType || suggestion.detectedFootwearType || '',
              shoeSize: prev.shoeSize?.trim() || resolvedSize,
              sizePending: isFootwearResult ? !(prev.shoeSize?.trim() || resolvedSize) : Boolean(prev.sizePending),
              tags: mergedTags,
              characters: mergedChars,
              description:
                overwriteDescription || !prev.description?.trim()
                  ? suggestion.generatedDescription
                  : prev.description,
            }
          : prev
      );
      setAiClassHint({
        suggestedCategoryId: suggestion.suggestedCategoryId,
        suggestedCategoryName: suggestedCatName,
        suggestedSubcategory: suggestion.suggestedSubcategory,
        categoryMismatch: false,
        subcategoryMismatch: false,
        mismatchReason: '',
        autoFilled: true,
        usedImage: hasImage,
        sizeQuestion: askSizeMsg,
      });
      onNotice(
        askSizeMsg
          ? `IA analizó el calzado (Segunda mano). ${askSizeMsg}`
          : hasImage
          ? `IA analizó tu foto y completó los datos (${suggestedCatName}).`
          : 'Sugerencia inteligente aplicada.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'La IA no pudo analizar el producto.');
    } finally {
      setAiOrganizing(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingProduct(true);
    try {
      const wasEdit = Boolean(editingProduct.id);
      const parsedTags = tagsDraft.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const parsedCharacters = charactersDraft.split(',').map((s) => s.trim()).filter(Boolean);

      let finalCategoryId = editingProduct.categoryId || uniqueCategories[0]?.id || 'cat-belleza';
      let finalSubcategory = (editingProduct.subcategory || '').trim();

      if (!finalSubcategory && (editingProduct.name || '').trim().length >= 2) {
        if (aiClassHint && aiClassHint.suggestedCategoryId === finalCategoryId && aiClassHint.suggestedSubcategory) {
          finalSubcategory = aiClassHint.suggestedSubcategory;
        } else {
          const activeCols = collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS;
          const fallback = inferSmartClassificationFromText(
            {
              name: editingProduct.name || '',
              description: editingProduct.description,
              categoryId: finalCategoryId,
            },
            uniqueCategories,
            activeCols
          );
          const matchedCat = uniqueCategories.find((c) => c.id === finalCategoryId);
          finalSubcategory =
            fallback.categoryId === finalCategoryId && fallback.subcategory
              ? fallback.subcategory
              : matchedCat?.subcategories[0] || '';
        }
      }

      const isFootwearSave =
        finalCategoryId === 'cat-calzado' ||
        editingProduct.condition === 'segunda_mano' ||
        Boolean((editingProduct.footwearType || '').trim());
      const cleanShoeSize = (editingProduct.shoeSize || '').trim();

      await saveAdminProduct(
        {
          ...editingProduct,
          categoryId: finalCategoryId,
          subcategory: finalSubcategory,
          condition: isFootwearSave ? 'segunda_mano' : editingProduct.condition || 'nuevo',
          isNew: isFootwearSave ? false : Boolean(editingProduct.isNew),
          shoeSize: cleanShoeSize,
          sizePending: isFootwearSave ? !cleanShoeSize : Boolean(editingProduct.sizePending && !cleanShoeSize),
          color: (editingProduct.color || '').trim(),
          footwearType: (editingProduct.footwearType || '').trim(),
          tags: parsedTags,
          characters: parsedCharacters,
        },
        products,
        user.email
      );
      onNotice(wasEdit ? 'Producto actualizado correctamente.' : 'Producto agregado al catálogo.');
      setEditingProduct(null);
      setAiClassHint(null);
      await loadProducts();
      onDataMutated();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Error al guardar producto.';
      setEditorError(msg);
      onError(msg);
    } finally {
      setSavingProduct(false);
    }
  };

  const processEditorPhotoFile = async (file: File) => {
    if (!editingProduct) return;
    setUploadingPhoto(true);
    setEditorError('');
    onError('');
    try {
      const url = await uploadCatalogMedia(file);
      const nextImages = [...(editingProduct.images || []), url];
      const nextProduct = {...editingProduct, images: nextImages};
      setEditingProduct(nextProduct);
      if (!(nextProduct.name || '').trim() || !(nextProduct.description || '').trim()) {
        await handleAiOrganizeEditor(false, nextProduct);
      } else {
        void runSmartCategoryCheck(nextProduct, {autoFillIfEmpty: true, silent: true});
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al subir foto.';
      setEditorError(msg);
      onError(msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUploadProductPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    try {
      if (file) {
        await processEditorPhotoFile(file);
      }
    } finally {
      inputEl.value = '';
    }
  };

  const handleQuickPhotoUpload = async (p: AdminProduct, e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget;
    const file = inputEl.files?.[0];
    if (!file) {
      inputEl.value = '';
      return;
    }
    setQuickUploadingId(p.id);
    try {
      const url = await uploadCatalogMedia(file);
      await saveAdminProduct({...p, images: [url, ...p.images.filter((x) => x !== url)]}, products, user.email);
      await loadProducts();
      onDataMutated();
      onNotice(`Foto actualizada para "${p.name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo subir la foto.');
    } finally {
      inputEl.value = '';
      setQuickUploadingId(null);
    }
  };

  const printLabel = () => {
    document.body.classList.add('ng-printing');
    const cleanup = () => {
      document.body.classList.remove('ng-printing');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1200);
    }, 60);
  };

  const sizePendingCount = useMemo(
    () => products.filter((p) => p.sizePending || (p.categoryId === 'cat-calzado' && !p.shoeSize?.trim())).length,
    [products]
  );

  const deferredProductSearch = useDeferredValue(productSearch);

  useEffect(() => {
    setVisibleLimit(25);
  }, [deferredProductSearch, categoryFilter, onlySizePendingFilter]);

  const categoryNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categories) m.set(c.id, c.name);
    return m;
  }, [categories]);

  const searchIndexById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of products) {
      m.set(
        p.id,
        [
          p.name,
          p.sku,
          p.barcode || '',
          p.brand || '',
          p.shoeSize || '',
          p.color || '',
          p.footwearType || '',
          p.condition === 'segunda_mano' ? 'segunda mano usado' : '',
          categoryNameById.get(p.categoryId) || '',
        ]
          .join(' ')
          .toLowerCase()
      );
    }
    return m;
  }, [products, categoryNameById]);

  const filteredProducts = useMemo(() => {
    const q = deferredProductSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (onlySizePendingFilter && !(p.sizePending || (p.categoryId === 'cat-calzado' && !p.shoeSize?.trim()))) {
        return false;
      }
      if (!q) return true;
      return (searchIndexById.get(p.id) || '').includes(q);
    });
  }, [products, deferredProductSearch, categoryFilter, onlySizePendingFilter, searchIndexById]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleLimit),
    [filteredProducts, visibleLimit]
  );

  const productsMissingDescriptionCount = useMemo(
    () => products.filter((p) => !p.description || p.description.trim().length < 10).length,
    [products]
  );

  const handleOpenEditorStable = useCallback((prod: Partial<AdminProduct>) => {
    openProductEditor(prod);
  }, []);

  const mobileProductCards = useMemo(
    () =>
      visibleProducts.map((p) => (
        <div key={p.id} className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-3">
          <div className="flex items-start gap-3">
            {p.images[0] ? (
              <SmartImage
                src={p.images[0]}
                alt=""
                className="w-14 h-14 rounded-lg object-cover bg-[#FAF4F6] border border-[#EFE3E6] shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-[#FDF5F7] border border-dashed border-[#D4AF7A] flex items-center justify-center text-[10px] text-[#9E4860] shrink-0">
                Sin foto
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5A61]">
                <span className="font-mono font-semibold text-[#8E622B]">
                  {p.sku}{p.barcode ? ` · ${p.barcode}` : ''}
                </span>
                <span className="font-mono tabular-nums">Stock: {p.stock}</span>
              </div>
              <div className="font-semibold text-sm text-[#2D2226] mt-0.5">{p.name}</div>
              <div className="text-[11px] text-[#7D6870]">
                {categoryNameById.get(p.categoryId) || 'Sin categoría'}
                {p.condition === 'segunda_mano' ? ' · Segunda mano' : ''}
                {p.shoeSize ? ` · Talla ${p.shoeSize}` : p.sizePending ? ' · Talla pendiente' : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs border-t border-[#F5EBEE] pt-2">
            <span className="font-mono font-semibold text-[#2D2226] tabular-nums">
              {p.priceOnConsult || p.salePrice <= 0 ? 'Por consulta' : formatLempiras(p.salePrice)}
            </span>
            <span className="font-mono text-[#7D6870] tabular-nums">
              Compra: {formatLempiras(p.costPrice)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenEditorStable(p)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2D2226] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Editar</span>
            </button>
            <button
              type="button"
              onClick={() => setLabelPreviewProduct(p)}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-medium text-[#57464C] cursor-pointer"
            >
              <Barcode className="w-3.5 h-3.5" />
              <span>Etiqueta</span>
            </button>
            <label className="relative inline-flex items-center justify-center gap-1 rounded-lg border border-[#E5C69A] bg-[#FDF7F9] px-3 py-2 text-xs font-semibold text-[#7D3A4F] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{quickUploadingId === p.id ? '...' : 'Foto'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={quickUploadingId === p.id}
                className="sr-only"
                onChange={(e) => handleQuickPhotoUpload(p, e)}
              />
            </label>
          </div>
        </div>
      )),
    [visibleProducts, categoryNameById, quickUploadingId, handleOpenEditorStable]
  );

  const desktopProductRows = useMemo(
    () =>
      visibleProducts.map((p) => (
        <tr key={p.id} className="hover:bg-[#FDF9FA]">
          <td className="px-4 py-3">
            <div className="flex items-center gap-3">
              {p.images[0] ? (
                <SmartImage
                  src={p.images[0]}
                  alt=""
                  className="w-10 h-10 rounded-lg object-cover border border-[#EFE3E6] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-[#FDF5F7] border border-dashed border-[#D4AF7A] flex items-center justify-center text-[9px] text-[#9E4860] shrink-0">
                  Sin foto
                </div>
              )}
              <div>
                <div className="font-semibold text-[#2D2226]">{p.name}</div>
                {(p.brand || p.condition === 'segunda_mano' || p.shoeSize || p.sizePending) && (
                  <div className="text-[11px] text-[#7D6870]">
                    {[
                      p.brand,
                      p.condition === 'segunda_mano' ? 'Segunda mano' : '',
                      p.shoeSize
                        ? `Talla ${p.shoeSize}`
                        : p.sizePending
                        ? 'Talla pendiente'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </div>
            </div>
          </td>
          <td className="px-4 py-3 font-mono">
            <div className="font-semibold text-[#2D2226]">{p.sku}</div>
            {p.barcode && <div className="text-[10px] text-[#6E5A61]">{p.barcode}</div>}
          </td>
          <td className="px-4 py-3 text-[#57464C]">
            <div>{categoryNameById.get(p.categoryId) || '—'}</div>
            {p.subcategory && <div className="text-[10px] text-[#8E767E]">{p.subcategory}</div>}
          </td>
          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6E5A61]">
            {formatLempiras(p.costPrice)}
          </td>
          <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#2D2226]">
            {p.priceOnConsult || p.salePrice <= 0 ? 'Consulta' : formatLempiras(p.salePrice)}
          </td>
          <td className="px-4 py-3 text-right font-mono tabular-nums">
            <span
              className={
                p.stock <= 0 || p.status === 'agotado'
                  ? 'font-bold text-[#993333]'
                  : isLowStockProduct(p)
                  ? 'font-bold text-[#9A6324]'
                  : 'text-[#2D2226]'
              }
            >
              {p.stock}
            </span>
          </td>
          <td className="px-4 py-3 text-right">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                title="Imprimir etiqueta con código de barras"
                onClick={() => setLabelPreviewProduct(p)}
                className="p-1.5 rounded-lg border border-[#E2D4D8] text-[#57464C] hover:border-[#B85A74] cursor-pointer"
              >
                <Barcode className="w-3.5 h-3.5" />
              </button>
              <label
                title="Subir foto rápida"
                className="relative p-1.5 rounded-lg border border-[#E5C69A] bg-[#FDF7F9] text-[#7D3A4F] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  disabled={quickUploadingId === p.id}
                  className="sr-only"
                  onChange={(e) => handleQuickPhotoUpload(p, e)}
                />
              </label>
              <button
                type="button"
                onClick={() => handleOpenEditorStable(p)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2D4D8] text-[11px] font-medium text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteAdminProduct(p.id);
                  await loadProducts();
                  onDataMutated();
                  onNotice('Producto eliminado.');
                }}
                aria-label="Eliminar"
                className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] hover:bg-[#FDF0F0] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </td>
        </tr>
      )),
    [visibleProducts, categoryNameById, quickUploadingId, handleOpenEditorStable]
  );

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando catálogo de productos...</p>;
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Buscar por nombre, SKU, talla o código..."
              className="w-full rounded-xl border border-[#E2D4D8] bg-white pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
          >
            <option value="all">Todas las categorías ({products.length})</option>
            {uniqueCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {sizePendingCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlySizePendingFilter((prev) => !prev)}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
                onlySizePendingFilter
                  ? 'border-[#B45309] bg-[#FFF8EB] text-[#9A6324]'
                  : 'border-[#E5C69A] bg-white text-[#7B521F] hover:bg-[#FFF9EF]'
              }`}
            >
              Talla pendiente ({sizePendingCount})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFootwearModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2D2226] bg-[#2D2226] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#D4AF7A]" />
            <span>Subir calzado (IA)</span>
          </button>

          <button
            type="button"
            onClick={() => setExcelModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] px-3.5 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#B85A74]" />
            <span>Excel (Exportar / Subir)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              openProductEditor({
                name: '',
                sku: '',
                barcode: '',
                description: '',
                categoryId: uniqueCategories[0]?.id || '',
                subcategory: '',
                collectionIds: [],
                tags: [],
                characters: [],
                brand: '',
                costPrice: 0,
                salePrice: 0,
                priceOnConsult: false,
                stock: 10,
                minStockAlert: 3,
                status: 'disponible',
                discountPercent: 0,
                isFeatured: false,
                isNew: true,
                images: [],
              })
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo producto</span>
          </button>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="grid grid-cols-1 gap-3 md:hidden">
        {mobileProductCards}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#EFE3E6] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EFE3E6] bg-[#FDF9FA] text-[#6E5A61]">
            <tr>
              <th className="px-4 py-3 font-semibold">Producto</th>
              <th className="px-4 py-3 font-semibold">SKU / Barras</th>
              <th className="px-4 py-3 font-semibold">Categoría</th>
              <th className="px-4 py-3 text-right font-semibold">Compra</th>
              <th className="px-4 py-3 text-right font-semibold">Venta</th>
              <th className="px-4 py-3 text-right font-semibold">Stock</th>
              <th className="px-4 py-3 text-right font-semibold">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3E7EA]">
            {desktopProductRows}
          </tbody>
        </table>
      </div>

      {filteredProducts.length > visibleLimit && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 25)}
            className="rounded-xl border border-[#D4AF7A] bg-[#FDF7F9] px-5 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer"
          >
            Mostrar más productos ({filteredProducts.length - visibleLimit} restantes)
          </button>
        </div>
      )}

      {/* Shortcut to Categories & Collections */}
      <div className="rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Categorías, colecciones especiales y organización IA
          </h3>
          <p className="text-xs text-[#6E5A61] mt-0.5">
            {categories.length} categorías activas · {collections.length} colecciones especiales ·{' '}
            {productsMissingDescriptionCount} productos sin descripción
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateModule('categorias')}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer shrink-0"
        >
          <FolderKanban className="w-4 h-4 text-[#D4AF7A]" />
          <span>Ir a Categorías y Colecciones</span>
        </button>
      </div>

      {/* ==================== MODAL: PRODUCT EDITOR ==================== */}
      {editingProduct &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-3 sm:p-6 overflow-y-auto"
          >
            <form
              onSubmit={handleSaveProduct}
              className="w-full max-w-2xl rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-5 sm:p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFE3E6] pb-3">
                <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                  {editingProduct.id ? 'Editar producto' : 'Agregar producto'}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={aiOrganizing}
                    onClick={() => handleAiOrganizeEditor(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D2226] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#D4AF7A]" />
                    <span>{aiOrganizing ? 'Analizando...' : 'Organizar con IA'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {editorError && (
                <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs text-[#993333] flex items-start justify-between gap-2">
                  <span>{editorError}</span>
                  <button
                    type="button"
                    onClick={() => setEditorError('')}
                    className="text-[#993333] hover:opacity-70 cursor-pointer shrink-0"
                    aria-label="Ocultar aviso"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="rounded-xl border border-[#EFE3E6] bg-[#FDF7F9] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-[11px] text-[#57464C]">
                  Toma o sube la foto y la IA completará el nombre, categoría, etiquetas y descripción automáticamente.
                </p>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={uploadingPhoto || aiOrganizing}
                    onClick={() => setPhotoCameraOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D2226] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#443439] disabled:opacity-55 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#D4AF7A]" />
                    <span>Tomar foto (Cámara)</span>
                  </button>
                  <label className="relative inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#9E4860] cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingPhoto
                        ? 'Subiendo...'
                        : aiOrganizing
                        ? 'IA leyendo foto...'
                        : 'Subir foto y llenar con IA'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingPhoto}
                      onChange={handleUploadProductPhoto}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-[#57464C]">Nombre *</label>
                    {(editingProduct.images || []).length > 0 && (
                      <button
                        type="button"
                        disabled={aiOrganizing}
                        onClick={() =>
                          handleAiOrganizeEditor(false, editingProduct, {overwriteName: true})
                        }
                        className="text-[11px] font-semibold text-[#B85A74] hover:underline disabled:opacity-45 cursor-pointer"
                      >
                        {aiOrganizing ? 'Leyendo foto...' : 'Sugerir nombre con IA'}
                      </button>
                    )}
                  </div>
                  <input
                    required
                    value={editingProduct.name || ''}
                    onChange={(e) => setEditingProduct({...editingProduct, name: e.target.value})}
                    onBlur={() => {
                      if (editingProduct.name && editingProduct.name.trim().length >= 3 && !editingProduct.subcategory?.trim()) {
                        void runSmartCategoryCheck(editingProduct, {autoFillIfEmpty: true, silent: true});
                      }
                    }}
                    placeholder="O sube la foto arriba para generarlo con IA"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">SKU interno</label>
                  <input
                    value={editingProduct.sku || ''}
                    onChange={(e) => setEditingProduct({...editingProduct, sku: e.target.value})}
                    placeholder="Auto (ej. NG0021)"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Código de barras físico (EAN / UPC / personalizado)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={editingProduct.barcode || ''}
                      onChange={(e) =>
                        setEditingProduct({...editingProduct, barcode: e.target.value.toUpperCase()})
                      }
                      placeholder="Escanea o genera código para tienda física"
                      className="flex-1 min-w-[160px] rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono uppercase"
                    />
                    <button
                      type="button"
                      onClick={() => setBarcodeCameraOpen(true)}
                      title="Leer código de barras con la cámara"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#B85A74] bg-[#B85A74] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Escanear</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          barcode: `NG${String(Math.floor(100000 + Math.random() * 899999))}`,
                        })
                      }
                      className="rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-2 text-xs font-semibold text-[#7D3A4F] cursor-pointer whitespace-nowrap"
                    >
                      Generar código
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Categoría</label>
                  <select
                    value={editingProduct.categoryId || ''}
                    onChange={(e) => {
                      const nextCatId = e.target.value;
                      const isShoeCat = nextCatId === 'cat-calzado';
                      setEditingProduct({
                        ...editingProduct,
                        categoryId: nextCatId,
                        subcategory: '',
                        condition: isShoeCat ? 'segunda_mano' : editingProduct.condition || 'nuevo',
                        isNew: isShoeCat ? false : editingProduct.isNew,
                        sizePending: isShoeCat ? !editingProduct.shoeSize?.trim() : editingProduct.sizePending,
                      });
                    }}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
                  >
                    {uniqueCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-[#57464C]">Subcategoría</label>
                    <button
                      type="button"
                      disabled={
                        checkingCategoryAi ||
                        (!(editingProduct.name || '').trim() && !(editingProduct.images || []).length)
                      }
                      onClick={() =>
                        runSmartCategoryCheck(editingProduct, {autoFillIfEmpty: true, silent: false})
                      }
                      className="text-[11px] font-semibold text-[#B85A74] hover:underline disabled:opacity-45 cursor-pointer"
                    >
                      {checkingCategoryAi ? 'Viendo...' : 'Revisar IA'}
                    </button>
                  </div>
                  <input
                    list="admin-prod-subcat-list"
                    value={editingProduct.subcategory || ''}
                    onChange={(e) => setEditingProduct({...editingProduct, subcategory: e.target.value})}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
                  />
                  <datalist id="admin-prod-subcat-list">
                    {(
                      uniqueCategories.find((c) => c.id === editingProduct.categoryId)?.subcategories || []
                    ).map((sub) => (
                      <option key={sub} value={sub} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Estado</label>
                  <select
                    value={editingProduct.status || 'disponible'}
                    onChange={(e) =>
                      setEditingProduct({...editingProduct, status: e.target.value as ProductStatus})
                    }
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
                  >
                    <option value="disponible">Disponible</option>
                    <option value="agotado">Agotado</option>
                    <option value="descontinuado">Descontinuado</option>
                  </select>
                </div>

                {aiClassHint && (aiClassHint.categoryMismatch || aiClassHint.subcategoryMismatch) && (
                  <div className="sm:col-span-3 rounded-xl border border-[#E5C69A] bg-[#FFF8EB] px-3.5 py-2.5 text-xs text-[#5E4116] flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Sugerencia: {aiClassHint.suggestedCategoryName}
                        {aiClassHint.suggestedSubcategory ? ` → ${aiClassHint.suggestedSubcategory}` : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct((prev) =>
                          prev
                            ? {
                                ...prev,
                                categoryId: aiClassHint.suggestedCategoryId,
                                subcategory: aiClassHint.suggestedSubcategory,
                              }
                            : prev
                        );
                        setAiClassHint(null);
                      }}
                      className="rounded-lg bg-[#2D2226] px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Aplicar sugerencia
                    </button>
                  </div>
                )}

                {aiClassHint?.autoFilled && !aiClassHint.categoryMismatch && (
                  <div className="sm:col-span-3 rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-3 py-2 text-[11px] text-[#266B48] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Categoría asignada: {aiClassHint.suggestedCategoryName}{' '}
                      {aiClassHint.suggestedSubcategory ? `→ ${aiClassHint.suggestedSubcategory}` : ''}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Precio compra (L)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={editingProduct.costPrice ?? 0}
                    onChange={(e) => setEditingProduct({...editingProduct, costPrice: Number(e.target.value)})}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Precio venta (L) *</label>
                  <input
                    required={!editingProduct.priceOnConsult}
                    disabled={Boolean(editingProduct.priceOnConsult)}
                    type="number"
                    step="0.01"
                    min={editingProduct.priceOnConsult ? 0 : 1}
                    value={editingProduct.priceOnConsult ? 0 : editingProduct.salePrice ?? 0}
                    onChange={(e) =>
                      setEditingProduct({...editingProduct, salePrice: Number(e.target.value), priceOnConsult: false})
                    }
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono disabled:bg-[#F5EEF0]"
                  />
                  <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#6E5A61] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.priceOnConsult)}
                      onChange={(e) =>
                        setEditingProduct({...editingProduct, priceOnConsult: e.target.checked, salePrice: e.target.checked ? 0 : editingProduct.salePrice || 0})
                      }
                    />
                    <span>Precio por consulta</span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Descuento (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={editingProduct.discountPercent ?? 0}
                    onChange={(e) =>
                      setEditingProduct({...editingProduct, discountPercent: Number(e.target.value)})
                    }
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Existencias actuales</label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.stock ?? 0}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setEditingProduct({...editingProduct, stock: Number(e.target.value)})}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Alerta mínimo (uds)</label>
                  <input
                    type="number"
                    min={0}
                    value={editingProduct.minStockAlert ?? 3}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setEditingProduct({...editingProduct, minStockAlert: Number(e.target.value)})
                    }
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm font-mono"
                  />
                  <p className="mt-1 text-[10px] text-[#8E767E]">Pon 0 si es pieza única (solo 1 ud).</p>
                </div>
                <div className="flex items-end gap-4 pb-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.isFeatured)}
                      onChange={(e) => setEditingProduct({...editingProduct, isFeatured: e.target.checked})}
                    />
                    Destacado
                  </label>
                  {editingProduct.condition !== 'segunda_mano' && editingProduct.categoryId !== 'cat-calzado' && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingProduct.isNew)}
                        onChange={(e) => setEditingProduct({...editingProduct, isNew: e.target.checked})}
                      />
                      Nuevo
                    </label>
                  )}
                </div>

                {/* Condition + Footwear Metadata */}
                {(editingProduct.categoryId === 'cat-calzado' ||
                  editingProduct.condition === 'segunda_mano' ||
                  Boolean(editingProduct.footwearType) ||
                  Boolean(editingProduct.shoeSize)) && (
                  <div className="sm:col-span-3 rounded-xl border border-[#E5C69A] bg-[#FFFBF4] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#2D2226]">
                        Detalles de Calzado · <span className="text-[#B85A74]">SEGUNDA MANO</span>
                      </span>
                      {(aiClassHint?.sizeQuestion ||
                        (editingProduct.categoryId === 'cat-calzado' && !(editingProduct.shoeSize || '').trim())) && (
                        <span className="font-semibold text-[#9A6324]">
                          ¿Qué talla tiene este par?
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-[#57464C] mb-1">
                          Tipo de calzado
                        </label>
                        <input
                          value={editingProduct.footwearType || ''}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              footwearType: e.target.value,
                              condition: 'segunda_mano',
                              isNew: false,
                            })
                          }
                          placeholder="Tenis, Sandalias, Botas..."
                          className="w-full rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#57464C] mb-1">
                          Color visible
                        </label>
                        <input
                          value={editingProduct.color || ''}
                          onChange={(e) => setEditingProduct({...editingProduct, color: e.target.value})}
                          placeholder="Ej. Blanco, Negro..."
                          className="w-full rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#57464C] mb-1">
                          Talla (opcional / pendiente)
                        </label>
                        <input
                          value={editingProduct.shoeSize || ''}
                          onChange={(e) =>
                            setEditingProduct({
                              ...editingProduct,
                              shoeSize: e.target.value,
                              sizePending: !e.target.value.trim(),
                            })
                          }
                          placeholder="Pendiente por confirmar"
                          className="w-full rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="sm:col-span-3 space-y-2 rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-3">
                  <div className="text-xs font-semibold text-[#2D2226]">Colecciones especiales</div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {(collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS).map((col) => {
                      const selected = (editingProduct.collectionIds || []).includes(col.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => {
                            const curr = editingProduct.collectionIds || [];
                            setEditingProduct({
                              ...editingProduct,
                              collectionIds: selected ? curr.filter((id) => id !== col.id) : [...curr, col.id],
                            });
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                            selected ? 'bg-[#B85A74] border-[#B85A74] text-white' : 'bg-white border-[#E2D4D8] text-[#57464C]'
                          }`}
                        >
                          {col.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Personajes</label>
                  <input
                    value={charactersDraft}
                    onChange={(e) => setCharactersDraft(e.target.value)}
                    placeholder="Ej. Kuromi, Sanrio"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Marca / temática</label>
                  <input
                    value={editingProduct.brand || ''}
                    onChange={(e) => setEditingProduct({...editingProduct, brand: e.target.value})}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Etiquetas</label>
                  <input
                    value={tagsDraft}
                    onChange={(e) => setTagsDraft(e.target.value)}
                    placeholder="Separadas por coma"
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#57464C]">Descripción</label>
                    <button
                      type="button"
                      disabled={aiOrganizing}
                      onClick={() => handleAiOrganizeEditor(true)}
                      className="text-[11px] font-semibold text-[#B85A74] hover:underline cursor-pointer"
                    >
                      Redactar con IA
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={editingProduct.description || ''}
                    onChange={(e) => setEditingProduct({...editingProduct, description: e.target.value})}
                    className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[#57464C]">Fotografías</label>
                    {(editingProduct.images || []).length > 0 && studioEditIndex === null && (
                      <button
                        type="button"
                        onClick={() => setStudioEditIndex(0)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5 text-[#B85A74]" />
                        <span>Mejorar foto principal (Gratis)</span>
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {(editingProduct.images || []).map((img, i) => (
                      <div key={`${img}-${i}`} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#EFE3E6] bg-white">
                        <SmartImage src={img} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            if (studioEditIndex === i) setStudioEditIndex(null);
                            else if (studioEditIndex !== null && studioEditIndex > i) {
                              setStudioEditIndex(studioEditIndex - 1);
                            }
                            setEditingProduct({
                              ...editingProduct,
                              images: (editingProduct.images || []).filter((_, idx) => idx !== i),
                            });
                          }}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white text-xs leading-none cursor-pointer"
                          aria-label="Quitar fotografía"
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
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => setPhotoCameraOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#2D2226] bg-[#2D2226] px-4 py-2.5 text-xs font-medium text-white cursor-pointer disabled:opacity-55"
                    >
                      <Camera className="w-4 h-4 text-[#D4AF7A]" />
                      <span>Cámara</span>
                    </button>
                    <label className="relative inline-flex items-center gap-2 rounded-xl border border-dashed border-[#C99BA8] bg-[#FDF7F9] px-4 py-2.5 text-xs font-medium text-[#7D3A4F] cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{uploadingPhoto ? 'Subiendo...' : 'Subir foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        onChange={handleUploadProductPhoto}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {studioEditIndex !== null && editingProduct.images?.[studioEditIndex] && (
                    <PhotoStudioEnhancer
                      imageSrc={editingProduct.images[studioEditIndex]}
                      onCancel={() => setStudioEditIndex(null)}
                      onApply={async (enhancedFile) => {
                        const url = await uploadCatalogMedia(enhancedFile);
                        setEditingProduct((prev) => {
                          if (!prev) return prev;
                          const next = [...(prev.images || [])];
                          next[studioEditIndex] = url;
                          return {...prev, images: next};
                        });
                        setStudioEditIndex(null);
                        onNotice('Fotografía mejorada y lista para guardar.');
                      }}
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#EFE3E6]">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="rounded-lg bg-[#B85A74] px-5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct ? 'Guardando...' : 'Guardar producto'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* ==================== MODAL: PRINTABLE BARCODE STICKER ==================== */}
      {labelPreviewProduct &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            className="ng-print-portal fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black/60 p-4"
          >
            <div className="ng-no-print mb-3 flex items-center gap-2">
              <button
                type="button"
                onClick={printLabel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir etiqueta</span>
              </button>
              <button
                type="button"
                onClick={() => setLabelPreviewProduct(null)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#2D2226] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <div className="ng-print-ticket-80 w-full max-w-[280px] rounded-xl border border-[#EFE3E6] bg-white p-5 text-center space-y-2 shadow-xl">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B85A74]">
                Nissy Glow
              </div>
              <div className="text-xs font-semibold text-[#2D2226] line-clamp-2">
                {labelPreviewProduct.name}
              </div>
              <div className="font-mono text-base font-bold text-[#2D2226]">
                {labelPreviewProduct.priceOnConsult ? 'Por consulta' : formatLempiras(labelPreviewProduct.salePrice)}
              </div>
              <BarcodeGraphic
                value={labelPreviewProduct.barcode || labelPreviewProduct.sku}
                height={48}
              />
            </div>
          </div>,
          document.body
        )}

      <ExcelInventoryModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        user={user}
        products={products}
        categories={categories}
        collections={collections}
        onImported={async () => {
          await loadProducts();
          onDataMutated();
        }}
        onNotice={onNotice}
        onError={onError}
      />

      <FootwearAssistantModal
        open={footwearModalOpen}
        onClose={() => setFootwearModalOpen(false)}
        user={user}
        products={products}
        categories={uniqueCategories}
        collections={collections}
        onSaved={async () => {
          await loadProducts();
          onDataMutated();
        }}
        onNotice={onNotice}
        onError={onError}
      />

      <PosCameraScannerModal
        open={barcodeCameraOpen}
        mode="barcode-only"
        onClose={() => setBarcodeCameraOpen(false)}
        onBarcodeScanned={(code) => {
          const formatted = code.trim().toUpperCase();
          setEditingProduct((prev) => (prev ? {...prev, barcode: formatted} : prev));
          setBarcodeCameraOpen(false);
          onNotice(`Código de barras capturado: ${formatted}`);
          return {matched: true};
        }}
      />

      <CameraPhotoCaptureModal
        open={photoCameraOpen}
        title="Fotografiar producto"
        subtitle="Toma la foto y la IA completará nombre, categoría y descripción."
        onClose={() => setPhotoCameraOpen(false)}
        onCaptureFile={processEditorPhotoFile}
      />
    </div>
  );
};
