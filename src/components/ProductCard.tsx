import React from 'react';
import {Heart, Package, ShoppingBag} from 'lucide-react';
import type {Category, PublicProduct} from '../types';
import {formatLempiras, getDiscountedPrice} from '../lib/api';
import {SmartImage} from './SmartImage';

interface ProductCardProps {
  product: PublicProduct;
  category?: Category;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (product: PublicProduct) => void;
  onSelect: (product: PublicProduct) => void;
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({
  product,
  category,
  isFavorite,
  onToggleFavorite,
  onAddToCart,
  onSelect,
}) => {
  const isConsult = Boolean(product.priceOnConsult) || product.salePrice <= 0;
  const finalPrice = getDiscountedPrice(product.salePrice, product.discountPercent);
  const isAvailable = product.status === 'disponible' && product.stock > 0;

  const isSecondHand =
    product.condition === 'segunda_mano' || product.categoryId === 'cat-calzado';

  let cornerTag = '';
  if (!isAvailable) {
    cornerTag = 'Agotado';
  } else if (isConsult) {
    cornerTag = 'Por consulta';
  } else if (product.discountPercent > 0) {
    cornerTag = `-${product.discountPercent}%`;
  } else if (isSecondHand) {
    cornerTag = 'Segunda mano';
  } else if (product.isNew) {
    cornerTag = 'Nuevo';
  }

  const footwearMeta = [
    product.shoeSize
      ? `Talla ${product.shoeSize}`
      : isSecondHand && product.sizePending
      ? 'Talla por confirmar'
      : '',
    product.color || '',
    isSecondHand && (isConsult || product.discountPercent > 0 || !isAvailable)
      ? 'Segunda mano'
      : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const fallbackEl = (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[var(--ng-tint)] text-[var(--ng-accent)] p-4">
      <Package className="w-8 h-8 opacity-60" />
      <span className="mt-2 text-xs font-medium text-center line-clamp-2 text-[var(--ng-muted)]">
        {product.name}
      </span>
    </div>
  );

  return (
    <article className="group flex flex-col rounded-2xl border border-[var(--ng-border)] bg-white overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full bg-[var(--ng-tint)] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full cursor-pointer focus-visible:outline-none"
        >
          <SmartImage
            src={product.images[0]}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            fallback={fallbackEl}
          />
        </button>

        {cornerTag && (
          <span
            className={`absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-tight ${
              !isAvailable
                ? 'bg-[var(--ng-ink)]/85 text-white'
                : isConsult
                ? 'bg-[var(--ng-bg)]/95 text-[var(--ng-accent-ink)] border border-[var(--ng-gold-border)]'
                : product.discountPercent > 0
                ? 'bg-[var(--ng-pastel-btn)] text-[var(--ng-pastel-btn-ink)] border border-[var(--ng-pastel-btn-border)]'
                : isSecondHand
                ? 'bg-[#FFF8EB]/95 text-[#7B521F] border border-[#D4AF7A]'
                : 'bg-[var(--ng-bg)]/95 text-[var(--ng-secondary)] border border-[var(--ng-gold-border)]/75'
            }`}
          >
            {cornerTag}
          </span>
        )}

        <button
          type="button"
          onClick={() => onToggleFavorite(product.id)}
          aria-label={isFavorite ? 'Quitar de favoritos' : 'Agregar a favoritos'}
          className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isFavorite
              ? 'bg-[var(--ng-pastel-btn)] text-[var(--ng-pastel-btn-ink)] border border-[var(--ng-pastel-btn-border)] shadow-sm'
              : 'bg-white/90 text-[var(--ng-muted)] hover:text-[var(--ng-accent)] border border-[var(--ng-border)]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#7A666D]">
          <span className="truncate">{category?.name || 'Nissy Glow'}</span>
          {product.subcategory && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{product.subcategory}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="mt-1.5 text-left cursor-pointer"
        >
          <h3 className="text-[15px] font-semibold text-[var(--ng-ink)] leading-snug line-clamp-2 group-hover:text-[var(--ng-accent)] transition-colors">
            {product.name}
          </h3>
        </button>

        {footwearMeta && (
          <p className="mt-1 text-[11px] font-medium text-[#7B521F] truncate">
            {footwearMeta}
          </p>
        )}

        <div className="mt-auto pt-3 flex items-end justify-between gap-2">
          <div>
            {isConsult ? (
              <div className="text-sm font-semibold text-[var(--ng-accent)]">
                Consultar precio
              </div>
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-base font-semibold text-[var(--ng-ink)] tabular-nums">
                  {formatLempiras(finalPrice)}
                </span>
                {product.discountPercent > 0 && (
                  <span className="font-mono text-xs text-[#8E7A80] line-through tabular-nums">
                    {formatLempiras(product.salePrice)}
                  </span>
                )}
              </div>
            )}
            <p className="text-[11px] text-[#705D63] mt-0.5 tabular-nums">
              {!isAvailable
                ? 'Sin existencias'
                : isConsult
                ? 'Cotizar disponibilidad'
                : `${product.stock} en existencia`}
            </p>
          </div>

          {isConsult && isAvailable ? (
            <button
              type="button"
              onClick={() => onSelect(product)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer bg-[var(--ng-pastel-btn)] text-[var(--ng-pastel-btn-ink)] hover:bg-[var(--ng-pastel-btn-hover)] border border-[var(--ng-pastel-btn-border)]"
            >
              <span>Consultar</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!isAvailable}
              onClick={() => onAddToCart(product)}
              aria-label={`Agregar ${product.name} al carrito`}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:bg-[#F3ECEE] disabled:text-[#A39298] disabled:border-[#E7DCE0] bg-[var(--ng-pastel-btn)] text-[var(--ng-pastel-btn-ink)] hover:bg-[var(--ng-pastel-btn-hover)] border border-[var(--ng-pastel-btn-border)]"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>{isAvailable ? 'Agregar' : 'Agotado'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
});
