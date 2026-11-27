import React, { useMemo, useState } from 'react';
import {
  Car,
  Download,
  Edit2,
  ExternalLink,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Unlink,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Client, Vehicle } from '../types';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  exportRowsToExcel,
  formatNumber,
  generateId,
  openExternalLink,
} from '../utils/formatters';
import { BulkClientImportModal } from '../components/BulkClientImportModal';

export const ClientesView: React.FC = () => {
  const {
    db,
    role,
    googleConnected,
    googleEmail,
    updateDb,
    navigateToClientVehicles,
    requestConfirm,
    notify,
  } = useApp();
  const isZetaOwner =
    role === 'admin' &&
    googleConnected &&
    googleEmail?.trim().toLowerCase() === 'zetasistemasdegestion@gmail.com';
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    locality: '',
    notes: '',
  });

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.clients
      .filter((c) => {
        if (!q) return true;
        const clientPlates = db.vehicles
          .filter((v) => v.clientId === c.id)
          .map((v) => `${v.plate} ${v.brand} ${v.model}`)
          .join(' ');
        return `${c.name} ${c.phone} ${c.address} ${c.locality} ${c.notes} ${clientPlates}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [db.clients, db.vehicles, search]);

  const editingClientVehicles = useMemo(
    () => (editingId ? db.vehicles.filter((v) => v.clientId === editingId) : []),
    [db.vehicles, editingId]
  );

  const openNew = () => {
    setEditingId(null);
    setForm({ name: '', phone: '', address: '', locality: '', notes: '' });
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      phone: c.phone,
      address: c.address,
      locality: c.locality,
      notes: c.notes,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;

    if (editingId) {
      updateDb((prev) => ({
        ...prev,
        clients: prev.clients.map((c) => {
          if (c.id !== editingId) return c;
          const addressChanged = c.address !== form.address || c.locality !== form.locality;
          return {
            ...c,
            ...form,
            // Reset coordinates if address changed so Map module geocodes automatically
            ...(addressChanged ? { lat: undefined, lng: undefined, geocodeAttempted: false } : {}),
          };
        }),
      }));
      notify('success', 'Cliente actualizado.');
    } else {
      const created: Client = {
        id: generateId('cli'),
        ...form,
        geocodeAttempted: false,
        createdAt: new Date().toISOString().split('T')[0],
      };
      updateDb((prev) => ({
        ...prev,
        clients: [created, ...prev.clients],
      }));
      notify('success', 'Cliente agregado.');
    }
    setModalOpen(false);
  };

  const handleUnlinkVehicle = async (vehicle: Vehicle, clientName: string) => {
    const confirmed = await requestConfirm({
      title: `Desvincular vehículo ${vehicle.plate}`,
      description: `El vehículo ${vehicle.brand} ${vehicle.model} (${vehicle.plate}) dejará de estar asociado a ${clientName} (por ejemplo, por venta). Su legajo técnico y todo su historial de servicios seguirán guardados en la base de datos sin titular asignado hasta que regrese con un nuevo propietario.`,
      confirmLabel: 'Desvincular vehículo',
    });
    if (!confirmed) return;

    updateDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.map((v) =>
        v.id === vehicle.id ? { ...v, clientId: '' } : v
      ),
    }));
    notify(
      'info',
      `Vehículo ${vehicle.plate} desvinculado. Su legajo quedó guardado sin titular asignado.`
    );
  };

  const handleDelete = async (client: Client) => {
    const vehicleCount = db.vehicles.filter((v) => v.clientId === client.id).length;
    const confirmed = await requestConfirm({
      title: `Eliminar cliente ${client.name}`,
      description:
        vehicleCount > 0
          ? `Este cliente tiene ${vehicleCount} vehículo(s) asociado(s). Si lo eliminás, esos vehículos permanecerán en el Legajo de Vehículos sin titular asignado (conservando todo su historial técnico).`
          : '¿Confirmás la eliminación permanente de este cliente?',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    updateDb((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== client.id),
      vehicles: prev.vehicles.map((v) =>
        v.clientId === client.id ? { ...v, clientId: '' } : v
      ),
    }));
    notify(
      'info',
      vehicleCount > 0
        ? 'Cliente eliminado. Sus vehículos quedaron resguardados sin titular asignado.'
        : 'Cliente eliminado.'
    );
  };

  const handleExportExcel = () => {
    const rows = filteredClients.map((c) => {
      const vehs = db.vehicles.filter((v) => v.clientId === c.id);
      return {
        Nombre: c.name,
        Teléfono: c.phone,
        Dirección: c.address,
        Localidad: c.locality,
        Vehículos: vehs.length,
        Patentes: vehs.map((v) => v.plate).join(', ') || '-',
        Notas: c.notes,
      };
    });
    exportRowsToExcel(rows, 'Clientes', `Clientes_TallerControl_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('success', 'Planilla Excel de clientes descargada.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nombre, teléfono, dirección o patente..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isZetaOwner && (
            <button
              type="button"
              onClick={() => setBulkImportOpen(true)}
              title="Uso exclusivo Zeta Sistemas (zetasistemasdegestion@gmail.com)"
              className="inline-flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2 text-sm font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/80 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>Carga Masiva</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Cliente</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredClients.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No se encontraron clientes.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4 whitespace-nowrap">Teléfono</th>
                  <th className="py-3 px-4">Dirección / Localidad</th>
                  <th className="py-3 px-4">Vehículos Asociados</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredClients.map((client) => {
                  const vehs = db.vehicles.filter((v) => v.clientId === client.id);
                  return (
                    <tr
                      key={client.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => openEdit(client)}
                          className="text-left font-semibold text-slate-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                        >
                          {client.name}
                        </button>
                        {client.notes && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                            {client.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-800 dark:text-slate-200">
                        {client.phone || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 dark:text-slate-300">
                        <div>{client.address || '-'}</div>
                        <div className="text-slate-600 dark:text-slate-400">{client.locality}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(client)}
                            title="Ver ficha del cliente y gestionar vehículos asociados"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums whitespace-nowrap"
                          >
                            <Car className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span>{vehs.length} unidad(es)</span>
                          </button>
                          {vehs.length > 0 && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-400">
                              {vehs.map((v) => `${v.plate} (${v.brand} ${v.model})`).join(' · ')}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {client.phone && (
                            <button
                              type="button"
                              onClick={() => {
                                const footer = buildWorkshopWhatsAppFooter(db.settings);
                                const body = `Hola ${client.name}, te contactamos desde ${db.settings.workshopName}.`;
                                openExternalLink(
                                  buildWhatsAppUrl(
                                    client.phone,
                                    footer ? `${body}\n\n${footer}` : body
                                  )
                                );
                              }}
                              title="Enviar WhatsApp"
                              className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(client)}
                            title="Abrir ficha / editar cliente"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(client)}
                            title="Eliminar cliente"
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

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Ficha del Cliente' : 'Nuevo Cliente'}
                </h3>
                {editingId && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Editá los datos personales o desvinculá vehículos vendidos conservando su historial.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Nombre y Apellido / Razón Social
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Teléfono / WhatsApp (con código de país, ej. 54911...)
                </label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Dirección
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="Ej. Av. Rivadavia 4820"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Localidad / Ciudad
                  </label>
                  <input
                    type="text"
                    value={form.locality}
                    onChange={(e) => setForm((p) => ({ ...p, locality: e.target.value }))}
                    placeholder="Ej. Caballito, CABA"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Notas
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              {/* Associated Vehicles Section inside Client Ficha */}
              {editingId && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Car className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wide">
                        Vehículos Asociados ({editingClientVehicles.length})
                      </h4>
                    </div>
                    {editingClientVehicles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          navigateToClientVehicles(editingId);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                      >
                        <span>Ver en Legajo de Vehículos</span>
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {editingClientVehicles.length === 0 ? (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Este cliente no tiene vehículos asignados actualmente.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-200 dark:divide-slate-700/80 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
                      {editingClientVehicles.map((v) => {
                        const repCount = db.reports.filter((r) => r.vehicleId === v.id).length;
                        return (
                          <li
                            key={v.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                                <span className="font-mono font-bold text-slate-900 dark:text-white">
                                  {v.plate}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {v.brand} {v.model}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  ({v.type} · {v.year})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                                {formatNumber(v.currentKm)} km · {repCount}{' '}
                                {repCount === 1 ? 'orden en historial' : 'órdenes en historial'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleUnlinkVehicle(v, form.name || 'este cliente')}
                              title="Desvincular vehículo (ej. por venta). El legajo seguirá guardado sin titular."
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 shrink-0 whitespace-nowrap"
                            >
                              <Unlink className="h-3.5 w-3.5" />
                              <span>Desvincular</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Si el cliente vendió un vehículo, desvinculalo aquí: su legajo e historial técnico permanecerán intactos en la base de datos sin titular hasta que vuelva al taller con su nuevo dueño.
                  </p>
                </div>
              )}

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
                  Guardar Cliente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isZetaOwner && (
        <BulkClientImportModal open={bulkImportOpen} onClose={() => setBulkImportOpen(false)} />
      )}
    </div>
  );
};

