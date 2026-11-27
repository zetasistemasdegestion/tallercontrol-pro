import jsPDF from 'jspdf';
import { WorkshopSettings, ZETA_FOOTER_TEXT } from '../types';

function drawWindowFrame(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  moduleTitle: string,
  activeNavIndex: number
): { cx: number; cy: number; cw: number; ch: number } {
  // Outer card frame
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 1.8, 1.8, 'FD');

  // Top dark browser/app bar
  const topH = 4.4;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(x, y, w, topH, 1.6, 1.6, 'F');
  doc.rect(x, y + topH - 1.5, w, 1.5, 'F');

  // Window dots
  doc.setFillColor(239, 68, 68);
  doc.circle(x + 2.4, y + 2.2, 0.65, 'F');
  doc.setFillColor(245, 158, 11);
  doc.circle(x + 4.4, y + 2.2, 0.65, 'F');
  doc.setFillColor(16, 185, 129);
  doc.circle(x + 6.4, y + 2.2, 0.65, 'F');

  // Module title in top bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(241, 245, 249);
  doc.text(moduleTitle, x + 9.5, y + 2.9);

  // Connected green pill on right of top bar
  doc.setFillColor(6, 78, 59);
  doc.roundedRect(x + w - 16.5, y + 1.0, 14.5, 2.4, 1.0, 1.0, 'F');
  doc.setFillColor(52, 211, 153);
  doc.circle(x + w - 14.8, y + 2.2, 0.55, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.2);
  doc.setTextColor(167, 243, 208);
  doc.text('Google OK', x + w - 13.4, y + 2.75);

  // Mini dark sidebar
  const sideW = 13.5;
  const bodyY = y + topH;
  const bodyH = h - topH;
  doc.setFillColor(15, 23, 42);
  doc.rect(x, bodyY, sideW, bodyH - 1.5, 'F');
  doc.roundedRect(x, bodyY + bodyH - 3.5, sideW, 3.5, 1.5, 1.5, 'F');
  doc.rect(x + sideW - 2, bodyY + bodyH - 3.5, 2, 3.5, 'F');

  // Sidebar nav items
  const navLabels = ['Inicio', 'Turnos', 'Reportes', 'Legajos', 'Métricas', 'Mapa'];
  navLabels.forEach((lbl, idx) => {
    const ny = bodyY + 2.2 + idx * 4.7;
    if (idx === activeNavIndex) {
      doc.setFillColor(217, 119, 6);
      doc.roundedRect(x + 1.1, ny - 0.8, sideW - 2.2, 3.6, 0.8, 0.8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'normal');
    }
    doc.setFontSize(4.5);
    doc.text(lbl, x + 2.3, ny + 1.5);
  });

  return {
    cx: x + sideW + 2.0,
    cy: bodyY + 1.8,
    cw: w - sideW - 4.0,
    ch: bodyH - 3.6,
  };
}

function drawScreenInicio(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw } = drawWindowFrame(doc, x, y, w, h, 'TallerControl Pro · Panel de Inicio', 0);

  // Green Cloud connected banner
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.setLineWidth(0.2);
  doc.roundedRect(cx, cy, cw, 5.2, 1, 1, 'FD');
  doc.setFillColor(16, 185, 129);
  doc.circle(cx + 2.5, cy + 2.6, 0.9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.setTextColor(6, 95, 70);
  doc.text('Conectado con Google · Respaldo automático activo en la nube', cx + 4.8, cy + 3.2);

  // 4 KPI Cards
  const kpiY = cy + 6.8;
  const kpiW = (cw - 4.5) / 4;
  const kpis = [
    { lbl: 'Clientes', val: '148', accent: [15, 23, 42] as [number, number, number] },
    { lbl: 'Vehículos', val: '192', accent: [29, 78, 216] as [number, number, number] },
    { lbl: 'Turnos Hoy', val: '6', accent: [217, 119, 6] as [number, number, number] },
    { lbl: 'Alertas', val: '9', accent: [220, 38, 38] as [number, number, number] },
  ];
  kpis.forEach((k, i) => {
    const kx = cx + i * (kpiW + 1.5);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(kx, kpiY, kpiW, 9.2, 1, 1, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.4);
    doc.setTextColor(100, 116, 139);
    doc.text(k.lbl, kx + 1.8, kpiY + 3.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(k.accent[0], k.accent[1], k.accent[2]);
    doc.text(k.val, kx + 1.8, kpiY + 7.8);
  });

  // Mini reminders & appointments strip
  const boxY = kpiY + 10.8;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(cx, boxY, cw, 11.4, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Recordatorios Preventivos Próximos', cx + 2, boxY + 3.3);

  const alerts = [
    { plate: 'AF 482 KM · Corolla', due: 'En 5 días', urgent: false },
    { plate: 'A190 XYZ · Honda CB500X', due: 'Vencido', urgent: true },
  ];
  alerts.forEach((a, i) => {
    const ay = boxY + 5.8 + i * 3.8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.5);
    doc.setTextColor(51, 65, 85);
    doc.text(a.plate, cx + 2, ay + 1.2);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(a.urgent ? 185 : 180, a.urgent ? 28 : 83, a.urgent ? 28 : 9);
    doc.text(a.due, cx + cw - 20, ay + 1.2);
    doc.setFillColor(5, 150, 105);
    doc.roundedRect(cx + cw - 11.5, ay - 0.8, 9.8, 2.8, 0.7, 0.7, 'F');
    doc.setFontSize(4);
    doc.setTextColor(255, 255, 255);
    doc.text('WhatsApp', cx + cw - 6.6, ay + 1.1, { align: 'center' });
  });
}

function drawScreenTurnos(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw } = drawWindowFrame(doc, x, y, w, h, 'Turnos & Google Calendar', 1);

  // Header bar with Google Calendar badge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(15, 23, 42);
  doc.text('Agenda de Turnos · Flujo Automático', cx, cy + 2.8);

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.setLineWidth(0.2);
  doc.roundedRect(cx + cw - 22, cy, 22, 4.2, 0.9, 0.9, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.3);
  doc.setTextColor(29, 78, 216);
  doc.text('Google Calendar', cx + cw - 11, cy + 2.8, { align: 'center' });

  // 3 Appointment rows showing status transitions
  const rows = [
    {
      time: '09:00',
      veh: 'AF 482 KM · Toyota Corolla',
      sub: 'Service + Frenos · M. Echeverría',
      status: 'En Taller',
      bg: [254, 243, 199] as [number, number, number],
      fg: [180, 83, 9] as [number, number, number],
      cta: false,
    },
    {
      time: '11:30',
      veh: 'A190 XYZ · Honda CB500X',
      sub: 'Inyección OBD2 · D. Santoro',
      status: 'Listo',
      bg: [209, 250, 229] as [number, number, number],
      fg: [4, 120, 87] as [number, number, number],
      cta: true,
    },
    {
      time: '15:00',
      veh: 'AD 915 TR · VW Nivus',
      sub: 'Tren Delantero · L. Fernández',
      status: 'Pendiente',
      bg: [226, 232, 240] as [number, number, number],
      fg: [51, 65, 85] as [number, number, number],
      cta: false,
    },
  ];

  rows.forEach((r, i) => {
    const ry = cy + 6.0 + i * 7.6;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(r.cta ? 16 : 226, r.cta ? 185 : 232, r.cta ? 129 : 240);
    doc.setLineWidth(r.cta ? 0.35 : 0.2);
    doc.roundedRect(cx, ry, cw, 6.6, 1, 1, 'FD');

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(cx + 1.2, ry + 1.2, 8.8, 4.2, 0.7, 0.7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.6);
    doc.setTextColor(255, 255, 255);
    doc.text(r.time, cx + 5.6, ry + 3.9, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.8);
    doc.setTextColor(15, 23, 42);
    doc.text(r.veh, cx + 11.4, ry + 2.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.1);
    doc.setTextColor(100, 116, 139);
    doc.text(r.sub, cx + 11.4, ry + 5.4);

    if (r.cta) {
      doc.setFillColor(217, 119, 6);
      doc.roundedRect(cx + cw - 20.5, ry + 1.4, 19.3, 3.8, 0.8, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.2);
      doc.setTextColor(255, 255, 255);
      doc.text('Generar Reporte >', cx + cw - 10.85, ry + 3.85, { align: 'center' });
    } else {
      doc.setFillColor(r.bg[0], r.bg[1], r.bg[2]);
      doc.roundedRect(cx + cw - 14.5, ry + 1.5, 13.3, 3.6, 0.8, 0.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(4.2);
      doc.setTextColor(r.fg[0], r.fg[1], r.fg[2]);
      doc.text(r.status, cx + cw - 7.85, ry + 3.85, { align: 'center' });
    }
  });
}

function drawScreenReportes(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw, ch } = drawWindowFrame(doc, x, y, w, h, 'Reportes Digitales · OT-0124', 2);

  // Mini A4 paper preview on left
  const sheetW = cw * 0.63;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(cx, cy, sheetW, ch, 1, 1, 'FD');

  // Mini dark A4 header
  doc.setFillColor(15, 23, 42);
  doc.rect(cx, cy, sheetW, 6.2, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(cx, cy + 6.2, sheetW, 0.7, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.setTextColor(255, 255, 255);
  doc.text('ORDEN OT-0124', cx + 2, cy + 3.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4);
  doc.setTextColor(203, 213, 225);
  doc.text('Toyota Corolla · AF 482 KM', cx + 2, cy + 5.2);

  // Checklist rows
  const checks = [
    { lbl: 'Aceite 0W-20 + Filtros', st: 'REEMP.', c: [29, 78, 216] as [number, number, number] },
    { lbl: 'Pastillas Freno Del.', st: 'OK (8mm)', c: [5, 150, 105] as [number, number, number] },
    { lbl: 'Batería / Alternador', st: 'OK 14.2V', c: [5, 150, 105] as [number, number, number] },
  ];
  checks.forEach((ck, i) => {
    const ry = cy + 9.4 + i * 3.9;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.2);
    doc.setTextColor(51, 65, 85);
    doc.text(ck.lbl, cx + 2, ry);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(ck.c[0], ck.c[1], ck.c[2]);
    doc.text(ck.st, cx + sheetW - 2, ry, { align: 'right' });
  });

  // Total + signature line
  doc.setFillColor(241, 245, 249);
  doc.rect(cx + 1.5, cy + 20.5, sheetW - 3, 4.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL:', cx + 2.5, cy + 23.2);
  doc.setTextColor(180, 83, 9);
  doc.text('$ 198.500', cx + sheetW - 2.5, cy + 23.2, { align: 'right' });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);
  doc.line(cx + sheetW - 18, cy + 27.2, cx + sheetW - 2.5, cy + 27.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(3.6);
  doc.setTextColor(100, 116, 139);
  doc.text('Firma Técnica Digital', cx + sheetW - 10.2, cy + 28.4, { align: 'center' });

  // Right Action Column (PDF + WhatsApp + Auto Delivered)
  const rx = cx + sheetW + 2.2;
  const rw = cw - sheetW - 2.2;

  doc.setFillColor(5, 150, 105);
  doc.roundedRect(rx, cy + 1, rw, 6.2, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.6);
  doc.setTextColor(255, 255, 255);
  doc.text('Drive + WhatsApp', rx + rw / 2, cy + 4.7, { align: 'center' });

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(rx, cy + 8.6, rw, 5.4, 1, 1, 'F');
  doc.text('Descargar PDF A4', rx + rw / 2, cy + 11.9, { align: 'center' });

  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(251, 191, 36);
  doc.roundedRect(rx, cy + 15.6, rw, 12.5, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.3);
  doc.setTextColor(146, 64, 14);
  doc.text('Beneficio Clave', rx + 1.8, cy + 18.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4);
  doc.setTextColor(120, 53, 15);
  const noteLines = doc.splitTextToSize(
    'Al enviar el PDF el turno pasa solo a Entregado y actualiza los km.',
    rw - 3.2
  );
  doc.text(noteLines, rx + 1.8, cy + 21.6);
}

function drawScreenLegajos(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw } = drawWindowFrame(doc, x, y, w, h, 'Legajo Técnico de Vehículos', 3);

  // Vehicle Banner Card
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(cx, cy, cw, 9.6, 1, 1, 'FD');

  // Plate badge
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(cx + 1.6, cy + 1.6, 17, 6.4, 0.9, 0.9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(255, 255, 255);
  doc.text('AF 482 KM', cx + 10.1, cy + 5.6, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(15, 23, 42);
  doc.text('Toyota Corolla 2.0 XEI (2022)', cx + 20.5, cy + 4.1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.3);
  doc.setTextColor(71, 85, 105);
  doc.text('Titular: Martín Echeverría · 49.400 km', cx + 20.5, cy + 7.2);

  doc.setFillColor(217, 119, 6);
  doc.roundedRect(cx + cw - 15.5, cy + 2.3, 14, 5.0, 0.8, 0.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.1);
  doc.setTextColor(255, 255, 255);
  doc.text('Legajo PDF', cx + cw - 8.5, cy + 5.4, { align: 'center' });

  // History Timeline Rows
  const history = [
    { ot: 'OT-0124', date: '18/11/26', task: 'Service 50.000 km + Frenos', km: '49.400 km', amt: '$ 198.500' },
    { ot: 'OT-0089', date: '10/05/26', task: 'Alineación y Tren Delantero', km: '40.120 km', amt: '$ 92.000' },
    { ot: 'OT-0041', date: '04/11/25', task: 'Service 30.000 km + Escaneo', km: '30.050 km', amt: '$ 145.000' },
  ];

  history.forEach((hRow, i) => {
    const ry = cy + 11.2 + i * 5.8;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(cx, ry, cw, 5.0, 0.8, 0.8, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.5);
    doc.setTextColor(180, 83, 9);
    doc.text(hRow.ot, cx + 1.8, ry + 3.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.3);
    doc.setTextColor(15, 23, 42);
    doc.text(hRow.task, cx + 13.5, ry + 3.2);

    doc.setTextColor(100, 116, 139);
    doc.text(hRow.km, cx + cw - 15.5, ry + 3.2, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(hRow.amt, cx + cw - 1.8, ry + 3.2, { align: 'right' });
  });
}

function drawScreenMetricas(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw, ch } = drawWindowFrame(doc, x, y, w, h, 'Métricas Interactivas · Vista Cruzada', 4);

  // Top filter bar with "Ver Todo" button
  doc.setFillColor(254, 243, 199);
  doc.setDrawColor(251, 191, 36);
  doc.setLineWidth(0.2);
  doc.roundedRect(cx, cy, cw - 13.5, 4.4, 0.8, 0.8, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.3);
  doc.setTextColor(146, 64, 14);
  doc.text('Filtro activo: Marca Toyota  ·  Gráficos sincronizados', cx + 1.8, cy + 2.9);

  doc.setFillColor(15, 23, 42);
  doc.roundedRect(cx + cw - 12.2, cy, 12.2, 4.4, 0.8, 0.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text('Ver Todo', cx + cw - 6.1, cy + 2.9, { align: 'center' });

  // Two interactive chart panels side by side
  const panelY = cy + 5.8;
  const panelH = ch - 5.8;
  const panelW = (cw - 2.2) / 2;

  // Left Chart: Parque de Vehículos por Marca
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(cx, panelY, panelW, panelH, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Parque por Marca', cx + 2, panelY + 3.2);

  const brands = [
    { name: 'Toyota', pct: 0.92, count: '44', selected: true },
    { name: 'VW', pct: 0.76, count: '36', selected: false },
    { name: 'Honda', pct: 0.62, count: '29', selected: false },
    { name: 'Ford', pct: 0.48, count: '23', selected: false },
  ];
  brands.forEach((b, i) => {
    const by = panelY + 5.8 + i * 4.2;
    doc.setFont('helvetica', b.selected ? 'bold' : 'normal');
    doc.setFontSize(4.1);
    doc.setTextColor(b.selected ? 180 : 51, b.selected ? 83 : 65, b.selected ? 9 : 85);
    doc.text(b.name, cx + 2, by + 1.6);

    const barX = cx + 11.5;
    const maxBarW = panelW - 18.5;
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(barX, by, maxBarW, 2.3, 0.5, 0.5, 'F');
    doc.setFillColor(b.selected ? 217 : 100, b.selected ? 119 : 116, b.selected ? 6 : 139);
    doc.roundedRect(barX, by, maxBarW * b.pct, 2.3, 0.5, 0.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(b.count, cx + panelW - 1.8, by + 1.7, { align: 'right' });
  });

  // Right Chart: Trabajos Realizados por Rubro (vertical bars)
  const rx = cx + panelW + 2.2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(rx, panelY, panelW, panelH, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Trabajos por Rubro', rx + 2, panelY + 3.2);

  const rubros = [
    { lbl: 'Serv.', h: 12.5, hi: true },
    { lbl: 'Fren.', h: 9.8, hi: false },
    { lbl: 'Mec.', h: 8.2, hi: false },
    { lbl: 'Iny.', h: 6.8, hi: false },
    { lbl: 'Susp.', h: 5.4, hi: false },
  ];
  const baseLineY = panelY + panelH - 4.0;
  doc.setDrawColor(226, 232, 240);
  doc.line(rx + 2.2, baseLineY, rx + panelW - 2.2, baseLineY);

  const barSpacing = (panelW - 6) / rubros.length;
  rubros.forEach((rb, i) => {
    const bx = rx + 3.4 + i * barSpacing;
    doc.setFillColor(rb.hi ? 217 : 37, rb.hi ? 119 : 99, rb.hi ? 6 : 235);
    doc.roundedRect(bx, baseLineY - rb.h, barSpacing - 2.0, rb.h, 0.5, 0.5, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(3.7);
    doc.setTextColor(71, 85, 105);
    doc.text(rb.lbl, bx + (barSpacing - 2.0) / 2, baseLineY + 2.6, { align: 'center' });
  });
}

function drawScreenMapa(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const { cx, cy, cw, ch } = drawWindowFrame(doc, x, y, w, h, 'Mapa Geográfico · Taller y Clientes', 5);

  const mapW = cw * 0.67;
  // Map base terrain
  doc.setFillColor(238, 242, 246);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(cx, cy, mapW, ch, 1, 1, 'FD');

  // Stylized park green zones
  doc.setFillColor(209, 250, 229);
  doc.roundedRect(cx + 3, cy + 3, 12, 8, 1.5, 1.5, 'F');
  doc.roundedRect(cx + mapW - 14, cy + ch - 10, 11, 7, 1.5, 1.5, 'F');

  // Stylized river/water band
  doc.setFillColor(191, 219, 254);
  doc.rect(cx + mapW - 5.5, cy + 0.5, 5, ch - 1, 'F');

  // Street grid lines
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.8);
  doc.line(cx + 1, cy + 9, cx + mapW - 1, cy + 13);
  doc.line(cx + 1, cy + 20, cx + mapW - 1, cy + 18);
  doc.line(cx + 14, cy + 1, cx + 18, cy + ch - 1);
  doc.line(cx + 31, cy + 1, cx + 27, cy + ch - 1);

  doc.setDrawColor(253, 230, 138);
  doc.setLineWidth(1.0);
  doc.line(cx + 2, cy + ch - 4, cx + mapW - 7, cy + 4);

  // Amber client pins
  const clientPins: [number, number, string][] = [
    [cx + 8, cy + 8, 'M'],
    [cx + 15, cy + 22, 'L'],
    [cx + 34, cy + 7, 'D'],
    [cx + 37, cy + 21, 'C'],
    [cx + 11, cy + 16, 'S'],
    [cx + 30, cy + 24, 'P'],
  ];
  clientPins.forEach(([px, py, initial]) => {
    doc.setFillColor(217, 119, 6);
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.45);
    doc.circle(px, py, 2.0, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(3.6);
    doc.setTextColor(255, 255, 255);
    doc.text(initial, px, py + 1.15, { align: 'center' });
  });

  // Prominent BLUE Workshop Pin in the center
  const wx = cx + mapW * 0.48;
  const wy = cy + ch * 0.48;
  // Soft blue halo
  doc.setFillColor(191, 219, 254);
  doc.circle(wx, wy, 4.6, 'F');
  // Pointer triangle
  doc.setFillColor(29, 78, 216);
  doc.triangle(wx - 1.6, wy + 2.5, wx + 1.6, wy + 2.5, wx, wy + 5.2, 'F');
  // Main blue circle with white ring
  doc.setFillColor(29, 78, 216);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  doc.circle(wx, wy, 3.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.2);
  doc.setTextColor(255, 255, 255);
  doc.text('T', wx, wy + 1.4, { align: 'center' });

  // Legend overlay pill in bottom-left of map
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.roundedRect(cx + 1.5, cy + ch - 5.2, 26, 3.8, 0.8, 0.8, 'FD');
  doc.setFillColor(29, 78, 216);
  doc.circle(cx + 3.5, cy + ch - 3.3, 0.9, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(3.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Taller', cx + 5.2, cy + ch - 2.7);
  doc.setFillColor(217, 119, 6);
  doc.circle(cx + 14.5, cy + ch - 3.3, 0.9, 'F');
  doc.text('Clientes', cx + 16.2, cy + ch - 2.7);

  // Right sidebar inside map screen
  const sx = cx + mapW + 2.0;
  const sw = cw - mapW - 2.0;

  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(147, 197, 253);
  doc.roundedRect(sx, cy, sw, 9.2, 1, 1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.2);
  doc.setTextColor(29, 78, 216);
  doc.text('MI TALLER', sx + 1.8, cy + 3.0);
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(4.4);
  doc.text('Logo + Centro', sx + 1.8, cy + 5.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(3.7);
  doc.setTextColor(71, 85, 105);
  doc.text('Centrado auto.', sx + 1.8, cy + 8.0);

  const sideClients = ['M. Echeverría', 'L. Fernández', 'D. Santoro'];
  sideClients.forEach((cName, i) => {
    const sy = cy + 10.6 + i * 5.6;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(sx, sy, sw, 4.7, 0.7, 0.7, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.1);
    doc.setTextColor(15, 23, 42);
    doc.text(cName, sx + 1.6, sy + 3.0);
  });
}

/**
 * Generates a high-impact 1-Page A4 Marketing Brochure PDF for promoting TallerControl Pro
 * to prospective workshops: highlights Por Qué, Para Qué y Cómo + 6 sharp screen captures
 * (4 core app views + 1 Metrics + 1 Map) with concise captions.
 */
export function buildOnePageBrochurePdf(settings?: WorkshopSettings): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm

  // ==================== 1. HERO HEADER (0 - 44mm) ====================
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 43.5, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(0, 43.5, pageWidth, 2.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(245, 158, 11);
  doc.text('ZETA SISTEMAS DE GESTIÓN  ·  SOFTWARE PARA TALLERES DE AUTOS Y MOTOS', 14, 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.setTextColor(255, 255, 255);
  doc.text('TallerControl Pro', 14, 24.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text(
    'Control Técnico, Turnos, Legajos, Métricas y mucho más en un solo lugar.',
    14,
    33.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(148, 163, 184);
  doc.text('Funciona en celular, tablet y PC · Sin instalaciones · Con tu marca y tus rubros', 14, 39.5);

  // Right hero quick-highlights box
  doc.setFillColor(30, 41, 59);
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(0.35);
  doc.roundedRect(148, 9.5, 48, 28, 2, 2, 'FD');

  const badges = [
    '100% Web · Móvil y PC',
    'Respaldo Google Cloud',
    'Reportes PDF + WhatsApp',
    'Agenda Google Calendar',
  ];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  badges.forEach((b, i) => {
    const by = 15.2 + i * 5.8;
    doc.setFillColor(245, 158, 11);
    doc.circle(152.2, by - 0.8, 0.9, 'F');
    doc.setTextColor(248, 250, 252);
    doc.text(b, 154.8, by);
  });

  // ==================== 2. POR QUÉ · PARA QUÉ · CÓMO (49.5 - 86mm) ====================
  const pillarsY = 49.5;
  const pillarW = 58.6;
  const pillarH = 35.5;
  const pillars = [
    {
      tag: '¿POR QUÉ?',
      title: 'Dejá atrás el papel y los cuadernos',
      body: 'Evitá historiales perdidos, turnos superpuestos y presupuestos olvidados. Toda la información del taller ordenada y respaldada.',
      color: [217, 119, 6] as [number, number, number],
    },
    {
      tag: '¿PARA QUÉ?',
      title: 'Más confianza y clientes que vuelven',
      body: 'Entregá reportes PDF profesionales por WhatsApp, enviá avisos de próximo service y tomá decisiones con caja y métricas reales.',
      color: [29, 78, 216] as [number, number, number],
    },
    {
      tag: '¿CÓMO?',
      title: 'Simple, en la nube y a tu medida',
      body: 'Ingresás por enlace web con tu PIN desde celular o PC. Se adapta a tus rubros y respalda cada cambio automático en Google.',
      color: [5, 150, 105] as [number, number, number],
    },
  ];

  pillars.forEach((p, idx) => {
    const px = 14 + idx * (pillarW + 3.1);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(px, pillarsY, pillarW, pillarH, 1.8, 1.8, 'FD');

    // Colored top bar
    doc.setFillColor(p.color[0], p.color[1], p.color[2]);
    doc.roundedRect(px, pillarsY, pillarW, 2.4, 1.2, 1.2, 'F');
    doc.rect(px, pillarsY + 1.2, pillarW, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(p.color[0], p.color[1], p.color[2]);
    doc.text(p.tag, px + 3.5, pillarsY + 7.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(p.title, pillarW - 7);
    doc.text(titleLines, px + 3.5, pillarsY + 12.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(51, 65, 85);
    const bodyLines = doc.splitTextToSize(p.body, pillarW - 7);
    doc.text(bodyLines, px + 3.5, pillarsY + 12.6 + titleLines.length * 3.8 + 1.5);
  });

  // ==================== 3. 6-SCREEN VISUAL GALLERY (90.5 - 252mm) ====================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(15, 23, 42);
  doc.text('ASÍ SE VE LA APP EN ACCIÓN', 14, 91.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('4 pantallas operativas · Métricas dinámicas · Mapa geográfico', pageWidth - 14, 91.5, {
    align: 'right',
  });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, 93.2, pageWidth - 14, 93.2);

  const gridStartY = 96.5;
  const colW = 88.5;
  const colGap = 5.0;
  const screenH = 39.0;
  const captionH = 10.2;
  const rowStride = screenH + captionH + 3.5;

  const screens: {
    title: string;
    caption: string;
    badge: string;
    render: (x: number, y: number, w: number, h: number) => void;
  }[] = [
    {
      badge: 'APP · 01',
      title: 'Panel de Inicio y Nube',
      caption: 'Estado de respaldo Google en verde, indicadores del día y alertas de service.',
      render: (x, y, w, h) => drawScreenInicio(doc, x, y, w, h),
    },
    {
      badge: 'APP · 02',
      title: 'Turnos & Google Calendar',
      caption: 'Agenda por estado; al pasar a Listo genera el reporte con datos precargados.',
      render: (x, y, w, h) => drawScreenTurnos(doc, x, y, w, h),
    },
    {
      badge: 'APP · 03',
      title: 'Reportes PDF + WhatsApp',
      caption: 'Órdenes OT correlativas con checklist, firma digital y envío en un clic.',
      render: (x, y, w, h) => drawScreenReportes(doc, x, y, w, h),
    },
    {
      badge: 'APP · 04',
      title: 'Legajo de Vehículos',
      caption: 'Historial técnico por patente, descarga de legajo PDF y cambio de titular.',
      render: (x, y, w, h) => drawScreenLegajos(doc, x, y, w, h),
    },
    {
      badge: 'MÉTRICAS',
      title: 'Métricas Interactivas',
      caption: 'Gráficos cruzados por marca y rubro trabajado para detectar tus servicios clave.',
      render: (x, y, w, h) => drawScreenMetricas(doc, x, y, w, h),
    },
    {
      badge: 'MAPA',
      title: 'Mapa de Taller y Clientes',
      caption: 'Tu taller centrado con logo en azul y todos tus clientes ubicados automáticamente.',
      render: (x, y, w, h) => drawScreenMapa(doc, x, y, w, h),
    },
  ];

  screens.forEach((sc, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = 14 + col * (colW + colGap);
    const sy = gridStartY + row * rowStride;

    sc.render(sx, sy, colW, screenH);

    // Concise caption strip right below each screenshot
    const capY = sy + screenH + 3.8;
    const isHighlight = sc.badge === 'MÉTRICAS' || sc.badge === 'MAPA';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(isHighlight ? 29 : 180, isHighlight ? 78 : 83, isHighlight ? 216 : 9);
    doc.text(sc.badge, sx, capY);
    const badgeWidth = doc.getTextWidth(sc.badge);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(7.6);
    doc.text(` · ${sc.title}`, sx + badgeWidth + 0.8, capY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(71, 85, 105);
    const capLines = doc.splitTextToSize(sc.caption, colW);
    doc.text(capLines, sx, capY + 3.4);
  });

  // ==================== 4. BOTTOM CTA & CONTACT BAR (257 - 282mm) ====================
  const ctaY = 257.5;
  const ctaH = 24.5;
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(14, ctaY, pageWidth - 28, ctaH, 2.2, 2.2, 'F');
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(14, ctaY, 3.2, ctaH, 1.2, 1.2, 'F');
  doc.rect(15.6, ctaY, 1.6, ctaH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('¿Querés probar TallerControl Pro en tu taller?', 21, ctaY + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  const ctaSub = doc.splitTextToSize(
    'Activación llave en mano con tu logo, tus rubros y carga masiva de clientes y proveedores. Pedí una demostración en vivo sin cargo.',
    108
  );
  doc.text(ctaSub, 21, ctaY + 13.8);

  // Right contact badge
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(134, ctaY + 3.5, 58, 17.5, 1.8, 1.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text('Zeta Sistemas de Gestión', 163, ctaY + 9.8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.text('zetasistemasdegestion@gmail.com', 163, ctaY + 14.6, { align: 'center' });
  const contactPhone = settings?.phone?.trim();
  doc.setFontSize(6.6);
  doc.setTextColor(254, 243, 199);
  doc.text(
    contactPhone ? 'Implementación y soporte personalizado' : 'Solicitá tu acceso de prueba hoy',
    163,
    ctaY + 18.6,
    { align: 'center' }
  );

  // ==================== 5. MANDATORY FOOTER ====================
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(14, pageHeight - 11.5, pageWidth - 14, pageHeight - 11.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(ZETA_FOOTER_TEXT, 14, pageHeight - 7);
  doc.text('Brochure Comercial · 1 Página A4', pageWidth - 14, pageHeight - 7, { align: 'right' });

  return doc;
}
