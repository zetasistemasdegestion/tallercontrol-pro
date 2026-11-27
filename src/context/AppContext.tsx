import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ADMISSION_RETENTION_YEARS,
  AppDatabase,
  Appointment,
  ModuleId,
  normalizeRubrosWithDefaults,
  UserRole,
  Vehicle,
  VehicleAdmission,
  WorkReport,
  WorkshopSettings,
} from '../types';
import { createInitialDatabase } from '../data/seedData';
import {
  clearAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from '../services/googleAuth';
import {
  createWorkshopSpreadsheet,
  extractSpreadsheetId,
  loadAllFromGoogleSheets,
  saveAllToGoogleSheets,
} from '../services/googleSheets';
import { ConfirmModal, ConfirmOptions } from '../components/ConfirmModal';
import { createDriveFolder } from '../services/googleDrive';
import {
  ensureYearInCorrelativeCode,
  formatDateES,
  getMaxAdmissionNumber,
  getMaxCorrelativeNumber,
} from '../utils/formatters';

const DB_STORAGE_KEY = 'tallercontrol_pro_db_v1';
const PENDING_STORAGE_KEY = 'tallercontrol_pro_pending_v1';
const LAST_SYNC_STORAGE_KEY = 'tallercontrol_pro_last_sync_v1';
const THEME_STORAGE_KEY = 'tallercontrol_pro_theme_v1';
const SESSION_ROLE_KEY = 'tallercontrol_pro_role_v1';
const AUTOSYNC_MIGRATION_KEY = 'tallercontrol_autosync_default_v2';

export function purgeExpiredAdmissions(
  admissions: VehicleAdmission[],
  vehicles: Vehicle[]
): { admissions: VehicleAdmission[]; vehicles: Vehicle[]; purgedTotal: number } {
  const now = new Date();
  const cutoffDate = new Date(
    now.getFullYear() - ADMISSION_RETENTION_YEARS,
    now.getMonth(),
    now.getDate()
  );
  const cutoffIso = cutoffDate.toISOString().split('T')[0];
  const todayIso = now.toISOString().split('T')[0];

  const activeAdmissions: VehicleAdmission[] = [];
  const purgedByVehicleId = new Map<string, number>();
  let purgedTotal = 0;

  for (const adm of admissions) {
    const refDate = (adm.date || adm.createdAtIso || '').slice(0, 10);
    if (refDate && refDate < cutoffIso) {
      purgedTotal++;
      if (adm.vehicleId) {
        purgedByVehicleId.set(adm.vehicleId, (purgedByVehicleId.get(adm.vehicleId) || 0) + 1);
      }
    } else {
      activeAdmissions.push(adm);
    }
  }

  if (purgedTotal === 0) {
    return { admissions, vehicles, purgedTotal: 0 };
  }

  const updatedVehicles = vehicles.map((v) => {
    const extraPurged = purgedByVehicleId.get(v.id) || 0;
    if (extraPurged <= 0) return v;
    return {
      ...v,
      purgedAdmissionsCount: (v.purgedAdmissionsCount || 0) + extraPurged,
      lastPurgedAdmissionDate: todayIso,
    };
  });

  return {
    admissions: activeAdmissions,
    vehicles: updatedVehicles,
    purgedTotal,
  };
}

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  db: AppDatabase;
  role: UserRole | null;
  activeModule: ModuleId;
  setActiveModule: (mod: ModuleId) => void;
  vehicleClientFilter: string;
  setVehicleClientFilter: (clientId: string) => void;
  navigateToClientVehicles: (clientId: string) => void;
  pendingReportAppointment: Appointment | null;
  startReportFromAppointment: (apt: Appointment) => void;
  clearPendingReportAppointment: () => void;
  markReportIssuedToClient: (report: WorkReport) => void;
  loginWithPin: (pin: string, preferredRole?: UserRole) => { ok: boolean; role?: UserRole; error?: string };
  logoutRole: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  updateDb: (updater: (prev: AppDatabase) => AppDatabase, trackPending?: boolean) => void;
  updateSettings: (updater: (prev: WorkshopSettings) => WorkshopSettings) => void;
  pendingChanges: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  isOnline: boolean;
  syncError: string | null;
  googleConnected: boolean;
  googleEmail: string | null;
  activationSheetPending: boolean;
  connectGoogle: () => Promise<boolean>;
  disconnectGoogle: () => Promise<void>;
  backupToSheets: () => Promise<void>;
  restoreFromSheets: () => Promise<void>;
  syncFromSheetsNow: () => Promise<void>;
  resetForNewWorkshop: () => Promise<void>;
  createNewSheet: () => Promise<void>;
  createReportsFolder: () => Promise<void>;
  createAdmissionsFolder: () => Promise<void>;
  requestConfirm: (options: ConfirmOptions) => Promise<boolean>;
  notify: (type: ToastMessage['type'], text: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readActivationSheetFromUrl(): string {
  try {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('sheet') || params.get('sheetId') || params.get('s') || '';
    return raw.trim() ? extractSpreadsheetId(raw) : '';
  } catch {
    return '';
  }
}

function clearActivationSheetFromUrl(): void {
  try {
    if (typeof window === 'undefined' || !window.location.search) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('sheet') && !params.has('sheetId') && !params.has('s')) return;
    params.delete('sheet');
    params.delete('sheetId');
    params.delete('s');
    const qs = params.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash || ''}`;
    window.history.replaceState({}, '', nextUrl);
  } catch {
    // ignore history errors
  }
}

function loadStoredDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return createInitialDatabase();
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    const initial = createInitialDatabase();
    const storedRubros = parsed.settings?.rubros || initial.settings.rubros;
    // Ensure newly introduced built-in rubros and updated checklists (like the 49 categorized items in Mecánica General) are always available
    const mergedRubros = normalizeRubrosWithDefaults(storedRubros);

    // Upgrade any legacy OT-XXXX or PRE-XXXX numbers to include 2 digits for the year (OT-YY-XXXX / PRE-YY-XXXX)
    const reportNumberMap = new Map<string, string>();
    const loadedReports = (parsed.reports ?? initial.reports).map((r) => {
      const normalizedNumber = ensureYearInCorrelativeCode(r.number, 'OT', r.date);
      if (r.number && r.number !== normalizedNumber) {
        reportNumberMap.set(r.number, normalizedNumber);
      }
      return { ...r, number: normalizedNumber };
    });

    const loadedBudgets = (parsed.budgets ?? initial.budgets).map((b) => ({
      ...b,
      number: ensureYearInCorrelativeCode(b.number, 'PRE', b.date),
    }));

    const loadedAppointments = (parsed.appointments ?? initial.appointments).map((a) => {
      if (a.relatedReportNumber && reportNumberMap.has(a.relatedReportNumber)) {
        return { ...a, relatedReportNumber: reportNumberMap.get(a.relatedReportNumber) };
      }
      return a;
    });

    const rawAdmissions = parsed.admissions ?? initial.admissions ?? [];
    const rawVehicles = parsed.vehicles ?? initial.vehicles;
    const purgedResult = purgeExpiredAdmissions(rawAdmissions, rawVehicles);
    const loadedAdmissions = purgedResult.admissions;
    const loadedVehicles = purgedResult.vehicles;

    const storedLastOt =
      typeof parsed.settings?.lastWorkOrderNumber === 'number'
        ? parsed.settings.lastWorkOrderNumber
        : 0;
    const lastWorkOrderNumber = getMaxCorrelativeNumber(
      loadedReports.map((r) => r.number),
      storedLastOt
    );

    const storedLastBudget =
      typeof parsed.settings?.lastBudgetNumber === 'number'
        ? parsed.settings.lastBudgetNumber
        : 0;
    const lastBudgetNumber = getMaxCorrelativeNumber(
      loadedBudgets.map((b) => b.number),
      storedLastBudget
    );

    const storedLastAdmission =
      typeof parsed.settings?.lastAdmissionNumber === 'number'
        ? parsed.settings.lastAdmissionNumber
        : 0;
    const lastAdmissionNumber = getMaxAdmissionNumber(
      loadedAdmissions.map((a) => a.code),
      storedLastAdmission
    );

    const reportSeriesStartNumber =
      typeof parsed.settings?.reportSeriesStartNumber === 'number' &&
      parsed.settings.reportSeriesStartNumber >= 1
        ? Math.floor(parsed.settings.reportSeriesStartNumber)
        : 1;

    const budgetSeriesStartNumber =
      typeof parsed.settings?.budgetSeriesStartNumber === 'number' &&
      parsed.settings.budgetSeriesStartNumber >= 1
        ? Math.floor(parsed.settings.budgetSeriesStartNumber)
        : 1;

    let autoSyncOnChange = parsed.settings?.autoSyncOnChange ?? true;
    try {
      if (!localStorage.getItem(AUTOSYNC_MIGRATION_KEY)) {
        autoSyncOnChange = true;
        localStorage.setItem(AUTOSYNC_MIGRATION_KEY, '1');
      }
    } catch {
      // ignore storage access issues
    }
    let loadedClients = parsed.clients ?? initial.clients;
    const TEST_PUERTO_MADRYN_MIGRATION_KEY = 'tallercontrol_puerto_madryn_test_v4';
    try {
      if (!localStorage.getItem(TEST_PUERTO_MADRYN_MIGRATION_KEY)) {
        const madrynAddresses = [
          'Av. Hipólito Yrigoyen 240',
          'Bulevar Almirante Brown 850',
          '28 de Julio 410',
          'San Martín 150',
          'Domecq García 520',
        ];
        const madrynLats = [-42.7692, -42.7720, -42.7650, -42.7750, -42.7620];
        const madrynLngs = [-65.0385, -65.0350, -65.0420, -65.0300, -65.0450];
        loadedClients = loadedClients.map((c: any, index: number) => {
          const i = index % madrynLats.length;
          return {
            ...c,
            phone: '5492804399795',
            address: madrynAddresses[i],
            locality: 'Puerto Madryn, Chubut',
            lat: madrynLats[i],
            lng: madrynLngs[i],
            geocodeAttempted: true,
          };
        });
        localStorage.setItem(TEST_PUERTO_MADRYN_MIGRATION_KEY, '1');
      }
    } catch {
      // ignore
    }

    let loadedFinances = (parsed.finances ?? initial.finances).map((f) => {
      if (f.relatedReportNumber && reportNumberMap.has(f.relatedReportNumber)) {
        const mapped = reportNumberMap.get(f.relatedReportNumber)!;
        return {
          ...f,
          relatedReportNumber: mapped,
          description: f.description.replace(f.relatedReportNumber, mapped),
        };
      }
      return f;
    });

    // Reconcile all existing WorkReports into finances automatically so service income requires zero manual entry
    for (const rep of loadedReports) {
      if (rep.totalCost <= 0) continue;
      const existingIdx = loadedFinances.findIndex((f) => f.relatedReportNumber === rep.number);
      const veh = loadedVehicles.find((v) => v.id === rep.vehicleId);
      const cli = loadedClients.find((c) => c.id === rep.clientId);
      const vehLabel = veh ? `${veh.brand} ${veh.model} (${veh.plate})` : 'Vehículo';
      const cliLabel = cli?.name ? ` (${cli.name})` : '';
      const autoDesc = `Servicio Técnico ${rep.number} — ${vehLabel}${cliLabel}`;
      const primaryRubro = rep.rubros[0] || 'mecanica_general';

      if (existingIdx >= 0) {
        const prevFin = loadedFinances[existingIdx];
        loadedFinances[existingIdx] = {
          ...prevFin,
          date: rep.date,
          type: 'Ingreso',
          category: 'Servicio Técnico Brindado (OT)',
          rubroId: primaryRubro,
          paymentMethod: rep.paymentMethod || prevFin.paymentMethod || 'Transferencia',
          amount: rep.totalCost,
        };
      } else {
        loadedFinances = [
          {
            id: `fin-auto-${rep.number}`,
            date: rep.date,
            type: 'Ingreso',
            category: 'Servicio Técnico Brindado (OT)',
            rubroId: primaryRubro,
            paymentMethod: rep.paymentMethod || 'Transferencia',
            description: autoDesc,
            amount: rep.totalCost,
            relatedReportNumber: rep.number,
          },
          ...loadedFinances,
        ];
      }
    }

    let loadedSettings = {
      ...initial.settings,
      ...(parsed.settings || {}),
      autoSyncOnChange,
      rubros: mergedRubros,
      lastWorkOrderNumber,
      lastBudgetNumber,
      lastAdmissionNumber,
      reportSeriesStartNumber,
      budgetSeriesStartNumber,
    };

    try {
      if (!localStorage.getItem(TEST_PUERTO_MADRYN_MIGRATION_KEY + '_settings')) {
        loadedSettings = {
          ...loadedSettings,
          workshopName: 'Taller Nuevo · TallerControl Pro',
          address: 'Av. Roca 750',
          locality: 'Puerto Madryn, Chubut',
          phone: '5492804399795',
          lat: -42.7692,
          lng: -65.0385,
          geocodedAddress: 'Av. Roca 750, Puerto Madryn, Chubut, Argentina',
        };
        localStorage.setItem(TEST_PUERTO_MADRYN_MIGRATION_KEY + '_settings', '1');
      }
    } catch {
      // ignore
    }

    return {
      clients: loadedClients,
      vehicles: loadedVehicles,
      appointments: loadedAppointments,
      reports: loadedReports,
      budgets: loadedBudgets,
      finances: loadedFinances,
      suppliers: parsed.suppliers ?? initial.suppliers,
      admissions: loadedAdmissions,
      settings: loadedSettings,
    };
  } catch {
    return createInitialDatabase();
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialActivationSheet] = useState<string>(() => readActivationSheetFromUrl());
  const [activationSheetId, setActivationSheetId] = useState<string>(initialActivationSheet);
  const [db, setDb] = useState<AppDatabase>(() => {
    const base = loadStoredDatabase();
    if (initialActivationSheet) {
      const currentId = extractSpreadsheetId(base.settings.googleSheetId || '');
      if (currentId !== initialActivationSheet) {
        return {
          ...base,
          settings: {
            ...base.settings,
            googleSheetId: initialActivationSheet,
          },
        };
      }
    }
    return base;
  });
  const [role, setRole] = useState<UserRole | null>(() => {
    const saved = sessionStorage.getItem(SESSION_ROLE_KEY);
    return saved === 'admin' || saved === 'mecanico' ? saved : null;
  });
  const [activeModule, setActiveModuleState] = useState<ModuleId>('inicio');
  const [vehicleClientFilter, setVehicleClientFilter] = useState<string>('');
  const [pendingReportAppointment, setPendingReportAppointment] = useState<Appointment | null>(null);
  const [pendingChanges, setPendingChanges] = useState<number>(() => {
    if (initialActivationSheet) return 0;
    const raw = localStorage.getItem(PENDING_STORAGE_KEY);
    return raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() =>
    localStorage.getItem(LAST_SYNC_STORAGE_KEY)
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [changeVersion, setChangeVersion] = useState<number>(0);

  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);

  const latestDbRef = useRef<AppDatabase>(db);
  const changeVersionRef = useRef<number>(changeVersion);
  const pendingChangesRef = useRef<number>(pendingChanges);
  const googleConnectedRef = useRef<boolean>(googleConnected);
  const notifyRecoverySyncRef = useRef<boolean>(false);
  const autoSyncInFlightRef = useRef<boolean>(false);
  const autoPullInFlightRef = useRef<boolean>(false);
  const hasAutoPulledSessionRef = useRef<boolean>(false);
  const autoSyncTimerRef = useRef<number | null>(null);
  const failedVersionRef = useRef<number | null>(null);

  useEffect(() => {
    latestDbRef.current = db;
  }, [db]);

  useEffect(() => {
    changeVersionRef.current = changeVersion;
  }, [changeVersion]);

  useEffect(() => {
    pendingChangesRef.current = pendingChanges;
  }, [pendingChanges]);

  useEffect(() => {
    googleConnectedRef.current = googleConnected;
  }, [googleConnected]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  // Sync HTML .dark class cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // Persist DB locally
  useEffect(() => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors gracefully
    }
  }, [db]);

  useEffect(() => {
    localStorage.setItem(PENDING_STORAGE_KEY, String(pendingChanges));
  }, [pendingChanges]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Track browser online / offline connectivity
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSyncError(null);
      failedVersionRef.current = null;
      const queued = pendingChangesRef.current;
      if (queued > 0) {
        notifyRecoverySyncRef.current = true;
        if (googleConnectedRef.current) {
          notify(
            'info',
            `Conexión restablecida. Respaldando automáticamente ${queued} cambio(s) pendiente(s) en la nube...`
          );
        } else {
          notify(
            'info',
            `Conexión restablecida. Conectate con Google para subir automáticamente ${queued} cambio(s) guardado(s).`
          );
        }
      } else {
        notify('info', 'Conexión a internet restablecida.');
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      notifyRecoverySyncRef.current = true;
      notify(
        'error',
        'Sin conexión a internet. Seguí trabajando tranquilo: todo se guarda en el equipo y se subirá solo al volver la señal.'
      );
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify]);

  // Initialize Firebase Google Auth listener
  useEffect(() => {
    const unsub = initGoogleAuth(
      (user, _token, email) => {
        setGoogleConnected(true);
        setGoogleEmail(email || user.email || null);
        setSyncError(null);
        failedVersionRef.current = null;
      },
      () => {
        hasAutoPulledSessionRef.current = false;
        setGoogleConnected(false);
        setGoogleEmail(null);
      }
    );
    return () => unsub();
  }, []);

  const requestConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmResult = (accepted: boolean) => {
    if (confirmState) {
      confirmState.resolve(accepted);
      setConfirmState(null);
    }
  };

  const setActiveModule = useCallback(
    (mod: ModuleId) => {
      if (mod === 'ajustes' && role !== 'admin') {
        notify('error', 'El módulo Ajustes es exclusivo para el rol Administrador.');
        return;
      }
      setActiveModuleState(mod);
    },
    [role, notify]
  );

  const navigateToClientVehicles = useCallback((clientId: string) => {
    setVehicleClientFilter(clientId);
    setActiveModuleState('vehiculos');
  }, []);

  const startReportFromAppointment = useCallback((apt: Appointment) => {
    setPendingReportAppointment(apt);
    setActiveModuleState('reportes');
  }, []);

  const clearPendingReportAppointment = useCallback(() => {
    setPendingReportAppointment(null);
  }, []);

  const loginWithPin = useCallback(
    (pin: string, preferredRole?: UserRole): { ok: boolean; role?: UserRole; error?: string } => {
      const cleaned = pin.trim();
      const adminPin = db.settings.adminPin || '1234';
      const mechanicPin = db.settings.mechanicPin || '0000';

      if (preferredRole === 'admin') {
        if (cleaned === adminPin) {
          setRole('admin');
          sessionStorage.setItem(SESSION_ROLE_KEY, 'admin');
          setActiveModuleState('inicio');
          return { ok: true, role: 'admin' };
        }
        return { ok: false, error: 'PIN de Administrador incorrecto.' };
      }

      if (preferredRole === 'mecanico') {
        if (cleaned === mechanicPin) {
          setRole('mecanico');
          sessionStorage.setItem(SESSION_ROLE_KEY, 'mecanico');
          setActiveModuleState('inicio');
          return { ok: true, role: 'mecanico' };
        }
        return { ok: false, error: 'PIN de Mecánico / Técnico incorrecto.' };
      }

      if (cleaned === adminPin) {
        setRole('admin');
        sessionStorage.setItem(SESSION_ROLE_KEY, 'admin');
        setActiveModuleState('inicio');
        return { ok: true, role: 'admin' };
      }
      if (cleaned === mechanicPin) {
        setRole('mecanico');
        sessionStorage.setItem(SESSION_ROLE_KEY, 'mecanico');
        setActiveModuleState('inicio');
        return { ok: true, role: 'mecanico' };
      }
      return { ok: false, error: 'PIN inválido. Verificá tu clave de acceso.' };
    },
    [db.settings.adminPin, db.settings.mechanicPin]
  );

  const logoutRole = useCallback(() => {
    setRole(null);
    sessionStorage.removeItem(SESSION_ROLE_KEY);
    setActiveModuleState('inicio');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const connectGoogle = useCallback(async (): Promise<boolean> => {
    try {
      const result = await googleSignIn();
      setGoogleConnected(true);
      setGoogleEmail(result.email || result.user.email || null);
      notify('success', 'Cuenta de Google Workspace conectada correctamente.');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      notify('error', msg);
      return false;
    }
  }, [notify]);

  const disconnectGoogle = useCallback(async () => {
    if (role !== 'admin') return;
    const confirmed = await requestConfirm({
      title: 'Desconectar cuenta de Google',
      description:
        'Se cerrará la sesión de Google Workspace en este navegador. Los datos locales seguirán disponibles en caché.',
      confirmLabel: 'Cerrar sesión Google',
      destructive: true,
    });
    if (!confirmed) return;
    await googleSignOut();
    hasAutoPulledSessionRef.current = false;
    setGoogleConnected(false);
    setGoogleEmail(null);
    notify('info', 'Sesión de Google Workspace desconectada.');
  }, [role, requestConfirm, notify]);

  const runSilentAutoBackup = useCallback(async () => {
    const targetDb = latestDbRef.current;
    const sheetId = targetDb.settings.googleSheetId.trim();
    if (
      !sheetId ||
      !googleConnected ||
      !isOnline ||
      !targetDb.settings.autoSyncOnChange ||
      activationSheetId
    ) {
      return;
    }
    if (autoSyncInFlightRef.current || autoPullInFlightRef.current) return;

    const snapshotVersion = changeVersionRef.current;
    autoSyncInFlightRef.current = true;
    setIsSyncing(true);
    setSyncError(null);

    try {
      await saveAllToGoogleSheets(sheetId, targetDb);
      const now = new Date().toISOString();
      setLastSyncedAt(now);
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
      failedVersionRef.current = null;

      if (changeVersionRef.current === snapshotVersion) {
        setPendingChanges(0);
        if (notifyRecoverySyncRef.current) {
          notifyRecoverySyncRef.current = false;
          notify(
            'success',
            'Nube actualizada: todos los cambios pendientes quedaron respaldados en Google Sheets.'
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al respaldar automáticamente.';
      const isNetworkIssue =
        !navigator.onLine ||
        msg.toLowerCase().includes('failed to fetch') ||
        msg.toLowerCase().includes('network');

      if (msg.includes('(401)')) {
        clearAccessToken();
        setGoogleConnected(false);
        notifyRecoverySyncRef.current = true;
        setSyncError('La sesión de Google venció. Volvé a conectarte para subir los cambios pendientes.');
      } else if (isNetworkIssue) {
        setIsOnline(false);
        notifyRecoverySyncRef.current = true;
        setSyncError('Sin conexión. Los cambios se respaldarán automáticamente al restablecerse.');
      } else {
        failedVersionRef.current = snapshotVersion;
        setSyncError(msg);
      }
    } finally {
      autoSyncInFlightRef.current = false;
      setIsSyncing(false);

      // If newer local edits arrived while the sync was in flight, schedule another pass
      if (
        changeVersionRef.current !== snapshotVersion &&
        navigator.onLine &&
        googleConnected &&
        latestDbRef.current.settings.autoSyncOnChange &&
        latestDbRef.current.settings.googleSheetId.trim()
      ) {
        if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = window.setTimeout(() => {
          void runSilentAutoBackup();
        }, 1200);
      }
    }
  }, [googleConnected, isOnline, activationSheetId, notify]);

  // Automatically sync pending changes whenever online + Google connected + autoSync enabled
  useEffect(() => {
    if (
      pendingChanges <= 0 ||
      !db.settings.autoSyncOnChange ||
      !googleConnected ||
      !isOnline ||
      !db.settings.googleSheetId.trim() ||
      Boolean(activationSheetId)
    ) {
      return;
    }
    if (failedVersionRef.current === changeVersion) {
      return;
    }

    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      void runSilentAutoBackup();
    }, 1400);

    return () => {
      if (autoSyncTimerRef.current) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [
    pendingChanges,
    changeVersion,
    db.settings.autoSyncOnChange,
    db.settings.googleSheetId,
    googleConnected,
    isOnline,
    activationSheetId,
    runSilentAutoBackup,
  ]);

  // Reset error pause if the user updates the Sheet ID or reconnects Google
  useEffect(() => {
    failedVersionRef.current = null;
    setSyncError(null);
  }, [db.settings.googleSheetId, googleConnected]);

  // Automatically pull latest workshop data from Google Sheets when connecting (PC <-> Mobile sync & ?sheet= activation)
  useEffect(() => {
    const targetSheetId = extractSpreadsheetId(activationSheetId || db.settings.googleSheetId || '');
    if (
      !googleConnected ||
      !isOnline ||
      !targetSheetId ||
      hasAutoPulledSessionRef.current ||
      autoPullInFlightRef.current ||
      autoSyncInFlightRef.current
    ) {
      return;
    }
    // Never overwrite unsaved offline edits unless an explicit activation link was opened
    if (!activationSheetId && pendingChanges > 0) {
      hasAutoPulledSessionRef.current = true;
      return;
    }

    hasAutoPulledSessionRef.current = true;
    autoPullInFlightRef.current = true;
    setIsSyncing(true);
    setSyncError(null);

    const baseForPull: AppDatabase = activationSheetId
      ? {
          ...createInitialDatabase(),
          settings: {
            ...createInitialDatabase().settings,
            logoDataUrl: '',
            signatureDataUrl: '',
            googleSheetId: targetSheetId,
          },
        }
      : latestDbRef.current;

    void loadAllFromGoogleSheets(targetSheetId, baseForPull)
      .then((loaded) => {
        const purged = purgeExpiredAdmissions(loaded.admissions || [], loaded.vehicles);
        setDb({
          ...loaded,
          admissions: purged.admissions,
          vehicles: purged.vehicles,
        });
        const now = new Date().toISOString();
        setPendingChanges(0);
        setLastSyncedAt(now);
        localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
        if (activationSheetId) {
          setActivationSheetId('');
          clearActivationSheetFromUrl();
          notify(
            'success',
            `Taller "${loaded.settings.workshopName}" activado y sincronizado desde la nube.`
          );
        } else {
          notify('info', 'Datos actualizados automáticamente desde Google Sheets.');
        }
      })
      .catch((err) => {
        const msg =
          err instanceof Error ? err.message : 'No se pudo sincronizar automáticamente desde Google Sheets.';
        if (msg.includes('(401)')) {
          clearAccessToken();
          setGoogleConnected(false);
          hasAutoPulledSessionRef.current = false;
        }
        setSyncError(msg);
      })
      .finally(() => {
        autoPullInFlightRef.current = false;
        setIsSyncing(false);
      });
  }, [
    googleConnected,
    isOnline,
    activationSheetId,
    db.settings.googleSheetId,
    pendingChanges,
    notify,
  ]);

  const performBackupToSheets = useCallback(
    async (targetDb: AppDatabase) => {
      if (!navigator.onLine) {
        setIsOnline(false);
        notify(
          'info',
          'Sin conexión a internet. Los cambios quedaron guardados localmente y se respaldarán automáticamente al restablecerse la conexión.'
        );
        return;
      }
      const sheetId = targetDb.settings.googleSheetId;
      if (!sheetId.trim()) {
        notify('error', 'Configurá primero el ID de Google Sheets en Ajustes.');
        return;
      }
      if (!googleConnected) {
        const ok = await connectGoogle();
        if (!ok) return;
      }
      const confirmed = await requestConfirm({
        title: 'Respaldar datos en Google Sheets',
        description: `Se actualizarán las 8 hojas de la planilla configurada con ${targetDb.clients.length} clientes, ${targetDb.vehicles.length} vehículos, ${targetDb.appointments.length} turnos y ${targetDb.reports.length} reportes.`,
        confirmLabel: 'Confirmar respaldo',
      });
      if (!confirmed) return;

      setIsSyncing(true);
      setSyncError(null);
      try {
        await saveAllToGoogleSheets(sheetId, targetDb);
        const now = new Date().toISOString();
        setPendingChanges(0);
        failedVersionRef.current = null;
        setLastSyncedAt(now);
        localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
        notify('success', 'Respaldo completado en Google Sheets.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al respaldar en Google Sheets.';
        setSyncError(msg);
        notify('error', msg);
      } finally {
        setIsSyncing(false);
      }
    },
    [googleConnected, connectGoogle, requestConfirm, notify]
  );

  const backupToSheets = useCallback(async () => {
    await performBackupToSheets(db);
  }, [performBackupToSheets, db]);

  const syncFromSheetsNow = useCallback(async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      notify('error', 'Sin conexión a internet para descargar desde la nube.');
      return;
    }
    const sheetId = extractSpreadsheetId(latestDbRef.current.settings.googleSheetId || '');
    if (!sheetId) {
      notify('error', 'Este dispositivo aún no tiene un ID de Planilla vinculado.');
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    if (pendingChanges > 0) {
      const confirmed = await requestConfirm({
        title: 'Descargar datos desde Google Sheets',
        description: `Hay ${pendingChanges} cambio(s) local(es) pendientes de subir. Si descargás ahora desde la nube, se reemplazarán esos cambios locales no respaldados. ¿Deseás continuar?`,
        confirmLabel: 'Descargar desde la nube',
        destructive: true,
      });
      if (!confirmed) return;
    }

    autoPullInFlightRef.current = true;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const loaded = await loadAllFromGoogleSheets(sheetId, latestDbRef.current);
      const purged = purgeExpiredAdmissions(loaded.admissions || [], loaded.vehicles);
      setDb({
        ...loaded,
        admissions: purged.admissions,
        vehicles: purged.vehicles,
      });
      const now = new Date().toISOString();
      setPendingChanges(0);
      failedVersionRef.current = null;
      setLastSyncedAt(now);
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
      notify('success', 'Sincronizado: datos actualizados desde Google Sheets.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al actualizar desde Google Sheets.';
      setSyncError(msg);
      notify('error', msg);
    } finally {
      autoPullInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [googleConnected, connectGoogle, pendingChanges, requestConfirm, notify]);

  const resetForNewWorkshop = useCallback(async () => {
    const confirmed = await requestConfirm({
      title: 'Preparar alta de otro taller en este navegador',
      description:
        'Se limpiará la caché local de este navegador para configurar un taller nuevo desde cero. Los datos ya respaldados en Google Sheets y Drive del taller anterior quedan intactos en la nube.',
      confirmLabel: 'Limpiar y preparar nuevo taller',
      destructive: true,
    });
    if (!confirmed) return;

    const fresh = createInitialDatabase();
    hasAutoPulledSessionRef.current = false;
    setActivationSheetId('');
    clearActivationSheetFromUrl();
    setDb(fresh);
    setPendingChanges(0);
    setLastSyncedAt(null);
    setSyncError(null);
    failedVersionRef.current = null;
    try {
      localStorage.removeItem(LAST_SYNC_STORAGE_KEY);
      localStorage.setItem(PENDING_STORAGE_KEY, '0');
    } catch {
      // ignore
    }
    notify('info', 'Navegador reiniciado listo para dar de alta un nuevo taller.');
  }, [requestConfirm, notify]);

  const restoreFromSheets = useCallback(async () => {
    if (!db.settings.googleSheetId.trim()) {
      notify('error', 'Configurá primero el ID o enlace de Google Sheets en Ajustes.');
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    const confirmed = await requestConfirm({
      title: 'Cargar datos desde Google Sheets',
      description:
        'Se importarán todas las tablas desde Google Sheets reemplazando el caché local actual. ¿Deseás continuar?',
      confirmLabel: 'Cargar desde la nube',
      destructive: true,
    });
    if (!confirmed) return;

    autoPullInFlightRef.current = true;
    setIsSyncing(true);
    try {
      const loaded = await loadAllFromGoogleSheets(db.settings.googleSheetId, db);
      const purged = purgeExpiredAdmissions(loaded.admissions || [], loaded.vehicles);
      setDb({
        ...loaded,
        admissions: purged.admissions,
        vehicles: purged.vehicles,
      });
      const now = new Date().toISOString();
      setPendingChanges(0);
      setLastSyncedAt(now);
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
      notify('success', 'Datos cargados correctamente desde Google Sheets.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al cargar desde Google Sheets.');
    } finally {
      autoPullInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [db, googleConnected, connectGoogle, requestConfirm, notify]);

  const createNewSheet = useCallback(async () => {
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    const confirmed = await requestConfirm({
      title: 'Crear nueva planilla de Google Sheets',
      description: `Se creará una planilla nueva en el Google Drive conectado titulada "TallerControl Pro — ${db.settings.workshopName}" con las 9 hojas estructuradas y se respaldarán los datos actuales.`,
      confirmLabel: 'Crear y sincronizar',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    try {
      const sheetId = await createWorkshopSpreadsheet(db.settings.workshopName);
      const updatedDb: AppDatabase = {
        ...db,
        settings: { ...db.settings, googleSheetId: sheetId },
      };
      setDb(updatedDb);
      await saveAllToGoogleSheets(sheetId, updatedDb);
      const now = new Date().toISOString();
      setPendingChanges(0);
      setLastSyncedAt(now);
      localStorage.setItem(LAST_SYNC_STORAGE_KEY, now);
      notify('success', 'Planilla creada y vinculada correctamente en Google Sheets.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo crear la planilla en Google Sheets.');
    } finally {
      setIsSyncing(false);
    }
  }, [db, googleConnected, connectGoogle, requestConfirm, notify]);

  const createReportsFolder = useCallback(async () => {
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    const folderTitle = `Reportes PDF — ${db.settings.workshopName || 'Taller'}`;
    const confirmed = await requestConfirm({
      title: 'Crear carpeta de Reportes en Google Drive',
      description: `Se creará la carpeta "${folderTitle}" en el Google Drive conectado y su ID quedará guardado automáticamente en Ajustes. Recordá compartirla como Editor con el Gmail del taller si la creás desde Zeta Sistemas.`,
      confirmLabel: 'Crear carpeta',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    try {
      const { folderId, name } = await createDriveFolder(folderTitle);
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, googleDriveFolderId: folderId },
      }));
      setPendingChanges((c) => c + 1);
      setChangeVersion((v) => v + 1);
      notify('success', `Carpeta "${name}" creada en Drive y vinculada (ID guardado).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo crear la carpeta en Google Drive.');
    } finally {
      setIsSyncing(false);
    }
  }, [db.settings.workshopName, googleConnected, connectGoogle, requestConfirm, notify]);

  const createAdmissionsFolder = useCallback(async () => {
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    const folderTitle = `ADMISION — ${db.settings.workshopName || 'Taller'}`;
    const confirmed = await requestConfirm({
      title: 'Crear carpeta de Admisión en Google Drive',
      description: `Se creará la carpeta "${folderTitle}" en el Google Drive conectado para almacenar las fotografías en calidad media y los PDF de Admisión de Vehículos, y su ID quedará guardado automáticamente en Ajustes.`,
      confirmLabel: 'Crear carpeta ADMISION',
    });
    if (!confirmed) return;

    setIsSyncing(true);
    try {
      const { folderId, name } = await createDriveFolder(folderTitle);
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, googleDriveAdmissionFolderId: folderId },
      }));
      setPendingChanges((c) => c + 1);
      setChangeVersion((v) => v + 1);
      notify('success', `Carpeta "${name}" creada en Drive y vinculada (ID guardado).`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo crear la carpeta ADMISION en Google Drive.');
    } finally {
      setIsSyncing(false);
    }
  }, [db.settings.workshopName, googleConnected, connectGoogle, requestConfirm, notify]);

  const updateDb = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase, trackPending = true) => {
      setDb((prev) => {
        const next = updater(prev);
        if (trackPending) {
          if (!navigator.onLine || !googleConnectedRef.current) {
            notifyRecoverySyncRef.current = true;
          }
          setPendingChanges((c) => c + 1);
          setChangeVersion((v) => v + 1);
        }
        return next;
      });
    },
    []
  );

  const updateSettings = useCallback(
    (updater: (prev: WorkshopSettings) => WorkshopSettings) => {
      updateDb((prev) => ({
        ...prev,
        settings: updater(prev.settings),
      }));
    },
    [updateDb]
  );

  const markReportIssuedToClient = useCallback(
    (report: WorkReport) => {
      const currentApts = latestDbRef.current.appointments;
      let targetApt: Appointment | undefined;
      if (report.appointmentId) {
        targetApt = currentApts.find((a) => a.id === report.appointmentId);
      }
      if (!targetApt) {
        // Fallback: match the most recent "Listo" appointment for this exact vehicle & client
        targetApt = [...currentApts]
          .filter(
            (a) =>
              a.vehicleId === report.vehicleId &&
              a.clientId === report.clientId &&
              a.status === 'Listo'
          )
          .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))[0];
      }
      if (!targetApt || targetApt.status === 'Entregado') return;

      const targetId = targetApt.id;
      const targetDate = targetApt.date;
      updateDb((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.id === targetId
            ? { ...a, status: 'Entregado', relatedReportNumber: report.number }
            : a
        ),
      }));
      notify(
        'success',
        `Reporte ${report.number} emitido · Turno del ${formatDateES(targetDate)} actualizado automáticamente a "Entregado".`
      );
    },
    [updateDb, notify]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      role,
      activeModule,
      setActiveModule,
      vehicleClientFilter,
      setVehicleClientFilter,
      navigateToClientVehicles,
      pendingReportAppointment,
      startReportFromAppointment,
      clearPendingReportAppointment,
      markReportIssuedToClient,
      loginWithPin,
      logoutRole,
      theme,
      toggleTheme,
      updateDb,
      updateSettings,
      pendingChanges,
      lastSyncedAt,
      isSyncing,
      isOnline,
      syncError,
      googleConnected,
      googleEmail,
      activationSheetPending: Boolean(activationSheetId),
      connectGoogle,
      disconnectGoogle,
      backupToSheets,
      restoreFromSheets,
      syncFromSheetsNow,
      resetForNewWorkshop,
      createNewSheet,
      createReportsFolder,
      createAdmissionsFolder,
      requestConfirm,
      notify,
    }),
    [
      db,
      role,
      activeModule,
      setActiveModule,
      vehicleClientFilter,
      setVehicleClientFilter,
      navigateToClientVehicles,
      pendingReportAppointment,
      startReportFromAppointment,
      clearPendingReportAppointment,
      markReportIssuedToClient,
      loginWithPin,
      logoutRole,
      theme,
      toggleTheme,
      updateDb,
      updateSettings,
      pendingChanges,
      lastSyncedAt,
      isSyncing,
      isOnline,
      syncError,
      googleConnected,
      googleEmail,
      activationSheetId,
      connectGoogle,
      disconnectGoogle,
      backupToSheets,
      restoreFromSheets,
      syncFromSheetsNow,
      resetForNewWorkshop,
      createNewSheet,
      createReportsFolder,
      createAdmissionsFolder,
      requestConfirm,
      notify,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {confirmState && (
        <ConfirmModal
          options={confirmState.options}
          onConfirm={() => handleConfirmResult(true)}
          onCancel={() => handleConfirmResult(false)}
        />
      )}
      {/* Accessible Toast Stack */}
      <div
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none no-print"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.type === 'success'
                ? 'bg-emerald-950 text-emerald-50 border-emerald-700'
                : t.type === 'error'
                  ? 'bg-red-950 text-red-50 border-red-700'
                  : 'bg-slate-900 text-slate-50 border-slate-700'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}
