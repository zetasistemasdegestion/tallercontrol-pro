import React, { useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CloudUpload,
  Copy,
  Edit2,
  Eraser,
  FilePlus2,
  FolderCheck,
  FolderPlus,
  Hash,
  Image as ImageIcon,
  Key,
  Link2,
  ListChecks,
  Lock,
  LogOut,
  MessageCircle,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RubroChecklistTemplate, RubroConfig, WorkshopVehicleMode } from '../types';
import {
  blobToCompressedPng,
  fetchDriveImageAsPngDataUrl,
  verifyDriveFolder,
} from '../services/googleDrive';
import { extractSpreadsheetId } from '../services/googleSheets';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { generateId, nextCorrelativeNumber } from '../utils/formatters';

interface SubconjuntoGroup {
  name: string;
  items: RubroChecklistTemplate[];
}

function groupChecklistBySubconjunto(
  checklist: RubroChecklistTemplate[],
  fallbackRubroName: string
): SubconjuntoGroup[] {
  const hasCategories = checklist.some((x) => Boolean(x.category));
  const groupsMap = new Map<string, RubroChecklistTemplate[]>();
  const order: string[] = [];

  for (const item of checklist) {
    const groupName =
      item.category?.trim() ||
      (item.custom && hasCategories
        ? '🔧 Intervenciones Personalizadas del Taller'
        : `📋 ${fallbackRubroName}`);
    if (!groupsMap.has(groupName)) {
      groupsMap.set(groupName, []);
      order.push(groupName);
    }
    groupsMap.get(groupName)!.push(item);
  }

  return order.map((name) => ({
    name,
    items: groupsMap.get(name) || [],
  }));
}

export const AjustesView: React.FC = () => {
  const {
    db,
    role,
    updateSettings,
    googleConnected,
    googleEmail,
    connectGoogle,
    disconnectGoogle,
    backupToSheets,
    restoreFromSheets,
    resetForNewWorkshop,
    createNewSheet,
    createReportsFolder,
    createAdmissionsFolder,
    isSyncing,
    notify,
  } = useApp();

  const [newRubroName, setNewRubroName] = useState('');
  const [newRubroCheckItems, setNewRubroCheckItems] = useState('');
  const [loadingDriveImg, setLoadingDriveImg] = useState<'logo' | 'signature' | null>(null);
  const [verifyingFolder, setVerifyingFolder] = useState(false);
  const [verifiedFolderInfo, setVerifiedFolderInfo] = useState<{
    name: string;
    canAddChildren: boolean;
  } | null>(null);
  const [verifyingAdmissionFolder, setVerifyingAdmissionFolder] = useState(false);
  const [verifiedAdmissionFolderInfo, setVerifiedAdmissionFolderInfo] = useState<{
    name: string;
    canAddChildren: boolean;
  } | null>(null);

  // Developer (Zeta Sistemas) Lock State for Rubros & Specialties
  const isZetaGoogleAccount =
    googleConnected && googleEmail?.trim().toLowerCase() === 'zetasistemasdegestion@gmail.com';
  const [isDeveloperUnlocked, setIsDeveloperUnlocked] = useState(false);
  const [devPinModalOpen, setDevPinModalOpen] = useState(false);
  const [devPinInput, setDevPinInput] = useState('');

  const effectiveDeveloperUnlocked =
    role === 'admin' && (isDeveloperUnlocked || isZetaGoogleAccount);

  const handleUnlockDeveloper = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = devPinInput.trim().toLowerCase();
    if (
      cleaned === 'zeta2026' ||
      cleaned === 'zetasistemasdegestion@gmail.com' ||
      isZetaGoogleAccount
    ) {
      setIsDeveloperUnlocked(true);
      setDevPinModalOpen(false);
      setDevPinInput('');
      notify(
        'success',
        'Modo Desarrollador Zeta Sistemas (zetasistemasdegestion@gmail.com) habilitado.'
      );
    } else {
      notify(
        'error',
        'Credencial inválida. Solo el desarrollador (zetasistemasdegestion@gmail.com) puede modificar los módulos y rubros.'
      );
    }
  };

  // Interactive Signature Pad Canvas
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  if (role !== 'admin') {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Acceso Restringido</h2>
        <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
          El módulo Ajustes es exclusivo del Administrador (Zeta Sistemas / Dueño).
        </p>
      </div>
    );
  }

  const s = db.settings;

  const handleLocalImageUpload = async (
    file: File | undefined,
    field: 'logoDataUrl' | 'signatureDataUrl'
  ) => {
    if (!file) return;
    try {
      const pngDataUrl = await blobToCompressedPng(
        file,
        field === 'logoDataUrl' ? 380 : 420,
        field === 'logoDataUrl' ? 180 : 140
      );
      updateSettings((prev) => ({ ...prev, [field]: pngDataUrl }));
      notify(
        'success',
        field === 'logoDataUrl'
          ? 'Logo del taller cargado y comprimido en PNG (visible en inicio y PDFs).'
          : 'Firma digital cargada y comprimida en PNG compatible con PDF.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    }
  };

  const handleImportDriveImage = async (target: 'logo' | 'signature') => {
    const refVal = target === 'logo' ? s.logoDriveRef : s.signatureDriveRef;
    if (!refVal.trim()) {
      notify('error', 'Pegá primero el ID o enlace de Google Drive de la imagen.');
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    setLoadingDriveImg(target);
    try {
      const pngDataUrl = await fetchDriveImageAsPngDataUrl(
        refVal,
        target === 'logo' ? 380 : 420,
        target === 'logo' ? 180 : 140
      );
      updateSettings((prev) => ({
        ...prev,
        ...(target === 'logo' ? { logoDataUrl: pngDataUrl } : { signatureDataUrl: pngDataUrl }),
      }));
      notify('success', 'Imagen importada desde Google Drive de forma segura y compatible con CORS.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al importar desde Drive.');
    } finally {
      setLoadingDriveImg(null);
    }
  };

  const handleVerifyReportsFolder = async () => {
    const targetFolderId = s.googleDriveFolderId;
    if (!targetFolderId.trim()) {
      notify('error', 'Pegá primero el ID o enlace de la Carpeta de Reportes PDF.');
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    setVerifyingFolder(true);
    setVerifiedFolderInfo(null);
    try {
      const info = await verifyDriveFolder(targetFolderId);
      setVerifiedFolderInfo({ name: info.name, canAddChildren: info.canAddChildren });
      if (info.canAddChildren) {
        notify('success', `Carpeta "${info.name}" verificada con permiso de escritura.`);
      } else {
        notify(
          'error',
          `La carpeta "${info.name}" es de solo lectura. Compartila como Editor desde el Drive de Zeta Sistemas.`
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo verificar la carpeta.');
    } finally {
      setVerifyingFolder(false);
    }
  };

  const handleVerifyAdmissionsFolder = async () => {
    const targetFolderId = s.googleDriveAdmissionFolderId || '';
    if (!targetFolderId.trim()) {
      notify('error', 'Pegá primero el ID o enlace de la Carpeta ADMISION de Google Drive.');
      return;
    }
    if (!googleConnected) {
      const ok = await connectGoogle();
      if (!ok) return;
    }
    setVerifyingAdmissionFolder(true);
    setVerifiedAdmissionFolderInfo(null);
    try {
      const info = await verifyDriveFolder(targetFolderId);
      setVerifiedAdmissionFolderInfo({ name: info.name, canAddChildren: info.canAddChildren });
      if (info.canAddChildren) {
        notify('success', `Carpeta ADMISION "${info.name}" verificada con permiso de escritura.`);
      } else {
        notify(
          'error',
          `La carpeta "${info.name}" es de solo lectura. Compartila como Editor con la cuenta del taller.`
        );
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo verificar la carpeta ADMISION.');
    } finally {
      setVerifyingAdmissionFolder(false);
    }
  };

  // Signature pad pointer handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const moveDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDrawing = () => {
    isDrawingRef.current = false;
  };

  const clearSignaturePad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveSignaturePad = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    updateSettings((prev) => ({ ...prev, signatureDataUrl: dataUrl }));
    notify('success', 'Firma digital guardada en formato PNG.');
  };

  const [expandedRubroIds, setExpandedRubroIds] = useState<string[]>([]);
  const [activeAddKey, setActiveAddKey] = useState<string | null>(null);
  const [subconjuntoDrafts, setSubconjuntoDrafts] = useState<
    Record<string, { label: string; unit: string }>
  >({});
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    label: string;
    category: string;
    unit: string;
  }>({ label: '', category: '', unit: '' });

  const toggleExpandRubro = (rubroId: string) => {
    setExpandedRubroIds((prev) =>
      prev.includes(rubroId) ? prev.filter((id) => id !== rubroId) : [...prev, rubroId]
    );
  };

  const toggleAllExpandedRubros = () => {
    setExpandedRubroIds((prev) =>
      prev.length === s.rubros.length ? [] : s.rubros.map((r) => r.id)
    );
  };

  const toggleRubro = (id: string) => {
    if (!effectiveDeveloperUnlocked) {
      notify(
        'error',
        'Solo el desarrollador (zetasistemasdegestion@gmail.com) puede habilitar o deshabilitar especialidades técnicas.'
      );
      return;
    }
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    }));
  };

  const toggleRubroIntervention = (rubroId: string, itemId: string) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) =>
            item.id === itemId
              ? { ...item, enabled: !(item.enabled !== false) }
              : item
          ),
        };
      }),
    }));
  };

  const setAllRubroInterventions = (rubroId: string, enabled: boolean) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) => ({ ...item, enabled })),
        };
      }),
    }));
  };

  const handleAddToSubconjunto = (
    rubroId: string,
    rubroName: string,
    subconjuntoName: string
  ) => {
    const key = `${rubroId}::${subconjuntoName}`;
    const draft = subconjuntoDrafts[key] || { label: '', unit: '' };
    const cleanLabel = draft.label.trim();
    const cleanUnit = draft.unit.trim();
    if (!cleanLabel) {
      notify('error', 'Escribí el nombre de la acción o intervención técnica a agregar.');
      return;
    }

    const newItem: RubroChecklistTemplate = {
      id: generateId('chk'),
      category: subconjuntoName,
      label: cleanLabel,
      ...(cleanUnit ? { unit: cleanUnit } : {}),
      enabled: true,
      custom: true,
    };

    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        const list = [...r.checklist];
        let lastIdx = -1;
        for (let i = 0; i < list.length; i++) {
          if ((list[i].category?.trim() || '') === subconjuntoName) {
            lastIdx = i;
          }
        }
        if (lastIdx >= 0) {
          list.splice(lastIdx + 1, 0, newItem);
        } else {
          list.push(newItem);
        }
        return { ...r, checklist: list };
      }),
    }));

    setSubconjuntoDrafts((prev) => ({
      ...prev,
      [key]: { label: '', unit: '' },
    }));
    setActiveAddKey(null);
    notify(
      'success',
      `Intervención "${cleanLabel}" agregada en ${subconjuntoName} (${rubroName}).`
    );
  };

  const startEditingItem = (
    rubroId: string,
    item: RubroChecklistTemplate,
    fallbackCat: string
  ) => {
    setEditingKey(`${rubroId}::${item.id}`);
    setEditDraft({
      label: item.label,
      category: item.category || fallbackCat,
      unit: item.unit || '',
    });
  };

  const handleSaveEditItem = (rubroId: string, itemId: string) => {
    const cleanLabel = editDraft.label.trim();
    const cleanCat = editDraft.category.trim();
    const cleanUnit = editDraft.unit.trim();
    if (!cleanLabel) {
      notify('error', 'El nombre de la intervención no puede quedar vacío.');
      return;
    }

    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) => {
            if (item.id !== itemId) return item;
            const updated: RubroChecklistTemplate = {
              ...item,
              label: cleanLabel,
              edited: true,
            };
            if (cleanCat) updated.category = cleanCat;
            else delete updated.category;
            if (cleanUnit) updated.unit = cleanUnit;
            else delete updated.unit;
            return updated;
          }),
        };
      }),
    }));

    setEditingKey(null);
    notify('success', 'Intervención técnica actualizada correctamente.');
  };

  const removeCustomRubroIntervention = (rubroId: string, itemId: string) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.filter((item) => !(item.id === itemId && item.custom)),
        };
      }),
    }));
    notify('info', 'Intervención técnica personalizada eliminada del rubro.');
  };

  const handleAddCustomRubro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDeveloperUnlocked) {
      notify(
        'error',
        'La función "Sumar Rubro" está bloqueada para el taller y reservada a Zeta Sistemas (zetasistemasdegestion@gmail.com).'
      );
      return;
    }
    const name = newRubroName.trim();
    if (!name) return;
    const itemsRaw = newRubroCheckItems
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const checklist =
      itemsRaw.length > 0
        ? itemsRaw.map((label, idx) => ({
            id: `cust_${idx}_${Date.now()}`,
            label,
            enabled: true,
          }))
        : [
            { id: `cust_a_${Date.now()}`, label: `Inspección general — ${name}`, enabled: true },
            {
              id: `cust_b_${Date.now()}`,
              label: 'Control de terminación y funcionamiento',
              enabled: true,
            },
          ];
    const created: RubroConfig = {
      id: generateId('rubro'),
      name,
      enabled: true,
      custom: true,
      checklist,
    };
    updateSettings((prev) => ({
      ...prev,
      rubros: [...prev.rubros, created],
    }));
    setNewRubroName('');
    setNewRubroCheckItems('');
    notify('success', `Rubro personalizado "${name}" agregado y habilitado.`);
  };

  const removeCustomRubro = (id: string) => {
    if (!effectiveDeveloperUnlocked) return;
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.filter((r) => r.id !== id),
    }));
    notify('info', 'Rubro personalizado eliminado.');
  };

  return (
    <div className="space-y-6">
      {/* 1. Modular Workshop Configuration (Autos/Motos + Rubros) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            1. Perfil Modular del Taller (Autos / Motos y Rubros)
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-400">
            Activá los rubros que trabaja este taller. Desplegá cada rubro para elegir mediante checkbox qué acciones e intervenciones técnicas querés ver al momento de generar el REPORTE o agregar intervenciones habituales del taller.
          </p>
        </div>

        {/* Zeta Sistemas Developer Lock Banner */}
        {!effectiveDeveloperUnlocked ? (
          <div className="rounded-xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/80 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 dark:text-amber-200">
                <span className="font-bold">Módulos reservados a Zeta Sistemas de Gestión:</span> La activación/desactivación de las 12 especialidades técnicas y la función <strong>&ldquo;Sumar Rubro&rdquo;</strong> están bloqueadas para el tallerista y solo pueden ser administradas por el desarrollador (<span className="font-mono font-semibold">zetasistemasdegestion@gmail.com</span>). <span className="font-semibold">El taller puede desplegar libremente cada rubro para seleccionar o agregar sus acciones e intervenciones técnicas para el Reporte.</span>
              </div>
            </div>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => setDevPinModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 text-white text-xs font-bold hover:opacity-90 whitespace-nowrap cursor-pointer shrink-0 shadow-xs"
              >
                <Lock className="w-3.5 h-3.5" />
                Desbloquear (Zeta Sistemas)
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/80 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Unlock className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-950 dark:text-emerald-200">
                <span className="font-bold">Modo Desarrollador Activo (zetasistemasdegestion@gmail.com):</span> Tenés habilitada la edición de las especialidades técnicas y el alta de nuevos rubros para este taller.
              </div>
            </div>
            {!isZetaGoogleAccount && (
              <button
                type="button"
                onClick={() => setIsDeveloperUnlocked(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
                Bloquear Desarrollador
              </button>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
            Tipo de vehículos atendidos
          </label>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                ['autos', 'Solo Autos'],
                ['motos', 'Solo Motos'],
                ['ambos', 'Autos y Motos'],
              ] as [WorkshopVehicleMode, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => updateSettings((prev) => ({ ...prev, vehicleMode: val }))}
                className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  s.vehicleMode === val
                    ? 'bg-slate-900 text-white dark:bg-amber-600'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                Rubros mecánicos y especialidades habilitadas ({s.rubros.filter((r) => r.enabled).length} de {s.rubros.length} activas)
              </label>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Hacé clic en <strong>&ldquo;Intervenciones&rdquo;</strong> en cualquier rubro para desplegar sus acciones técnicas, marcar con checkbox las que el taller desea ver en el <strong>REPORTE</strong> o agregar nuevas intervenciones habituales.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={toggleAllExpandedRubros}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <ListChecks className="h-3.5 w-3.5 text-amber-600" />
                <span>
                  {expandedRubroIds.length === s.rubros.length
                    ? 'Contraer todas las intervenciones'
                    : 'Desplegar todas las intervenciones'}
                </span>
              </button>
              {!effectiveDeveloperUnlocked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <Lock className="h-3 w-3 text-amber-600" />
                  Rubros administrados por Zeta Sistemas
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
            {s.rubros.map((r) => {
              const isExpanded = expandedRubroIds.includes(r.id);
              const totalItems = r.checklist.length;
              const enabledItemsCount = r.checklist.filter((item) => item.enabled !== false).length;
              const subconjuntos = groupChecklistBySubconjunto(r.checklist, r.name);
              const allRubroCategories = Array.from(
                new Set(
                  r.checklist
                    .map((c) => c.category?.trim())
                    .filter((c): c is string => Boolean(c))
                )
              );
              const catDatalistId = `ajustes-cat-list-${r.id}`;

              return (
                <div
                  key={r.id}
                  className={`rounded-xl border transition-colors overflow-hidden ${
                    r.enabled
                      ? 'border-amber-500/70 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  <datalist id={catDatalistId}>
                    {allRubroCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>

                  {/* Top Header Row of the Rubro Card */}
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <label
                      className={`flex items-center gap-2.5 min-w-0 flex-1 ${
                        !effectiveDeveloperUnlocked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'
                      }`}
                      title={
                        !effectiveDeveloperUnlocked
                          ? 'Habilitación del rubro reservada a Zeta Sistemas'
                          : 'Activar o desactivar este rubro'
                      }
                    >
                      <input
                        type="checkbox"
                        checked={r.enabled}
                        disabled={!effectiveDeveloperUnlocked}
                        onChange={() => toggleRubro(r.id)}
                        className="h-4 w-4 rounded accent-amber-600 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {r.name}
                      </span>
                      {!effectiveDeveloperUnlocked && (
                        <Lock className="h-3 w-3 text-slate-400 dark:text-slate-500 shrink-0" />
                      )}
                    </label>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleExpandRubro(r.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          isExpanded
                            ? 'border-amber-600 bg-amber-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        <span>
                          Intervenciones ({enabledItemsCount}/{totalItems})
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {effectiveDeveloperUnlocked && r.custom && (
                        <button
                          type="button"
                          onClick={() => removeCustomRubro(r.id)}
                          aria-label={`Eliminar ${r.name}`}
                          className="rounded p-1 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Actions / Interventions List Grouped by Subconjunto */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/70 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          Editá, seleccioná con checkbox o agregá intervenciones dentro de cada subconjunto:
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAllRubroInterventions(r.id, true)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Marcar todas
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllRubroInterventions(r.id, false)}
                            className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Desmarcar todas
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {subconjuntos.map((group) => {
                          const addKey = `${r.id}::${group.name}`;
                          const isAddingHere = activeAddKey === addKey;
                          const draft = subconjuntoDrafts[addKey] || { label: '', unit: '' };
                          const activeInGroup = group.items.filter(
                            (it) => it.enabled !== false
                          ).length;

                          return (
                            <div
                              key={addKey}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden"
                            >
                              {/* Subconjunto Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800/90 px-3 py-1.5 border-b border-slate-200 dark:border-slate-700">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[11px] font-extrabold text-amber-900 dark:text-amber-300 truncate">
                                    {group.name}
                                  </span>
                                  <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-slate-400 shrink-0">
                                    ({activeInGroup}/{group.items.length})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveAddKey(isAddingHere ? null : addKey)}
                                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer shrink-0 ${
                                    isAddingHere
                                      ? 'border-slate-400 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                                      : 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                                  }`}
                                >
                                  {isAddingHere ? (
                                    <>
                                      <X className="h-3 w-3" />
                                      <span>Cerrar</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="h-3 w-3" />
                                      <span>Agregar en este subconjunto</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Items inside Subconjunto */}
                              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                {group.items.map((item) => {
                                  const isChecked = item.enabled !== false;
                                  const itemEditKey = `${r.id}::${item.id}`;
                                  const isEditingThis = editingKey === itemEditKey;

                                  if (isEditingThis) {
                                    return (
                                      <div
                                        key={item.id}
                                        className="bg-amber-50/70 dark:bg-amber-950/30 p-2.5 space-y-2"
                                      >
                                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                          <input
                                            type="text"
                                            value={editDraft.label}
                                            onChange={(e) =>
                                              setEditDraft((d) => ({ ...d, label: e.target.value }))
                                            }
                                            placeholder="Nombre de la intervención..."
                                            className="sm:col-span-6 rounded-md border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white"
                                          />
                                          <input
                                            type="text"
                                            list={catDatalistId}
                                            value={editDraft.category}
                                            onChange={(e) =>
                                              setEditDraft((d) => ({
                                                ...d,
                                                category: e.target.value,
                                              }))
                                            }
                                            placeholder="Subconjunto / temática"
                                            className="sm:col-span-4 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                                          />
                                          <input
                                            type="text"
                                            value={editDraft.unit}
                                            onChange={(e) =>
                                              setEditDraft((d) => ({ ...d, unit: e.target.value }))
                                            }
                                            placeholder="Unidad (opc.)"
                                            className="sm:col-span-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-900 dark:text-white"
                                          />
                                        </div>
                                        <div className="flex justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setEditingKey(null)}
                                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                                          >
                                            <X className="h-3 w-3" />
                                            <span>Cancelar</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleSaveEditItem(r.id, item.id)}
                                            className="inline-flex items-center gap-1 rounded-md bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-[10px] font-bold text-white cursor-pointer"
                                          >
                                            <Check className="h-3 w-3" />
                                            <span>Guardar</span>
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div
                                      key={item.id}
                                      className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                                        isChecked
                                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                                          : 'bg-slate-50/70 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500'
                                      }`}
                                    >
                                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() => toggleRubroIntervention(r.id, item.id)}
                                          className="h-4 w-4 rounded accent-amber-600 shrink-0 cursor-pointer"
                                        />
                                        <span
                                          className={`font-medium leading-snug ${
                                            isChecked ? '' : 'line-through'
                                          }`}
                                        >
                                          {item.label}
                                        </span>
                                      </label>

                                      <div className="flex items-center gap-1 shrink-0">
                                        {item.unit && (
                                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                            Medición: {item.unit}
                                          </span>
                                        )}
                                        {item.custom && (
                                          <span className="rounded bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                            Taller
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => startEditingItem(r.id, item, group.name)}
                                          title="Editar intervención (Administrador)"
                                          className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                          <Edit2 className="h-3.5 w-3.5" />
                                        </button>
                                        {item.custom && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              removeCustomRubroIntervention(r.id, item.id)
                                            }
                                            title="Eliminar intervención agregada por el taller"
                                            className="rounded p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Inline Add Form for THIS Subconjunto */}
                              {isAddingHere && (
                                <div className="border-t border-dashed border-amber-400/80 dark:border-amber-700/70 bg-amber-50/50 dark:bg-amber-950/20 p-2.5 space-y-2">
                                  <span className="block text-[10px] font-bold text-amber-950 dark:text-amber-200">
                                    + Nueva intervención en &ldquo;{group.name}&rdquo;
                                  </span>
                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={draft.label}
                                      onChange={(e) =>
                                        setSubconjuntoDrafts((prev) => ({
                                          ...prev,
                                          [addKey]: { ...draft, label: e.target.value },
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleAddToSubconjunto(r.id, r.name, group.name);
                                        }
                                      }}
                                      placeholder="Describí la acción o intervención técnica..."
                                      className="sm:col-span-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                                    />
                                    <input
                                      type="text"
                                      value={draft.unit}
                                      onChange={(e) =>
                                        setSubconjuntoDrafts((prev) => ({
                                          ...prev,
                                          [addKey]: { ...draft, unit: e.target.value },
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleAddToSubconjunto(r.id, r.name, group.name);
                                        }
                                      }}
                                      placeholder="Unidad opc. (PSI, mm, V)"
                                      className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleAddToSubconjunto(r.id, r.name, group.name)
                                      }
                                      className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                      <span>Agregar</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Add Custom Rubro (Blocked for Workshop, Enabled only for Zeta Sistemas Developer) */}
        <form
          onSubmit={handleAddCustomRubro}
          className={`grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800 ${
            !effectiveDeveloperUnlocked ? 'opacity-65 select-none' : ''
          }`}
        >
          <input
            type="text"
            disabled={!effectiveDeveloperUnlocked}
            value={newRubroName}
            onChange={(e) => setNewRubroName(e.target.value)}
            placeholder={
              effectiveDeveloperUnlocked
                ? 'Nuevo rubro personalizado (ej. Polarizado, GNC, Escapes)'
                : 'Alta de nuevos rubros bloqueada (exclusivo Zeta Sistemas)'
            }
            className="md:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:cursor-not-allowed"
          />
          <input
            type="text"
            disabled={!effectiveDeveloperUnlocked}
            value={newRubroCheckItems}
            onChange={(e) => setNewRubroCheckItems(e.target.value)}
            placeholder={
              effectiveDeveloperUnlocked
                ? 'Ítems de checklist separados por coma (opcional)'
                : 'Bloqueado para el tallerista'
            }
            className="md:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!effectiveDeveloperUnlocked}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-amber-600 hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
          >
            {effectiveDeveloperUnlocked ? (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Sumar Rubro</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>Sumar Rubro</span>
              </>
            )}
          </button>
        </form>
      </section>

      {/* 2. Workshop Info, Logo & Digital Signature */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          2. Datos del Taller, Logo y Firma Digital
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Nombre del Taller
            </label>
            <input
              type="text"
              value={s.workshopName}
              onChange={(e) => updateSettings((p) => ({ ...p, workshopName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Dirección
            </label>
            <input
              type="text"
              value={s.address}
              onChange={(e) => updateSettings((p) => ({ ...p, address: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Localidad
            </label>
            <input
              type="text"
              value={s.locality}
              onChange={(e) => updateSettings((p) => ({ ...p, locality: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Teléfono / WhatsApp
            </label>
            <input
              type="text"
              value={s.phone}
              onChange={(e) => updateSettings((p) => ({ ...p, phone: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Email del Taller
            </label>
            <input
              type="email"
              value={s.email}
              onChange={(e) => updateSettings((p) => ({ ...p, email: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              CUIT / Identificación Fiscal
            </label>
            <input
              type="text"
              value={s.cuit}
              onChange={(e) => updateSettings((p) => ({ ...p, cuit: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Nombre del Técnico (para firma PDF)
            </label>
            <input
              type="text"
              value={s.technicianName}
              onChange={(e) => updateSettings((p) => ({ ...p, technicianName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Cargo del Técnico (etiqueta firma)
            </label>
            <input
              type="text"
              value={s.technicianRole}
              onChange={(e) => updateSettings((p) => ({ ...p, technicianRole: e.target.value }))}
              placeholder="Técnico Mecánico"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Garantía por defecto en reportes
            </label>
            <input
              type="text"
              value={s.defaultWarranty}
              onChange={(e) => updateSettings((p) => ({ ...p, defaultWarranty: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Instagram (para firma WhatsApp)
            </label>
            <input
              type="text"
              value={s.instagramUrl || ''}
              onChange={(e) => updateSettings((p) => ({ ...p, instagramUrl: e.target.value }))}
              placeholder="Ej. instagram.com/mitaller o @mitaller"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Facebook (para firma WhatsApp)
            </label>
            <input
              type="text"
              value={s.facebookUrl || ''}
              onChange={(e) => updateSettings((p) => ({ ...p, facebookUrl: e.target.value }))}
              placeholder="Ej. facebook.com/mitaller"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
              Página Web (para firma WhatsApp)
            </label>
            <input
              type="text"
              value={s.websiteUrl || ''}
              onChange={(e) => updateSettings((p) => ({ ...p, websiteUrl: e.target.value }))}
              placeholder="Ej. www.mitaller.com.ar"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Series Start Number Configuration (Admin Zeta Sistemas - Paper/Excel Migration & 2-Digit Year) */}
        {effectiveDeveloperUnlocked && (
          <div className="rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <div className="rounded-lg bg-amber-600/15 dark:bg-amber-500/20 p-2 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5">
                  <Hash className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Numeración Correlativa de Series (Migración desde Papel o Excel · Año 2 Cifras)
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Exclusivo Administrador Zeta Sistemas: fijá desde qué número inicia la serie de Presupuestos y de Reportes Técnicos para mantener continuidad con talonarios en papel o planillas Excel previas. El formato incluye las 2 cifras del año (<span className="font-mono font-semibold">PRE-AA-NNNN</span> y <span className="font-mono font-semibold">OT-AA-NNNN</span>).
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Budget Series Start Number */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Iniciar Serie de Presupuestos desde N°
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-800 px-2 py-0.5 font-mono text-xs font-bold text-amber-900 dark:text-amber-200">
                    Próximo:{' '}
                    {nextCorrelativeNumber(
                      'PRE',
                      db.budgets.map((b) => b.number),
                      s.lastBudgetNumber || 0,
                      s.budgetSeriesStartNumber || 1
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    value={s.budgetSeriesStartNumber ?? 1}
                    onChange={(e) => {
                      const nextStart = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      updateSettings((p) => ({
                        ...p,
                        budgetSeriesStartNumber: nextStart,
                        lastBudgetNumber: Math.max(p.lastBudgetNumber || 0, nextStart - 1),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Ej.: si tu último presupuesto en papel/Excel fue el 149, ingresá <strong className="font-mono">150</strong> para que el próximo presupuesto emitido sea <strong className="font-mono">{nextCorrelativeNumber('PRE', [], 0, 150)}</strong>.
                </p>
              </div>

              {/* Work Report Series Start Number */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Iniciar Serie de Reportes / OT desde N°
                  </label>
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/80 border border-emerald-300 dark:border-emerald-800 px-2 py-0.5 font-mono text-xs font-bold text-emerald-900 dark:text-emerald-200">
                    Próximo:{' '}
                    {nextCorrelativeNumber(
                      'OT',
                      db.reports.map((r) => r.number),
                      s.lastWorkOrderNumber || 0,
                      s.reportSeriesStartNumber || 1
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={999999}
                    value={s.reportSeriesStartNumber ?? 1}
                    onChange={(e) => {
                      const nextStart = Math.max(1, Math.floor(Number(e.target.value) || 1));
                      updateSettings((p) => ({
                        ...p,
                        reportSeriesStartNumber: nextStart,
                        lastWorkOrderNumber: Math.max(p.lastWorkOrderNumber || 0, nextStart - 1),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm font-bold text-slate-900 dark:text-white"
                  />
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Ej.: si tu último reporte en papel/Excel fue el 319, ingresá <strong className="font-mono">320</strong> para que la próxima orden de trabajo sea <strong className="font-mono">{nextCorrelativeNumber('OT', [], 0, 320)}</strong>.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Logo & Signature Uploaders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-slate-200 dark:border-slate-800">
          {/* Workshop Logo */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Logo del Taller (pantalla de inicio y PDFs)
            </h3>
            <div className="flex items-center gap-4">
              <div className="flex h-20 w-28 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white p-2">
                {s.logoDataUrl ? (
                  <img
                    src={s.logoDataUrl}
                    alt="Logo configurado"
                    referrerPolicy="no-referrer"
                    className="max-h-16 max-w-full object-contain"
                  />
                ) : (
                  <ImageIcon className="h-6 w-6 text-slate-400" />
                )}
              </div>
              <div className="flex flex-col gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Subir imagen local</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleLocalImageUpload(e.target.files?.[0], 'logoDataUrl')}
                  />
                </label>
                {s.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateSettings((p) => ({ ...p, logoDataUrl: '' }))}
                    className="text-left text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
                  >
                    Quitar logo
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={s.logoDriveRef}
                onChange={(e) => updateSettings((p) => ({ ...p, logoDriveRef: e.target.value }))}
                placeholder="O pegá ID / enlace de archivo de Google Drive"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={loadingDriveImg === 'logo'}
                onClick={() => void handleImportDriveImage('logo')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {loadingDriveImg === 'logo' ? 'Importando...' : 'Cargar Drive'}
              </button>
            </div>
          </div>

          {/* Digital Signature */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Firma Digital del Técnico (PNG compatible con CORS)
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-400">
              Etiqueta en PDF:{' '}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {s.technicianName || 'Técnico'} - {s.technicianRole || 'Técnico Mecánico'}
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-16 w-40 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white p-1.5">
                {s.signatureDataUrl ? (
                  <img
                    src={s.signatureDataUrl}
                    alt="Firma configurada"
                    referrerPolicy="no-referrer"
                    className="max-h-14 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-500">Sin firma guardada</span>
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                <span>Subir PNG</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    void handleLocalImageUpload(e.target.files?.[0], 'signatureDataUrl')
                  }
                />
              </label>
              {s.signatureDataUrl && (
                <button
                  type="button"
                  onClick={() => updateSettings((p) => ({ ...p, signatureDataUrl: '' }))}
                  className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline"
                >
                  Quitar
                </button>
              )}
            </div>

            {/* Drawable Signature Pad */}
            <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white p-2">
              <canvas
                ref={sigCanvasRef}
                width={380}
                height={100}
                onPointerDown={startDrawing}
                onPointerMove={moveDrawing}
                onPointerUp={endDrawing}
                onPointerLeave={endDrawing}
                className="w-full h-24 touch-none cursor-crosshair bg-white rounded"
              />
              <div className="mt-1.5 flex items-center justify-between border-t border-slate-200 pt-1.5">
                <span className="text-[11px] text-slate-600">Dibujá tu firma arriba con mouse o dedo</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={clearSignaturePad}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span>Limpiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={saveSignaturePad}
                    className="rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Guardar trazo
                  </button>
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={s.signatureDriveRef}
                onChange={(e) =>
                  updateSettings((p) => ({ ...p, signatureDriveRef: e.target.value }))
                }
                placeholder="O pegá ID / enlace de firma en Google Drive"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={loadingDriveImg === 'signature'}
                onClick={() => void handleImportDriveImage('signature')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {loadingDriveImg === 'signature' ? 'Importando...' : 'Cargar Drive'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. PINs — Exclusivo Administrador Zeta Sistemas (1234 / zetasistemasdegestion@gmail.com), oculto para Dueño del taller y Mecánico (0000) */}
      {role === 'admin' && isZetaGoogleAccount && (
        <section className="rounded-xl border border-amber-300 dark:border-amber-800/80 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>3. Seguridad por PIN (Exclusivo Zeta Sistemas)</span>
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-400">
                Visible y editable únicamente con rol Administrador y la sesión de Google de Zeta Sistemas (zetasistemasdegestion@gmail.com). Oculto en pantalla para el dueño del taller y el mecánico.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <Shield className="h-3.5 w-3.5" />
              <span>Zeta Sistemas Autorizado</span>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                PIN Administrador (Dueño y Desarrollador de la App · Zeta Sistemas)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={s.adminPin}
                onChange={(e) =>
                  updateSettings((p) => ({
                    ...p,
                    adminPin: e.target.value.replace(/[^\d]/g, '').slice(0, 8),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                PIN Mecánico / Técnico (Dueño del Taller y Mecánicos)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={s.mechanicPin}
                onChange={(e) =>
                  updateSettings((p) => ({
                    ...p,
                    mechanicPin: e.target.value.replace(/[^\d]/g, '').slice(0, 8),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </section>
      )}

      {/* 4. Repositorio Centralizado en Google Drive de Zeta Sistemas (Sheets + Carpeta Reportes + Calendar) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {effectiveDeveloperUnlocked
                ? '4. Repositorio Centralizado en Drive de Zeta Sistemas (Sheets, Reportes PDF y Calendar)'
                : '3. Estado de Conexión y Respaldo en la Nube (Google Cloud)'}
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-400">
              {effectiveDeveloperUnlocked
                ? 'Creá la planilla, la carpeta de Reportes PDF y el calendario exclusivo en tu Drive (zetasistemasdegestion@gmail.com), compartilos como Editor con el Gmail del taller y pegá los IDs aquí.'
                : 'Mantené conectada la cuenta de Google del taller para sincronizar automáticamente órdenes, turnos, fotos de admisión y reportes PDF en la nube.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {googleConnected ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{googleEmail || 'Google conectado'}</span>
                </span>
                {/* Strictly Admin Zeta Sistemas ONLY Google Disconnect button */}
                {effectiveDeveloperUnlocked && (
                  <button
                    type="button"
                    onClick={() => void disconnectGoogle()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar sesión Google</span>
                  </button>
                )}
              </>
            ) : (
              <GoogleSignInButton onClick={() => void connectGoogle()} label="Sign in with Google" />
            )}
          </div>
        </div>

        {effectiveDeveloperUnlocked && (
          <>
            {/* Concise Centralized Setup Checklist */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
              <div className="font-bold text-slate-900 dark:text-white">
                Alta de un nuevo taller (Drive propiedad de Zeta Sistemas):
              </div>
              <div>
                1. En tu Drive creá la carpeta del taller, dentro una subcarpeta <span className="font-semibold">Reportes PDF</span> y una <span className="font-semibold">Hoja de Cálculo</span>, y compartí ambas como <span className="font-semibold">Editor</span> con el Gmail del taller.
              </div>
              <div>
                2. Pegá abajo los IDs de la Planilla, la Carpeta de Reportes y el Calendario exclusivo (al tocar <span className="font-semibold">Respaldar Ahora en Sheets</span> la app crea automáticamente las 8 pestañas).
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  ID o Enlace de Planilla Google Sheets (Drive Zeta Sistemas)
                </label>
                <input
                  type="text"
                  value={s.googleSheetId}
                  onChange={(e) => updateSettings((p) => ({ ...p, googleSheetId: e.target.value }))}
                  placeholder="Pegá el ID o URL de la Sheet compartida desde Zeta Sistemas..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  Si la hoja está en blanco, al respaldar se generan automáticamente las 8 pestañas estructuradas.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  ID o Enlace de Carpeta de Reportes PDF (Obligatorio)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={s.googleDriveFolderId}
                    onChange={(e) => {
                      setVerifiedFolderInfo(null);
                      updateSettings((p) => ({ ...p, googleDriveFolderId: e.target.value }));
                    }}
                    placeholder="Pegá el ID o enlace de la carpeta Reportes PDF del taller..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={verifyingFolder}
                    onClick={() => void handleVerifyReportsFolder()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <FolderCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{verifyingFolder ? 'Verificando...' : 'Verificar'}</span>
                  </button>
                </div>
                {verifiedFolderInfo ? (
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      verifiedFolderInfo.canAddChildren
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {verifiedFolderInfo.canAddChildren
                      ? `Carpeta verificada: "${verifiedFolderInfo.name}" · Permiso de escritura OK.`
                      : `Carpeta "${verifiedFolderInfo.name}" sin permiso de Editor.`}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    Todos los reportes PDF del taller se guardan exclusivamente dentro de esta carpeta en el Drive de Zeta Sistemas.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  ID o Enlace de Carpeta de Admisión de Vehículos (Carpeta ADMISION en Drive)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={s.googleDriveAdmissionFolderId || ''}
                    onChange={(e) => {
                      setVerifiedAdmissionFolderInfo(null);
                      updateSettings((p) => ({ ...p, googleDriveAdmissionFolderId: e.target.value }));
                    }}
                    placeholder="Pegá el ID o enlace de la carpeta ADMISION en Google Drive..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={verifyingAdmissionFolder}
                    onClick={() => void handleVerifyAdmissionsFolder()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <FolderCheck className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{verifyingAdmissionFolder ? 'Verificando...' : 'Verificar'}</span>
                  </button>
                </div>
                {verifiedAdmissionFolderInfo ? (
                  <p
                    className={`mt-1 text-[11px] font-semibold ${
                      verifiedAdmissionFolderInfo.canAddChildren
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {verifiedAdmissionFolderInfo.canAddChildren
                      ? `Carpeta ADMISION verificada: "${verifiedAdmissionFolderInfo.name}" · Permiso de escritura OK.`
                      : `Carpeta "${verifiedAdmissionFolderInfo.name}" sin permiso de Editor.`}
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                    Aquí se almacenan las fotografías de ingreso en calidad media (hasta 10 por admisión) y los PDFs de Admisión (vigencia 5 años).
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  ID de Google Calendar Exclusivo del Taller
                </label>
                <input
                  type="text"
                  value={s.googleCalendarId}
                  onChange={(e) =>
                    updateSettings((p) => ({ ...p, googleCalendarId: e.target.value }))
                  }
                  placeholder="ej. c_abc123...@group.calendar.google.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  Creá un calendario secundario por taller en Google Calendar (compartido con permiso para hacer cambios) para mantener las agendas 100% independientes.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Código Único de Instancia del Taller
                </label>
                <input
                  type="text"
                  value={s.workshopId}
                  onChange={(e) =>
                    updateSettings((p) => ({ ...p, workshopId: e.target.value.trim() }))
                  }
                  placeholder="ej. taller-norte-002"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
                />
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  Identificador interno utilizado para etiquetar los eventos de agenda de este taller.
                </p>
              </div>
            </div>
          </>
        )}

        <label className="inline-flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={s.autoSyncOnChange}
            onChange={(e) =>
              updateSettings((p) => ({ ...p, autoSyncOnChange: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-amber-600"
          />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Respaldar automáticamente en Google Sheets ante cada cambio (cuando hay conexión y sesión activa)
          </span>
        </label>

        {effectiveDeveloperUnlocked && s.googleSheetId.trim() && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 dark:text-amber-200">
              <Link2 className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Link de Activación del Taller (Para PC y Celulares sin ir al taller)</span>
            </div>
            <p className="text-[11px] text-amber-950/90 dark:text-amber-200/90">
              Luego de tocar <strong>Respaldar Ahora en Sheets</strong>, enviale este enlace al taller. Al abrirlo y tocar <strong>Conectar con Google</strong> con su Gmail, se descargan solos su logo, rubros, clientes y carpetas en cualquier PC o celular.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={`${window.location.origin}${window.location.pathname}?sheet=${encodeURIComponent(extractSpreadsheetId(s.googleSheetId))}`}
                onClick={(e) => (e.target as HTMLInputElement).select()}
                className="flex-1 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-[11px] text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  const cleanId = extractSpreadsheetId(s.googleSheetId);
                  const url = `${window.location.origin}${window.location.pathname}?sheet=${encodeURIComponent(cleanId)}`;
                  void navigator.clipboard.writeText(url).then(() => {
                    notify('success', 'Link de activación copiado al portapapeles.');
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5 text-amber-600" />
                <span>Copiar Link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const cleanId = extractSpreadsheetId(s.googleSheetId);
                  const url = `${window.location.origin}${window.location.pathname}?sheet=${encodeURIComponent(cleanId)}`;
                  const msg = [
                    `¡Hola! Ya tenés habilitado el sistema *TallerControl Pro* para *${s.workshopName || 'tu taller'}*.`,
                    '',
                    `1️⃣ Abrí este enlace desde tu PC o celular:`,
                    url,
                    '',
                    `2️⃣ Tocá *"Conectar con Google"* usando tu cuenta Gmail autorizada (se cargará automáticamente tu logo, rubros e historial).`,
                    '',
                    `3️⃣ Ingresá seleccionando *"Mecánico / Técnico"* con tu clave de acceso: *${s.mechanicPin || '0000'}*`,
                  ].join('\n');
                  void navigator.clipboard.writeText(msg).then(() => {
                    notify('success', 'Mensaje de bienvenida para WhatsApp copiado.');
                  });
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Copiar WhatsApp</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          {effectiveDeveloperUnlocked && (
            <>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void createReportsFolder()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-4 w-4 text-amber-600" />
                <span>Crear Carpeta Reportes en Drive</span>
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void createAdmissionsFolder()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderPlus className="h-4 w-4 text-amber-600" />
                <span>Crear Carpeta ADMISION en Drive</span>
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void createNewSheet()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FilePlus2 className="h-4 w-4 text-amber-600" />
                <span>Crear Planilla Nueva en Sheets</span>
              </button>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void resetForNewWorkshop()}
                title="Limpia la caché local de este navegador para dar de alta otro taller desde tu PC"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                <span>Preparar Alta de Otro Taller</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void restoreFromSheets()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <CloudDownload className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            <span>Cargar desde Sheets</span>
          </button>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void backupToSheets()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <CloudUpload className="h-4 w-4" />
            <span>{isSyncing ? 'Sincronizando...' : 'Respaldar Ahora en Sheets'}</span>
          </button>
        </div>
      </section>

      {/* Developer PIN Modal */}
      {devPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Key className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Acceso Desarrollador — Zeta Sistemas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDevPinModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUnlockDeveloper} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Clave de Desarrollador (Zeta Sistemas de Gestión)
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={devPinInput}
                  onChange={(e) => setDevPinInput(e.target.value)}
                  placeholder="Ingresá la clave maestra de Zeta Sistemas..."
                  className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-sm font-mono text-slate-900 dark:text-white"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Acceso reservado exclusivamente al administrador desarrollador (<span className="font-semibold">zetasistemasdegestion@gmail.com</span>).
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDevPinModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  Autorizar Acceso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
