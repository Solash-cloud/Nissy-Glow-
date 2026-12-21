import type {AdminProduct, PosPaymentMethod} from '../../../types';

export interface PosCartLine {
  product: AdminProduct;
  quantity: number;
  itemDiscount: number;
}

export interface PosCashOpeningState {
  registerName: string;
  openingFloat: string;
  openingNotes: string;
  useDenominations: boolean;
  denomCounts: Record<number, number>;
}

export const HNL_POS_DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

export function createInitialCashOpeningState(): PosCashOpeningState {
  return {
    registerName: 'Caja Principal',
    openingFloat: '1000',
    openingNotes: '',
    useDenominations: false,
    denomCounts: {
      500: 0,
      200: 0,
      100: 0,
      50: 0,
      20: 0,
      10: 0,
      5: 0,
      2: 0,
      1: 0,
    },
  };
}

export interface PosProductFilterState {
  searchQuery: string;
  selectedCategoryId: string;
  onlyInStock: boolean;
  scannerMode: boolean;
}

export function createInitialProductFilterState(): PosProductFilterState {
  return {
    searchQuery: '',
    selectedCategoryId: 'all',
    onlyInStock: false,
    scannerMode: true,
  };
}

export interface PosCheckoutState {
  customerName: string;
  customerPhone: string;
  customerRtn: string;
  globalDiscount: string;
  paymentMethod: PosPaymentMethod;
  amountReceived: string;
  saleNotes: string;
}

export function createInitialPosCheckoutState(): PosCheckoutState {
  return {
    customerName: 'Consumidor Final',
    customerPhone: '',
    customerRtn: '',
    globalDiscount: '',
    paymentMethod: 'efectivo',
    amountReceived: '',
    saleNotes: '',
  };
}

export function getPosUnitEffectivePrice(p: AdminProduct): number {
  const base = Number(p.salePrice || 0);
  const pct = Number(p.discountPercent || 0);
  return pct > 0 ? Math.round(base * (1 - pct / 100) * 100) / 100 : base;
}

export interface PosCartTotals {
  unitsCount: number;
  grossSubtotal: number;
  totalDiscount: number;
  total: number;
  receivedNum: number;
  change: number;
}

export function computePosCartTotals(
  cart: PosCartLine[],
  checkout: PosCheckoutState
): PosCartTotals {
  let unitsCount = 0;
  let grossSubtotal = 0;
  let catalogDiscounts = 0;
  let lineManualDiscounts = 0;

  for (const line of cart) {
    const baseUnit = Number(line.product.salePrice || 0);
    const effUnit = getPosUnitEffectivePrice(line.product);
    const qty = line.quantity;
    unitsCount += qty;
    grossSubtotal += baseUnit * qty;
    catalogDiscounts += (baseUnit - effUnit) * qty;
    lineManualDiscounts += Math.min(effUnit * qty, Math.max(0, line.itemDiscount));
  }

  const afterLine = Math.max(0, grossSubtotal - catalogDiscounts - lineManualDiscounts);
  const extraGlobal = Math.min(afterLine, Math.max(0, Number(checkout.globalDiscount || 0)));
  const totalDiscount =
    Math.round((catalogDiscounts + lineManualDiscounts + extraGlobal) * 100) / 100;
  const total = Math.round(Math.max(0, grossSubtotal - totalDiscount) * 100) / 100;

  const receivedNum =
    checkout.paymentMethod === 'efectivo'
      ? Math.max(0, Number(checkout.amountReceived || 0))
      : total;
  const change =
    checkout.paymentMethod === 'efectivo'
      ? Math.max(0, Math.round((receivedNum - total) * 100) / 100)
      : 0;

  return {
    unitsCount,
    grossSubtotal: Math.round(grossSubtotal * 100) / 100,
    totalDiscount,
    total,
    receivedNum,
    change,
  };
}
