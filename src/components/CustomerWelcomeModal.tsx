import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Camera,
  CheckCircle2,
  MapPin,
  PartyPopper,
  Phone,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import type {Category, DeliveryType, UserProfile} from '../types';
import {MASCOT_IMAGE_URL} from '../lib/api';
import {updateCurrentUserProfile, uploadCommunityMedia} from '../lib/storeService';
import {SmartImage} from './SmartImage';

interface CustomerWelcomeModalProps {
  isOpen: boolean;
  user: UserProfile | null;
  categories: Category[];
  mascotUrl?: string;
  storeName?: string;
  onUserUpdated: (user: UserProfile) => void;
  onComplete: (options: {startTour: boolean}) => void;
}

const HONDURAS_DEPARTMENTS = [
  'Francisco Morazán',
  'Cortés',
  'Atlántida',
  'Yoro',
  'Comayagua',
  'Choluteca',
  'El Paraíso',
  'Olancho',
  'Santa Bárbara',
  'Copán',
  'Colón',
  'Intibucá',
  'Lempira',
  'La Paz',
  'Ocotepeque',
  'Valle',
  'Islas de la Bahía',
  'Gracias a Dios',
];

const FALLBACK_INTERESTS = [
  'Belleza y cuidado personal',
  'Maquillaje',
  'Skincare',
  'Cabello',
  'Accesorios',
  'Hogar',
  'Calzado',
  'Snacks asiáticos',
];

const CONFETTI_COLORS = [
  '#B85A74',
  '#D4AF7A',
  '#F5A3B7',
  '#48A97C',
  '#F6C453',
  '#E07A5F',
  '#FFFFFF',
];

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
  shape: 'rect' | 'circle';
}

export const CustomerWelcomeModal: React.FC<CustomerWelcomeModalProps> = ({
  isOpen,
  user,
  categories,
  mascotUrl = MASCOT_IMAGE_URL,
  storeName = 'Nissy Glow',
  onUserUpdated,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('');
  const [city, setCity] = useState('');
  const [preferredDelivery, setPreferredDelivery] = useState<'' | DeliveryType>('');
  const [preferredCategories, setPreferredCategories] = useState<string[]>([]);
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isOpen || !user) return;
    setName(user.name || '');
    setNickname(user.nickname || '');
    setPhone(user.phone || '');
    setDepartment(user.department || '');
    setCity(user.city || '');
    setPreferredDelivery(user.preferredDelivery || '');
    setPreferredCategories(user.preferredCategories || []);
    setAvatarUrl(user.avatarUrl || '');
    setErr('');
  }, [isOpen, user]);

  // Celebratory confetti canvas burst on open
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const pieces: ConfettiPiece[] = [];
    const total = Math.min(85, Math.max(50, Math.floor(w / 14)));

    for (let i = 0; i < total; i++) {
      const fromTop = i % 3 === 0;
      const fromLeft = i % 3 === 1;
      pieces.push({
        x: fromTop ? Math.random() * w : fromLeft ? Math.random() * (w * 0.25) : w - Math.random() * (w * 0.25),
        y: fromTop ? -20 - Math.random() * 120 : h * (0.15 + Math.random() * 0.35),
        vx: fromTop
          ? (Math.random() - 0.5) * 3.5
          : fromLeft
            ? 2.2 + Math.random() * 4.5
            : -(2.2 + Math.random() * 4.5),
        vy: fromTop ? 2.5 + Math.random() * 3.5 : -(3.5 + Math.random() * 4.5),
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        alpha: 1,
        shape: i % 4 === 0 ? 'circle' : 'rect',
      });
    }

    const startTime = performance.now();
    const durationMs = 4000;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      let activeCount = 0;
      const fadeRatio = elapsed > durationMs - 1000 ? Math.max(0, (durationMs - elapsed) / 1000) : 1;

      for (const p of pieces) {
        p.vy += 0.085; // gentle gravity
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vRot;

        const currentAlpha = p.alpha * fadeRatio;
        if (currentAlpha <= 0.02 || p.y > window.innerHeight + 40) continue;
        activeCount++;

        ctx.save();
        ctx.globalAlpha = currentAlpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      if (elapsed < durationMs && activeCount > 0) {
        animId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [isOpen]);

  const interestOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.slice(0, 10).map((c) => c.name);
    }
    return FALLBACK_INTERESTS;
  }, [categories]);

  if (!isOpen || !user) return null;

  const firstName = (nickname.trim() || name.trim() || user.name || 'amiga').split(' ')[0];

  const toggleInterest = (catName: string) => {
    setPreferredCategories((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName]
    );
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    setUploadingAvatar(true);
    try {
      const uploadedUrl = await uploadCommunityMedia(file, 160000);
      await updateCurrentUserProfile({avatarUrl: uploadedUrl});
      setAvatarUrl(uploadedUrl);
      onUserUpdated({...user, avatarUrl: uploadedUrl});
    } catch (uploadErr) {
      setErr(uploadErr instanceof Error ? uploadErr.message : 'No se pudo subir la foto.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const updates = {
        name: name.trim() || user.name,
        nickname: nickname.trim(),
        phone: phone.trim(),
        department: department.trim(),
        city: city.trim(),
        preferredDelivery,
        preferredCategories,
        avatarUrl: avatarUrl.trim(),
      };
      await updateCurrentUserProfile(updates);
      onUserUpdated({
        ...user,
        ...updates,
      });
      onComplete({startTour: true});
    } catch (saveErr) {
      setErr(saveErr instanceof Error ? saveErr.message : 'No se pudo guardar tu perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-welcome-title"
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-[#2D2226]/60 overflow-y-auto"
    >
      {/* Full-viewport celebratory confetti layer */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[100] w-full h-full"
      />

      <div className="relative z-[98] my-auto w-full max-w-xl rounded-2xl border border-[#E5C69A] bg-[#FFFDFD] shadow-2xl overflow-hidden">
        {/* Festive top banner */}
        <div
          className="relative px-5 sm:px-7 pt-6 pb-5 border-b border-[#EFE3E6]"
          style={{
            background:
              'linear-gradient(135deg, #FDF2F5 0%, #FFF9F3 55%, #FDF0F4 100%)',
          }}
        >
          <button
            type="button"
            onClick={() => onComplete({startTour: true})}
            aria-label="Cerrar bienvenida y ver guía"
            className="absolute right-4 top-4 p-1.5 rounded-lg text-[#8C757D] hover:bg-white/80 hover:text-[#2D2226] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-4 pr-8">
            <div className="relative shrink-0">
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#D4AF7A] bg-white shadow-sm flex items-center justify-center">
                {avatarUrl ? (
                  <SmartImage
                    src={avatarUrl}
                    alt={firstName}
                    className="w-full h-full object-cover"
                    fallback={
                      <SmartImage
                        src={mascotUrl}
                        alt={storeName}
                        className="w-full h-full object-cover"
                      />
                    }
                  />
                ) : (
                  <SmartImage
                    src={mascotUrl}
                    alt={storeName}
                    className="w-full h-full object-cover"
                    fallback={<Sparkles className="w-6 h-6 text-[#B85A74]" />}
                  />
                )}
              </div>
              <span className="absolute -bottom-1 -right-1 inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#B85A74] text-white shadow-xs">
                <PartyPopper className="w-3.5 h-3.5" />
              </span>
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#B85A74]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF7A]" />
                <span>Bienvenida oficial · {storeName}</span>
              </div>
              <h2
                id="customer-welcome-title"
                className="mt-0.5 font-editorial text-2xl sm:text-3xl font-semibold text-[#2D2226] leading-tight"
              >
                ¡Bienvenida, {firstName}!
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#6E5A61] leading-relaxed">
                Qué alegría tenerte aquí. Completa tu perfil rápido y luego te enseñamos cómo usar la tienda en segundos.
              </p>
            </div>
          </div>
        </div>

        {/* Profile setup form */}
        <form onSubmit={handleSaveAndContinue} className="p-5 sm:p-7 space-y-4">
          {err && (
            <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs font-medium text-[#993333]">
              {err}
            </div>
          )}

          {/* Avatar quick row */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE3E6] bg-[#FAF5F6] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 text-xs text-[#57464C]">
              <UserIcon className="w-4 h-4 text-[#B85A74]" />
              <span>
                {avatarUrl
                  ? 'Tu foto de perfil está lista'
                  : 'Agrega una foto para personalizar tu cuenta'}
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF7F9] cursor-pointer">
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingAvatar ? 'Subiendo...' : 'Subir foto'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingAvatar}
                onChange={handleUploadPhoto}
                className="hidden"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Tu nombre *
              </label>
              <input
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre completo"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                ¿Cómo prefieres que te llamemos?
              </label>
              <input
                maxLength={60}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Apodo o nombre corto"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#57464C] mb-1">
                <Phone className="w-3 h-3 text-[#B85A74]" />
                <span>Teléfono / WhatsApp</span>
              </label>
              <input
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. +504 9999-9999"
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#57464C] mb-1">
                <MapPin className="w-3 h-3 text-[#B85A74]" />
                <span>Departamento</span>
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              >
                <option value="">Selecciona departamento</option>
                {HONDURAS_DEPARTMENTS.map((dep) => (
                  <option key={dep} value={dep}>
                    {dep}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Ciudad o municipio
              </label>
              <input
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Ej. Tegucigalpa, SPS..."
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Entrega preferida
              </label>
              <select
                value={preferredDelivery}
                onChange={(e) =>
                  setPreferredDelivery(e.target.value as '' | DeliveryType)
                }
                className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-sm text-[#2D2226]"
              >
                <option value="">Sin preferencia aún</option>
                <option value="domicilio">Entrega a domicilio</option>
                <option value="punto_entrega">Punto de entrega</option>
                <option value="retiro_acordado">Retiro acordado</option>
              </select>
            </div>
          </div>

          {/* Interests */}
          <div>
            <label className="block text-xs font-medium text-[#57464C] mb-1.5">
              ¿Qué productos te interesan más?
            </label>
            <div className="flex flex-wrap gap-1.5">
              {interestOptions.map((catName) => {
                const selected = preferredCategories.includes(catName);
                return (
                  <button
                    key={catName}
                    type="button"
                    onClick={() => toggleInterest(catName)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#B85A74] bg-[#FDF0F4] text-[#9E4860]'
                        : 'border-[#E2D4D8] bg-white text-[#57464C] hover:border-[#B85A74]'
                    }`}
                  >
                    {selected ? '✓ ' : ''}
                    {catName}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#F3E7EA]">
            <button
              type="button"
              disabled={saving}
              onClick={() => onComplete({startTour: true})}
              className="rounded-xl px-4 py-2.5 text-xs font-semibold text-[#6E5A61] hover:text-[#2D2226] cursor-pointer"
            >
              Completar después e ir a la guía
            </button>
            <button
              type="submit"
              disabled={saving || uploadingAvatar}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#B85A74] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9E4860] shadow-xs cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{saving ? 'Guardando perfil...' : 'Guardar perfil y ver guía'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
