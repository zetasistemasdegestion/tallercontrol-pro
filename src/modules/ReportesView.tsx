import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Download,
  Edit2,
  Eye,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ADMISSION_RETENTION_NOTICE,
  ChecklistItemResult,
  ChecklistStatus,
  Client,
  FinanceRecord,
  ReportPartItem,
  VehicleAdmission,
  WorkReport,
  ZETA_FOOTER_TEXT,
} from '../types';
import {
  extractCorrelativeNumber,
  formatCurrency,
  formatDateES,
  formatNumber,
  generateId,
  getMaxCorrelativeNumber,
  nextCorrelativeNumber,
  openExternalLink,
} from '../utils/formatters';
import { buildWorkReportPdf } from '../utils/pdfGenerator';
import { uploadPdfToDrive } from '../services/googleDrive';
import { buildReportWhatsAppUrl } from '../services/whatsappMessaging';

const CHECKLIST_STATUSES: ChecklistStatus[] = ['N/A', 'OK', 'Atención', 'Reemplazado'];

export const ReportesView: React.FC = () => {
  const {
    db,
    updateDb,
    googleConnected,
    connectGoogle,
    pendingReportAppointment,
    clearPendingReportAppointment,
    markReportIssuedToClient,
    requestConfirm,
    notify,
  } = useApp();

  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewReport, setPreviewReport] = useState<WorkReport | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<WorkReport, 'id'>>({
    number: 'OT-26-0001',
    date: new Date().toISOString().split('T')[0],
    clientId: '',
    vehicleId: '',
    currentKm: 0,
    nextServiceDate: '',
    nextServiceKm: 0,
    rubros: [],
    checklist: [],
    parts: [],
    tasksPerformed: '',
    laborCost: 0,
    totalCost: 0,
    observations: '',
    warranty: '',
    technicianName: db.settings.technicianName,
    technicianRole: db.settings.technicianRole,
    paymentMethod: 'Transferencia',
    admissionId: undefined,
    includeAdmissionInPdf: false,
  });

  const getSortedVehicleAdmissions = (vehId: string): VehicleAdmission[] => {
    if (!vehId) return [];
    const targetVeh = db.vehicles.find((v) => v.id === vehId);
    const targetPlate = targetVeh?.plate.trim().toUpperCase().replace(/[\s-]/g, '') || '';
    return [...(db.admissions || [])]
      .filter((a) => {
        if (a.vehicleId === vehId) return true;
        if (
          targetPlate &&
          (a.plate || '').trim().toUpperCase().replace(/[\s-]/g, '') === targetPlate
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        const cmpDate = (b.date || '').localeCompare(a.date || '');
        if (cmpDate !== 0) return cmpDate;
        return (b.createdAtIso || '').localeCompare(a.createdAtIso || '');
      });
  };

  const selectedVehicleAdmissions = useMemo(
    () => getSortedVehicleAdmissions(form.vehicleId),
    [db.admissions, db.vehicles, form.vehicleId]
  );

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

  const extraSelectedVehicle = useMemo(() => {
    if (!selectedVehicleObj) return null;
    const inClient = clientVehicles.some((v) => v.id === selectedVehicleObj.id);
    const inUnassigned = unassignedVehicles.some((v) => v.id === selectedVehicleObj.id);
    return !inClient && !inUnassigned ? selectedVehicleObj : null;
  }, [selectedVehicleObj, clientVehicles, unassignedVehicles]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.reports
      .filter((r) => {
        if (!q) return true;
        const c = db.clients.find((x) => x.id === r.clientId);
        const v = db.vehicles.find((x) => x.id === r.vehicleId);
        return `${r.number} ${c?.name || ''} ${v?.plate || ''} ${v?.brand || ''} ${v?.model || ''} ${r.tasksPerformed}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.number.localeCompare(a.number));
  }, [db.reports, db.clients, db.vehicles, search]);

  const buildChecklistForRubros = (
    rubroIds: string[],
    existing: ChecklistItemResult[]
  ): ChecklistItemResult[] => {
    const existingMap = new Map(existing.map((item) => [`${item.rubroId}::${item.itemId}`, item]));
    const next: ChecklistItemResult[] = [];
    for (const rid of rubroIds) {
      const cfg = db.settings.rubros.find((r) => r.id === rid);
      if (!cfg) continue;
      for (const tpl of cfg.checklist) {
        const key = `${rid}::${tpl.id}`;
        const prev = existingMap.get(key);
        const isEnabledInAjustes = tpl.enabled !== false;
        const wasSelectedInExisting = Boolean(prev && prev.status !== 'N/A');
        if (!isEnabledInAjustes && !wasSelectedInExisting) continue;
        next.push(
          prev
            ? {
                ...prev,
                label: tpl.label,
                unit: tpl.unit,
              }
            : {
                rubroId: rid,
                itemId: tpl.id,
                label: tpl.label,
                status: 'N/A',
                value: '',
                unit: tpl.unit,
              }
        );
      }
    }
    return next;
  };

  const summarizeSelectedInterventions = (
    rubroIds: string[],
    checklist: ChecklistItemResult[],
    fallbackText = ''
  ): string => {
    const activeSet = new Set(rubroIds);
    const selected = checklist.filter(
      (item) => activeSet.has(item.rubroId) && item.status !== 'N/A'
    );
    if (selected.length === 0) return fallbackText;
    return selected
      .map(
        (item) =>
          `• ${item.label}${
            item.value ? `: ${item.value}${item.unit ? ` ${item.unit}` : ''}` : ''
          } (${item.status})`
      )
      .join('\n');
  };

  const openNewReport = () => {
    const firstClient = db.clients[0];
    const firstVehicle = firstClient
      ? db.vehicles.find((v) => v.clientId === firstClient.id)
      : undefined;
    const allRubroIds = db.settings.rubros.map((r) => r.id);
    const defaultRubros = enabledRubros[0] ? [enabledRubros[0].id] : [];
    const nextSixMonths = new Date();
    nextSixMonths.setMonth(nextSixMonths.getMonth() + 6);
    const vehAdmissions = firstVehicle ? getSortedVehicleAdmissions(firstVehicle.id) : [];
    const newestAdmission = vehAdmissions[0];

    const todayIso = new Date().toISOString().split('T')[0];
    setEditingId(null);
    setForm({
      number: nextCorrelativeNumber(
        'OT',
        db.reports.map((r) => r.number),
        db.settings.lastWorkOrderNumber || 0,
        db.settings.reportSeriesStartNumber || 1,
        todayIso
      ),
      date: todayIso,
      clientId: firstClient?.id || '',
      vehicleId: firstVehicle?.id || '',
      currentKm: firstVehicle?.currentKm || 0,
      nextServiceDate: nextSixMonths.toISOString().split('T')[0],
      nextServiceKm: (firstVehicle?.currentKm || 0) + 10000,
      rubros: defaultRubros,
      checklist: buildChecklistForRubros(allRubroIds, []),
      parts: [],
      tasksPerformed: '',
      laborCost: 0,
      totalCost: 0,
      observations: '',
      warranty: '',
      technicianName: db.settings.technicianName,
      technicianRole: db.settings.technicianRole,
      appointmentId: undefined,
      paymentMethod: 'Transferencia',
      admissionId: newestAdmission?.id,
      includeAdmissionInPdf: false,
    });
    setEditorOpen(true);
  };

  // Pre-fill a new Work Report automatically when launched from a "Listo" appointment
  useEffect(() => {
    if (!pendingReportAppointment) return;
    const apt = pendingReportAppointment;
    const vehicle = db.vehicles.find((v) => v.id === apt.vehicleId);
    const allRubroIds = db.settings.rubros.map((r) => r.id);
    const defaultRubros =
      apt.rubros.length > 0 ? apt.rubros : enabledRubros[0] ? [enabledRubros[0].id] : [];
    const nextSixMonths = new Date();
    nextSixMonths.setMonth(nextSixMonths.getMonth() + 6);
    const currentKm = vehicle?.currentKm || 0;
    const kmStep = vehicle?.type === 'Moto' ? 4000 : 10000;
    const vehAdmissions = apt.vehicleId ? getSortedVehicleAdmissions(apt.vehicleId) : [];
    const newestAdmission = vehAdmissions[0];

    const todayIso = new Date().toISOString().split('T')[0];
    setEditingId(null);
    setForm({
      number: nextCorrelativeNumber(
        'OT',
        db.reports.map((r) => r.number),
        db.settings.lastWorkOrderNumber || 0,
        db.settings.reportSeriesStartNumber || 1,
        todayIso
      ),
      date: todayIso,
      clientId: apt.clientId,
      vehicleId: apt.vehicleId,
      currentKm,
      nextServiceDate: nextSixMonths.toISOString().split('T')[0],
      nextServiceKm: currentKm + kmStep,
      rubros: defaultRubros,
      checklist: buildChecklistForRubros(allRubroIds, []),
      parts: [],
      tasksPerformed: '',
      laborCost: 0,
      totalCost: 0,
      observations: apt.notes || '',
      warranty: '',
      technicianName: db.settings.technicianName,
      technicianRole: db.settings.technicianRole,
      appointmentId: apt.id,
      paymentMethod: 'Transferencia',
      admissionId: newestAdmission?.id,
      includeAdmissionInPdf: false,
    });
    setEditorOpen(true);
    clearPendingReportAppointment();
  }, [pendingReportAppointment]);

  const openEditReport = (rep: WorkReport) => {
    const linkedFinance = db.finances.find((f) => f.relatedReportNumber === rep.number);
    const allRubroIds = db.settings.rubros.map((r) => r.id);
    const vehAdmissions = getSortedVehicleAdmissions(rep.vehicleId);
    const effectiveAdmissionId =
      rep.admissionId && vehAdmissions.some((a) => a.id === rep.admissionId)
        ? rep.admissionId
        : vehAdmissions[0]?.id;
    const builtChecklist = buildChecklistForRubros(allRubroIds, rep.checklist);
    setEditingId(rep.id);
    setForm({
      ...rep,
      paymentMethod: rep.paymentMethod || linkedFinance?.paymentMethod || 'Transferencia',
      checklist: builtChecklist,
      tasksPerformed: summarizeSelectedInterventions(
        rep.rubros,
        builtChecklist,
        rep.tasksPerformed
      ),
      admissionId: effectiveAdmissionId,
      includeAdmissionInPdf:
        vehAdmissions.length > 0 ? Boolean(rep.includeAdmissionInPdf) : false,
    });
    setEditorOpen(true);
  };

  const handleVehicleChange = (vehicleId: string) => {
    const v = db.vehicles.find((x) => x.id === vehicleId);
    const nextSixMonths = new Date();
    nextSixMonths.setMonth(nextSixMonths.getMonth() + 6);
    const vehAdmissions = getSortedVehicleAdmissions(vehicleId);
    const newestAdmission = vehAdmissions[0];
    setForm((prev) => ({
      ...prev,
      vehicleId,
      currentKm: v?.currentKm || 0,
      nextServiceKm: (v?.currentKm || 0) + (v?.type === 'Moto' ? 4000 : 10000),
      nextServiceDate: v?.nextServiceDate || nextSixMonths.toISOString().split('T')[0],
      admissionId: newestAdmission?.id,
      includeAdmissionInPdf: vehAdmissions.length > 0 ? prev.includeAdmissionInPdf : false,
    }));
  };

  const toggleReportRubro = (rubroId: string) => {
    setForm((prev) => {
      const nextRubros = prev.rubros.includes(rubroId)
        ? prev.rubros.filter((r) => r !== rubroId)
        : [...prev.rubros, rubroId];
      const nextChecklist = buildChecklistForRubros(
        db.settings.rubros.map((r) => r.id),
        prev.checklist
      );
      return {
        ...prev,
        rubros: nextRubros,
        checklist: nextChecklist,
        tasksPerformed: summarizeSelectedInterventions(nextRubros, nextChecklist),
      };
    });
  };

  const updateChecklistItem = (
    rubroId: string,
    itemId: string,
    patch: Partial<ChecklistItemResult>
  ) => {
    setForm((prev) => {
      const nextChecklist = prev.checklist.map((item) => {
        if (item.rubroId !== rubroId || item.itemId !== itemId) return item;
        const autoPromoteStatus =
          patch.value !== undefined &&
          patch.value.trim() !== '' &&
          patch.status === undefined &&
          item.status === 'N/A'
            ? ('OK' as ChecklistStatus)
            : undefined;
        return {
          ...item,
          ...patch,
          ...(autoPromoteStatus ? { status: autoPromoteStatus } : {}),
        };
      });
      return {
        ...prev,
        checklist: nextChecklist,
        tasksPerformed: summarizeSelectedInterventions(prev.rubros, nextChecklist),
      };
    });
  };

  const toggleInterventionSelection = (rubroId: string, itemId: string) => {
    setForm((prev) => {
      const nextChecklist = prev.checklist.map((item) => {
        if (item.rubroId !== rubroId || item.itemId !== itemId) return item;
        const nextStatus: ChecklistStatus = item.status === 'N/A' ? 'OK' : 'N/A';
        return { ...item, status: nextStatus };
      });
      return {
        ...prev,
        checklist: nextChecklist,
        tasksPerformed: summarizeSelectedInterventions(prev.rubros, nextChecklist),
      };
    });
  };

  const setAllReportRubroInterventions = (rubroId: string, selectAll: boolean) => {
    setForm((prev) => {
      const nextChecklist = prev.checklist.map((item) => {
        if (item.rubroId !== rubroId) return item;
        return {
          ...item,
          status: (selectAll ? (item.status === 'N/A' ? 'OK' : item.status) : 'N/A') as ChecklistStatus,
        };
      });
      return {
        ...prev,
        checklist: nextChecklist,
        tasksPerformed: summarizeSelectedInterventions(prev.rubros, nextChecklist),
      };
    });
  };

  const addPartRow = () => {
    setForm((prev) => ({
      ...prev,
      parts: [...prev.parts, { id: generateId('part'), description: '', quantity: 1, unitPrice: 0 }],
    }));
  };

  const updatePartRow = (id: string, patch: Partial<ReportPartItem>) => {
    setForm((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const removePartRow = (id: string) => {
    setForm((prev) => ({
      ...prev,
      parts: prev.parts.filter((p) => p.id !== id),
    }));
  };

  const partsTotal = form.parts.reduce((acc, p) => acc + p.quantity * p.unitPrice, 0);
  const grandTotal = partsTotal + (Number(form.laborCost) || 0);

  const handleSaveReport = (e: React.FormEvent) => {
    e.preventDefault();
    const validClient = db.clients.find((c) => c.id === form.clientId);
    if (!validClient || !form.vehicleId) {
      notify(
        'error',
        'Seleccioná un cliente titular válido y un vehículo antes de guardar o emitir la orden de trabajo.'
      );
      return;
    }

    const computedTasks = summarizeSelectedInterventions(
      form.rubros,
      form.checklist,
      form.tasksPerformed
    ).trim();

    if (!computedTasks) {
      notify(
        'error',
        'Seleccioná mediante checkbox al menos una acción o intervención técnica de la lista del rubro antes de guardar el reporte.'
      );
      return;
    }

    const existingReport = editingId ? db.reports.find((r) => r.id === editingId) : null;
    // Immutable number: existing reports always keep their original number;
    // new reports always receive the next monotonic correlative (never reusing deleted numbers).
    const assignedNumber = existingReport
      ? existingReport.number
      : nextCorrelativeNumber(
          'OT',
          db.reports.map((r) => r.number),
          db.settings.lastWorkOrderNumber || 0,
          db.settings.reportSeriesStartNumber || 1,
          form.date
        );

    const hasAvailableAdmissions = selectedVehicleAdmissions.length > 0;
    const resolvedAdmissionId = hasAvailableAdmissions
      ? form.admissionId || selectedVehicleAdmissions[0].id
      : undefined;
    const resolvedIncludeAdmission =
      hasAvailableAdmissions && Boolean(form.includeAdmissionInPdf && resolvedAdmissionId);

    const savedReport: WorkReport = {
      ...form,
      tasksPerformed: computedTasks,
      id: editingId || generateId('rep'),
      number: assignedNumber,
      totalCost: grandTotal,
      technicianName: db.settings.technicianName,
      technicianRole: db.settings.technicianRole,
      admissionId: resolvedAdmissionId,
      includeAdmissionInPdf: resolvedIncludeAdmission,
    };

    const currentVeh = db.vehicles.find((v) => v.id === savedReport.vehicleId);
    const vehicleWasUnassigned = Boolean(
      currentVeh && (!currentVeh.clientId || !db.clients.some((c) => c.id === currentVeh.clientId))
    );

    updateDb((prev) => {
      const nextReports = editingId
        ? prev.reports.map((r) =>
            r.id === editingId ? { ...savedReport, number: r.number } : r
          )
        : [savedReport, ...prev.reports];

      const nextLastWorkOrderNumber = Math.max(
        prev.settings.lastWorkOrderNumber || 0,
        extractCorrelativeNumber(assignedNumber),
        getMaxCorrelativeNumber(nextReports.map((r) => r.number))
      );

      // Automatically update vehicle currentKm, nextServiceDate/Km, and assign new titular if previously unlinked
      const nextVehicles = prev.vehicles.map((v) => {
        if (v.id !== savedReport.vehicleId) return v;
        const hadNoOwner = !v.clientId || !prev.clients.some((c) => c.id === v.clientId);
        return {
          ...v,
          ...(hadNoOwner ? { clientId: savedReport.clientId } : {}),
          currentKm: Math.max(v.currentKm, savedReport.currentKm),
          nextServiceDate: savedReport.nextServiceDate || v.nextServiceDate,
          nextServiceKm: savedReport.nextServiceKm || v.nextServiceKm,
        };
      });

      // Link order number on the originating appointment (remains "Listo" until emitted to client)
      const nextAppointments = savedReport.appointmentId
        ? prev.appointments.map((a) =>
            a.id === savedReport.appointmentId
              ? { ...a, relatedReportNumber: savedReport.number }
              : a
          )
        : prev.appointments;

      // Automatically accredit or update the service income in Caja & Finanzas without operator intervention
      const vehForDesc = prev.vehicles.find((v) => v.id === savedReport.vehicleId);
      const vehSummary = vehForDesc
        ? `${vehForDesc.brand} ${vehForDesc.model} (${vehForDesc.plate})`
        : 'Vehículo';
      const autoDescription = `Servicio Técnico ${savedReport.number} — ${vehSummary} (${validClient.name})`;
      const primaryRubro = savedReport.rubros[0] || 'mecanica_general';
      const existingFin = prev.finances.find((f) => f.relatedReportNumber === savedReport.number);

      let nextFinances = prev.finances;
      if (savedReport.totalCost > 0) {
        const autoFinRecord: FinanceRecord = {
          id: existingFin?.id || `fin-auto-${savedReport.number}`,
          date: savedReport.date,
          type: 'Ingreso',
          category: 'Servicio Técnico Brindado (OT)',
          rubroId: primaryRubro,
          paymentMethod: savedReport.paymentMethod || existingFin?.paymentMethod || 'Transferencia',
          description: autoDescription,
          amount: savedReport.totalCost,
          relatedReportNumber: savedReport.number,
        };
        nextFinances = existingFin
          ? prev.finances.map((f) =>
              f.relatedReportNumber === savedReport.number ? autoFinRecord : f
            )
          : [autoFinRecord, ...prev.finances];
      } else if (existingFin) {
        nextFinances = prev.finances.filter((f) => f.relatedReportNumber !== savedReport.number);
      }

      return {
        ...prev,
        reports: nextReports,
        vehicles: nextVehicles,
        appointments: nextAppointments,
        finances: nextFinances,
        settings: {
          ...prev.settings,
          lastWorkOrderNumber: nextLastWorkOrderNumber,
        },
      };
    });

    setEditorOpen(false);
    setPreviewReport(savedReport);
    if (vehicleWasUnassigned && currentVeh) {
      notify(
        'success',
        `Orden ${savedReport.number} guardada, ingreso acreditado automáticamente en Caja y vehículo ${currentVeh.plate} vinculado a ${validClient.name}.`
      );
    } else {
      notify(
        'success',
        `Orden ${savedReport.number} guardada e ingreso por servicio (${formatCurrency(savedReport.totalCost)}) acreditado automáticamente en Caja & Finanzas.`
      );
    }
  };

  const handleDeleteReport = async (rep: WorkReport) => {
    const confirmed = await requestConfirm({
      title: `Eliminar reporte ${rep.number}`,
      description: `Esta acción eliminará la orden de trabajo y su ingreso automático asociado en Caja. El número ${rep.number} quedará reservado y no volverá a asignarse a nuevas órdenes.`,
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;

    updateDb((prev) => {
      const preservedLastNumber = getMaxCorrelativeNumber(
        [rep.number, ...prev.reports.map((r) => r.number)],
        prev.settings.lastWorkOrderNumber || 0
      );
      return {
        ...prev,
        reports: prev.reports.filter((r) => r.id !== rep.id),
        finances: prev.finances.filter((f) => f.relatedReportNumber !== rep.number),
        settings: {
          ...prev.settings,
          lastWorkOrderNumber: preservedLastNumber,
        },
      };
    });
    notify('info', `Reporte ${rep.number} e ingreso automático de Caja eliminados.`);
  };

  const requireValidReportClient = (rep: WorkReport): Client | null => {
    const client = db.clients.find((c) => c.id === rep.clientId);
    if (!client) {
      notify(
        'error',
        `La orden ${rep.number} no tiene un cliente titular asignado. Editá el reporte para asignar el nuevo titular antes de emitirlo.`
      );
      return null;
    }
    return client;
  };

  const getLinkedAdmissionForReport = (rep: WorkReport): VehicleAdmission | undefined => {
    if (!rep.includeAdmissionInPdf || !rep.admissionId) return undefined;
    return (db.admissions || []).find((a) => a.id === rep.admissionId);
  };

  const handleDownloadPdf = (rep: WorkReport) => {
    const client = requireValidReportClient(rep);
    if (!client) return;
    const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
    const linkedAdm = getLinkedAdmissionForReport(rep);
    const doc = buildWorkReportPdf(rep, client, vehicle, db.settings, linkedAdm);
    const safePlate = (vehicle?.plate || 'vehiculo').replace(/\s+/g, '_');
    doc.save(`${rep.number}_${safePlate}.pdf`);
    markReportIssuedToClient(rep);
  };

  const handleUploadToDriveAndWhatsApp = async (rep: WorkReport) => {
    const client = requireValidReportClient(rep);
    if (!client) return;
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
      title: 'Subir PDF a Carpeta de Reportes y compartir por WhatsApp',
      description: `Se subirá el archivo "${rep.number}.pdf" a la Carpeta de Reportes configurada en Google Drive (Zeta Sistemas) con enlace de solo lectura para compartirlo por WhatsApp con ${client.name}.`,
      confirmLabel: 'Subir y abrir WhatsApp',
    });
    if (!confirmed) return;

    setUploadingId(rep.id);
    try {
      const linkedAdm = getLinkedAdmissionForReport(rep);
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

      updateDb((prev) => ({
        ...prev,
        reports: prev.reports.map((r) =>
          r.id === rep.id ? { ...r, driveFileId: fileId, driveWebViewLink: webViewLink } : r
        ),
      }));

      if (previewReport?.id === rep.id) {
        setPreviewReport({ ...rep, driveFileId: fileId, driveWebViewLink: webViewLink });
      }

      openExternalLink(
        buildReportWhatsAppUrl({
          report: rep,
          client,
          vehicle,
          settings: db.settings,
          mode: 'drive_upload',
          driveFileId: fileId,
          driveWebViewLink: webViewLink,
        })
      );
      markReportIssuedToClient(rep);
      notify('success', 'PDF subido a Google Drive y enlace preparado en WhatsApp.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al subir PDF a Google Drive.');
    } finally {
      setUploadingId(null);
    }
  };

  const handleDirectWhatsApp = (rep: WorkReport) => {
    const client = requireValidReportClient(rep);
    if (!client) return;
    const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
    openExternalLink(
      buildReportWhatsAppUrl({
        report: rep,
        client,
        vehicle,
        settings: db.settings,
        mode: 'direct_summary',
      })
    );
    markReportIssuedToClient(rep);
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
            placeholder="Buscar por N° orden, patente, cliente o tarea..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openNewReport}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Nueva Orden de Trabajo</span>
        </button>
      </div>

      {/* Reports List */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredReports.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No hay órdenes de trabajo registradas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">Orden / Fecha</th>
                  <th className="py-3 px-4">Vehículo y Cliente</th>
                  <th className="py-3 px-4">Rubros Intervenidos</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredReports.map((rep) => {
                  const client = db.clients.find((c) => c.id === rep.clientId);
                  const vehicle = db.vehicles.find((v) => v.id === rep.vehicleId);
                  const rubrosLabel = rep.rubros
                    .map((id) => db.settings.rubros.find((r) => r.id === id)?.name || id)
                    .join(' · ');

                  return (
                    <tr
                      key={rep.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {rep.number}
                        </div>
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-400">
                          {formatDateES(rep.date)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono">{vehicle?.plate || '-'}</span>{' '}
                          <span className="text-slate-400">·</span>{' '}
                          {vehicle ? `${vehicle.brand} ${vehicle.model}` : '-'}
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-300">
                          {client?.name || '-'} · <span className="font-mono">{formatNumber(rep.currentKm)} km</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 dark:text-slate-300 max-w-xs">
                        {rubrosLabel || 'General'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatCurrency(rep.totalCost)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewReport(rep)}
                            title="Vista previa A4 / Imprimir"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(rep)}
                            title="Descargar PDF"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUploadToDriveAndWhatsApp(rep)}
                            disabled={uploadingId === rep.id}
                            title="Subir PDF a Google Drive y enviar por WhatsApp"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                          >
                            <CloudUpload className="h-3.5 w-3.5" />
                            <span className="hidden xl:inline">
                              {uploadingId === rep.id ? 'Subiendo...' : 'Drive + WA'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditReport(rep)}
                            title="Editar orden"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteReport(rep)}
                            title="Eliminar orden"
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

      {/* Create / Edit Work Order Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingId ? `Editar Orden ${form.number}` : `Nueva Orden de Trabajo · ${form.number}`}
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-400">
                  Los checklists técnicos se adaptan automáticamente según los rubros seleccionados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveReport} className="space-y-6">
              {/* Header fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    <span>N° Correlativo</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="h-3 w-3" />
                      No editable
                    </span>
                  </label>
                  <div
                    aria-label="Número correlativo de orden de trabajo bloqueado"
                    title="Numeración correlativa automática, no editable y no reutilizable"
                    className="flex items-center justify-between w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-3 py-2 font-mono text-sm font-bold text-slate-700 dark:text-slate-200 cursor-not-allowed select-none"
                  >
                    <span>{form.number}</span>
                    <Lock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setForm((p) => ({
                        ...p,
                        date: nextDate,
                        number: editingId
                          ? p.number
                          : nextCorrelativeNumber(
                              'OT',
                              db.reports.map((r) => r.number),
                              db.settings.lastWorkOrderNumber || 0,
                              db.settings.reportSeriesStartNumber || 1,
                              nextDate
                            ),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Cliente Titular (requerido)
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      // If user currently picked an unassigned vehicle, preserve it so they can link it to this new titular
                      const keepUnassigned = selectedVehicleIsUnassigned && form.vehicleId;
                      const fv = keepUnassigned
                        ? selectedVehicleObj
                        : db.vehicles.find((v) => v.clientId === cid);
                      const fvAdmissions = fv ? getSortedVehicleAdmissions(fv.id) : [];
                      setForm((p) => ({
                        ...p,
                        clientId: cid,
                        vehicleId: fv?.id || '',
                        currentKm: fv?.currentKm || 0,
                        nextServiceKm: (fv?.currentKm || 0) + (fv?.type === 'Moto' ? 4000 : 10000),
                        admissionId: fvAdmissions[0]?.id,
                        includeAdmissionInPdf:
                          fvAdmissions.length > 0 ? p.includeAdmissionInPdf : false,
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar titular...</option>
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
                    onChange={(e) => handleVehicleChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar...</option>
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
                    {extraSelectedVehicle && (
                      <optgroup label="Vehículo actual de la orden">
                        <option value={extraSelectedVehicle.id}>
                          {extraSelectedVehicle.plate} — {extraSelectedVehicle.brand}{' '}
                          {extraSelectedVehicle.model}
                        </option>
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {selectedVehicleIsUnassigned && selectedVehicleObj && (
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-200">
                  {form.clientId ? (
                    <>
                      <strong>Reasignación de titular:</strong> el vehículo{' '}
                      <span className="font-mono font-bold">{selectedVehicleObj.plate}</span> estaba sin titular asignado. Al guardar este reporte quedará vinculado automáticamente a{' '}
                      <strong>{db.clients.find((c) => c.id === form.clientId)?.name}</strong>, conservando todo su historial previo.
                    </>
                  ) : (
                    <>
                      <strong>Titular requerido:</strong> el vehículo{' '}
                      <span className="font-mono font-bold">{selectedVehicleObj.plate}</span> no tiene propietario asignado. Seleccioná un <strong>Cliente Titular</strong> para poder guardar y emitir el reporte.
                    </>
                  )}
                </div>
              )}

              {/* Mileage & Next Service */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Kilometraje Actual
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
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

              {/* Optional Admission PDF Attachment Selector (with visible creation dates & newest-first selection) */}
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/25 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                      Ficha de Admisión de Vehículo Correspondiente a esta Orden (Opcional en PDF)
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    Vigencia en base de datos: 5 años
                  </span>
                </div>

                {!form.vehicleId ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Seleccioná primero un vehículo para verificar si posee registros de Admisión disponibles.
                  </p>
                ) : selectedVehicleAdmissions.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                    Este vehículo no registra ninguna ficha de Admisión en la base de datos — <strong>no se adjuntará PDF de Admisión</strong> al reporte.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(form.includeAdmissionInPdf)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setForm((p) => ({
                            ...p,
                            includeAdmissionInPdf: checked,
                            admissionId: p.admissionId || selectedVehicleAdmissions[0]?.id,
                          }));
                        }}
                        className="mt-0.5 h-4 w-4 rounded accent-amber-600 cursor-pointer"
                      />
                      <div className="text-xs">
                        <span className="font-bold text-slate-900 dark:text-white">
                          Incluir el PDF de la Admisión seleccionada dentro del Reporte de esta Orden de Trabajo
                        </span>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                          Revisá la <strong>fecha de creación</strong> del registro de Admisión (se preselecciona automáticamente el más reciente en caso de existir ingresos anteriores).
                        </p>
                      </div>
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {selectedVehicleAdmissions.map((adm, idx) => {
                        const isNewest = idx === 0;
                        const activeId = form.admissionId || selectedVehicleAdmissions[0]?.id;
                        const isSelected = activeId === adm.id;

                        return (
                          <div
                            key={adm.id}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                admissionId: adm.id,
                              }))
                            }
                            className={`rounded-lg border p-3 cursor-pointer transition-all ${
                              isSelected
                                ? 'border-amber-500 bg-white dark:bg-slate-900 ring-2 ring-amber-500/30'
                                : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 hover:border-amber-400'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="radio"
                                  name="reportAdmissionSelect"
                                  checked={isSelected}
                                  onChange={() =>
                                    setForm((p) => ({
                                      ...p,
                                      admissionId: adm.id,
                                    }))
                                  }
                                  className="accent-amber-600"
                                />
                                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                  {adm.code}
                                </span>
                              </div>
                              {isNewest ? (
                                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  ★ MÁS RECIENTE
                                </span>
                              ) : (
                                <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                  Registro anterior
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 text-xs text-slate-700 dark:text-slate-200 space-y-0.5">
                              <p className="font-semibold text-amber-800 dark:text-amber-300">
                                Fecha de creación: {formatDateES(adm.date)}
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-2">
                                <span>Km ingreso: {formatNumber(adm.currentKm)} km</span>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <Camera className="h-3 w-3 text-amber-500" />
                                  {adm.photos.length} foto(s)
                                </span>
                              </p>
                              {adm.description && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {adm.description}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-amber-200/70 dark:border-amber-800/50">
                  {ADMISSION_RETENTION_NOTICE}
                </p>
              </div>

              {/* Dynamic Rubro Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                  Rubros Intervenidos (seleccioná para desplegar sus acciones e intervenciones técnicas)
                </label>
                <div className="flex flex-wrap gap-2">
                  {enabledRubros.map((r) => {
                    const active = form.rubros.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggleReportRubro(r.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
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

              {/* Selectable Actions / Interventions List (Configured in Ajustes, Non-Editable Labels) */}
              {form.rubros.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Listado de Acciones e Intervenciones Técnicas (Seleccioná las realizadas)
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Marcá con checkbox las acciones realizadas. Este listado proviene de lo habilitado por el taller en el menú <strong>Intervenciones</strong> (o <strong>Ajustes</strong>) y no es editable en el Reporte.
                      </p>
                    </div>
                  </div>
                  {form.rubros.map((rid) => {
                    const rubro = db.settings.rubros.find((r) => r.id === rid);
                    const items = form.checklist.filter((c) => c.rubroId === rid);
                    if (!rubro) return null;
                    const selectedCount = items.filter((i) => i.status !== 'N/A').length;
                    const hasCategories = rubro.checklist.some((x) => Boolean(x.category));

                    const groupedMap = new Map<string, typeof items>();
                    const groupOrder: string[] = [];
                    for (const item of items) {
                      const tpl = rubro.checklist.find((t) => t.id === item.itemId);
                      const catName =
                        tpl?.category?.trim() ||
                        (tpl?.custom && hasCategories
                          ? '🔧 Intervenciones Personalizadas del Taller'
                          : '');
                      if (!groupedMap.has(catName)) {
                        groupedMap.set(catName, []);
                        groupOrder.push(catName);
                      }
                      groupedMap.get(catName)!.push(item);
                    }

                    return (
                      <div
                        key={rid}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
                      >
                        <div className="bg-slate-100 dark:bg-slate-800 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {rubro.name}{' '}
                            <span className="font-normal text-slate-600 dark:text-slate-400">
                              ({selectedCount} de {items.length} seleccionadas)
                            </span>
                          </span>
                          {items.length > 0 && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setAllReportRubroInterventions(rid, true)}
                                className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Seleccionar todas
                              </button>
                              <button
                                type="button"
                                onClick={() => setAllReportRubroInterventions(rid, false)}
                                className="rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                Limpiar
                              </button>
                            </div>
                          )}
                        </div>
                        {items.length === 0 ? (
                          <div className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                            No hay intervenciones habilitadas para este rubro. Podés activarlas o agregar nuevas desde el menú <strong>Intervenciones</strong>.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-slate-800">
                            {groupOrder.map((catName) => {
                              const catItems = groupedMap.get(catName) || [];
                              return (
                                <React.Fragment key={`${rid}-cat-${catName || 'general'}`}>
                                  {catName && (
                                    <div className="bg-slate-50 dark:bg-slate-800/70 px-4 py-1.5 text-[11px] font-extrabold text-amber-900 dark:text-amber-300">
                                      {catName}
                                    </div>
                                  )}
                                  {catItems.map((item) => {
                                    const tpl = rubro.checklist.find((t) => t.id === item.itemId);
                                    const isSelected = item.status !== 'N/A';

                                    return (
                                      <div
                                        key={`${rid}-${item.itemId}`}
                                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 transition-colors ${
                                          isSelected
                                            ? 'bg-amber-50/50 dark:bg-amber-950/25'
                                            : 'bg-white dark:bg-slate-900'
                                        }`}
                                      >
                                        <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                                          <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() =>
                                              toggleInterventionSelection(rid, item.itemId)
                                            }
                                            className="h-4 w-4 rounded accent-amber-600 shrink-0 cursor-pointer"
                                          />
                                          <span
                                            className={`text-xs font-medium ${
                                              isSelected
                                                ? 'font-bold text-slate-900 dark:text-white'
                                                : 'text-slate-700 dark:text-slate-300'
                                            }`}
                                          >
                                            {item.label}
                                          </span>
                                        </label>
                                        <div className="flex flex-wrap items-center gap-2">
                                          {tpl?.unit && (
                                            <div className="flex items-center gap-1">
                                              <input
                                                type="text"
                                                value={item.value || ''}
                                                onChange={(e) =>
                                                  updateChecklistItem(rid, item.itemId, {
                                                    value: e.target.value,
                                                  })
                                                }
                                                placeholder={tpl.placeholder || 'Valor'}
                                                className="w-28 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 font-mono text-xs text-slate-900 dark:text-white"
                                              />
                                              <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                                {tpl.unit}
                                              </span>
                                            </div>
                                          )}
                                          <select
                                            value={item.status}
                                            onChange={(e) =>
                                              updateChecklistItem(rid, item.itemId, {
                                                status: e.target.value as ChecklistStatus,
                                              })
                                            }
                                            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white"
                                          >
                                            {CHECKLIST_STATUSES.map((st) => (
                                              <option key={st} value={st}>
                                                {st}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </React.Fragment>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Parts Used */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Repuestos e Insumos Utilizados
                  </h4>
                  <button
                    type="button"
                    onClick={addPartRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Agregar repuesto</span>
                  </button>
                </div>

                {form.parts.map((part) => (
                  <div
                    key={part.id}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      placeholder="Descripción del repuesto o insumo"
                      value={part.description}
                      onChange={(e) => updatePartRow(part.id, { description: e.target.value })}
                      className="col-span-12 sm:col-span-6 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      value={part.quantity}
                      onChange={(e) =>
                        updatePartRow(part.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                    />
                    <div className="relative col-span-6 sm:col-span-3">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-500 dark:text-slate-400"
                      >
                        $
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Precio unit."
                        value={part.unitPrice > 0 ? String(part.unitPrice) : ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, '');
                          updatePartRow(part.id, { unitPrice: digits ? Number(digits) : 0 });
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-7 pr-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removePartRow(part.id)}
                      aria-label="Quitar repuesto"
                      className="col-span-2 sm:col-span-1 flex justify-center rounded-lg p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      Mano de Obra ($)
                    </label>
                    <div className="relative">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-slate-500 dark:text-slate-400"
                      >
                        $
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Ej. 45000"
                        value={form.laborCost > 0 ? String(form.laborCost) : ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, '');
                          setForm((p) => ({ ...p, laborCost: digits ? Number(digits) : 0 }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-7 pr-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      Medio de Pago (Caja Automática)
                    </label>
                    <select
                      value={form.paymentMethod || 'Transferencia'}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          paymentMethod: e.target.value as FinanceRecord['paymentMethod'],
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="Transferencia">Transferencia</option>
                      <option value="Efectivo">Efectivo</option>
                      <option value="Tarjeta Débito">Tarjeta Débito</option>
                      <option value="Tarjeta Crédito">Tarjeta Crédito</option>
                      <option value="Mercado Pago">Mercado Pago</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-end rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2">
                    <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      Total OT (Ingreso automático a Caja)
                    </span>
                    <span className="font-mono text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {formatCurrency(grandTotal)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Non-editable Selected Tasks Summary + Editable Observations & Warranty */}
              <div className="space-y-3">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Tareas / Intervenciones Realizadas (Seleccionadas de la lista)
                    </label>
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      <Lock className="h-3 w-3 text-amber-600" />
                      No editable en Reporte · Selección desde lista configurada en Ajustes
                    </span>
                  </div>
                  <div
                    aria-readonly="true"
                    className="w-full min-h-[72px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-line select-none"
                  >
                    {form.tasksPerformed ? (
                      form.tasksPerformed
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 italic">
                        Marcá mediante checkbox una o más acciones / intervenciones técnicas en el listado superior para incluirlas en el Reporte...
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      Observaciones / Recomendaciones
                    </label>
                    <textarea
                      rows={2}
                      value={form.observations}
                      onChange={(e) => setForm((p) => ({ ...p, observations: e.target.value }))}
                      placeholder="Ej. Controlar nivel de fluidos a los 1.000 km y revisar pastillas traseras en el próximo service."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                      Garantía
                    </label>
                    <textarea
                      rows={2}
                      value={form.warranty}
                      onChange={(e) => setForm((p) => ({ ...p, warranty: e.target.value }))}
                      placeholder={
                        db.settings.defaultWarranty
                          ? `Ej. ${db.settings.defaultWarranty}`
                          : 'Ej. Garantía de 90 días o 5.000 km sobre mano de obra y repuestos provistos por el taller.'
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 hover:bg-amber-700 px-5 py-2 text-sm font-semibold text-white"
                >
                  Guardar y Previsualizar PDF
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 Print & Share Preview Modal */}
      {previewReport && (() => {
        const client = db.clients.find((c) => c.id === previewReport.clientId);
        const vehicle = db.vehicles.find((v) => v.id === previewReport.vehicleId);
        const techName = db.settings.technicianName?.trim() || previewReport.technicianName || 'Técnico';
        const techRole = db.settings.technicianRole?.trim() || previewReport.technicianRole || 'Técnico Mecánico';

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 overflow-y-auto"
            onClick={() => setPreviewReport(null)}
          >
            <div
              className="w-full max-w-3xl my-auto rounded-xl bg-white text-slate-900 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Action Toolbar (hidden on print) */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white px-5 py-3 no-print">
                <span className="font-mono text-sm font-bold">{previewReport.number}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(previewReport)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!requireValidReportClient(previewReport)) return;
                      markReportIssuedToClient(previewReport);
                      window.print();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Imprimir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUploadToDriveAndWhatsApp(previewReport)}
                    disabled={uploadingId === previewReport.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <CloudUpload className="h-3.5 w-3.5" />
                    <span>
                      {uploadingId === previewReport.id ? 'Subiendo...' : 'Subir a Drive + WhatsApp'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDirectWhatsApp(previewReport)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewReport(null)}
                    aria-label="Cerrar vista previa"
                    className="rounded-lg p-1.5 hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* A4 Sheet Content */}
              <div className="p-6 sm:p-8 space-y-5 max-h-[82vh] overflow-y-auto print:max-h-none">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-slate-900 pb-4">
                  <div className="flex items-center gap-4">
                    {db.settings.logoDataUrl && (
                      <img
                        src={db.settings.logoDataUrl}
                        alt="Logo del taller"
                        referrerPolicy="no-referrer"
                        className="h-14 w-auto object-contain"
                      />
                    )}
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900">
                        {db.settings.workshopName}
                      </h2>
                      <p className="text-xs text-slate-700">
                        {[db.settings.address, db.settings.locality, db.settings.phone]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right">
                    <div className="text-xs font-bold text-amber-700">ORDEN DE TRABAJO</div>
                    <div className="font-mono text-xl font-extrabold text-slate-900">
                      {previewReport.number}
                    </div>
                    <div className="font-mono text-xs text-slate-700">
                      {formatDateES(previewReport.date)}
                    </div>
                  </div>
                </div>

                {/* Client & Vehicle */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">Cliente</div>
                    <div>{client?.name || '-'}</div>
                    <div>Tel: {client?.phone || '-'}</div>
                    <div>{[client?.address, client?.locality].filter(Boolean).join(', ') || '-'}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">Vehículo</div>
                    <div>
                      <span className="font-mono font-bold">{vehicle?.plate || '-'}</span> ({vehicle?.type || '-'}) ·{' '}
                      {vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.year})` : '-'}
                    </div>
                    <div>Kilometraje: <span className="font-mono font-semibold">{formatNumber(previewReport.currentKm)} km</span></div>
                    <div>
                      Próximo service: <span className="font-mono">{formatDateES(previewReport.nextServiceDate)}</span> ·{' '}
                      <span className="font-mono">{formatNumber(previewReport.nextServiceKm)} km</span>
                    </div>
                  </div>
                </div>

                {/* Checklist */}
                {previewReport.checklist.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 mb-2">
                      Control Técnico y Mediciones
                    </h4>
                    <table className="w-full text-xs border border-slate-200">
                      <thead className="bg-slate-100 text-slate-900">
                        <tr>
                          <th className="py-1.5 px-2.5 text-left">Rubro</th>
                          <th className="py-1.5 px-2.5 text-left">Ítem</th>
                          <th className="py-1.5 px-2.5 text-left">Estado</th>
                          <th className="py-1.5 px-2.5 text-right">Medición</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {previewReport.checklist.map((c) => (
                          <tr key={`${c.rubroId}-${c.itemId}`}>
                            <td className="py-1.5 px-2.5 font-medium">
                              {db.settings.rubros.find((r) => r.id === c.rubroId)?.name || c.rubroId}
                            </td>
                            <td className="py-1.5 px-2.5">{c.label}</td>
                            <td className="py-1.5 px-2.5 font-semibold">{c.status}</td>
                            <td className="py-1.5 px-2.5 text-right font-mono">
                              {c.value ? `${c.value}${c.unit ? ` ${c.unit}` : ''}` : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Tasks */}
                <div>
                  <h4 className="text-xs font-bold text-slate-900 mb-1">Tareas Realizadas</h4>
                  <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                    {previewReport.tasksPerformed}
                  </p>
                </div>

                {/* Parts & Totals */}
                <table className="w-full text-xs border border-slate-200">
                  <thead className="bg-slate-100 text-slate-900">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left">Concepto</th>
                      <th className="py-1.5 px-2.5 text-center">Cant.</th>
                      <th className="py-1.5 px-2.5 text-right">Unitario</th>
                      <th className="py-1.5 px-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {previewReport.parts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-1.5 px-2.5">{p.description}</td>
                        <td className="py-1.5 px-2.5 text-center font-mono">{p.quantity}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(p.unitPrice)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(p.quantity * p.unitPrice)}</td>
                      </tr>
                    ))}
                    <tr>
                      <td className="py-1.5 px-2.5">Mano de Obra Especializada</td>
                      <td className="py-1.5 px-2.5 text-center font-mono">1</td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(previewReport.laborCost)}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(previewReport.laborCost)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td colSpan={3} className="py-2 px-2.5 text-right">TOTAL ORDEN</td>
                      <td className="py-2 px-2.5 text-right font-mono text-sm">
                        {formatCurrency(previewReport.totalCost)}
                      </td>
                    </tr>
                  </tfoot>
                </table>

                {previewReport.observations && (
                  <div className="text-xs">
                    <span className="font-bold text-slate-900">Observaciones: </span>
                    <span className="text-slate-800">{previewReport.observations}</span>
                  </div>
                )}

                {previewReport.warranty && (
                  <div className="text-xs text-slate-700">
                    <span className="font-bold text-slate-900">Garantía: </span>
                    {previewReport.warranty}
                  </div>
                )}

                {/* Attached Admission PDF Section when includeAdmissionInPdf is checked */}
                {(() => {
                  const linkedAdm = getLinkedAdmissionForReport(previewReport);
                  if (!linkedAdm) return null;
                  return (
                    <div className="mt-6 pt-5 border-t-2 border-dashed border-amber-500 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <ClipboardCheck className="h-4 w-4 text-amber-600" />
                          <span className="text-xs font-extrabold uppercase text-amber-900">
                            Anexo Admisión de Vehículo: {linkedAdm.code}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-semibold text-amber-800">
                          Fecha de Creación: {formatDateES(linkedAdm.date)} · {formatNumber(linkedAdm.currentKm)} km
                        </span>
                      </div>

                      <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <p className="font-bold text-slate-900 mb-1">
                          Descripción / Características al Ingreso:
                        </p>
                        <p className="text-slate-700 whitespace-pre-line">
                          {linkedAdm.description ||
                            'Sin observaciones escritas registradas por el operador al ingreso.'}
                        </p>
                      </div>

                      {linkedAdm.photos.length > 0 && (
                        <div>
                          <p className="text-xs font-bold text-slate-900 mb-2">
                            Evidencia Fotográfica de Admisión ({linkedAdm.photos.length} / 10 fotografías — Calidad Media):
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {linkedAdm.photos.map((photo, idx) => (
                              <div
                                key={photo.id || idx}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1"
                              >
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.name}
                                  className="w-full h-36 object-cover rounded"
                                />
                                <p className="text-[11px] font-semibold text-slate-600">
                                  Foto #{idx + 1}: {photo.name}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] text-amber-900 bg-amber-50/70 border border-amber-200 rounded px-2.5 py-1.5">
                        {ADMISSION_RETENTION_NOTICE}
                      </p>
                    </div>
                  );
                })()}

                {/* Signature — STRICT LABEL ONLY "{Nombre del Técnico} - {Cargo}" */}
                <div className="pt-6 flex justify-end">
                  <div className="w-64 text-center">
                    {db.settings.signatureDataUrl && (
                      <img
                        src={db.settings.signatureDataUrl}
                        alt="Firma digital del técnico"
                        referrerPolicy="no-referrer"
                        className="mx-auto h-14 w-auto object-contain mb-1"
                      />
                    )}
                    <div className="border-t border-slate-500 pt-1.5 text-xs font-bold text-slate-900">
                      {techName} - {techRole}
                    </div>
                  </div>
                </div>

                {/* Mandatory Footer on Print Preview */}
                <div className="border-t border-slate-300 pt-3 text-[11px] text-slate-700 flex items-center justify-between">
                  <span>{ZETA_FOOTER_TEXT}</span>
                  <span className="font-mono">{previewReport.number}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
