import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CalendarClock,
  Car,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  CloudUpload,
  MessageCircle,
  RefreshCw,
  Users,
  WifiOff,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  formatDateES,
  formatNumber,
  getDaysDifference,
  openExternalLink,
} from '../utils/formatters';
import { GoogleSignInButton } from '../components/GoogleSignInButton';

export const InicioView: React.FC = () => {
  const {
    db,
    setActiveModule,
    pendingChanges,
    lastSyncedAt,
    isSyncing,
    isOnline,
    googleConnected,
    connectGoogle,
    backupToSheets,
  } = useApp();

  const [appointmentsOpen, setAppointmentsOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);

  const vehicleModeLabel =
    db.settings.vehicleMode === 'autos'
      ? 'Autos'
      : db.settings.vehicleMode === 'motos'
        ? 'Motos'
        : 'Autos y Motos';

  const enabledRubrosCount = db.settings.rubros.filter((r) => r.enabled).length;

  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  // Block 1: Turnos Programados (active, not delivered)
  const scheduledAppointments = useMemo(() => {
    return db.appointments
      .filter((a) => a.status !== 'Entregado')
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [db.appointments]);

  // KPI: Turnos para Hoy (active today + delivered today info)
  const todayAppointmentsStats = useMemo(() => {
    const todayAll = db.appointments.filter((a) => a.date === todayIso);
    const active = todayAll.filter((a) => a.status !== 'Entregado').length;
    const delivered = todayAll.filter((a) => a.status === 'Entregado').length;
    return { active, delivered, total: todayAll.length };
  }, [db.appointments, todayIso]);

  // KPI: Vehículos breakdown
  const vehicleCounts = useMemo(() => {
    let autos = 0;
    let motos = 0;
    for (const v of db.vehicles) {
      if (v.type === 'Moto') motos += 1;
      else autos += 1;
    }
    return { total: db.vehicles.length, autos, motos };
  }, [db.vehicles]);

  // Block 2: Recordatorios de Service Próximos (by date or km threshold, only vehicles with an assigned owner)
  const upcomingReminders = useMemo(() => {
    const daysThreshold = db.settings.reminderDaysThreshold || 30;
    const kmThreshold = db.settings.reminderKmThreshold || 1000;

    return db.vehicles
      .filter((v) => Boolean(v.clientId) && db.clients.some((c) => c.id === v.clientId))
      .map((v) => {
        const daysLeft = getDaysDifference(v.nextServiceDate);
        const kmLeft = (v.nextServiceKm || 0) - (v.currentKm || 0);
        const dueByDate = Boolean(v.nextServiceDate) && daysLeft <= daysThreshold;
        const dueByKm = v.nextServiceKm > 0 && kmLeft <= kmThreshold;
        const overdue = daysLeft < 0 || (v.nextServiceKm > 0 && kmLeft <= 0);
        return { vehicle: v, daysLeft, kmLeft, dueByDate, dueByKm, overdue };
      })
      .filter((item) => item.dueByDate || item.dueByKm)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [db.vehicles, db.clients, db.settings.reminderDaysThreshold, db.settings.reminderKmThreshold]);

  const overdueRemindersCount = useMemo(
    () => upcomingReminders.filter((r) => r.overdue).length,
    [upcomingReminders]
  );

  const handleSendReminderWhatsApp = (
    phone: string,
    clientName: string,
    plate: string,
    brand: string,
    model: string,
    nextDate: string,
    nextKm: number
  ) => {
    const body = `Hola ${clientName}, te escribimos desde ${db.settings.workshopName}. Te recordamos que tu ${brand} ${model} (patente ${plate}) tiene próximo service programado para el ${formatDateES(nextDate)} o a los ${formatNumber(nextKm)} km. ¿Querés coordinar un turno?`;
    const workshopFooter = buildWorkshopWhatsAppFooter(db.settings);
    const msg = workshopFooter ? `${body}\n\n${workshopFooter}` : body;
    openExternalLink(buildWhatsAppUrl(phone, msg));
  };

  return (
    <div className="space-y-6">
      {/* Clean Welcome Banner + Quick Google Sheets Backup */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4">
            {db.settings.logoDataUrl && (
              <div className="hidden sm:flex h-16 w-20 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-2">
                <img
                  src={db.settings.logoDataUrl}
                  alt={`Logo ${db.settings.workshopName}`}
                  referrerPolicy="no-referrer"
                  className="max-h-12 max-w-full object-contain"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                {vehicleModeLabel} · {enabledRubrosCount} rubros habilitados
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                Bienvenido a {db.settings.workshopName}
              </h2>

              {/* Highlighted Cloud Connection & Auto-Backup Status */}
              {!isOnline ? (
                <div className="inline-flex items-start gap-2 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3 py-2 text-xs font-semibold text-red-900 dark:text-red-200">
                  <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Sin conexión a internet.{' '}
                    {pendingChanges > 0
                      ? `Hay ${pendingChanges} cambio(s) pendientes que se respaldarán automáticamente en Google al restablecerse la conexión.`
                      : 'Los nuevos cambios se respaldarán automáticamente en Google cuando vuelva la conexión.'}
                  </span>
                </div>
              ) : googleConnected ? (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  {isSyncing ? (
                    <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>
                    {isSyncing
                      ? 'Conectado con Google · Respaldando cambios automáticamente...'
                      : pendingChanges > 0
                        ? `Conectado con Google · ${pendingChanges} cambio(s) en cola para respaldo automático.`
                        : `Conectado con Google · Respaldo automático activo${
                            lastSyncedAt
                              ? ` (Último respaldo: ${new Date(lastSyncedAt).toLocaleString('es-AR')})`
                              : ''
                          }`}
                  </span>
                </div>
              ) : (
                <div className="inline-flex items-start gap-2 rounded-lg border border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/60 px-3 py-2 text-xs font-semibold text-amber-950 dark:text-amber-200">
                  <CloudOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
                  <span>
                    Importante: conectate con Google para que cada cambio se respalde automáticamente en la nube.
                    {pendingChanges > 0
                      ? ` Tenés ${pendingChanges} cambio(s) pendientes sin respaldar.`
                      : ''}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {!googleConnected && (
              <GoogleSignInButton
                onClick={() => void connectGoogle()}
                label="Conectar con Google"
              />
            )}
            <button
              type="button"
              onClick={() => void backupToSheets()}
              disabled={isSyncing}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              {isSyncing ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <CloudUpload className="h-4 w-4" />
              )}
              <span>{isSyncing ? 'Respaldando...' : 'Respaldar en Google Sheets'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Summary Indicators Strip (Single-Elevation Container, 4 Interactive KPIs) */}
      <section
        aria-label="Indicadores generales del taller"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4">
          {/* KPI 1: Clientes Registrados */}
          <button
            type="button"
            onClick={() => setActiveModule('clientes')}
            className="group text-left p-5 border-b border-r lg:border-b-0 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Clientes Registrados
              </span>
              <Users className="h-4 w-4 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors shrink-0" />
            </div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatNumber(db.clients.length)}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Base de datos del taller
            </div>
          </button>

          {/* KPI 2: Vehículos Registrados */}
          <button
            type="button"
            onClick={() => setActiveModule('vehiculos')}
            className="group text-left p-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Vehículos Registrados
              </span>
              <Car className="h-4 w-4 text-slate-400 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors shrink-0" />
            </div>
            <div className="mt-2 font-mono text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatNumber(vehicleCounts.total)}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {formatNumber(vehicleCounts.autos)} autos · {formatNumber(vehicleCounts.motos)} motos
            </div>
          </button>

          {/* KPI 3: Turnos para Hoy */}
          <button
            type="button"
            onClick={() => setActiveModule('turnos')}
            className="group text-left p-5 border-r border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Turnos para Hoy
              </span>
              <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <div
              className={`mt-2 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums ${
                todayAppointmentsStats.active > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatNumber(todayAppointmentsStats.active)}
            </div>
            <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {todayAppointmentsStats.delivered > 0
                ? `${todayAppointmentsStats.delivered} entreg. hoy · ${scheduledAppointments.length} activos`
                : `${formatNumber(scheduledAppointments.length)} activos en agenda`}
            </div>
          </button>

          {/* KPI 4: Alertas / Recordatorios */}
          <button
            type="button"
            onClick={() => setActiveModule('recordatorios')}
            className="group text-left p-5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Alertas / Recordatorios
              </span>
              <BellRing
                className={`h-4 w-4 shrink-0 ${
                  overdueRemindersCount > 0
                    ? 'text-red-600 dark:text-red-400'
                    : upcomingReminders.length > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400'
                }`}
              />
            </div>
            <div
              className={`mt-2 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums ${
                overdueRemindersCount > 0
                  ? 'text-red-700 dark:text-red-400'
                  : upcomingReminders.length > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
              }`}
            >
              {formatNumber(upcomingReminders.length)}
            </div>
            <div
              className={`mt-1 text-xs tabular-nums ${
                overdueRemindersCount > 0
                  ? 'font-semibold text-red-700 dark:text-red-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {overdueRemindersCount > 0
                ? `${formatNumber(overdueRemindersCount)} vencido(s) por fecha/km`
                : upcomingReminders.length > 0
                  ? 'Services próximos a vencer'
                  : 'Sin alertas pendientes'}
            </div>
          </button>
        </div>
      </section>

      {/* Collapsible Detail Blocks: Turnos Programados & Recordatorios de Service Próximos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Collapsible Block 1: Turnos Programados */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
            <button
              type="button"
              onClick={() => setAppointmentsOpen((prev) => !prev)}
              aria-expanded={appointmentsOpen}
              className="flex flex-1 items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded-md py-0.5"
            >
              <CalendarClock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Turnos Programados
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {scheduledAppointments.length} turno(s) activo(s) en agenda ·{' '}
                  {appointmentsOpen ? 'Ocultar detalle' : 'Desplegar detalle'}
                </p>
              </div>
              <ChevronDown
                className={`ml-auto h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                  appointmentsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('turnos')}
              className="inline-flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-3 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Ver agenda</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {appointmentsOpen && (
            <div className="border-t border-slate-200 dark:border-slate-800">
              {scheduledAppointments.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    No hay turnos programados pendientes.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveModule('turnos')}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Agendar nuevo turno
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {scheduledAppointments.map((apt) => {
                    const client = db.clients.find((c) => c.id === apt.clientId);
                    const vehicle = db.vehicles.find((v) => v.id === apt.vehicleId);
                    const rubroNames = apt.rubros
                      .map((id) => db.settings.rubros.find((r) => r.id === id)?.name || id)
                      .join(' · ');

                    const statusTextClass =
                      apt.status === 'Listo'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : apt.status === 'Esperando Repuestos'
                          ? 'text-red-700 dark:text-red-400'
                          : apt.status === 'En Taller'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-700 dark:text-slate-300';

                    return (
                      <li
                        key={apt.id}
                        className="px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                                {vehicle?.plate || 'Sin patente'}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Vehículo'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                              {client?.name || 'Cliente'} · {rubroNames || 'General'}
                            </p>
                            {apt.notes && (
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                                {apt.notes}
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatDateES(apt.date)} · {apt.time}
                            </div>
                            <div className={`mt-1 text-xs font-semibold ${statusTextClass}`}>
                              {apt.status}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>

        {/* Collapsible Block 2: Recordatorios de Service Próximos */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
            <button
              type="button"
              onClick={() => setRemindersOpen((prev) => !prev)}
              aria-expanded={remindersOpen}
              className="flex flex-1 items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded-md py-0.5"
            >
              <BellRing className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Recordatorios de Service Próximos
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {upcomingReminders.length} vehículo(s) próximos o vencidos ·{' '}
                  {remindersOpen ? 'Ocultar detalle' : 'Desplegar detalle'}
                </p>
              </div>
              <ChevronDown
                className={`ml-auto h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                  remindersOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setActiveModule('recordatorios')}
              className="inline-flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-3 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Ver todos</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {remindersOpen && (
            <div className="border-t border-slate-200 dark:border-slate-800">
              {upcomingReminders.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    No hay services próximos dentro del umbral configurado.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {upcomingReminders.map(({ vehicle, daysLeft, kmLeft, overdue }) => {
                    const client = db.clients.find((c) => c.id === vehicle.clientId);
                    return (
                      <li
                        key={vehicle.id}
                        className="px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                                {vehicle.plate}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {vehicle.brand} {vehicle.model}
                              </span>
                              <span className="text-xs text-slate-600 dark:text-slate-400">
                                ({vehicle.type})
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                              {client?.name || 'Cliente'} · Actual:{' '}
                              <span className="font-mono">{formatNumber(vehicle.currentKm)} km</span> / Service:{' '}
                              <span className="font-mono">{formatNumber(vehicle.nextServiceKm)} km</span>
                            </p>
                            <p
                              className={`mt-1 text-xs font-semibold tabular-nums ${
                                overdue
                                  ? 'text-red-700 dark:text-red-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {daysLeft < 0
                                ? `Vencido hace ${Math.abs(daysLeft)} día(s)`
                                : daysLeft === 0
                                  ? 'Vence hoy'
                                  : `En ${daysLeft} día(s) (${formatDateES(vehicle.nextServiceDate)})`}
                              {vehicle.nextServiceKm > 0 &&
                                ` · ${kmLeft <= 0 ? `Excedido ${formatNumber(Math.abs(kmLeft))} km` : `Faltan ${formatNumber(kmLeft)} km`}`}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleSendReminderWhatsApp(
                                client?.phone || '',
                                client?.name || 'Cliente',
                                vehicle.plate,
                                vehicle.brand,
                                vehicle.model,
                                vehicle.nextServiceDate,
                                vehicle.nextServiceKm
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors shrink-0 whitespace-nowrap"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Avisar</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
