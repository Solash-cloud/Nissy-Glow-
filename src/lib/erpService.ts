import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  EMPTY_PERMISSIONS,
  JOB_ROLE_DEFAULT_PERMISSIONS,
  mergeAdminPermissions,
} from '../initialCatalog';
import type {
  AdminPermissions,
  AdminProduct,
  CashMovementType,
  CashRegisterMovement,
  CashRegisterSession,
  CashierSalesSummary,
  DebtPayment,
  DebtRecord,
  DebtType,
  EmployeeAccount,
  EmployeeJobRole,
  IncomeCategory,
  IncomeRecord,
  InvoiceDoc,
  InvoiceItem,
  Order,
  PaymentMethodSummary,
  PhysicalStoreReportData,
  PosPaymentMethod,
  PosSale,
  PosSaleItem,
  Supplier,
} from '../types';
import {OperationType, db, handleFirestoreError} from './firebase';
import {
  emailToEmployeeDocId,
  exportFullCloudBackupJson,
  fetchAdminExpenses,
  fetchAdminOrders,
  fetchAdminProductsAndCategories,
} from './storeService';

function randomErpId(len = 8): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    try {
      return (val as {toDate: () => Date}).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function generateSequentialNumber(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `${prefix}-${y}${m}${d}-${rand}`.slice(0, 40);
}

// ==================== EMPLOYEES & RBAC ====================

export async function fetchEmployees(): Promise<EmployeeAccount[]> {
  try {
    const snap = await getDocs(collection(db, 'employees'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const jobRole = (data.jobRole as EmployeeJobRole) || 'cajero';
        return {
          id: d.id,
          name: String(data.name || ''),
          email: String(data.email || ''),
          phone: String(data.phone || ''),
          jobRole,
          permissions: mergeAdminPermissions(
            data.permissions as Partial<AdminPermissions>,
            JOB_ROLE_DEFAULT_PERMISSIONS[jobRole] || EMPTY_PERMISSIONS
          ),
          active: data.active !== false,
          notes: String(data.notes || ''),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'employees');
  }
}

export async function saveEmployee(input: {
  id?: string;
  name: string;
  email: string;
  phone: string;
  jobRole: EmployeeJobRole;
  permissions: AdminPermissions;
  active: boolean;
  notes?: string;
}): Promise<EmployeeAccount> {
  const email = input.email.trim().toLowerCase().slice(0, 160);
  const name = input.name.trim().slice(0, 120);
  if (name.length < 2) throw new Error('Ingresa el nombre completo del colaborador.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Ingresa un correo Google válido para el colaborador.');
  }

  const id = input.id || emailToEmployeeDocId(email);
  const existingRef = doc(db, 'employees', id);
  const cleanPermissions = mergeAdminPermissions(input.permissions, EMPTY_PERMISSIONS);
  const nowIso = new Date().toISOString();

  try {
    const existingSnap = await getDoc(existingRef);
    const createdAtField = existingSnap.exists() && existingSnap.data().createdAt
      ? existingSnap.data().createdAt
      : serverTimestamp();

    const payload = {
      id,
      name,
      email,
      phone: (input.phone || '').trim().slice(0, 40),
      jobRole: input.jobRole,
      permissions: cleanPermissions,
      active: Boolean(input.active),
      notes: (input.notes || '').trim().slice(0, 400),
      createdAt: createdAtField,
      updatedAt: serverTimestamp(),
    };
    await setDoc(existingRef, payload);

    return {
      ...payload,
      createdAt: existingSnap.exists() ? tsToIso(existingSnap.data().createdAt) : nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `employees/${id}`);
  }
}

export async function toggleEmployeeActive(empId: string, currentActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'employees', empId), {
      active: !currentActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `employees/${empId}`);
  }
}

export async function deleteEmployee(empId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', empId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `employees/${empId}`);
  }
}

// ==================== SUPPLIERS ====================

export async function fetchSuppliers(): Promise<Supplier[]> {
  try {
    const snap = await getDocs(collection(db, 'suppliers'));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          contactName: String(data.contactName || ''),
          phone: String(data.phone || ''),
          email: String(data.email || ''),
          rtn: String(data.rtn || ''),
          address: String(data.address || ''),
          category: String(data.category || ''),
          notes: String(data.notes || ''),
          active: data.active !== false,
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'suppliers');
  }
}

export async function saveSupplier(input: {
  id?: string;
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  rtn?: string;
  address?: string;
  category?: string;
  notes?: string;
  active?: boolean;
}): Promise<Supplier> {
  const name = input.name.trim().slice(0, 160);
  if (name.length < 2) throw new Error('Ingresa el nombre o razón social del proveedor.');
  const id = input.id || `sup-${randomErpId(8)}`;
  const ref = doc(db, 'suppliers', id);
  const nowIso = new Date().toISOString();

  try {
    const existing = input.id ? await getDoc(ref) : null;
    const createdAtField = existing?.exists() && existing.data().createdAt
      ? existing.data().createdAt
      : serverTimestamp();

    const record = {
      id,
      name,
      contactName: (input.contactName || '').trim().slice(0, 120),
      phone: (input.phone || '').trim().slice(0, 40),
      email: (input.email || '').trim().toLowerCase().slice(0, 160),
      rtn: (input.rtn || '').trim().slice(0, 40),
      address: (input.address || '').trim().slice(0, 300),
      category: (input.category || '').trim().slice(0, 100),
      notes: (input.notes || '').trim().slice(0, 500),
      active: input.active !== false,
      createdAt: createdAtField,
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, record);
    return {
      ...record,
      createdAt: existing?.exists() ? tsToIso(existing.data().createdAt) : nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `suppliers/${id}`);
  }
}

export async function deleteSupplier(supplierId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'suppliers', supplierId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `suppliers/${supplierId}`);
  }
}

// ==================== INCOMES ====================

export async function fetchIncomes(): Promise<IncomeRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'incomes'), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        description: String(data.description || ''),
        category: (data.category as IncomeCategory) || 'otros',
        amount: round2(Number(data.amount || 0)),
        paymentMethod: (data.paymentMethod as IncomeRecord['paymentMethod']) || 'efectivo',
        date: String(data.date || todayDateStr()),
        referenceCode: String(data.referenceCode || ''),
        sourceId: String(data.sourceId || ''),
        notes: String(data.notes || ''),
        actorEmail: String(data.actorEmail || ''),
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'incomes');
  }
}

export async function createIncome(input: {
  description: string;
  category: IncomeCategory;
  amount: number;
  paymentMethod: IncomeRecord['paymentMethod'];
  date: string;
  referenceCode?: string;
  notes?: string;
  actorEmail: string;
}): Promise<IncomeRecord> {
  const description = input.description.trim().slice(0, 240);
  const amount = round2(input.amount);
  if (description.length < 2) throw new Error('Ingresa una descripción para el ingreso.');
  if (amount <= 0) throw new Error('El monto del ingreso debe ser mayor a L 0.');

  const id = `inc-${randomErpId(8)}`;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    description,
    category: input.category || 'otros',
    amount,
    paymentMethod: String(input.paymentMethod || 'efectivo').slice(0, 40),
    date: (input.date || todayDateStr()).slice(0, 10),
    referenceCode: (input.referenceCode || '').trim().slice(0, 80),
    sourceId: '',
    notes: (input.notes || '').trim().slice(0, 500),
    actorEmail: (input.actorEmail || '').trim().slice(0, 160),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'incomes', id), payload);
    return {
      ...payload,
      paymentMethod: input.paymentMethod || 'efectivo',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `incomes/${id}`);
  }
}

export async function deleteIncome(incomeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'incomes', incomeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `incomes/${incomeId}`);
  }
}

// ==================== DEBTS & ABONOS ====================

export async function fetchDebtsAndPayments(): Promise<{
  debts: DebtRecord[];
  payments: DebtPayment[];
}> {
  try {
    const [debtSnap, paySnap] = await Promise.all([
      getDocs(collection(db, 'debts')),
      getDocs(query(collection(db, 'debt_payments'), orderBy('createdAt', 'desc'))),
    ]);
    const debts: DebtRecord[] = debtSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          tipo: (data.tipo as DebtType) || 'por_cobrar',
          partyName: String(data.partyName || ''),
          partyPhone: String(data.partyPhone || ''),
          partyId: String(data.partyId || ''),
          description: String(data.description || ''),
          totalAmount: round2(Number(data.totalAmount || 0)),
          paidAmount: round2(Number(data.paidAmount || 0)),
          balance: round2(Number(data.balance || 0)),
          dueDate: String(data.dueDate || ''),
          status: (data.status as DebtRecord['status']) || 'pendiente',
          referenceCode: String(data.referenceCode || ''),
          notes: String(data.notes || ''),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const payments: DebtPayment[] = paySnap.docs.map((p) => {
      const data = p.data();
      return {
        id: p.id,
        debtId: String(data.debtId || ''),
        amount: round2(Number(data.amount || 0)),
        paymentMethod: (data.paymentMethod as PosPaymentMethod) || 'efectivo',
        date: String(data.date || todayDateStr()),
        notes: String(data.notes || ''),
        actorEmail: String(data.actorEmail || ''),
        createdAt: tsToIso(data.createdAt),
      };
    });

    return {debts, payments};
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'debts');
  }
}

export async function createDebt(input: {
  tipo: DebtType;
  partyName: string;
  partyPhone?: string;
  partyId?: string;
  description: string;
  totalAmount: number;
  initialPaid?: number;
  dueDate?: string;
  referenceCode?: string;
  notes?: string;
}): Promise<DebtRecord> {
  const partyName = input.partyName.trim().slice(0, 160);
  const description = input.description.trim().slice(0, 300);
  const totalAmount = round2(input.totalAmount);
  const paidAmount = Math.min(totalAmount, Math.max(0, round2(input.initialPaid || 0)));
  if (partyName.length < 2) throw new Error('Ingresa el nombre del cliente o proveedor.');
  if (description.length < 2) throw new Error('Ingresa el concepto de la deuda.');
  if (totalAmount <= 0) throw new Error('El monto total debe ser mayor a L 0.');

  const balance = round2(Math.max(0, totalAmount - paidAmount));
  const status: DebtRecord['status'] =
    balance === 0 ? 'pagada' : paidAmount > 0 ? 'parcial' : 'pendiente';
  const id = `debt-${randomErpId(8)}`;
  const nowIso = new Date().toISOString();

  const payload = {
    id,
    tipo: input.tipo,
    partyName,
    partyPhone: (input.partyPhone || '').trim().slice(0, 40),
    partyId: (input.partyId || '').trim().slice(0, 128),
    description,
    totalAmount,
    paidAmount,
    balance,
    dueDate: (input.dueDate || '').trim().slice(0, 10),
    status,
    referenceCode: (input.referenceCode || '').trim().slice(0, 80),
    notes: (input.notes || '').trim().slice(0, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'debts', id), payload);
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `debts/${id}`);
  }
}

export async function registerDebtPaymentTransaction(params: {
  debtId: string;
  amount: number;
  paymentMethod: PosPaymentMethod;
  date: string;
  notes?: string;
  actorEmail: string;
  recordInFinanceLedger?: boolean;
}): Promise<void> {
  const payAmount = round2(params.amount);
  if (payAmount <= 0) throw new Error('El abono debe ser mayor a L 0.');
  const dateStr = (params.date || todayDateStr()).slice(0, 10);

  try {
    await runTransaction(db, async (tx) => {
      const debtRef = doc(db, 'debts', params.debtId);
      const debtSnap = await tx.get(debtRef);
      if (!debtSnap.exists()) throw new Error('Cuenta por cobrar/pagar no encontrada.');
      const d = debtSnap.data();
      const totalAmount = round2(Number(d.totalAmount || 0));
      const prevPaid = round2(Number(d.paidAmount || 0));
      const prevBalance = round2(Number(d.balance ?? Math.max(0, totalAmount - prevPaid)));
      if (prevBalance <= 0) throw new Error('Esta deuda ya está liquidada.');

      const appliedAmount = Math.min(prevBalance, payAmount);
      const nextPaid = round2(prevPaid + appliedAmount);
      const nextBalance = round2(Math.max(0, totalAmount - nextPaid));
      const nextStatus: DebtRecord['status'] =
        nextBalance <= 0 ? 'pagada' : 'parcial';

      const paymentId = `dpay-${randomErpId(8)}`;
      tx.update(debtRef, {
        paidAmount: nextPaid,
        balance: nextBalance,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'debt_payments', paymentId), {
        id: paymentId,
        debtId: params.debtId,
        amount: appliedAmount,
        paymentMethod: params.paymentMethod,
        date: dateStr,
        notes: (params.notes || '').trim().slice(0, 400),
        actorEmail: params.actorEmail.slice(0, 160),
        createdAt: serverTimestamp(),
      });

      if (params.recordInFinanceLedger !== false) {
        if (d.tipo === 'por_cobrar') {
          const incId = `inc-ab-${paymentId}`;
          tx.set(doc(db, 'incomes', incId), {
            id: incId,
            description: `Abono cobrado: ${String(d.partyName || '')} (${String(d.description || '')})`.slice(0, 240),
            category: 'abono_deuda',
            amount: appliedAmount,
            paymentMethod: params.paymentMethod,
            date: dateStr,
            referenceCode: String(d.referenceCode || paymentId).slice(0, 80),
            sourceId: params.debtId,
            notes: (params.notes || 'Abono registrado desde Deudas y Abonos').slice(0, 500),
            actorEmail: params.actorEmail.slice(0, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const expId = `exp-ab-${paymentId}`;
          tx.set(doc(db, 'expenses', expId), {
            id: expId,
            description: `Abono pagado a proveedor: ${String(d.partyName || '')}`.slice(0, 240),
            category: 'proveedores',
            amount: appliedAmount,
            date: dateStr,
            notes: (params.notes || String(d.description || '')).slice(0, 500),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('liquidada') || err.message.includes('no encontrada'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `debts/${params.debtId}`);
  }
}

export async function deleteDebt(debtId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'debts', debtId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `debts/${debtId}`);
  }
}

// ==================== CASH REGISTER ====================

function mapCashSession(id: string, d: Record<string, unknown>): CashRegisterSession {
  return {
    id,
    registerName: String(d.registerName || 'Caja Principal'),
    cashierEmail: String(d.cashierEmail || ''),
    cashierName: String(d.cashierName || ''),
    openingFloat: round2(Number(d.openingFloat || 0)),
    expectedCash: round2(Number(d.expectedCash || 0)),
    countedCash: round2(Number(d.countedCash || 0)),
    difference: round2(Number(d.difference || 0)),
    totalCashSales: round2(Number(d.totalCashSales || 0)),
    totalCardSales: round2(Number(d.totalCardSales || 0)),
    totalTransferSales: round2(Number(d.totalTransferSales || 0)),
    totalOtherSales: round2(Number(d.totalOtherSales || 0)),
    totalInflows: round2(Number(d.totalInflows || 0)),
    totalWithdrawals: round2(Number(d.totalWithdrawals || 0)),
    totalRegisterExpenses: round2(Number(d.totalRegisterExpenses || 0)),
    salesCount: Number(d.salesCount || 0),
    status: (d.status as CashRegisterSession['status']) || 'abierta',
    openingNotes: String(d.openingNotes || ''),
    closingNotes: String(d.closingNotes || ''),
    openedAt: String(d.openedAt || tsToIso(d.createdAt)),
    closedAt: String(d.closedAt || ''),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function fetchCashRegisterData(): Promise<{
  sessions: CashRegisterSession[];
  movements: CashRegisterMovement[];
}> {
  try {
    const [sesSnap, movSnap] = await Promise.all([
      getDocs(collection(db, 'cash_sessions')),
      getDocs(query(collection(db, 'cash_movements'), orderBy('createdAt', 'desc'))),
    ]);
    const sessions = sesSnap.docs
      .map((s) => mapCashSession(s.id, s.data()))
      .sort((a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime());

    const movements: CashRegisterMovement[] = movSnap.docs.map((m) => {
      const d = m.data();
      return {
        id: m.id,
        sessionId: String(d.sessionId || ''),
        type: (d.type as CashMovementType) || 'entrada',
        amount: round2(Number(d.amount || 0)),
        reason: String(d.reason || ''),
        actorEmail: String(d.actorEmail || ''),
        actorName: String(d.actorName || ''),
        createdAt: tsToIso(d.createdAt),
      };
    });
    return {sessions, movements};
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'cash_sessions');
  }
}

export async function openCashRegisterSession(params: {
  registerName: string;
  cashierEmail: string;
  cashierName: string;
  openingFloat: number;
  openingNotes?: string;
}): Promise<CashRegisterSession> {
  const openingFloat = Math.max(0, round2(params.openingFloat));
  const registerName = (params.registerName || 'Caja Principal').trim().slice(0, 80);
  const existingOpen = await getDocs(
    query(collection(db, 'cash_sessions'), where('status', '==', 'abierta'))
  );
  if (!existingOpen.empty) {
    throw new Error('Ya existe una caja abierta. Realiza el cierre de caja antes de abrir un nuevo turno.');
  }

  const id = `caja-${randomErpId(8)}`;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    registerName,
    cashierEmail: params.cashierEmail.trim().toLowerCase().slice(0, 160),
    cashierName: params.cashierName.trim().slice(0, 120),
    openingFloat,
    expectedCash: openingFloat,
    countedCash: 0,
    difference: 0,
    totalCashSales: 0,
    totalCardSales: 0,
    totalTransferSales: 0,
    totalOtherSales: 0,
    totalInflows: 0,
    totalWithdrawals: 0,
    totalRegisterExpenses: 0,
    salesCount: 0,
    status: 'abierta' as const,
    openingNotes: (params.openingNotes || '').trim().slice(0, 400),
    closingNotes: '',
    openedAt: nowIso,
    closedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'cash_sessions', id), payload);
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `cash_sessions/${id}`);
  }
}

export async function addCashRegisterMovement(params: {
  sessionId: string;
  type: CashMovementType;
  amount: number;
  reason: string;
  actorEmail: string;
  actorName: string;
}): Promise<void> {
  const amount = round2(params.amount);
  const reason = params.reason.trim().slice(0, 300);
  if (amount <= 0) throw new Error('El monto debe ser mayor a L 0.');
  if (reason.length < 2) throw new Error('Ingresa el motivo del movimiento de caja.');

  try {
    await runTransaction(db, async (tx) => {
      const sesRef = doc(db, 'cash_sessions', params.sessionId);
      const sesSnap = await tx.get(sesRef);
      if (!sesSnap.exists()) throw new Error('Sesión de caja no encontrada.');
      const sd = sesSnap.data();
      if (sd.status !== 'abierta') throw new Error('La caja ya está cerrada.');

      const prevInflows = round2(Number(sd.totalInflows || 0));
      const prevWithdrawals = round2(Number(sd.totalWithdrawals || 0));
      const prevRegExpenses = round2(Number(sd.totalRegisterExpenses || 0));
      const prevExpected = round2(Number(sd.expectedCash || 0));

      const nextInflows = params.type === 'entrada' ? round2(prevInflows + amount) : prevInflows;
      const nextWithdrawals = params.type === 'retiro' ? round2(prevWithdrawals + amount) : prevWithdrawals;
      const nextRegExpenses = params.type === 'gasto_caja' ? round2(prevRegExpenses + amount) : prevRegExpenses;
      const delta = params.type === 'entrada' ? amount : -amount;
      const nextExpected = round2(prevExpected + delta);

      const movId = `cmov-${randomErpId(8)}`;
      tx.set(doc(db, 'cash_movements', movId), {
        id: movId,
        sessionId: params.sessionId,
        type: params.type,
        amount,
        reason,
        actorEmail: params.actorEmail.slice(0, 160),
        actorName: params.actorName.slice(0, 120),
        createdAt: serverTimestamp(),
      });

      tx.update(sesRef, {
        totalInflows: nextInflows,
        totalWithdrawals: nextWithdrawals,
        totalRegisterExpenses: nextRegExpenses,
        expectedCash: nextExpected,
        updatedAt: serverTimestamp(),
      });

      if (params.type === 'gasto_caja') {
        const expId = `exp-caja-${movId}`;
        tx.set(doc(db, 'expenses', expId), {
          id: expId,
          description: `Gasto de caja: ${reason}`.slice(0, 240),
          category: 'caja',
          amount,
          date: todayDateStr(),
          notes: `Registrado en ${String(sd.registerName || 'Caja')} por ${params.actorName}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('cerrada') || err.message.includes('no encontrada'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `cash_sessions/${params.sessionId}`);
  }
}

export async function closeCashRegisterSession(params: {
  sessionId: string;
  countedCash: number;
  closingNotes?: string;
}): Promise<CashRegisterSession> {
  const countedCash = Math.max(0, round2(params.countedCash));
  const nowIso = new Date().toISOString();

  try {
    return await runTransaction(db, async (tx) => {
      const sesRef = doc(db, 'cash_sessions', params.sessionId);
      const sesSnap = await tx.get(sesRef);
      if (!sesSnap.exists()) throw new Error('Sesión de caja no encontrada.');
      const sd = sesSnap.data();
      if (sd.status !== 'abierta') throw new Error('Esta sesión de caja ya fue cerrada.');

      const expectedCash = round2(Number(sd.expectedCash || 0));
      const difference = round2(countedCash - expectedCash);

      tx.update(sesRef, {
        countedCash,
        difference,
        status: 'cerrada',
        closingNotes: (params.closingNotes || '').trim().slice(0, 400),
        closedAt: nowIso,
        updatedAt: serverTimestamp(),
      });

      const mapped = mapCashSession(sesSnap.id, sd);
      return {
        ...mapped,
        countedCash,
        difference,
        status: 'cerrada',
        closingNotes: (params.closingNotes || '').trim().slice(0, 400),
        closedAt: nowIso,
        updatedAt: nowIso,
      };
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('cerrada') || err.message.includes('no encontrada'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `cash_sessions/${params.sessionId}`);
  }
}

// ==================== POS SALES & ATOMIC STOCK ====================

function mapPosSale(id: string, d: Record<string, unknown>): PosSale {
  return {
    id,
    ticketNumber: String(d.ticketNumber || ''),
    invoiceId: String(d.invoiceId || ''),
    invoiceNumber: String(d.invoiceNumber || ''),
    sessionId: String(d.sessionId || ''),
    cashierEmail: String(d.cashierEmail || ''),
    cashierName: String(d.cashierName || ''),
    customerName: String(d.customerName || 'Consumidor Final'),
    customerPhone: String(d.customerPhone || ''),
    customerRtn: String(d.customerRtn || ''),
    items: Array.isArray(d.items) ? (d.items as PosSaleItem[]) : [],
    subtotal: round2(Number(d.subtotal || 0)),
    discountTotal: round2(Number(d.discountTotal || 0)),
    total: round2(Number(d.total || 0)),
    paymentMethod: (d.paymentMethod as PosPaymentMethod) || 'efectivo',
    amountReceived: round2(Number(d.amountReceived || 0)),
    changeGiven: round2(Number(d.changeGiven || 0)),
    status: (d.status as PosSale['status']) || 'completada',
    stockDeducted: Boolean(d.stockDeducted),
    stockRestored: Boolean(d.stockRestored),
    notes: String(d.notes || ''),
    returnReason: String(d.returnReason || ''),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function fetchPosSales(): Promise<PosSale[]> {
  try {
    const snap = await getDocs(query(collection(db, 'pos_sales'), orderBy('createdAt', 'desc')));
    return snap.docs.map((s) => mapPosSale(s.id, s.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'pos_sales');
  }
}

export async function createPosSaleTransaction(params: {
  sessionId: string;
  cashierEmail: string;
  cashierName: string;
  customerName?: string;
  customerPhone?: string;
  customerRtn?: string;
  items: {
    productId: string;
    quantity: number;
    itemDiscount?: number;
  }[];
  globalDiscount?: number;
  paymentMethod: PosPaymentMethod;
  amountReceived: number;
  notes?: string;
  invoicePrefix?: string;
  productsSnapshot: AdminProduct[];
}): Promise<{sale: PosSale; invoice: InvoiceDoc}> {
  if (!params.sessionId) {
    throw new Error('Debes abrir una caja registradora antes de cobrar en el punto de venta.');
  }
  if (!params.items || params.items.length === 0) {
    throw new Error('Agrega al menos un producto al ticket de venta.');
  }

  const saleId = `pos-${randomErpId(8)}`;
  const invoiceId = `fac-${randomErpId(8)}`;
  const ticketNumber = generateSequentialNumber('POS');
  const invoicePrefix = (params.invoicePrefix || 'FAC').trim().toUpperCase() || 'FAC';
  const invoiceNumber = generateSequentialNumber(invoicePrefix);
  const nowIso = new Date().toISOString();
  const dateStr = nowIso.slice(0, 10);

  try {
    return await runTransaction(db, async (tx) => {
      const sesRef = doc(db, 'cash_sessions', params.sessionId);
      const sesSnap = await tx.get(sesRef);
      if (!sesSnap.exists() || sesSnap.data().status !== 'abierta') {
        throw new Error('La sesión de caja no está abierta. Abre caja para completar la venta.');
      }
      const sd = sesSnap.data();

      // Firestore transactions require all reads before writes
      const productReads: {
        req: {productId: string; quantity: number; itemDiscount?: number};
        snap: Awaited<ReturnType<typeof tx.get>>;
      }[] = [];
      for (const reqItem of params.items) {
        const pRef = doc(db, 'products', reqItem.productId);
        const pSnap = await tx.get(pRef);
        productReads.push({req: reqItem, snap: pSnap});
      }

      const saleItems: PosSaleItem[] = [];
      const invoiceItems: InvoiceItem[] = [];
      let subtotal = 0;
      let itemsDiscountSum = 0;

      const stockWrites: {
        productId: string;
        name: string;
        sku: string;
        prevStock: number;
        nextStock: number;
        nextStatus: string;
        qty: number;
      }[] = [];

      for (const {req, snap} of productReads) {
        if (!snap.exists()) {
          throw new Error('Uno de los productos seleccionados ya no existe en el catálogo.');
        }
        const pd = snap.data() as Record<string, unknown>;
        const prodMeta = params.productsSnapshot.find((p) => p.id === req.productId);
        const qty = Math.max(1, Math.floor(Number(req.quantity || 1)));
        const prevStock = Number(pd.stock || 0);
        if (prevStock < qty) {
          throw new Error(
            `Existencias insuficientes para "${String(pd.name || '')}" (disponible: ${prevStock}).`
          );
        }

        const unitPrice = round2(Number(pd.salePrice || 0));
        const baseDiscountPct = Number(pd.discountPercent || 0);
        const promoUnitDiscount = baseDiscountPct > 0 ? round2((unitPrice * baseDiscountPct) / 100) : 0;
        const effectiveUnit = Math.max(0, round2(unitPrice - promoUnitDiscount));
        const rawLine = round2(effectiveUnit * qty);
        const extraDiscount = Math.min(rawLine, Math.max(0, round2(req.itemDiscount || 0)));
        const lineTotal = round2(rawLine - extraDiscount);

        subtotal = round2(subtotal + round2(unitPrice * qty));
        itemsDiscountSum = round2(itemsDiscountSum + round2(promoUnitDiscount * qty) + extraDiscount);

        const nextStock = Math.max(0, prevStock - qty);
        let nextStatus = String(pd.status || 'disponible');
        if (nextStock === 0 && nextStatus === 'disponible') nextStatus = 'agotado';

        const sku = String(pd.sku || '');
        const name = String(pd.name || '');

        saleItems.push({
          productId: req.productId,
          sku,
          barcode: String(pd.barcode || ''),
          name,
          unitPrice,
          costPrice: round2(prodMeta?.costPrice ?? 0),
          quantity: qty,
          itemDiscount: round2(promoUnitDiscount * qty + extraDiscount),
          lineTotal,
        });

        invoiceItems.push({
          productId: req.productId,
          sku,
          name,
          quantity: qty,
          unitPrice,
          discount: round2(promoUnitDiscount * qty + extraDiscount),
          lineTotal,
        });

        stockWrites.push({
          productId: req.productId,
          name,
          sku,
          prevStock,
          nextStock,
          nextStatus,
          qty,
        });
      }

      const preGlobalTotal = Math.max(0, round2(subtotal - itemsDiscountSum));
      const globalDiscount = Math.min(preGlobalTotal, Math.max(0, round2(params.globalDiscount || 0)));
      const discountTotal = round2(itemsDiscountSum + globalDiscount);
      const total = round2(Math.max(0, subtotal - discountTotal));

      const amountReceived =
        params.paymentMethod === 'efectivo'
          ? round2(Math.max(0, params.amountReceived || total))
          : total;
      if (params.paymentMethod === 'efectivo' && amountReceived < total) {
        throw new Error('El efectivo recibido no puede ser menor al total a cobrar.');
      }
      const changeGiven =
        params.paymentMethod === 'efectivo' ? round2(Math.max(0, amountReceived - total)) : 0;

      // Apply stock updates & unified inventory movements
      for (const sw of stockWrites) {
        tx.update(doc(db, 'products', sw.productId), {
          stock: sw.nextStock,
          status: sw.nextStatus,
          updatedAt: serverTimestamp(),
        });
        const movId = `mov-${randomErpId(8)}`;
        tx.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: sw.productId,
          productName: sw.name,
          sku: sw.sku,
          type: 'venta',
          channel: 'pos',
          saleId,
          quantityDelta: -sw.qty,
          previousStock: sw.prevStock,
          newStock: sw.nextStock,
          reason: `Venta tienda física (${ticketNumber})`,
          actorEmail: params.cashierEmail.slice(0, 160),
          createdAt: serverTimestamp(),
        });
      }

      const customerName = (params.customerName || 'Consumidor Final').trim().slice(0, 120) || 'Consumidor Final';
      const customerPhone = (params.customerPhone || '').trim().slice(0, 40);
      const customerRtn = (params.customerRtn || '').trim().slice(0, 40);

      const salePayload = {
        id: saleId,
        ticketNumber,
        invoiceId,
        invoiceNumber,
        sessionId: params.sessionId,
        cashierEmail: params.cashierEmail.trim().toLowerCase().slice(0, 160),
        cashierName: params.cashierName.trim().slice(0, 120),
        customerName,
        customerPhone,
        customerRtn,
        items: saleItems,
        subtotal,
        discountTotal,
        total,
        paymentMethod: params.paymentMethod,
        amountReceived,
        changeGiven,
        status: 'completada' as const,
        stockDeducted: true,
        stockRestored: false,
        notes: (params.notes || '').trim().slice(0, 500),
        returnReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(doc(db, 'pos_sales', saleId), salePayload);

      const invoicePayload = {
        id: invoiceId,
        invoiceNumber,
        source: 'pos' as const,
        sourceId: saleId,
        sourceRef: ticketNumber,
        customerName,
        customerEmail: '',
        customerPhone,
        customerRtn,
        customerAddress: 'Tienda física Nissy Glow',
        items: invoiceItems,
        subtotal,
        discountTotal,
        shippingCost: 0,
        taxAmount: 0,
        total,
        paymentMethod: params.paymentMethod,
        cashierOrActor: params.cashierName.trim().slice(0, 120),
        notes: (params.notes || '').trim().slice(0, 500),
        status: 'emitida' as const,
        voidReason: '',
        issuedAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(doc(db, 'invoices', invoiceId), invoicePayload);

      const incId = `inc-pos-${saleId}`;
      tx.set(doc(db, 'incomes', incId), {
        id: incId,
        description: `Venta POS ${ticketNumber} (${customerName})`.slice(0, 240),
        category: 'venta_pos',
        amount: Math.max(0.01, total),
        paymentMethod: params.paymentMethod,
        date: dateStr,
        referenceCode: ticketNumber,
        sourceId: saleId,
        notes: `Factura ${invoiceNumber} · Cajero: ${params.cashierName}`.slice(0, 500),
        actorEmail: params.cashierEmail.slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const prevCash = round2(Number(sd.totalCashSales || 0));
      const prevCard = round2(Number(sd.totalCardSales || 0));
      const prevTransfer = round2(Number(sd.totalTransferSales || 0));
      const prevOther = round2(Number(sd.totalOtherSales || 0));
      const prevExpected = round2(Number(sd.expectedCash || 0));
      const prevSalesCount = Number(sd.salesCount || 0);

      tx.update(sesRef, {
        totalCashSales: params.paymentMethod === 'efectivo' ? round2(prevCash + total) : prevCash,
        totalCardSales: params.paymentMethod === 'tarjeta' ? round2(prevCard + total) : prevCard,
        totalTransferSales: params.paymentMethod === 'transferencia' ? round2(prevTransfer + total) : prevTransfer,
        totalOtherSales: params.paymentMethod === 'otro' ? round2(prevOther + total) : prevOther,
        expectedCash: params.paymentMethod === 'efectivo' ? round2(prevExpected + total) : prevExpected,
        salesCount: prevSalesCount + 1,
        updatedAt: serverTimestamp(),
      });

      return {
        sale: {
          ...salePayload,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        invoice: {
          ...invoicePayload,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      };
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('insuficientes') ||
        err.message.includes('abierta') ||
        err.message.includes('efectivo recibido') ||
        err.message.includes('catálogo'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `pos_sales/${saleId}`);
  }
}

export async function processPosSaleReturnOrCancel(params: {
  saleId: string;
  targetStatus: 'devuelta' | 'cancelada';
  reason: string;
  actorEmail: string;
  actorName: string;
}): Promise<void> {
  const reason = params.reason.trim().slice(0, 300) || 'Devolución en punto de venta';

  try {
    await runTransaction(db, async (tx) => {
      const saleRef = doc(db, 'pos_sales', params.saleId);
      const saleSnap = await tx.get(saleRef);
      if (!saleSnap.exists()) throw new Error('Venta no encontrada.');
      const sd = saleSnap.data();
      if (sd.status !== 'completada') {
        throw new Error('Esta venta ya fue devuelta o cancelada anteriormente.');
      }
      if (sd.stockRestored) {
        throw new Error('El inventario de esta venta ya fue restaurado.');
      }

      const items = Array.isArray(sd.items) ? (sd.items as PosSaleItem[]) : [];
      const prodSnapshots: {item: PosSaleItem; snap: Awaited<ReturnType<typeof tx.get>>}[] = [];
      for (const item of items) {
        const pSnap = await tx.get(doc(db, 'products', item.productId));
        prodSnapshots.push({item, snap: pSnap});
      }

      let sesSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      const sesId = String(sd.sessionId || '');
      if (sesId) {
        sesSnap = await tx.get(doc(db, 'cash_sessions', sesId));
      }

      const invoiceId = String(sd.invoiceId || '');
      let invSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      if (invoiceId) {
        invSnap = await tx.get(doc(db, 'invoices', invoiceId));
      }

      // Restore central inventory
      for (const {item, snap} of prodSnapshots) {
        if (!snap.exists()) continue;
        const pd = snap.data() as Record<string, unknown>;
        const prevStock = Number(pd.stock || 0);
        const nextStock = prevStock + item.quantity;
        let nextStatus = String(pd.status || 'disponible');
        if (nextStock > 0 && nextStatus === 'agotado') nextStatus = 'disponible';

        tx.update(doc(db, 'products', item.productId), {
          stock: nextStock,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        const movId = `mov-${randomErpId(8)}`;
        tx.set(doc(db, 'inventory_movements', movId), {
          id: movId,
          productId: item.productId,
          productName: item.name,
          sku: item.sku,
          type: 'devolucion',
          channel: 'pos',
          saleId: params.saleId,
          quantityDelta: item.quantity,
          previousStock: prevStock,
          newStock: nextStock,
          reason: `${params.targetStatus === 'cancelada' ? 'Cancelación' : 'Devolución'} POS (${String(sd.ticketNumber || '')}): ${reason}`.slice(0, 300),
          actorEmail: params.actorEmail.slice(0, 160),
          createdAt: serverTimestamp(),
        });
      }

      tx.update(saleRef, {
        status: params.targetStatus,
        stockRestored: true,
        returnReason: reason,
        updatedAt: serverTimestamp(),
      });

      const invData =
        invSnap && invSnap.exists() ? (invSnap.data() as Record<string, unknown>) : null;
      if (invData && invData.status === 'emitida') {
        tx.update(doc(db, 'invoices', invoiceId), {
          status: 'anulada',
          voidReason: reason,
          updatedAt: serverTimestamp(),
        });
      }

      // Record cash outflow if original sale was cash and its session is still open
      const saleTotal = round2(Number(sd.total || 0));
      const sesData =
        sesSnap && sesSnap.exists() ? (sesSnap.data() as Record<string, unknown>) : null;
      if (
        sd.paymentMethod === 'efectivo' &&
        saleTotal > 0 &&
        sesData &&
        sesData.status === 'abierta'
      ) {
        const prevExpected = round2(Number(sesData.expectedCash || 0));
        const prevWithdrawals = round2(Number(sesData.totalWithdrawals || 0));
        const cmovId = `cmov-${randomErpId(8)}`;
        tx.set(doc(db, 'cash_movements', cmovId), {
          id: cmovId,
          sessionId: sesId,
          type: 'retiro',
          amount: saleTotal,
          reason: `Reembolso por ${params.targetStatus} (${String(sd.ticketNumber || '')})`.slice(0, 300),
          actorEmail: params.actorEmail.slice(0, 160),
          actorName: params.actorName.slice(0, 120),
          createdAt: serverTimestamp(),
        });
        tx.update(doc(db, 'cash_sessions', sesId), {
          expectedCash: round2(prevExpected - saleTotal),
          totalWithdrawals: round2(prevWithdrawals + saleTotal),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('devuelta') || err.message.includes('no encontrada'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `pos_sales/${params.saleId}`);
  }
}

// ==================== INVOICES ====================

function mapInvoice(id: string, d: Record<string, unknown>): InvoiceDoc {
  return {
    id,
    invoiceNumber: String(d.invoiceNumber || ''),
    source: (d.source as InvoiceDoc['source']) || 'manual',
    sourceId: String(d.sourceId || ''),
    sourceRef: String(d.sourceRef || ''),
    customerName: String(d.customerName || ''),
    customerEmail: String(d.customerEmail || ''),
    customerPhone: String(d.customerPhone || ''),
    customerRtn: String(d.customerRtn || ''),
    customerAddress: String(d.customerAddress || ''),
    items: Array.isArray(d.items) ? (d.items as InvoiceItem[]) : [],
    subtotal: round2(Number(d.subtotal || 0)),
    discountTotal: round2(Number(d.discountTotal || 0)),
    shippingCost: round2(Number(d.shippingCost || 0)),
    taxAmount: round2(Number(d.taxAmount || 0)),
    total: round2(Number(d.total || 0)),
    paymentMethod: String(d.paymentMethod || ''),
    cashierOrActor: String(d.cashierOrActor || ''),
    notes: String(d.notes || ''),
    status: (d.status as InvoiceDoc['status']) || 'emitida',
    voidReason: String(d.voidReason || ''),
    issuedAt: String(d.issuedAt || tsToIso(d.createdAt)),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function fetchInvoices(): Promise<InvoiceDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'invoices'), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => mapInvoice(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invoices');
  }
}

export async function createInvoiceFromOrder(params: {
  order: Order;
  actorName: string;
  customerRtn?: string;
  invoicePrefix?: string;
}): Promise<InvoiceDoc> {
  const {order} = params;
  const existing = await getDocs(
    query(collection(db, 'invoices'), where('sourceId', '==', order.id))
  );
  const activeInv = existing.docs.find((d) => d.data().status === 'emitida');
  if (activeInv) {
    return mapInvoice(activeInv.id, activeInv.data());
  }

  const id = `fac-ord-${randomErpId(6)}`;
  const prefix = (params.invoicePrefix || 'FAC').trim().toUpperCase() || 'FAC';
  const invoiceNumber = generateSequentialNumber(prefix);
  const nowIso = new Date().toISOString();

  const items: InvoiceItem[] = order.items.map((it) => ({
    productId: it.productId,
    sku: it.sku,
    name: it.name,
    quantity: it.quantity,
    unitPrice: round2(it.unitPrice),
    discount: round2(it.unitPrice * it.quantity - it.lineTotal),
    lineTotal: round2(it.lineTotal),
  }));

  const discountTotal = round2(
    order.discountTotal + order.quantityDiscountTotal + order.couponDiscountTotal
  );

  const payload = {
    id,
    invoiceNumber,
    source: 'online' as const,
    sourceId: order.id,
    sourceRef: order.referenceCode,
    customerName: order.customerName.slice(0, 120),
    customerEmail: order.customerEmail.slice(0, 160),
    customerPhone: order.customerPhone.slice(0, 40),
    customerRtn: (params.customerRtn || '').trim().slice(0, 40),
    customerAddress: (order.deliveryAddress || order.deliveryZoneName || '').slice(0, 300),
    items,
    subtotal: round2(order.subtotal),
    discountTotal,
    shippingCost: round2(order.shippingCost),
    taxAmount: 0,
    total: round2(order.total),
    paymentMethod: (order.paymentMethodName || 'Online').slice(0, 80),
    cashierOrActor: params.actorName.slice(0, 120),
    notes: (order.notes || '').slice(0, 500),
    status: 'emitida' as const,
    voidReason: '',
    issuedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'invoices', id), payload);
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invoices/${id}`);
  }
}

export async function createManualInvoice(input: {
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerRtn?: string;
  customerAddress?: string;
  items: InvoiceItem[];
  discountTotal?: number;
  shippingCost?: number;
  paymentMethod: string;
  cashierOrActor: string;
  notes?: string;
  invoicePrefix?: string;
}): Promise<InvoiceDoc> {
  const customerName = input.customerName.trim().slice(0, 120);
  if (customerName.length < 2) throw new Error('Ingresa el nombre del cliente.');
  if (!input.items || input.items.length === 0) {
    throw new Error('Agrega al menos un producto o concepto a la factura.');
  }

  const subtotal = round2(input.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0));
  const itemDiscounts = round2(input.items.reduce((s, it) => s + it.discount, 0));
  const discountTotal = round2(itemDiscounts + Math.max(0, input.discountTotal || 0));
  const shippingCost = round2(Math.max(0, input.shippingCost || 0));
  const total = round2(Math.max(0, subtotal - discountTotal + shippingCost));

  const id = `fac-man-${randomErpId(7)}`;
  const prefix = (input.invoicePrefix || 'FAC').trim().toUpperCase() || 'FAC';
  const invoiceNumber = generateSequentialNumber(prefix);
  const nowIso = new Date().toISOString();

  const payload = {
    id,
    invoiceNumber,
    source: 'manual' as const,
    sourceId: '',
    sourceRef: invoiceNumber,
    customerName,
    customerEmail: (input.customerEmail || '').trim().slice(0, 160),
    customerPhone: (input.customerPhone || '').trim().slice(0, 40),
    customerRtn: (input.customerRtn || '').trim().slice(0, 40),
    customerAddress: (input.customerAddress || '').trim().slice(0, 300),
    items: input.items.slice(0, 80),
    subtotal,
    discountTotal,
    shippingCost,
    taxAmount: 0,
    total,
    paymentMethod: (input.paymentMethod || 'Efectivo').slice(0, 80),
    cashierOrActor: input.cashierOrActor.slice(0, 120),
    notes: (input.notes || '').trim().slice(0, 500),
    status: 'emitida' as const,
    voidReason: '',
    issuedAt: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'invoices', id), payload);
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `invoices/${id}`);
  }
}

export async function voidInvoice(invoiceId: string, reason: string): Promise<void> {
  const cleanReason = reason.trim().slice(0, 300) || 'Anulada por administración';
  try {
    await updateDoc(doc(db, 'invoices', invoiceId), {
      status: 'anulada',
      voidReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoiceId}`);
  }
}

// ==================== ENTERPRISE & PHYSICAL STORE REPORTS ====================

function getIsoWeekKey(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return dateStr.slice(0, 7);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

export async function computeEnterpriseReports(
  fromStr: string,
  toStr: string
): Promise<PhysicalStoreReportData> {
  const [{products}, orders, expenses, posSales, incomes, cashData] = await Promise.all([
    fetchAdminProductsAndCategories(),
    fetchAdminOrders(),
    fetchAdminExpenses(),
    fetchPosSales().catch(() => [] as PosSale[]),
    fetchIncomes().catch(() => [] as IncomeRecord[]),
    fetchCashRegisterData().catch(() => ({sessions: [] as CashRegisterSession[], movements: []})),
  ]);

  const fromTime = new Date(`${fromStr || '2020-01-01'}T00:00:00.000Z`).getTime();
  const toTime = new Date(`${toStr || '2099-12-31'}T23:59:59.999Z`).getTime();
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= fromTime && t <= toTime;
  };
  const dateInRange = (dStr: string) => {
    const t = new Date(`${dStr}T12:00:00.000Z`).getTime();
    return t >= fromTime && t <= toTime;
  };

  const posInRange = posSales.filter((s) => inRange(s.createdAt));
  const completedPos = posInRange.filter((s) => s.status === 'completada');
  const returnedPos = posInRange.filter((s) => s.status !== 'completada');

  const onlineInRange = orders.filter(
    (o) =>
      inRange(o.createdAt) &&
      o.status !== 'cancelado' &&
      (o.paymentVerified || o.status === 'pago_confirmado' || o.status === 'entregado')
  );

  const expensesInRange = expenses.filter((e) => dateInRange(e.date));
  const otherIncomesInRange = incomes.filter(
    (i) => dateInRange(i.date) && i.category !== 'venta_pos' && i.category !== 'venta_online'
  );
  const closedSessions = cashData.sessions.filter(
    (s) => s.status === 'cerrada' && inRange(s.closedAt || s.openedAt)
  );

  let posRevenue = 0;
  let posCostOfGoods = 0;
  const dayMap = new Map<string, {posTotal: number; onlineTotal: number; posCount: number}>();
  const weekMap = new Map<string, {posTotal: number; posCount: number}>();
  const monthMap = new Map<string, {posTotal: number; onlineTotal: number; posCost: number; profit: number}>();
  const cashierMap = new Map<string, CashierSalesSummary>();
  const pmMap = new Map<PosPaymentMethod, PaymentMethodSummary>([
    ['efectivo', {method: 'efectivo', label: 'Efectivo', count: 0, total: 0}],
    ['tarjeta', {method: 'tarjeta', label: 'Tarjeta', count: 0, total: 0}],
    ['transferencia', {method: 'transferencia', label: 'Transferencia', count: 0, total: 0}],
    ['otro', {method: 'otro', label: 'Otros', count: 0, total: 0}],
  ]);
  const topProdMap = new Map<string, {productId: string; name: string; sku: string; unitsSold: number; revenue: number}>();

  for (const s of completedPos) {
    posRevenue += s.total;
    let saleCost = 0;
    for (const item of s.items) {
      const prod = products.find((p) => p.id === item.productId);
      const unitCost = item.costPrice ?? prod?.costPrice ?? 0;
      saleCost += unitCost * item.quantity;

      const ps = topProdMap.get(item.productId) || {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        unitsSold: 0,
        revenue: 0,
      };
      ps.unitsSold += item.quantity;
      ps.revenue += item.lineTotal;
      topProdMap.set(item.productId, ps);
    }
    posCostOfGoods += saleCost;

    const dKey = s.createdAt.slice(0, 10);
    const dEntry = dayMap.get(dKey) || {posTotal: 0, onlineTotal: 0, posCount: 0};
    dEntry.posTotal += s.total;
    dEntry.posCount += 1;
    dayMap.set(dKey, dEntry);

    const wKey = getIsoWeekKey(dKey);
    const wEntry = weekMap.get(wKey) || {posTotal: 0, posCount: 0};
    wEntry.posTotal += s.total;
    wEntry.posCount += 1;
    weekMap.set(wKey, wEntry);

    const mKey = s.createdAt.slice(0, 7);
    const mEntry = monthMap.get(mKey) || {posTotal: 0, onlineTotal: 0, posCost: 0, profit: 0};
    mEntry.posTotal += s.total;
    mEntry.posCost += saleCost;
    mEntry.profit += s.total - saleCost;
    monthMap.set(mKey, mEntry);

    const cKey = s.cashierEmail || s.cashierName || 'cajero';
    const cEntry = cashierMap.get(cKey) || {
      cashierEmail: s.cashierEmail,
      cashierName: s.cashierName || s.cashierEmail,
      salesCount: 0,
      totalSales: 0,
      averageTicket: 0,
      returnedCount: 0,
    };
    cEntry.salesCount += 1;
    cEntry.totalSales = round2(cEntry.totalSales + s.total);
    cEntry.averageTicket = round2(cEntry.totalSales / cEntry.salesCount);
    cashierMap.set(cKey, cEntry);

    const pmEntry = pmMap.get(s.paymentMethod) || pmMap.get('otro')!;
    pmEntry.count += 1;
    pmEntry.total = round2(pmEntry.total + s.total);
  }

  for (const r of returnedPos) {
    const cKey = r.cashierEmail || r.cashierName || 'cajero';
    const cEntry = cashierMap.get(cKey) || {
      cashierEmail: r.cashierEmail,
      cashierName: r.cashierName || r.cashierEmail,
      salesCount: 0,
      totalSales: 0,
      averageTicket: 0,
      returnedCount: 0,
    };
    cEntry.returnedCount += 1;
    cashierMap.set(cKey, cEntry);
  }

  let onlineRevenue = 0;
  let onlineCost = 0;
  let onlineShipping = 0;
  for (const o of onlineInRange) {
    onlineRevenue += o.total;
    onlineShipping += o.shippingCost;
    let oCost = 0;
    for (const item of o.items) {
      const prod = products.find((p) => p.id === item.productId);
      oCost += (item.costPrice ?? prod?.costPrice ?? 0) * item.quantity;
    }
    onlineCost += oCost;

    const dKey = o.createdAt.slice(0, 10);
    const dEntry = dayMap.get(dKey) || {posTotal: 0, onlineTotal: 0, posCount: 0};
    dEntry.onlineTotal += o.total;
    dayMap.set(dKey, dEntry);

    const mKey = o.createdAt.slice(0, 7);
    const mEntry = monthMap.get(mKey) || {posTotal: 0, onlineTotal: 0, posCost: 0, profit: 0};
    mEntry.onlineTotal += o.total;
    mEntry.profit += o.total - o.shippingCost - oCost;
    monthMap.set(mKey, mEntry);
  }

  const posGrossProfit = round2(posRevenue - posCostOfGoods);
  const onlineGrossProfit = round2(onlineRevenue - onlineShipping - onlineCost);
  const otherIncomes = round2(otherIncomesInRange.reduce((s, i) => s + i.amount, 0));
  const totalExpenses = round2(expensesInRange.reduce((s, e) => s + e.amount, 0));
  const estimatedNetProfit = round2(posGrossProfit + onlineGrossProfit + otherIncomes - totalExpenses);
  const cashDifferencesNet = round2(closedSessions.reduce((s, c) => s + c.difference, 0));

  const inventoryCostValue = round2(
    products.reduce((s, p) => s + Math.max(0, p.stock) * Math.max(0, p.costPrice), 0)
  );
  const inventoryRetailValue = round2(
    products.reduce((s, p) => s + Math.max(0, p.stock) * Math.max(0, p.salePrice), 0)
  );
  const totalStockUnits = products.reduce((s, p) => s + Math.max(0, p.stock), 0);

  return {
    range: {from: fromStr, to: toStr},
    kpis: {
      posRevenue: round2(posRevenue),
      posCostOfGoods: round2(posCostOfGoods),
      posGrossProfit,
      posSalesCount: completedPos.length,
      posReturnedCount: returnedPos.length,
      onlineRevenue: round2(onlineRevenue),
      combinedRevenue: round2(posRevenue + onlineRevenue),
      otherIncomes,
      totalExpenses,
      estimatedNetProfit,
      cashDifferencesNet,
      inventoryCostValue,
      inventoryRetailValue,
      totalStockUnits,
    },
    salesByDay: [...dayMap.entries()]
      .map(([date, v]) => ({
        date,
        posTotal: round2(v.posTotal),
        onlineTotal: round2(v.onlineTotal),
        posCount: v.posCount,
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    salesByWeek: [...weekMap.entries()]
      .map(([week, v]) => ({
        week,
        posTotal: round2(v.posTotal),
        posCount: v.posCount,
      }))
      .sort((a, b) => a.week.localeCompare(b.week)),
    salesByMonth: [...monthMap.entries()]
      .map(([month, v]) => ({
        month,
        posTotal: round2(v.posTotal),
        onlineTotal: round2(v.onlineTotal),
        posCost: round2(v.posCost),
        profit: round2(v.profit),
      }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    salesByCashier: [...cashierMap.values()].sort((a, b) => b.totalSales - a.totalSales),
    salesByPaymentMethod: [...pmMap.values()],
    topPosProducts: [...topProdMap.values()]
      .map((p) => ({...p, revenue: round2(p.revenue)}))
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 12),
    closedSessions,
    remainingInventory: [...products].sort((a, b) => a.stock - b.stock),
  };
}

export async function exportEnterpriseCloudBackupJson(): Promise<Record<string, unknown>> {
  const [base, employees, suppliers, incomes, debtsBundle, cashBundle, posSales, invoices] =
    await Promise.all([
      exportFullCloudBackupJson(),
      fetchEmployees().catch(() => []),
      fetchSuppliers().catch(() => []),
      fetchIncomes().catch(() => []),
      fetchDebtsAndPayments().catch(() => ({debts: [], payments: []})),
      fetchCashRegisterData().catch(() => ({sessions: [], movements: []})),
      fetchPosSales().catch(() => []),
      fetchInvoices().catch(() => []),
    ]);

  return {
    ...base,
    employees,
    suppliers,
    incomes,
    debts: debtsBundle.debts,
    debtPayments: debtsBundle.payments,
    cashSessions: cashBundle.sessions,
    cashMovements: cashBundle.movements,
    posSales,
    invoices,
  };
}
