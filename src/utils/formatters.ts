import * as XLSX from 'xlsx';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('es-AR').format(Number.isFinite(n) ? n : 0);
}

export function formatDateES(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

export function getDaysDifference(targetIsoDate: string): number {
  if (!targetIsoDate) return 9999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${targetIsoDate}T00:00:00`);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function normalizePhoneForWhatsApp(phone: string): string {
  return (phone || '').replace(/[^\d]/g, '');
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = normalizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function formatLinkForWhatsAppSignature(
  raw: string,
  platform: 'instagram' | 'facebook' | 'web'
): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const withoutProto = trimmed.replace(/^https?:\/\//i, '');
  if (platform === 'instagram') {
    if (withoutProto.startsWith('@')) {
      return `instagram.com/${withoutProto.slice(1)}`;
    }
    if (!withoutProto.includes('.')) {
      return `instagram.com/${withoutProto}`;
    }
    return withoutProto;
  }
  if (platform === 'facebook') {
    if (withoutProto.startsWith('@')) {
      return `facebook.com/${withoutProto.slice(1)}`;
    }
    if (!withoutProto.includes('.')) {
      return `facebook.com/${withoutProto}`;
    }
    return withoutProto;
  }
  return withoutProto;
}

export function buildWorkshopWhatsAppFooter(settings: {
  workshopName?: string;
  address?: string;
  locality?: string;
  phone?: string;
  email?: string;
  instagramUrl?: string;
  facebookUrl?: string;
  websiteUrl?: string;
}): string {
  const lines: string[] = [];
  if (settings.workshopName?.trim()) {
    lines.push(`*${settings.workshopName.trim()}*`);
  }
  const fullAddress = [settings.address?.trim(), settings.locality?.trim()]
    .filter(Boolean)
    .join(', ');
  if (fullAddress) {
    lines.push(`Dirección: ${fullAddress}`);
  }
  if (settings.phone?.trim()) {
    lines.push(`Tel: ${settings.phone.trim()}`);
  }
  if (settings.email?.trim()) {
    lines.push(`Email: ${settings.email.trim()}`);
  }
  if (settings.instagramUrl?.trim()) {
    lines.push(`Instagram: ${formatLinkForWhatsAppSignature(settings.instagramUrl, 'instagram')}`);
  }
  if (settings.facebookUrl?.trim()) {
    lines.push(`Facebook: ${formatLinkForWhatsAppSignature(settings.facebookUrl, 'facebook')}`);
  }
  if (settings.websiteUrl?.trim()) {
    lines.push(`Web: ${formatLinkForWhatsAppSignature(settings.websiteUrl, 'web')}`);
  }
  return lines.join('\n');
}

/**
 * Safely opens an external link (WhatsApp / Drive) without calling window.open,
 * respecting iframe restrictions cleanly.
 */
export function openExternalLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function exportRowsToExcel(
  rows: Record<string, string | number>[],
  sheetName: string,
  fileName: string
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getTwoDigitYear(isoDate?: string): string {
  if (isoDate && /^\d{4}/.test(isoDate.trim())) {
    return isoDate.trim().slice(2, 4);
  }
  return String(new Date().getFullYear()).slice(-2);
}

export function formatCorrelativeCode(
  prefix: string,
  seqNumber: number,
  isoDate?: string
): string {
  const yy = getTwoDigitYear(isoDate);
  const safeNum = Math.max(1, Math.floor(Number.isFinite(seqNumber) ? seqNumber : 1));
  return `${prefix}-${yy}-${String(safeNum).padStart(4, '0')}`;
}

export function extractCorrelativeNumber(code: string): number {
  const m = (code || '').trim().match(/(\d+)$/);
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function ensureYearInCorrelativeCode(
  code: string,
  prefix: string,
  isoDate?: string
): string {
  const trimmed = (code || '').trim();
  if (/^[A-Z]+-\d{2}-\d{3,}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  const seq = extractCorrelativeNumber(trimmed);
  if (seq > 0) {
    return formatCorrelativeCode(prefix, seq, isoDate);
  }
  return formatCorrelativeCode(prefix, 1, isoDate);
}

export function getMaxCorrelativeNumber(existingNumbers: string[], floor = 0): number {
  let maxNum = Number.isFinite(floor) && floor > 0 ? Math.floor(floor) : 0;
  for (const code of existingNumbers) {
    const n = extractCorrelativeNumber(code);
    if (n > maxNum) maxNum = n;
  }
  return maxNum;
}

export function nextCorrelativeNumber(
  prefix: string,
  existingNumbers: string[],
  minLastNumber = 0,
  seriesStartNumber = 1,
  isoDate?: string
): string {
  const startFloor =
    Number.isFinite(seriesStartNumber) && seriesStartNumber > 1
      ? Math.floor(seriesStartNumber) - 1
      : 0;
  const effectiveFloor = Math.max(
    Number.isFinite(minLastNumber) && minLastNumber > 0 ? Math.floor(minLastNumber) : 0,
    startFloor
  );
  const maxNum = getMaxCorrelativeNumber(existingNumbers, effectiveFloor);
  return formatCorrelativeCode(prefix, maxNum + 1, isoDate);
}

export function getFourDigitYear(isoDate?: string): string {
  if (isoDate && /^\d{4}/.test(isoDate.trim())) {
    return isoDate.trim().slice(0, 4);
  }
  return String(new Date().getFullYear());
}

/**
 * Formats an Admission code strictly as ADM-001-AAAA (3-digit sequence + 4-digit year).
 */
export function formatAdmissionCode(seqNumber: number, isoDate?: string): string {
  const yyyy = getFourDigitYear(isoDate);
  const safeNum = Math.max(1, Math.floor(Number.isFinite(seqNumber) ? seqNumber : 1));
  return `ADM-${String(safeNum).padStart(3, '0')}-${yyyy}`;
}

export function extractAdmissionNumber(code: string): number {
  const trimmed = (code || '').trim();
  const match = trimmed.match(/^ADM-(\d+)-\d{4}$/i) || trimmed.match(/^ADM-(\d+)/i);
  if (!match) return 0;
  const n = parseInt(match[1], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function getMaxAdmissionNumber(existingCodes: string[], floor = 0): number {
  let maxNum = Number.isFinite(floor) && floor > 0 ? Math.floor(floor) : 0;
  for (const code of existingCodes) {
    const n = extractAdmissionNumber(code);
    if (n > maxNum) maxNum = n;
  }
  return maxNum;
}

export function nextAdmissionCode(
  existingCodes: string[],
  minLastNumber = 0,
  isoDate?: string
): string {
  const maxNum = getMaxAdmissionNumber(existingCodes, minLastNumber);
  return formatAdmissionCode(maxNum + 1, isoDate);
}

