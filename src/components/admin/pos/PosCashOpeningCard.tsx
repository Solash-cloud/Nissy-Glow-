import React from 'react';
import {Calculator, Coins, Unlock} from 'lucide-react';
import type {CashRegisterSession, UserProfile} from '../../../types';
import {formatLempiras} from '../../../lib/api';
import {
  HNL_POS_DENOMINATIONS,
  type PosCashOpeningState,
} from './posTypes';

interface PosCashOpeningCardProps {
  user: UserProfile;
  openSession: CashRegisterSession | null;
  openingState: PosCashOpeningState;
  openingBusy: boolean;
  onChangeState: (next: PosCashOpeningState) => void;
  onSubmitOpen: (e: React.FormEvent) => void;
  onOpenCashModule: () => void;
}

export const PosCashOpeningCard: React.FC<PosCashOpeningCardProps> = ({
  user,
  openSession,
  openingState,
  openingBusy,
  onChangeState,
  onSubmitOpen,
  onOpenCashModule,
}) => {
  if (openSession) {
    return (
      <div className="rounded-xl border border-[#C5E3D2] bg-[#EEF7F2] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-[#266B48]">
          <Calculator className="w-4 h-4 shrink-0" />
          <div>
            <span className="font-semibold">
              {openSession.registerName} · Turno abierto
            </span>
            <span className="mx-1.5 text-[#7CA990]">|</span>
            <span>Cajero: {openSession.cashierName}</span>
            <span className="mx-1.5 text-[#7CA990]">|</span>
            <span>
              Fondo inicial:{' '}
              <strong className="font-mono tabular-nums">
                {formatLempiras(openSession.openingFloat)}
              </strong>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div className="text-[#266B48]">
            Efectivo esperado:{' '}
            <strong className="font-mono text-sm tabular-nums">
              {formatLempiras(openSession.expectedCash)}
            </strong>
          </div>
          <button
            type="button"
            onClick={onOpenCashModule}
            className="rounded-lg border border-[#9AC9B0] bg-white px-3 py-1.5 font-semibold text-[#266B48] hover:bg-[#F7FCF9] cursor-pointer"
          >
            Arqueo / Movimientos
          </button>
        </div>
      </div>
    );
  }

  const denomTotal = HNL_POS_DENOMINATIONS.reduce(
    (sum, bill) => sum + bill * Math.max(0, Number(openingState.denomCounts[bill] || 0)),
    0
  );
  const resolvedFloat = openingState.useDenominations
    ? denomTotal
    : Math.max(0, Number(openingState.openingFloat || 0));

  return (
    <form
      onSubmit={onSubmitOpen}
      className="rounded-2xl border border-[#D4AF7A]/80 bg-[#FFFDFD] p-5 space-y-4 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE3E6] pb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FEF7EC] border border-[#F3DCB8] flex items-center justify-center text-[#9A6324] shrink-0">
            <Unlock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#2D2226]">
              Apertura de Caja — Estado Inicial
            </h2>
            <p className="text-xs text-[#6E5A61]">
              Cajero responsable: <strong>{user.name}</strong> ({user.email}). Declara el fondo inicial para habilitar los cobros POS.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onChangeState({
              ...openingState,
              useDenominations: !openingState.useDenominations,
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-1.5 text-xs font-semibold text-[#7D3A4F] hover:bg-[#F9E8EE] cursor-pointer"
        >
          <Coins className="w-3.5 h-3.5" />
          <span>
            {openingState.useDenominations
              ? 'Ingresar monto directo'
              : 'Contar billetes iniciales (L)'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-[#57464C] mb-1">
            Caja / Estación
          </label>
          <input
            required
            value={openingState.registerName}
            onChange={(e) =>
              onChangeState({...openingState, registerName: e.target.value})
            }
            placeholder="Ej. Caja Principal"
            className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
          />
        </div>

        {!openingState.useDenominations ? (
          <div>
            <label className="block text-[11px] font-medium text-[#57464C] mb-1">
              Fondo inicial en efectivo (L)
            </label>
            <input
              required
              type="number"
              min={0}
              step="0.01"
              value={openingState.openingFloat}
              onChange={(e) =>
                onChangeState({...openingState, openingFloat: e.target.value})
              }
              className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs font-mono font-semibold tabular-nums"
            />
          </div>
        ) : (
          <div>
            <div className="block text-[11px] font-medium text-[#57464C] mb-1">
              Fondo contado por billetes
            </div>
            <div className="rounded-lg border border-[#D4AF7A] bg-[#FDF7F9] px-3 py-2 text-xs font-mono font-bold text-[#B85A74] tabular-nums">
              {formatLempiras(denomTotal)}
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-[#57464C] mb-1">
            Notas de apertura (opcional)
          </label>
          <input
            value={openingState.openingNotes}
            onChange={(e) =>
              onChangeState({...openingState, openingNotes: e.target.value})
            }
            placeholder="Ej. Sencillo verificado para cambio"
            className="w-full rounded-lg border border-[#E2D4D8] bg-white px-3 py-2 text-xs"
          />
        </div>
      </div>

      {openingState.useDenominations && (
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 rounded-xl border border-[#EFE3E6] bg-[#FDF9FA] p-3">
          {HNL_POS_DENOMINATIONS.map((bill) => (
            <div key={bill} className="rounded-lg border border-[#E2D4D8] bg-white p-2">
              <div className="text-[10px] font-mono font-semibold text-[#57464C]">
                L {bill}
              </div>
              <input
                type="number"
                min={0}
                value={openingState.denomCounts[bill] ?? 0}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  onChangeState({
                    ...openingState,
                    denomCounts: {
                      ...openingState.denomCounts,
                      [bill]: Math.max(0, Number(e.target.value || 0)),
                    },
                  })
                }
                className="mt-1 w-full rounded border border-[#E2D4D8] px-1.5 py-1 text-xs font-mono tabular-nums"
              />
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-xs text-[#6E5A61]">
          Saldo inicial a registrar:{' '}
          <strong className="font-mono text-[#2D2226] tabular-nums">
            {formatLempiras(resolvedFloat)}
          </strong>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCashModule}
            className="rounded-xl border border-[#E2D4D8] bg-white px-3.5 py-2 text-xs font-medium text-[#57464C] hover:border-[#B85A74] cursor-pointer"
          >
            Ir a Control de Caja
          </button>
          <button
            type="submit"
            disabled={openingBusy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D2226] px-5 py-2 text-xs font-semibold text-white hover:bg-[#443439] disabled:opacity-60 cursor-pointer"
          >
            <Unlock className="w-3.5 h-3.5 text-[#D4AF7A]" />
            <span>{openingBusy ? 'Abriendo caja...' : 'Abrir caja e iniciar turno'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};
