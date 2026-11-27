import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Edit2,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Appointment, AppointmentStatus } from '../types';
import { formatDateES, generateId } from '../utils/formatters';
import {
  deleteAppointmentFromCalendar,
  syncAppointmentToCalendar,
} from '../services/googleCalendar';

const STATUSES: AppointmentStatus[] = [
  'Pendiente',
  'En Taller',
  'Esperando Repuestos',
  'Listo',
  'Entregado',
];

export const TurnosView: React.FC = () => {
  const {
    db,
    updateDb,
    googleConnected,
    connectGoogle,
    startReportFromAppointment,
    requestConfirm,
    notify,
  } = useApp();

  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | AppointmentStatus>('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<Appointment, 'id'>>({
    clientId: '',
    vehicleId: '',
    rubros: [],
    date: new Date().toISOString().split('T')[0],
    time: '09:00',
    status: 'Pendiente',
    notes: '',
  });

  const clientVehicles = useMemo(
    () => (form.clientId ? db.vehicles.filter((v) => v.clientId === form.clientId) : []),
    [db.vehicles, form.clientId]
  );

  const unassignedVehicles = useMemo(
    () =>
      db.vehicles.filter(
        (v) => !v.clientId || !db.clients.some((c) => c.id === v.clientId)
      ),
    [db.vehicles, db.clients]
  );

  const selectedVehicleObj = useMemo(
    () => db.vehicles.find((v) => v.id === form.vehicleId),
    [db.vehicles, form.vehicleId]
  );

  const selectedVehicleIsUnassigned = useMemo(() => {
    if (!selectedVehicleObj) return false;
    return !selectedVehicleObj.clientId || !db.clients.some((c) => c.id === selectedVehicleObj.clientId);
  }, [selectedVehicleObj, db.clients]);

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.appointments
      .filter((a) => {
        if (statusFilter !== 'Todos' && a.status !== statusFilter) return false;
        if (!q) return true;
        const c = db.clients.find((x) => x.id === a.clientId);
        const v = db.vehicles.find((x) => x.id === a.vehicleId);
        const rText = a.rubros
          .map((id) => db.settings.rubros.find((r) => r.id === id)?.name || id)
          .join(' ');
        return `${c?.name || ''} ${v?.plate || ''} ${v?.brand || ''} ${v?.model || ''} ${rText} ${a.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }, [db.appointments, db.clients, db.vehicles, db.settings.rubros, search, statusFilter]);

  const openNew = () => {
    const firstClient = db.clients[0];
    const firstVehicle = firstClient
      ? db.vehicles.find((v) => v.clientId === firstClient.id)
      : undefined;
    setEditingId(null);
    setForm({
      clientId: firstClient?.id || '',
      vehicleId: firstVehicle?.id || '',
      rubros: enabledRubros[0] ? [enabledRubros[0].id] : [],
      date: new Date().toISOString().split('T')[0],
      time: '09:00',
      status: 'Pendiente',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (apt: Appointment) => {
    setEditingId(apt.id);
    setForm({
      clientId: apt.clientId,
      vehicleId: apt.vehicleId,
      rubros: apt.rubros,
      date: apt.date,
      time: apt.time,
      status: apt.status,
      notes: apt.notes,
      googleEventId: apt.googleEventId,
    });
    setModalOpen(true);
  };

  const toggleRubro = (rubroId: string) => {
    setForm((prev) => ({
      ...prev,
      rubros: prev.rubros.includes(rubroId)
        ? prev.rubros.filter((r) => r !== rubroId)
        : [...prev.rubros, rubroId],
    }));
  };

  const promptGenerateReportForReadyAppointment = async (apt: Appointment) => {
    const client = db.clients.find((c) => c.id === apt.clientId);
    const vehicle = db.vehicles.find((v) => v.id === apt.vehicleId);
    const shouldOpenReport = await requestConfirm({
      title: 'Turno marcado como Listo',
      description: `¿Querés generar ahora la Orden de Trabajo (Reporte PDF) con los datos precargados de ${client?.name || 'este cliente'} y ${vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.plate})` : 'su vehículo'}? Cuando emitas el reporte al cliente, este turno pasará automáticamente a "Entregado".`,
      confirmLabel: 'Ir a generar reporte',
      cancelLabel: 'Más tarde',
    });
    if (shouldOpenReport) {
      startReportFromAppointment(apt);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.clientId || !form.vehicleId) {
      notify('error', 'Seleccioná un cliente y un vehículo.');
      return;
    }
    const previousApt = editingId ? db.appointments.find((a) => a.id === editingId) : null;
    const becameReady = form.status === 'Listo' && previousApt?.status !== 'Listo';
    let savedApt: Appointment;

    const linkUnassignedVehicle = (vehicles: typeof db.vehicles, clients: typeof db.clients) =>
      vehicles.map((v) => {
        if (v.id !== form.vehicleId) return v;
        const hasNoOwner = !v.clientId || !clients.some((c) => c.id === v.clientId);
        return hasNoOwner ? { ...v, clientId: form.clientId } : v;
      });

    if (editingId) {
      savedApt = { ...form, id: editingId };
      updateDb((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) => (a.id === editingId ? savedApt : a)),
        vehicles: linkUnassignedVehicle(prev.vehicles, prev.clients),
      }));
      notify('success', 'Turno actualizado correctamente.');
    } else {
      savedApt = { ...form, id: generateId('apt') };
      updateDb((prev) => ({
        ...prev,
        appointments: [savedApt, ...prev.appointments],
        vehicles: linkUnassignedVehicle(prev.vehicles, prev.clients),
      }));
      notify('success', 'Turno agendado correctamente.');
    }
    setModalOpen(false);

    if (becameReady) {
      void promptGenerateReportForReadyAppointment(savedApt);
    }
  };

  const handleQuickStatus = (apt: Appointment, status: AppointmentStatus) => {
    const becameReady = status === 'Listo' && apt.status !== 'Listo';
    const updatedApt: Appointment = { ...apt, status };
    updateDb((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) => (a.id === apt.id ? updatedApt : a)),
    }));
    if (becameReady) {
      void promptGenerateReportForReadyAppointment(updatedApt);
    }
  };

  const handleDelete = async (apt: Appointment) => {
    const confirmed = await requestConfirm({
      title: 'Eliminar turno',
      description: apt.googleEventId
        ? '¿Eliminar este turno de la agenda local y también su evento vinculado en Google Calendar?'
        : '¿Seguro que deseás eliminar este turno de la agenda?',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    if (apt.googleEventId && googleConnected) {
      try {
        await deleteAppointmentFromCalendar(
          apt.googleEventId,
          apt.googleCalendarId || db.settings.googleCalendarId
        );
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'No se pudo eliminar en Google Calendar.');
      }
    }

    updateDb((prev) => ({
      ...prev,
      appointments: prev.appointments.filter((a) => a.id !== apt.id),
    }));
    notify('info', 'Turno eliminado.');
  };

  const handleSyncCalendar = async (apt: Appointment) => {
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    const client = db.clients.find((c) => c.id === apt.clientId);
    const vehicle = db.vehicles.find((v) => v.id === apt.vehicleId);
    const effectiveCalId = (db.settings.googleCalendarId || '').trim();
    const targetCalendarLabel = effectiveCalId
      ? `el calendario exclusivo del taller (${effectiveCalId})`
      : 'el calendario principal (podés asignar un Calendario exclusivo en Ajustes)';

    const confirmed = await requestConfirm({
      title: apt.googleEventId
        ? 'Actualizar evento en Google Calendar'
        : 'Agendar turno en Google Calendar',
      description: `Se ${apt.googleEventId ? 'actualizará' : 'creará'} el evento para ${vehicle?.plate || 'vehículo'} (${client?.name || 'cliente'}) el ${formatDateES(apt.date)} a las ${apt.time} hs en ${targetCalendarLabel}.`,
      confirmLabel: apt.googleEventId ? 'Actualizar evento' : 'Agendar en Calendar',
    });
    if (!confirmed) return;

    setSyncingId(apt.id);
    try {
      const { eventId, calendarId } = await syncAppointmentToCalendar(
        apt,
        client,
        vehicle,
        db.settings
      );
      updateDb((prev) => ({
        ...prev,
        appointments: prev.appointments.map((a) =>
          a.id === apt.id ? { ...a, googleEventId: eventId, googleCalendarId: calendarId } : a
        ),
      }));
      notify('success', 'Turno sincronizado en el calendario del taller.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al sincronizar con Google Calendar.');
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, patente, rubro o notas..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Turno</span>
        </button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(['Todos', ...STATUSES] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              statusFilter === st
                ? 'bg-slate-900 text-white dark:bg-amber-600 dark:text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Appointments Table / Cards */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredAppointments.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No se encontraron turnos con los filtros actuales.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">Fecha / Hora</th>
                  <th className="py-3 px-4">Cliente y Vehículo</th>
                  <th className="py-3 px-4">Rubros</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredAppointments.map((apt) => {
                  const client = db.clients.find((c) => c.id === apt.clientId);
                  const vehicle = db.vehicles.find((v) => v.id === apt.vehicleId);
                  const rubroNames = apt.rubros
                    .map((id) => db.settings.rubros.find((r) => r.id === id)?.name || id)
                    .join(' · ');

                  return (
                    <tr
                      key={apt.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        <div>{formatDateES(apt.date)}</div>
                        <div className="text-slate-600 dark:text-slate-400">{apt.time} hs</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono">{vehicle?.plate || '-'}</span>{' '}
                          <span className="text-slate-400">·</span>{' '}
                          {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Sin vehículo'}
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          {client?.name || 'Cliente'} {apt.notes ? `— ${apt.notes}` : ''}
                        </div>
                        {apt.relatedReportNumber && (
                          <div className="mt-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Orden vinculada: {apt.relatedReportNumber}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 dark:text-slate-300 max-w-xs">
                        {rubroNames || 'Sin rubro'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          aria-label={`Estado del turno de ${client?.name || 'cliente'}`}
                          value={apt.status}
                          onChange={(e) =>
                            handleQuickStatus(apt, e.target.value as AppointmentStatus)
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-amber-600 focus:outline-none"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {apt.status === 'Listo' && (
                            <button
                              type="button"
                              onClick={() => startReportFromAppointment(apt)}
                              title="Generar Orden de Trabajo (Reporte PDF) con datos precargados"
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>Generar Reporte</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleSyncCalendar(apt)}
                            disabled={syncingId === apt.id}
                            title={
                              apt.googleEventId
                                ? 'Actualizar en Google Calendar'
                                : 'Agendar en Google Calendar'
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              apt.googleEventId
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <CalendarCheck className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">
                              {syncingId === apt.id
                                ? 'Enviando...'
                                : apt.googleEventId
                                  ? 'En Calendar'
                                  : 'Calendar'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(apt)}
                            aria-label="Editar turno"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(apt)}
                            aria-label="Eliminar turno"
                            className="rounded-lg p-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Appointment Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar Turno' : 'Nuevo Turno'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Cliente
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => {
                      const nextClientId = e.target.value;
                      const keepUnassigned = selectedVehicleIsUnassigned && form.vehicleId;
                      const firstV = keepUnassigned
                        ? selectedVehicleObj
                        : db.vehicles.find((v) => v.clientId === nextClientId);
                      setForm((prev) => ({
                        ...prev,
                        clientId: nextClientId,
                        vehicleId: firstV?.id || '',
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar cliente...</option>
                    {db.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Vehículo
                  </label>
                  <select
                    required
                    value={form.vehicleId}
                    onChange={(e) => setForm((prev) => ({ ...prev, vehicleId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar vehículo...</option>
                    {clientVehicles.length > 0 && (
                      <optgroup label="Vehículos del cliente">
                        {clientVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} — {v.brand} {v.model} ({v.type})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {unassignedVehicles.length > 0 && (
                      <optgroup label="Sin titular asignado (reincorporar)">
                        {unassignedVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} — {v.brand} {v.model} (Sin titular)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {selectedVehicleIsUnassigned && selectedVehicleObj && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-950 dark:text-amber-200">
                  El vehículo <span className="font-mono font-bold">{selectedVehicleObj.plate}</span> estaba sin titular. Al guardar el turno quedará vinculado al cliente seleccionado.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Horario
                  </label>
                  <input
                    type="time"
                    required
                    value={form.time}
                    onChange={(e) => setForm((prev) => ({ ...prev, time: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Estado
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, status: e.target.value as AppointmentStatus }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Rubros a intervenir (habilitados en Ajustes)
                </label>
                <div className="flex flex-wrap gap-2">
                  {enabledRubros.map((r) => {
                    const selected = form.rubros.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleRubro(r.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Observaciones del ingreso
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder="Motivo de ingreso, síntomas reportados por el cliente..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 hover:bg-amber-700 px-5 py-2 text-sm font-semibold text-white"
                >
                  Guardar Turno
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
