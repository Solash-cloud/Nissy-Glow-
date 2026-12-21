import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  Boxes,
  Calculator,
  ClipboardList,
  CreditCard,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Menu,
  PackagePlus,
  Percent,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AdminModuleId,
  AdminPermissions,
  AdminProduct,
  CashRegisterSession,
  Category,
  ResolvedSeason,
  SeasonalThemeMode,
  SpecialCollection,
  UserProfile,
} from '../types';
import {DEFAULT_BACKUP_PERMISSIONS} from '../initialCatalog';
import {fetchAdminProductsAndCategories} from '../lib/storeService';
import {fetchCashRegisterData} from '../lib/erpService';
import {AdminCategoriesCollectionsSection} from './AdminCategoriesCollectionsSection';
import {AdminSettingsSection} from './AdminSettingsSection';
import {AdminCashRegisterModule} from './admin/AdminCashRegisterModule';
import {AdminCustomersModule} from './admin/AdminCustomersModule';
import {AdminDashboardModule} from './admin/AdminDashboardModule';
import {AdminDebtsModule} from './admin/AdminDebtsModule';
import {AdminEmployeesModule} from './admin/AdminEmployeesModule';
import {AdminExpensesModule} from './admin/AdminExpensesModule';
import {AdminFinancesModule} from './admin/AdminFinancesModule';
import {AdminIncomesModule} from './admin/AdminIncomesModule';
import {AdminInventoryModule} from './admin/AdminInventoryModule';
import {AdminInvoicesModule} from './admin/AdminInvoicesModule';
import {AdminOnlineOrdersModule} from './admin/AdminOnlineOrdersModule';
import {AdminPosModule} from './admin/AdminPosModule';
import {AdminProductsModule} from './admin/AdminProductsModule';
import {AdminPromotionsModule} from './admin/AdminPromotionsModule';
import {AdminReportsModule} from './admin/AdminReportsModule';
import {AdminSuppliersModule} from './admin/AdminSuppliersModule';

interface AdminPanelProps {
  user: UserProfile;
  onDataMutated: () => void;
  activeSeason: ResolvedSeason;
  configuredSeasonalMode: SeasonalThemeMode;
  onPreviewSeason: (season: ResolvedSeason) => void;
  onActivateSeasonalMode: (mode: SeasonalThemeMode) => Promise<void>;
  onSeasonModeImmediate: (mode: SeasonalThemeMode) => void;
  focusedInquiryId?: string;
  onClearFocusedInquiry?: () => void;
}

const ADMIN_MODULE_KEY = 'nissy_glow_admin_module_v2';

interface ModuleNavItem {
  id: AdminModuleId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  isVisible: (hasPerm: (perm: keyof AdminPermissions) => boolean, user: UserProfile) => boolean;
}

interface ModuleGroup {
  title: string;
  items: ModuleNavItem[];
}

const MODULE_GROUPS: ModuleGroup[] = [
  {
    title: 'Resumen',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard principal',
        shortLabel: 'Dashboard',
        icon: <LayoutDashboard className="w-4 h-4" />,
        isVisible: () => true,
      },
    ],
  },
  {
    title: 'Tienda Física',
    items: [
      {
        id: 'pos',
        label: 'Tienda Física / POS',
        shortLabel: 'Punto de Venta',
        icon: <Store className="w-4 h-4" />,
        isVisible: (hp) => hp('canUsePOS'),
      },
      {
        id: 'caja',
        label: 'Control de Caja',
        shortLabel: 'Caja',
        icon: <Calculator className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageCashRegister'),
      },
    ],
  },
  {
    title: 'Catálogo y Online',
    items: [
      {
        id: 'productos',
        label: 'Productos',
        shortLabel: 'Productos',
        icon: <PackagePlus className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageProducts'),
      },
      {
        id: 'categorias',
        label: 'Categorías y Colecciones',
        shortLabel: 'Categorías',
        icon: <FolderKanban className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageProducts'),
      },
      {
        id: 'inventario',
        label: 'Inventario Unificado',
        shortLabel: 'Inventario',
        icon: <Boxes className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageInventory'),
      },
      {
        id: 'pedidos',
        label: 'Pedidos Online',
        shortLabel: 'Pedidos',
        icon: <ClipboardList className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageOrders'),
      },
      {
        id: 'facturas',
        label: 'Facturas y Tickets',
        shortLabel: 'Facturas',
        icon: <FileText className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageInvoices') || hp('canUsePOS') || hp('canManageOrders'),
      },
    ],
  },
  {
    title: 'Relaciones',
    items: [
      {
        id: 'clientes',
        label: 'Clientes',
        shortLabel: 'Clientes',
        icon: <Users className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageCustomers'),
      },
      {
        id: 'proveedores',
        label: 'Proveedores',
        shortLabel: 'Proveedores',
        icon: <Truck className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageSuppliers'),
      },
    ],
  },
  {
    title: 'Finanzas y Análisis',
    items: [
      {
        id: 'finanzas',
        label: 'Finanzas (Resumen)',
        shortLabel: 'Finanzas',
        icon: <Wallet className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageFinances'),
      },
      {
        id: 'ingresos',
        label: 'Ingresos',
        shortLabel: 'Ingresos',
        icon: <ArrowUpCircle className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageFinances'),
      },
      {
        id: 'gastos',
        label: 'Gastos',
        shortLabel: 'Gastos',
        icon: <ArrowDownCircle className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageFinances'),
      },
      {
        id: 'deudas',
        label: 'Deudas y Abonos',
        shortLabel: 'Deudas',
        icon: <CreditCard className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageDebts'),
      },
      {
        id: 'reportes',
        label: 'Reportes y Estadísticas',
        shortLabel: 'Reportes',
        icon: <BarChart3 className="w-4 h-4" />,
        isVisible: (hp) => hp('canViewReports') || hp('canManageFinances'),
      },
    ],
  },
  {
    title: 'Marketing y Sistema',
    items: [
      {
        id: 'promociones',
        label: 'Promociones y Descuentos',
        shortLabel: 'Promociones',
        icon: <Percent className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageSettings') || hp('canManageProducts'),
      },
      {
        id: 'configuracion',
        label: 'Configuración',
        shortLabel: 'Configuración',
        icon: <Settings className="w-4 h-4" />,
        isVisible: (hp) => hp('canManageSettings'),
      },
      {
        id: 'empleados',
        label: 'Empleados y Permisos',
        shortLabel: 'Empleados',
        icon: <UserCog className="w-4 h-4" />,
        isVisible: (hp, u) => u.role === 'super_admin' || hp('canManageEmployees'),
      },
    ],
  },
];

const ALL_MODULE_IDS = new Set<AdminModuleId>(
  MODULE_GROUPS.flatMap((g) => g.items.map((i) => i.id))
);

export const AdminPanel: React.FC<AdminPanelProps> = ({
  user,
  onDataMutated,
  activeSeason,
  configuredSeasonalMode,
  onPreviewSeason,
  onActivateSeasonalMode,
  onSeasonModeImmediate,
  focusedInquiryId = '',
  onClearFocusedInquiry,
}) => {
  const hasPerm = useCallback(
    (perm: keyof AdminPermissions) => {
      if (user.role === 'super_admin') return true;
      const val = user.permissions?.[perm];
      if (typeof val === 'boolean') return val;
      if (user.role === 'backup_admin') return Boolean(DEFAULT_BACKUP_PERMISSIONS[perm]);
      return false;
    },
    [user]
  );

  const visibleGroups = useMemo(
    () =>
      MODULE_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => item.isVisible(hasPerm, user)),
      })).filter((g) => g.items.length > 0),
    [hasPerm, user]
  );

  const visibleModuleIds = useMemo(
    () => new Set<AdminModuleId>(visibleGroups.flatMap((g) => g.items.map((i) => i.id))),
    [visibleGroups]
  );

  const [activeModule, setActiveModule] = useState<AdminModuleId>(() => {
    try {
      const saved = localStorage.getItem(ADMIN_MODULE_KEY) as AdminModuleId | null;
      if (saved && ALL_MODULE_IDS.has(saved)) return saved;
    } catch {
      // ignore
    }
    return 'dashboard';
  });

  // Ensure activeModule switches to pedidos/clientes when opening a private inquiry deep link
  useEffect(() => {
    if (!focusedInquiryId) return;
    if (hasPerm('canManageOrders')) {
      setActiveModule('pedidos');
    } else if (hasPerm('canManageCustomers')) {
      setActiveModule('clientes');
    }
  }, [focusedInquiryId, hasPerm]);

  // Ensure activeModule is allowed for current staff member
  useEffect(() => {
    if (!visibleModuleIds.has(activeModule)) {
      const firstId = visibleGroups[0]?.items[0]?.id || 'dashboard';
      setActiveModule(firstId);
    }
  }, [activeModule, visibleModuleIds, visibleGroups]);

  useEffect(() => {
    try {
      localStorage.setItem(ADMIN_MODULE_KEY, activeModule);
    } catch {
      // ignore
    }
  }, [activeModule]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [openRegister, setOpenRegister] = useState<CashRegisterSession | null>(null);

  // Categories/Collections state (for AdminCategoriesCollectionsSection)
  const [catLoading, setCatLoading] = useState(false);
  const [catProducts, setCatProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<SpecialCollection[]>([]);
  const [pendingEditProduct, setPendingEditProduct] = useState<Partial<AdminProduct> | null>(null);

  const showNotice = useCallback((txt: string) => {
    setNotice(txt);
    setError('');
    setTimeout(() => setNotice(''), 4500);
  }, []);

  const showError = useCallback((txt: string) => {
    setError(txt);
  }, []);

  const refreshCashStatus = useCallback(async () => {
    try {
      const res = await fetchCashRegisterData();
      setOpenRegister(res.sessions.find((s) => s.status === 'abierta') || null);
    } catch {
      // keep current indicator state silently if permission restricted
    }
  }, []);

  useEffect(() => {
    if (hasPerm('canUsePOS') || hasPerm('canManageCashRegister')) {
      void refreshCashStatus();
    }
  }, [hasPerm, refreshCashStatus]);

  const loadCategoriesData = useCallback(async () => {
    setCatLoading(true);
    try {
      const res = await fetchAdminProductsAndCategories();
      setCatProducts(res.products);
      setCategories(res.categories);
      setCollections(res.collections);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'No se pudieron cargar las categorías.');
    } finally {
      setCatLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    if (activeModule === 'categorias') {
      void loadCategoriesData();
    }
  }, [activeModule, loadCategoriesData]);

  const handleNavigateModule = useCallback((mod: AdminModuleId) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
    setError('');
  }, []);

  const currentModuleItem = useMemo(
    () => visibleGroups.flatMap((g) => g.items).find((i) => i.id === activeModule),
    [visibleGroups, activeModule]
  );

  const roleBadgeLabel =
    user.role === 'super_admin'
      ? 'Administradora Principal'
      : user.role === 'backup_admin'
      ? 'Administradora de Respaldo'
      : 'Colaborador / Cajero';

  const renderSidebarNav = () => (
    <nav aria-label="Módulos administrativos" className="space-y-5">
      {visibleGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8D757E]">
            {group.title}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateModule(item.id)}
                  className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#2D2226] text-white shadow-xs'
                      : 'text-[#57464C] hover:bg-[#FDF3F6] hover:text-[#2D2226]'
                  }`}
                >
                  <span className={isActive ? 'text-[#D4AF7A]' : 'text-[#8D757E]'}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#FAF6F7]">
      <div className="mx-auto max-w-[1440px] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[#EFE3E6] bg-[#FFFDFD] min-h-[calc(100vh-4rem)] sticky top-16 self-start max-h-[calc(100vh-4rem)]">
          <div className="p-4 border-b border-[#EFE3E6] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2D2226] text-[#D4AF7A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-editorial text-lg font-semibold text-[#2D2226] leading-tight truncate">
                Nissy Glow ERP
              </div>
              <div className="text-[11px] text-[#6E5A61] truncate">{roleBadgeLabel}</div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3">{renderSidebarNav()}</div>

          <div className="p-3 border-t border-[#EFE3E6] bg-[#FDF9FA] text-[11px] text-[#6E5A61]">
            <div className="font-semibold text-[#2D2226] truncate">{user.name}</div>
            <div className="truncate">{user.email}</div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/45"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-[#FFFDFD] h-full flex flex-col border-r border-[#EFE3E6] shadow-2xl">
              <div className="p-4 border-b border-[#EFE3E6] flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#2D2226] text-[#D4AF7A] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-editorial text-base font-semibold text-[#2D2226] truncate">
                      Nissy Glow ERP
                    </div>
                    <div className="text-[10px] text-[#6E5A61] truncate">{roleBadgeLabel}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Cerrar menú"
                  className="p-1.5 rounded-lg text-[#6E5A61] hover:bg-[#FDF3F6] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3">{renderSidebarNav()}</div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Top Workspace Bar */}
          <div className="sticky top-16 z-20 border-b border-[#EFE3E6] bg-[#FFFDFD]/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir módulos administrativos"
                className="lg:hidden inline-flex items-center gap-1.5 rounded-xl border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-semibold text-[#2D2226] cursor-pointer"
              >
                <Menu className="w-4 h-4" />
                <span>Módulos</span>
              </button>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#B85A74]">
                  Administración Empresarial
                </div>
                <h1 className="font-editorial text-xl sm:text-2xl font-semibold text-[#2D2226] truncate">
                  {currentModuleItem?.label || 'Dashboard principal'}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(hasPerm('canUsePOS') || hasPerm('canManageCashRegister')) && (
                <button
                  type="button"
                  onClick={() => handleNavigateModule('caja')}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    openRegister
                      ? 'border-[#C5E3D2] bg-[#EEF7F2] text-[#266B48] hover:bg-[#E1F2E8]'
                      : 'border-[#E2D4D8] bg-white text-[#6E5A61] hover:border-[#B85A74]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      openRegister ? 'bg-[#266B48]' : 'bg-[#9C868E]'
                    }`}
                  />
                  <span>
                    {openRegister
                      ? `Caja abierta (${openRegister.registerName})`
                      : 'Caja cerrada'}
                  </span>
                </button>
              )}

              {hasPerm('canUsePOS') && activeModule !== 'pos' && (
                <button
                  type="button"
                  onClick={() => handleNavigateModule('pos')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B85A74] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Ir a Caja / POS</span>
                  <span className="sm:hidden">POS</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile / Tablet Quick Horizontal Module Strip */}
          <div className="lg:hidden border-b border-[#EFE3E6] bg-[#FFFDFD] px-4 py-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 min-w-max">
              {visibleGroups.flatMap((g) => g.items).map((item) => {
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigateModule(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border-[#2D2226] bg-[#2D2226] text-white'
                        : 'border-[#EFE3E6] bg-[#FDF9FA] text-[#57464C] hover:border-[#B85A74]'
                    }`}
                  >
                    <span className={isActive ? 'text-[#D4AF7A]' : 'text-[#B85A74]'}>
                      {item.icon}
                    </span>
                    <span>{item.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workspace Content */}
          <div className="p-4 sm:p-6 lg:p-8 space-y-5 flex-1">
            {notice && (
              <div className="fixed top-4 right-4 z-[200] max-w-md flex items-center justify-between gap-3 rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-4 py-3 text-sm text-[#266B48] shadow-lg">
                <span>{notice}</span>
                <button
                  type="button"
                  onClick={() => setNotice('')}
                  className="text-[#266B48] hover:opacity-70 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {error && (
              <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] w-[calc(100%-2rem)] max-w-lg flex items-center justify-between gap-3 rounded-xl border border-[#F2CACA] bg-[#FDF0F0] px-4 py-3 text-sm text-[#993333] shadow-lg">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError('')}
                  className="text-[#993333] hover:opacity-70 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {activeModule === 'dashboard' && (
              <AdminDashboardModule
                user={user}
                hasPerm={hasPerm}
                onNavigateModule={handleNavigateModule}
                onError={showError}
              />
            )}

            {activeModule === 'pos' && hasPerm('canUsePOS') && (
              <AdminPosModule
                user={user}
                onDataMutated={onDataMutated}
                onNotice={showNotice}
                onError={showError}
                onNavigateModule={handleNavigateModule}
                onSessionChanged={() => {
                  void refreshCashStatus();
                }}
              />
            )}

            {activeModule === 'caja' && hasPerm('canManageCashRegister') && (
              <AdminCashRegisterModule
                user={user}
                onNotice={showNotice}
                onError={showError}
                onSessionChanged={() => {
                  void refreshCashStatus();
                }}
              />
            )}

            {activeModule === 'productos' && hasPerm('canManageProducts') && (
              <AdminProductsModule
                user={user}
                initialEditProduct={pendingEditProduct}
                onClearInitialEdit={() => setPendingEditProduct(null)}
                onDataMutated={onDataMutated}
                onNavigateModule={handleNavigateModule}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'categorias' && hasPerm('canManageProducts') && (
              catLoading && categories.length === 0 ? (
                <p className="text-sm text-[#6E5A61]">Cargando categorías y colecciones...</p>
              ) : (
                <AdminCategoriesCollectionsSection
                  categories={categories}
                  collections={collections}
                  products={catProducts}
                  onRefresh={loadCategoriesData}
                  onDataMutated={onDataMutated}
                  onEditProduct={(prod) => {
                    setPendingEditProduct(prod);
                    handleNavigateModule('productos');
                  }}
                  onNotice={showNotice}
                  onError={showError}
                />
              )
            )}

            {activeModule === 'inventario' && hasPerm('canManageInventory') && (
              <AdminInventoryModule
                user={user}
                onDataMutated={onDataMutated}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'pedidos' && hasPerm('canManageOrders') && (
              <AdminOnlineOrdersModule
                user={user}
                focusedInquiryId={focusedInquiryId}
                onClearFocusedInquiry={onClearFocusedInquiry}
                onDataMutated={onDataMutated}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'facturas' &&
              (hasPerm('canManageInvoices') || hasPerm('canUsePOS') || hasPerm('canManageOrders')) && (
                <AdminInvoicesModule
                  user={user}
                  onNotice={showNotice}
                  onError={showError}
                />
              )}

            {activeModule === 'clientes' && hasPerm('canManageCustomers') && (
              <AdminCustomersModule
                focusedInquiryId={focusedInquiryId}
                onClearFocusedInquiry={onClearFocusedInquiry}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'proveedores' && hasPerm('canManageSuppliers') && (
              <AdminSuppliersModule
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'finanzas' && hasPerm('canManageFinances') && (
              <AdminFinancesModule
                hasPerm={hasPerm}
                onNavigateModule={handleNavigateModule}
                onError={showError}
              />
            )}

            {activeModule === 'ingresos' && hasPerm('canManageFinances') && (
              <AdminIncomesModule
                user={user}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'gastos' && hasPerm('canManageFinances') && (
              <AdminExpensesModule
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'deudas' && hasPerm('canManageDebts') && (
              <AdminDebtsModule
                user={user}
                onNotice={showNotice}
                onError={showError}
              />
            )}

            {activeModule === 'reportes' &&
              (hasPerm('canViewReports') || hasPerm('canManageFinances')) && (
                <AdminReportsModule onError={showError} />
              )}

            {activeModule === 'promociones' &&
              (hasPerm('canManageSettings') || hasPerm('canManageProducts')) && (
                <AdminPromotionsModule
                  activeSeason={activeSeason}
                  configuredSeasonalMode={configuredSeasonalMode}
                  onPreviewSeason={onPreviewSeason}
                  onActivateSeasonalMode={onActivateSeasonalMode}
                  onDataMutated={onDataMutated}
                  onNotice={showNotice}
                  onError={showError}
                />
              )}

            {activeModule === 'configuracion' && hasPerm('canManageSettings') && (
              <AdminSettingsSection
                user={user}
                onSettingsUpdated={onDataMutated}
                onSeasonModeApplied={onSeasonModeImmediate}
              />
            )}

            {activeModule === 'empleados' &&
              (user.role === 'super_admin' || hasPerm('canManageEmployees')) && (
                <AdminEmployeesModule
                  user={user}
                  onNotice={showNotice}
                  onError={showError}
                />
              )}
          </div>
        </main>
      </div>
    </div>
  );
};
