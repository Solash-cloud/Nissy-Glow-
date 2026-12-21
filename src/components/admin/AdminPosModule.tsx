import React, {useEffect, useMemo, useRef, useState} from 'react';
import {History, ShoppingBag} from 'lucide-react';
import type {
  AdminModuleId,
  AdminProduct,
  CashRegisterSession,
  Category,
  InvoiceDoc,
  PosSale,
  StoreSettings,
  UserProfile,
} from '../../types';
import {
  fetchAdminProductsAndCategories,
  fetchAdminSettingsBundle,
  saveAdminProduct,
} from '../../lib/storeService';
import {
  createPosSaleTransaction,
  fetchCashRegisterData,
  fetchInvoices,
  fetchPosSales,
  openCashRegisterSession,
  processPosSaleReturnOrCancel,
} from '../../lib/erpService';
import {InvoiceDocumentModal} from './InvoiceDocumentModal';
import {PosBarcodeAssignModal} from './pos/PosBarcodeAssignModal';
import {PosCameraScannerModal} from './pos/PosCameraScannerModal';
import {PosCartTicketPanel} from './pos/PosCartTicketPanel';
import {PosCashOpeningCard} from './pos/PosCashOpeningCard';
import {PosProductSearchCatalog} from './pos/PosProductSearchCatalog';
import {PosSalesHistoryTab} from './pos/PosSalesHistoryTab';
import {
  HNL_POS_DENOMINATIONS,
  type PosCartLine,
  type PosCashOpeningState,
  type PosCheckoutState,
  type PosProductFilterState,
  computePosCartTotals,
  createInitialCashOpeningState,
  createInitialPosCheckoutState,
  createInitialProductFilterState,
} from './pos/posTypes';

interface AdminPosModuleProps {
  user: UserProfile;
  onDataMutated: () => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
  onNavigateModule: (mod: AdminModuleId) => void;
  onSessionChanged?: () => void;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext?: typeof AudioContext})
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
  } catch {
    // ignore audio restrictions
  }
}

export const AdminPosModule: React.FC<AdminPosModuleProps> = ({
  user,
  onDataMutated,
  onNotice,
  onError,
  onNavigateModule,
  onSessionChanged,
}) => {
  const [subTab, setSubTab] = useState<'venta' | 'historial'>('venta');
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [openSession, setOpenSession] = useState<CashRegisterSession | null>(null);
  const [salesHistory, setSalesHistory] = useState<PosSale[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDoc[]>([]);

  // Modular states initialized with clean factory functions
  const [cashOpeningState, setCashOpeningState] = useState<PosCashOpeningState>(() =>
    createInitialCashOpeningState()
  );
  const [openingBusy, setOpeningBusy] = useState(false);

  const [filterState, setFilterState] = useState<PosProductFilterState>(() =>
    createInitialProductFilterState()
  );
  const [lastScannedMsg, setLastScannedMsg] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scanBufferRef = useRef('');
  const scanLastTimeRef = useRef(0);

  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [checkout, setCheckout] = useState<PosCheckoutState>(() =>
    createInitialPosCheckoutState()
  );
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  // Barcode assignment & camera scanner modals
  const [barcodeModalProduct, setBarcodeModalProduct] = useState<AdminProduct | null>(null);
  const [barcodeDraft, setBarcodeDraft] = useState('');
  const [savingBarcode, setSavingBarcode] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const [barcodeCameraAssignOpen, setBarcodeCameraAssignOpen] = useState(false);

  // Printable receipt / invoice modal
  const [activeDoc, setActiveDoc] = useState<{
    invoice: InvoiceDoc;
    format: 'carta' | 'ticket';
  } | null>(null);

  // Sales history filters & return modal
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState<
    'all' | 'completada' | 'devuelta' | 'cancelada'
  >('all');
  const [returnTarget, setReturnTarget] = useState<{
    sale: PosSale;
    targetStatus: 'devuelta' | 'cancelada';
  } | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnBusy, setReturnBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prodRes, cashRes, posRes, invRes, setRes] = await Promise.all([
        fetchAdminProductsAndCategories(),
        fetchCashRegisterData(),
        fetchPosSales(),
        fetchInvoices(),
        fetchAdminSettingsBundle(),
      ]);
      setProducts(prodRes.products);
      setCategories(prodRes.categories);
      setOpenSession(cashRes.sessions.find((s) => s.status === 'abierta') || null);
      setSalesHistory(posRes);
      setInvoices(invRes);
      setSettings(setRes.settings);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo cargar el punto de venta.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const addProductToCart = (product: AdminProduct) => {
    if (product.stock <= 0) {
      onError(`"${product.name}" no tiene existencias disponibles en inventario.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        const currentQty = prev[idx].quantity;
        if (currentQty + 1 > product.stock) {
          onError(`Solo hay ${product.stock} unidad(es) disponibles de "${product.name}".`);
          return prev;
        }
        const next = [...prev];
        next[idx] = {...next[idx], quantity: currentQty + 1};
        return next;
      }
      return [...prev, {product, quantity: 1, itemDiscount: 0}];
    });
  };

  const tryMatchBarcodeOrSku = (rawCode: string): boolean => {
    const code = rawCode.trim().toLowerCase();
    if (!code) return false;
    const match = products.find(
      (p) =>
        (p.barcode && p.barcode.trim().toLowerCase() === code) ||
        p.sku.trim().toLowerCase() === code
    );
    if (!match) return false;
    addProductToCart(match);
    playScanBeep();
    setLastScannedMsg(`Agregado por escáner: ${match.name} (${match.barcode || match.sku})`);
    setTimeout(() => setLastScannedMsg(''), 3000);
    return true;
  };

  const handleCameraBarcodeScanned = (
    rawCode: string
  ): {matched: boolean; productName?: string} => {
    const code = rawCode.trim().toLowerCase();
    if (!code) return {matched: false};
    const match = products.find(
      (p) =>
        (p.barcode && p.barcode.trim().toLowerCase() === code) ||
        p.sku.trim().toLowerCase() === code
    );
    if (!match) return {matched: false};
    addProductToCart(match);
    playScanBeep();
    setLastScannedMsg(`Agregado por cámara: ${match.name} (${match.barcode || match.sku})`);
    setTimeout(() => setLastScannedMsg(''), 3000);
    return {matched: true, productName: match.name};
  };

  // Global HID barcode wedge scanner listener
  useEffect(() => {
    if (
      subTab !== 'venta' ||
      !filterState.scannerMode ||
      barcodeModalProduct ||
      cameraScannerOpen ||
      returnTarget
    ) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      if (isInput && target !== searchInputRef.current) return;
      if (target === searchInputRef.current) return;

      const now = Date.now();
      if (now - scanLastTimeRef.current > 120) {
        scanBufferRef.current = '';
      }
      scanLastTimeRef.current = now;

      if (e.key === 'Enter') {
        const buf = scanBufferRef.current.trim();
        scanBufferRef.current = '';
        if (buf.length >= 3 && tryMatchBarcodeOrSku(buf)) {
          e.preventDefault();
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        scanBufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [subTab, filterState.scannerMode, products, barcodeModalProduct, cameraScannerOpen, returnTarget]);

  const filteredCatalog = useMemo(() => {
    const q = filterState.searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (p.status === 'descontinuado') return false;
      if (filterState.onlyInStock && (p.stock <= 0 || p.status === 'agotado')) return false;
      if (
        filterState.selectedCategoryId !== 'all' &&
        p.categoryId !== filterState.selectedCategoryId
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
      );
    });
  }, [products, filterState]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const matched = tryMatchBarcodeOrSku(filterState.searchQuery);
      if (matched) {
        setFilterState((prev) => ({...prev, searchQuery: ''}));
      } else if (filteredCatalog.length === 1 && filteredCatalog[0].stock > 0) {
        addProductToCart(filteredCatalog[0]);
        playScanBeep();
        setFilterState((prev) => ({...prev, searchQuery: ''}));
      } else if (filterState.searchQuery.trim()) {
        onError(
          `No se encontró ningún producto con código "${filterState.searchQuery.trim()}".`
        );
      }
    }
  };

  const cartTotals = useMemo(
    () => computePosCartTotals(cart, checkout),
    [cart, checkout]
  );

  const handleQuickOpenRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpeningBusy(true);
    try {
      const denomTotal = HNL_POS_DENOMINATIONS.reduce(
        (sum, bill) =>
          sum + bill * Math.max(0, Number(cashOpeningState.denomCounts[bill] || 0)),
        0
      );
      const openingFloat = cashOpeningState.useDenominations
        ? denomTotal
        : Math.max(0, Number(cashOpeningState.openingFloat || 0));

      const ses = await openCashRegisterSession({
        registerName: cashOpeningState.registerName,
        cashierEmail: user.email,
        cashierName: user.name,
        openingFloat,
        openingNotes:
          cashOpeningState.openingNotes.trim() ||
          'Apertura directa desde Punto de Venta',
      });
      setOpenSession(ses);
      setCashOpeningState(createInitialCashOpeningState());
      onSessionChanged?.();
      onNotice('Caja abierta correctamente. Ya puedes cobrar ventas POS.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo abrir la caja.');
    } finally {
      setOpeningBusy(false);
    }
  };

  const handleChangeQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.id !== productId) return line;
          const nextQty = line.quantity + delta;
          if (nextQty > line.product.stock) {
            onError(`Máximo disponible: ${line.product.stock} uds.`);
            return line;
          }
          return {...line, quantity: nextQty};
        })
        .filter((line) => line.quantity > 0)
    );
  };

  const handleCompletePosSale = async () => {
    if (!openSession) {
      onError('Debes abrir la caja registradora antes de completar la venta.');
      return;
    }
    if (cart.length === 0) {
      onError('Agrega al menos un producto al carrito POS.');
      return;
    }
    if (checkout.paymentMethod === 'efectivo') {
      const rec = Number(checkout.amountReceived || 0);
      if (rec < cartTotals.total) {
        onError('El efectivo recibido es menor al total a cobrar.');
        return;
      }
    }

    setCheckoutBusy(true);
    try {
      const res = await createPosSaleTransaction({
        sessionId: openSession.id,
        cashierEmail: user.email,
        cashierName: user.name,
        customerName: checkout.customerName.trim() || 'Consumidor Final',
        customerPhone: checkout.customerPhone.trim(),
        customerRtn: checkout.customerRtn.trim(),
        items: cart.map((l) => ({
          productId: l.product.id,
          quantity: l.quantity,
          itemDiscount: l.itemDiscount,
        })),
        globalDiscount: Number(checkout.globalDiscount || 0),
        paymentMethod: checkout.paymentMethod,
        amountReceived:
          checkout.paymentMethod === 'efectivo'
            ? Number(checkout.amountReceived || cartTotals.total)
            : cartTotals.total,
        notes: checkout.saleNotes.trim(),
        invoicePrefix: settings?.invoicePrefix || 'FAC',
        productsSnapshot: products,
      });

      setCart([]);
      setCheckout(createInitialPosCheckoutState());

      await loadAll();
      onDataMutated();
      onSessionChanged?.();
      onNotice(`Venta ${res.sale.ticketNumber} cobrada e inventario actualizado.`);
      setActiveDoc({invoice: res.invoice, format: 'ticket'});
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo procesar la venta.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleSaveBarcode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeModalProduct) return;
    setSavingBarcode(true);
    try {
      await saveAdminProduct(
        {
          ...barcodeModalProduct,
          barcode: barcodeDraft.trim().toUpperCase(),
        },
        products,
        user.email
      );
      setBarcodeModalProduct({
        ...barcodeModalProduct,
        barcode: barcodeDraft.trim().toUpperCase(),
      });
      await loadAll();
      onNotice('Código de barras guardado en el catálogo.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo guardar el código de barras.');
    } finally {
      setSavingBarcode(false);
    }
  };

  const handleAssignBarcodeFromScanner = async (product: AdminProduct, rawCode: string) => {
    const cleanCode = rawCode.trim().toUpperCase();
    if (!cleanCode) return;
    try {
      const updated: AdminProduct = {...product, barcode: cleanCode};
      await saveAdminProduct(updated, products, user.email);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? updated : p)));
      addProductToCart(updated);
      playScanBeep();
      setLastScannedMsg(`Código ${cleanCode} guardado en "${product.name}"`);
      setTimeout(() => setLastScannedMsg(''), 3500);
      onNotice(`Código ${cleanCode} vinculado a "${product.name}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo vincular el código.');
      throw err;
    }
  };

  const handleProcessReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    setReturnBusy(true);
    try {
      await processPosSaleReturnOrCancel({
        saleId: returnTarget.sale.id,
        targetStatus: returnTarget.targetStatus,
        reason: returnReason,
        actorEmail: user.email,
        actorName: user.name,
      });
      setReturnTarget(null);
      setReturnReason('');
      await loadAll();
      onDataMutated();
      onSessionChanged?.();
      onNotice('Devolución/cancelación registrada e inventario restaurado.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo procesar la devolución.');
    } finally {
      setReturnBusy(false);
    }
  };

  const filteredSalesHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return salesHistory.filter((s) => {
      if (historyStatus !== 'all' && s.status !== historyStatus) return false;
      if (!q) return true;
      return (
        s.ticketNumber.toLowerCase().includes(q) ||
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q)
      );
    });
  }, [salesHistory, historySearch, historyStatus]);

  if (loading) {
    return <p className="text-sm text-[#6E5A61]">Cargando Terminal Punto de Venta (POS)...</p>;
  }

  return (
    <div className="space-y-5">
      {/* Top Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl bg-[#F5EBEE] p-1">
          <button
            type="button"
            onClick={() => setSubTab('venta')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'venta' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Terminal de Venta POS</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historial')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'historial' ? 'bg-white text-[#2D2226] shadow-sm' : 'text-[#57464C]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial POS y Devoluciones ({salesHistory.length})</span>
          </button>
        </div>
      </div>

      {/* Sub-view 1: Active POS Terminal */}
      {subTab === 'venta' && (
        <>
          <PosCashOpeningCard
            user={user}
            openSession={openSession}
            openingState={cashOpeningState}
            openingBusy={openingBusy}
            onChangeState={setCashOpeningState}
            onSubmitOpen={handleQuickOpenRegister}
            onOpenCashModule={() => onNavigateModule('caja')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <PosProductSearchCatalog
                products={products}
                filteredProducts={filteredCatalog}
                categories={categories}
                filterState={filterState}
                lastScannedMsg={lastScannedMsg}
                searchInputRef={searchInputRef}
                onChangeFilter={setFilterState}
                onSearchKeyDown={handleSearchKeyDown}
                onAddProduct={addProductToCart}
                onOpenBarcodeModal={(p) => {
                  setBarcodeModalProduct(p);
                  setBarcodeDraft(p.barcode || p.sku);
                }}
                onOpenCameraScanner={() => setCameraScannerOpen(true)}
              />
            </div>

            <div className="lg:col-span-5">
              <PosCartTicketPanel
                cart={cart}
                totals={cartTotals}
                checkout={checkout}
                openSession={openSession}
                checkoutBusy={checkoutBusy}
                onChangeQuantity={handleChangeQuantity}
                onChangeLineDiscount={(productId, discount) =>
                  setCart((prev) =>
                    prev.map((x) =>
                      x.product.id === productId ? {...x, itemDiscount: discount} : x
                    )
                  )
                }
                onRemoveLine={(productId) =>
                  setCart((prev) => prev.filter((x) => x.product.id !== productId))
                }
                onClearCart={() => setCart([])}
                onChangeCheckout={setCheckout}
                onCompleteSale={handleCompletePosSale}
              />
            </div>
          </div>
        </>
      )}

      {/* Sub-view 2: POS History & Returns */}
      {subTab === 'historial' && (
        <PosSalesHistoryTab
          sales={filteredSalesHistory}
          invoices={invoices}
          historySearch={historySearch}
          historyStatus={historyStatus}
          returnTarget={returnTarget}
          returnReason={returnReason}
          returnBusy={returnBusy}
          onChangeSearch={setHistorySearch}
          onChangeStatus={setHistoryStatus}
          onPrintInvoice={(inv) => setActiveDoc({invoice: inv, format: 'ticket'})}
          onSelectReturnTarget={setReturnTarget}
          onChangeReturnReason={setReturnReason}
          onSubmitReturn={handleProcessReturn}
        />
      )}

      <PosBarcodeAssignModal
        product={barcodeModalProduct}
        barcodeDraft={barcodeDraft}
        saving={savingBarcode}
        onChangeDraft={setBarcodeDraft}
        onOpenCamera={() => setBarcodeCameraAssignOpen(true)}
        onClose={() => setBarcodeModalProduct(null)}
        onSubmit={handleSaveBarcode}
      />

      <PosCameraScannerModal
        open={barcodeCameraAssignOpen}
        mode="barcode-only"
        onClose={() => setBarcodeCameraAssignOpen(false)}
        onBarcodeScanned={(code) => {
          setBarcodeDraft(code.trim().toUpperCase());
          setBarcodeCameraAssignOpen(false);
          return {matched: true};
        }}
      />

      <PosCameraScannerModal
        open={cameraScannerOpen}
        mode="pos"
        products={products}
        onClose={() => setCameraScannerOpen(false)}
        onBarcodeScanned={handleCameraBarcodeScanned}
        onAssignBarcodeToProduct={handleAssignBarcodeFromScanner}
        onAddProductToCart={(p) => {
          addProductToCart(p);
          playScanBeep();
          setLastScannedMsg(`Agregado por cámara: ${p.name}`);
          setTimeout(() => setLastScannedMsg(''), 3000);
        }}
      />

      <InvoiceDocumentModal
        invoice={activeDoc?.invoice || null}
        settings={settings}
        initialFormat={activeDoc?.format || 'ticket'}
        onClose={() => setActiveDoc(null)}
      />
    </div>
  );
};
