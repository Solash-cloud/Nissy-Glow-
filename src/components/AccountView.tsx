import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import type {Category, DeliveryType, Order, OrderStatus, SavedAddress, UserProfile} from '../types';
import {isStaffRole} from '../initialCatalog';
import {
  buildWhatsAppLink,
  formatLempiras,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
} from '../lib/api';
import {
  attachCustomerOrderProof,
  fetchMyOrders,
  type PaymentProofCheckResult,
  signOutAccount,
  updateCurrentUserProfile,
  uploadAndPreparePaymentProof,
  uploadCommunityMedia,
  verifyPaymentProofAmount,
} from '../lib/storeService';
import {PWAInstallButton} from './PWAInstallButton';
import {SmartImage} from './SmartImage';

interface AccountViewProps {
  user: UserProfile | null;
  categories?: Category[];
  latestCreatedOrder?: Order | null;
  storeWhatsapp?: string;
  storeName?: string;
  onUserUpdated: (user: UserProfile | null) => void;
  onOpenAdmin: () => void;
  onOpenAdminPos?: () => void;
  onOpenFavorites: () => void;
  onOpenCommunity?: () => void;
  onReplayWelcome?: () => void;
}

type ProfileTab = 'pedidos' | 'perfil' | 'direcciones';
type OrderStageFilter = 'todos' | 'pendientes' | 'en_camino' | 'entregados' | 'cancelados';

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
  'Belleza y maquillaje',
  'Cuidado personal',
  'Skincare',
  'Cabello',
  'Uñas',
  'Accesorios',
  'Hogar',
  'Snacks asiáticos',
  'Anime y coleccionables',
];

function getCustomerStageGroup(status: OrderStatus): Exclude<OrderStageFilter, 'todos'> {
  if (status === 'entregado') return 'entregados';
  if (status === 'enviado') return 'en_camino';
  if (status === 'cancelado') return 'cancelados';
  return 'pendientes';
}

function getCustomerStageSimpleLabel(status: OrderStatus): string {
  if (status === 'entregado') return 'Entregado';
  if (status === 'enviado') return 'En camino';
  if (status === 'cancelado') return 'Cancelado';
  return 'Pendiente';
}

function getStepIndex(status: OrderStatus): number {
  if (status === 'pedido_recibido' || status === 'pendiente_pago') return 0;
  if (status === 'pago_confirmado' || status === 'preparando_pedido') return 1;
  if (status === 'enviado') return 2;
  if (status === 'entregado') return 3;
  return -1;
}

const OrderProofUploader: React.FC<{
  order: Order;
  storeWhatsapp?: string;
  storeName?: string;
  onProofSaved: (orderId: string, proofUrl: string, transferRef: string) => void;
}> = ({order, storeWhatsapp, storeName = 'Nissy Glow', onProofSaved}) => {
  const [proofUrl, setProofUrl] = useState(order.paymentProofUrl || '');
  const [refCode, setRefCode] = useState(order.transferReference || '');
  const [uploading, setUploading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [proofCheck, setProofCheck] = useState<PaymentProofCheckResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    setProofUrl(order.paymentProofUrl || '');
    setRefCode(order.transferReference || '');
  }, [order.paymentProofUrl, order.transferReference]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setProofCheck(null);
    setErr('');
    setMsg('');
    try {
      const {url, dataUrl} = await uploadAndPreparePaymentProof(file);
      setProofUrl(url);
      let nextRef = refCode;
      setVerifying(true);
      try {
        const check = await verifyPaymentProofAmount({
          imageDataUrl: dataUrl,
          expectedTotal: order.total,
        });
        if (check) {
          setProofCheck(check);
          if (check.referenceNumber && !nextRef.trim()) {
            nextRef = check.referenceNumber;
            setRefCode(nextRef);
          }
        }
      } finally {
        setVerifying(false);
      }

      await attachCustomerOrderProof({
        orderId: order.id,
        paymentProofUrl: url,
        transferReference: nextRef,
      });
      onProofSaved(order.id, url, nextRef);
      setMsg('¡Comprobante enviado! Lo verificaremos pronto.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'No se pudo subir el comprobante.');
    } finally {
      setUploading(false);
      setVerifying(false);
    }
  };

  const handleSaveRef = async () => {
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      await attachCustomerOrderProof({
        orderId: order.id,
        paymentProofUrl: proofUrl,
        transferReference: refCode,
      });
      onProofSaved(order.id, proofUrl, refCode);
      setMsg('Datos de comprobante guardados.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'No se pudo guardar el comprobante.');
    } finally {
      setSaving(false);
    }
  };

  const waUrl = buildWhatsAppLink(
    storeWhatsapp,
    order.paymentProofUrl
      ? `Hola ${storeName} 🌸 Ya subí el comprobante de mi pedido ${order.referenceCode} (${formatLempiras(order.total)}).`
      : `Hola ${storeName} 🌸 Necesito el número de cuenta para pagar mi pedido ${order.referenceCode} (${formatLempiras(order.total)}).`
  );

  return (
    <div className="rounded-xl border border-[#E5C69A]/80 bg-[#FFFDF8] p-3.5 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold text-[#7D3A4F]">
          {order.paymentProofUrl
            ? 'Comprobante enviado — En verificación por Nissy Glow'
            : 'Esperando transferencia y comprobante'}
        </div>
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#266B48] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1E5539]"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{order.paymentProofUrl ? 'Avisar por WhatsApp' : 'Pedir cuenta por WhatsApp'}</span>
          </a>
        )}
      </div>

      {!order.paymentProofUrl && (
        <p className="text-[11px] text-[#57464C]">
          Cuando recibas el número de cuenta y hagas tu transferencia, sube aquí la captura o envíala por WhatsApp.
        </p>
      )}

      {err && <p className="text-[11px] text-[#993333]">{err}</p>}
      {msg && <p className="text-[11px] font-semibold text-[#266B48]">{msg}</p>}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#C99BA8] bg-white px-3 py-2 text-xs font-medium text-[#7D3A4F] hover:bg-[#FDF3F5] cursor-pointer shrink-0">
          <Upload className="w-3.5 h-3.5" />
          <span>
            {uploading
              ? 'Subiendo...'
              : proofUrl
              ? 'Cambiar captura'
              : 'Subir captura de transferencia'}
          </span>
          <input type="file" accept="image/*" onChange={handleFile} disabled={uploading} className="hidden" />
        </label>

        <input
          type="text"
          value={refCode}
          onChange={(e) => setRefCode(e.target.value)}
          placeholder="N.º de referencia (opcional)"
          className="flex-1 rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-mono"
        />

        <button
          type="button"
          disabled={saving || uploading || (!proofUrl && !refCode.trim())}
          onClick={handleSaveRef}
          className="rounded-lg bg-[#B85A74] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-50 cursor-pointer shrink-0"
        >
          {saving ? 'Guardando...' : 'Guardar'}
        </button>
      </div>

      {verifying && (
        <p className="text-[11px] text-[#6E5A61]">
          Nissy está revisando tu captura para confirmar que coincide con {formatLempiras(order.total)}...
        </p>
      )}
      {!verifying && proofCheck && (
        proofCheck.matchesExactTotal ? (
          <div className="rounded-lg border border-[#C5E3D2] bg-[#E9F7EF] px-3 py-2 text-[11px] font-semibold text-[#1D5E3C]">
            ✓ Total exacto detectado: {formatLempiras(proofCheck.detectedAmount ?? order.total)} (coincide con tu pedido)
          </div>
        ) : proofCheck.detectedAmount !== null ? (
          <div className="rounded-lg border border-[#F2CACA] bg-[#FDF0F0] px-3 py-2 text-[11px] font-semibold text-[#993333]">
            ⚠️ Monto detectado: {formatLempiras(proofCheck.detectedAmount)} (tu total exacto es {formatLempiras(order.total)})
          </div>
        ) : !proofCheck.isPaymentReceipt ? (
          <div className="rounded-lg border border-[#F3DCB8] bg-[#FEF7EC] px-3 py-2 text-[11px] font-semibold text-[#7D4B16]">
            ⚠️ La imagen no parece un comprobante bancario. Verifica que sea la captura correcta.
          </div>
        ) : null
      )}
      {proofUrl && (
        <SmartImage
          src={proofUrl}
          alt="Comprobante de transferencia"
          className="h-20 rounded-lg border border-[#EFE3E6] object-cover"
        />
      )}
    </div>
  );
};

export const AccountView: React.FC<AccountViewProps> = ({
  user,
  categories = [],
  latestCreatedOrder = null,
  storeWhatsapp,
  storeName = 'Nissy Glow',
  onUserUpdated,
  onOpenAdmin,
  onOpenAdminPos,
  onOpenFavorites,
  onOpenCommunity,
  onReplayWelcome,
}) => {
  const [profileTab, setProfileTab] = useState<ProfileTab>('pedidos');
  const [orderFilter, setOrderFilter] = useState<OrderStageFilter>('todos');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  // Logged-in states
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Rich profile fields
  const [editName, setEditName] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [editNickname, setEditNickname] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editBirthday, setEditBirthday] = useState('');
  const [editPreferredDelivery, setEditPreferredDelivery] = useState<'' | DeliveryType>('');
  const [editPreferredCategories, setEditPreferredCategories] = useState<string[]>([]);
  const [editProfileNotes, setEditProfileNotes] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // New address
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('');
  const [addrRecipient, setAddrRecipient] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrRef, setAddrRef] = useState('');

  const refreshOrders = useCallback(async (uid: string) => {
    setLoadingOrders(true);
    try {
      const list = await fetchMyOrders(uid);
      setOrders(list);
    } catch {
      // handled gracefully
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  const syncedAccountIdRef = React.useRef<string>('');

  useEffect(() => {
    if (!user) {
      syncedAccountIdRef.current = '';
      return;
    }
    const isNewUser = syncedAccountIdRef.current !== user.id;
    syncedAccountIdRef.current = user.id;
    if (!isNewUser) return;

    setEditName(user.name);
    setEditAvatarUrl(user.avatarUrl || '');
    setEditNickname(user.nickname || '');
    setEditPhone(user.phone || '');
    setEditDepartment(user.department || '');
    setEditCity(user.city || '');
    setEditBirthday(user.birthday || '');
    setEditPreferredDelivery(user.preferredDelivery || '');
    setEditPreferredCategories(user.preferredCategories || []);
    setEditProfileNotes(user.profileNotes || '');
    refreshOrders(user.id);
  }, [user, refreshOrders]);

  const interestOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => c.name);
    }
    return FALLBACK_INTERESTS;
  }, [categories]);

  const mergedOrders = useMemo(() => {
    if (!latestCreatedOrder || (user && latestCreatedOrder.userId && latestCreatedOrder.userId !== user.id)) {
      return orders;
    }
    if (orders.some((o) => o.id === latestCreatedOrder.id)) {
      return orders;
    }
    return [latestCreatedOrder, ...orders];
  }, [orders, latestCreatedOrder, user]);

  const orderCounts = useMemo(() => {
    let pendientes = 0;
    let enCamino = 0;
    let entregados = 0;
    let cancelados = 0;
    for (const o of mergedOrders) {
      const g = getCustomerStageGroup(o.status);
      if (g === 'pendientes') pendientes++;
      else if (g === 'en_camino') enCamino++;
      else if (g === 'entregados') entregados++;
      else cancelados++;
    }
    return {todos: mergedOrders.length, pendientes, en_camino: enCamino, entregados, cancelados};
  }, [mergedOrders]);

  const visibleOrders = useMemo(() => {
    if (orderFilter === 'todos') return mergedOrders;
    return mergedOrders.filter((o) => getCustomerStageGroup(o.status) === orderFilter);
  }, [mergedOrders, orderFilter]);

  const handleLogout = async () => {
    await signOutAccount().catch(() => {});
    onUserUpdated(null);
  };

  const toggleCategoryInterest = (catName: string) => {
    setEditPreferredCategories((prev) =>
      prev.includes(catName) ? prev.filter((c) => c !== catName) : [...prev, catName]
    );
  };

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setProfileMsg('');
    setProfileErr('');
    setUploadingAvatar(true);
    try {
      const refUrl = await uploadCommunityMedia(file, 160000);
      await updateCurrentUserProfile({avatarUrl: refUrl});
      setEditAvatarUrl(refUrl);
      onUserUpdated({...user, avatarUrl: refUrl});
      setProfileMsg('Tu foto de perfil se actualizó correctamente.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'No se pudo subir la foto de perfil.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user) return;
    setProfileMsg('');
    setProfileErr('');
    setUploadingAvatar(true);
    try {
      await updateCurrentUserProfile({avatarUrl: ''});
      setEditAvatarUrl('');
      onUserUpdated({...user, avatarUrl: ''});
      setProfileMsg('Se quitó tu foto de perfil.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'No se pudo quitar la foto.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const cleanUpdates = {
        name: editName.trim(),
        avatarUrl: editAvatarUrl.trim(),
        nickname: editNickname.trim(),
        phone: editPhone.trim(),
        department: editDepartment.trim(),
        city: editCity.trim(),
        birthday: editBirthday.trim(),
        preferredDelivery: editPreferredDelivery,
        preferredCategories: editPreferredCategories,
        profileNotes: editProfileNotes.trim(),
      };
      await updateCurrentUserProfile(cleanUpdates);
      onUserUpdated({
        ...user,
        ...cleanUpdates,
      });
      setProfileMsg('Tu perfil y preferencias se guardaron correctamente.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'No se pudieron guardar tus cambios.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const newAddr: SavedAddress = {
      id: `addr-${Date.now()}`,
      label: addrLabel || 'Casa',
      recipientName: addrRecipient || user.name,
      phone: addrPhone || user.phone,
      city: addrCity || editCity || '',
      addressLine: addrLine,
      reference: addrRef,
      isDefault: user.addresses.length === 0,
    };
    const nextAddresses = [...user.addresses, newAddr];
    await updateCurrentUserProfile({addresses: nextAddresses});
    onUserUpdated({...user, addresses: nextAddresses});
    setShowAddrForm(false);
    setAddrLabel('');
    setAddrRecipient('');
    setAddrPhone('');
    setAddrCity('');
    setAddrLine('');
    setAddrRef('');
  };

  const handleDeleteAddress = async (addrId: string) => {
    if (!user) return;
    const next = user.addresses.filter((a) => a.id !== addrId);
    await updateCurrentUserProfile({addresses: next});
    onUserUpdated({...user, addresses: next});
  };

  if (!user) {
    return null;
  }

  const isAdmin = isStaffRole(user.role);
  const displayGreeting = user.nickname?.trim() || user.name;

  return (
    <section className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EFE3E6] pb-6">
        <div className="flex items-center gap-3.5">
          <div className="relative group w-14 h-14 rounded-full overflow-hidden bg-[#FDF0F4] border-2 border-[#E5C69A] flex items-center justify-center text-[#B85A74] font-editorial text-xl font-semibold shrink-0">
            {editAvatarUrl ? (
              <SmartImage
                src={editAvatarUrl}
                alt={displayGreeting}
                className="w-full h-full object-cover"
                fallback={<span>{displayGreeting.slice(0, 1).toUpperCase()}</span>}
              />
            ) : (
              <span>{displayGreeting.slice(0, 1).toUpperCase()}</span>
            )}
            <label
              title="Cambiar foto de perfil"
              className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[10px] py-0.5 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
            >
              <Camera className="w-3 h-3" />
              <input
                type="file"
                accept="image/*"
                disabled={uploadingAvatar}
                onChange={handleUploadAvatar}
                className="hidden"
              />
            </label>
          </div>
          <div>
            <h1 className="font-editorial text-3xl font-semibold text-[#2D2226]">
              Hola, {displayGreeting}
            </h1>
            <p className="text-xs text-[#6E5A61]">
              {user.email} ·{' '}
              {user.role === 'super_admin'
                ? 'Administradora Principal'
                : user.role === 'backup_admin'
                ? 'Administradora de Respaldo'
                : user.role === 'employee'
                ? 'Colaborador / Cajero'
                : 'Cliente Nissy Glow'}
              {user.city ? ` · ${user.city}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF7A]" />
                <span>Abrir Panel Administrativo</span>
              </button>
              {onOpenAdminPos && (
                <button
                  type="button"
                  onClick={onOpenAdminPos}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#B85A74] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  <Store className="w-4 h-4" />
                  <span>Abrir POS / Caja</span>
                </button>
              )}
            </>
          )}
          <PWAInstallButton compact />
          {onOpenCommunity && (
            <button
              type="button"
              onClick={onOpenCommunity}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF7A] bg-[#FFF9FA] px-4 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF0F4] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#B85A74]" />
              <span>Subir unboxing / reseña</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFavorites}
            className="rounded-xl border border-[#E2D4D8] bg-white px-4 py-2.5 text-xs font-medium text-[#57464C] hover:border-[#B85A74] cursor-pointer"
          >
            Ver favoritos ({user.favorites.length})
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F2CACA] bg-[#FDF5F5] px-4 py-2.5 text-xs font-medium text-[#993333] hover:bg-[#FAE8E8] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-[#F3E7EA] pb-3">
        <button
          type="button"
          onClick={() => {
            setProfileTab('pedidos');
            refreshOrders(user.id);
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
            profileTab === 'pedidos'
              ? 'bg-[#B85A74] text-white'
              : 'text-[#57464C] hover:bg-[#FDF5F7]'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Estado de mis pedidos ({mergedOrders.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setProfileTab('direcciones')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
            profileTab === 'direcciones'
              ? 'bg-[#B85A74] text-white'
              : 'text-[#57464C] hover:bg-[#FDF5F7]'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Direcciones ({user.addresses.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setProfileTab('perfil')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
            profileTab === 'perfil'
              ? 'bg-[#B85A74] text-white'
              : 'text-[#57464C] hover:bg-[#FDF5F7]'
          }`}
        >
          <UserIcon className="w-4 h-4" />
          <span>Editar perfil</span>
        </button>
      </div>

      {/* ==================== TAB: ESTADO DE MIS PEDIDOS ==================== */}
      {profileTab === 'pedidos' && (
        <div className="mt-6 space-y-5">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#9A6324]">
                <Clock className="w-3.5 h-3.5" />
                <span>Pendientes</span>
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#2D2226] tabular-nums">
                {orderCounts.pendientes}
              </div>
            </div>
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#285E8E]">
                <Truck className="w-3.5 h-3.5" />
                <span>En camino</span>
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#2D2226] tabular-nums">
                {orderCounts.en_camino}
              </div>
            </div>
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#266B48]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Entregados</span>
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#2D2226] tabular-nums">
                {orderCounts.entregados}
              </div>
            </div>
            <div className="rounded-xl border border-[#EFE3E6] bg-white p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-medium text-[#6E5A61]">Total pedidos</div>
                <div className="mt-1 font-mono text-xl font-semibold text-[#B85A74] tabular-nums">
                  {orderCounts.todos}
                </div>
              </div>
              <button
                type="button"
                onClick={() => refreshOrders(user.id)}
                disabled={loadingOrders}
                title="Actualizar estado de pedidos"
                className="p-2 rounded-lg border border-[#E2D4D8] text-[#57464C] hover:border-[#B85A74] hover:text-[#B85A74] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${loadingOrders ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                {id: 'todos', label: `Todos (${orderCounts.todos})`},
                {id: 'pendientes', label: `Pendientes (${orderCounts.pendientes})`},
                {id: 'en_camino', label: `En camino (${orderCounts.en_camino})`},
                {id: 'entregados', label: `Entregados (${orderCounts.entregados})`},
                ...(orderCounts.cancelados > 0
                  ? [{id: 'cancelados' as const, label: `Cancelados (${orderCounts.cancelados})`}]
                  : []),
              ] as {id: OrderStageFilter; label: string}[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  orderFilter === f.id
                    ? 'bg-[#2D2226] text-white'
                    : 'border border-[#EFE3E6] bg-white text-[#57464C] hover:border-[#B85A74]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {loadingOrders && mergedOrders.length === 0 ? (
            <p className="text-sm text-[#6E5A61]">Cargando el estado de tus pedidos...</p>
          ) : visibleOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#EFE3E6] bg-white p-8 text-center">
              <p className="text-sm text-[#6E5A61]">
                {mergedOrders.length === 0
                  ? 'Aún no tienes pedidos registrados con esta cuenta.'
                  : 'No tienes pedidos en esta categoría por el momento.'}
              </p>
            </div>
          ) : (
            visibleOrders.map((order) => {
              const stepIdx = getStepIndex(order.status);
              const simpleStage = getCustomerStageSimpleLabel(order.status);
              const isExpanded = expandedOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[#EFE3E6] bg-white p-5 space-y-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F3E7EA] pb-3">
                    <div>
                      <span className="font-mono text-sm font-semibold text-[#2D2226]">
                        {order.referenceCode}
                      </span>
                      <span className="mx-2 text-[#D5C3C9]">·</span>
                      <span className="text-xs text-[#6E5A61]">
                        {new Date(order.createdAt).toLocaleDateString('es-HN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#FDF7F9] border border-[#E9D7DD] px-2.5 py-1 text-[11px] font-semibold text-[#7D3A4F]">
                        Estado: {simpleStage}
                      </span>
                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${
                          ORDER_STATUS_STYLES[order.status]
                        }`}
                      >
                        {ORDER_STATUS_LABELS[order.status]}
                      </span>
                    </div>
                  </div>

                  {/* Visual 4-Step Order Progress Tracker */}
                  {order.status === 'cancelado' ? (
                    <div className="flex items-center gap-2 rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-3.5 py-2.5 text-xs text-[#993333]">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>Este pedido fue cancelado.</span>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#F3E7EA] bg-[#FFF9FB] p-3.5">
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          {label: 'Pendiente', sub: 'Recibido / Pago'},
                          {label: 'Preparando', sub: 'Confirmado'},
                          {label: 'En camino', sub: 'Enviado'},
                          {label: 'Entregado', sub: 'Completado'},
                        ].map((step, idx) => {
                          const completed = stepIdx >= idx;
                          const isCurrent = stepIdx === idx;
                          return (
                            <div key={step.label} className="flex flex-col items-center text-center">
                              <div className="w-full flex items-center">
                                <div
                                  className={`h-1.5 flex-1 rounded-l-full ${
                                    idx === 0
                                      ? 'bg-transparent'
                                      : stepIdx >= idx
                                      ? 'bg-[#B85A74]'
                                      : 'bg-[#E9D7DD]'
                                  }`}
                                />
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                    isCurrent
                                      ? 'bg-[#B85A74] text-white ring-4 ring-[#F6DCE4]'
                                      : completed
                                      ? 'bg-[#266B48] text-white'
                                      : 'bg-[#E9D7DD] text-[#7D6870]'
                                  }`}
                                >
                                  {completed && !isCurrent ? '✓' : idx + 1}
                                </div>
                                <div
                                  className={`h-1.5 flex-1 rounded-r-full ${
                                    idx === 3
                                      ? 'bg-transparent'
                                      : stepIdx > idx
                                      ? 'bg-[#B85A74]'
                                      : 'bg-[#E9D7DD]'
                                  }`}
                                />
                              </div>
                              <span
                                className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                                  completed ? 'text-[#2D2226]' : 'text-[#9C868E]'
                                }`}
                              >
                                {step.label}
                              </span>
                              <span className="hidden sm:block text-[10px] text-[#8C757D]">
                                {step.sub}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Line items */}
                  <div className="space-y-1.5 text-xs text-[#57464C]">
                    {order.items.map((item) => (
                      <div key={`${order.id}-${item.productId}`} className="flex justify-between">
                        <span>
                          {item.quantity} × {item.name}
                        </span>
                        <span className="font-mono tabular-nums">
                          {formatLempiras(item.lineTotal)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.paymentRequiresProof &&
                    !order.paymentVerified &&
                    order.status === 'pendiente_pago' && (
                      <OrderProofUploader
                        order={order}
                        storeWhatsapp={storeWhatsapp}
                        storeName={storeName}
                        onProofSaved={(orderId, proofUrl, transferRef) => {
                          setOrders((prev) =>
                            prev.map((item) =>
                              item.id === orderId
                                ? {...item, paymentProofUrl: proofUrl, transferReference: transferRef}
                                : item
                            )
                          );
                        }}
                      />
                    )}

                  {/* Footer + history toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F3E7EA] pt-3 text-xs">
                    <div className="text-[#6E5A61]">
                      {order.deliveryZoneName} · {order.paymentMethodName} ·{' '}
                      {order.paymentVerified ? (
                        <strong className="text-[#266B48]">Pago verificado</strong>
                      ) : (
                        <span>Pago pendiente de verificación</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {order.statusHistory && order.statusHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : order.id)
                          }
                          className="text-xs font-semibold text-[#B85A74] hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Ocultar historial' : 'Ver historial'}
                        </button>
                      )}
                      <div className="font-mono text-sm font-semibold text-[#B85A74] tabular-nums">
                        Total: {formatLempiras(order.total)}
                      </div>
                    </div>
                  </div>

                  {isExpanded && order.statusHistory && order.statusHistory.length > 0 && (
                    <div className="rounded-xl border border-[#F3E7EA] bg-[#FDF9FA] p-3.5 space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7D6870]">
                        Historial de seguimiento
                      </div>
                      {order.statusHistory.map((ev, i) => (
                        <div
                          key={`${order.id}-hist-${i}`}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs border-b last:border-b-0 border-[#EFE3E6] pb-1.5 last:pb-0"
                        >
                          <div>
                            <strong className="text-[#2D2226]">
                              {ORDER_STATUS_LABELS[ev.status]}
                            </strong>
                            {ev.note && (
                              <span className="text-[#6E5A61]"> — {ev.note}</span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[#8C757D] shrink-0">
                            {new Date(ev.timestamp).toLocaleString('es-HN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ==================== TAB: DIRECCIONES ==================== */}
      {profileTab === 'direcciones' && (
        <div className="mt-6 space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
              Direcciones guardadas
            </h2>
            <button
              type="button"
              onClick={() => setShowAddrForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva dirección</span>
            </button>
          </div>

          {showAddrForm && (
            <form
              onSubmit={handleAddAddress}
              className="rounded-2xl border border-[#EFE3E6] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                required
                placeholder="Nombre (Ej. Casa, Trabajo)"
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Nombre del destinatario"
                value={addrRecipient}
                onChange={(e) => setAddrRecipient(e.target.value)}
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Teléfono"
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Ciudad / Municipio"
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                className="rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Dirección completa"
                value={addrLine}
                onChange={(e) => setAddrLine(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <input
                placeholder="Referencia adicional"
                value={addrRef}
                onChange={(e) => setAddrRef(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[#E2D4D8] px-3 py-2 text-sm"
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddrForm(false)}
                  className="rounded-lg border border-[#E2D4D8] px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Guardar dirección
                </button>
              </div>
            </form>
          )}

          {user.addresses.length === 0 ? (
            <p className="text-sm text-[#6E5A61]">No tienes direcciones guardadas.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {user.addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="rounded-2xl border border-[#EFE3E6] bg-white p-4 flex justify-between gap-3"
                >
                  <div className="text-sm">
                    <div className="font-semibold text-[#2D2226]">{addr.label}</div>
                    <div className="text-xs text-[#57464C] mt-1">
                      {addr.recipientName} · {addr.phone}
                    </div>
                    <div className="text-xs text-[#6E5A61] mt-1">
                      {addr.city}, {addr.addressLine}
                    </div>
                    {addr.reference && (
                      <div className="text-xs text-[#8C757D] mt-0.5">{addr.reference}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label="Eliminar dirección"
                    className="p-1.5 text-[#9C868E] hover:text-[#993333] self-start cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB: EDITAR PERFIL COMPLETO ==================== */}
      {profileTab === 'perfil' && (
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Account summary card */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-[#EFE3E6] bg-[#FDF9FA] p-5 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-[#B85A74] text-white border-2 border-[#E5C69A] flex items-center justify-center font-editorial text-2xl font-semibold shrink-0">
                  {editAvatarUrl ? (
                    <SmartImage
                      src={editAvatarUrl}
                      alt={user.name}
                      className="w-full h-full object-cover"
                      fallback={<span>{displayGreeting.slice(0, 1).toUpperCase()}</span>}
                    />
                  ) : (
                    <span>{displayGreeting.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-editorial text-xl font-semibold text-[#2D2226] truncate">
                    {user.name}
                  </div>
                  {user.nickname && (
                    <div className="text-xs text-[#B85A74] font-medium">
                      “{user.nickname}”
                    </div>
                  )}
                  <div className="text-xs text-[#6E5A61] truncate">{user.email}</div>
                </div>
              </div>

              {/* Profile Photo Upload Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#B85A74] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{uploadingAvatar ? 'Subiendo...' : 'Subir foto de perfil'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingAvatar}
                    onChange={handleUploadAvatar}
                    className="hidden"
                  />
                </label>
                {editAvatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="rounded-lg border border-[#E2D4D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#6E5A61] hover:text-[#993333] cursor-pointer"
                  >
                    Quitar foto
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-[#EFE3E6] pt-4 text-center">
                <div>
                  <div className="font-mono text-base font-semibold text-[#2D2226]">
                    {orders.length}
                  </div>
                  <div className="text-[11px] text-[#6E5A61]">Pedidos</div>
                </div>
                <div>
                  <div className="font-mono text-base font-semibold text-[#2D2226]">
                    {user.favorites.length}
                  </div>
                  <div className="text-[11px] text-[#6E5A61]">Favoritos</div>
                </div>
                <div>
                  <div className="font-mono text-base font-semibold text-[#2D2226]">
                    {user.addresses.length}
                  </div>
                  <div className="text-[11px] text-[#6E5A61]">Direcciones</div>
                </div>
              </div>

              <div className="border-t border-[#EFE3E6] pt-3 text-xs text-[#6E5A61] space-y-1">
                <div>
                  <strong>Cuenta verificada:</strong> Google Auth
                </div>
                <div>
                  <strong>Miembro desde:</strong>{' '}
                  {new Date(user.createdAt).toLocaleDateString('es-HN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Full Profile Form */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 rounded-2xl border border-[#EFE3E6] bg-white p-6 space-y-5"
          >
            <div>
              <h2 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                Información y preferencias de tu perfil
              </h2>
              <p className="text-xs text-[#6E5A61] mt-1">
                Completa tus datos para agilizar tus entregas y recibir recomendaciones más acordes a tus gustos.
              </p>
            </div>

            {profileMsg && (
              <div className="rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-4 py-2.5 text-xs font-medium text-[#266B48]">
                {profileMsg}
              </div>
            )}
            {profileErr && (
              <div className="rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-2.5 text-xs font-medium text-[#993333]">
                {profileErr}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Nombre completo *
                </label>
                <input
                  required
                  maxLength={120}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Apodo o nombre corto
                </label>
                <input
                  maxLength={60}
                  placeholder="Ej. Nissy, Sofi..."
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  maxLength={40}
                  placeholder="Ej. +504 9999-9999"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Fecha de cumpleaños
                </label>
                <input
                  type="date"
                  value={editBirthday}
                  onChange={(e) => setEditBirthday(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Departamento
                </label>
                <select
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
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
                  Ciudad / Municipio
                </label>
                <input
                  maxLength={80}
                  placeholder="Ej. Tegucigalpa, San Pedro Sula..."
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#57464C] mb-1">
                  Forma de entrega preferida
                </label>
                <select
                  value={editPreferredDelivery}
                  onChange={(e) =>
                    setEditPreferredDelivery(e.target.value as '' | DeliveryType)
                  }
                  className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="">Sin preferencia fija</option>
                  <option value="domicilio">Entrega a domicilio</option>
                  <option value="punto_entrega">Punto de entrega autorizado</option>
                  <option value="retiro_acordado">Retiro acordado</option>
                </select>
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-[#57464C] mb-2">
                <Sparkles className="w-3.5 h-3.5 text-[#C59B5F]" />
                <span>Tus categorías o gustos favoritos</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {interestOptions.map((catName) => {
                  const selected = editPreferredCategories.includes(catName);
                  return (
                    <button
                      key={catName}
                      type="button"
                      onClick={() => toggleCategoryInterest(catName)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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

            <div>
              <label className="block text-xs font-medium text-[#57464C] mb-1">
                Notas o preferencias personales
              </label>
              <textarea
                rows={3}
                maxLength={400}
                placeholder="Ej. Prefiero tonos rosados/nude, horario de entrega en la tarde, piel mixta o alergias..."
                value={editProfileNotes}
                onChange={(e) => setEditProfileNotes(e.target.value)}
                className="w-full rounded-lg border border-[#E2D4D8] px-3.5 py-2.5 text-sm"
              />
              <div className="mt-1 text-right text-[11px] text-[#8C757D]">
                {editProfileNotes.length}/400
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {onReplayWelcome ? (
                <button
                  type="button"
                  onClick={onReplayWelcome}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF7A] bg-[#FFF9FA] px-4 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF0F4] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#B85A74]" />
                  <span>Ver bienvenida y guía de tienda</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-[#B85A74] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#9E4860] cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
