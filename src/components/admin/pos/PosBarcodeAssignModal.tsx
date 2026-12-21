import React from 'react';
import {Camera, X} from 'lucide-react';
import type {AdminProduct} from '../../../types';
import {formatLempiras} from '../../../lib/api';
import {BarcodeGraphic} from '../BarcodeGraphic';

interface PosBarcodeAssignModalProps {
  product: AdminProduct | null;
  barcodeDraft: string;
  saving: boolean;
  onChangeDraft: (value: string) => void;
  onOpenCamera?: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const PosBarcodeAssignModal: React.FC<PosBarcodeAssignModalProps> = ({
  product,
  barcodeDraft,
  saving,
  onChangeDraft,
  onOpenCamera,
  onClose,
  onSubmit,
}) => {
  if (!product) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/55 p-4"
    >
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md rounded-2xl border border-[#D4AF7A]/70 bg-[#FFFDFD] p-5 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#EFE3E6] pb-2.5">
          <h3 className="font-editorial text-xl font-semibold text-[#2D2226]">
            Código de barras del producto
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[#57464C] hover:bg-[#F5EBEE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-[#57464C]">
          <strong>{product.name}</strong> · SKU: {product.sku}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            value={barcodeDraft}
            onChange={(e) => onChangeDraft(e.target.value.toUpperCase())}
            placeholder="Ej. 740100001234 o NG0001"
            className="flex-1 min-w-[140px] rounded-lg border border-[#E2D4D8] px-3 py-2 text-xs font-mono uppercase"
          />
          {onOpenCamera && (
            <button
              type="button"
              onClick={onOpenCamera}
              title="Leer código con la cámara"
              className="inline-flex items-center gap-1 rounded-lg border border-[#B85A74] bg-[#B85A74] px-3 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Cámara</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onChangeDraft(`NG${String(Math.floor(100000 + Math.random() * 899999))}`)
            }
            className="rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-2 text-xs font-semibold text-[#7D3A4F] cursor-pointer"
          >
            Generar
          </button>
        </div>

        <div className="rounded-xl border border-[#EFE3E6] bg-white p-4 flex flex-col items-center gap-1">
          <div className="text-xs font-semibold text-[#2D2226] truncate max-w-full">
            {product.name}
          </div>
          <div className="text-xs font-mono font-bold text-[#B85A74]">
            {formatLempiras(product.salePrice)}
          </div>
          <BarcodeGraphic value={barcodeDraft || product.sku} height={46} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#E2D4D8] px-3.5 py-2 text-xs font-medium cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#B85A74] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E4860] cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar código'}
          </button>
        </div>
      </form>
    </div>
  );
};
