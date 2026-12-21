import React, {useMemo, useState} from 'react';
import {createPortal} from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminProduct,
  Category,
  ProductStatus,
  SpecialCollection,
  UserProfile,
} from '../../types';
import {formatLempiras} from '../../lib/api';
import {
  DEFAULT_SPECIAL_COLLECTIONS,
  dedupeCategoriesCanonical,
  inferSmartClassificationFromText,
} from '../../lib/catalogTaxonomy';
import {
  type BulkExcelImportItem,
  bulkImportAdminProductsFromExcel,
} from '../../lib/storeService';

interface ExcelInventoryModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  products: AdminProduct[];
  categories: Category[];
  collections: SpecialCollection[];
  onImported: () => Promise<void> | void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

interface ParsedPreviewRow {
  rowNumber: number;
  action: 'update' | 'create' | 'warning';
  reason?: string;
  item?: BulkExcelImportItem;
  previousStock?: number;
}

function normalizeColKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseExcelNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return fallback;
  const cleaned = val
    .replace(/[^\d.,-]/g, '')
    .replace(/,(?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseListCell(val: unknown): string[] {
  if (typeof val !== 'string') return [];
  return val
    .split(/[,;|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseStatusCell(val: unknown, fallback: ProductStatus): ProductStatus {
  const norm = normalizeMatch(String(val || ''));
  if (!norm) return fallback;
  if (norm.includes('agot')) return 'agotado';
  if (norm.includes('descont') || norm.includes('inact')) return 'descontinuado';
  if (norm.includes('disp') || norm.includes('act')) return 'disponible';
  return fallback;
}

function extractMaxSkuNum(products: {sku: string}[]): number {
  let max = 0;
  for (const p of products) {
    const match = /^NG(\d+)$/i.exec((p.sku || '').trim());
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max;
}

export const ExcelInventoryModal: React.FC<ExcelInventoryModalProps> = ({
  open,
  onClose,
  user,
  products,
  categories,
  collections,
  onImported,
  onNotice,
  onError,
}) => {
  const [fileName, setFileName] = useState('');
  const [previewRows, setPreviewRows] = useState<ParsedPreviewRow[]>([]);
  const [onlyUpdateExisting, setOnlyUpdateExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [parseError, setParseError] = useState('');

  const uniqueCategories = useMemo(
    () => dedupeCategoriesCanonical(categories).categories,
    [categories]
  );
  const activeCollections =
    collections.length > 0 ? collections : DEFAULT_SPECIAL_COLLECTIONS;

  if (!open || typeof document === 'undefined') return null;

  const buildCategoryReferenceSheet = (XLSX: typeof import('xlsx')) => {
    const catRows = uniqueCategories.map((c) => ({
      'ID Categoria': c.id,
      Categoria: c.name,
      Subcategorias: c.subcategories.join(', '),
    }));
    return XLSX.utils.json_to_sheet(catRows);
  };

  const handleDownloadCurrentExcel = async () => {
    const XLSX = await import('xlsx');
    const rows = products.map((p) => {
      const catName =
        uniqueCategories.find((c) => c.id === p.categoryId)?.name || p.categoryId;
      return {
        SKU: p.sku,
        'Codigo de Barras': p.barcode || '',
        Nombre: p.name,
        Categoria: catName,
        Subcategoria: p.subcategory || '',
        'Precio Compra (L)': Number(p.costPrice || 0),
        'Precio Venta (L)': p.priceOnConsult ? 'Consulta' : Number(p.salePrice || 0),
        'Descuento (%)': Number(p.discountPercent || 0),
        Stock: Number(p.stock || 0),
        'Min Alerta': Number(p.minStockAlert ?? 3),
        Estado: p.status || 'disponible',
        Condicion:
          p.condition === 'segunda_mano' || p.categoryId === 'cat-calzado'
            ? 'segunda_mano'
            : 'nuevo',
        'Tipo Calzado': p.footwearType || '',
        Color: p.color || '',
        Talla: p.shoeSize || '',
        'Talla Pendiente': p.sizePending ? 'si' : 'no',
        Marca: p.brand || '',
        Personajes: (p.characters || []).join(', '),
        Etiquetas: (p.tags || []).join(', '),
        Descripcion: p.description || '',
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      {wch: 11},
      {wch: 18},
      {wch: 32},
      {wch: 18},
      {wch: 18},
      {wch: 16},
      {wch: 16},
      {wch: 13},
      {wch: 9},
      {wch: 11},
      {wch: 13},
      {wch: 15},
      {wch: 18},
      {wch: 14},
      {wch: 12},
      {wch: 14},
      {wch: 16},
      {wch: 18},
      {wch: 24},
      {wch: 36},
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    XLSX.utils.book_append_sheet(wb, buildCategoryReferenceSheet(XLSX), 'Categorias');
    const dateStr = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `nissy-glow-inventario-${dateStr}.xlsx`);
    onNotice(`Excel descargado con tus ${products.length} productos actuales.`);
  };

  const handleDownloadTemplateExcel = async () => {
    const XLSX = await import('xlsx');
    const defaultCat = uniqueCategories[0]?.name || 'Belleza y Maquillaje';
    const defaultSub = uniqueCategories[0]?.subcategories?.[0] || '';
    const sampleRows = [
      {
        SKU: '',
        'Codigo de Barras': '7501234567890',
        Nombre: 'Ejemplo: Brillo Labial Kawaii Fresa',
        Categoria: defaultCat,
        Subcategoria: defaultSub,
        'Precio Compra (L)': 65,
        'Precio Venta (L)': 140,
        'Descuento (%)': 0,
        Stock: 12,
        'Min Alerta': 3,
        Estado: 'disponible',
        Condicion: 'nuevo',
        'Tipo Calzado': '',
        Color: '',
        Talla: '',
        'Talla Pendiente': 'no',
        Marca: 'Nissy Glow',
        Personajes: '',
        Etiquetas: 'labial, brillo, kawaii',
        Descripcion: 'Brillo hidratante tono rosa suave ideal para regalo.',
      },
      {
        SKU: '',
        'Codigo de Barras': '',
        Nombre: 'Ejemplo: Tenis Deportivos Blancos',
        Categoria: 'Calzado',
        Subcategoria: 'Tenis y deportivos',
        'Precio Compra (L)': 180,
        'Precio Venta (L)': 420,
        'Descuento (%)': 0,
        Stock: 1,
        'Min Alerta': 1,
        Estado: 'disponible',
        Condicion: 'segunda_mano',
        'Tipo Calzado': 'Tenis',
        Color: 'Blanco',
        Talla: '38',
        'Talla Pendiente': 'no',
        Marca: '',
        Personajes: '',
        Etiquetas: 'calzado, segunda mano, tenis',
        Descripcion: 'Tenis blancos de segunda mano en excelente estado.',
      },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      {wch: 11},
      {wch: 18},
      {wch: 32},
      {wch: 18},
      {wch: 18},
      {wch: 16},
      {wch: 16},
      {wch: 13},
      {wch: 9},
      {wch: 11},
      {wch: 13},
      {wch: 15},
      {wch: 18},
      {wch: 14},
      {wch: 12},
      {wch: 14},
      {wch: 16},
      {wch: 18},
      {wch: 24},
      {wch: 36},
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    XLSX.utils.book_append_sheet(wb, buildCategoryReferenceSheet(XLSX), 'Categorias');
    XLSX.writeFile(wb, 'nissy-glow-plantilla-inventario.xlsx');
    onNotice('Plantilla de Excel descargada con columnas de calzado.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParseError('');
    setFileName(file.name);

    try {
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, {type: 'array'});
      const sheetName =
        workbook.SheetNames.find((s) => normalizeMatch(s) === 'inventario') ||
        workbook.SheetNames[0];
      if (!sheetName) {
        throw new Error('El archivo no contiene hojas válidas.');
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        workbook.Sheets[sheetName],
        {defval: ''}
      );
      if (rawRows.length === 0) {
        throw new Error('La hoja está vacía. Agrega al menos un producto.');
      }

      const bySku = new Map<string, AdminProduct>();
      const byBarcode = new Map<string, AdminProduct>();
      const byName = new Map<string, AdminProduct>();
      for (const p of products) {
        if (p.sku) bySku.set(p.sku.trim().toLowerCase(), p);
        if (p.barcode) byBarcode.set(p.barcode.trim().toLowerCase(), p);
        if (p.name) byName.set(normalizeMatch(p.name), p);
      }

      let nextSkuCounter = extractMaxSkuNum(products);
      const seenSkuInFile = new Set<string>();
      const seenProductIdInFile = new Set<string>();
      const parsed: ParsedPreviewRow[] = [];

      rawRows.forEach((rawRow, idx) => {
        const rowNumber = idx + 2;
        const normMap = new Map<string, unknown>();
        for (const [k, v] of Object.entries(rawRow)) {
          normMap.set(normalizeColKey(k), v);
        }

        const getCell = (...aliases: string[]): unknown => {
          for (const a of aliases) {
            if (normMap.has(a)) return normMap.get(a);
          }
          return '';
        };

        const rawSku = String(getCell('sku', 'codigo', 'codigointerno', 'idsku')).trim();
        const rawBarcode = String(
          getCell('codigodebarras', 'codigobarras', 'barras', 'barcode', 'ean', 'upc')
        )
          .trim()
          .toUpperCase();
        const rawName = String(
          getCell('nombre', 'producto', 'nombreproducto', 'articulo', 'titulo', 'name')
        ).trim();

        const rawCat = String(getCell('categoria', 'category', 'categoryid')).trim();
        const rawSub = String(getCell('subcategoria', 'subcategory', 'sub')).trim();
        const rawCost = getCell('preciocompral', 'preciocompra', 'costo', 'cost', 'costprice');
        const rawSale = getCell(
          'preciovental',
          'precioventa',
          'precio',
          'pvp',
          'saleprice',
          'price'
        );
        const rawDiscount = getCell('descuento', 'descuentopct', 'discount', 'discountpercent');
        const rawStock = getCell('stock', 'existencias', 'cantidad', 'inventario', 'unidades');
        const rawMinAlert = getCell('minalerta', 'alertaminima', 'minstock', 'minimo', 'alerta');
        const rawStatus = getCell('estado', 'status');
        const rawCondition = normalizeMatch(
          String(getCell('condicion', 'estadoarticulo', 'condition', 'usado'))
        );
        const rawFootwearType = String(
          getCell('tipocalzado', 'tipodecalzado', 'footweartype', 'tipozapato')
        ).trim();
        const rawColor = String(getCell('color', 'tono')).trim();
        const rawSizeRaw = String(
          getCell('talla', 'tallacalzado', 'numero', 'size', 'shoesize')
        ).trim();
        const rawSizePending = normalizeMatch(
          String(getCell('tallapendiente', 'sizepending', 'pendiente'))
        );
        const rawBrand = String(getCell('marca', 'tematica', 'brand')).trim();
        const rawCharacters = getCell('personajes', 'personaje', 'characters');
        const rawTags = getCell('etiquetas', 'tags', 'palabrasclave');
        const rawDesc = String(getCell('descripcion', 'description', 'detalle')).trim();

        // Skip completely empty trailing rows
        if (!rawName && !rawSku && !rawBarcode) {
          return;
        }

        let matched: AdminProduct | undefined;
        if (rawSku) matched = bySku.get(rawSku.toLowerCase());
        if (!matched && rawBarcode) matched = byBarcode.get(rawBarcode.toLowerCase());
        if (!matched && rawName) matched = byName.get(normalizeMatch(rawName));

        const finalName = rawName || matched?.name || '';
        if (finalName.length < 2) {
          parsed.push({
            rowNumber,
            action: 'warning',
            reason: 'Falta el nombre del producto (mínimo 2 letras).',
          });
          return;
        }

        if (matched && seenProductIdInFile.has(matched.id)) {
          parsed.push({
            rowNumber,
            action: 'warning',
            reason: `Fila repetida para "${matched.name}" (${matched.sku}).`,
          });
          return;
        }
        if (matched) seenProductIdInFile.add(matched.id);

        let finalSku = rawSku || matched?.sku || '';
        if (!finalSku) {
          nextSkuCounter += 1;
          finalSku = `NG${String(nextSkuCounter).padStart(4, '0')}`;
        }
        if (seenSkuInFile.has(finalSku.toLowerCase())) {
          parsed.push({
            rowNumber,
            action: 'warning',
            reason: `SKU duplicado en el archivo (${finalSku}).`,
          });
          return;
        }
        seenSkuInFile.add(finalSku.toLowerCase());

        const rawSaleStr = normalizeMatch(String(rawSale || ''));
        const isConsult =
          rawSaleStr.includes('consult') ||
          (rawSaleStr === '' && Boolean(matched?.priceOnConsult));
        const parsedSalePrice = isConsult
          ? 0
          : rawSaleStr === '' && matched
          ? matched.salePrice
          : parseExcelNumber(rawSale, 0);

        if (!isConsult && parsedSalePrice <= 0) {
          parsed.push({
            rowNumber,
            action: 'warning',
            reason: `"${finalName}" necesita Precio Venta mayor a L 0 (o escribir "Consulta").`,
          });
          return;
        }

        const parsedCostPrice =
          String(rawCost || '').trim() === '' && matched
            ? matched.costPrice
            : Math.max(0, parseExcelNumber(rawCost, 0));

        const parsedStock =
          String(rawStock || '').trim() === '' && matched
            ? matched.stock
            : Math.max(0, Math.floor(parseExcelNumber(rawStock, 0)));

        const parsedMinAlert =
          String(rawMinAlert || '').trim() === '' && matched
            ? matched.minStockAlert
            : Math.max(0, Math.floor(parseExcelNumber(rawMinAlert, 3)));

        const parsedDiscount =
          String(rawDiscount || '').trim() === '' && matched
            ? matched.discountPercent
            : Math.min(90, Math.max(0, parseExcelNumber(rawDiscount, 0)));

        // Category resolution
        let resolvedCategoryId = matched?.categoryId || '';
        if (rawCat) {
          const catMatch = uniqueCategories.find(
            (c) =>
              c.id.toLowerCase() === rawCat.toLowerCase() ||
              normalizeMatch(c.name) === normalizeMatch(rawCat)
          );
          if (catMatch) resolvedCategoryId = catMatch.id;
        }
        const inferred = inferSmartClassificationFromText(
          {
            name: finalName,
            description: rawDesc || matched?.description,
            categoryId: resolvedCategoryId || undefined,
          },
          uniqueCategories,
          activeCollections
        );
        if (!resolvedCategoryId) {
          resolvedCategoryId =
            inferred.categoryId || uniqueCategories[0]?.id || 'cat-belleza';
        }
        const resolvedSubcategory =
          rawSub ||
          matched?.subcategory ||
          (inferred.categoryId === resolvedCategoryId ? inferred.subcategory : '') ||
          uniqueCategories.find((c) => c.id === resolvedCategoryId)?.subcategories[0] ||
          '';

        const parsedCharacters = parseListCell(rawCharacters);
        const parsedTags = parseListCell(rawTags).map((t) => t.toLowerCase());
        const resolvedStatus = parseStatusCell(
          rawStatus,
          matched?.status || (parsedStock > 0 ? 'disponible' : 'agotado')
        );

        const normSizeText = normalizeMatch(rawSizeRaw);
        const sizeMeansPending =
          normSizeText === 'pendiente' ||
          normSizeText === 'por confirmar' ||
          normSizeText === 'sin talla';
        const resolvedShoeSize = sizeMeansPending
          ? ''
          : rawSizeRaw || matched?.shoeSize || '';

        const isFootwearRow =
          resolvedCategoryId === 'cat-calzado' ||
          inferred.condition === 'segunda_mano' ||
          Boolean(rawFootwearType) ||
          Boolean(resolvedShoeSize) ||
          rawCondition.includes('segunda') ||
          rawCondition.includes('usad');

        const resolvedCondition = isFootwearRow
          ? 'segunda_mano'
          : matched?.condition || 'nuevo';

        const resolvedSizePending = isFootwearRow
          ? !resolvedShoeSize ||
            rawSizePending === 'si' ||
            rawSizePending === 'true' ||
            sizeMeansPending
          : false;

        const baseTags =
          parsedTags.length > 0
            ? parsedTags
            : matched?.tags || inferred.tags || [];
        const finalTags = isFootwearRow
          ? Array.from(new Set([...baseTags, 'calzado', 'segunda mano']))
          : baseTags;

        const item: BulkExcelImportItem = {
          mode: matched ? 'update' : 'create',
          existingProduct: matched,
          sku: finalSku,
          barcode: rawBarcode || matched?.barcode || '',
          name: finalName,
          categoryId: resolvedCategoryId,
          subcategory: resolvedSubcategory,
          costPrice: parsedCostPrice,
          salePrice: parsedSalePrice,
          priceOnConsult: isConsult,
          discountPercent: parsedDiscount,
          stock: parsedStock,
          minStockAlert: parsedMinAlert,
          status: resolvedStatus,
          condition: resolvedCondition,
          shoeSize: resolvedShoeSize,
          sizePending: resolvedSizePending,
          color: rawColor || matched?.color || '',
          footwearType: rawFootwearType || matched?.footwearType || '',
          brand: rawBrand || matched?.brand || inferred.brand || '',
          characters:
            parsedCharacters.length > 0
              ? parsedCharacters
              : matched?.characters || inferred.characters || [],
          tags: finalTags,
          collectionIds: matched?.collectionIds || inferred.collectionIds || [],
          description: rawDesc || matched?.description || '',
        };

        parsed.push({
          rowNumber,
          action: matched ? 'update' : 'create',
          item,
          previousStock: matched?.stock,
        });
      });

      if (parsed.length === 0) {
        throw new Error('No se encontraron filas con productos válidos en el archivo.');
      }
      setPreviewRows(parsed);
    } catch (err) {
      setPreviewRows([]);
      setParseError(
        err instanceof Error
          ? err.message
          : 'No se pudo leer ese archivo Excel. Usa .xlsx, .xls o .csv.'
      );
    }
  };

  const actionableItems = previewRows
    .filter((r) => {
      if (!r.item || r.action === 'warning') return false;
      if (onlyUpdateExisting && r.action === 'create') return false;
      return true;
    })
    .map((r) => r.item!);

  const updateCount = previewRows.filter((r) => r.action === 'update').length;
  const createCount = onlyUpdateExisting
    ? 0
    : previewRows.filter((r) => r.action === 'create').length;
  const warningCount = previewRows.filter((r) => r.action === 'warning').length;

  const handleConfirmImport = async () => {
    if (actionableItems.length === 0) return;
    setImporting(true);
    setParseError('');
    try {
      const res = await bulkImportAdminProductsFromExcel(
        actionableItems,
        user.email
      );
      await onImported();
      onNotice(
        `Excel aplicado: ${res.updatedCount} actualizados, ${res.createdCount} nuevos${
          res.movementsCount > 0 ? ` (${res.movementsCount} movimientos de stock)` : ''
        }.`
      );
      setPreviewRows([]);
      setFileName('');
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo importar el inventario desde Excel.';
      setParseError(msg);
      onError(msg);
    } finally {
      setImporting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/55 p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-[#D4AF7A]/60 bg-[#FFFDFD] p-5 sm:p-6 space-y-5 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-[#EFE3E6] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FDF3F5] border border-[#EFE3E6] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-[#B85A74]" />
            </div>
            <div>
              <h3 className="font-editorial text-2xl font-semibold text-[#2D2226]">
                Inventario con Excel (.xlsx / .csv)
              </h3>
              <p className="text-xs text-[#6E5A61]">
                Descarga tus {products.length} productos actuales, edítalos en Excel o agrega nuevos y vuelve a subir el archivo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#6E5A61] hover:bg-[#FDF3F5] cursor-pointer"
            aria-label="Cerrar ventana de Excel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step 1: Download current catalog or blank template */}
        <div className="rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-4 space-y-3">
          <div className="text-xs font-semibold text-[#2D2226]">
            1. Descarga tu hoja de Excel
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleDownloadCurrentExcel}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D2226] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#443439] cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#D4AF7A]" />
              <span>Descargar mi inventario actual ({products.length})</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplateExcel}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF7A] bg-white px-4 py-2.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#FDF7F9] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Descargar plantilla de ejemplo</span>
            </button>
          </div>
          <p className="text-[11px] text-[#6E5A61]">
            Las fotos de tus productos ya guardados se conservan intactas al actualizar precios, stock, código de barras o categorías desde Excel.
          </p>
        </div>

        {/* Step 2: Upload Excel file */}
        <div className="rounded-xl border border-[#EFE3E6] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#2D2226]">
              2. Sube tu archivo de Excel (.xlsx, .xls o .csv)
            </div>
            {fileName && (
              <span className="text-[11px] font-mono text-[#6E5A61]">
                Archivo: {fileName}
              </span>
            )}
          </div>

          <label className="flex flex-col sm:flex-row items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#C99BA8] bg-[#FDF7F9] px-4 py-5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9EAEF] cursor-pointer text-center">
            <Upload className="w-5 h-5 text-[#B85A74]" />
            <span>Seleccionar archivo Excel (.xlsx / .csv) desde celular o computadora</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>

          {parseError && (
            <div className="rounded-xl border border-[#E5B4BF] bg-[#FFF5F7] px-3.5 py-2.5 text-xs text-[#9E2B46] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{parseError}</span>
            </div>
          )}
        </div>

        {/* Step 3: Live Preview Table */}
        {previewRows.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold text-[#266B48]">
                  <CheckCircle2 className="w-4 h-4" />
                  {updateCount} para actualizar
                </span>
                <span className="font-semibold text-[#B85A74]">
                  · {createCount} nuevos
                </span>
                {warningCount > 0 && (
                  <span className="font-semibold text-[#9A6324]">
                    · {warningCount} omitidos por aviso
                  </span>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-[#57464C] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyUpdateExisting}
                  onChange={(e) => setOnlyUpdateExisting(e.target.checked)}
                />
                <span>Solo actualizar productos existentes</span>
              </label>
            </div>

            <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-xl border border-[#EFE3E6]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FDF9FA] border-b border-[#EFE3E6] text-[#6E5A61] sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Fila</th>
                    <th className="px-3 py-2 font-semibold">Acción</th>
                    <th className="px-3 py-2 font-semibold">SKU</th>
                    <th className="px-3 py-2 font-semibold">Producto</th>
                    <th className="px-3 py-2 text-right font-semibold">Stock</th>
                    <th className="px-3 py-2 text-right font-semibold">Precio venta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7EA]">
                  {previewRows.map((row) => {
                    const skippedNew = onlyUpdateExisting && row.action === 'create';
                    return (
                      <tr
                        key={`${row.rowNumber}-${row.item?.sku || row.reason}`}
                        className={skippedNew ? 'opacity-45 bg-[#FAFAFA]' : 'bg-white'}
                      >
                        <td className="px-3 py-2 font-mono text-[#6E5A61]">{row.rowNumber}</td>
                        <td className="px-3 py-2">
                          {row.action === 'warning' ? (
                            <span className="font-semibold text-[#9A6324]">Aviso</span>
                          ) : row.action === 'update' ? (
                            <span className="font-semibold text-[#266B48]">Actualizar</span>
                          ) : (
                            <span className="font-semibold text-[#B85A74]">
                              {skippedNew ? 'Omitido' : 'Nuevo'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#6E5A61]">
                          {row.item?.sku || '—'}
                        </td>
                        <td className="px-3 py-2">
                          {row.item ? (
                            <div>
                              <div className="font-medium text-[#2D2226]">{row.item.name}</div>
                              {(row.item.condition === 'segunda_mano' || row.item.shoeSize || row.item.sizePending) && (
                                <div className="text-[10px] text-[#7D6870]">
                                  {[
                                    row.item.condition === 'segunda_mano' ? 'Segunda mano' : '',
                                    row.item.shoeSize
                                      ? `Talla ${row.item.shoeSize}`
                                      : row.item.sizePending
                                      ? 'Talla pendiente'
                                      : '',
                                    row.item.color,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="text-[#9A6324]">{row.reason}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {row.item ? (
                            row.action === 'update' &&
                            row.previousStock !== undefined &&
                            row.previousStock !== row.item.stock ? (
                              <span>
                                <span className="text-[#8E767E]">{row.previousStock} → </span>
                                <strong className="text-[#2D2226]">{row.item.stock}</strong>
                              </span>
                            ) : (
                              row.item.stock
                            )
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {row.item
                            ? row.item.priceOnConsult
                              ? 'Consulta'
                              : formatLempiras(row.item.salePrice)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#EFE3E6]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E2D4D8] px-4 py-2 text-xs font-medium text-[#57464C] cursor-pointer"
          >
            Cerrar
          </button>
          {actionableItems.length > 0 && (
            <button
              type="button"
              disabled={importing}
              onClick={handleConfirmImport}
              className="rounded-xl bg-[#B85A74] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#9E4860] disabled:opacity-55 cursor-pointer"
            >
              {importing
                ? 'Guardando en la nube...'
                : `Aplicar ${actionableItems.length} productos al catálogo`}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
