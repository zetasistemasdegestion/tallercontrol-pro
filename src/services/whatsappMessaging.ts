import { Client, Vehicle, VehicleAdmission, WorkReport, WorkshopSettings } from '../types';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  formatCurrency,
  formatDateES,
  formatNumber,
} from '../utils/formatters';

/**
 * Extracts a clean Google Drive file ID from an explicit ID or a Drive URL.
 */
function extractGoogleDriveFileId(fileId?: string, fallbackUrl?: string): string {
  const cleanId = (fileId || '').trim();
  if (cleanId) return cleanId;
  if (!fallbackUrl) return '';
  const match =
    fallbackUrl.match(/\/file\/d\/([a-zA-Z0-9-_]+)/) ||
    fallbackUrl.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  return match?.[1] || '';
}

/**
 * Formats a Google Drive PDF link for WhatsApp (Mobile & PC) so WhatsApp does NOT
 * trigger its automatic OpenGraph rich link preview (the grey drive.google.com box with "X").
 *
 * Technical basis:
 * - Google Drive query parameters (?usp=sharing, ?export=download, etc.) cannot disable
 *   Drive's server-side OpenGraph tags, and external 301/302 URL shorteners are followed
 *   by WhatsApp's preview crawler (and risk anti-spam flags).
 * - Removing the `https://` scheme produces a clean protocol-less URL
 *   (`drive.google.com/file/d/<id>/view`) that WhatsApp does not scrape for a preview card
 *   while still rendering it as a clickable link in sent messages on Android, iOS, and PC.
 */
export function formatPdfLinkForWhatsAppNoPreview(
  fileId?: string,
  fallbackUrl?: string
): string {
  const id = extractGoogleDriveFileId(fileId, fallbackUrl);
  if (id) {
    return `drive.google.com/file/d/${encodeURIComponent(id)}/view`;
  }
  return (fallbackUrl || '').trim().replace(/^https?:\/\//i, '');
}

export interface ReportWhatsAppMessageParams {
  report: WorkReport;
  client: Client | undefined;
  vehicle: Vehicle | undefined;
  settings: WorkshopSettings;
  mode: 'drive_upload' | 'direct_summary' | 'resend_summary' | 'resend_drive';
  driveFileId?: string;
  driveWebViewLink?: string;
}

/**
 * Builds the complete WhatsApp URL for sharing a work report with the customer,
 * including the protocol-less Drive PDF link (no grey preview box) and workshop contact footer.
 */
export function buildReportWhatsAppUrl({
  report,
  client,
  vehicle,
  settings,
  mode,
  driveFileId,
  driveWebViewLink,
}: ReportWhatsAppMessageParams): string {
  const effectiveFileId = driveFileId || report.driveFileId;
  const effectiveUrl = driveWebViewLink || report.driveWebViewLink;
  const cleanPdfLink =
    effectiveFileId || effectiveUrl
      ? formatPdfLinkForWhatsAppNoPreview(effectiveFileId, effectiveUrl)
      : '';

  const vehicleLabel = vehicle
    ? `${vehicle.brand} ${vehicle.model} (${vehicle.plate})`
    : 'vehículo';
  const workshopFooter = buildWorkshopWhatsAppFooter(settings);

  let lines: string[];

  if (mode === 'drive_upload') {
    lines = [
      `Hola ${client?.name || ''}, te enviamos el reporte digital de tu ${vehicleLabel}.`,
      `Orden de Trabajo: ${report.number} · Total: ${formatCurrency(report.totalCost)}`,
      cleanPdfLink ? `Ver / descargar PDF: ${cleanPdfLink}` : '',
      workshopFooter ? `\n${workshopFooter}` : '',
    ];
  } else if (mode === 'resend_drive') {
    lines = [
      `Hola ${client?.name || ''}, te reenviamos el reporte digital de tu ${vehicleLabel}.`,
      `Orden de Trabajo: ${report.number} · Fecha: ${formatDateES(report.date)} · Total: ${formatCurrency(report.totalCost)}`,
      cleanPdfLink ? `Ver / descargar PDF: ${cleanPdfLink}` : '',
      workshopFooter ? `\n${workshopFooter}` : '',
    ];
  } else if (mode === 'resend_summary') {
    lines = [
      `Hola ${client?.name || ''}, te reenviamos tu Orden de Trabajo ${report.number} de ${settings.workshopName}.`,
      `Vehículo: ${vehicle ? vehicleLabel : '-'} · Km: ${formatNumber(report.currentKm)} km`,
      `Fecha: ${formatDateES(report.date)} · Total: ${formatCurrency(report.totalCost)}`,
      `Próximo service: ${formatDateES(report.nextServiceDate)} o ${formatNumber(report.nextServiceKm)} km`,
      cleanPdfLink ? `Ver / descargar PDF: ${cleanPdfLink}` : '',
      workshopFooter ? `\n${workshopFooter}` : '',
    ];
  } else {
    lines = [
      `Hola ${client?.name || ''}, te compartimos el resumen de tu Orden de Trabajo ${report.number} en ${settings.workshopName}.`,
      `Vehículo: ${vehicle ? vehicleLabel : '-'} · Km: ${formatNumber(report.currentKm)} km`,
      `Próximo service: ${formatDateES(report.nextServiceDate)} o ${formatNumber(report.nextServiceKm)} km`,
      `Total: ${formatCurrency(report.totalCost)}`,
      cleanPdfLink ? `Ver / descargar PDF: ${cleanPdfLink}` : '',
      workshopFooter ? `\n${workshopFooter}` : '',
    ];
  }

  const message = lines.filter(Boolean).join('\n');
  return buildWhatsAppUrl(client?.phone || '', message);
}

export interface AdmissionWhatsAppMessageParams {
  admission: VehicleAdmission;
  client: Client | undefined;
  vehicle: Vehicle | undefined;
  settings: WorkshopSettings;
  driveFileId?: string;
  driveWebViewLink?: string;
}

/**
 * Builds the complete WhatsApp URL for sharing a Vehicle Admission record (ADM-001-AAAA)
 * with the customer, including entry details, optional protocol-less Drive PDF link, and workshop footer.
 */
export function buildAdmissionWhatsAppUrl({
  admission,
  client,
  vehicle,
  settings,
  driveFileId,
  driveWebViewLink,
}: AdmissionWhatsAppMessageParams): string {
  const effectiveFileId = driveFileId || admission.drivePdfFileId;
  const effectiveUrl =
    driveWebViewLink || admission.drivePdfWebViewLink || admission.drivePdfLink;
  const cleanPdfLink =
    effectiveFileId || effectiveUrl
      ? formatPdfLinkForWhatsAppNoPreview(effectiveFileId, effectiveUrl)
      : '';

  const plateLabel = vehicle?.plate || admission.plate || '-';
  const vehicleLabel = vehicle
    ? `${vehicle.brand} ${vehicle.model} (${plateLabel})`
    : `Vehículo (${plateLabel})`;
  const workshopFooter = buildWorkshopWhatsAppFooter(settings);

  const lines: string[] = [
    `Hola ${client?.name || ''}, te enviamos la constancia de Admisión de Vehículo ${admission.code} en ${settings.workshopName}.`,
    `Vehículo: ${vehicleLabel} · Km de ingreso: ${formatNumber(admission.currentKm)} km`,
    `Fecha de ingreso: ${formatDateES(admission.date)} · Evidencias fotográficas: ${admission.photos.length}/10`,
    admission.description
      ? `Observaciones de ingreso: ${admission.description.trim()}`
      : '',
    cleanPdfLink ? `Ver / descargar Ficha PDF: ${cleanPdfLink}` : '',
    workshopFooter ? `\n${workshopFooter}` : '',
  ];

  const message = lines.filter(Boolean).join('\n');
  return buildWhatsAppUrl(client?.phone || '', message);
}

