import React, { useState } from 'react';
import {
  CheckCircle2,
  CloudOff,
  Delete,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole, ZETA_FOOTER_TEXT } from '../types';
import { GoogleSignInButton } from './GoogleSignInButton';

const REMEMBERED_PIN_KEY = 'tallercontrol_pro_remembered_pin_v1';

interface RememberedPinData {
  lastRole?: UserRole;
  pins?: Partial<Record<UserRole, string>>;
}

function loadRememberedPinData(): RememberedPinData {
  try {
    const raw = localStorage.getItem(REMEMBERED_PIN_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as RememberedPinData;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveRememberedPinData(data: RememberedPinData): void {
  try {
    const hasAnyPin = Boolean(data.pins?.admin || data.pins?.mecanico);
    if (!hasAnyPin) {
      localStorage.removeItem(REMEMBERED_PIN_KEY);
    } else {
      localStorage.setItem(REMEMBERED_PIN_KEY, JSON.stringify(data));
    }
  } catch {
    // ignore storage errors
  }
}

export const LoginScreen: React.FC = () => {
  const {
    db,
    loginWithPin,
    theme,
    toggleTheme,
    googleConnected,
    activationSheetPending,
    isOnline,
    isSyncing,
    pendingChanges,
    connectGoogle,
  } = useApp();

  const [initialData] = useState<RememberedPinData>(() => loadRememberedPinData());
  const initialRole: UserRole =
    initialData.lastRole === 'mecanico' && initialData.pins?.mecanico
      ? 'mecanico'
      : initialData.lastRole === 'admin' && initialData.pins?.admin
        ? 'admin'
        : initialData.pins?.mecanico && !initialData.pins?.admin
          ? 'mecanico'
          : 'admin';

  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [pin, setPin] = useState<string>(() => initialData.pins?.[initialRole] || '');
  const [rememberPin, setRememberPin] = useState<boolean>(() =>
    Boolean(initialData.pins?.[initialRole])
  );
  const [hasSavedForRole, setHasSavedForRole] = useState<boolean>(() =>
    Boolean(initialData.pins?.[initialRole])
  );
  const [error, setError] = useState('');
  const [imgError, setImgError] = useState(false);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const hasWorkshopLogo = Boolean(db.settings.logoDataUrl);

  const handleSelectRole = (nextRole: UserRole) => {
    const stored = loadRememberedPinData();
    const savedPin = stored.pins?.[nextRole] || '';
    setSelectedRole(nextRole);
    setPin(savedPin);
    setRememberPin(Boolean(savedPin));
    setHasSavedForRole(Boolean(savedPin));
    setError('');
  };

  const handleForgetSavedPin = () => {
    const stored = loadRememberedPinData();
    const nextPins = { ...(stored.pins || {}) };
    delete nextPins[selectedRole];
    saveRememberedPinData({ ...stored, pins: nextPins });
    setPin('');
    setRememberPin(false);
    setHasSavedForRole(false);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginWithPin(pin, selectedRole);
    if (!res.ok) {
      if (hasSavedForRole) {
        const stored = loadRememberedPinData();
        const nextPins = { ...(stored.pins || {}) };
        delete nextPins[selectedRole];
        saveRememberedPinData({ ...stored, pins: nextPins });
        setHasSavedForRole(false);
        setRememberPin(false);
      }
      setError(res.error || 'PIN incorrecto.');
      setPin('');
      return;
    }

    const stored = loadRememberedPinData();
    const nextPins = { ...(stored.pins || {}) };
    if (rememberPin) {
      nextPins[selectedRole] = pin.trim();
      saveRememberedPinData({ lastRole: selectedRole, pins: nextPins });
    } else {
      delete nextPins[selectedRole];
      saveRememberedPinData({ ...stored, pins: nextPins });
    }
  };

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    try {
      await connectGoogle();
    } finally {
      setConnectingGoogle(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (pin.length >= 8) return;
    setError('');
    setPin((p) => p + digit);
  };

  const removeDigit = () => {
    setError('');
    setPin((p) => p.slice(0, -1));
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Left Visual Column (Desktop) */}
      <div className="relative hidden lg:flex lg:w-1/2 xl:w-[54%] bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src="/src/assets/images/workshop_bay_hero_1795479540267.jpg"
            alt="Taller mecánico profesional de autos y motos"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/25" />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          <div className="flex items-center gap-3">
            {hasWorkshopLogo ? (
              <div className="flex h-12 items-center rounded-lg bg-white/95 px-2.5 py-1.5 shadow-sm">
                <img
                  src={db.settings.logoDataUrl}
                  alt={`Logo ${db.settings.workshopName}`}
                  referrerPolicy="no-referrer"
                  className="h-9 w-auto max-w-[140px] object-contain"
                />
              </div>
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-600 text-white">
                <Wrench className="h-5 w-5" />
              </div>
            )}
            <span className="text-lg font-bold tracking-tight">TallerControl Pro</span>
          </div>

          <div className="max-w-lg">
            <p className="text-sm font-medium text-amber-400">
              {db.settings.workshopName
                ? `Gestión de Taller - ${db.settings.workshopName}`
                : 'Gestión de Taller'}
            </p>
            <h2 className="mt-2 text-3xl xl:text-4xl font-bold leading-tight tracking-tight text-balance">
              Control Técnico, Turnos, Legajos, Métricas y mucho más en un solo lugar
            </h2>
          </div>

          <div className="text-xs text-slate-300">
            {ZETA_FOOTER_TEXT}
          </div>
        </div>
      </div>

      {/* Right Login Panel */}
      <div className="flex flex-1 flex-col justify-between p-6 sm:p-10 lg:p-12 bg-white dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            {hasWorkshopLogo ? (
              <div className="flex h-10 items-center rounded-lg bg-white border border-slate-200 px-2 py-1 shrink-0">
                <img
                  src={db.settings.logoDataUrl}
                  alt={`Logo ${db.settings.workshopName}`}
                  referrerPolicy="no-referrer"
                  className="h-7 w-auto max-w-[110px] object-contain"
                />
              </div>
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white shrink-0">
                <Wrench className="h-4 w-4" />
              </div>
            )}
            <span className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              TallerControl Pro
            </span>
          </div>
          <div className="hidden lg:block text-sm font-semibold text-slate-700 dark:text-slate-300 truncate">
            {db.settings.workshopName}
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Cambiar tema claro u oscuro"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            <span>{theme === 'light' ? 'Modo oscuro' : 'Modo claro'}</span>
          </button>
        </div>

        <div className="mx-auto w-full max-w-md py-6">
          {/* Workshop Logo Showcase on Startup Screen when uploaded in Ajustes */}
          {hasWorkshopLogo && (
            <div className="mb-5 flex items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-3.5">
              <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-white p-1.5 border border-slate-200">
                <img
                  src={db.settings.logoDataUrl}
                  alt={`Logo ${db.settings.workshopName}`}
                  referrerPolicy="no-referrer"
                  className="max-h-11 max-w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {db.settings.workshopName}
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-400 truncate">
                  {db.settings.locality || 'TallerControl Pro'}
                </div>
              </div>
            </div>
          )}

          <div className="mb-5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
              Sistema de Gestión
            </h1>
            <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
              Conectate con Google para respaldar automáticamente en la nube e ingresá tu PIN.
            </p>
          </div>

          {/* Highlighted Google Cloud Backup Status Card */}
          {!isOnline ? (
            <div className="mb-5 rounded-xl border-2 border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 px-4 py-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>Sin conexión a internet — Modo local activo</span>
              </div>
              <p className="text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                {pendingChanges > 0
                  ? `Hay ${pendingChanges} cambio(s) pendientes que se respaldarán automáticamente en Google apenas se restablezca la conexión.`
                  : 'Podés trabajar con normalidad; los cambios se respaldarán automáticamente en Google apenas vuelva la conexión.'}
              </p>
            </div>
          ) : googleConnected ? (
            <div className="mb-5 rounded-xl border-2 border-emerald-500 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3.5 space-y-1">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                {isSyncing ? (
                  <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-emerald-700 dark:text-emerald-400" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>
                  {isSyncing
                    ? 'Conectado con Google · Respaldando cambios...'
                    : 'Conectado con Google · Respaldo automático activo'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                {pendingChanges > 0
                  ? `Respaldando ${pendingChanges} cambio(s) pendiente(s) en la nube (Sheets, Calendar y Drive).`
                  : 'Cada cambio que realices se guardará automáticamente en Google Sheets, Calendar y Drive.'}
              </p>
            </div>
          ) : (
            <div className="mb-5 rounded-xl border-2 border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 px-4 py-3.5 space-y-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 dark:text-amber-200">
                  <CloudOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                  <span>
                    {activationSheetPending
                      ? 'Enlace de activación del taller detectado'
                      : 'Importante: Conectate con Google para respaldar en la nube'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200/90">
                  {activationSheetPending
                    ? 'Tocá "Conectar con Google" con el Gmail del taller para descargar automáticamente su logo, rubros habilitados, clientes, turnos e historial.'
                    : 'Iniciá sesión antes de empezar para que cada orden, cliente y movimiento se respalde automáticamente en Google. Sin conexión, los datos quedan solo en este equipo.'}
                </p>
                {pendingChanges > 0 && (
                  <p className="text-xs font-bold text-amber-950 dark:text-amber-100 pt-0.5">
                    Tenés {pendingChanges} cambio(s) pendientes que se subirán automáticamente al conectarte.
                  </p>
                )}
              </div>
              <GoogleSignInButton
                onClick={() => void handleConnectGoogle()}
                disabled={connectingGoogle}
                label={connectingGoogle ? 'Conectando...' : 'Conectar con Google'}
                className="w-full justify-center"
              />
            </div>
          )}

          {/* Role Segmented Switch */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => handleSelectRole('admin')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition-all whitespace-nowrap ${
                selectedRole === 'admin'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>Administrador</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectRole('mecanico')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-sm font-semibold transition-all whitespace-nowrap ${
                selectedRole === 'mecanico'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              <span>Mecánico / Técnico</span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="pin-input"
                className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                PIN de acceso ({selectedRole === 'admin' ? 'Administrador' : 'Mecánico / Técnico'})
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 dark:text-slate-400" />
                <input
                  id="pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={pin}
                  onChange={(e) => {
                    setError('');
                    setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 8));
                  }}
                  placeholder="Ingresá tu PIN"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-4 py-3 font-mono text-lg tracking-[0.35em] text-slate-900 dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:text-slate-500 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
                />
              </div>
              {error && (
                <p className="mt-2 text-sm font-medium text-red-700 dark:text-red-400">
                  {error}
                </p>
              )}

              {/* Remember PIN option for current device */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberPin}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setRememberPin(checked);
                      if (!checked && hasSavedForRole) {
                        const stored = loadRememberedPinData();
                        const nextPins = { ...(stored.pins || {}) };
                        delete nextPins[selectedRole];
                        saveRememberedPinData({ ...stored, pins: nextPins });
                        setHasSavedForRole(false);
                      }
                    }}
                    className="h-4 w-4 rounded accent-amber-600"
                  />
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Recordar clave en este dispositivo
                  </span>
                </label>
                {hasSavedForRole && (
                  <button
                    type="button"
                    onClick={handleForgetSavedPin}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:underline whitespace-nowrap"
                  >
                    Olvidar clave
                  </button>
                )}
              </div>
            </div>

            {/* Tactile Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendDigit(digit)}
                  className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPin('');
                  setError('');
                }}
                className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-11 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.98] transition-all"
              >
                0
              </button>
              <button
                type="button"
                onClick={removeDigit}
                aria-label="Borrar último dígito"
                className="h-11 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Delete className="h-5 w-5" />
              </button>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-amber-600 hover:bg-amber-700 px-5 py-3 text-sm font-bold text-white transition-colors shadow-xs"
            >
              Ingresar al Sistema
            </button>
          </form>
        </div>

        <footer className="text-xs text-slate-700 dark:text-slate-400 lg:hidden text-center">
          {ZETA_FOOTER_TEXT}
        </footer>
        <div className="hidden lg:block text-xs text-slate-600 dark:text-slate-400">
          TallerControl Pro · Acceso seguro por PIN
        </div>
      </div>
    </div>
  );
};
