import React from 'react';
import {
  Bell,
  Grid,
  Heart,
  Home,
  ShieldCheck,
  ShoppingBag,
  User,
} from 'lucide-react';
import type {ResolvedSeason, UserProfile} from '../types';
import {isStaffRole} from '../initialCatalog';
import {BrandMark} from './BrandMark';
import {PWAInstallButton} from './PWAInstallButton';
import {SeasonalHeaderLights, SeasonalHeaderTrim} from './SeasonalDecor';
import {SmartImage} from './SmartImage';

export type ActiveView =
  | 'inicio'
  | 'catalogo'
  | 'ofertas'
  | 'comunidad'
  | 'favoritos'
  | 'contacto'
  | 'cuenta'
  | 'admin';

interface StoreHeaderProps {
  storeName: string;
  logoUrl?: string;
  season?: ResolvedSeason;
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  cartCount: number;
  favoritesCount: number;
  onOpenCart: () => void;
  user: UserProfile | null;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
}

export const StoreHeader: React.FC<StoreHeaderProps> = React.memo(({
  storeName,
  logoUrl,
  season = 'clasico',
  activeView,
  onNavigate,
  cartCount,
  favoritesCount,
  onOpenCart,
  user,
  unreadNotificationsCount = 0,
  onOpenNotifications,
}) => {
  const isAdmin = isStaffRole(user?.role);

  const navLinkClass = (view: ActiveView) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
      activeView === view
        ? 'text-[var(--ng-accent)] border-[var(--ng-accent)]'
        : 'text-[var(--ng-muted)] border-transparent hover:text-[var(--ng-ink)] hover:border-[var(--ng-border-strong)]'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--ng-border)] bg-[var(--ng-bg)]/98">
        <SeasonalHeaderTrim season={season} />
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 sm:gap-8 px-3 sm:px-6 lg:px-8">
          {/* Zone 1: Brand */}
          <BrandMark
            logoUrl={logoUrl}
            storeName={storeName}
            season={season}
            onClick={() => onNavigate('inicio')}
          />

          {/* Zone 2: Primary Nav Links */}
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-7">
            <button type="button" onClick={() => onNavigate('inicio')} className={navLinkClass('inicio')}>
              Inicio
            </button>
            <button type="button" onClick={() => onNavigate('catalogo')} className={navLinkClass('catalogo')}>
              Categorías
            </button>
            <button type="button" onClick={() => onNavigate('ofertas')} className={navLinkClass('ofertas')}>
              Ofertas
            </button>
            <button type="button" onClick={() => onNavigate('comunidad')} className={navLinkClass('comunidad')}>
              Comunidad
            </button>
            <button type="button" onClick={() => onNavigate('contacto')} className={navLinkClass('contacto')}>
              Contáctanos
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={navLinkClass('admin')}
              >
                Administración
              </button>
            )}
          </nav>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                aria-label="Abrir Panel Administrativo"
                className={`md:hidden inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeView === 'admin'
                    ? 'bg-[#B85A74] text-white'
                    : 'bg-[#2D2226] text-white hover:bg-[#443439]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF7A]" />
                <span>Admin</span>
              </button>
            )}

            <PWAInstallButton compact />

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Abrir notificaciones"
                className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full text-[var(--ng-muted)] hover:bg-[var(--ng-tint)] hover:text-[var(--ng-accent)] transition-colors cursor-pointer"
              >
                <Bell className="w-5 h-5" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--ng-accent)] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('favoritos')}
              aria-label="Ver favoritos"
              className={`relative hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full transition-colors cursor-pointer ${
                activeView === 'favoritos'
                  ? 'bg-[var(--ng-tint-soft)] text-[var(--ng-accent)]'
                  : 'text-[var(--ng-muted)] hover:bg-[var(--ng-tint)] hover:text-[var(--ng-ink)]'
              }`}
            >
              <Heart className="w-5 h-5" />
              {favoritesCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--ng-accent)] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                  {favoritesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-tour="account-button"
              onClick={() => onNavigate('cuenta')}
              aria-label={user ? 'Mi cuenta' : 'Iniciar sesión'}
              className={`hidden sm:inline-flex items-center gap-2 rounded-full px-3 h-10 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'cuenta'
                  ? 'bg-[var(--ng-tint-soft)] text-[var(--ng-accent)]'
                  : 'text-[var(--ng-muted)] hover:bg-[var(--ng-tint)] hover:text-[var(--ng-ink)]'
              }`}
            >
              {user?.avatarUrl ? (
                <div className="w-6 h-6 rounded-full overflow-hidden border border-[var(--ng-gold-border)] shrink-0">
                  <SmartImage
                    src={user.avatarUrl}
                    alt={user.name}
                    className="w-full h-full object-cover"
                    fallback={<User className="w-4 h-4" />}
                  />
                </div>
              ) : (
                <User className="w-4 h-4" />
              )}
              <span className="max-w-[120px] truncate">
                {user ? (user.nickname?.trim() || user.name.split(' ')[0]) : 'Iniciar sesión'}
              </span>
            </button>

            <button
              type="button"
              data-tour="cart-button"
              onClick={onOpenCart}
              aria-label="Abrir carrito"
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[var(--ng-accent)] px-2.5 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[var(--ng-accent-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Carrito</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-white/80 text-[var(--ng-pastel-btn-ink)] text-xs font-bold tabular-nums">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
        <SeasonalHeaderLights season={season} />
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--ng-border)] bg-[var(--ng-bg)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-6' : 'grid-cols-5'} h-16`}>
          <button
            type="button"
            onClick={() => onNavigate('inicio')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeView === 'inicio' ? 'text-[var(--ng-accent)]' : 'text-[var(--ng-muted)]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('catalogo')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeView === 'catalogo' ? 'text-[var(--ng-accent)]' : 'text-[var(--ng-muted)]'
            }`}
          >
            <Grid className="w-5 h-5" />
            <span>Categorías</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('favoritos')}
            className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeView === 'favoritos' ? 'text-[var(--ng-accent)]' : 'text-[var(--ng-muted)]'
            }`}
          >
            <Heart className="w-5 h-5" />
            <span>Favoritos</span>
            {favoritesCount > 0 && (
              <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[var(--ng-accent)] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                {favoritesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--ng-muted)] cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5" />
            <span>Carrito</span>
            {cartCount > 0 && (
              <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[var(--ng-accent)] text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            data-tour="account-button"
            onClick={() => onNavigate('cuenta')}
            aria-label={user ? 'Mi cuenta' : 'Iniciar sesión'}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeView === 'cuenta' ? 'text-[var(--ng-accent)]' : 'text-[var(--ng-muted)]'
            }`}
          >
            <User className="w-5 h-5" />
            <span>{user ? 'Mi cuenta' : 'Entrar'}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                activeView === 'admin' ? 'text-[var(--ng-accent)]' : 'text-[#9A6324]'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
});
