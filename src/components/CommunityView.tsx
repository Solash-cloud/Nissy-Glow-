import React, {useMemo, useState} from 'react';
import {
  Camera,
  Heart,
  ImagePlus,
  ListChecks,
  LogIn,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommunityPost,
  CommunityPostType,
  PublicProduct,
  UserProfile,
} from '../types';
import {
  createCommunityPost,
  deleteCommunityPost,
  signInWithGooglePopup,
  toggleCommunityPostLike,
  uploadCommunityMedia,
} from '../lib/storeService';
import {SmartImage} from './SmartImage';

interface CommunityViewProps {
  posts: CommunityPost[];
  likedPostIds: string[];
  products: PublicProduct[];
  user: UserProfile | null;
  mascotUrl?: string;
  initialProductForComposer?: PublicProduct | null;
  onClearInitialProduct?: () => void;
  onUserUpdated: (user: UserProfile | null) => void;
  onPostsUpdated: (nextPosts: CommunityPost[]) => void;
  onLikesUpdated: (nextLikes: string[]) => void;
  onSelectProduct: (product: PublicProduct) => void;
}

const POST_TYPE_META: Record<
  CommunityPostType,
  {label: string; shortLabel: string; badgeClass: string; placeholderTitle: string; placeholderContent: string}
> = {
  unboxing: {
    label: 'Unboxing / Lo que compré',
    shortLabel: 'Unboxing',
    badgeClass: 'bg-[#FDF0F4] text-[#9E4860] border-[#F0CCD7]',
    placeholderTitle: 'Ej. ¡Llegó mi paquete de Nissy Glow! Todo empacado hermoso',
    placeholderContent:
      'Cuenta qué pediste, cuánto tardó el envío, cómo venía el empaque y qué fue lo que más te enamoró...',
  },
  rutina: {
    label: 'Mi Rutina',
    shortLabel: 'Rutina',
    badgeClass: 'bg-[#F5F1FA] text-[#66468C] border-[#DFD2EE]',
    placeholderTitle: 'Ej. Mi rutina de noche para piel luminosa y cabello suave',
    placeholderContent:
      'Comparte cómo usas tus productos favoritos en el día o la noche y qué resultados has notado...',
  },
  resena_producto: {
    label: 'Reseña de producto',
    shortLabel: 'Reseña producto',
    badgeClass: 'bg-[#EEF7F2] text-[#266B48] border-[#C5E3D2]',
    placeholderTitle: 'Ej. Me encantó la textura y duración, 100% recomendado',
    placeholderContent:
      'Describe la calidad, aroma, pigmentación o tamaño del producto para ayudar a otras clientas...',
  },
  resena_app: {
    label: 'Reseña de la app / tienda',
    shortLabel: 'Reseña app',
    badgeClass: 'bg-[#FFF8EC] text-[#9A6324] border-[#F0D9AE]',
    placeholderTitle: 'Ej. Súper fácil pedir desde la app y excelente atención',
    placeholderContent:
      'Cuéntanos qué tal te pareció la tienda, la ayudante Nissy, la rapidez para hacer tu pedido y el servicio...',
  },
};

export const CommunityView: React.FC<CommunityViewProps> = ({
  posts,
  likedPostIds,
  products,
  user,
  mascotUrl,
  initialProductForComposer = null,
  onClearInitialProduct,
  onUserUpdated,
  onPostsUpdated,
  onLikesUpdated,
  onSelectProduct,
}) => {
  const [filterType, setFilterType] = useState<'todos' | CommunityPostType>('todos');
  const [composerOpen, setComposerOpen] = useState(Boolean(initialProductForComposer));
  const [postType, setPostType] = useState<CommunityPostType>(
    initialProductForComposer ? 'resena_producto' : 'unboxing'
  );
  const [selectedProductId, setSelectedProductId] = useState(
    initialProductForComposer?.id || ''
  );
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [routineStepDraft, setRoutineStepDraft] = useState('');
  const [routineSteps, setRoutineSteps] = useState<string[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [lightboxSrc, setLightboxSrc] = useState('');

  React.useEffect(() => {
    if (initialProductForComposer) {
      setComposerOpen(true);
      setPostType('resena_producto');
      setSelectedProductId(initialProductForComposer.id);
      if (onClearInitialProduct) onClearInitialProduct();
    }
  }, [initialProductForComposer, onClearInitialProduct]);

  const counts = useMemo(() => {
    const map: Record<'todos' | CommunityPostType, number> = {
      todos: posts.length,
      unboxing: 0,
      rutina: 0,
      resena_producto: 0,
      resena_app: 0,
    };
    for (const p of posts) {
      map[p.postType] = (map[p.postType] || 0) + 1;
    }
    return map;
  }, [posts]);

  const avgRating = useMemo(() => {
    if (posts.length === 0) return '5.0';
    const sum = posts.reduce((acc, p) => acc + p.rating, 0);
    return (sum / posts.length).toFixed(1);
  }, [posts]);

  const visiblePosts = useMemo(() => {
    if (filterType === 'todos') return posts;
    return posts.filter((p) => p.postType === filterType);
  }, [posts, filterType]);

  const isAdmin = user?.role === 'super_admin' || user?.role === 'backup_admin';

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setFormErr('');
    try {
      const logged = await signInWithGooglePopup(false);
      onUserUpdated(logged);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = 4 - images.length;
    if (remaining <= 0) {
      setFormErr('Puedes subir máximo 4 fotos por publicación.');
      return;
    }

    setUploadingPhoto(true);
    setFormErr('');
    try {
      const uploaded: string[] = [];
      for (const file of files.slice(0, remaining)) {
        const refUrl = await uploadCommunityMedia(file, 220000);
        uploaded.push(refUrl);
      }
      setImages((prev) => [...prev, ...uploaded].slice(0, 4));
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudieron subir las fotografías.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleAddRoutineStep = () => {
    const clean = routineStepDraft.trim();
    if (!clean || routineSteps.length >= 8) return;
    setRoutineSteps((prev) => [...prev, clean.slice(0, 200)]);
    setRoutineStepDraft('');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFormErr('');
    setSubmitting(true);
    try {
      const linkedProduct = products.find((p) => p.id === selectedProductId);
      const created = await createCommunityPost({
        authorName: user.nickname?.trim() || user.name,
        authorAvatar: user.avatarUrl || '',
        postType,
        productId: linkedProduct?.id || '',
        productName: linkedProduct?.name || '',
        rating,
        title,
        content,
        routineSteps: postType === 'rutina' ? routineSteps : [],
        images,
      });
      onPostsUpdated([created, ...posts]);
      setTitle('');
      setContent('');
      setRoutineSteps([]);
      setRoutineStepDraft('');
      setImages([]);
      setSelectedProductId('');
      setRating(5);
      setComposerOpen(false);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudo publicar tu entrada.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (post: CommunityPost) => {
    if (!user) {
      setFormErr('Inicia sesión en "Mi cuenta" o arriba para dar Me encanta.');
      return;
    }
    const alreadyLiked = likedPostIds.includes(post.id);
    // Optimistic UI update
    const nextLikes = alreadyLiked
      ? likedPostIds.filter((id) => id !== post.id)
      : [...likedPostIds, post.id];
    const nextPosts = posts.map((p) =>
      p.id === post.id
        ? {...p, likesCount: Math.max(0, p.likesCount + (alreadyLiked ? -1 : 1))}
        : p
    );
    onLikesUpdated(nextLikes);
    onPostsUpdated(nextPosts);

    try {
      await toggleCommunityPostLike(post.id, alreadyLiked);
    } catch {
      // Revert if network/rule error occurs
      onLikesUpdated(likedPostIds);
      onPostsUpdated(posts);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteCommunityPost(postId);
      onPostsUpdated(posts.filter((p) => p.id !== postId));
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'No se pudo eliminar la publicación.');
    }
  };

  const currentMeta = POST_TYPE_META[postType];

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Community Hero Banner */}
      <div className="rounded-2xl border border-[#EFE3E6] bg-gradient-to-br from-[#FDF6F8] via-[#FFFDFD] to-[#FFF9F2] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#B85A74]">
            <Sparkles className="w-3.5 h-3.5 text-[#C59B5F]" />
            <span>Comunidad Nissy Glow</span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#2D2226]">
            Unboxing, rutinas y reseñas reales
          </h1>
          <p className="text-sm text-[#57464C] leading-relaxed">
            Comparte fotos de lo que recibiste en tu paquete, tus rutinas de skincare o maquillaje, y cuéntale a otras clientas tu experiencia con la tienda y los productos.
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#6E5A61]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#2D2226]">
              <Star className="w-4 h-4 fill-[#D4AF7A] text-[#D4AF7A]" />
              <span>{avgRating} / 5.0</span>
            </span>
            <span>·</span>
            <span>{posts.length} publicaciones compartidas</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {mascotUrl && (
            <div className="hidden sm:block w-14 h-14 rounded-2xl overflow-hidden border border-[#E5C69A] bg-white p-0.5">
              <SmartImage src={mascotUrl} alt="Nissy" className="w-full h-full object-contain" />
            </div>
          )}
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-5 py-3 text-sm font-semibold text-white hover:bg-[#9E4860] transition-colors shadow-sm cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>{composerOpen ? 'Cerrar formulario' : 'Subir unboxing / reseña'}</span>
          </button>
        </div>
      </div>

      {/* Composer Box */}
      {composerOpen && (
        <div className="rounded-2xl border-2 border-[#E5C69A] bg-white p-5 sm:p-6 shadow-md space-y-5">
          {!user ? (
            <div className="text-center py-6 space-y-4">
              <p className="text-sm text-[#57464C]">
                Inicia sesión con tu cuenta de Google para subir tu foto de unboxing, rutina o reseña con tu perfil.
              </p>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleGoogleLogin}
                className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-5 py-3 text-sm font-semibold text-white hover:bg-[#9E4860] cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>{signingIn ? 'Conectando...' : 'Iniciar sesión con Google'}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handlePublish} className="space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-[#F3E7EA] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-full overflow-hidden border border-[#E5C69A] bg-[#FDF0F4] flex items-center justify-center text-sm font-semibold text-[#B85A74] shrink-0">
                    {user.avatarUrl ? (
                      <SmartImage src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      (user.nickname || user.name).slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#2D2226]">
                      Publicando como {user.nickname?.trim() || user.name}
                    </div>
                    <div className="text-[11px] text-[#6E5A61]">
                      Visible en la comunidad Nissy Glow
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  aria-label="Cerrar"
                  className="p-1.5 rounded-lg text-[#8C757D] hover:bg-[#FDF5F7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formErr && (
                <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-2.5 text-xs font-medium text-[#993333]">
                  {formErr}
                </div>
              )}

              {/* Post Type Selector */}
              <div>
                <label className="block text-xs font-semibold text-[#57464C] mb-2">
                  ¿Qué quieres compartir hoy?
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(Object.keys(POST_TYPE_META) as CommunityPostType[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPostType(t)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold text-center transition-colors cursor-pointer ${
                        postType === t
                          ? 'border-[#B85A74] bg-[#FDF0F4] text-[#9E4860]'
                          : 'border-[#E2D4D8] bg-white text-[#57464C] hover:border-[#B85A74]'
                      }`}
                    >
                      {POST_TYPE_META[t].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Star Rating */}
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1.5">
                    Calificación ({rating} de 5 estrellas)
                  </label>
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] bg-[#FFFDFD] px-3 py-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} estrellas`}
                        className="p-0.5 cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-transform hover:scale-110 ${
                            star <= rating
                              ? 'fill-[#D4AF7A] text-[#D4AF7A]'
                              : 'text-[#DFCFD4]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Product Tag */}
                <div>
                  <label className="block text-xs font-medium text-[#57464C] mb-1.5">
                    Producto relacionado {postType === 'resena_producto' ? '(recomendado)' : '(opcional)'}
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full rounded-xl border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-xs sm:text-sm"
                  >
                    <option value="">Experiencia general / Sin producto específico</option>
                    {products.map((prod) => (
                      <option key={prod.id} value={prod.id}>
                        {prod.name} ({prod.sku})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Título *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={currentMeta.placeholderTitle}
                  className="w-full rounded-xl border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Tu experiencia, unboxing o rutina *
                </label>
                <textarea
                  required
                  rows={3}
                  minLength={5}
                  maxLength={1500}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={currentMeta.placeholderContent}
                  className="w-full rounded-xl border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              {/* Routine Steps Builder */}
              {postType === 'rutina' && (
                <div className="rounded-xl border border-[#E9DFEE] bg-[#FAF7FC] p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5E4282]">
                    <ListChecks className="w-4 h-4" />
                    <span>Pasos de tu rutina (opcional, hasta 8 pasos)</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      maxLength={200}
                      value={routineStepDraft}
                      onChange={(e) => setRoutineStepDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRoutineStep();
                        }
                      }}
                      placeholder={`Paso ${routineSteps.length + 1}: Ej. Lavar rostro con limpiador suave...`}
                      className="flex-1 rounded-lg border border-[#DCCFE6] bg-white px-3 py-2 text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleAddRoutineStep}
                      disabled={!routineStepDraft.trim() || routineSteps.length >= 8}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#66468C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#523574] cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>
                  {routineSteps.length > 0 && (
                    <ol className="space-y-1.5 text-xs text-[#3F2E56]">
                      {routineSteps.map((step, i) => (
                        <li
                          key={`${step}-${i}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 border border-[#ECE4F3]"
                        >
                          <span>
                            <strong>Paso {i + 1}:</strong> {step}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRoutineSteps((prev) => prev.filter((_, idx) => idx !== i))
                            }
                            aria-label="Quitar paso"
                            className="text-[#9C868E] hover:text-[#993333] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {/* Photo Uploads */}
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#57464C]">
                  Fotos de tu pedido, unboxing o resultado ({images.length}/4)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {images.map((imgRef, idx) => (
                    <div
                      key={`${imgRef}-${idx}`}
                      className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E2D4D8] bg-[#FAF4F6]"
                    >
                      <SmartImage src={imgRef} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Quitar foto"
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  {images.length < 4 && (
                    <label className="w-20 h-20 rounded-xl border-2 border-dashed border-[#D8BCC5] bg-[#FFF9FA] hover:border-[#B85A74] flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#7D3A4F] cursor-pointer">
                      <ImagePlus className="w-5 h-5" />
                      <span>{uploadingPhoto ? 'Subiendo...' : 'Subir foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploadingPhoto}
                        onChange={handleAddPhotos}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="rounded-xl border border-[#E2D4D8] px-4 py-2.5 text-xs font-semibold text-[#57464C] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingPhoto}
                  className="rounded-xl bg-[#B85A74] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#9E4860] cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Publicando...' : 'Publicar en Comunidad'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            {id: 'todos', label: `Todas (${counts.todos})`},
            {id: 'unboxing', label: `Unboxing / Compras (${counts.unboxing})`},
            {id: 'rutina', label: `Rutinas (${counts.rutina})`},
            {id: 'resena_producto', label: `Reseñas productos (${counts.resena_producto})`},
            {id: 'resena_app', label: `Reseñas app (${counts.resena_app})`},
          ] as {id: 'todos' | CommunityPostType; label: string}[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterType(tab.id)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filterType === tab.id
                ? 'bg-[#2D2226] text-white'
                : 'border border-[#EFE3E6] bg-white text-[#57464C] hover:border-[#B85A74]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Posts Grid */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-[#EFE3E6] bg-white p-10 text-center space-y-3">
          <Camera className="w-10 h-10 text-[#D8BCC5] mx-auto" />
          <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
            Sé la primera en compartir aquí
          </h2>
          <p className="text-sm text-[#6E5A61] max-w-md mx-auto">
            Sube fotos de tu pedido recién llegado (unboxing), tus pasos de rutina o tu reseña sobre la tienda para inspirar a otras clientas.
          </p>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
          >
            Crear primera publicación
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {visiblePosts.map((post) => {
            const meta = POST_TYPE_META[post.postType];
            const liked = likedPostIds.includes(post.id);
            const canDelete = Boolean(user && (user.id === post.userId || isAdmin));
            const linkedProd = post.productId
              ? products.find((p) => p.id === post.productId)
              : undefined;

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-[#EFE3E6] bg-white p-5 flex flex-col justify-between gap-4 shadow-xs"
              >
                <div className="space-y-3.5">
                  {/* Author & Meta */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden border border-[#E5C69A] bg-[#FDF0F4] flex items-center justify-center text-sm font-semibold text-[#B85A74] shrink-0">
                        {post.authorAvatar ? (
                          <SmartImage
                            src={post.authorAvatar}
                            alt={post.authorName}
                            className="w-full h-full object-cover"
                            fallback={<span>{post.authorName.slice(0, 1).toUpperCase()}</span>}
                          />
                        ) : (
                          <span>{post.authorName.slice(0, 1).toUpperCase()}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#2D2226] truncate">
                          {post.authorName}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-[#7D6870]">
                          <span>
                            {new Date(post.createdAt).toLocaleDateString('es-HN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#C59B5F]">
                            {Array.from({length: 5}).map((_, i) => (
                              <Star
                                key={i}
                                className={`w-3 h-3 ${
                                  i < post.rating ? 'fill-[#D4AF7A] text-[#D4AF7A]' : 'text-[#E6DADF]'
                                }`}
                              />
                            ))}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          aria-label="Eliminar publicación"
                          className="p-1.5 rounded-lg text-[#9C868E] hover:bg-[#FDF0F0] hover:text-[#993333] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title & Body */}
                  <div>
                    <h3 className="font-editorial text-xl font-semibold text-[#2D2226] leading-snug">
                      {post.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#57464C] leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>
                  </div>

                  {/* Routine Steps */}
                  {post.routineSteps && post.routineSteps.length > 0 && (
                    <div className="rounded-xl border border-[#ECE4F3] bg-[#FAF7FC] p-3.5 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#66468C]">
                        Pasos de la rutina
                      </div>
                      <ol className="space-y-1 text-xs text-[#3F2E56]">
                        {post.routineSteps.map((step, idx) => (
                          <li key={`${post.id}-step-${idx}`} className="flex gap-2">
                            <span className="font-mono font-bold text-[#66468C]">
                              {idx + 1}.
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Uploaded Unboxing / Review Photos */}
                  {post.images && post.images.length > 0 && (
                    <div
                      className={`grid gap-2 ${
                        post.images.length === 1
                          ? 'grid-cols-1'
                          : post.images.length === 2
                          ? 'grid-cols-2'
                          : 'grid-cols-2 sm:grid-cols-3'
                      }`}
                    >
                      {post.images.map((imgUrl, idx) => (
                        <button
                          key={`${post.id}-img-${idx}`}
                          type="button"
                          onClick={() => setLightboxSrc(imgUrl)}
                          className={`rounded-xl overflow-hidden border border-[#EFE3E6] bg-[#FAF4F6] cursor-pointer ${
                            post.images.length === 1 ? 'aspect-[16/10]' : 'aspect-square'
                          }`}
                        >
                          <SmartImage
                            src={imgUrl}
                            alt={`Foto de ${post.authorName}`}
                            className="w-full h-full object-cover hover:scale-105 transition-transform"
                            fallback={<Package className="w-6 h-6 text-[#C8A6B1] m-auto" />}
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer: Product link + Like button */}
                <div className="flex items-center justify-between gap-3 border-t border-[#F3E7EA] pt-3">
                  {linkedProd ? (
                    <button
                      type="button"
                      onClick={() => onSelectProduct(linkedProd)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#EFE3E6] bg-[#FDF9FA] px-2.5 py-1.5 text-xs font-medium text-[#7D3A4F] hover:border-[#B85A74] truncate max-w-[70%] cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{linkedProd.name}</span>
                    </button>
                  ) : post.productName ? (
                    <span className="text-xs text-[#6E5A61] truncate">
                      Sobre: {post.productName}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#8C757D]">
                      Experiencia Nissy Glow
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleLike(post)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
                      liked
                        ? 'border-[#B85A74] bg-[#FDF0F4] text-[#B85A74]'
                        : 'border-[#E2D4D8] bg-white text-[#57464C] hover:border-[#B85A74]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                    <span className="tabular-nums">{post.likesCount}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox for Unboxing / Review Photos */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc('')}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc('')}
            aria-label="Cerrar imagen"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-[#2D2226] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl max-h-[85vh] rounded-2xl overflow-hidden bg-black"
          >
            <SmartImage
              src={lightboxSrc}
              alt="Vista ampliada"
              className="max-w-full max-h-[85vh] object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
};
