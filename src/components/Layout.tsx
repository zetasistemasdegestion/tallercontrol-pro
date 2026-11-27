import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  CloudDownload,
  CloudOff,
  CloudUpload,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Home,
  ListChecks,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PieChart,
  RefreshCw,
  Settings,
  Sun,
  Truck,
  Users,
  Wallet,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ModuleId, ZETA_FOOTER_TEXT } from '../types';

const SIDEBAR_STORAGE_KEY = 'tallercontrol_sidebar_collapsed_v1';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Inicio', icon: Home },
  { id: 'turnos', label: 'Turnos & Calendario', icon: CalendarClock },
  { id: 'admision', label: 'Admisión de Vehículo', icon: ClipboardCheck },
  { id: 'reportes', label: 'Reportes Digitales', icon: FileText },
  { id: 'clientes', label: 'Clientes', icon: Users },
  { id: 'vehiculos', label: 'Legajo de Vehículos', icon: Car },
  { id: 'presupuestos', label: 'Presupuestos', icon: FileSpreadsheet },
  { id: 'caja', label: 'Caja & Finanzas', icon: Wallet },
  { id: 'metricas', label: 'Métricas', icon: PieChart },
  { id: 'mapa', label: 'Mapa', icon: MapPin },
  { id: 'recordatorios', label: 'Recordatorios', icon: BellRing },
  { id: 'proveedores', label: 'Proveedores', icon: Truck },
  { id: 'intervenciones', label: 'Intervenciones', icon: ListChecks },
  { id: 'ayuda', label: 'Ayuda', icon: HelpCircle },
  { id: 'ajustes', label: 'Ajustes', icon: Settings, adminOnly: true },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    role,
    activeModule,
    setActiveModule,
    logoutRole,
    theme,
    toggleTheme,
    pendingChanges,
    isSyncing,
    isOnline,
    syncError,
    googleConnected,
    connectGoogle,
    backupToSheets,
    syncFromSheetsNow,
  } = useApp();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  // Touch swipe-left detection to close mobile drawer
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || role === 'admin');
  const activeNav = visibleNavItems.find((i) => i.id === activeModule) || visibleNavItems[0];

  const handleSelectModule = (id: ModuleId) => {
    setActiveModule(id);
    setMobileOpen(false); // Auto-close mobile drawer on selection
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const deltaX = touchStartX.current - e.changedTouches[0].clientX;
    const deltaY = Math.abs(touchStartY.current - e.changedTouches[0].clientY);
    if (deltaX > 55 && deltaY < 70) {
      setMobileOpen(false);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Fixed Collapsible Sidebar */}
      <aside
        aria-label="Navegación principal"
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-30 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-[width] duration-200 no-print ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
              <Wrench className="h-4 w-4" />
            </div>
            {!collapsed && (
              <span className="font-bold text-base tracking-tight text-slate-900 dark:text-white truncate">
                TallerControl Pro
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            className="rounded-md p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectModule(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-amber-600 dark:text-white'
                    : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Bottom Actions — NO user name or email shown below the sidebar menu */}
        <div className="border-t border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
          <button
            type="button"
            onClick={logoutRole}
            title={collapsed ? 'Cambiar Rol / Salir' : undefined}
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Cambiar Rol / Salir</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Backdrop + Swipeable Panel */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Menú lateral"
        >
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-2xl"
          >
            <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-600 text-white">
                  <Wrench className="h-4 w-4" />
                </div>
                <span className="font-bold text-base text-slate-900 dark:text-white">
                  TallerControl Pro
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar menú"
                className="rounded-lg p-2 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectModule(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-amber-600 dark:text-white'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Bottom Action — NO user name or email below sidebar */}
            <div className="border-t border-slate-200 dark:border-slate-800 p-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  logoutRole();
                }}
                className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Cambiar Rol / Salir</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[margin] duration-200 ${
          collapsed ? 'lg:ml-[72px]' : 'lg:ml-[256px]'
        }`}
      >
        {/* Top Bar — compact h-14 (well below 15% mobile sticky cap) */}
        <header className="sticky top-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú de navegación"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Connection & Auto-Backup Status Indicator */}
            {!isOnline ? (
              <div
                title="Sin conexión a internet. Los cambios se respaldarán automáticamente al restablecerse."
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-2.5 py-1.5 text-xs font-semibold text-red-800 dark:text-red-300 whitespace-nowrap"
              >
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  Sin conexión{pendingChanges > 0 ? ` · ${pendingChanges} pendiente(s)` : ''}
                </span>
                <span className="sm:hidden font-mono">
                  Offline{pendingChanges > 0 ? ` (${pendingChanges})` : ''}
                </span>
              </div>
            ) : googleConnected ? (
              isSyncing ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                  <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  <span className="hidden sm:inline">Respaldando en Google...</span>
                </div>
              ) : pendingChanges > 0 ? (
                <button
                  type="button"
                  onClick={() => void backupToSheets()}
                  title="Hay cambios pendientes de respaldo en Google Sheets"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap"
                >
                  <CloudUpload className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{pendingChanges} pendiente(s)</span>
                  <span className="sm:hidden font-mono">{pendingChanges}</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <div
                    title="Conectado con Google Workspace — Respaldo automático en la nube activo"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 px-2.5 py-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="hidden sm:inline">Google Conectado</span>
                    <span className="sm:hidden">Conectado</span>
                  </div>
                  {db.settings.googleSheetId.trim() && (
                    <button
                      type="button"
                      onClick={() => void syncFromSheetsNow()}
                      title="Descargar los últimos cambios cargados desde otro equipo (PC o celular)"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <CloudDownload className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="hidden md:inline">Actualizar nube</span>
                    </button>
                  )}
                </div>
              )
            ) : (
              <button
                type="button"
                onClick={() => void connectGoogle()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/70 px-2.5 py-1.5 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors whitespace-nowrap"
              >
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  Conectar Google{pendingChanges > 0 ? ` (${pendingChanges})` : ''}
                </span>
                <span className="sm:hidden">Conectar</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Alternar modo claro u oscuro"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* High-Visibility Cloud Sync / Offline Queue Banner (shown whenever offline, disconnected, or pending sync) */}
        {!isOnline ? (
          <div className="border-b border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-4 sm:px-6 py-2.5 text-xs text-red-900 dark:text-red-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 font-semibold">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>
                Sin conexión a internet.{' '}
                {pendingChanges > 0
                  ? `Hay ${pendingChanges} cambio(s) guardados en este dispositivo que se respaldarán automáticamente en Google apenas se restablezca la conexión.`
                  : 'Los cambios que realices se guardarán localmente y se respaldarán automáticamente en Google al volver la conexión.'}
              </span>
            </div>
          </div>
        ) : !googleConnected ? (
          <div className="border-b border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-4 sm:px-6 py-2.5 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 font-semibold">
              <CloudOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                Importante: conectate con Google para activar el respaldo automático en la nube.
                {pendingChanges > 0
                  ? ` Tenés ${pendingChanges} cambio(s) pendientes que se subirán automáticamente al conectarte.`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void connectGoogle()}
              className="rounded-md bg-amber-600 hover:bg-amber-700 px-3 py-1 text-xs font-bold text-white whitespace-nowrap"
            >
              Conectar con Google
            </button>
          </div>
        ) : pendingChanges > 0 && !isSyncing ? (
          <div className="border-b border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-4 sm:px-6 py-2.5 text-xs text-amber-950 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex items-center gap-2 font-semibold">
              <CloudUpload className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <span>
                {!db.settings.googleSheetId.trim()
                  ? `Google conectado, pero falta cargar el ID de Planilla en Ajustes (${pendingChanges} cambio(s) pendientes de respaldo).`
                  : syncError
                    ? `Hay ${pendingChanges} cambio(s) pendientes de respaldo en Google (${syncError}).`
                    : `Hay ${pendingChanges} cambio(s) en cola para respaldar automáticamente en Google Sheets.`}
              </span>
            </div>
            {db.settings.googleSheetId.trim() && (
              <button
                type="button"
                onClick={() => void backupToSheets()}
                className="rounded-md bg-amber-600 hover:bg-amber-700 px-3 py-1 text-xs font-bold text-white whitespace-nowrap"
              >
                Respaldar ahora
              </button>
            )}
          </div>
        ) : null}

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-700 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2 no-print">
          <span>{db.settings.workshopName}</span>
          <span>{ZETA_FOOTER_TEXT}</span>
        </footer>
      </div>
    </div>
  );
};
