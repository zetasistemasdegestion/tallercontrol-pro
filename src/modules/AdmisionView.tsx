import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  FolderCheck,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ADMISSION_RETENTION_NOTICE,
  ADMISSION_RETENTION_YEARS,
  AdmissionPhoto,
  Client,
  Vehicle,
  VehicleAdmission,
  VehicleType,
  ZETA_FOOTER_TEXT,
} from '../types';
import {
  extractAdmissionNumber,
  formatDateES,
  formatNumber,
  nextAdmissionCode,
  openExternalLink,
  todayISO,
} from '../utils/formatters';
import { buildAdmissionPdf } from '../utils/pdfGenerator';
import {
  compressImageToMediumJpeg,
  uploadImageToDriveFolder,
  uploadPdfToDrive,
} from '../services/googleDrive';
import { buildAdmissionWhatsAppUrl } from '../services/whatsappMessaging';

export const AdmisionView: React.FC = () => {
  const { db, role, updateDb, requestConfirm, notify, googleConnected, connectGoogle, setActiveModule } =
    useApp();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewAdmission, setPreviewAdmission] = useState<VehicleAdmission | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Admission Form State
  const [code, setCode] = useState('');
  const [date, setDate] = useState(todayISO());
  const [plateInput, setPlateInput] = useState('');
  const [currentKm, setCurrentKm] = useState<number>(0);
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<AdmissionPhoto[]>([]);
  const [operatorName, setOperatorName] = useState('');

  // Auto-expanded New Vehicle Dossier (Legajo) Fields when Patente is not found in DB
  const [newVehicleClientId, setNewVehicleClientId] = useState('');
  const [createInlineClient, setCreateInlineClient] = useState(false);
  const [inlineClientName, setInlineClientName] = useState('');
  const [inlineClientPhone, setInlineClientPhone] = useState('5492804399795');
  const [inlineClientDni, setInlineClientDni] = useState('');
  const [inlineClientAddress, setInlineClientAddress] = useState('');
  const [inlineClientLocality, setInlineClientLocality] = useState(
    db.settings.locality || 'Puerto Madryn, Chubut'
  );

  const [newVehicleType, setNewVehicleType] = useState<VehicleType>(
    db.settings.vehicleMode === 'motos' ? 'Moto' : 'Auto'
  );
  const [newVehicleBrand, setNewVehicleBrand] = useState('');
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [newVehicleYear, setNewVehicleYear] = useState<number>(new Date().getFullYear());
  const [newVehicleEngine, setNewVehicleEngine] = useState('');
  const [newVehicleFuel, setNewVehicleFuel] = useState<Vehicle['fuel']>('Nafta');
  const [newVehicleVin, setNewVehicleVin] = useState('');
  const [newVehicleNextServiceDate, setNewVehicleNextServiceDate] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    return d.toISOString().split('T')[0];
  });
  const [newVehicleNextServiceKm, setNewVehicleNextServiceKm] = useState<number>(10000);
  const [newVehicleNotes, setNewVehicleNotes] = useState('');

  const admissions = useMemo(() => db.admissions || [], [db.admissions]);

  // Normalized plate lookup
  const normalizedPlate = useMemo(
    () => plateInput.trim().toUpperCase().replace(/\s+/g, ' '),
    [plateInput]
  );

  const matchedVehicle = useMemo(() => {
    if (!normalizedPlate) return undefined;
    const compactInput = normalizedPlate.replace(/[\s-]/g, '');
    return db.vehicles.find(
      (v) => v.plate.trim().toUpperCase().replace(/[\s-]/g, '') === compactInput
    );
  }, [db.vehicles, normalizedPlate]);

  const matchedClient = useMemo(() => {
    if (!matchedVehicle?.clientId) return undefined;
    return db.clients.find((c) => c.id === matchedVehicle.clientId);
  }, [db.clients, matchedVehicle]);

  const handlePlateChange = (rawPlate: string) => {
    const upper = rawPlate.toUpperCase();
    setPlateInput(upper);

    const compact = upper.trim().replace(/[\s-]/g, '');
    if (!compact) return;

    const existing = db.vehicles.find(
      (v) => v.plate.trim().toUpperCase().replace(/[\s-]/g, '') === compact
    );
    if (existing) {
      setCurrentKm(existing.currentKm || 0);
    }
  };

  const handleSelectQuickVehicle = (vehId: string) => {
    const veh = db.vehicles.find((v) => v.id === vehId);
    if (!veh) return;
    setPlateInput(veh.plate);
    setCurrentKm(veh.currentKm || 0);
  };

  const openCreateModal = () => {
    const nextCode = nextAdmissionCode(
      admissions.map((a) => a.code),
      db.settings.lastAdmissionNumber,
      todayISO()
    );
    setEditingId(null);
    setCode(nextCode);
    setDate(todayISO());
    setPlateInput('');
    setCurrentKm(0);
    setDescription('');
    setPhotos([]);
    setOperatorName(db.settings.technicianName || 'Recepción Técnica');

    // Reset new vehicle fields
    setNewVehicleClientId(db.clients[0]?.id || '');
    setCreateInlineClient(false);
    setInlineClientName('');
    setInlineClientPhone('5492804399795');
    setInlineClientDni('');
    setInlineClientAddress('');
    setInlineClientLocality(db.settings.locality || 'Puerto Madryn, Chubut');
    setNewVehicleType(db.settings.vehicleMode === 'motos' ? 'Moto' : 'Auto');
    setNewVehicleBrand('');
    setNewVehicleModel('');
    setNewVehicleYear(new Date().getFullYear());
    setNewVehicleEngine('');
    setNewVehicleFuel('Nafta');
    setNewVehicleVin('');
    const d = new Date();
    d.setMonth(d.getMonth() + 6);
    setNewVehicleNextServiceDate(d.toISOString().split('T')[0]);
    setNewVehicleNextServiceKm(10000);
    setNewVehicleNotes('');
    setModalOpen(true);
  };

  const openEditModal = (adm: VehicleAdmission) => {
    setEditingId(adm.id);
    setCode(adm.code);
    setDate(adm.date);
    const veh = db.vehicles.find((v) => v.id === adm.vehicleId);
    setPlateInput(veh?.plate || adm.plate || '');
    setCurrentKm(adm.currentKm);
    setDescription(adm.description || '');
    setPhotos(adm.photos || []);
    setOperatorName(adm.operatorName || adm.technicianName || db.settings.technicianName || 'Recepción Técnica');
    setModalOpen(true);
  };

  const handlePhotoFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = 10 - photos.length;
    if (remainingSlots <= 0) {
      notify('error', 'El límite máximo es de 10 fotografías por Admisión de Vehículo.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const selectedFiles = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      notify(
        'info',
        `Se tomaron las primeras ${remainingSlots} imagen(es) para respetar el máximo de 10 fotografías.`
      );
    }

    setIsProcessingPhotos(true);
    try {
      const processed: AdmissionPhoto[] = [];
      const admFolderId = db.settings.googleDriveAdmissionFolderId?.trim();

      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        const { blob, dataUrl } = await compressImageToMediumJpeg(file, 880, 660, 0.62);
        const photoIdx = photos.length + i + 1;
        const cleanPlate = (normalizedPlate || 'VEHICULO').replace(/\s+/g, '_');
        const fileName = `${code}_${cleanPlate}_Foto_${String(photoIdx).padStart(2, '0')}.jpg`;

        let driveFileId: string | undefined;
        let driveLink: string | undefined;

        if (googleConnected && admFolderId) {
          try {
            const uploaded = await uploadImageToDriveFolder(blob, fileName, admFolderId);
            driveFileId = uploaded.fileId;
            driveLink = uploaded.webViewLink;
          } catch {
            // Keep local medium-quality dataUrl if Drive upload fails or folder isn't accessible yet
          }
        }

        processed.push({
          id: `adm-photo-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: fileName,
          dataUrl,
          driveFileId,
          driveWebViewLink: driveLink,
          driveLink,
        });
      }

      setPhotos((prev) => [...prev, ...processed]);
      notify(
        'success',
        `${processed.length} fotografía(s) procesadas en calidad media${
          processed.some((p) => p.driveLink) ? ' y subidas a la carpeta ADMISION en Drive' : ''
        }.`
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'No se pudieron procesar las fotografías.'
      );
    } finally {
      setIsProcessingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleSaveAdmission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedPlate) {
      notify('error', 'Ingresá el Dominio / Patente del vehículo.');
      return;
    }

    let targetVehicleId = matchedVehicle?.id || '';
    let targetClientId = matchedVehicle?.clientId || '';
    let newlyCreatedClient: Client | null = null;
    let newlyCreatedVehicle: Vehicle | null = null;

    // If vehicle is NOT in database, validate and build the new Vehicle Dossier (Legajo) automatically
    if (!matchedVehicle) {
      if (!newVehicleBrand.trim() || !newVehicleModel.trim()) {
        notify(
          'error',
          'Al ser un vehículo nuevo sin legajo previo, completá al menos Marca y Modelo para crear su Legajo automáticamente.'
        );
        return;
      }

      if (createInlineClient) {
        if (!inlineClientName.trim()) {
          notify('error', 'Ingresá el nombre y apellido del nuevo cliente titular.');
          return;
        }
        const createdClient: Client = {
          id: `cli-${Date.now()}`,
          name: inlineClientName.trim(),
          phone: inlineClientPhone.trim() || '5492804399795',
          address: inlineClientAddress.trim(),
          locality: inlineClientLocality.trim() || 'Puerto Madryn, Chubut',
          notes: [
            inlineClientDni.trim() ? `DNI/CUIT: ${inlineClientDni.trim()}` : '',
            `Dado de alta desde Admisión ${code}`,
          ]
            .filter(Boolean)
            .join(' · '),
          createdAt: todayISO(),
        };
        newlyCreatedClient = createdClient;
        targetClientId = createdClient.id;
      } else {
        targetClientId = newVehicleClientId;
      }

      const nextKm =
        newVehicleNextServiceKm > currentKm ? newVehicleNextServiceKm : currentKm + 10000;

      newlyCreatedVehicle = {
        id: `veh-${Date.now()}`,
        clientId: targetClientId,
        type: newVehicleType,
        plate: normalizedPlate,
        brand: newVehicleBrand.trim(),
        model: newVehicleModel.trim(),
        year: Number(newVehicleYear) || new Date().getFullYear(),
        engine: newVehicleEngine.trim(),
        fuel: newVehicleFuel,
        vin: newVehicleVin.trim().toUpperCase(),
        currentKm: Number(currentKm) || 0,
        nextServiceDate: newVehicleNextServiceDate,
        nextServiceKm: nextKm,
        notes: newVehicleNotes.trim(),
      };
      targetVehicleId = newlyCreatedVehicle.id;
    }

    const opName = operatorName.trim() || db.settings.technicianName || 'Recepción Técnica';
    const admissionRecord: VehicleAdmission = {
      id: editingId || `adm-${Date.now()}`,
      code,
      date,
      createdAtIso: new Date().toISOString(),
      vehicleId: targetVehicleId,
      clientId: targetClientId,
      plate: normalizedPlate,
      currentKm: Number(currentKm) || 0,
      description: description.trim(),
      photos,
      operatorName: opName,
      technicianName: opName,
    };

    const currentNumeric = extractAdmissionNumber(code);

    updateDb((prev) => {
      const prevAdmissions = prev.admissions || [];
      const updatedAdmissions = editingId
        ? prevAdmissions.map((a) => (a.id === editingId ? admissionRecord : a))
        : [admissionRecord, ...prevAdmissions];

      const updatedClients = newlyCreatedClient
        ? [newlyCreatedClient, ...prev.clients]
        : prev.clients;

      const updatedVehicles = newlyCreatedVehicle
        ? [newlyCreatedVehicle, ...prev.vehicles]
        : prev.vehicles.map((v) =>
            v.id === targetVehicleId
              ? {
                  ...v,
                  currentKm: Math.max(v.currentKm, admissionRecord.currentKm),
                }
              : v
          );

      return {
        ...prev,
        clients: updatedClients,
        vehicles: updatedVehicles,
        admissions: updatedAdmissions,
        settings: {
          ...prev.settings,
          lastAdmissionNumber: Math.max(prev.settings.lastAdmissionNumber || 0, currentNumeric),
        },
      };
    });

    notify(
      'success',
      newlyCreatedVehicle
        ? `Admisión ${code} guardada y Legajo de Vehículo (${normalizedPlate}) creado automáticamente.`
        : `Admisión ${code} (${normalizedPlate}) guardada correctamente.`
    );
    setModalOpen(false);
  };

  const handleDownloadPdf = (adm: VehicleAdmission) => {
    const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
    const client = db.clients.find((c) => c.id === (adm.clientId || vehicle?.clientId));
    const doc = buildAdmissionPdf(adm, client, vehicle, db.settings);
    const safePlate = (vehicle?.plate || adm.plate || 'VEHICULO').replace(/\s+/g, '');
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
    const url = buildAdmissionWhatsAppUrl({
      admission: adm,
      client,
      vehicle,
      settings: db.settings,
    });
    openExternalLink(url);
  };

  const handleUploadAdmissionToDrive = async (
    adm: VehicleAdmission,
    alsoSendWhatsApp = false
  ) => {
    const folderId = db.settings.googleDriveAdmissionFolderId?.trim();
    if (!folderId) {
      notify(
        'error',
        'Configurá primero el ID de la carpeta ADMISION de Google Drive en el menú Ajustes.'
      );
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }

    setUploadingId(adm.id);
    try {
      const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
      const client = db.clients.find((c) => c.id === (adm.clientId || vehicle?.clientId));
      const plateLabel = vehicle?.plate || adm.plate || 'VEHICULO';

      // Upload or overwrite photos in Drive using existing driveFileId / file name lookup
      const updatedPhotos: AdmissionPhoto[] = [];
      for (let i = 0; i < adm.photos.length; i++) {
        const photo = adm.photos[i];
        try {
          const res = await fetch(photo.dataUrl);
          const rawBlob = await res.blob();
          const { blob } = await compressImageToMediumJpeg(rawBlob, 880, 660, 0.62);
          const cleanPlate = plateLabel.replace(/\s+/g, '_');
          const fileName = `${adm.code}_${cleanPlate}_Foto_${String(i + 1).padStart(2, '0')}.jpg`;
          const uploadedImg = await uploadImageToDriveFolder(
            blob,
            fileName,
            folderId,
            photo.driveFileId
          );
          updatedPhotos.push({
            ...photo,
            name: fileName,
            driveFileId: uploadedImg.fileId,
            driveWebViewLink: uploadedImg.webViewLink,
            driveLink: uploadedImg.webViewLink,
          });
        } catch {
          updatedPhotos.push(photo);
        }
      }

      const updatedAdm: VehicleAdmission = {
        ...adm,
        photos: updatedPhotos,
      };

      const doc = buildAdmissionPdf(updatedAdm, client, vehicle, db.settings);
      const pdfBlob = doc.output('blob');
      const pdfFileName = `${adm.code}_${plateLabel.replace(/\s+/g, '')}.pdf`;
      const uploadedPdf = await uploadPdfToDrive(pdfBlob, pdfFileName, folderId, adm.drivePdfFileId);

      const finalAdm: VehicleAdmission = {
        ...updatedAdm,
        drivePdfFileId: uploadedPdf.fileId,
        drivePdfWebViewLink: uploadedPdf.webViewLink,
        drivePdfLink: uploadedPdf.webViewLink,
      };

      updateDb((prev) => ({
        ...prev,
        admissions: (prev.admissions || []).map((a) => (a.id === adm.id ? finalAdm : a)),
      }));

      if (previewAdmission?.id === adm.id) {
        setPreviewAdmission(finalAdm);
      }

      if (alsoSendWhatsApp) {
        if (client?.phone?.trim()) {
          openExternalLink(
            buildAdmissionWhatsAppUrl({
              admission: finalAdm,
              client,
              vehicle,
              settings: db.settings,
              driveFileId: uploadedPdf.fileId,
              driveWebViewLink: uploadedPdf.webViewLink,
            })
          );
          notify(
            'success',
            `PDF de Admisión ${adm.code} subido a carpeta ADMISION en Drive y enlace abierto en WhatsApp.`
          );
        } else {
          notify(
            'info',
            `PDF de Admisión ${adm.code} subido a Drive. Para enviarlo por WhatsApp, asigná un teléfono al cliente titular.`
          );
        }
      } else {
        notify(
          'success',
          `PDF de Admisión ${adm.code} y ${updatedPhotos.length} fotografía(s) en calidad media guardadas en la carpeta ADMISION de Drive.`
        );
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Error al subir la Admisión a Google Drive.'
      );
    } finally {
      setUploadingId(null);
    }
  };

  const handleDeleteAdmission = async (adm: VehicleAdmission) => {
    const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
    const plateLabel = vehicle?.plate || adm.plate || '-';
    const ok = await requestConfirm({
      title: `Eliminar admisión ${adm.code}`,
      description: `Se eliminará el registro de admisión ${adm.code} (${plateLabel}) del ${formatDateES(adm.date)}. El código ${adm.code} no se reutilizará.`,
      confirmLabel: 'Eliminar admisión',
      destructive: true,
    });
    if (!ok) return;

    updateDb((prev) => ({
      ...prev,
      admissions: (prev.admissions || []).filter((a) => a.id !== adm.id),
    }));
    notify('info', `Admisión ${adm.code} eliminada.`);
  };

  const filteredAdmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...admissions]
      .filter((a) => {
        if (!q) return true;
        const veh = db.vehicles.find((v) => v.id === a.vehicleId);
        const cli = db.clients.find((c) => c.id === (a.clientId || veh?.clientId));
        const plateText = (a.plate || veh?.plate || '').toLowerCase();
        return (
          a.code.toLowerCase().includes(q) ||
          plateText.includes(q) ||
          (veh ? `${veh.brand} ${veh.model}`.toLowerCase().includes(q) : false) ||
          (cli?.name.toLowerCase().includes(q) ?? false) ||
          a.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [admissions, db.vehicles, db.clients, search]);

  const totalPurgedAcrossVehicles = useMemo(
    () => db.vehicles.reduce((acc, v) => acc + (v.purgedAdmissionsCount || 0), 0),
    [db.vehicles]
  );

  return (
    <div className="space-y-5">
      {/* Header & Retention Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
              <ClipboardCheck className="w-4 h-4" />
              Recepción e Inspección Visual de Ingreso · Codificación ADM-001-AAAA
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Admisión de Vehículo al Taller
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Ingresá el dominio/patente para importar su legajo existente o desplegar automáticamente el alta de nuevo legajo. Registrá opcionalmente hasta 10 fotografías en calidad media y observaciones de ingreso.
            </p>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nueva Admisión (ADM)
          </button>
        </div>

        {/* 5-Year Retention Policy & Drive Folder Status */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="lg:col-span-2 flex items-start gap-2.5 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/70 px-3.5 py-2.5">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
              <span className="font-bold">Política de Retención Automática ({ADMISSION_RETENTION_YEARS} años):</span>{' '}
              {ADMISSION_RETENTION_NOTICE}
              {totalPurgedAcrossVehicles > 0 && (
                <span className="block mt-1 font-semibold text-amber-800 dark:text-amber-300">
                  Auditoría activa: {totalPurgedAcrossVehicles} registro(s) de admisión vencidos fueron depurados automáticamente y asentados en sus respectivos legajos.
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Carpeta ADMISION en Drive
              </p>
              {db.settings.googleDriveAdmissionFolderId ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate flex items-center gap-1.5 mt-0.5">
                  <FolderCheck className="w-3.5 h-3.5 shrink-0" />
                  Carpeta vinculada (Calidad Media)
                </p>
              ) : (
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                  ID de carpeta pendiente en Ajustes
                </p>
              )}
            </div>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setActiveModule('ajustes')}
                className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Configurar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por código ADM-001-AAAA, dominio/patente, marca, cliente o característica..."
          className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      {/* Admissions List */}
      <div className="space-y-3">
        {filteredAdmissions.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
            <ClipboardCheck className="w-9 h-9 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No hay registros de Admisión de Vehículo para mostrar
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Hacé clic en &ldquo;Nueva Admisión (ADM)&rdquo; para registrar el estado de ingreso de un vehículo por su patente.
            </p>
          </div>
        ) : (
          filteredAdmissions.map((adm) => {
            const vehicle = db.vehicles.find((v) => v.id === adm.vehicleId);
            const client = db.clients.find((c) => c.id === (adm.clientId || vehicle?.clientId));
            const linkedReports = db.reports.filter((r) => r.admissionId === adm.id);

            return (
              <div
                key={adm.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                      {adm.code}
                    </span>
                    <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-slate-900 text-amber-400 dark:bg-slate-800">
                      {vehicle?.plate || adm.plate}
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.year})` : 'Vehículo'}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      · Ingreso: {formatDateES(adm.date)} · {formatNumber(adm.currentKm)} km
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      <Camera className="w-3 h-3 text-amber-500" />
                      {adm.photos.length} / 10 fotos
                    </span>
                    {linkedReports.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Vinculada a {linkedReports.map((r) => r.number).join(', ')}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Titular:{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {client?.name || 'Sin titular asignado'}
                    </span>{' '}
                    · Operador: {adm.operatorName || db.settings.technicianName || 'Recepción'}
                  </p>

                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {adm.description
                      ? adm.description
                      : 'Sin observaciones escritas (registro de evidencia opcional).'}
                  </p>

                  {adm.photos.length > 0 && (
                    <div className="flex items-center gap-2 pt-1 overflow-x-auto">
                      {adm.photos.slice(0, 6).map((photo, idx) => (
                        <img
                          key={photo.id || idx}
                          src={photo.dataUrl}
                          alt={photo.name}
                          className="w-12 h-10 object-cover rounded-md border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ))}
                      {adm.photos.length > 6 && (
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 px-1.5">
                          +{adm.photos.length - 6} más
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPreviewAdmission(adm)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Consultar
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(adm)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                    title="Descargar PDF de Admisión"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendAdmissionWhatsApp(adm)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                    title="Enviar constancia de Admisión por WhatsApp al cliente"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Enviar WS
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleUploadAdmissionToDrive(adm, true)}
                    disabled={uploadingId === adm.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                    title="Subir fotografías y PDF a la carpeta ADMISION de Drive y compartir enlace por WhatsApp"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {uploadingId === adm.id ? 'Subiendo...' : 'Drive + WS'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleUploadAdmissionToDrive(adm, false)}
                    disabled={uploadingId === adm.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    title="Subir fotografías en calidad media y PDF a la carpeta ADMISION de Google Drive"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    {uploadingId === adm.id ? 'Subiendo...' : 'Subir a Drive'}
                  </button>

                  {adm.drivePdfLink && (
                    <button
                      type="button"
                      onClick={() => openExternalLink(adm.drivePdfLink!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      title="Abrir PDF en Carpeta ADMISION de Drive"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Drive
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => openEditModal(adm)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Editar admisión"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteAdmission(adm)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    title="Eliminar admisión"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Admission Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-4xl w-full p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Registro de Estado de Situación al Ingreso
                </span>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingId ? `Editar Admisión ${code}` : `Nueva Admisión de Vehículo (${code})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdmission} className="space-y-5 mt-4">
              {/* Top Row: Code, Date, Patente Lookup, Quick Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Código Admisión (Inalterable)
                  </label>
                  <input
                    type="text"
                    value={code}
                    readOnly
                    className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 text-sm font-mono font-bold text-amber-700 dark:text-amber-400 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Fecha de Ingreso
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
                    Dominio / Patente *
                  </label>
                  <input
                    type="text"
                    required
                    value={plateInput}
                    onChange={(e) => handlePlateChange(e.target.value)}
                    placeholder="Ej: AE 458 KM o AB 123 CD"
                    className="w-full px-3 py-2 rounded-lg bg-amber-50/60 dark:bg-slate-950 border-2 border-amber-500/60 text-sm font-mono font-bold uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    O elegir patente registrada
                  </label>
                  <select
                    value={matchedVehicle?.id || ''}
                    onChange={(e) => handleSelectQuickVehicle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  >
                    <option value="">-- Buscar en base --</option>
                    {db.vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.brand} {v.model}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Lookup Result: Existing Vehicle Dossier Imported OR Auto-Expand New Vehicle Dossier Fields */}
              {normalizedPlate && matchedVehicle ? (
                <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800/80 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Legajo Existente Importado Automáticamente según Dominio ({matchedVehicle.plate})
                    </div>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-800 dark:text-emerald-300">
                      {matchedVehicle.type}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-700 dark:text-slate-200 pt-1">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Unidad:</span>{' '}
                      <span className="font-bold">
                        {matchedVehicle.brand} {matchedVehicle.model} ({matchedVehicle.year})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Motor / Combustible:</span>{' '}
                      <span className="font-semibold">
                        {matchedVehicle.engine || '-'} · {matchedVehicle.fuel}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Chasis / VIN:</span>{' '}
                      <span className="font-mono font-semibold">
                        {matchedVehicle.vin || 'No registrado'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Titular Actual:</span>{' '}
                      <span className="font-bold">
                        {matchedClient?.name || 'Sin titular asignado'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Teléfono Titular:</span>{' '}
                      <span className="font-mono">{matchedClient?.phone || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">Último Km en Legajo:</span>{' '}
                      <span className="font-bold">{formatNumber(matchedVehicle.currentKm)} km</span>
                    </div>
                  </div>
                </div>
              ) : normalizedPlate ? (
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border-2 border-amber-400/70 dark:border-amber-700/80 p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-amber-200 dark:border-amber-800/70">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      Dominio &ldquo;{normalizedPlate}&rdquo; Nuevo — Campos Desplegados para Crear Legajo de Vehículo
                    </div>
                    <span className="text-[11px] text-amber-800 dark:text-amber-300">
                      Al guardar la admisión se creará el legajo automáticamente
                    </span>
                  </div>

                  {/* Client Owner Selection or Inline Creation */}
                  <div className="bg-white/90 dark:bg-slate-900/90 rounded-lg p-3.5 border border-amber-200/80 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        Cliente Titular del Nuevo Vehículo
                      </label>
                      <button
                        type="button"
                        onClick={() => setCreateInlineClient((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {createInlineClient
                          ? 'Seleccionar un cliente existente'
                          : '+ Dar de alta nuevo cliente titular'}
                      </button>
                    </div>

                    {!createInlineClient ? (
                      <select
                        value={newVehicleClientId}
                        onChange={(e) => setNewVehicleClientId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      >
                        <option value="">-- Sin titular asignado por ahora --</option>
                        {db.clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.phone})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            Nombre y Apellido / Razón Social *
                          </label>
                          <input
                            type="text"
                            required={createInlineClient}
                            value={inlineClientName}
                            onChange={(e) => setInlineClientName(e.target.value)}
                            placeholder="Ej: Roberto Gómez"
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            WhatsApp / Teléfono
                          </label>
                          <input
                            type="text"
                            value={inlineClientPhone}
                            onChange={(e) => setInlineClientPhone(e.target.value)}
                            placeholder="5492804399795"
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            DNI / CUIT
                          </label>
                          <input
                            type="text"
                            value={inlineClientDni}
                            onChange={(e) => setInlineClientDni(e.target.value)}
                            placeholder="20-12345678-9"
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            Dirección (Calle y Número)
                          </label>
                          <input
                            type="text"
                            value={inlineClientAddress}
                            onChange={(e) => setInlineClientAddress(e.target.value)}
                            placeholder="Av. Roca 750"
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                            Localidad y Provincia
                          </label>
                          <input
                            type="text"
                            value={inlineClientLocality}
                            onChange={(e) => setInlineClientLocality(e.target.value)}
                            placeholder="Puerto Madryn, Chubut"
                            className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Full Vehicle Dossier Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Tipo de Unidad
                      </label>
                      <select
                        value={newVehicleType}
                        onChange={(e) => setNewVehicleType(e.target.value as VehicleType)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      >
                        <option value="Auto">Auto</option>
                        <option value="Camioneta">Camioneta / Utilitario</option>
                        <option value="Moto">Moto</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Marca *
                      </label>
                      <input
                        type="text"
                        required={!matchedVehicle}
                        value={newVehicleBrand}
                        onChange={(e) => setNewVehicleBrand(e.target.value)}
                        placeholder="Ej: Toyota, VW, Honda"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Modelo *
                      </label>
                      <input
                        type="text"
                        required={!matchedVehicle}
                        value={newVehicleModel}
                        onChange={(e) => setNewVehicleModel(e.target.value)}
                        placeholder="Ej: Hilux, Amarok, Tornado"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Año
                      </label>
                      <input
                        type="number"
                        value={newVehicleYear > 0 ? String(newVehicleYear) : ''}
                        onChange={(e) =>
                          setNewVehicleYear(e.target.value === '' ? 0 : Number(e.target.value))
                        }
                        placeholder="2024"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Motor / Cilindrada
                      </label>
                      <input
                        type="text"
                        value={newVehicleEngine}
                        onChange={(e) => setNewVehicleEngine(e.target.value)}
                        placeholder="Ej: 2.8 TDI / 1.6 MSI"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Combustible
                      </label>
                      <select
                        value={newVehicleFuel}
                        onChange={(e) => setNewVehicleFuel(e.target.value as Vehicle['fuel'])}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      >
                        <option value="Nafta">Nafta</option>
                        <option value="Diesel">Diesel</option>
                        <option value="GNC">Nafta / GNC</option>
                        <option value="Híbrido">Híbrido</option>
                        <option value="Eléctrico">Eléctrico</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        N° de Chasis / VIN
                      </label>
                      <input
                        type="text"
                        value={newVehicleVin}
                        onChange={(e) => setNewVehicleVin(e.target.value.toUpperCase())}
                        placeholder="8AJBA3CD..."
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono uppercase"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Próx. Service (Fecha)
                      </label>
                      <input
                        type="date"
                        value={newVehicleNextServiceDate}
                        onChange={(e) => setNewVehicleNextServiceDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Próx. Service (Km)
                      </label>
                      <input
                        type="number"
                        value={newVehicleNextServiceKm > 0 ? String(newVehicleNextServiceKm) : ''}
                        onChange={(e) =>
                          setNewVehicleNextServiceKm(
                            e.target.value === '' ? 0 : Number(e.target.value)
                          )
                        }
                        placeholder="Ej: 15000"
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                        Notas Técnicas de Legajo
                      </label>
                      <input
                        type="text"
                        value={newVehicleNotes}
                        onChange={(e) => setNewVehicleNotes(e.target.value)}
                        placeholder="Observaciones permanentes para el legajo del vehículo..."
                        className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                      />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Entry Mileage & Operator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Kilometraje al Momento de Ingreso
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={currentKm > 0 ? String(currentKm) : ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                      setCurrentKm(val);
                      if (!matchedVehicle && val > 0) {
                        setNewVehicleNextServiceKm(val + 10000);
                      }
                    }}
                    placeholder="Ej: 98400"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Operador / Receptor Responsable
                  </label>
                  <input
                    type="text"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Nombre del operador que recibe la unidad"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>

              {/* Optional Evidence Section: Description & Up to 10 Medium-Quality Photos */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-amber-500" />
                      Evidencias de Estado de Situación al Ingreso (Opcional — A elección del Operador)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Este registro no es obligatorio. Las fotografías se comprimen automáticamente en calidad media (óptima para PDF A4 y pantalla) para ahorrar espacio en la carpeta ADMISION de Drive.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-800 dark:text-amber-300 shrink-0">
                    {photos.length} / 10 Fotos
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Descripción / Características del Vehículo al Ingreso (Opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describí detalles estéticos, nivel de combustible, testigos encendidos, accesorios entregados o estado general al ingresar al taller..."
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm"
                  />
                </div>

                {/* Photo Uploader & Grid */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Fotografías de Evidencia (Hasta 10 imágenes en Calidad Media)
                    </label>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handlePhotoFilesSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={photos.length >= 10 || isProcessingPhotos}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {isProcessingPhotos
                          ? 'Optimizando a calidad media...'
                          : photos.length >= 10
                            ? 'Límite de 10 fotos alcanzado'
                            : 'Cargar Fotografías'}
                      </button>
                    </div>
                  </div>

                  {photos.length === 0 ? (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-amber-500 transition-colors"
                    >
                      <ImageIcon className="w-7 h-7 text-slate-400 mx-auto mb-1.5" />
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Hacé clic aquí para seleccionar o tomar hasta 10 fotografías del vehículo
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Compresión automática en calidad media (~50 KB por foto) para PDF y carpeta ADMISION en Drive
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {photos.map((photo, index) => (
                        <div
                          key={photo.id}
                          className="relative group rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.name}
                            className="w-full h-24 object-cover"
                          />
                          <div className="p-1.5 flex items-center justify-between gap-1 bg-slate-900/80 text-white text-[10px]">
                            <span className="truncate font-mono">Foto #{index + 1}</span>
                            {photo.driveLink && (
                              <span className="text-emerald-400 font-bold" title="Subida a Drive">
                                Drive
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photo.id)}
                            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-red-600 text-white opacity-90 hover:opacity-100 cursor-pointer"
                            title="Quitar fotografía"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 5-Year Notice inside form */}
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>{ADMISSION_RETENTION_NOTICE}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  {editingId
                    ? 'Guardar Cambios de Admisión'
                    : normalizedPlate && !matchedVehicle
                      ? `Guardar Admisión ${code} y Crear Legajo`
                      : `Guardar Admisión ${code}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 On-Screen Preview Modal for Admission */}
      {previewAdmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl my-8 max-h-[92vh] overflow-y-auto">
            {(() => {
              const veh = db.vehicles.find((v) => v.id === previewAdmission.vehicleId);
              const cli = db.clients.find(
                (c) => c.id === (previewAdmission.clientId || veh?.clientId)
              );

              return (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 no-print">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-600 flex items-center gap-1.5">
                      <FileText className="w-4 h-4" />
                      Vista Previa A4 — Admisión {previewAdmission.code}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Imprimir
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(previewAdmission)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendAdmissionWhatsApp(previewAdmission)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Enviar WS
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleUploadAdmissionToDrive(previewAdmission, true)}
                        disabled={uploadingId === previewAdmission.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {uploadingId === previewAdmission.id ? 'Subiendo...' : 'Drive + WS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAdmission(null)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Header */}
                  <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-extrabold">{db.settings.workshopName}</h3>
                      <p className="text-xs text-slate-300">
                        {[db.settings.address, db.settings.locality, db.settings.phone]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    <div className="bg-amber-600 text-white px-4 py-2 rounded-lg text-center">
                      <span className="block text-[10px] font-bold uppercase tracking-wider">
                        ADMISIÓN DE VEHÍCULO
                      </span>
                      <span className="font-mono text-base font-extrabold">
                        {previewAdmission.code}
                      </span>
                    </div>
                  </div>

                  {/* Client & Vehicle Data */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900 uppercase">Datos del Cliente</p>
                      <p>
                        <span className="text-slate-500">Titular:</span>{' '}
                        <span className="font-semibold">{cli?.name || 'No asignado'}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">Teléfono:</span> {cli?.phone || '-'}
                      </p>
                      <p>
                        <span className="text-slate-500">Domicilio:</span>{' '}
                        {[cli?.address, cli?.locality].filter(Boolean).join(', ') || '-'}
                      </p>
                      <p>
                        <span className="text-slate-500">Fecha de Ingreso:</span>{' '}
                        {formatDateES(previewAdmission.date)}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <p className="font-bold text-slate-900 uppercase">
                        Datos del Vehículo al Ingreso
                      </p>
                      <p>
                        <span className="text-slate-500">Patente / Dominio:</span>{' '}
                        <span className="font-mono font-bold">
                          {veh?.plate || previewAdmission.plate}
                        </span>{' '}
                        ({veh?.type || '-'})
                      </p>
                      <p>
                        <span className="text-slate-500">Unidad:</span>{' '}
                        {veh ? `${veh.brand} ${veh.model} (${veh.year})` : '-'}
                      </p>
                      <p>
                        <span className="text-slate-500">Kilometraje de Ingreso:</span>{' '}
                        <span className="font-bold">
                          {formatNumber(previewAdmission.currentKm)} km
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">Motor / Chasis:</span>{' '}
                        {[veh?.engine, veh?.vin].filter(Boolean).join(' · ') || '-'}
                      </p>
                    </div>
                  </div>

                  {/* 5-Year Retention Notice */}
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-950">
                    <span className="font-bold">Vigencia de Evidencias (5 años):</span>{' '}
                    {ADMISSION_RETENTION_NOTICE}
                  </div>

                  {/* Description */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-700 mb-1">
                      Descripción de Estado de Situación y Características al Ingreso
                    </h4>
                    <p className="text-xs text-slate-800 whitespace-pre-line bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                      {previewAdmission.description ||
                        'Sin observaciones escritas registradas por el operador al momento del ingreso.'}
                    </p>
                  </div>

                  {/* Photos Grid */}
                  <div>
                    <h4 className="text-xs font-bold uppercase text-slate-700 mb-2">
                      Registro Fotográfico de Admisión ({previewAdmission.photos.length} / 10
                      fotografías — Calidad Media)
                    </h4>
                    {previewAdmission.photos.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        No se adjuntaron fotografías en este registro de admisión.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {previewAdmission.photos.map((photo, idx) => (
                          <div
                            key={photo.id || idx}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={photo.name}
                              className="w-full h-44 object-cover rounded-md"
                            />
                            <div className="flex items-center justify-between text-[11px] text-slate-600 px-1">
                              <span className="font-semibold">
                                Foto #{idx + 1}: {photo.name}
                              </span>
                              {photo.driveLink && (
                                <button
                                  type="button"
                                  onClick={() => openExternalLink(photo.driveLink!)}
                                  className="text-amber-700 font-bold hover:underline cursor-pointer"
                                >
                                  Ver en Drive
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
                    {ZETA_FOOTER_TEXT}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
