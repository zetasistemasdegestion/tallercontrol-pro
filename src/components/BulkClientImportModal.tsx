import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  BulkImportPreview,
  downloadClientsImportTemplate,
  parseClientsImportFile,
} from '../utils/bulkImport';

interface BulkClientImportModalProps {
  open: boolean;
  onClose: () => void;
}

export const BulkClientImportModal: React.FC<BulkClientImportModalProps> = ({
  open,
  onClose,
}) => {
  const { db, role, updateDb, notify } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<BulkImportPreview | null>(null);
  const [parseError, setParseError] = useState('');
  const [isReading, setIsReading] = useState(false);

  if (!open || role !== 'admin') return null;

  const defaultVehicleType = db.settings.vehicleMode === 'motos' ? 'Moto' : 'Auto';

  const handleDownloadTemplate = () => {
    downloadClientsImportTemplate(db.settings.workshopName);
    notify(
      'success',
      'Plantilla Excel descargada. Enviala al taller para que la complete y luego importala desde aquí.'
    );
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParseError('');
    setIsReading(true);
    try {
      const result = await parseClientsImportFile(
        file,
        db.clients,
        db.vehicles,
        defaultVehicleType
      );
      setPreview(result);
    } catch (err) {
      setPreview(null);
      setParseError(
        err instanceof Error ? err.message : 'No se pudo leer el archivo seleccionado.'
      );
    } finally {
      setIsReading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmImport = () => {
    if (!preview) return;
    const clientsCount = preview.newClients.length;
    const vehiclesCount = preview.newVehicles.length;
    if (clientsCount === 0 && vehiclesCount === 0) return;

    updateDb((prev) => ({
      ...prev,
      clients: [...preview.newClients, ...prev.clients],
      vehicles: [...preview.newVehicles, ...prev.vehicles],
    }));

    const parts: string[] = [];
    if (clientsCount > 0) parts.push(`${clientsCount} cliente(s)`);
    if (vehiclesCount > 0) parts.push(`${vehiclesCount} vehículo(s)`);
    notify(
      'success',
      `Carga masiva completada: se sumaron ${parts.join(' y ')} a la base de datos.`
    );
    setPreview(null);
    setParseError('');
    onClose();
  };

  const handleClose = () => {
    setPreview(null);
    setParseError('');
    onClose();
  };

  const totalToImport =
    (preview?.newClients.length || 0) + (preview?.newVehicles.length || 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-3xl my-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Carga Masiva de Clientes (Solo Administrador)
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Carga secuencial por tandas: suma registros nuevos sin borrar ni duplicar los existentes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Step 1: Download Template */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Paso 1 · Plantilla para el taller
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Descargá la planilla Excel oficial y envíasela al taller
              </p>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Incluye columnas de clientes, campos opcionales de vehículo (patente, marca, modelo, km) y una pestaña con instrucciones y ejemplos.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
            >
              <Download className="h-4 w-4 text-amber-600" />
              <span>Descargar Plantilla (.xlsx)</span>
            </button>
          </div>

          {/* Step 2: Upload Excel/CSV */}
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-center space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Paso 2 · Subir archivo completado
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 max-w-lg mx-auto">
              Acepta archivos <strong>.xlsx</strong>, <strong>.xls</strong> o <strong>.csv</strong>. Podés subir tandas parciales (hoy un grupo, mañana otro): el sistema detecta automáticamente teléfonos, nombres o patentes ya cargados.
            </p>
            <div className="pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white transition-colors">
                <Upload className="h-4 w-4" />
                <span>{isReading ? 'Leyendo planilla...' : 'Seleccionar Excel o CSV'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  className="hidden"
                  onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          {/* Parse Error */}
          {parseError && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3.5 text-xs text-red-800 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Step 3: Live Validation & Preview */}
          {preview && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Paso 3 · Vista previa ({preview.fileName})
                </div>
                <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                  {preview.totalRows} fila(s) analizadas
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2">
                  <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                    Clientes nuevos
                  </div>
                  <div className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {preview.newClients.length}
                  </div>
                </div>
                <div className="rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 px-3 py-2">
                  <div className="text-[11px] font-medium text-blue-800 dark:text-blue-300">
                    Vehículos nuevos
                  </div>
                  <div className="font-mono text-lg font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                    {preview.newVehicles.length}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2">
                  <div className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    Ya existentes
                  </div>
                  <div className="font-mono text-lg font-extrabold text-amber-700 dark:text-amber-400 tabular-nums">
                    {preview.skippedExistingClients}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2">
                  <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Filas con error
                  </div>
                  <div className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {preview.errorRows}
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="py-2 px-3 font-bold">Fila</th>
                        <th className="py-2 px-3 font-bold">Cliente</th>
                        <th className="py-2 px-3 font-bold">Vehículo</th>
                        <th className="py-2 px-3 font-bold">Resultado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {preview.rows.slice(0, 150).map((row) => (
                        <tr key={row.rowNumber} className="bg-white dark:bg-slate-900">
                          <td className="py-2 px-3 font-mono text-slate-500">#{row.rowNumber}</td>
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {row.name}
                            </div>
                            {(row.phone || row.locality) && (
                              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                {[row.phone, row.locality].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                            {row.vehicleSummary || '—'}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`font-medium ${
                                row.clientStatus === 'error'
                                  ? 'text-red-700 dark:text-red-400'
                                  : row.clientStatus === 'new' || row.vehicleStatus === 'new'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {row.message}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {preview.rows.length > 150 && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    Mostrando las primeras 150 filas de {preview.rows.length}. Al confirmar se importarán todas las filas válidas.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 px-5 py-3.5">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Al importar, los nuevos datos se respaldan automáticamente en Google Sheets si estás conectado.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={totalToImport === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 disabled:text-slate-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {totalToImport > 0
                  ? `Confirmar Importación (${preview?.newClients.length || 0} cli.${
                      (preview?.newVehicles.length || 0) > 0
                        ? ` / ${preview?.newVehicles.length} veh.`
                        : ''
                    })`
                  : 'Sin registros nuevos para importar'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
