import React from 'react';
import {Barcode, Camera, CheckCircle2, ScanLine, Search} from 'lucide-react';
import type {AdminProduct, Category} from '../../../types';
import {formatLempiras} from '../../../lib/api';
import {SmartImage} from '../../SmartImage';
import {
  type PosProductFilterState,
  getPosUnitEffectivePrice,
} from './posTypes';

interface PosProductSearchCatalogProps {
  products: AdminProduct[];
  filteredProducts: AdminProduct[];
  categories: Category[];
  filterState: PosProductFilterState;
  lastScannedMsg: string;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onChangeFilter: (next: PosProductFilterState) => void;
  onSearchKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onAddProduct: (product: AdminProduct) => void;
  onOpenBarcodeModal: (product: AdminProduct) => void;
  onOpenCameraScanner: () => void;
}

export const PosProductSearchCatalog: React.FC<PosProductSearchCatalogProps> = ({
  products,
  filteredProducts,
  categories,
  filterState,
  lastScannedMsg,
  searchInputRef,
  onChangeFilter,
  onSearchKeyDown,
  onAddProduct,
  onOpenBarcodeModal,
  onOpenCameraScanner,
}) => {
  const activeCatalogCount = products.filter((p) => p.status !== 'descontinuado').length;

  return (
    <div className="space-y-4">
      {/* Search & Scanner Controls */}
      <div className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9C868E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="search"
              value={filterState.searchQuery}
              onChange={(e) =>
                onChangeFilter({...filterState, searchQuery: e.target.value})
              }
              onKeyDown={onSearchKeyDown}
              placeholder="Escanea código de barras o busca por nombre, marca o SKU..."
              className="w-full rounded-lg border border-[#E2D4D8] bg-[#FFFDFD] pl-9 pr-3 py-2.5 text-xs focus:border-[#B85A74] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              onChangeFilter({...filterState, onlyInStock: !filterState.onlyInStock})
            }
            className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              filterState.onlyInStock
                ? 'border-[#266B48] bg-[#EEF7F2] text-[#266B48]'
                : 'border-[#E2D4D8] bg-white text-[#57464C]'
            }`}
          >
            {filterState.onlyInStock ? 'Solo con stock' : 'Mostrar todos'}
          </button>

          <button
            type="button"
            onClick={() => {
              onChangeFilter({...filterState, scannerMode: !filterState.scannerMode});
              setTimeout(() => searchInputRef.current?.focus(), 40);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              filterState.scannerMode
                ? 'border-[#B85A74] bg-[#FDF6F8] text-[#7D3A4F]'
                : 'border-[#E2D4D8] bg-white text-[#57464C]'
            }`}
          >
            <ScanLine className="w-4 h-4" />
            <span>{filterState.scannerMode ? 'Escáner activo' : 'Activar escáner'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCameraScanner}
            title="Usar la cámara del celular o computadora para escanear códigos o capturar el producto"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#B85A74] bg-[#B85A74] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>Cámara</span>
          </button>
        </div>

        {lastScannedMsg && (
          <div className="rounded-lg border border-[#C5E3D2] bg-[#EEF7F2] px-3 py-1.5 text-xs text-[#266B48] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{lastScannedMsg}</span>
          </div>
        )}

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => onChangeFilter({...filterState, selectedCategoryId: 'all'})}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              filterState.selectedCategoryId === 'all'
                ? 'bg-[#2D2226] text-white'
                : 'bg-[#F7EEF1] text-[#57464C] hover:bg-[#EFE3E6]'
            }`}
          >
            Todos ({activeCatalogCount})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onChangeFilter({...filterState, selectedCategoryId: c.id})}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                filterState.selectedCategoryId === c.id
                  ? 'bg-[#2D2226] text-white'
                  : 'bg-[#F7EEF1] text-[#57464C] hover:bg-[#EFE3E6]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[68vh] overflow-y-auto pr-1">
        {filteredProducts.length === 0 ? (
          <div className="col-span-full rounded-xl border border-[#EFE3E6] bg-white p-8 text-center text-xs text-[#6E5A61]">
            No se encontraron productos con esa búsqueda o filtro.
          </div>
        ) : (
          filteredProducts.map((p) => {
            const effPrice = getPosUnitEffectivePrice(p);
            const out = p.stock <= 0 || p.status === 'agotado';
            return (
              <div
                key={p.id}
                className={`rounded-xl border border-[#EFE3E6] bg-white p-3 flex flex-col justify-between gap-2.5 transition-colors ${
                  out ? 'opacity-65' : 'hover:border-[#B85A74]'
                }`}
              >
                <button
                  type="button"
                  disabled={out}
                  onClick={() => onAddProduct(p)}
                  className="text-left space-y-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-[#FAF4F6] border border-[#F3E7EA]">
                    {p.images[0] ? (
                      <SmartImage
                        src={p.images[0]}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-[#8E767E]">
                        Sin foto
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-[#6E5A61] truncate">
                      {p.barcode || p.sku} · Stock: {p.stock}
                    </div>
                    <div className="text-xs font-semibold text-[#2D2226] line-clamp-2 leading-snug mt-0.5">
                      {p.name}
                    </div>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-1 border-t border-[#F5EBEE] pt-2">
                  <span className="font-mono text-xs font-bold text-[#B85A74] tabular-nums">
                    {p.priceOnConsult ? 'Por consulta' : formatLempiras(effPrice)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Asignar o imprimir código de barras"
                      onClick={() => onOpenBarcodeModal(p)}
                      className="p-1.5 rounded-md border border-[#E2D4D8] text-[#57464C] hover:border-[#B85A74] cursor-pointer"
                    >
                      <Barcode className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={out}
                      onClick={() => onAddProduct(p)}
                      className="rounded-md bg-[#2D2226] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#443439] disabled:opacity-40 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
