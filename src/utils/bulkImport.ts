import * as XLSX from 'xlsx';
import { Client, RubroConfig, Supplier, Vehicle, VehicleType } from '../types';
import { generateId } from './formatters';

export interface BulkImportRowPreview {
  rowNumber: number;
  name: string;
  phone: string;
  address: string;
  locality: string;
  plate: string;
  vehicleSummary: string;
  clientStatus: 'new' | 'existing' | 'error';
  vehicleStatus: 'none' | 'new' | 'existing';
  message: string;
}

export interface BulkImportPreview {
  fileName: string;
  totalRows: number;
  newClients: Client[];
  newVehicles: Vehicle[];
  skippedExistingClients: number;
  skippedExistingVehicles: number;
  errorRows: number;
  rows: BulkImportRowPreview[];
}

function normalizeHeader(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizePhoneKey(phone: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  return digits.length >= 7 ? digits.slice(-10) : '';
}

function normalizePlateKey(plate: string): string {
  return String(plate || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
}

function parseFuel(raw: string): Vehicle['fuel'] {
  const norm = normalizeHeader(raw);
  if (norm.includes('diesel') || norm.includes('gasoil')) return 'Diésel';
  if (norm.includes('gnc') || norm.includes('gas')) return 'GNC';
  if (norm.includes('hibrid') || norm.includes('hybrid')) return 'Híbrido';
  if (norm.includes('electr')) return 'Eléctrico';
  return 'Nafta';
}

function parseVehicleType(raw: string, fallback: VehicleType): VehicleType {
  const norm = normalizeHeader(raw);
  if (!norm) return fallback;
  if (norm.includes('moto') || norm.includes('ciclomotor') || norm.includes('scooter')) {
    return 'Moto';
  }
  if (norm.includes('auto') || norm.includes('camioneta') || norm.includes('pick') || norm.includes('suv')) {
    return 'Auto';
  }
  return fallback;
}

function getField(row: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = row[alias];
    if (val !== undefined && val !== '') return val;
  }
  return '';
}

/**
 * Generates and downloads a 2-sheet Excel template (.xlsx) for workshops to fill in
 * and send back to Zeta Sistemas Admin for sequential bulk import.
 */
export function downloadClientsImportTemplate(workshopName?: string): void {
  const headers = [
    'Nombre',
    'Telefono',
    'Direccion',
    'Localidad',
    'Notas',
    'Patente',
    'Tipo',
    'Marca',
    'Modelo',
    'Anio',
    'Motor',
    'Combustible',
    'KmActual',
  ];

  // Sheet 1: Clean ready-to-fill sheet (headers only, so example rows are never accidentally imported)
  const wsClientes = XLSX.utils.aoa_to_sheet([headers]);
  wsClientes['!cols'] = [
    { wch: 26 }, // Nombre
    { wch: 18 }, // Telefono
    { wch: 26 }, // Direccion
    { wch: 22 }, // Localidad
    { wch: 28 }, // Notas
    { wch: 14 }, // Patente
    { wch: 10 }, // Tipo
    { wch: 16 }, // Marca
    { wch: 20 }, // Modelo
    { wch: 8 },  // Anio
    { wch: 16 }, // Motor
    { wch: 14 }, // Combustible
    { wch: 12 }, // KmActual
  ];

  // Sheet 2: Instructions & Examples for the workshop
  const instructionsRows = [
    ['PLANTILLA DE CARGA MASIVA DE CLIENTES — TALLERCONTROL PRO'],
    ['Taller:', workshopName || 'Configuración de Taller'],
    [''],
    ['INSTRUCCIONES PARA COMPLETAR LA PLANILLA:'],
    ['1. Completá los datos en la pestaña "Clientes" (a partir de la fila 2, sin cambiar los títulos de la fila 1).'],
    ['2. El único campo obligatorio por fila es "Nombre". El resto de los campos son opcionales.'],
    ['3. Teléfono: se recomienda cargar con código de país y área sin espacios ni signos (Ej.: 5491154328910) para abrir WhatsApp directo.'],
    ['4. Vehículo (opcional): si completás "Patente", el sistema creará automáticamente el vehículo vinculado a ese cliente.'],
    ['5. Más de un vehículo por cliente: repetí el mismo Nombre/Teléfono en otra fila con la otra Patente; el sistema no duplicará al cliente.'],
    ['6. Carga secuencial por tandas: podés enviar un listado hoy y otro más adelante; los clientes o patentes ya existentes se omiten sin borrar nada.'],
    [''],
    ['EJEMPLOS DE CARGA (SOLO REFERENCIA — NO COPIAR SI NO SON REALES):'],
    headers,
    [
      'Martín Echeverría',
      '5491154328910',
      'Av. Rivadavia 4820',
      'Caballito, CABA',
      'Cliente habitual',
      'AF 482 KM',
      'Auto',
      'Toyota',
      'Corolla 2.0 XEI',
      2022,
      '2.0 Nafta',
      'Nafta',
      49500,
    ],
    [
      'Martín Echeverría',
      '5491154328910',
      'Av. Rivadavia 4820',
      'Caballito, CABA',
      'Segundo vehículo del mismo cliente',
      'A190 XYZ',
      'Moto',
      'Honda',
      'CB500X',
      2023,
      '471 cc',
      'Nafta',
      8200,
    ],
    [
      'Lucía Fernández',
      '5491167894321',
      'Av. Santa Fe 3240',
      'Palermo, CABA',
      'Solo cliente (sin vehículo cargado todavía)',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ],
  ];

  const wsInstrucciones = XLSX.utils.aoa_to_sheet(instructionsRows);
  wsInstrucciones['!cols'] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 24 },
    { wch: 20 },
    { wch: 30 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 8 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsClientes, 'Clientes');
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  const safeSlug = (workshopName || 'TallerControl')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);

  XLSX.writeFile(wb, `Plantilla_Clientes_${safeSlug || 'TallerControl'}.xlsx`);
}

/**
 * Parses an Excel (.xlsx/.xls) or CSV file and computes an incremental preview
 * against existing clients and vehicles (supporting sequential multi-batch imports).
 */
export async function parseClientsImportFile(
  file: File,
  existingClients: Client[],
  existingVehicles: Vehicle[],
  defaultVehicleType: VehicleType = 'Auto'
): Promise<BulkImportPreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const preferredSheetName =
    workbook.SheetNames.find((n) => normalizeHeader(n) === 'clientes') ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    throw new Error('El archivo no contiene ninguna hoja legible.');
  }

  const sheet = workbook.Sheets[preferredSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error(
      'La hoja "Clientes" no contiene filas de datos. Verificá que los registros comiencen en la fila 2.'
    );
  }

  // Lookup maps for sequential deduplication (existing DB + newly staged rows in this batch)
  const clientByPhone = new Map<string, Client>();
  const clientByName = new Map<string, Client>();
  existingClients.forEach((c) => {
    const pk = normalizePhoneKey(c.phone);
    if (pk) clientByPhone.set(pk, c);
    const nk = normalizeNameKey(c.name);
    if (nk) clientByName.set(nk, c);
  });

  const existingPlateSet = new Set<string>();
  existingVehicles.forEach((v) => {
    const pk = normalizePlateKey(v.plate);
    if (pk) existingPlateSet.add(pk);
  });

  const todayIso = new Date().toISOString().split('T')[0];
  const sixMonthsAhead = new Date();
  sixMonthsAhead.setMonth(sixMonthsAhead.getMonth() + 6);
  const defaultNextServiceDate = sixMonthsAhead.toISOString().split('T')[0];

  const newClients: Client[] = [];
  const newVehicles: Vehicle[] = [];
  const previewRows: BulkImportRowPreview[] = [];

  let skippedExistingClients = 0;
  let skippedExistingVehicles = 0;
  let errorRows = 0;

  rawRows.forEach((rawObj, idx) => {
    const normalizedRow: Record<string, string> = {};
    Object.entries(rawObj).forEach(([key, value]) => {
      normalizedRow[normalizeHeader(key)] = String(value ?? '').trim();
    });

    const allValuesEmpty = Object.values(normalizedRow).every((v) => !v);
    if (allValuesEmpty) return;

    const rowNumber = idx + 2; // 1-based Excel row (row 1 = headers)
    const name = getField(normalizedRow, [
      'nombre',
      'nombreyapellido',
      'cliente',
      'titular',
      'razonsocial',
      'apellidoynombre',
    ]);
    const phone = getField(normalizedRow, [
      'telefono',
      'celular',
      'whatsapp',
      'tel',
      'movil',
      'contacto',
    ]);
    const address = getField(normalizedRow, ['direccion', 'domicilio', 'calle']);
    const locality = getField(normalizedRow, ['localidad', 'ciudad', 'barrio', 'provincia']);
    const notes = getField(normalizedRow, ['notas', 'observaciones', 'comentarios']);

    const rawPlate = getField(normalizedRow, ['patente', 'dominio', 'matricula', 'placa']);
    const plate = rawPlate.toUpperCase().replace(/\s+/g, ' ').trim();
    const plateKey = normalizePlateKey(plate);

    const rawType = getField(normalizedRow, ['tipo', 'tipovehiculo']);
    const brand = getField(normalizedRow, ['marca']);
    const model = getField(normalizedRow, ['modelo', 'version']);
    const yearRaw = getField(normalizedRow, ['anio', 'ano', 'year']);
    const engine = getField(normalizedRow, ['motor', 'cilindrada']);
    const fuelRaw = getField(normalizedRow, ['combustible', 'nafta']);
    const kmRaw = getField(normalizedRow, ['kmactual', 'km', 'kilometraje', 'kilometros']);

    const vehicleSummary = plate
      ? [plate, brand, model].filter(Boolean).join(' · ')
      : '';

    if (!name) {
      errorRows += 1;
      previewRows.push({
        rowNumber,
        name: '(Sin nombre)',
        phone,
        address,
        locality,
        plate,
        vehicleSummary,
        clientStatus: 'error',
        vehicleStatus: 'none',
        message: 'Falta el campo obligatorio Nombre.',
      });
      return;
    }

    const phoneKey = normalizePhoneKey(phone);
    const nameKey = normalizeNameKey(name);

    const matchedClient =
      (phoneKey ? clientByPhone.get(phoneKey) : undefined) || clientByName.get(nameKey);

    let targetClient: Client;
    let clientStatus: 'new' | 'existing';

    if (matchedClient) {
      targetClient = matchedClient;
      clientStatus = 'existing';
      skippedExistingClients += 1;
    } else {
      const createdClient: Client = {
        id: generateId('cli'),
        name,
        phone,
        address,
        locality,
        notes,
        geocodeAttempted: false,
        createdAt: todayIso,
      };
      newClients.push(createdClient);
      if (phoneKey) clientByPhone.set(phoneKey, createdClient);
      clientByName.set(nameKey, createdClient);
      targetClient = createdClient;
      clientStatus = 'new';
    }

    let vehicleStatus: 'none' | 'new' | 'existing' = 'none';
    if (plateKey) {
      if (existingPlateSet.has(plateKey)) {
        vehicleStatus = 'existing';
        skippedExistingVehicles += 1;
      } else {
        const parsedYear = parseInt(yearRaw.replace(/[^\d]/g, ''), 10);
        const currentYear = new Date().getFullYear();
        const year =
          Number.isFinite(parsedYear) && parsedYear >= 1950 && parsedYear <= currentYear + 1
            ? parsedYear
            : currentYear;
        const parsedKm = parseInt(kmRaw.replace(/[^\d]/g, ''), 10);
        const currentKm = Number.isFinite(parsedKm) && parsedKm >= 0 ? parsedKm : 0;
        const type = parseVehicleType(rawType, defaultVehicleType);
        const kmStep = type === 'Moto' ? 4000 : 10000;

        const createdVehicle: Vehicle = {
          id: generateId('veh'),
          clientId: targetClient.id,
          plate,
          type,
          brand: brand || 'Sin especificar',
          model: model || 'Sin especificar',
          year,
          engine,
          fuel: parseFuel(fuelRaw),
          vin: '',
          currentKm,
          nextServiceDate: defaultNextServiceDate,
          nextServiceKm: currentKm > 0 ? currentKm + kmStep : 0,
          notes: '',
        };
        newVehicles.push(createdVehicle);
        existingPlateSet.add(plateKey);
        vehicleStatus = 'new';
      }
    }

    let message = '';
    if (clientStatus === 'new' && vehicleStatus === 'new') {
      message = 'Se creará el cliente y su vehículo asociado.';
    } else if (clientStatus === 'new' && vehicleStatus === 'existing') {
      message = 'Cliente nuevo; la patente ya existía y se omitió.';
    } else if (clientStatus === 'new') {
      message = 'Cliente nuevo listo para importar.';
    } else if (clientStatus === 'existing' && vehicleStatus === 'new') {
      message = 'Cliente ya registrado; se agregará el nuevo vehículo a su legajo.';
    } else if (clientStatus === 'existing' && vehicleStatus === 'existing') {
      message = 'Cliente y patente ya existen en la base (se omite).';
    } else {
      message = 'Cliente ya registrado en la base (se omite para evitar duplicados).';
    }

    previewRows.push({
      rowNumber,
      name,
      phone,
      address,
      locality,
      plate,
      vehicleSummary,
      clientStatus,
      vehicleStatus,
      message,
    });
  });

  if (previewRows.length === 0) {
    throw new Error('No se encontraron filas con datos dentro de la planilla.');
  }

  return {
    fileName: file.name,
    totalRows: previewRows.length,
    newClients,
    newVehicles,
    skippedExistingClients,
    skippedExistingVehicles,
    errorRows,
    rows: previewRows,
  };
}

export interface BulkSupplierRowPreview {
  rowNumber: number;
  name: string;
  rubroName: string;
  contactName: string;
  phone: string;
  locality: string;
  status: 'new' | 'existing' | 'error';
  message: string;
}

export interface BulkSupplierImportPreview {
  fileName: string;
  totalRows: number;
  newSuppliers: Supplier[];
  skippedExisting: number;
  errorRows: number;
  rows: BulkSupplierRowPreview[];
}

function resolveRubroId(rawRubro: string, rubros: RubroConfig[]): string {
  const defaultId = rubros.find((r) => r.enabled)?.id || rubros[0]?.id || 'mecanica_general';
  const norm = normalizeHeader(rawRubro);
  if (!norm) return defaultId;

  const exact = rubros.find(
    (r) => normalizeHeader(r.id) === norm || normalizeHeader(r.name) === norm
  );
  if (exact) return exact.id;

  const partial = rubros.find(
    (r) => normalizeHeader(r.name).includes(norm) || norm.includes(normalizeHeader(r.name))
  );
  return partial ? partial.id : defaultId;
}

/**
 * Generates and downloads a 2-sheet Excel template (.xlsx) for workshops to fill in
 * their parts suppliers and send back to Zeta Sistemas Admin for sequential bulk import.
 */
export function downloadSuppliersImportTemplate(
  rubros: RubroConfig[],
  workshopName?: string
): void {
  const headers = [
    'Proveedor',
    'Rubro',
    'Contacto',
    'Telefono',
    'Email',
    'Direccion',
    'Localidad',
    'Notas',
  ];

  const wsProveedores = XLSX.utils.aoa_to_sheet([headers]);
  wsProveedores['!cols'] = [
    { wch: 28 }, // Proveedor
    { wch: 26 }, // Rubro
    { wch: 22 }, // Contacto
    { wch: 18 }, // Telefono
    { wch: 26 }, // Email
    { wch: 26 }, // Direccion
    { wch: 22 }, // Localidad
    { wch: 30 }, // Notas
  ];

  const availableRubroNames = rubros.map((r) => r.name);
  const instructionsRows: (string | number)[][] = [
    ['PLANTILLA DE CARGA MASIVA DE PROVEEDORES — TALLERCONTROL PRO'],
    ['Taller:', workshopName || 'Configuración de Taller'],
    [''],
    ['INSTRUCCIONES PARA COMPLETAR LA PLANILLA:'],
    ['1. Completá los datos en la pestaña "Proveedores" (a partir de la fila 2, sin modificar los títulos de la fila 1).'],
    ['2. El único campo obligatorio por fila es "Proveedor" (nombre de la casa de repuestos o distribuidora).'],
    ['3. Rubro: indicá la especialidad principal del proveedor (podés copiar cualquiera de los rubros listados abajo).'],
    ['4. Teléfono: se recomienda cargar con código de país y área sin espacios ni signos (Ej.: 5491142447711) para consultar por WhatsApp directo.'],
    ['5. Carga secuencial por tandas: podés enviar un listado hoy y otro más adelante; los proveedores ya existentes se omiten sin borrar nada.'],
    [''],
    ['RUBROS DISPONIBLES EN ESTE TALLER:'],
    ...availableRubroNames.map((name) => [`• ${name}`]),
    [''],
    ['EJEMPLOS DE CARGA (SOLO REFERENCIA — NO COPIAR SI NO SON REALES):'],
    headers,
    [
      'Repuestos Warnes Integral',
      'Frenos',
      'Jorge Salgado',
      '5491148552210',
      'ventas@warnesintegral.com.ar',
      'Av. Warnes 1420',
      'Villa Crespo, CABA',
      'Descuento pago contado · Envíos en el día',
    ],
    [
      'ElectroInyección Sur',
      'Inyección Electrónica y OBD2',
      'Hernán Duarte',
      '5491142447711',
      'tecnica@electroinyeccionsur.com.ar',
      'Av. Mitre 1950',
      'Avellaneda, Buenos Aires',
      'Sensores originales Bosch, Denso y bobinas',
    ],
  ];

  const wsInstrucciones = XLSX.utils.aoa_to_sheet(instructionsRows);
  wsInstrucciones['!cols'] = [
    { wch: 30 },
    { wch: 28 },
    { wch: 20 },
    { wch: 18 },
    { wch: 28 },
    { wch: 24 },
    { wch: 22 },
    { wch: 34 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsProveedores, 'Proveedores');
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones');

  const safeSlug = (workshopName || 'TallerControl')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 28);

  XLSX.writeFile(wb, `Plantilla_Proveedores_${safeSlug || 'TallerControl'}.xlsx`);
}

/**
 * Parses an Excel (.xlsx/.xls) or CSV file of suppliers and computes an incremental
 * preview against existing suppliers (supporting sequential multi-batch imports).
 */
export async function parseSuppliersImportFile(
  file: File,
  existingSuppliers: Supplier[],
  rubros: RubroConfig[]
): Promise<BulkSupplierImportPreview> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });

  const preferredSheetName =
    workbook.SheetNames.find((n) => normalizeHeader(n) === 'proveedores') ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    throw new Error('El archivo no contiene ninguna hoja legible.');
  }

  const sheet = workbook.Sheets[preferredSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error(
      'La hoja "Proveedores" no contiene filas de datos. Verificá que los registros comiencen en la fila 2.'
    );
  }

  const existingByName = new Set<string>();
  const existingByPhone = new Set<string>();
  existingSuppliers.forEach((s) => {
    const nk = normalizeNameKey(s.name);
    if (nk) existingByName.add(nk);
    const pk = normalizePhoneKey(s.phone);
    if (pk) existingByPhone.add(pk);
  });

  const newSuppliers: Supplier[] = [];
  const previewRows: BulkSupplierRowPreview[] = [];
  let skippedExisting = 0;
  let errorRows = 0;

  rawRows.forEach((rawObj, idx) => {
    const normalizedRow: Record<string, string> = {};
    Object.entries(rawObj).forEach(([key, value]) => {
      normalizedRow[normalizeHeader(key)] = String(value ?? '').trim();
    });

    const allValuesEmpty = Object.values(normalizedRow).every((v) => !v);
    if (allValuesEmpty) return;

    const rowNumber = idx + 2;
    const name = getField(normalizedRow, [
      'proveedor',
      'nombre',
      'casaderepuestos',
      'razonsocial',
      'empresa',
      'distribuidora',
    ]);
    const rawRubro = getField(normalizedRow, [
      'rubro',
      'rubroespecialidad',
      'especialidad',
      'categoria',
    ]);
    const contactName = getField(normalizedRow, ['contacto', 'vendedor', 'referente']);
    const phone = getField(normalizedRow, ['telefono', 'whatsapp', 'celular', 'tel', 'movil']);
    const email = getField(normalizedRow, ['email', 'correo', 'mail']);
    const address = getField(normalizedRow, ['direccion', 'domicilio', 'calle']);
    const locality = getField(normalizedRow, ['localidad', 'ciudad', 'barrio', 'provincia']);
    const notes = getField(normalizedRow, ['notas', 'observaciones', 'comentarios']);

    const rubroId = resolveRubroId(rawRubro, rubros);
    const rubroName = rubros.find((r) => r.id === rubroId)?.name || rubroId;

    if (!name) {
      errorRows += 1;
      previewRows.push({
        rowNumber,
        name: '(Sin nombre)',
        rubroName,
        contactName,
        phone,
        locality,
        status: 'error',
        message: 'Falta el campo obligatorio Proveedor.',
      });
      return;
    }

    const nameKey = normalizeNameKey(name);
    const phoneKey = normalizePhoneKey(phone);

    if (existingByName.has(nameKey) || (phoneKey && existingByPhone.has(phoneKey))) {
      skippedExisting += 1;
      previewRows.push({
        rowNumber,
        name,
        rubroName,
        contactName,
        phone,
        locality,
        status: 'existing',
        message: 'Proveedor ya registrado en la base (se omite para evitar duplicados).',
      });
      return;
    }

    const created: Supplier = {
      id: generateId('sup'),
      name,
      rubroId,
      contactName,
      phone,
      email,
      address,
      locality,
      notes,
    };

    newSuppliers.push(created);
    existingByName.add(nameKey);
    if (phoneKey) existingByPhone.add(phoneKey);

    previewRows.push({
      rowNumber,
      name,
      rubroName,
      contactName,
      phone,
      locality,
      status: 'new',
      message: 'Proveedor nuevo listo para importar.',
    });
  });

  if (previewRows.length === 0) {
    throw new Error('No se encontraron filas con datos dentro de la planilla.');
  }

  return {
    fileName: file.name,
    totalRows: previewRows.length,
    newSuppliers,
    skippedExisting,
    errorRows,
    rows: previewRows,
  };
}
