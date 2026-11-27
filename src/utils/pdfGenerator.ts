import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ADMISSION_RETENTION_NOTICE,
  AppDatabase,
  Budget,
  Client,
  Vehicle,
  VehicleAdmission,
  WorkReport,
  WorkshopSettings,
  ZETA_FOOTER_TEXT,
} from '../types';
import { formatCurrency, formatDateES, formatNumber } from './formatters';
import { getCommercialDemoSnapshot } from '../data/seedData';

function stampFooterOnEveryPage(doc: jsPDF) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 13, pageWidth - 14, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(ZETA_FOOTER_TEXT, 14, pageHeight - 8);
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

function safeAddImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  centerInBox = false
): boolean {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return false;
  try {
    const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    const props = doc.getImageProperties(dataUrl);
    const ratio = Math.min(maxW / props.width, maxH / props.height);
    const drawW = props.width * ratio;
    const drawH = props.height * ratio;
    const drawX = centerInBox ? x + (maxW - drawW) / 2 : x;
    const drawY = centerInBox ? y + (maxH - drawH) / 2 : y;
    doc.addImage(dataUrl, format, drawX, drawY, drawW, drawH, undefined, 'FAST');
    return true;
  } catch {
    return false;
  }
}

function drawLabelValueLine(
  doc: jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
  boldValue = false
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(100, 116, 139);
  doc.text(label, x, y);
  const labelW = doc.getTextWidth(`${label} `);

  doc.setFont('helvetica', boldValue ? 'bold' : 'normal');
  doc.setTextColor(15, 23, 42);
  const availableValW = Math.max(20, maxWidth - labelW);
  const lines = doc.splitTextToSize(value || '-', availableValW);

  if (lines.length <= 1) {
    doc.text(lines[0] || '-', x + labelW, y);
    return y + 5.2;
  }

  doc.text(lines[0], x + labelW, y);
  for (let i = 1; i < lines.length; i++) {
    doc.text(lines[i], x, y + i * 4.2);
  }
  return y + (lines.length - 1) * 4.2 + 5.2;
}

function renderAdmissionPagesOnDoc(
  doc: jsPDF,
  admission: VehicleAdmission,
  client: Client | undefined,
  vehicle: Vehicle | undefined,
  settings: WorkshopSettings,
  relatedReportNumber?: string
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;

  let y = 14;

  // Rounded dark header card matching the on-screen A4 Vista Previa
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(marginX, y, contentW, 25, 3, 3, 'F');

  const hasLogo = safeAddImage(doc, settings.logoDataUrl, marginX + 4, y + 3, 22, 19, true);
  const textX = hasLogo ? marginX + 30 : marginX + 6;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(settings.workshopName || 'TallerControl Pro', textX, y + 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.setTextColor(203, 213, 225);
  const contactLine = [settings.address, settings.locality, settings.phone]
    .filter(Boolean)
    .join(' · ');
  doc.text(contactLine || 'Gestión Integral de Taller Mecánico', textX, y + 17);

  // Amber Admission badge on the right side of the header card
  const badgeW = 48;
  const badgeH = 16;
  const badgeX = marginX + contentW - badgeW - 5;
  const badgeY = y + 4.5;
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('ADMISIÓN DE VEHÍCULO', badgeX + badgeW / 2, badgeY + 5.5, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(admission.code, badgeX + badgeW / 2, badgeY + 12.5, { align: 'center' });

  y += 29;

  // Optional banner when attached to a Work Order PDF
  if (relatedReportNumber) {
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(marginX, y, contentW, 8, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(146, 64, 14);
    doc.text(
      `ANEXO DE ESTADO DE INGRESO AL TALLER — VINCULADO A ORDEN DE TRABAJO ${relatedReportNumber}`,
      marginX + 4,
      y + 5.3
    );
    y += 11;
  }

  // Client & Vehicle 2-Column Card (matching bg-slate-50 p-4 rounded-xl border-slate-200)
  const colW = (contentW - 12) / 2;
  const leftColX = marginX + 5;
  const rightColX = marginX + 5 + colW + 4;

  // Pre-calculate address wrapping height so the card encloses both columns cleanly
  const addressStr = [client?.address, client?.locality].filter(Boolean).join(', ') || '-';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  const addrLines = doc.splitTextToSize(addressStr, colW - 18);
  const extraAddrH = Math.max(0, (addrLines.length - 1) * 4.2);
  const infoCardH = 31 + extraAddrH;

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginX, y, contentW, infoCardH, 2.5, 2.5, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.text('DATOS DEL CLIENTE', leftColX, y + 6.5);
  doc.text('DATOS DEL VEHÍCULO AL INGRESO', rightColX, y + 6.5);

  let leftY = y + 12.2;
  leftY = drawLabelValueLine(doc, 'Titular:', client?.name || 'No asignado', leftColX, leftY, colW, true);
  leftY = drawLabelValueLine(doc, 'Teléfono:', client?.phone || '-', leftColX, leftY, colW, false);
  leftY = drawLabelValueLine(doc, 'Domicilio:', addressStr, leftColX, leftY, colW, false);
  drawLabelValueLine(doc, 'Fecha de Ingreso:', formatDateES(admission.date), leftColX, leftY, colW, false);

  let rightY = y + 12.2;
  const plateAndType = `${vehicle?.plate || admission.plate || '-'} (${vehicle?.type || '-'})`;
  rightY = drawLabelValueLine(doc, 'Patente / Dominio:', plateAndType, rightColX, rightY, colW, true);
  rightY = drawLabelValueLine(
    doc,
    'Unidad:',
    vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.year})` : '-',
    rightColX,
    rightY,
    colW,
    false
  );
  rightY = drawLabelValueLine(
    doc,
    'Kilometraje de Ingreso:',
    `${formatNumber(admission.currentKm)} km`,
    rightColX,
    rightY,
    colW,
    true
  );
  drawLabelValueLine(
    doc,
    'Motor / Chasis:',
    [vehicle?.engine, vehicle?.vin].filter(Boolean).join(' · ') || '-',
    rightColX,
    rightY,
    colW,
    false
  );

  y += infoCardH + 4.5;

  // 5-Year Retention Notice Box (matching bg-amber-50 border-amber-200 text-amber-950)
  const retentionFullText = `Vigencia de Evidencias (5 años): ${ADMISSION_RETENTION_NOTICE}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const retentionLines = doc.splitTextToSize(retentionFullText, contentW - 10);
  const retentionBoxH = Math.max(10.5, retentionLines.length * 4 + 4.5);

  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(marginX, y, contentW, retentionBoxH, 2, 2, 'FD');

  doc.setTextColor(120, 53, 15);
  doc.setFont('helvetica', 'bold');
  const prefix = 'Vigencia de Evidencias (5 años): ';
  doc.text(prefix, marginX + 4, y + 4.8);
  const prefixW = doc.getTextWidth(prefix);

  doc.setFont('helvetica', 'normal');
  const firstLineRemainder = (retentionLines[0] || '').replace(/^Vigencia de Evidencias \(5 años\):\s*/, '');
  doc.text(firstLineRemainder, marginX + 4 + prefixW, y + 4.8);
  for (let i = 1; i < retentionLines.length; i++) {
    doc.text(retentionLines[i], marginX + 4, y + 4.8 + i * 4);
  }

  y += retentionBoxH + 5.5;

  // Description Section (matching uppercase title + bg-slate-50 rounded-lg border-slate-200)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(51, 65, 85);
  doc.text('DESCRIPCIÓN DE ESTADO DE SITUACIÓN Y CARACTERÍSTICAS AL INGRESO', marginX, y);
  y += 3.5;

  const descText =
    admission.description?.trim() ||
    'Sin observaciones escritas registradas por el operador al momento del ingreso.';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  const descLines = doc.splitTextToSize(descText, contentW - 10);
  const descBoxH = Math.max(13, descLines.length * 4.3 + 6.5);

  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginX, y, contentW, descBoxH, 2, 2, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.text(descLines, marginX + 4.5, y + 5.5);

  y += descBoxH + 6;

  // Photos Grid Section (matching 2-column cards in Vista Previa)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `REGISTRO FOTOGRÁFICO DE ADMISIÓN (${admission.photos.length} / 10 FOTOGRAFÍAS — CALIDAD MEDIA)`,
    marginX,
    y
  );
  y += 3.8;

  if (admission.photos.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('No se adjuntaron fotografías en este registro de admisión.', marginX, y + 3.5);
    y += 10;
  } else {
    const colGap = 5;
    const cardW = (contentW - colGap) / 2;
    const cardPad = 2.5;
    const imgW = cardW - cardPad * 2;
    const imgH = 54;
    const cardH = imgH + cardPad * 2 + 6.5;

    for (let i = 0; i < admission.photos.length; i += 2) {
      if (y + cardH > 278) {
        doc.addPage();
        y = 16;
      }

      const rowPhotos = admission.photos.slice(i, i + 2);
      rowPhotos.forEach((photo, colIdx) => {
        const cx = marginX + colIdx * (cardW + colGap);

        // Outer photo card (matching rounded-lg border-slate-200 bg-slate-50 p-2)
        doc.setDrawColor(226, 232, 240);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

        // Inner photo well so every photo frame has uniform proportions
        const imgX = cx + cardPad;
        const imgY = y + cardPad;
        doc.setDrawColor(226, 232, 240);
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(imgX, imgY, imgW, imgH, 1.5, 1.5, 'FD');

        const drew = safeAddImage(doc, photo.dataUrl, imgX, imgY, imgW, imgH, true);
        if (!drew) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(100, 116, 139);
          doc.text(
            photo.driveLink
              ? 'Imagen almacenada en carpeta ADMISION (Drive)'
              : 'Vista previa no disponible',
            imgX + imgW / 2,
            imgY + imgH / 2,
            { align: 'center' }
          );
        }

        // Caption below photo matching "Foto #1: nombre.jpg"
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.6);
        doc.setTextColor(71, 85, 105);
        const rawLabel = `Foto #${i + colIdx + 1}: ${photo.name || 'Evidencia'}`;
        const clippedLabel = doc.splitTextToSize(rawLabel, imgW - 2)[0] || rawLabel;
        doc.text(clippedLabel, imgX + 1, y + cardH - 2.6);
      });

      y += cardH + 4.5;
    }
  }
}

export function buildAdmissionPdf(
  admission: VehicleAdmission,
  client: Client | undefined,
  vehicle: Vehicle | undefined,
  settings: WorkshopSettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderAdmissionPagesOnDoc(doc, admission, client, vehicle, settings);
  stampFooterOnEveryPage(doc);
  return doc;
}

export function buildWorkReportPdf(
  report: WorkReport,
  client: Client | undefined,
  vehicle: Vehicle | undefined,
  settings: WorkshopSettings,
  admission?: VehicleAdmission
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 32, 'F');

  const hasLogo = safeAddImage(doc, settings.logoDataUrl, 14, 5, 26, 22);
  const textX = hasLogo ? 44 : 14;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(settings.workshopName || 'TallerControl Pro', textX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const contactLine = [settings.address, settings.locality, settings.phone ? `Tel: ${settings.phone}` : '']
    .filter(Boolean)
    .join(' · ');
  doc.text(contactLine || 'Gestión Integral de Taller Mecánico', textX, 19.5);
  if (settings.email || settings.cuit) {
    doc.text(
      [settings.email, settings.cuit ? `CUIT: ${settings.cuit}` : ''].filter(Boolean).join(' · '),
      textX,
      25
    );
  }

  // Order badge on top right
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(pageWidth - 58, 7, 44, 18, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('ORDEN DE TRABAJO', pageWidth - 36, 13, { align: 'center' });
  doc.setFontSize(12);
  doc.text(report.number, pageWidth - 36, 20.5, { align: 'center' });

  let y = 39;

  // Client & Vehicle Summary Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, pageWidth - 28, 30, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('DATOS DEL CLIENTE', 18, y + 6);
  doc.text('DATOS DEL VEHÍCULO', pageWidth / 2 + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Cliente: ${client?.name || '-'}`, 18, y + 12);
  doc.text(`Teléfono: ${client?.phone || '-'}`, 18, y + 17.5);
  doc.text(`Dirección: ${[client?.address, client?.locality].filter(Boolean).join(', ') || '-'}`, 18, y + 23);
  doc.text(`Fecha de Emisión: ${formatDateES(report.date)}`, 18, y + 28);

  const vColX = pageWidth / 2 + 4;
  doc.text(
    `Patente: ${vehicle?.plate || '-'}  (${vehicle?.type || '-'})`,
    vColX,
    y + 12
  );
  doc.text(
    `Unidad: ${vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.year})` : '-'}`,
    vColX,
    y + 17.5
  );
  doc.text(`Kilometraje Actual: ${formatNumber(report.currentKm)} km`, vColX, y + 23);
  doc.text(
    `Próximo Service: ${formatDateES(report.nextServiceDate)} / ${formatNumber(report.nextServiceKm)} km`,
    vColX,
    y + 28
  );

  y += 36;

  // Rubros intervened
  const rubroNames = report.rubros
    .map((id) => settings.rubros.find((r) => r.id === id)?.name || id)
    .join(' · ');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Rubros Intervenidos:', 14, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  const rubroWrapped = doc.splitTextToSize(rubroNames || 'Mecánica General', pageWidth - 52);
  doc.text(rubroWrapped, 49, y);
  y += Math.max(7, rubroWrapped.length * 4.5 + 3);

  // Dynamic Checklist Table
  if (report.checklist.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Control Técnico y Mediciones', 14, y);
    y += 2;

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, bottom: 20 },
      head: [['Rubro', 'Ítem Inspeccionado', 'Estado', 'Medición / Valor']],
      body: report.checklist.map((item) => [
        settings.rubros.find((r) => r.id === item.rubroId)?.name || item.rubroId,
        item.label,
        item.status,
        item.value ? `${item.value}${item.unit ? ` ${item.unit}` : ''}` : '-',
      ]),
      styles: { fontSize: 8, cellPadding: 2.2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 7;
  }

  // Tasks Performed
  if (y > 240) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Tareas Realizadas', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 41, 59);
  const tasksLines = doc.splitTextToSize(report.tasksPerformed || 'Sin detalle registrado.', pageWidth - 28);
  doc.text(tasksLines, 14, y);
  y += tasksLines.length * 4.5 + 5;

  // Parts Used & Cost Breakdown
  const partsSubtotal = report.parts.reduce((acc, p) => acc + p.quantity * p.unitPrice, 0);
  if (report.parts.length > 0 || report.laborCost > 0) {
    const rows = [
      ...report.parts.map((p) => [
        p.description,
        String(p.quantity),
        formatCurrency(p.unitPrice),
        formatCurrency(p.quantity * p.unitPrice),
      ]),
      ['Mano de Obra Especializada', '1', formatCurrency(report.laborCost), formatCurrency(report.laborCost)],
    ];

    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, bottom: 20 },
      head: [['Repuestos e Insumos / Mano de Obra', 'Cant.', 'Unitario', 'Subtotal']],
      body: rows,
      foot: [['', '', 'TOTAL ORDEN', formatCurrency(partsSubtotal + report.laborCost)]],
      styles: { fontSize: 8.2, cellPadding: 2.4, textColor: [15, 23, 42] },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      columnStyles: {
        1: { halign: 'center', cellWidth: 18 },
        2: { halign: 'right', cellWidth: 32 },
        3: { halign: 'right', cellWidth: 34 },
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 7;
  }

  // Observations & Warranty
  if (y > 225) {
    doc.addPage();
    y = 18;
  }
  if (report.observations) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Observaciones y Recomendaciones:', 14, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const obsLines = doc.splitTextToSize(report.observations, pageWidth - 28);
    doc.text(obsLines, 14, y);
    y += obsLines.length * 4.2 + 4;
  }

  if (report.warranty) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Garantía:', 14, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const warLines = doc.splitTextToSize(report.warranty, pageWidth - 28);
    doc.text(warLines, 14, y);
    y += warLines.length * 4 + 6;
  }

  // Technician Signature Block — STRICT LABEL: "{Nombre del Técnico} - {Cargo}"
  if (y > 245) {
    doc.addPage();
    y = 24;
  }
  const sigBoxX = pageWidth - 88;
  const sigBoxY = Math.max(y + 4, 236);
  safeAddImage(doc, settings.signatureDataUrl, sigBoxX + 10, sigBoxY - 18, 54, 17);

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(sigBoxX, sigBoxY + 1, sigBoxX + 74, sigBoxY + 1);

  const techName = settings.technicianName?.trim() || report.technicianName || 'Técnico Responsable';
  const techRole = settings.technicianRole?.trim() || report.technicianRole || 'Técnico Mecánico';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`${techName} - ${techRole}`, sigBoxX + 37, sigBoxY + 6, { align: 'center' });

  // Append Admission PDF pages if operator opted to include them
  if (report.includeAdmissionInPdf && admission) {
    doc.addPage();
    renderAdmissionPagesOnDoc(doc, admission, client, vehicle, settings, report.number);
  }

  stampFooterOnEveryPage(doc);
  return doc;
}

export function buildBudgetPdf(
  budget: Budget,
  client: Client | undefined,
  vehicle: Vehicle | undefined,
  settings: WorkshopSettings
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, 'F');
  const hasLogo = safeAddImage(doc, settings.logoDataUrl, 14, 4, 24, 21);
  const textX = hasLogo ? 42 : 14;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(settings.workshopName || 'TallerControl Pro', textX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    [settings.address, settings.locality, settings.phone].filter(Boolean).join(' · '),
    textX,
    19
  );

  doc.setFillColor(217, 119, 6);
  doc.roundedRect(pageWidth - 56, 6, 42, 18, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('PRESUPUESTO', pageWidth - 35, 12, { align: 'center' });
  doc.setFontSize(12);
  doc.text(budget.number, pageWidth - 35, 19.5, { align: 'center' });

  let y = 38;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Cliente: ${client?.name || '-'}`, 14, y);
  doc.text(`Fecha: ${formatDateES(budget.date)}  |  Válido hasta: ${formatDateES(budget.validUntil)}`, pageWidth - 14, y, { align: 'right' });
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Vehículo: ${vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.plate})` : '-'}  ·  Rubro: ${settings.rubros.find((r) => r.id === budget.rubroId)?.name || budget.rubroId}`,
    14,
    y
  );
  y += 8;

  const subtotal = budget.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  const discountVal = subtotal * ((budget.discountPercent || 0) / 100);

  autoTable(doc, {
    startY: y,
    margin: { left: 14, right: 14, bottom: 20 },
    head: [['Tipo', 'Descripción', 'Cant.', 'Unitario', 'Subtotal']],
    body: budget.items.map((i) => [
      i.type,
      i.description,
      String(i.quantity),
      formatCurrency(i.unitPrice),
      formatCurrency(i.quantity * i.unitPrice),
    ]),
    foot: [
      ['', '', '', 'Subtotal', formatCurrency(subtotal)],
      ...(budget.discountPercent > 0
        ? [['', '', '', `Descuento (${budget.discountPercent}%)`, `- ${formatCurrency(discountVal)}`]]
        : []),
      ['', '', '', 'TOTAL PRESUPUESTO', formatCurrency(budget.total)],
    ],
    styles: { fontSize: 8.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 8;
  if (budget.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Condiciones y Notas:', 14, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(doc.splitTextToSize(budget.notes, pageWidth - 28), 14, y);
  }

  stampFooterOnEveryPage(doc);
  return doc;
}

/**
 * Generates an A4 PDF containing the complete Vehicle Dossier (Legajo del Vehículo)
 * and full chronological history of services / work orders performed.
 */
export function buildVehicleDossierPdf(
  vehicle: Vehicle,
  client: Client | undefined,
  reports: WorkReport[],
  settings: WorkshopSettings,
  admissions: VehicleAdmission[] = []
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const sortedReports = [...reports].sort((a, b) => b.date.localeCompare(a.date));
  const sortedAdmissions = [...admissions].sort((a, b) => b.date.localeCompare(a.date));

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 32, 'F');

  const hasLogo = safeAddImage(doc, settings.logoDataUrl, 14, 5, 26, 22);
  const textX = hasLogo ? 44 : 14;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(settings.workshopName || 'TallerControl Pro', textX, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const contactLine = [settings.address, settings.locality, settings.phone ? `Tel: ${settings.phone}` : '']
    .filter(Boolean)
    .join(' · ');
  doc.text(contactLine || 'Gestión Integral de Taller Mecánico', textX, 19.5);
  if (settings.email || settings.cuit) {
    doc.text(
      [settings.email, settings.cuit ? `CUIT: ${settings.cuit}` : ''].filter(Boolean).join(' · '),
      textX,
      25
    );
  }

  // Vehicle Dossier badge on top right
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(pageWidth - 60, 7, 46, 18, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('LEGAJO DE VEHÍCULO', pageWidth - 37, 13, { align: 'center' });
  doc.setFontSize(11.5);
  doc.text(vehicle.plate || '-', pageWidth - 37, 20.5, { align: 'center' });

  let y = 38;

  // Vehicle & Owner Dossier Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, y, pageWidth - 28, 38, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('FICHA TÉCNICA DE LA UNIDAD', 18, y + 6);
  doc.text('TITULAR Y MANTENIMIENTO', pageWidth / 2 + 4, y + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Patente / Tipo: ${vehicle.plate} (${vehicle.type})`, 18, y + 12.5);
  doc.text(`Marca y Modelo: ${vehicle.brand} ${vehicle.model} (${vehicle.year})`, 18, y + 18);
  doc.text(`Motor / Combustible: ${vehicle.engine || '-'} · ${vehicle.fuel}`, 18, y + 23.5);
  doc.text(`Chasis / VIN: ${vehicle.vin || 'No registrado'}`, 18, y + 29);
  doc.text(`Emisión del Legajo: ${formatDateES(new Date().toISOString().split('T')[0])}`, 18, y + 34.5);

  const rightX = pageWidth / 2 + 4;
  doc.text(`Titular: ${client?.name || 'No asignado'}`, rightX, y + 12.5);
  doc.text(`Teléfono: ${client?.phone || '-'}`, rightX, y + 18);
  doc.text(
    `Domicilio: ${[client?.address, client?.locality].filter(Boolean).join(', ') || '-'}`,
    rightX,
    y + 23.5
  );
  doc.text(`Kilometraje Actual: ${formatNumber(vehicle.currentKm)} km`, rightX, y + 29);
  doc.text(
    `Próx. Service: ${formatDateES(vehicle.nextServiceDate)} / ${formatNumber(vehicle.nextServiceKm)} km`,
    rightX,
    y + 34.5
  );

  y += 43;

  if (vehicle.notes && vehicle.notes.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Notas técnicas del legajo:', 14, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(51, 65, 85);
    const noteLines = doc.splitTextToSize(vehicle.notes, pageWidth - 28);
    doc.text(noteLines, 14, y);
    y += noteLines.length * 4.2 + 4;
  }

  // Summary KPIs strip
  const totalInvested = sortedReports.reduce((acc, r) => acc + (r.totalCost || 0), 0);
  const lastDate = sortedReports[0]?.date ? formatDateES(sortedReports[0].date) : 'Sin servicios';
  const kpiItems = [
    ['Servicios Registrados', String(sortedReports.length)],
    ['Admisiones Vigentes', String(sortedAdmissions.length)],
    ['Última Visita', lastDate],
    ['Total Acumulado', formatCurrency(totalInvested)],
  ];
  const boxW = (pageWidth - 28 - 9) / 4;
  kpiItems.forEach(([label, val], idx) => {
    const bx = 14 + idx * (boxW + 3);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 16, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(label, bx + 3.5, y + 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(val, bx + 3.5, y + 12.2);
  });
  y += 22;

  // Admissions History & 5-Year Purge Audit Notice
  if (sortedAdmissions.length > 0 || (vehicle.purgedAdmissionsCount && vehicle.purgedAdmissionsCount > 0)) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Registros de Admisión de Vehículo (Estado de Ingreso al Taller)', 14, y);
    y += 4;

    if (vehicle.purgedAdmissionsCount && vehicle.purgedAdmissionsCount > 0) {
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(245, 158, 11);
      doc.roundedRect(14, y, pageWidth - 28, 11, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(146, 64, 14);
      doc.text(
        `Auditoría de Retención: Se eliminaron automáticamente ${vehicle.purgedAdmissionsCount} registro(s) de admisión por haber transcurrido 5 años.`,
        18,
        y + 4.8
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.4);
      doc.text(ADMISSION_RETENTION_NOTICE, 18, y + 9);
      y += 14;
    }

    if (sortedAdmissions.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: 14, right: 14, bottom: 20 },
        head: [['Código Admisión', 'Fecha Ingreso', 'Km Ingreso', 'Fotos', 'Estado / Observaciones al Ingreso']],
        body: sortedAdmissions.map((adm) => [
          adm.code,
          formatDateES(adm.date),
          `${formatNumber(adm.currentKm)} km`,
          `${adm.photos.length} foto(s)`,
          adm.description || 'Sin observaciones escritas.',
        ]),
        styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [15, 23, 42], overflow: 'linebreak' },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 28, fontStyle: 'bold' },
          1: { cellWidth: 22 },
          2: { cellWidth: 24, halign: 'right' },
          3: { cellWidth: 18, halign: 'center' },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 8;
    }
  }

  // Service History Summary Table
  if (y > 235) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Historial Cronológico de Servicios Realizados', 14, y);
  y += 3;

  if (sortedReports.length === 0) {
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Este vehículo aún no registra órdenes de trabajo ni servicios realizados en el taller.', 14, y);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: 14, right: 14, bottom: 20 },
      head: [['Orden', 'Fecha', 'Km', 'Rubros Intervenidos', 'Resumen de Tareas', 'Total']],
      body: sortedReports.map((r) => [
        r.number,
        formatDateES(r.date),
        `${formatNumber(r.currentKm)} km`,
        r.rubros.map((id) => settings.rubros.find((x) => x.id === id)?.name || id).join(', ') || 'General',
        r.tasksPerformed || '-',
        formatCurrency(r.totalCost),
      ]),
      foot: [['', '', '', '', 'TOTAL HISTORIAL', formatCurrency(totalInvested)]],
      styles: { fontSize: 7.8, cellPadding: 2.2, textColor: [15, 23, 42], overflow: 'linebreak' },
      headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold' },
        1: { cellWidth: 20 },
        2: { cellWidth: 20, halign: 'right' },
        3: { cellWidth: 36 },
        5: { cellWidth: 26, halign: 'right' },
      },
    });

    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 9;

    // Detailed technical breakdown per intervention
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('Detalle Técnico por Orden de Trabajo', 14, y);
    y += 5;

    sortedReports.forEach((rep) => {
      if (y > 235) {
        doc.addPage();
        y = 18;
      }

      const rubrosLabel =
        rep.rubros.map((id) => settings.rubros.find((x) => x.id === id)?.name || id).join(' · ') ||
        'General';
      const techLabel = `${settings.technicianName?.trim() || rep.technicianName || 'Técnico'} - ${
        settings.technicianRole?.trim() || rep.technicianRole || 'Técnico Mecánico'
      }`;

      // Section header bar
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(14, y, pageWidth - 28, 8.5, 1.5, 1.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `${rep.number}  ·  ${formatDateES(rep.date)}  ·  ${formatNumber(rep.currentKm)} km`,
        17,
        y + 5.7
      );
      doc.setTextColor(180, 83, 9);
      doc.text(formatCurrency(rep.totalCost), pageWidth - 17, y + 5.7, { align: 'right' });
      y += 12;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);

      const metaLine = doc.splitTextToSize(`Rubros: ${rubrosLabel}  |  Técnico: ${techLabel}`, pageWidth - 28);
      doc.text(metaLine, 14, y);
      y += metaLine.length * 4 + 1.5;

      const taskLines = doc.splitTextToSize(`Tareas: ${rep.tasksPerformed || '-'}`, pageWidth - 28);
      doc.text(taskLines, 14, y);
      y += taskLines.length * 4 + 1.5;

      if (rep.parts.length > 0) {
        const partsSummary = rep.parts
          .map((p) => `${p.description} (x${p.quantity} · ${formatCurrency(p.quantity * p.unitPrice)})`)
          .join('; ');
        const partsLines = doc.splitTextToSize(
          `Repuestos: ${partsSummary} | Mano de obra: ${formatCurrency(rep.laborCost)}`,
          pageWidth - 28
        );
        if (y + partsLines.length * 4 > 275) {
          doc.addPage();
          y = 18;
        }
        doc.text(partsLines, 14, y);
        y += partsLines.length * 4 + 1.5;
      }

      const notableChecks = rep.checklist.filter(
        (c) => c.status !== 'N/A' && (c.value || c.status === 'Atención' || c.status === 'Reemplazado')
      );
      if (notableChecks.length > 0) {
        const checksText = notableChecks
          .map(
            (c) =>
              `${c.label}: ${c.status}${c.value ? ` (${c.value}${c.unit ? ` ${c.unit}` : ''})` : ''}`
          )
          .join(' · ');
        const checkLines = doc.splitTextToSize(`Mediciones / Control: ${checksText}`, pageWidth - 28);
        if (y + checkLines.length * 4 > 275) {
          doc.addPage();
          y = 18;
        }
        doc.text(checkLines, 14, y);
        y += checkLines.length * 4 + 1.5;
      }

      if (rep.observations) {
        const obsLines = doc.splitTextToSize(`Observaciones: ${rep.observations}`, pageWidth - 28);
        if (y + obsLines.length * 4 > 275) {
          doc.addPage();
          y = 18;
        }
        doc.text(obsLines, 14, y);
        y += obsLines.length * 4 + 1.5;
      }

      y += 4;
    });
  }

  stampFooterOnEveryPage(doc);
  return doc;
}

/**
 * Generates the Admin-exclusive 6-page A4 Marketing Dossier & Commercial Presentation PDF
 * ready for Zeta Sistemas de Gestión to promote TallerControl Pro to prospective workshops.
 * Supports commercial demo data (no private client info) or real workshop data.
 */
export function buildCommercialManualPdf(
  mode: 'demo' | 'real',
  db: AppDatabase
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const demo = getCommercialDemoSnapshot();

  const isDemo = mode === 'demo';
  const workshopTitle = isDemo ? demo.workshopName : db.settings.workshopName;
  const activeRubros = isDemo
    ? demo.activeRubros
    : db.settings.rubros.filter((r) => r.enabled).map((r) => r.name);
  const modeLabel = isDemo
    ? demo.vehicleModeLabel
    : db.settings.vehicleMode === 'autos'
      ? 'Autos'
      : db.settings.vehicleMode === 'motos'
        ? 'Motos'
        : 'Autos y Motos';

  const incomeTotal = db.finances.filter((f) => f.type === 'Ingreso').reduce((s, f) => s + f.amount, 0);
  const expenseTotal = db.finances.filter((f) => f.type === 'Egreso').reduce((s, f) => s + f.amount, 0);

  const kpis = isDemo
    ? demo.kpis
    : {
        clients: db.clients.length,
        vehicles: db.vehicles.length,
        monthlyReports: db.reports.length,
        upcomingAppointments: db.appointments.filter((a) => a.status !== 'Entregado').length,
        pendingReminders: db.vehicles.filter((v) => Boolean(v.clientId)).length,
        netBalance: formatCurrency(incomeTotal - expenseTotal),
      };

  // ==================== PAGE 1: PORTADA COMERCIAL & PROPUESTA DE VALOR ====================
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 124, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 124, pageWidth, 3.5, 'F');

  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('ZETA SISTEMAS DE GESTIÓN  ·  DOSSIER DE MARKETING Y PRESENTACIÓN COMERCIAL', 16, 24);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(30);
  doc.text('TallerControl Pro', 16, 48);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(251, 191, 36);
  doc.text('Sistema Integral de Gestión para Talleres de Autos y Motos', 16, 58);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(226, 232, 240);
  doc.text(
    doc.splitTextToSize(
      'Profesionalizá la atención de tu taller desde el celular o la PC: turnos sincronizados, órdenes de trabajo digitales con firma y envío por WhatsApp, historial técnico completo por patente, finanzas claras y respaldo automático en la nube de Google.',
      pageWidth - 32
    ),
    16,
    68
  );

  doc.setFillColor(30, 41, 59);
  doc.roundedRect(16, 94, pageWidth - 32, 22, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Edición de Muestra: ${workshopTitle}`, 22, 103);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(203, 213, 225);
  doc.setFontSize(8.8);
  doc.text(
    `Modalidad: ${modeLabel}  ·  Entorno: ${isDemo ? 'Dossier Comercial con Datos Demo' : 'Captura con Datos Reales del Taller'}`,
    22,
    110
  );

  let y = 139;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('¿Por qué los talleres modernos eligen TallerControl Pro?', 16, y);
  y += 7;

  const pillars = [
    [
      '100% Web, Móvil y Escritorio (Sin Instalaciones)',
      'Usalo desde cualquier celular en fosa, tablet o PC de recepción. Modo claro/oscuro de alto contraste y opción de recordar clave en el dispositivo del taller.',
    ],
    [
      'Respaldo Automático en la Nube de Google + Modo Offline',
      'Cada cambio se respalda automáticamente en Google Sheets sin scripts ni pasos manuales. Si se corta internet, seguís trabajando y sincroniza apenas vuelve la señal.',
    ],
    [
      'Flujo Inteligente: Turno "Listo" -> Reporte -> Entrega Automática',
      'Al terminar un turno, generás la orden de trabajo con todos los datos precargados. Al emitir el PDF al cliente, el turno pasa automáticamente a "Entregado".',
    ],
    [
      'Imagen Premium que Fideliza Clientes',
      'Reportes y presupuestos A4 con tu logo, checklists técnicos con mediciones reales, firma digital y envío en 1 clic por Google Drive + WhatsApp.',
    ],
  ];

  pillars.forEach(([title, desc]) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(16, y, pageWidth - 32, 23.5, 2, 2, 'FD');
    doc.setFillColor(217, 119, 6);
    doc.rect(16, y, 2.5, 23.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(15, 23, 42);
    doc.text(title, 22, y + 7.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(doc.splitTextToSize(desc, pageWidth - 44), 22, y + 13.5);
    y += 27.5;
  });

  // ==================== PAGE 2: SEGURIDAD, ROLES Y NUBE AUTOMÁTICA ====================
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('02. Control de Roles, Seguridad y Respaldo Automático en Google', 16, 15);

  y = 34;
  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['Perfil de Acceso', 'Seguridad de Ingreso', 'Alcance Operativo y Protección']],
    body: [
      [
        'Administrador\n(Titular del Taller)',
        'Clave PIN personalizable\n+ Recordar en dispositivo',
        'Control total del sistema: Ajustes del taller, logo y firma digital, rubros activos, conexión con Google Cloud (Sheets/Drive/Calendar), Caja, Métricas y Dossier Comercial.',
      ],
      [
        'Mecánico / Técnico\n(Equipo de Fosa)',
        'Clave PIN independiente\n+ Recordar en dispositivo',
        'Operación ágil diaria: Turnos, Reportes PDF con checklists, Clientes, Legajos de Vehículos, Presupuestos y Recordatorios. Sin acceso a Ajustes ni a cerrar la sesión de Google.',
      ],
    ],
    styles: { fontSize: 8.8, cellPadding: 4, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 11;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Respaldo Inteligente en Google Workspace (Cero Pérdida de Datos)', 16, y);
  y += 7;

  const cloudSteps = [
    [
      '1. Conexión Directa y Visible en Verde',
      'Tanto al ingresar como en la barra superior, el sistema muestra en verde que el respaldo en Google está activo. No requiere instalar ni mantener Google Apps Scripts.',
    ],
    [
      '2. Respaldo Automático en Segundo Plano',
      'Cada cliente, vehículo, turno, reporte o movimiento de caja se guarda en el dispositivo y se sincroniza automáticamente en Google Sheets (8 hojas ordenadas).',
    ],
    [
      '3. Operación Offline Sin Frenar el Taller',
      'Si se corta internet en el taller, seguís trabajando normalmente: el sistema avisa que hay cambios pendientes y los respalda solos apenas se restablece la conexión.',
    ],
    [
      '4. Google Calendar y Carpeta de Reportes PDF en Drive',
      'Los turnos se sincronizan en un calendario independiente del taller y cada orden PDF se sube a Google Drive generando un enlace seguro listo para WhatsApp.',
    ],
  ];

  cloudSteps.forEach(([t, d]) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(16, y, pageWidth - 32, 23, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(t, 21, y + 7.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(doc.splitTextToSize(d, pageWidth - 42), 21, y + 13.5);
    y += 27;
  });

  // ==================== PAGE 3: CONFIGURACIÓN MODULAR DE RUBROS ====================
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('03. Sistema 100% Modular: Autos, Motos y 12+ Rubros Técnicos', 16, 15);

  y = 34;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(30, 41, 59);
  doc.text(
    doc.splitTextToSize(
      `Cada taller se personaliza en minutos sin pagar desarrollos a medida. Modalidad de muestra: ${modeLabel}. Los rubros que activás adaptan automáticamente los checklists de medición en cada orden de trabajo, los turnos, presupuestos y métricas.`,
      pageWidth - 32
    ),
    16,
    y
  );
  y += 17;

  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['Rubro / Especialidad', 'Checklists Técnicos y Mediciones Dinámicas']],
    body: [
      ['Mecánica General', 'Distribución, refrigeración, pérdidas de fluidos, soportes y compresión (PSI).'],
      ['Electricidad y Electrónica', 'Tensión batería (V), carga alternador (V), arranque, iluminación y masas.'],
      ['Frenos', 'Espesor pastillas del./tras. (mm), discos/campanas, líquido DOT y flexibles.'],
      ['Suspensión y Tren Delantero', 'Amortiguadores/barrales, bujes, rótulas, rulemanes y caja de dirección.'],
      ['Inyección Electrónica (OBD2)', 'Códigos DTC, presión de rampa (bar), inyectores, bujías y sensores.'],
      ['Service y Lubricentro', 'Viscosidad SAE, filtro de aceite, aire, combustible y habitáculo.'],
      ['Transmisión / Embrague / Caja', 'Kit embrague, aceite de caja, kit de transmisión (motos) y selectora.'],
      ['Aire Acondicionado', 'Presión alta/baja (PSI), temperatura en difusor (°C), compresor y fugas.'],
      ['Gomería / Alineación y Balanceo', 'Presión neumáticos del./tras., desgaste de dibujo, alineación y balanceo.'],
      ['Chapa y Pintura', 'Escuadre de paneles/plásticos, código de color, laca y pulido final.'],
      ['Estética Automotriz y Cerrajería', 'Descontaminado, pulido, sellado cerámico, llaves transponder e inmovilizador.'],
      ['+ Rubros Personalizados', 'Creá cualquier especialidad propia de tu taller con un clic desde Ajustes.'],
    ],
    styles: { fontSize: 8.2, cellPadding: 2.7, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y) + 8;
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(245, 158, 11);
  doc.roundedRect(16, y, pageWidth - 32, 22, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(146, 64, 14);
  doc.text('Rubros Activos en esta Configuración:', 21, y + 7.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.text(doc.splitTextToSize(activeRubros.join(' · ') || 'Personalizable desde Ajustes', pageWidth - 42), 21, y + 13.5);

  // ==================== PAGE 4: FLUJO ESTRELLA — TURNOS, REPORTES PDF Y LEGAJOS ====================
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('04. Flujo Operativo Estrella: Turnos, Reportes PDF e Historial', 16, 15);

  // Simulated UI frame 1: Inicio
  y = 32;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(16, y, pageWidth - 32, 72, 2, 2, 'FD');
  doc.setFillColor(30, 41, 59);
  doc.rect(16, y, pageWidth - 32, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('PANEL DE INICIO  ·  CONEXIÓN GOOGLE EN VERDE + 2 BLOQUES DE ALERTAS CRÍTICAS', 20, y + 6);

  // Left block: Turnos Programados
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(20, y + 13, 82, 54, 1.5, 1.5, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Turnos Programados', 24, y + 19.5);

  const previewApts = isDemo
    ? demo.sampleAppointments
    : db.appointments.slice(0, 3).map((a) => {
        const c = db.clients.find((x) => x.id === a.clientId);
        const v = db.vehicles.find((x) => x.id === a.vehicleId);
        return {
          date: `${formatDateES(a.date)} · ${a.time}`,
          client: c?.name || '-',
          plate: v?.plate || '-',
          vehicle: v ? `${v.brand} ${v.model}` : '-',
          status: a.status,
        };
      });

  let ay = y + 26.5;
  previewApts.forEach((a) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${a.plate} — ${a.vehicle}`, 24, ay);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${a.date} · ${a.status}`, 24, ay + 4);
    ay += 12.5;
  });

  // Right block: Recordatorios Próximos
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(108, y + 13, 82, 54, 1.5, 1.5, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('Recordatorios de Service Próximos', 112, y + 19.5);

  const previewRems = isDemo
    ? demo.sampleReminders
    : db.vehicles
        .filter((v) => Boolean(v.clientId))
        .slice(0, 3)
        .map((v) => ({
          plate: v.plate,
          vehicle: `${v.brand} ${v.model}`,
          due: `${formatDateES(v.nextServiceDate)} · ${formatNumber(v.nextServiceKm)} km`,
          client: db.clients.find((c) => c.id === v.clientId)?.name || '-',
        }));

  let ry = y + 26.5;
  previewRems.forEach((r) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${r.plate} — ${r.vehicle}`, 112, ry);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(180, 83, 9);
    doc.text(`${r.due} · Aviso WhatsApp`, 112, ry + 4);
    ry += 12.5;
  });

  // Simulated UI frame 2: Reportes PDF + Legajo Técnico
  y = 113;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(16, y, pageWidth - 32, 114, 2, 2, 'FD');
  doc.setFillColor(30, 41, 59);
  doc.rect(16, y, pageWidth - 32, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text('ÓRDENES DE TRABAJO INALTERABLES (PDF + DRIVE + WHATSAPP) Y LEGAJO HISTÓRICO', 20, y + 6);

  const repSample = isDemo
    ? demo.sampleReport
    : db.reports[0]
      ? {
          number: db.reports[0].number,
          plate: db.vehicles.find((v) => v.id === db.reports[0].vehicleId)?.plate || '-',
          vehicle: (() => {
            const v = db.vehicles.find((x) => x.id === db.reports[0].vehicleId);
            return v ? `${v.brand} ${v.model} (${v.year})` : '-';
          })(),
          km: `${formatNumber(db.reports[0].currentKm)} km`,
          rubros: db.reports[0].rubros
            .map((id) => db.settings.rubros.find((r) => r.id === id)?.name || id)
            .join(' · '),
          total: formatCurrency(db.reports[0].totalCost),
        }
      : demo.sampleReport;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Orden Correlativa Protegida: ${repSample.number}  ·  ${repSample.plate}`, 22, y + 19);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Vehículo: ${repSample.vehicle}  |  Kilometraje: ${repSample.km}  |  Total: ${repSample.total}`, 22, y + 25.5);
  doc.text(`Rubros aplicados: ${repSample.rubros}`, 22, y + 31.5);

  const reportHighlights = [
    '• Numeración correlativa no editable y nunca reutilizable (OT-0001, OT-0002...) para máxima integridad.',
    '• Al marcar un turno como "Listo", abre el reporte precargado; al emitirlo, el turno pasa a "Entregado".',
    '• Checklists dinámicos con mediciones reales, repuestos detallados ($), garantía y observaciones propias.',
    '• PDF A4 profesional con logo del taller, firma digital del técnico y envío en 1 clic por Drive + WhatsApp.',
    '• Historial en Legajo de Vehículos: consultá, descargá o reenviá cualquier orden y bajá el Legajo completo PDF.',
    '• Cambio de dueño inteligente: desvinculá autos vendidos conservando todo su historial hasta que vuelva.',
  ];
  let hy = y + 41;
  reportHighlights.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, pageWidth - 44);
    doc.text(wrapped, 22, hy);
    hy += wrapped.length * 4.5 + 3.2;
  });

  // ==================== PAGE 5: GESTIÓN INTEGRAL, FINANZAS, MÉTRICAS Y MAPA ====================
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('05. Suite Completa de 12 Módulos para Rentabilidad y Control', 16, 15);

  y = 33;
  // KPI strip inside dossier
  const kpiBoxes = [
    ['Clientes', String(kpis.clients)],
    ['Vehículos', String(kpis.vehicles)],
    ['Órdenes', String(kpis.monthlyReports)],
    ['Saldo Neto', String(kpis.netBalance)],
  ];
  const boxW = (pageWidth - 32 - 9) / 4;
  kpiBoxes.forEach(([label, val], idx) => {
    const bx = 16 + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 19, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(label, bx + 4, y + 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(val, bx + 4, y + 14.5);
  });

  y += 26;
  autoTable(doc, {
    startY: y,
    margin: { left: 16, right: 16 },
    head: [['Módulo', 'Qué Incluye', 'Beneficio Directo para tu Taller']],
    body: [
      ['Inicio', 'Estado Google Cloud en verde, turnos activos y alertas de services próximos.', 'Panorama del día en 3 segundos apenas abrís la app.'],
      ['Turnos & Calendar', 'Agenda por estados, sync Google Calendar y pase directo a Reporte en "Listo".', 'Cero turnos olvidados y cierre automático al entregar.'],
      ['Reportes Digitales', 'OT correlativas inalterables, checklists por rubro, PDF firmado y Drive + WA.', 'Imagen profesional y respaldo digital de cada trabajo.'],
      ['Clientes', 'Ficha con vehículos asociados, desvinculación por venta, WhatsApp y Excel.', 'Cartera limpia y seguimiento real sin mezclar titulares.'],
      ['Legajo Vehículos', 'Ficha técnica, filtro "Sin titular", consulta/reenvío de OT y Legajo PDF.', 'Historial técnico permanente de cada patente que ingresa.'],
      ['Presupuestos', 'Cotizaciones con repuestos, mano de obra, descuentos, PDF y WhatsApp.', 'Cerrá presupuestos más rápido con documentos prolijos.'],
      ['Caja & Finanzas', 'Ingresos y egresos por rubro/período con gráfico de saldo acumulado.', 'Sabé exactamente cuánto gana tu taller cada mes.'],
      ['Métricas', 'Filtros en cascada por Tipo, Marca, Modelo, Rubro y Localidad.', 'Descubrí qué vehículos y servicios dejan mayor volumen.'],
      ['Mapa (Leaflet)', 'Geolocalización automática de clientes en mapa interactivo.', 'Visualizá de qué barrios o zonas llegan tus clientes.'],
      ['Recordatorios', 'Alertas por fecha o km (solo vehículos con titular) + WhatsApp en 1 clic.', 'Generá ingresos recurrentes trayendo de vuelta a tus clientes.'],
      ['Proveedores', 'Agenda de casas de repuestos por especialidad y exportación a Excel.', 'Cotizá y pedí repuestos en segundos sin buscar teléfonos.'],
    ],
    styles: { fontSize: 7.9, cellPadding: 2.5, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // ==================== PAGE 6: IMPLEMENTACIÓN LLAVE EN MANO Y CONTACTO ====================
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('06. Puesta en Marcha Llave en Mano y Contacto Comercial', 16, 15);

  y = 35;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Tu taller operando en la nube en menos de 15 minutos', 16, y);
  y += 8;

  const steps3 = [
    [
      'PASO 1 · Entorno Exclusivo con la Identidad de tu Taller',
      'Activamos tu copia dedicada con el nombre de tu taller, tu logo en portada y PDFs, firma digital de tus técnicos, modalidad Autos/Motos y tus rubros habilitados.',
    ],
    [
      'PASO 2 · Nube Google Lista sin Programación ni Scripts',
      'Conectás la cuenta Google autorizada en un clic para activar el respaldo automático en Google Sheets, la agenda en Google Calendar y la carpeta de reportes PDF en Drive.',
    ],
    [
      'PASO 3 · Todo el Equipo Trabajando desde el Primer Día',
      'Definís tu clave de Administrador y entregás la clave de Mecánico a tus técnicos. Cada dispositivo puede recordar su clave para operar rápido desde mostrador o fosa.',
    ],
  ];

  steps3.forEach(([title, desc]) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(16, y, pageWidth - 32, 29, 2, 2, 'FD');
    doc.setFillColor(217, 119, 6);
    doc.rect(16, y, 2.5, 29, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(180, 83, 9);
    doc.text(title, 22, y + 8.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    doc.text(doc.splitTextToSize(desc, pageWidth - 44), 22, y + 15.5);
    y += 34;
  });

  // Value Callout Banner
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(16, y + 2, pageWidth - 32, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 95, 70);
  doc.text('Solicitá una demostración personalizada para tu taller', 22, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text(
    doc.splitTextToSize(
      'Te mostramos el sistema funcionando en vivo desde celular y PC, adaptado a los rubros reales de tu taller, con respaldo automático en Google y reportes PDF listos para enviar a tus clientes.',
      pageWidth - 44
    ),
    22,
    y + 16
  );

  // Contact Card
  const contactY = Math.min(y + 34, pageHeight - 68);
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(16, contactY, pageWidth - 32, 46, 3, 3, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(16, contactY, pageWidth - 32, 2.5, 'F');
  doc.setTextColor(245, 158, 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('CONTACTO COMERCIAL · SOLICITÁ TU DEMO Y ACTIVACIÓN', 24, contactY + 12.5);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text('Zeta Sistemas de Gestión', 24, contactY + 23.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(226, 232, 240);
  doc.text('Correo electrónico: zetasistemasdegestion@gmail.com', 24, contactY + 32.5);
  doc.text('Implementación a medida  ·  Capacitación inicial  ·  Soporte técnico continuo', 24, contactY + 39.5);

  stampFooterOnEveryPage(doc);
  return doc;
}

