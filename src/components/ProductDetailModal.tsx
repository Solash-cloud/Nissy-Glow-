import React, {useEffect, useState} from 'react';
import {Camera, Heart, Minus, Package, Plus, ShoppingBag, Star, X} from 'lucide-react';
import type {Category, CommunityPost, PublicProduct, SpecialCollection} from '../types';
import {formatLempiras, getDiscountedPrice} from '../lib/api';
import {SmartImage} from './SmartImage';

interface ProductDetailModalProps {
  product: PublicProduct | null;
  category?: Category;
  collections?: SpecialCollection[];
  isFavorite: boolean;
  reviews?: CommunityPost[];
  onClose: () => void;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (product: PublicProduct, quantity: number) => void;
  onConsult?: (product: PublicProduct) => void;
  onOpenCommunityForProduct?: (product: PublicProduct) => void;
  onSelectCollection?: (collectionId: string) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  category,
  collections = [],
  isFavorite,
  reviews = [],
  onClose,
  onToggleFavorite,
  onAddToCart,
  onConsult,
  onOpenCommunityForProduct,
  onSelectCollection,
}) => {
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
  }, [product?.id]);

  if (!product) return null;

  const isConsult = Boolean(product.priceOnConsult) || product.salePrice <= 0;
  const isAvailable = product.status === 'disponible' && product.stock > 0;
  const finalPrice = getDiscountedPrice(product.salePrice, product.discountPercent);
  const activeImage = product.images[selectedImageIdx] || product.images[0] || '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 overflow-y-auto"
    >
      <div className="relative w-full max-w-4xl rounded-2xl bg-[#FFFDFD] border border-[#EFE3E6] shadow-2xl overflow-hidden my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalle"
          className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-white/90 border border-[#EFE3E6] flex items-center justify-center text-[#57464C] hover:text-[#2D2226] cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Gallery */}
          <div className="bg-[#FAF4F6] p-4 sm:p-6 flex flex-col">
            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-white border border-[#EFE3E6] flex items-center justify-center">
              <SmartImage
                src={activeImage}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                fallback={<Package className="w-12 h-12 text-[#C8A6B1]" />}
              />
            </div>

            {product.images.length > 1 && (
              <div className="mt-3 flex items-center gap-2 overflow-x-auto">
                {product.images.map((img, idx) => (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`w-16 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === selectedImageIdx ? 'border-[#B85A74]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SmartImage src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase Module */}
          <div className="p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#7D6870]">
                <span className="uppercase tracking-wider">{category?.name || 'Catálogo'}</span>
                {product.subcategory && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{product.subcategory}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
              </div>

              <h2 className="mt-2 font-editorial text-3xl font-semibold text-[#2D2226] leading-tight">
                {product.name}
              </h2>

              <div className="mt-4 flex items-baseline gap-3">
                {isConsult ? (
                  <span className="text-xl font-semibold text-[#B85A74]">
                    Precio por consulta
                  </span>
                ) : (
                  <>
                    <span className="font-mono text-2xl font-semibold text-[#B85A74] tabular-nums">
                      {formatLempiras(finalPrice)}
                    </span>
                    {product.discountPercent > 0 && (
                      <>
                        <span className="font-mono text-sm text-[#9C868E] line-through tabular-nums">
                          {formatLempiras(product.salePrice)}
                        </span>
                        <span className="text-xs font-semibold text-[#9E4860]">
                          Ahorras {product.discountPercent}%
                        </span>
                      </>
                    )}
                  </>
                )}
              </div>

              <div className="mt-3 text-xs font-medium">
                {!isAvailable ? (
                  <span className="text-[#993333]">Producto agotado temporalmente</span>
                ) : isConsult ? (
                  <span className="text-[#8E622B]">
                    Consulta precio y disponibilidad directa con la tienda
                  </span>
                ) : (
                  <span className="text-[#266B48]">
                    Disponible · {product.stock} unidades en existencia
                  </span>
                )}
              </div>

              <p className="mt-5 text-sm text-[#57464C] leading-relaxed">
                {product.description || 'Producto seleccionado especialmente para la tienda oficial Nissy Glow.'}
              </p>

              {(() => {
                const isSecondHand =
                  product.condition === 'segunda_mano' || product.categoryId === 'cat-calzado';
                const prodCollections = (product.collectionIds || [])
                  .map((cid) => collections.find((c) => c.id === cid))
                  .filter(Boolean) as SpecialCollection[];
                const hasFootwearDetails =
                  isSecondHand ||
                  Boolean(product.shoeSize) ||
                  Boolean(product.color) ||
                  Boolean(product.footwearType);
                const hasMeta =
                  prodCollections.length > 0 ||
                  Boolean(product.brand) ||
                  hasFootwearDetails ||
                  (product.characters && product.characters.length > 0);
                if (!hasMeta) return null;
                return (
                  <div className="mt-4 space-y-2.5">
                    {hasFootwearDetails && (
                      <div className="rounded-xl border border-[#E5C69A]/70 bg-[#FFFBF4] px-3.5 py-2.5 text-xs text-[#57464C] flex flex-wrap items-center gap-x-3 gap-y-1">
                        {isSecondHand && (
                          <span className="font-semibold text-[#7B521F]">Segunda mano</span>
                        )}
                        {product.shoeSize ? (
                          <span>
                            Talla: <strong className="font-mono text-[#2D2226]">{product.shoeSize}</strong>
                          </span>
                        ) : isSecondHand && product.sizePending ? (
                          <span className="text-[#9A6324]">Talla por confirmar</span>
                        ) : null}
                        {product.color && (
                          <span>
                            Color: <strong className="text-[#2D2226]">{product.color}</strong>
                          </span>
                        )}
                        {product.footwearType && (
                          <span>
                            Tipo: <strong className="text-[#2D2226]">{product.footwearType}</strong>
                          </span>
                        )}
                      </div>
                    )}
                    {(prodCollections.length > 0 ||
                      Boolean(product.brand) ||
                      (product.characters && product.characters.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {prodCollections.map((col) => (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() => {
                              if (onSelectCollection) {
                                onClose();
                                onSelectCollection(col.id);
                              }
                            }}
                            className="rounded-lg border border-[#EFE3E6] bg-[#FDF7F9] px-2.5 py-1 text-[11px] font-medium text-[#7D3A4F] hover:border-[#B85A74] cursor-pointer"
                          >
                            {col.name}
                          </button>
                        ))}
                        {product.brand && (
                          <span className="rounded-lg border border-[#E5C69A]/70 bg-[#FDFBF7] px-2.5 py-1 text-[11px] font-medium text-[#7B521F]">
                            {product.brand}
                          </span>
                        )}
                        {(product.characters || []).map((ch) => (
                          <span
                            key={ch}
                            className="rounded-lg border border-[#E4DCF7] bg-[#F8F6FF] px-2.5 py-1 text-[11px] font-medium text-[#5B21B6]"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="mt-8 pt-6 border-t border-[#EFE3E6] space-y-4">
              {isAvailable && !isConsult && (
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-[#2D2226]">Cantidad</span>
                  <div className="inline-flex items-center rounded-lg border border-[#E2D4D8] bg-white">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Disminuir cantidad"
                      className="p-2.5 text-[#57464C] hover:text-[#2D2226] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))}
                      aria-label="Aumentar cantidad"
                      className="p-2.5 text-[#57464C] hover:text-[#2D2226] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3">
                {isConsult && isAvailable ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      if (onConsult) onConsult(product);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#9E4860] transition-colors cursor-pointer"
                  >
                    <span>Consultar precio y disponibilidad</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => {
                      onAddToCart(product, quantity);
                      onClose();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#9E4860] transition-colors disabled:bg-[#E7DCE0] disabled:text-[#8C757D] cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>{isAvailable ? 'Agregar al carrito' : 'Agotado'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  aria-label="Favorito"
                  className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isFavorite
                      ? 'border-[#B85A74] bg-[#FDF0F4] text-[#B85A74]'
                      : 'border-[#E2D4D8] text-[#57464C] hover:border-[#B85A74]'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Customer Reviews & Unboxing Section */}
        <div className="border-t border-[#EFE3E6] bg-[#FDF9FA] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
                Reseñas y unboxing de clientas ({reviews.length})
              </h3>
              {reviews.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#EFE3E6] px-2.5 py-0.5 text-xs font-semibold text-[#2D2226]">
                  <Star className="w-3.5 h-3.5 fill-[#D4AF7A] text-[#D4AF7A]" />
                  <span>
                    {(
                      reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
                    ).toFixed(1)}
                  </span>
                </span>
              )}
            </div>
            {onOpenCommunityForProduct && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCommunityForProduct(product);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-white px-3.5 py-2 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF0F4] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#B85A74]" />
                <span>Subir reseña o unboxing</span>
              </button>
            )}
          </div>

          {reviews.length === 0 ? (
            <p className="text-xs text-[#6E5A61]">
              Aún no hay reseñas ni fotos para este producto. ¡Sé la primera en compartir tu experiencia!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reviews.slice(0, 4).map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-[#E5C69A] bg-[#FDF0F4] flex items-center justify-center text-[11px] font-semibold text-[#B85A74] shrink-0">
                        {rev.authorAvatar ? (
                          <SmartImage
                            src={rev.authorAvatar}
                            alt={rev.authorName}
                            className="w-full h-full object-cover"
                            fallback={<span>{rev.authorName.slice(0, 1).toUpperCase()}</span>}
                          />
                        ) : (
                          <span>{rev.authorName.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#2D2226] truncate">
                        {rev.authorName}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {Array.from({length: 5}).map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3 h-3 ${
                            i < rev.rating ? 'fill-[#D4AF7A] text-[#D4AF7A]' : 'text-[#E6DADF]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-[#2D2226]">{rev.title}</div>
                  <p className="text-xs text-[#57464C] line-clamp-2">{rev.content}</p>
                  {rev.images.length > 0 && (
                    <div className="flex gap-1.5 pt-1">
                      {rev.images.slice(0, 3).map((img, i) => (
                        <div
                          key={`${rev.id}-thumb-${i}`}
                          className="w-12 h-12 rounded-lg overflow-hidden border border-[#EFE3E6]"
                        >
                          <SmartImage src={img} alt="" className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
