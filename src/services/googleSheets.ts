import { AppDatabase, normalizeRubrosWithDefaults, VehicleAdmission } from '../types';
import { getAccessToken } from './googleAuth';
import { getMaxAdmissionNumber, getMaxCorrelativeNumber } from '../utils/formatters';

const SHEET_TABS = [
  'Clientes',
  'Vehiculos',
  'Turnos',
  'Reportes',
  'Presupuestos',
  'Caja',
  'Proveedores',
  'Configuracion',
  'Admisiones',
] as const;

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}

async function fetchSheetsApi(url: string, options: RequestInit = {}) {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Debes conectar tu cuenta de Google para sincronizar con Google Sheets.');
  }
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error de Google Sheets (${res.status}): ${errText.slice(0, 220)}`);
  }
  return res.json();
}

export async function createWorkshopSpreadsheet(workshopName: string): Promise<string> {
  const payload = {
    properties: {
      title: `TallerControl Pro — ${workshopName || 'Base de Datos'}`,
    },
    sheets: SHEET_TABS.map((title) => ({ properties: { title } })),
  };
  const created = await fetchSheetsApi('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return created.spreadsheetId as string;
}

async function ensureRequiredTabs(spreadsheetId: string): Promise<void> {
  const meta = await fetchSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`
  );
  const existingTitles = new Set<string>(
    (meta.sheets || []).map((s: { properties?: { title?: string } }) => s.properties?.title || '')
  );
  const missingTabs = SHEET_TABS.filter((tab) => !existingTitles.has(tab));
  if (missingTabs.length > 0) {
    await fetchSheetsApi(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
  }
}

function serializeCollection<T extends { id: string }>(
  headers: string[],
  items: T[],
  rowMapper: (item: T) => (string | number)[]
): (string | number)[][] {
  return [
    [...headers, 'JSON_DATA'],
    ...items.map((item) => [...rowMapper(item), JSON.stringify(item)]),
  ];
}

function sanitizeAdmissionForSheetCell(adm: VehicleAdmission): VehicleAdmission {
  const fullJson = JSON.stringify(adm);
  if (fullJson.length < 44000) return adm;
  // Strip inline base64 dataUrl from photos if total JSON exceeds 44k chars (Google Sheets 50k cell limit)
  return {
    ...adm,
    photos: (adm.photos || []).map((p) => ({
      ...p,
      dataUrl: p.driveFileId ? '' : p.dataUrl.length < 3500 ? p.dataUrl : '',
    })),
  };
}

export async function saveAllToGoogleSheets(rawSheetId: string, db: AppDatabase): Promise<void> {
  const spreadsheetId = extractSpreadsheetId(rawSheetId);
  if (!spreadsheetId) {
    throw new Error('Configurá el ID o enlace de Google Sheets en Ajustes antes de respaldar.');
  }
  await ensureRequiredTabs(spreadsheetId);

  const admissionsList = (db.admissions || []).map(sanitizeAdmissionForSheetCell);

  const dataRanges = [
    {
      range: 'Clientes!A1',
      values: serializeCollection(
        ['ID', 'Nombre', 'Teléfono', 'Dirección', 'Localidad', 'Notas', 'Lat', 'Lng'],
        db.clients,
        (c) => [c.id, c.name, c.phone, c.address, c.locality, c.notes, c.lat ?? '', c.lng ?? '']
      ),
    },
    {
      range: 'Vehiculos!A1',
      values: serializeCollection(
        ['ID', 'ClienteID', 'Patente', 'Tipo', 'Marca', 'Modelo', 'Año', 'Km', 'ProxServiceFecha', 'ProxServiceKm'],
        db.vehicles,
        (v) => [v.id, v.clientId, v.plate, v.type, v.brand, v.model, v.year, v.currentKm, v.nextServiceDate, v.nextServiceKm]
      ),
    },
    {
      range: 'Turnos!A1',
      values: serializeCollection(
        ['ID', 'Fecha', 'Hora', 'ClienteID', 'VehiculoID', 'Rubros', 'Estado', 'Notas', 'GoogleEventID'],
        db.appointments,
        (a) => [a.id, a.date, a.time, a.clientId, a.vehicleId, a.rubros.join(', '), a.status, a.notes, a.googleEventId || '']
      ),
    },
    {
      range: 'Reportes!A1',
      values: serializeCollection(
        ['ID', 'Numero', 'Fecha', 'ClienteID', 'VehiculoID', 'Km', 'Rubros', 'Total', 'Tecnico', 'DriveLink'],
        db.reports,
        (r) => [r.id, r.number, r.date, r.clientId, r.vehicleId, r.currentKm, r.rubros.join(', '), r.totalCost, db.settings.technicianName?.trim() || r.technicianName, r.driveWebViewLink || '']
      ),
    },
    {
      range: 'Presupuestos!A1',
      values: serializeCollection(
        ['ID', 'Numero', 'Fecha', 'Validez', 'ClienteID', 'VehiculoID', 'Rubro', 'Total', 'Estado'],
        db.budgets,
        (b) => [b.id, b.number, b.date, b.validUntil, b.clientId, b.vehicleId, b.rubroId, b.total, b.status]
      ),
    },
    {
      range: 'Caja!A1',
      values: serializeCollection(
        ['ID', 'Fecha', 'Tipo', 'Categoria', 'Rubro', 'MedioPago', 'Descripcion', 'Monto'],
        db.finances,
        (f) => [f.id, f.date, f.type, f.category, f.rubroId, f.paymentMethod, f.description, f.amount]
      ),
    },
    {
      range: 'Proveedores!A1',
      values: serializeCollection(
        ['ID', 'Nombre', 'Rubro', 'Contacto', 'Telefono', 'Email', 'Direccion', 'Localidad'],
        db.suppliers,
        (s) => [s.id, s.name, s.rubroId, s.contactName, s.phone, s.email, s.address, s.locality]
      ),
    },
    {
      range: 'Configuracion!A1',
      values: [
        ['Clave', 'Valor'],
        ['workshopName', db.settings.workshopName],
        ['vehicleMode', db.settings.vehicleMode],
        ['technicianName', db.settings.technicianName],
        ['technicianRole', db.settings.technicianRole],
        [
          'lastWorkOrderNumber',
          getMaxCorrelativeNumber(
            db.reports.map((r) => r.number),
            db.settings.lastWorkOrderNumber || 0
          ),
        ],
        [
          'lastAdmissionNumber',
          getMaxAdmissionNumber(
            (db.admissions || []).map((a) => a.code),
            db.settings.lastAdmissionNumber || 0
          ),
        ],
        ['updatedAt', new Date().toISOString()],
        // Strip huge inline images only if they exceed 45,000 chars (Google Sheets cell limit is 50k chars)
        [
          'SETTINGS_JSON',
          JSON.stringify({
            ...db.settings,
            lastWorkOrderNumber: getMaxCorrelativeNumber(
              db.reports.map((r) => r.number),
              db.settings.lastWorkOrderNumber || 0
            ),
            lastAdmissionNumber: getMaxAdmissionNumber(
              (db.admissions || []).map((a) => a.code),
              db.settings.lastAdmissionNumber || 0
            ),
            logoDataUrl: db.settings.logoDataUrl.length < 44000 ? db.settings.logoDataUrl : '',
            signatureDataUrl: db.settings.signatureDataUrl.length < 44000 ? db.settings.signatureDataUrl : '',
          }),
        ],
      ],
    },
    {
      range: 'Admisiones!A1',
      values: serializeCollection(
        ['ID', 'Codigo', 'Fecha', 'ClienteID', 'VehiculoID', 'Km', 'Descripcion', 'Fotos', 'DrivePDF'],
        admissionsList,
        (a) => [
          a.id,
          a.code,
          a.date,
          a.clientId,
          a.vehicleId,
          a.currentKm,
          a.description,
          (a.photos || []).length,
          a.drivePdfWebViewLink || '',
        ]
      ),
    },
  ];

  // Clear existing ranges first so deleted rows don't linger
  await fetchSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: SHEET_TABS.map((t) => `${t}!A1:Z5000`),
      }),
    }
  );

  await fetchSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: dataRanges,
      }),
    }
  );
}

function parseJsonColumn<T>(rows: string[][] | undefined): T[] {
  if (!rows || rows.length < 2) return [];
  const headers = rows[0];
  const jsonIdx = headers.indexOf('JSON_DATA');
  if (jsonIdx === -1) return [];
  const parsed: T[] = [];
  for (let i = 1; i < rows.length; i++) {
    const raw = rows[i]?.[jsonIdx];
    if (!raw) continue;
    try {
      parsed.push(JSON.parse(raw) as T);
    } catch {
      // ignore malformed row
    }
  }
  return parsed;
}

export async function loadAllFromGoogleSheets(
  rawSheetId: string,
  currentDb: AppDatabase
): Promise<AppDatabase> {
  const spreadsheetId = extractSpreadsheetId(rawSheetId);
  if (!spreadsheetId) {
    throw new Error('Configurá el ID o enlace de Google Sheets en Ajustes antes de cargar.');
  }
  await ensureRequiredTabs(spreadsheetId);

  const query = SHEET_TABS.map((t) => `ranges=${encodeURIComponent(`${t}!A1:Z5000`)}`).join('&');
  const data = await fetchSheetsApi(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`
  );

  const ranges: { values?: string[][] }[] = data.valueRanges || [];
  const clients = parseJsonColumn<AppDatabase['clients'][number]>(ranges[0]?.values);
  const vehicles = parseJsonColumn<AppDatabase['vehicles'][number]>(ranges[1]?.values);
  const appointments = parseJsonColumn<AppDatabase['appointments'][number]>(ranges[2]?.values);
  const reports = parseJsonColumn<AppDatabase['reports'][number]>(ranges[3]?.values);
  const budgets = parseJsonColumn<AppDatabase['budgets'][number]>(ranges[4]?.values);
  const finances = parseJsonColumn<AppDatabase['finances'][number]>(ranges[5]?.values);
  const suppliers = parseJsonColumn<AppDatabase['suppliers'][number]>(ranges[6]?.values);
  const rawAdmissions = parseJsonColumn<VehicleAdmission>(ranges[8]?.values);

  // Merge local cached photo dataUrls if stripped from Sheets cell for size limit
  const localAdmMap = new Map((currentDb.admissions || []).map((a) => [a.id, a]));
  const admissions: VehicleAdmission[] = rawAdmissions.map((adm) => {
    const localAdm = localAdmMap.get(adm.id);
    if (!localAdm) return adm;
    const localPhotoMap = new Map((localAdm.photos || []).map((p) => [p.id, p]));
    return {
      ...adm,
      photos: (adm.photos || []).map((p) => ({
        ...p,
        dataUrl: p.dataUrl || localPhotoMap.get(p.id)?.dataUrl || '',
      })),
    };
  });

  let mergedSettings = { ...currentDb.settings };
  const configRows = ranges[7]?.values || [];
  const lastOtRow = configRows.find((r) => r[0] === 'lastWorkOrderNumber');
  const rowLastOt = lastOtRow?.[1] ? parseInt(lastOtRow[1], 10) || 0 : 0;

  const settingsJsonRow = configRows.find((r) => r[0] === 'SETTINGS_JSON');
  if (settingsJsonRow?.[1]) {
    try {
      const remoteSettings = JSON.parse(settingsJsonRow[1]);
      // Preserve local compressed logo/signature if remote was omitted due to cell length limit
      const mergedRubros = normalizeRubrosWithDefaults(remoteSettings.rubros);
      const remoteLastOt =
        typeof remoteSettings.lastWorkOrderNumber === 'number'
          ? remoteSettings.lastWorkOrderNumber
          : 0;
      mergedSettings = {
        ...currentDb.settings,
        ...remoteSettings,
        rubros: mergedRubros,
        logoDataUrl: remoteSettings.logoDataUrl || currentDb.settings.logoDataUrl,
        signatureDataUrl: remoteSettings.signatureDataUrl || currentDb.settings.signatureDataUrl,
        googleSheetId: rawSheetId,
        lastWorkOrderNumber: getMaxCorrelativeNumber(
          reports.map((r) => r.number),
          Math.max(remoteLastOt, rowLastOt)
        ),
        lastAdmissionNumber: getMaxAdmissionNumber(
          admissions.map((a) => a.code),
          remoteSettings.lastAdmissionNumber || currentDb.settings.lastAdmissionNumber || 0
        ),
      };
    } catch {
      mergedSettings = {
        ...mergedSettings,
        lastWorkOrderNumber: getMaxCorrelativeNumber(
          reports.map((r) => r.number),
          Math.max(rowLastOt, currentDb.settings.lastWorkOrderNumber || 0)
        ),
      };
    }
  } else {
    mergedSettings = {
      ...mergedSettings,
      lastWorkOrderNumber: getMaxCorrelativeNumber(
        reports.map((r) => r.number),
        Math.max(rowLastOt, currentDb.settings.lastWorkOrderNumber || 0)
      ),
    };
  }

  return {
    clients,
    vehicles,
    admissions,
    appointments,
    reports,
    budgets,
    finances,
    suppliers,
    settings: mergedSettings,
  };
}
