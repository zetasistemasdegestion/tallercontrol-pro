import React from 'react';
import {
  ClipboardCheck,
  CloudUpload,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import {
  ADMISSION_RETENTION_NOTICE,
  Client,
  Vehicle,
  VehicleAdmission,
  WorkReport,
  WorkshopSettings,
  ZETA_FOOTER_TEXT,
} from '../types';
import {
  formatCurrency,
  formatDateES,
  formatNumber,
  openExternalLink,
} from '../utils/formatters';

interface WorkReportPreviewModalProps {
  report: WorkReport;
  client: Client | undefined;
  vehicle: Vehicle | undefined;
  admission?: VehicleAdmission;
  settings: WorkshopSettings;
  isUploading?: boolean;
  onClose: () => void;
  onDownloadPdf: (report: WorkReport) => void;
  onUploadDriveAndWhatsApp: (report: WorkReport) => void;
  onDirectWhatsApp: (report: WorkReport) => void;
}

export const WorkReportPreviewModal: React.FC<WorkReportPreviewModalProps> = ({
  report,
  client,
  vehicle,
  admission,
  settings,
  isUploading = false,
  onClose,
  onDownloadPdf,
  onUploadDriveAndWhatsApp,
  onDirectWhatsApp,
}) => {
  const techName = settings.technicianName?.trim() || report.technicianName || 'Técnico';
  const techRole = settings.technicianRole?.trim() || report.technicianRole || 'Técnico Mecánico';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl my-auto rounded-xl bg-white text-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action Toolbar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 text-white px-5 py-3 no-print">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold">{report.number}</span>
            {vehicle?.plate && (
              <span className="font-mono text-xs text-slate-300">· {vehicle.plate}</span>
            )}
            {report.includeAdmissionInPdf && admission && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                <ClipboardCheck className="h-3 w-3" />
                Incluye {admission.code} ({formatDateES(admission.date)})
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onDownloadPdf(report)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Descargar PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir</span>
            </button>
            {report.driveWebViewLink && (
              <button
                type="button"
                onClick={() => openExternalLink(report.driveWebViewLink!)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Ver en Drive</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onUploadDriveAndWhatsApp(report)}
              disabled={isUploading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>{isUploading ? 'Subiendo...' : 'Drive + WhatsApp'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDirectWhatsApp(report)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-semibold"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Reenviar WA</span>
            </button>
            <button
              type="button"
              onClick={onClose}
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
              {settings.logoDataUrl && (
                <img
                  src={settings.logoDataUrl}
                  alt="Logo del taller"
                  referrerPolicy="no-referrer"
                  className="h-14 w-auto object-contain"
                />
              )}
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {settings.workshopName}
                </h2>
                <p className="text-xs text-slate-700">
                  {[settings.address, settings.locality, settings.phone]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-xs font-bold text-amber-700">ORDEN DE TRABAJO</div>
              <div className="font-mono text-xl font-extrabold text-slate-900">
                {report.number}
              </div>
              <div className="font-mono text-xs text-slate-700">
                {formatDateES(report.date)}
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
              <div>
                Kilometraje: <span className="font-mono font-semibold">{formatNumber(report.currentKm)} km</span>
              </div>
              <div>
                Próximo service: <span className="font-mono">{formatDateES(report.nextServiceDate)}</span> ·{' '}
                <span className="font-mono">{formatNumber(report.nextServiceKm)} km</span>
              </div>
            </div>
          </div>

          {/* Checklist */}
          {report.checklist.length > 0 && (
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
                  {report.checklist.map((c) => (
                    <tr key={`${c.rubroId}-${c.itemId}`}>
                      <td className="py-1.5 px-2.5 font-medium">
                        {settings.rubros.find((r) => r.id === c.rubroId)?.name || c.rubroId}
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
              {report.tasksPerformed}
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
              {report.parts.map((p) => (
                <tr key={p.id}>
                  <td className="py-1.5 px-2.5">{p.description}</td>
                  <td className="py-1.5 px-2.5 text-center font-mono">{p.quantity}</td>
                  <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(p.unitPrice)}</td>
                  <td className="py-1.5 px-2.5 text-right font-mono">
                    {formatCurrency(p.quantity * p.unitPrice)}
                  </td>
                </tr>
              ))}
              <tr>
                <td className="py-1.5 px-2.5">Mano de Obra Especializada</td>
                <td className="py-1.5 px-2.5 text-center font-mono">1</td>
                <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(report.laborCost)}</td>
                <td className="py-1.5 px-2.5 text-right font-mono">{formatCurrency(report.laborCost)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900">
                <td colSpan={3} className="py-2 px-2.5 text-right">TOTAL ORDEN</td>
                <td className="py-2 px-2.5 text-right font-mono text-sm">
                  {formatCurrency(report.totalCost)}
                </td>
              </tr>
            </tfoot>
          </table>

          {report.observations && (
            <div className="text-xs">
              <span className="font-bold text-slate-900">Observaciones: </span>
              <span className="text-slate-700">{report.observations}</span>
            </div>
          )}

          {report.warranty && (
            <div className="text-[11px] text-slate-600 border-t border-slate-200 pt-2">
              <span className="font-semibold text-slate-800">Garantía: </span>
              {report.warranty}
            </div>
          )}

          {/* Attached Admission PDF Section if operator enabled includeAdmissionInPdf */}
          {report.includeAdmissionInPdf && admission && (
            <div className="mt-6 pt-5 border-t-2 border-dashed border-amber-500 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-amber-600" />
                  <span className="text-xs font-extrabold uppercase text-amber-900">
                    Anexo Admisión de Vehículo: {admission.code}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-800">
                  Fecha de Creación: {formatDateES(admission.date)} · {formatNumber(admission.currentKm)} km
                </span>
              </div>

              <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                <p className="font-bold text-slate-900 mb-1">
                  Descripción / Características al Ingreso:
                </p>
                <p className="text-slate-700 whitespace-pre-line">
                  {admission.description ||
                    'Sin observaciones escritas registradas por el operador al ingreso.'}
                </p>
              </div>

              {admission.photos.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-900 mb-2">
                    Evidencia Fotográfica de Admisión ({admission.photos.length} / 10 fotografías — Calidad Media):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {admission.photos.map((photo, idx) => (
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
          )}

          {/* Technician Signature — strict format "{Nombre del Técnico} - {Cargo}" */}
          <div className="flex justify-end pt-4">
            <div className="w-64 text-center">
              {settings.signatureDataUrl && (
                <img
                  src={settings.signatureDataUrl}
                  alt="Firma del técnico"
                  referrerPolicy="no-referrer"
                  className="mx-auto mb-1 h-14 w-auto object-contain"
                />
              )}
              <div className="border-t border-slate-400 pt-1.5 text-xs font-bold text-slate-900">
                {`${techName} - ${techRole}`}
              </div>
            </div>
          </div>

          {/* Mandatory Zeta Sistemas Footer */}
          <div className="border-t border-slate-300 pt-3 text-center text-[11px] font-medium text-slate-600">
            {ZETA_FOOTER_TEXT}
          </div>
        </div>
      </div>
    </div>
  );
};

