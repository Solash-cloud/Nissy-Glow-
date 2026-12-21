import React, {useMemo, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  FolderKanban,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AdminProduct,
  Category,
  CollectionGroup,
  SpecialCollection,
} from '../types';
import {
  CORE_14_CATEGORIES,
  DEFAULT_SPECIAL_COLLECTIONS,
  dedupeCategoriesCanonical,
  inferSmartClassificationFromText,
} from '../lib/catalogTaxonomy';
import {
  bulkApplyProductOrganization,
  deleteAdminCategory,
  deleteAdminCollection,
  reorderAdminCategories,
  requestAiProductOrganization,
  saveAdminCategory,
  saveAdminCollection,
  syncCatalogTaxonomyNonDestructive,
} from '../lib/storeService';

interface AdminCategoriesCollectionsSectionProps {
  categories: Category[];
  collections: SpecialCollection[];
  products: AdminProduct[];
  onRefresh: () => Promise<void>;
  onDataMutated: () => void;
  onEditProduct: (product: AdminProduct) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const GROUP_LABELS: Record<CollectionGroup, string> = {
  personajes: 'Personajes y franquicias',
  temporada: 'Temporadas y ocasiones',
  tematica: 'Temáticas destacadas',
  personalizada: 'Colección personalizada',
};

export const AdminCategoriesCollectionsSection: React.FC<
  AdminCategoriesCollectionsSectionProps
> = ({
  categories,
  collections,
  products,
  onRefresh,
  onDataMutated,
  onEditProduct,
  onNotice,
  onError,
}) => {
  const [activeSection, setActiveSection] = useState<'categorias' | 'colecciones' | 'organizador'>(
    'categorias'
  );
  const [syncingTaxonomy, setSyncingTaxonomy] = useState(false);

  // Category editor state
  const [editingCategory, setEditingCategory] = useState<{
    id?: string;
    name: string;
    subcategories: string[];
    order?: number;
  } | null>(null);
  const [newSubInput, setNewSubInput] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Collection editor state
  const [editingCollection, setEditingCollection] = useState<Partial<SpecialCollection> | null>(
    null
  );
  const [savingCol, setSavingCol] = useState(false);

  // Smart organizer state
  const [orgFilter, setOrgFilter] = useState<'all' | 'missing_desc' | 'missing_cols'>('missing_desc');
  const [orgSearch, setOrgSearch] = useState('');
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);

  const uniqueCategories = useMemo(
    () => dedupeCategoriesCanonical(categories).categories,
    [categories]
  );

  const missingCoreCategoriesCount = useMemo(() => {
    const existingIds = new Set(uniqueCategories.map((c) => c.id));
    return CORE_14_CATEGORIES.filter((c) => !existingIds.has(c.id)).length;
  }, [uniqueCategories]);

  const missingDefaultCollectionsCount = useMemo(() => {
    const existingIds = new Set(collections.map((c) => c.id));
    return DEFAULT_SPECIAL_COLLECTIONS.filter((c) => !existingIds.has(c.id)).length;
  }, [collections]);

  const missingDescriptionCount = useMemo(
    () => products.filter((p) => !p.description || p.description.trim().length < 10).length,
    [products]
  );

  const missingCollectionCount = useMemo(
    () => products.filter((p) => !p.collectionIds || p.collectionIds.length === 0).length,
    [products]
  );

  const handleSyncTaxonomy = async () => {
    setSyncingTaxonomy(true);
    onError('');
    try {
      const res = await syncCatalogTaxonomyNonDestructive({
        existingCategories: categories,
        existingCollections: collections,
        existingProducts: products,
      });
      await onRefresh();
      onDataMutated();
      onNotice(
        `Estructura sincronizada sin borrar productos: ${res.categoriesUpdated} categorías actualizadas, ${res.collectionsAdded} colecciones agregadas y ${res.productsMigrated} productos reubicados.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo sincronizar categorías y colecciones.');
    } finally {
      setSyncingTaxonomy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setSavingCat(true);
    onError('');
    try {
      const extraSub = newSubInput.trim();
      const finalSubs = extraSub
        ? Array.from(new Set([...editingCategory.subcategories, extraSub]))
        : editingCategory.subcategories;
      await saveAdminCategory(
        {
          id: editingCategory.id,
          name: editingCategory.name,
          subcategories: finalSubs,
          order: editingCategory.order,
        },
        categories
      );
      setEditingCategory(null);
      setNewSubInput('');
      await onRefresh();
      onDataMutated();
      onNotice(editingCategory.id ? 'Categoría actualizada.' : 'Categoría creada.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al guardar categoría.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= uniqueCategories.length) return;
    const nextOrder = [...uniqueCategories];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved);
    try {
      await reorderAdminCategories(nextOrder);
      await onRefresh();
      onDataMutated();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo cambiar el orden.');
    }
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCollection || !editingCollection.name) return;
    setSavingCol(true);
    onError('');
    try {
      await saveAdminCollection(
        {
          ...editingCollection,
          name: editingCollection.name,
        },
        collections
      );
      setEditingCollection(null);
      await onRefresh();
      onDataMutated();
      onNotice(editingCollection.id ? 'Colección actualizada.' : 'Colección creada.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al guardar colección.');
    } finally {
      setSavingCol(false);
    }
  };

  const handleAiOrganizeSingle = async (prod: AdminProduct) => {
    setAiBusyId(prod.id);
    onError('');
    try {
      const catName = uniqueCategories.find((c) => c.id === prod.categoryId)?.name || '';
      const suggestion = await requestAiProductOrganization({
        name: prod.name,
        imageSrc: prod.images?.[0],
        currentDescription: prod.description,
        currentCategory: catName,
        currentSubcategory: prod.subcategory,
        categories: uniqueCategories,
        collections: collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS,
      });

      const mergedCols = Array.from(
        new Set([...(prod.collectionIds || []), ...suggestion.suggestedCollectionIds])
      );
      const mergedChars = Array.from(
        new Set([...(prod.characters || []), ...suggestion.detectedCharacters])
      );
      const mergedTags = Array.from(new Set([...(prod.tags || []), ...suggestion.suggestedTags]));

      const resolvedCategoryId =
        uniqueCategories.some((c) => c.id === prod.categoryId) && !suggestion.categoryMismatch
          ? prod.categoryId
          : suggestion.suggestedCategoryId;
      const resolvedSubcategory =
        prod.subcategory && !suggestion.subcategoryMismatch && !suggestion.categoryMismatch
          ? prod.subcategory
          : suggestion.suggestedSubcategory;

      await bulkApplyProductOrganization([
        {
          id: prod.id,
          categoryId: resolvedCategoryId,
          subcategory: resolvedSubcategory,
          collectionIds: mergedCols,
          characters: mergedChars,
          brand: prod.brand || suggestion.detectedBrand,
          tags: mergedTags,
          description:
            prod.description && prod.description.trim().length >= 12
              ? prod.description
              : suggestion.generatedDescription,
        },
      ]);

      await onRefresh();
      onDataMutated();
      const suggestedCatName =
        uniqueCategories.find((c) => c.id === resolvedCategoryId)?.name || 'Categoría sugerida';
      onNotice(
        suggestion.categoryMismatch || suggestion.subcategoryMismatch
          ? `IA revisó foto y nombre de "${prod.name}" y corrigió a ${suggestedCatName}${resolvedSubcategory ? ` > ${resolvedSubcategory}` : ''}.`
          : `IA aplicada a "${prod.name}": categoría, subcategoría, colecciones y descripción listas.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'La IA no pudo analizar este producto.');
    } finally {
      setAiBusyId(null);
    }
  };

  const handleBatchAutoOrganize = async () => {
    const activeCols = collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS;
    const candidates = products.filter(
      (p) =>
        !p.description ||
        p.description.trim().length < 10 ||
        !p.collectionIds ||
        p.collectionIds.length === 0 ||
        !p.tags ||
        p.tags.length === 0
    );

    if (candidates.length === 0) {
      onNotice('Todos los productos ya tienen descripción, etiquetas y clasificación.');
      return;
    }

    setBatchRunning(true);
    onError('');
    try {
      const updates = candidates.map((p) => {
        const inferred = inferSmartClassificationFromText(p, categories, activeCols);
        return {
          id: p.id,
          categoryId: categories.some((c) => c.id === p.categoryId)
            ? p.categoryId
            : inferred.categoryId,
          subcategory: p.subcategory || inferred.subcategory,
          collectionIds: Array.from(new Set([...(p.collectionIds || []), ...inferred.collectionIds])),
          characters: Array.from(new Set([...(p.characters || []), ...inferred.characters])),
          brand: p.brand || inferred.brand,
          tags: Array.from(new Set([...(p.tags || []), ...inferred.tags])),
          description:
            p.description && p.description.trim().length >= 10
              ? p.description
              : inferred.generatedDescription || '',
        };
      });

      const updatedCount = await bulkApplyProductOrganization(updates);
      await onRefresh();
      onDataMutated();
      onNotice(
        `Se completaron ${updatedCount} productos con descripciones, personajes, etiquetas y colecciones sin modificar precios ni stock.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Error al organizar el catálogo.');
    } finally {
      setBatchRunning(false);
    }
  };

  const orgFilteredProducts = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (orgFilter === 'missing_desc' && p.description && p.description.trim().length >= 10) {
        return false;
      }
      if (orgFilter === 'missing_cols' && p.collectionIds && p.collectionIds.length > 0) {
        return false;
      }
      if (!q) return true;
      const catName = categories.find((c) => c.id === p.categoryId)?.name.toLowerCase() || '';
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        catName.includes(q) ||
        (p.characters || []).some((ch) => ch.toLowerCase().includes(q)) ||
        (p.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [products, categories, orgFilter, orgSearch]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Sync Bar */}
      <div className="rounded-2xl border border-[#D4AF7A]/60 bg-gradient-to-r from-[#FDF6F8] to-[#FFFDFD] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#B85A74]">
            <FolderKanban className="w-4 h-4 text-[#C59B5F]" />
            <span>Centro de Organización Inteligente</span>
          </div>
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Categorías, Colecciones y Etiquetas
          </h2>
          <p className="text-xs text-[#57464C] max-w-2xl">
            Administra las 14 categorías principales, subcategorías, colecciones temáticas y descripciones con IA sin duplicar productos ni perder tus existencias.
          </p>
        </div>

        <button
          type="button"
          disabled={syncingTaxonomy}
          onClick={handleSyncTaxonomy}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-60 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-4 h-4 text-[#D4AF7A] ${syncingTaxonomy ? 'animate-spin' : ''}`} />
          <span>
            {syncingTaxonomy
              ? 'Sincronizando...'
              : missingCoreCategoriesCount > 0 || missingDefaultCollectionsCount > 0
              ? `Cargar 14 categorías y 19 colecciones (${missingCoreCategoriesCount + missingDefaultCollectionsCount} nuevas)`
              : 'Sincronizar 14 categorías y 19 colecciones'}
          </span>
        </button>
      </div>

      {/* Quick Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveSection('categorias')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeSection === 'categorias'
              ? 'bg-[#B85A74] text-white'
              : 'border border-[#EFE3E6] bg-white text-[#57464C] hover:border-[#B85A74]'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Categorías y subcategorías ({uniqueCategories.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('colecciones')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeSection === 'colecciones'
              ? 'bg-[#B85A74] text-white'
              : 'border border-[#EFE3E6] bg-white text-[#57464C] hover:border-[#B85A74]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Colecciones especiales ({collections.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('organizador')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${
            activeSection === 'organizador'
              ? 'bg-[#B85A74] text-white'
              : 'border border-[#EFE3E6] bg-white text-[#57464C] hover:border-[#B85A74]'
          }`}
        >
          <Wand2 className="w-4 h-4" />
          <span>
            Organizador IA y descripciones ({missingDescriptionCount} sin desc.)
          </span>
        </button>
      </div>

      {/* ==================== SECTION 1: CATEGORIES ==================== */}
      {activeSection === 'categorias' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6E5A61]">
              Puedes editar nombres, agregar subcategorías o cambiar el orden en que aparecen en la tienda.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingCategory({name: '', subcategories: []});
                setNewSubInput('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva categoría</span>
            </button>
          </div>

          {editingCategory && (
            <form
              onSubmit={handleSaveCategory}
              className="rounded-2xl border border-[#D4AF7A] bg-[#FFFDFD] p-5 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  {editingCategory.id ? 'Editar categoría' : 'Crear nueva categoría'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="p-1.5 text-[#6E5A61] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Nombre de la categoría *
                  </label>
                  <input
                    required
                    value={editingCategory.name}
                    onChange={(e) =>
                      setEditingCategory({...editingCategory, name: e.target.value})
                    }
                    placeholder="Ej. Maquillaje y cosméticos"
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Agregar subcategoría
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={newSubInput}
                      onChange={(e) => setNewSubInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newSubInput.trim()) {
                          e.preventDefault();
                          setEditingCategory({
                            ...editingCategory,
                            subcategories: Array.from(
                              new Set([...editingCategory.subcategories, newSubInput.trim()])
                            ),
                          });
                          setNewSubInput('');
                        }
                      }}
                      placeholder="Ej. Labiales y gloss"
                      className="flex-1 rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSubInput.trim()) return;
                        setEditingCategory({
                          ...editingCategory,
                          subcategories: Array.from(
                            new Set([...editingCategory.subcategories, newSubInput.trim()])
                          ),
                        });
                        setNewSubInput('');
                      }}
                      className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-semibold text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
                    >
                      Añadir
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {editingCategory.subcategories.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#EFE3E6] bg-[#FDF7F9] px-2.5 py-1 text-xs text-[#2D2226]"
                  >
                    <span>{sub}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCategory({
                          ...editingCategory,
                          subcategories: editingCategory.subcategories.filter((s) => s !== sub),
                        })
                      }
                      className="text-[#993333] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingCat ? 'Guardando...' : 'Guardar categoría'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {uniqueCategories.map((cat, idx) => {
              const prodCount = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <div
                  key={cat.id}
                  className="rounded-2xl border border-[#EFE3E6] bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#8E622B] bg-[#FDF7F9] border border-[#E5C69A]/60 px-2 py-0.5 rounded">
                          #{idx + 1}
                        </span>
                        <h4 className="font-semibold text-sm text-[#2D2226]">{cat.name}</h4>
                      </div>
                      <p className="text-[11px] text-[#7D6870] mt-0.5">
                        {prodCount} producto{prodCount === 1 ? '' : 's'} asignado{prodCount === 1 ? '' : 's'}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCategory(idx, -1)}
                        aria-label={`Subir ${cat.name}`}
                        className="p-1.5 rounded-lg border border-[#EFE3E6] text-[#57464C] disabled:opacity-35 hover:border-[#B85A74] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === categories.length - 1}
                        onClick={() => handleMoveCategory(idx, 1)}
                        aria-label={`Bajar ${cat.name}`}
                        className="p-1.5 rounded-lg border border-[#EFE3E6] text-[#57464C] disabled:opacity-35 hover:border-[#B85A74] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCategory({
                            id: cat.id,
                            name: cat.name,
                            subcategories: [...cat.subcategories],
                            order: cat.order,
                          });
                          setNewSubInput('');
                        }}
                        aria-label={`Editar ${cat.name}`}
                        className="p-1.5 rounded-lg border border-[#EFE3E6] text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAdminCategory(cat.id);
                          await onRefresh();
                          onDataMutated();
                        }}
                        aria-label={`Eliminar ${cat.name}`}
                        className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] hover:bg-[#FDF0F0] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {cat.subcategories.length === 0 ? (
                      <span className="text-[11px] text-[#8E767E]">Sin subcategorías</span>
                    ) : (
                      cat.subcategories.map((sub) => (
                        <span
                          key={sub}
                          className="rounded-md bg-[#FAF4F6] px-2 py-0.5 text-[11px] text-[#57464C]"
                        >
                          {sub}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== SECTION 2: SPECIAL COLLECTIONS ==================== */}
      {activeSection === 'colecciones' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6E5A61]">
              Un mismo producto puede aparecer en varias colecciones (ej. Kuromi + Sanrio + Kawaii) sin duplicarse en inventario.
            </p>
            <button
              type="button"
              onClick={() =>
                setEditingCollection({
                  name: '',
                  description: '',
                  accentColor: '#B85A74',
                  group: 'personalizada',
                  isFeatured: true,
                  active: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva colección personalizada</span>
            </button>
          </div>

          {editingCollection && (
            <form
              onSubmit={handleSaveCollection}
              className="rounded-2xl border border-[#D4AF7A] bg-[#FFFDFD] p-5 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                  {editingCollection.id ? 'Editar colección' : 'Crear colección especial'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingCollection(null)}
                  className="p-1.5 text-[#6E5A61] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Nombre *</label>
                  <input
                    required
                    value={editingCollection.name || ''}
                    onChange={(e) =>
                      setEditingCollection({...editingCollection, name: e.target.value})
                    }
                    placeholder="Ej. Día de las Madres o Hello Kitty"
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">Grupo</label>
                  <select
                    value={editingCollection.group || 'personalizada'}
                    onChange={(e) =>
                      setEditingCollection({
                        ...editingCollection,
                        group: e.target.value as CollectionGroup,
                      })
                    }
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm bg-white"
                  >
                    <option value="personajes">Personajes y franquicias</option>
                    <option value="temporada">Temporadas y ocasiones</option>
                    <option value="tematica">Temáticas destacadas</option>
                    <option value="personalizada">Personalizada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Color distintivo
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={editingCollection.accentColor || '#B85A74'}
                      onChange={(e) =>
                        setEditingCollection({...editingCollection, accentColor: e.target.value})
                      }
                      className="h-9 w-12 rounded border border-[#E2D4D8] bg-white p-0.5 cursor-pointer"
                    />
                    <span className="font-mono text-xs text-[#6E5A61]">
                      {editingCollection.accentColor || '#B85A74'}
                    </span>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-[#57464C] mb-1">
                    Descripción corta
                  </label>
                  <input
                    value={editingCollection.description || ''}
                    onChange={(e) =>
                      setEditingCollection({...editingCollection, description: e.target.value})
                    }
                    placeholder="Describe qué encontrarán tus clientas en esta colección..."
                    className="w-full rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCollection.isFeatured !== false}
                      onChange={(e) =>
                        setEditingCollection({
                          ...editingCollection,
                          isFeatured: e.target.checked,
                        })
                      }
                    />
                    <span>Mostrar en Inicio</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingCollection.active !== false}
                      onChange={(e) =>
                        setEditingCollection({...editingCollection, active: e.target.checked})
                      }
                    />
                    <span>Colección activa</span>
                  </label>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCollection(null)}
                    className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingCol}
                    className="rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                  >
                    {savingCol ? 'Guardando...' : 'Guardar colección'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {collections.length === 0 ? (
            <div className="rounded-2xl border border-[#EFE3E6] bg-white p-8 text-center space-y-3">
              <p className="text-sm text-[#6E5A61]">
                Las colecciones aún no están guardadas en tu base de datos. Pulsa el botón de arriba para cargar las 19 colecciones especiales.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {collections.map((col) => {
                const count = products.filter((p) => (p.collectionIds || []).includes(col.id)).length;
                return (
                  <div
                    key={col.id}
                    className="rounded-2xl border border-[#EFE3E6] bg-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{backgroundColor: col.accentColor || '#B85A74'}}
                          />
                          <h4 className="font-semibold text-sm text-[#2D2226] truncate">
                            {col.name}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingCollection(col)}
                            aria-label={`Editar ${col.name}`}
                            className="p-1.5 rounded-lg border border-[#EFE3E6] text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteAdminCollection(col.id);
                              await onRefresh();
                              onDataMutated();
                            }}
                            aria-label={`Eliminar ${col.name}`}
                            className="p-1.5 rounded-lg border border-[#F2CACA] text-[#993333] hover:bg-[#FDF0F0] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] text-[#7D6870]">
                        {GROUP_LABELS[col.group] || col.group} · <strong>{count}</strong> productos
                      </div>
                      {col.description && (
                        <p className="text-xs text-[#57464C] line-clamp-2">{col.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#F6ECEF]">
                      <span className={col.active ? 'text-[#266B48] font-medium' : 'text-[#993333]'}>
                        {col.active ? 'Visible en tienda' : 'Oculta'}
                      </span>
                      {col.isFeatured && (
                        <span className="text-[#8E622B] font-medium">Destacada</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== SECTION 3: AI ORGANIZER & TAGS ==================== */}
      {activeSection === 'organizador' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#EFE3E6] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Asistente para descripciones, personajes y etiquetas
              </h3>
              <p className="text-xs text-[#57464C]">
                Usa el botón rápido para completar productos sin descripción o colecciones, o usa Gemini IA en cada artículo para redactar textos comerciales personalizados.
              </p>
            </div>
            <button
              type="button"
              disabled={batchRunning}
              onClick={handleBatchAutoOrganize}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Wand2 className="w-4 h-4 text-[#D4AF7A]" />
              <span>
                {batchRunning
                  ? 'Completando...'
                  : 'Autocompletar faltantes (sin sobrescribir)'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setOrgFilter('missing_desc')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  orgFilter === 'missing_desc'
                    ? 'bg-[#B85A74] text-white'
                    : 'border border-[#EFE3E6] bg-white text-[#57464C]'
                }`}
              >
                Sin descripción ({missingDescriptionCount})
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('missing_cols')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  orgFilter === 'missing_cols'
                    ? 'bg-[#B85A74] text-white'
                    : 'border border-[#EFE3E6] bg-white text-[#57464C]'
                }`}
              >
                Sin colecciones ({missingCollectionCount})
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  orgFilter === 'all'
                    ? 'bg-[#B85A74] text-white'
                    : 'border border-[#EFE3E6] bg-white text-[#57464C]'
                }`}
              >
                Todos ({products.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={orgSearch}
                onChange={(e) => setOrgSearch(e.target.value)}
                placeholder="Buscar por nombre, personaje o tag..."
                className="w-full rounded-xl border border-[#E2D4D8] bg-white pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            {orgFilteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#EFE3E6] bg-white p-8 text-center text-sm text-[#6E5A61]">
                No hay productos pendientes en este filtro.
              </div>
            ) : (
              orgFilteredProducts.map((p) => {
                const catName = categories.find((c) => c.id === p.categoryId)?.name || 'Sin categoría';
                const assignedCols = (p.collectionIds || [])
                  .map((cid) => collections.find((c) => c.id === cid)?.name)
                  .filter(Boolean) as string[];
                const isBusy = aiBusyId === p.id;
                return (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-[#EFE3E6] bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#8E622B] bg-[#FDF7F9] border border-[#E5C69A]/60 px-2 py-0.5 rounded">
                          {p.sku}
                        </span>
                        <span className="font-semibold text-sm text-[#2D2226]">{p.name}</span>
                        <span className="text-xs text-[#6E5A61]">
                          · {catName}
                          {p.subcategory ? ` > ${p.subcategory}` : ''}
                        </span>
                      </div>

                      <p className="text-xs text-[#57464C]">
                        {p.description ? (
                          p.description
                        ) : (
                          <span className="italic text-[#993333]">
                            Sin descripción todavía
                          </span>
                        )}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {assignedCols.map((cn) => (
                          <span
                            key={cn}
                            className="rounded-md bg-[#FDF0F4] border border-[#F0D4DE] px-2 py-0.5 font-medium text-[#7D3A4F]"
                          >
                            {cn}
                          </span>
                        ))}
                        {(p.characters || []).map((ch) => (
                          <span
                            key={ch}
                            className="rounded-md bg-[#F3F0FF] border border-[#DDD6FE] px-2 py-0.5 font-medium text-[#5B21B6]"
                          >
                            {ch}
                          </span>
                        ))}
                        {p.brand && (
                          <span className="rounded-md bg-[#F7F3EB] border border-[#E5C69A] px-2 py-0.5 font-medium text-[#7B521F]">
                            {p.brand}
                          </span>
                        )}
                        {(p.tags || []).slice(0, 5).map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-md bg-[#F8F5F6] px-2 py-0.5 text-[#6E5A61]"
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAiOrganizeSingle(p)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-50 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Redactando...' : 'IA: Describir y etiquetar'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] px-3 py-2 text-xs font-semibold text-[#2D2226] hover:border-[#B85A74] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar manual</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
