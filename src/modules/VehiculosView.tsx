import React, { useMemo, useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ADMISSION_RETENTION_NOTICE,
  Vehicle,
  VehicleAdmission,
  VehicleType,
  WorkReport,
  ZETA_FOOTER_TEXT,
} from '../types';
import {
  exportRowsToExcel,
  formatCurrency,
  formatDateES,
  formatNumber,
  generateId,
  openExternalLink,
} from '../utils/formatters';
import {
  buildAdmissionPdf,
  buildVehicleDossierPdf,
  buildWorkReportPdf,
} from '../utils/pdfGenerator';
import { uploadPdfToDrive } from '../services/googleDrive';
import {
  buildAdmissionWhatsAppUrl,
  buildReportWhatsAppUrl,
} from '../services/whatsappMessaging';
import { WorkReportPreviewModal } from '../components/WorkReportPreviewModal';

export const VehiculosView: React.FC = () => {
  const {
    db,
    updateDb,
    vehicleClientFilter,
    setVehicleClientFilter,
    googleConnected,
    connectGoogle,
    markReportIssuedToClient,
    requestConfirm,
    notify,
  } = useApp();

  const allowedTypes: VehicleType[] =
    db.settings.vehicleMode === 'autos'
      ? ['Auto']
      : db.settings.vehicleMode === 'motos'
        ? ['Moto']
        : ['Auto', 'Moto'];

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Todos' | VehicleType>('Todos');
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyVehicle, setHistoryVehicle] = useState<Vehicle | null>(null);
  const [previewReport, setPreviewReport] = useState<WorkReport | null>(null);
  const [previewAdmission, setPreviewAdmission] = useState<VehicleAdmission | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<Vehicle, 'id'>>({
    clientId: '',
    plate: '',
    type: allowedTypes[0],
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    engine: '',
    fuel: 'Nafta',
    vin: '',
    currentKm: 0,
    nextServiceDate: '',
    nextServiceKm: 0,
    notes: '',
  });

  const unassignedCount = useMemo(
    () =>
      db.vehicles.filter((v) => !v.clientId || !db.clients.some((c) => c.id === v.clientId))
        .length,
    [db.vehicles, db.clients]
  );

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.vehicles.filter((v) => {
      if (vehicleClientFilter && v.clientId !== vehicleClientFilter) return false;
      const owner = v.clientId ? db.clients.find((c) => c.id === v.clientId) : undefined;
      if (onlyUnassigned && owner) return false;
      if (typeFilter !== 'Todos' && v.type !== typeFilter) return false;
      if (!q) return true;
      return `${v.plate} ${v.brand} ${v.model} ${v.year} ${v.engine} ${v.vin} ${owner?.name || 'sin titular'}`
        .toLowerCase()
        .includes(q);
    });
  }, [db.vehicles, db.clients, vehicleClientFilter, onlyUnassigned, typeFilter, search]);

  const openNew = () => {
    setEditingId(null);
    const nextSix = new Date();
    nextSix.setMonth(nextSix.getMonth() + 6);
    setForm({
      clientId: vehicleClientFilter || db.clients[0]?.id || '',
      plate: '',
      type: allowedTypes[0],
      brand: '',
      model: '',
      year: new Date().getFullYear(),
      engine: '',
      fuel: 'Nafta',
      vin: '',
      currentKm: 0,
      nextServiceDate: nextSix.toISOString().split('T')[0],
      nextServiceKm: 10000,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditingId(v.id);
    setForm({
      clientId: v.clientId,
      plate: v.plate,
      type: v.type,
      brand: v.brand,
      model: v.model,
      year: v.year,
      engine: v.engine,
      fuel: v.fuel,
      vin: v.vin,
      currentKm: v.currentKm,
      nextServiceDate: v.nextServiceDate,
      nextServiceKm: v.nextServiceKm,
      notes: v.notes,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.plate.trim()) {
      notify('error', 'Ingresá la patente/dominio del vehículo.');
      return;
    }
    const normalized: Omit<Vehicle, 'id'> = {
      ...form,
      plate: form.plate.trim().toUpperCase(),
    };
    if (editingId) {
      updateDb((prev) => ({
        ...prev,
        vehicles: prev.vehicles.map((v) => (v.id === editingId ? { ...normalized, id: editingId } : v)),
      }));
      notify('success', 'Legajo de vehículo actualizado.');
    } else {
      updateDb((prev) => ({
        ...prev,
        vehicles: [{ ...normalized, id: generateId('veh') }, ...prev.vehicles],
      }));
      notify('success', 'Vehículo agregado al legajo.');
    }
    setModalOpen(false);
  };

  const handleDelete = async (v: Vehicle) => {
    const confirmed = await requestConfirm({
      title: `Eliminar vehículo ${v.plate}`,
      description: `¿Confirmás eliminar el legajo de ${v.brand} ${v.model} (${v.plate})?`,
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    updateDb((prev) => ({
      ...prev,
      vehicles: prev.vehicles.filter((x) => x.id !== v.id),
    }));
    notify('info', 'Vehículo eliminado.');
  };

  const handleExportExcel = () => {
    const rows = filteredVehicles.map((v) => ({
      Patente: v.plate,
      Tipo: v.type,
      Marca: v.brand,
      Modelo: v.model,
      Año: v.year,
      'Motor / Cilindrada': v.engine,
      Combustible: v.fuel,
      'Chasis / VIN': v.vin,
      'Km Actual': v.currentKm,
      'Próx. Service Fecha': formatDateES(v.nextServiceDate),
      'Próx. Service Km': v.nextServiceKm,
      Cliente: (v.clientId && db.clients.find((c) => c.id === v.clientId)?.name) || 'Sin titular asignado',
    }));
    exportRowsToExcel(rows, 'Vehiculos', `Vehiculos_TallerControl_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('success', 'Planilla Excel de vehículos descargada.');
  };

  const handleDownloadReportPdf = (rep: WorkReport) => {
    const client = db.clients.find((c) => c.id === rep.clientId);
    const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
    const linkedAdm = rep.admissionId
      ? (db.admissions || []).find((a) => a.id === rep.admissionId)
      : undefined;
    const doc = buildWorkReportPdf(rep, client, vehicle, db.settings, linkedAdm);
    const safePlate = (vehicle?.plate || 'vehiculo').replace(/\s+/g, '_');
    doc.save(`${rep.number}_${safePlate}.pdf`);
    markReportIssuedToClient(rep);
    notify('success', `PDF de la orden ${rep.number} descargado.`);
  };

  const handleDownloadAdmissionPdf = (adm: VehicleAdmission) => {
    const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
    const client = db.clients.find((c) => c.id === (adm.clientId || vehicle?.clientId));
    const doc = buildAdmissionPdf(adm, client, vehicle, db.settings);
    const safePlate = (vehicle?.plate || adm.plate || 'vehiculo').replace(/\s+/g, '_');
    doc.save(`${adm.code}_${safePlate}.pdf`);
    notify('success', `PDF de Admisión ${adm.code} descargado.`);
  };

  const handleSendAdmissionWhatsApp = (adm: VehicleAdmission) => {
    const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
    const client = db.clients.find((c) => c.id === (adm.clientId || vehicle?.clientId));
    if (!client?.phone?.trim()) {
      notify(
        'error',
        'El vehículo no tiene un cliente titular con teléfono de WhatsApp asignado.'
      );
      return;
    }
    openExternalLink(
      buildAdmissionWhatsAppUrl({
        admission: adm,
        client,
        vehicle,
        settings: db.settings,
      })
    );
  };

  const handleDownloadVehicleDossierPdf = (vehicle: Vehicle) => {
    const owner = db.clients.find((c) => c.id === vehicle.clientId);
    const vehicleReports = db.reports
      .filter((r) => r.vehicleId === vehicle.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const vehicleAdmissions = (db.admissions || [])
      .filter((a) => a.vehicleId === vehicle.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const doc = buildVehicleDossierPdf(
      vehicle,
      owner,
      vehicleReports,
      db.settings,
      vehicleAdmissions
    );
    const safePlate = (vehicle.plate || 'vehiculo').replace(/\s+/g, '_');
    doc.save(`Legajo_${safePlate}_${new Date().toISOString().slice(0, 10)}.pdf`);
    notify('success', `Legajo completo e historial en PDF de ${vehicle.plate} descargado.`);
  };

  const handleResendReportWhatsApp = (rep: WorkReport) => {
    const client = db.clients.find((c) => c.id === rep.clientId);
    const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
    openExternalLink(
      buildReportWhatsAppUrl({
        report: rep,
        client,
        vehicle,
        settings: db.settings,
        mode: 'resend_summary',
      })
    );
    markReportIssuedToClient(rep);
  };

  const handleUploadReportDriveAndWhatsApp = async (rep: WorkReport) => {
    const client = db.clients.find((c) => c.id === rep.clientId);
    const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
    const effectiveFolderId = db.settings.googleDriveFolderId;

    if (!effectiveFolderId.trim()) {
      notify(
        'error',
        'El Administrador debe configurar el ID de la Carpeta de Reportes en Ajustes (Drive de Zeta Sistemas) antes de subir PDFs.'
      );
      return;
    }

    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }

    const confirmed = await requestConfirm({
      title: 'Subir PDF a Google Drive y reenviar por WhatsApp',
      description: `Se subirá el archivo "${rep.number}.pdf" a la Carpeta de Reportes configurada en Google Drive (Zeta Sistemas) con enlace de solo lectura para reenviarlo por WhatsApp a ${client?.name || 'el cliente'}.`,
      confirmLabel: 'Subir y abrir WhatsApp',
    });
    if (!confirmed) return;

    setUploadingId(rep.id);
    try {
      const linkedAdm = rep.admissionId
        ? (db.admissions || []).find((a) => a.id === rep.admissionId)
        : undefined;
      const doc = buildWorkReportPdf(rep, client, vehicle, db.settings, linkedAdm);
      const blob = doc.output('blob');
      const safePlate = (vehicle?.plate || 'vehiculo').replace(/\s+/g, '_');
      const fileName = `${rep.number}_${safePlate}.pdf`;

      const { fileId, webViewLink } = await uploadPdfToDrive(
        blob,
        fileName,
        effectiveFolderId,
        rep.driveFileId
      );

      const updatedRep: WorkReport = { ...rep, driveFileId: fileId, driveWebViewLink: webViewLink };
      updateDb((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === rep.id ? updatedRep : r)),
      }));
      if (previewReport?.id === rep.id) {
        setPreviewReport(updatedRep);
      }

      openExternalLink(
        buildReportWhatsAppUrl({
          report: updatedRep,
          client,
          vehicle,
          settings: db.settings,
          mode: 'resend_drive',
          driveFileId: fileId,
          driveWebViewLink: webViewLink,
        })
      );
      markReportIssuedToClient(rep);
      notify('success', 'PDF subido a Google Drive y enlace listo para reenviar por WhatsApp.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al subir PDF a Google Drive.');
    } finally {
      setUploadingId(null);
    }
  };

  const filteredClientName = vehicleClientFilter
    ? db.clients.find((c) => c.id === vehicleClientFilter)?.name
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por patente, marca, modelo, VIN o cliente..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
            />
          </div>

          {allowedTypes.length > 1 && (
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
              {(['Todos', 'Auto', 'Moto'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    typeFilter === t
                      ? 'bg-slate-900 text-white dark:bg-amber-600'
                      : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          {unassignedCount > 0 && (
            <button
              type="button"
              onClick={() => setOnlyUnassigned((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                onlyUnassigned
                  ? 'border-amber-600 bg-amber-600 text-white'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
              }`}
            >
              <span>Sin titular ({unassignedCount})</span>
            </button>
          )}

          {filteredClientName && (
            <button
              type="button"
              onClick={() => setVehicleClientFilter('')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200"
            >
              <span>Cliente: {filteredClientName}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
            <span>Nuevo Vehículo</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredVehicles.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No se encontraron vehículos registrados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">Patente / Tipo</th>
                  <th className="py-3 px-4">Unidad y Motor</th>
                  <th className="py-3 px-4">Titular</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Km Actual</th>
                  <th className="py-3 px-4 whitespace-nowrap">Próximo Service</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredVehicles.map((v) => {
                  const owner = db.clients.find((c) => c.id === v.clientId);
                  const repCount = db.reports.filter((r) => r.vehicleId === v.id).length;
                  const admCount = (db.admissions || []).filter((a) => a.vehicleId === v.id).length;
                  const purgedCount = v.purgedAdmissionsCount || 0;

                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {v.plate}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {v.type} · {v.year}
                        </div>
                        {admCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setHistoryVehicle(v)}
                            className="mt-1 inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 cursor-pointer"
                            title="Ver registros de Admisión de Vehículo en el Legajo"
                          >
                            <ClipboardCheck className="h-3 w-3" />
                            <span>
                              {admCount} {admCount === 1 ? 'Admisión' : 'Admisiones'}
                            </span>
                          </button>
                        )}
                        {admCount === 0 && purgedCount > 0 && (
                          <div className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                            {purgedCount} adm. eliminada(s) (&gt;5 años)
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {v.brand} {v.model}
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-400">
                          {v.engine || '-'} · {v.fuel} {v.vin ? `· VIN ${v.vin}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {owner ? (
                          <span>{owner.name}</span>
                        ) : (
                          <div>
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              Sin titular asignado
                            </span>
                            <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              Se requerirá al emitir reporte
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatNumber(v.currentKm)} km
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-800 dark:text-slate-300 tabular-nums">
                        <div>{formatDateES(v.nextServiceDate)}</div>
                        <div className="text-slate-600 dark:text-slate-400">
                          {formatNumber(v.nextServiceKm)} km
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setHistoryVehicle(v)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums"
                          >
                            <FileText className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span>
                              Legajo ({repCount} OT{admCount > 0 ? ` · ${admCount} ADM` : ''})
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(v)}
                            title="Editar vehículo"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(v)}
                            title="Eliminar vehículo"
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

      {/* Create / Edit Vehicle Modal */}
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
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar Legajo de Vehículo' : 'Nuevo Vehículo'}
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Cliente Titular (opcional si está sin dueño asignado)
                  </label>
                  <select
                    value={form.clientId}
                    onChange={(e) => setForm((p) => ({ ...p, clientId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Sin titular asignado (conservar en legajo)</option>
                    {db.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Tipo de Vehículo
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value as VehicleType }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {allowedTypes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Patente / Dominio
                  </label>
                  <input
                    type="text"
                    required
                    value={form.plate}
                    onChange={(e) => setForm((p) => ({ ...p, plate: e.target.value.toUpperCase() }))}
                    placeholder="AF 482 KM"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm uppercase text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Marca
                  </label>
                  <input
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                    placeholder="Toyota / Honda"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Modelo
                  </label>
                  <input
                    type="text"
                    required
                    value={form.model}
                    onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
                    placeholder="Corolla / CB500X"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Año
                  </label>
                  <input
                    type="number"
                    min={1950}
                    max={2035}
                    required
                    value={form.year}
                    onChange={(e) => setForm((p) => ({ ...p, year: Number(e.target.value) || 2024 }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Motor / Cilindrada
                  </label>
                  <input
                    type="text"
                    value={form.engine}
                    onChange={(e) => setForm((p) => ({ ...p, engine: e.target.value }))}
                    placeholder="2.0L / 471 cc"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Combustible
                  </label>
                  <select
                    value={form.fuel}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, fuel: e.target.value as Vehicle['fuel'] }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {(['Nafta', 'Diésel', 'GNC', 'Híbrido', 'Eléctrico'] as const).map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Chasis / VIN
                  </label>
                  <input
                    type="text"
                    value={form.vin}
                    onChange={(e) => setForm((p) => ({ ...p, vin: e.target.value.toUpperCase() }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm uppercase text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Kilometraje Actual
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ej. 50000"
                    value={form.currentKm > 0 ? String(form.currentKm) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setForm((p) => ({ ...p, currentKm: digits ? parseInt(digits, 10) : 0 }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Próximo Service (Fecha)
                  </label>
                  <input
                    type="date"
                    value={form.nextServiceDate}
                    onChange={(e) => setForm((p) => ({ ...p, nextServiceDate: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Próximo Service (Km)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ej. 60000"
                    value={form.nextServiceKm > 0 ? String(form.nextServiceKm) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setForm((p) => ({ ...p, nextServiceKm: digits ? parseInt(digits, 10) : 0 }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Notas técnicas del legajo
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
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
                  Guardar Vehículo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vehicle Report History & Dossier Modal */}
      {historyVehicle && (() => {
        const latestVehicle = db.vehicles.find((v) => v.id === historyVehicle.id) || historyVehicle;
        const owner = db.clients.find((c) => c.id === latestVehicle.clientId);
        const reports = db.reports
          .filter((r) => r.vehicleId === latestVehicle.id)
          .sort((a, b) => b.date.localeCompare(a.date));
        const vehicleAdmissions = (db.admissions || [])
          .filter((a) => a.vehicleId === latestVehicle.id)
          .sort((a, b) => b.date.localeCompare(a.date));
        const totalInvested = reports.reduce((acc, r) => acc + (r.totalCost || 0), 0);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
            onClick={() => setHistoryVehicle(null)}
          >
            <div
              className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Legajo e Historial · <span className="font-mono">{latestVehicle.plate}</span>
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-400">
                    {latestVehicle.brand} {latestVehicle.model} ({latestVehicle.year}) · {latestVehicle.engine || latestVehicle.type}
                    {' · '}
                    {owner ? (
                      <span>Titular: {owner.name}</span>
                    ) : (
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        Sin titular asignado
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDownloadVehicleDossierPdf(latestVehicle)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <FileDown className="h-4 w-4" />
                    <span>Descargar Legajo PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryVehicle(null)}
                    aria-label="Cerrar historial"
                    className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Compact Vehicle Dossier Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Km Actual</div>
                  <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatNumber(latestVehicle.currentKm)} km
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Próx. Service</div>
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatDateES(latestVehicle.nextServiceDate)}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    {formatNumber(latestVehicle.nextServiceKm)} km
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Servicios / Admisiones</div>
                  <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                    {reports.length} OT · {vehicleAdmissions.length} ADM
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Total Acumulado</div>
                  <div className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {formatCurrency(totalInvested)}
                  </div>
                </div>
              </div>

              {/* Registros de Admisión de Vehículo Section in Dossier */}
              <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                      Registros de Admisión de Vehículo ({vehicleAdmissions.length})
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Conservación de evidencias en base de datos: 5 años
                  </span>
                </div>

                {latestVehicle.purgedAdmissionsCount && latestVehicle.purgedAdmissionsCount > 0 ? (
                  <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-900/40 px-3 py-2 text-xs text-amber-950 dark:text-amber-100">
                    <strong>Constancia de Depuración Automática en Legajo:</strong> Se eliminaron automáticamente{' '}
                    <strong>{latestVehicle.purgedAdmissionsCount}</strong> registro(s) de admisión de este vehículo por haber transcurrido 5 años desde su ingreso
                    {latestVehicle.lastPurgedAdmissionDate
                      ? ` (última depuración: ${formatDateES(latestVehicle.lastPurgedAdmissionDate)})`
                      : ''}
                    .
                  </div>
                ) : null}

                {vehicleAdmissions.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Este vehículo no posee fichas de Admisión vigentes para consultar o descargar.
                  </p>
                ) : (
                  <div className="divide-y divide-amber-200/70 dark:divide-amber-800/50">
                    {vehicleAdmissions.map((adm) => (
                      <div
                        key={adm.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-900 dark:text-amber-200">
                              {adm.code}
                            </span>
                            <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
                              Ingreso: {formatDateES(adm.date)}
                            </span>
                            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                              · {formatNumber(adm.currentKm)} km
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              <Camera className="h-3 w-3 text-amber-600" />
                              {adm.photos.length} foto(s)
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 truncate">
                            {adm.description || 'Sin descripción de ingreso registrada.'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPreviewAdmission(adm)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                          >
                            <Eye className="h-3.5 w-3.5 text-amber-600" />
                            <span>Consultar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadAdmissionPdf(adm)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF Admisión</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendAdmissionWhatsApp(adm)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white"
                            title="Enviar Admisión por WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Enviar WS</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ADMISSION_RETENTION_NOTICE}
                </p>
              </div>

              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                Historial de Órdenes de Trabajo ({reports.length})
              </h4>

              {reports.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-700 dark:text-slate-300">
                  Aún no hay órdenes de trabajo asociadas a este vehículo. Igual podés descargar su ficha técnica en PDF desde el botón superior.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {reports.map((r) => {
                    const repAdmission = r.admissionId
                      ? (db.admissions || []).find((a) => a.id === r.admissionId)
                      : undefined;

                    return (
                      <li key={r.id} className="py-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                              {r.number}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-xs font-medium text-slate-600 dark:text-slate-400">
                              {formatDateES(r.date)}
                            </span>
                            {repAdmission && r.includeAdmissionInPdf && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                Incluye {repAdmission.code}
                              </span>
                            )}
                            {r.driveWebViewLink && (
                              <button
                                type="button"
                                onClick={() => openExternalLink(r.driveWebViewLink!)}
                                title="Abrir PDF guardado en Google Drive"
                                className="inline-flex items-center gap-1 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Drive</span>
                              </button>
                            )}
                          </div>
                          <span className="font-mono text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                            {formatCurrency(r.totalCost)}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          Km: <span className="font-mono font-semibold">{formatNumber(r.currentKm)}</span> · Rubros:{' '}
                          {r.rubros
                            .map((id) => db.settings.rubros.find((x) => x.id === id)?.name || id)
                            .join(', ') || 'General'}
                          {(() => {
                            const repClient = db.clients.find((c) => c.id === r.clientId);
                            if (!repClient) return null;
                            if (!owner || repClient.id !== owner.id) {
                              return ` · Titular en esa orden: ${repClient.name}`;
                            }
                            return null;
                          })()}
                        </p>
                        <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                          {r.tasksPerformed}
                        </p>

                        {/* Per-report PDF actions: View, Download, Resend */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setPreviewReport(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                          >
                            <Eye className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Consultar PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadReportPdf(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Descargar PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUploadReportDriveAndWhatsApp(r)}
                            disabled={uploadingId === r.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            <span>{uploadingId === r.id ? 'Subiendo...' : 'Drive + WA'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleResendReportWhatsApp(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Reenviar WA</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        );
      })()}

      {/* Admission Consultation Modal opened from Vehicle Dossier */}
      {previewAdmission && (() => {
        const veh = db.vehicles.find((v) => v.id === previewAdmission.vehicleId);
        const cli = db.clients.find((c) => c.id === (previewAdmission.clientId || veh?.clientId));

        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 overflow-y-auto"
            onClick={() => setPreviewAdmission(null)}
          >
            <div
              className="bg-white text-slate-900 rounded-xl max-w-3xl w-full p-6 shadow-2xl my-8 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4" />
                  Registro de Admisión {previewAdmission.code} · {veh?.plate || previewAdmission.plate}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadAdmissionPdf(previewAdmission)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar PDF Admisión
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendAdmissionWhatsApp(previewAdmission)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Enviar WS
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewAdmission(null)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="space-y-4 mt-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <div>
                    <p className="font-bold text-slate-900">Cliente Titular</p>
                    <p>{cli?.name || 'No asignado'}</p>
                    <p>Fecha de Ingreso: {formatDateES(previewAdmission.date)}</p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">Unidad</p>
                    <p>
                      {veh ? `${veh.brand} ${veh.model} (${veh.year})` : previewAdmission.plate} ·{' '}
                      {formatNumber(previewAdmission.currentKm)} km
                    </p>
                    <p>Operador: {previewAdmission.operatorName || db.settings.technicianName}</p>
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-900 mb-1">
                    Descripción / Estado de Situación al Ingreso:
                  </p>
                  <p className="bg-slate-50 p-3 rounded-lg border border-slate-200 whitespace-pre-line">
                    {previewAdmission.description || 'Sin observaciones escritas registradas.'}
                  </p>
                </div>

                <div>
                  <p className="font-bold text-slate-900 mb-2">
                    Evidencia Fotográfica ({previewAdmission.photos.length} / 10 fotos en calidad media):
                  </p>
                  {previewAdmission.photos.length === 0 ? (
                    <p className="text-slate-500 italic">Sin fotografías adjuntas.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {previewAdmission.photos.map((photo, idx) => (
                        <div
                          key={photo.id || idx}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.name}
                            className="w-full h-44 object-cover rounded"
                          />
                          <p className="text-[11px] font-semibold text-slate-700">
                            Foto #{idx + 1}: {photo.name}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-950">
                  {ADMISSION_RETENTION_NOTICE}
                </div>

                <div className="pt-2 border-t border-slate-200 text-center text-[11px] text-slate-500">
                  {ZETA_FOOTER_TEXT}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Full A4 Report Preview Modal opened from Vehicle History */}
      {previewReport && (
        <WorkReportPreviewModal
          report={previewReport}
          client={db.clients.find((c) => c.id === previewReport.clientId)}
          vehicle={db.vehicles.find((v) => v.id === previewReport.vehicleId)}
          admission={
            previewReport.admissionId
              ? (db.admissions || []).find((a) => a.id === previewReport.admissionId)
              : undefined
          }
          settings={db.settings}
          isUploading={uploadingId === previewReport.id}
          onClose={() => setPreviewReport(null)}
          onDownloadPdf={handleDownloadReportPdf}
          onUploadDriveAndWhatsApp={(rep) => void handleUploadReportDriveAndWhatsApp(rep)}
          onDirectWhatsApp={handleResendReportWhatsApp}
        />
      )}
    </div>
  );
};
