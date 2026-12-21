export type UserRole = 'customer' | 'super_admin' | 'backup_admin' | 'employee';

export interface AdminPermissions {
  canManageProducts: boolean;
  canManageInventory: boolean;
  canManageOrders: boolean;
  canManageFinances: boolean;
  canManageCustomers: boolean;
  canManageSettings: boolean;
  canViewReports: boolean;
  canUsePOS?: boolean;
  canManageCashRegister?: boolean;
  canManageSuppliers?: boolean;
  canManageDebts?: boolean;
  canManageInvoices?: boolean;
  canManageEmployees?: boolean;
}

export type EmployeeJobRole = 'cajero' | 'vendedor' | 'inventario' | 'gerente' | 'contador';

export interface EmployeeAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  jobRole: EmployeeJobRole;
  permissions: AdminPermissions;
  active: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  addressLine: string;
  reference: string;
  isDefault: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  nickname?: string;
  department?: string;
  city?: string;
  birthday?: string;
  preferredDelivery?: '' | DeliveryType;
  preferredCategories?: string[];
  profileNotes?: string;
  role: UserRole;
  permissions: AdminPermissions;
  active: boolean;
  addresses: SavedAddress[];
  favorites: string[];
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  subcategories: string[];
  order: number;
}

export type CollectionGroup = 'personajes' | 'temporada' | 'tematica' | 'personalizada';

export interface SpecialCollection {
  id: string;
  name: string;
  slug: string;
  description: string;
  accentColor: string;
  group: CollectionGroup;
  isFeatured: boolean;
  active: boolean;
  order: number;
}

export type ProductStatus = 'disponible' | 'agotado' | 'descontinuado';
export type ProductCondition = 'nuevo' | 'segunda_mano';

export interface PublicProduct {
  id: string;
  sku: string;
  barcode?: string;
  name: string;
  description: string;
  images: string[];
  categoryId: string;
  subcategory: string;
  collectionIds?: string[];
  tags?: string[];
  characters?: string[];
  brand?: string;
  condition?: ProductCondition;
  shoeSize?: string;
  sizePending?: boolean;
  color?: string;
  footwearType?: string;
  salePrice: number;
  priceOnConsult?: boolean;
  stock: number;
  minStockAlert: number;
  status: ProductStatus;
  discountPercent: number;
  isFeatured: boolean;
  isNew: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProduct extends PublicProduct {
  costPrice: number;
}

export type OrderStatus =
  | 'pedido_recibido'
  | 'pendiente_pago'
  | 'pago_confirmado'
  | 'preparando_pedido'
  | 'enviado'
  | 'entregado'
  | 'cancelado';

export type DeliveryType = 'domicilio' | 'punto_entrega' | 'retiro_acordado';

export interface OrderItem {
  productId: string;
  sku: string;
  name: string;
  image: string;
  unitPrice: number;
  costPrice?: number;
  quantity: number;
  discountPercent: number;
  lineTotal: number;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  referenceCode: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryType: DeliveryType;
  deliveryZoneId: string;
  deliveryZoneName: string;
  deliveryAddress: string;
  deliveryReference: string;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentRequiresProof: boolean;
  paymentProofUrl: string;
  transferReference: string;
  paymentVerified: boolean;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  discountTotal: number;
  quantityDiscountTotal: number;
  couponCode: string;
  couponDiscountTotal: number;
  shippingCost: number;
  total: number;
  stockDeducted: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: OrderStatusEvent[];
}

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: 'entrada' | 'venta' | 'ajuste' | 'devolucion' | 'perdida';
  channel?: 'online' | 'pos' | 'manual';
  saleId?: string;
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  orderId?: string;
  actorEmail: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'inventario'
  | 'empaque'
  | 'envios'
  | 'publicidad'
  | 'operativo'
  | 'proveedores'
  | 'caja'
  | 'otros';

export interface Expense {
  id: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes: string;
  createdAt: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  type: 'transferencia_bancaria' | 'cooperativa' | 'contra_entrega' | 'otro';
  instructions: string;
  accountDetails: string;
  requiresProof: boolean;
  active: boolean;
}

export interface ShippingZone {
  id: string;
  name: string;
  deliveryType: DeliveryType;
  cost: number;
  estimatedTime: string;
  active: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  active: boolean;
  expiresAt: string;
  usageCount: number;
}

export interface QuantityPromo {
  id: string;
  name: string;
  minQuantity: number;
  discountPercent: number;
  categoryId: string;
  active: boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  imageUrl: string;
  targetCategoryId: string;
  active: boolean;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface Inquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'pendiente' | 'respondida';
  adminReply?: string;
  createdAt: string;
}

export type SeasonalThemeMode =
  | 'auto'
  | 'clasico'
  | 'navidad'
  | 'san_valentin'
  | 'padre'
  | 'primavera'
  | 'aniversario'
  | 'madres'
  | 'verano'
  | 'novia'
  | 'nino'
  | 'maestro'
  | 'novio'
  | 'otono';

export type ResolvedSeason = Exclude<SeasonalThemeMode, 'auto'>;

export interface StoreSettings {
  storeName: string;
  welcomeMessage: string;
  logoUrl: string;
  mascotUrl: string;
  phone: string;
  whatsapp: string;
  facebookUrl: string;
  instagramUrl: string;
  address: string;
  businessHours: string;
  freeShippingThreshold: number;
  defaultMinStockAlert: number;
  seasonalTheme?: SeasonalThemeMode;
  legalName?: string;
  rtn?: string;
  invoicePrefix?: string;
  invoiceFooterNote?: string;
  banners: Banner[];
  faqs: FaqItem[];
}

export interface CartItem {
  product: PublicProduct;
  quantity: number;
}

export interface AdminSummaryAccount {
  id: string;
  name: string;
  email: string;
  role: 'super_admin' | 'backup_admin';
  permissions: AdminPermissions;
  active: boolean;
}

export interface AdminReportData {
  range: { from: string; to: string };
  kpis: {
    totalRevenue: number;
    confirmedRevenue: number;
    totalCostOfGoods: number;
    grossProfit: number;
    totalExpenses: number;
    netProfit: number;
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
  };
  salesByDay: { date: string; total: number; orders: number }[];
  salesByMonth: { month: string; revenue: number; cost: number; profit: number; orders: number }[];
  topProducts: { productId: string; name: string; sku: string; unitsSold: number; revenue: number }[];
  leastProducts: { productId: string; name: string; sku: string; unitsSold: number; stock: number }[];
  lowStockProducts: AdminProduct[];
  outOfStockProducts: AdminProduct[];
}

export type CommunityPostType = 'unboxing' | 'rutina' | 'resena_producto' | 'resena_app';

export interface CommunityPost {
  id: string;
  userId: string;
  authorName: string;
  authorAvatar: string;
  postType: CommunityPostType;
  productId: string;
  productName: string;
  rating: number;
  title: string;
  content: string;
  routineSteps: string[];
  images: string[];
  likesCount: number;
  createdAt: string;
  updatedAt: string;
}

// ==================== ENTERPRISE ERP, POS, CASH & INVOICING ====================

export interface Supplier {
  id: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  rtn: string;
  address: string;
  category: string;
  notes: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type IncomeCategory = 'venta_pos' | 'venta_online' | 'abono_deuda' | 'aporte_capital' | 'otros';

export interface IncomeRecord {
  id: string;
  description: string;
  category: IncomeCategory;
  amount: number;
  paymentMethod: PosPaymentMethod | 'transferencia_bancaria' | 'contra_entrega';
  date: string;
  referenceCode: string;
  sourceId: string;
  notes: string;
  actorEmail: string;
  createdAt: string;
  updatedAt: string;
}

export type DebtType = 'por_cobrar' | 'por_pagar';
export type DebtStatus = 'pendiente' | 'parcial' | 'pagada';

export interface DebtRecord {
  id: string;
  tipo: DebtType;
  partyName: string;
  partyPhone: string;
  partyId: string;
  description: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  dueDate: string;
  status: DebtStatus;
  referenceCode: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amount: number;
  paymentMethod: PosPaymentMethod;
  date: string;
  notes: string;
  actorEmail: string;
  createdAt: string;
}

export type CashSessionStatus = 'abierta' | 'cerrada';

export interface CashRegisterSession {
  id: string;
  registerName: string;
  cashierEmail: string;
  cashierName: string;
  openingFloat: number;
  expectedCash: number;
  countedCash: number;
  difference: number;
  totalCashSales: number;
  totalCardSales: number;
  totalTransferSales: number;
  totalOtherSales: number;
  totalInflows: number;
  totalWithdrawals: number;
  totalRegisterExpenses: number;
  salesCount: number;
  status: CashSessionStatus;
  openingNotes: string;
  closingNotes: string;
  openedAt: string;
  closedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type CashMovementType = 'entrada' | 'retiro' | 'gasto_caja';

export interface CashRegisterMovement {
  id: string;
  sessionId: string;
  type: CashMovementType;
  amount: number;
  reason: string;
  actorEmail: string;
  actorName: string;
  createdAt: string;
}

export type PosPaymentMethod = 'efectivo' | 'tarjeta' | 'transferencia' | 'otro';
export type PosSaleStatus = 'completada' | 'devuelta' | 'cancelada';

export interface PosSaleItem {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  unitPrice: number;
  costPrice: number;
  quantity: number;
  itemDiscount: number;
  lineTotal: number;
}

export interface PosSale {
  id: string;
  ticketNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  sessionId: string;
  cashierEmail: string;
  cashierName: string;
  customerName: string;
  customerPhone: string;
  customerRtn: string;
  items: PosSaleItem[];
  subtotal: number;
  discountTotal: number;
  total: number;
  paymentMethod: PosPaymentMethod;
  amountReceived: number;
  changeGiven: number;
  status: PosSaleStatus;
  stockDeducted: boolean;
  stockRestored: boolean;
  notes: string;
  returnReason: string;
  createdAt: string;
  updatedAt: string;
}

export type InvoiceSource = 'pos' | 'online' | 'manual';
export type InvoiceStatus = 'emitida' | 'anulada';

export interface InvoiceItem {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
}

export interface InvoiceDoc {
  id: string;
  invoiceNumber: string;
  source: InvoiceSource;
  sourceId: string;
  sourceRef: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerRtn: string;
  customerAddress: string;
  items: InvoiceItem[];
  subtotal: number;
  discountTotal: number;
  shippingCost: number;
  taxAmount: number;
  total: number;
  paymentMethod: string;
  cashierOrActor: string;
  notes: string;
  status: InvoiceStatus;
  voidReason: string;
  issuedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CashierSalesSummary {
  cashierEmail: string;
  cashierName: string;
  salesCount: number;
  totalSales: number;
  averageTicket: number;
  returnedCount: number;
}

export interface PaymentMethodSummary {
  method: PosPaymentMethod;
  label: string;
  count: number;
  total: number;
}

export interface PhysicalStoreReportData {
  range: { from: string; to: string };
  kpis: {
    posRevenue: number;
    posCostOfGoods: number;
    posGrossProfit: number;
    posSalesCount: number;
    posReturnedCount: number;
    onlineRevenue: number;
    combinedRevenue: number;
    otherIncomes: number;
    totalExpenses: number;
    estimatedNetProfit: number;
    cashDifferencesNet: number;
    inventoryCostValue: number;
    inventoryRetailValue: number;
    totalStockUnits: number;
  };
  salesByDay: { date: string; posTotal: number; onlineTotal: number; posCount: number }[];
  salesByWeek: { week: string; posTotal: number; posCount: number }[];
  salesByMonth: { month: string; posTotal: number; onlineTotal: number; posCost: number; profit: number }[];
  salesByCashier: CashierSalesSummary[];
  salesByPaymentMethod: PaymentMethodSummary[];
  topPosProducts: { productId: string; name: string; sku: string; unitsSold: number; revenue: number }[];
  closedSessions: CashRegisterSession[];
  remainingInventory: AdminProduct[];
}

export type AdminModuleId =
  | 'dashboard'
  | 'pos'
  | 'caja'
  | 'productos'
  | 'categorias'
  | 'inventario'
  | 'pedidos'
  | 'facturas'
  | 'clientes'
  | 'proveedores'
  | 'finanzas'
  | 'ingresos'
  | 'gastos'
  | 'deudas'
  | 'reportes'
  | 'promociones'
  | 'configuracion'
  | 'empleados';


