export type UserRole = 'admin' | 'mecanico';

export type VehicleType = 'Auto' | 'Moto';

export type WorkshopVehicleMode = 'autos' | 'motos' | 'ambos';

export type ModuleId =
  | 'inicio'
  | 'admision'
  | 'turnos'
  | 'reportes'
  | 'intervenciones'
  | 'clientes'
  | 'vehiculos'
  | 'presupuestos'
  | 'caja'
  | 'metricas'
  | 'mapa'
  | 'recordatorios'
  | 'proveedores'
  | 'ayuda'
  | 'ajustes';

export type AppointmentStatus =
  | 'Pendiente'
  | 'En Taller'
  | 'Esperando Repuestos'
  | 'Listo'
  | 'Entregado';

export type ChecklistStatus = 'OK' | 'Atención' | 'Reemplazado' | 'N/A';

export interface RubroChecklistTemplate {
  id: string;
  label: string;
  category?: string; // Thematic group header (e.g., '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación')
  unit?: string; // If present, shows a numeric/text measurement input (e.g. 'V', 'mm', 'bar', 'OBD2')
  placeholder?: string;
  enabled?: boolean; // Selected by the workshop in Intervenciones/Ajustes to appear in Reportes (default true)
  custom?: boolean; // Custom technical intervention added by the workshop
  edited?: boolean; // True when modified by Administrador so defaults normalization preserves changes
}

export interface RubroConfig {
  id: string;
  name: string;
  enabled: boolean;
  custom?: boolean;
  checklist: RubroChecklistTemplate[];
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  address: string;
  locality: string;
  notes: string;
  lat?: number;
  lng?: number;
  geocodeAttempted?: boolean;
  createdAt: string;
}

export interface Vehicle {
  id: string;
  clientId: string;
  plate: string; // Patente / Dominio
  type: VehicleType;
  brand: string;
  model: string;
  year: number;
  engine: string; // Motor / Cilindrada
  fuel: 'Nafta' | 'Diésel' | 'GNC' | 'Híbrido' | 'Eléctrico';
  vin: string; // Chasis / VIN
  currentKm: number;
  nextServiceDate: string; // YYYY-MM-DD
  nextServiceKm: number;
  notes: string;
  purgedAdmissionsCount?: number;
  lastPurgedAdmissionDate?: string;
}

export interface AdmissionPhoto {
  id: string;
  dataUrl: string; // Medium-quality compressed JPEG data URL for PDF & screen preview
  name?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  driveLink?: string;
}

export interface VehicleAdmission {
  id: string;
  code: string; // ADM-001-AAAA
  date: string; // YYYY-MM-DD
  createdAtIso: string; // Full ISO timestamp for 5-year retention check
  clientId: string;
  vehicleId: string;
  plate?: string;
  currentKm: number;
  description: string; // Operator notes on vehicle entry status / characteristics
  photos: AdmissionPhoto[]; // Up to 10 photos in medium quality
  operatorName?: string;
  technicianName?: string;
  drivePdfFileId?: string;
  drivePdfWebViewLink?: string;
  drivePdfLink?: string;
}

export interface Appointment {
  id: string;
  clientId: string;
  vehicleId: string;
  rubros: string[]; // Rubro IDs
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  status: AppointmentStatus;
  notes: string;
  googleEventId?: string;
  googleCalendarId?: string;
  relatedReportNumber?: string;
}

export interface ChecklistItemResult {
  rubroId: string;
  itemId: string;
  label: string;
  status: ChecklistStatus;
  value?: string;
  unit?: string;
}

export interface ReportPartItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface WorkReport {
  id: string;
  number: string; // OT-0001
  date: string; // YYYY-MM-DD
  clientId: string;
  vehicleId: string;
  currentKm: number;
  nextServiceDate: string;
  nextServiceKm: number;
  rubros: string[];
  checklist: ChecklistItemResult[];
  parts: ReportPartItem[];
  tasksPerformed: string;
  laborCost: number;
  totalCost: number;
  observations: string;
  warranty: string;
  technicianName: string;
  technicianRole: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  appointmentId?: string;
  paymentMethod?: FinanceRecord['paymentMethod'];
  admissionId?: string;
  includeAdmissionInPdf?: boolean;
}

export type BudgetStatus = 'Borrador' | 'Enviado' | 'Aprobado' | 'Rechazado';

export interface BudgetLineItem {
  id: string;
  type: 'Repuesto' | 'Mano de Obra';
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Budget {
  id: string;
  number: string; // PRE-0001
  date: string;
  validUntil: string;
  clientId: string;
  vehicleId: string;
  rubroId: string;
  items: BudgetLineItem[];
  discountPercent: number;
  total: number;
  status: BudgetStatus;
  notes: string;
}

export type FinanceType = 'Ingreso' | 'Egreso';

export interface FinanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  type: FinanceType;
  category: string;
  rubroId: string;
  paymentMethod: 'Efectivo' | 'Transferencia' | 'Tarjeta Débito' | 'Tarjeta Crédito' | 'Mercado Pago';
  description: string;
  amount: number;
  relatedReportNumber?: string;
}

export interface Supplier {
  id: string;
  name: string;
  rubroId: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  locality: string;
  notes: string;
}

export interface WorkshopSettings {
  workshopId: string;
  workshopName: string;
  address: string;
  locality: string;
  phone: string;
  email: string;
  cuit: string;
  instagramUrl?: string;
  facebookUrl?: string;
  websiteUrl?: string;
  defaultWarranty: string;
  technicianName: string;
  technicianRole: string;
  logoDataUrl: string;
  logoDriveRef: string;
  signatureDataUrl: string;
  signatureDriveRef: string;
  vehicleMode: WorkshopVehicleMode;
  rubros: RubroConfig[];
  adminPin: string;
  mechanicPin: string;
  googleSheetId: string;
  googleCalendarId: string;
  googleDriveFolderId: string;
  googleDriveAdmissionFolderId?: string;
  autoSyncOnChange: boolean;
  reminderDaysThreshold: number;
  reminderKmThreshold: number;
  lastWorkOrderNumber: number;
  lastBudgetNumber?: number;
  lastAdmissionNumber?: number;
  reportSeriesStartNumber?: number;
  budgetSeriesStartNumber?: number;
  lat?: number;
  lng?: number;
  geocodedAddress?: string;
}

export interface AppDatabase {
  clients: Client[];
  vehicles: Vehicle[];
  admissions?: VehicleAdmission[];
  appointments: Appointment[];
  reports: WorkReport[];
  budgets: Budget[];
  finances: FinanceRecord[];
  suppliers: Supplier[];
  settings: WorkshopSettings;
}

export const ADMISSION_RETENTION_YEARS = 5;
export const ADMISSION_RETENTION_NOTICE =
  'El registro de evidencias de admisión se mantendrá en la base de datos por 5 años. Transcurrido ese plazo, el sistema las eliminará automáticamente dejando constancia en el legajo del vehículo.';

export const ZETA_FOOTER_TEXT =
  'Desarrollo de Zeta Sistemas de Gestión - zetasistemasdegestion@gmail.com';

export const DEFAULT_RUBROS: RubroConfig[] = [
  {
    id: 'mecanica_general',
    name: 'Mecánica General',
    enabled: true,
    checklist: [
      // ⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación
      {
        id: 'mg_tapa_cilindros',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Tapa de cilindros (rectificación, cambio de junta, retenes, guías y asiento de válvulas)',
        enabled: true,
      },
      {
        id: 'mg_conjunto_movil',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Conjunto móvil y bloque (aros, pistones, pernos, camisas y metales de biela/bancada)',
        enabled: true,
      },
      {
        id: 'mg_sistema_lubricacion',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Sistema de lubricación (bomba de aceite, chupador, enfriador de aceite y control de presión)',
        enabled: true,
      },
      {
        id: 'mg_arbol_levas',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Árbol de levas, botadores hidráulicos/mecánicos y balancines',
        enabled: true,
      },
      {
        id: 'mg_retenes_juntas',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Retenes de motor y juntas de estanqueidad (cárter, tapa de válvulas, distribución y bancada)',
        enabled: true,
      },
      {
        id: 'mg_kit_distribucion',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Kit de distribución (correa/cadena, tensores y bomba de agua)',
        enabled: true,
      },
      {
        id: 'mg_correa_poliv',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Correa poli-V (accesorios) y tensores',
        enabled: true,
      },
      {
        id: 'mg_common_rail',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Inyección diésel Common Rail (prueba en banco, limpieza y calibración de inyectores y bomba de alta presión)',
        enabled: true,
      },
      {
        id: 'mg_precalentamiento_diesel',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Precalentamiento diésel (bujías incandescentes y módulo temporizador)',
        enabled: true,
      },
      {
        id: 'mg_turbocompresor',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Turbocompresor / sobrealimentación (control de juego, válvula wastegate, geometría variable VGT e intercooler)',
        enabled: true,
      },
      {
        id: 'mg_refrigeracion',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Sistema de refrigeración (radiador, termostato, electroventilador, mangueras)',
        enabled: true,
      },
      {
        id: 'mg_escape',
        category: '⚙️ Motor, Mecánica Interna, Distribución y Sobrealimentación',
        label: 'Sistema de escape (caño, silenciador, catalizador, sondas)',
        enabled: true,
      },

      // 🌿 Anticontaminación y Post-tratamiento de Gases
      {
        id: 'mg_dpf_fap',
        category: '🌿 Anticontaminación y Post-tratamiento de Gases',
        label: 'Filtro de Partículas (DPF / FAP: regeneración forzada, limpieza o sensores de presión diferencial)',
        enabled: true,
      },
      {
        id: 'mg_valvula_egr',
        category: '🌿 Anticontaminación y Post-tratamiento de Gases',
        label: 'Válvula EGR (limpieza de carbonilla, descarbonización de admisión y control electrónico/neumático)',
        enabled: true,
      },
      {
        id: 'mg_scr_adblue',
        category: '🌿 Anticontaminación y Post-tratamiento de Gases',
        label: 'Sistema SCR / Urea AdBlue (inyector dosificador, bomba, sensores de NOx y purga)',
        enabled: true,
      },

      // ⛽ Sistema de GNC
      {
        id: 'mg_gnc_regulacion',
        category: '⛽ Sistema de GNC',
        label: 'Regulación y electrónica de GNC (reductor, rampa de inyectores de gas, variador de avance y lazo cerrado)',
        enabled: true,
      },
      {
        id: 'mg_gnc_estanqueidad',
        category: '⛽ Sistema de GNC',
        label: 'Control de estanqueidad y válvulas (fugas en cañerías de alta presión, válvula de carga y electroválvulas)',
        enabled: true,
      },
      {
        id: 'mg_gnc_oblea_ph',
        category: '⛽ Sistema de GNC',
        label: 'Revisión previa a oblea anual / prueba hidráulica (PH) de cilindros',
        enabled: true,
      },

      // 🛢️ Mantenimiento General y Fluidos
      {
        id: 'mg_cambio_aceite_filtro',
        category: '🛢️ Mantenimiento General y Fluidos',
        label: 'Cambio de aceite y filtro de motor',
        enabled: true,
      },
      {
        id: 'mg_reemplazo_filtros',
        category: '🛢️ Mantenimiento General y Fluidos',
        label: 'Reemplazo de filtros (aire, combustible y habitáculo)',
        enabled: true,
      },
      {
        id: 'mg_revision_niveles',
        category: '🛢️ Mantenimiento General y Fluidos',
        label: 'Revisión y reposición de niveles (refrigerante, frenos, dirección, limpiaparabrisas)',
        enabled: true,
      },
      {
        id: 'mg_revision_pre_vtv',
        category: '🛢️ Mantenimiento General y Fluidos',
        label: 'Revisión pre-VTV / control general de seguridad',
        enabled: true,
      },

      // 🔄 Transmisión y Embrague
      {
        id: 'mg_kit_embrague',
        category: '🔄 Transmisión y Embrague',
        label: 'Kit de embrague (placa, disco, rulemán de empuje / bombín)',
        enabled: true,
      },
      {
        id: 'mg_caja_velocidades',
        category: '🔄 Transmisión y Embrague',
        label: 'Caja de velocidades (manual / automática) y diferencial',
        enabled: true,
      },
      {
        id: 'mg_semiejes_homocineticas',
        category: '🔄 Transmisión y Embrague',
        label: 'Semiejes, homocinéticas y fuelles',
        enabled: true,
      },
      {
        id: 'mg_cardan_crucetas',
        category: '🔄 Transmisión y Embrague',
        label: 'Cardán y crucetas (reemplazo de crucetas, puente de cardán y balanceo)',
        enabled: true,
      },
      {
        id: 'mg_toma_fuerza_pto',
        category: '🔄 Transmisión y Embrague',
        label: 'Toma de fuerza (PTO) y sistemas hidráulicos auxiliares (acople, bomba y mangueras)',
        enabled: true,
      },

      // 🚗 Tren Delantero, Suspensión y Dirección
      {
        id: 'mg_tren_delantero',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Tren delantero (extremos, precaps, rótulas, bujes de parrilla, bieletas)',
        enabled: true,
      },
      {
        id: 'mg_amortiguadores_espirales',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Amortiguadores y espirales (delanteros / traseros)',
        enabled: true,
      },
      {
        id: 'mg_suspension_neumatica',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Suspensión neumática (pulmones/fuelles de aire, válvulas niveladoras y pulmones de cabina)',
        enabled: true,
      },
      {
        id: 'mg_caja_direccion',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Caja de dirección / bomba hidráulica / dirección eléctrica',
        enabled: true,
      },
      {
        id: 'mg_cubos_mazas',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Cubos de rueda y mazas pesadas (engrase de rulemanes de punta de eje y retenes)',
        enabled: true,
      },
      {
        id: 'mg_alineacion_balanceo',
        category: '🚗 Tren Delantero, Suspensión y Dirección',
        label: 'Alineación y balanceo',
        enabled: true,
      },

      // 🛑 Sistema de Frenos (Hidráulicos y Neumáticos)
      {
        id: 'mg_pastillas_discos_freno',
        category: '🛑 Sistema de Frenos (Hidráulicos y Neumáticos)',
        label: 'Pastillas y discos de freno (delanteros / traseros)',
        enabled: true,
      },
      {
        id: 'mg_cintas_campanas_cilindros',
        category: '🛑 Sistema de Frenos (Hidráulicos y Neumáticos)',
        label: 'Cintas, campanas y cilindros de freno',
        enabled: true,
      },
      {
        id: 'mg_purga_liquido_frenos',
        category: '🛑 Sistema de Frenos (Hidráulicos y Neumáticos)',
        label: 'Purga y reemplazo de líquido de frenos',
        enabled: true,
      },
      {
        id: 'mg_circuito_neumatico_frenos',
        category: '🛑 Sistema de Frenos (Hidráulicos y Neumáticos)',
        label: 'Circuito neumático (compresor de aire, válvula gobernadora, secador de aire y tanques)',
        enabled: true,
      },
      {
        id: 'mg_frenos_aire_abs_ebs',
        category: '🛑 Sistema de Frenos (Hidráulicos y Neumáticos)',
        label: 'Frenos de aire / ABS-EBS pesado (pulmones spring brake, válvulas moduladoras, levas y patines)',
        enabled: true,
      },

      // ⚡ Sistema Eléctrico, Electrónica e Inyección
      {
        id: 'mg_diagnostico_computarizado',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Diagnóstico computarizado (escaneo de fallas, lectura de parámetros en vivo y borrado de códigos / ECU)',
        enabled: true,
      },
      {
        id: 'mg_inyectores_nafteros_mariposa',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Limpieza, prueba en banco y calibración de inyectores nafteros y cuerpo de aceleración electrónico',
        enabled: true,
      },
      {
        id: 'mg_sensores_gestion_motor',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Control y reemplazo de sensores de gestión de motor (MAP, MAF, CKP, CMP, TPS, sonda lambda, temperatura)',
        enabled: true,
      },
      {
        id: 'mg_sistema_encendido',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Sistema de encendido (bujías, cables, bobinas y módulos de encendido)',
        enabled: true,
      },
      {
        id: 'mg_bomba_combustible_aforador',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Bomba de combustible eléctrica, regulador de presión y aforador en tanque',
        enabled: true,
      },
      {
        id: 'mg_programacion_adaptacion',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Programación, adaptación y aprendizaje de cuerpos motorizados / inyectores / módulos',
        enabled: true,
      },
      {
        id: 'mg_bateria_carga_arranque',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Batería y sistema de carga (alternador, regulador de voltaje y motor de arranque)',
        enabled: true,
      },
      {
        id: 'mg_cableado_masas_fusiblera',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Reparación de cableado, ramales eléctricos, masas, fusiblera y relés',
        enabled: true,
      },
      {
        id: 'mg_confort_seguridad_electronica',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Sistemas de confort y seguridad electrónica (ABS, Airbag/SRS, tablero instrumental, levantavidrios y cierre centralizado)',
        enabled: true,
      },
      {
        id: 'mg_iluminacion_general',
        category: '⚡ Sistema Eléctrico, Electrónica e Inyección',
        label: 'Iluminación general (ópticas, faros auxiliares y luces reglamentarias)',
        enabled: true,
      },

      // ❄️ Climatización
      {
        id: 'mg_aire_acondicionado_calefaccion',
        category: '❄️ Climatización',
        label: 'Aire acondicionado (carga de gas, control de fugas, compresor) y calefacción',
        enabled: true,
      },
    ],
  },
  {
    id: 'electricidad',
    name: 'Electricidad y Electrónica',
    enabled: true,
    checklist: [
      // 🔋 Sistema de Carga, Arranque y Batería
      {
        id: 'el_bateria_consumo_parasito',
        category: '🔋 Sistema de Carga, Arranque y Batería',
        label: 'Prueba de rendimiento de batería y consumo parásito',
        enabled: true,
      },
      {
        id: 'el_alternador_regulador',
        category: '🔋 Sistema de Carga, Arranque y Batería',
        label: 'Reparación y control de alternador y regulador de voltaje',
        enabled: true,
      },
      {
        id: 'el_motor_arranque_burro',
        category: '🔋 Sistema de Carga, Arranque y Batería',
        label: 'Reparación y control de motor de arranque (burro)',
        enabled: true,
      },
      {
        id: 'el_caidas_tension_bornes_masas',
        category: '🔋 Sistema de Carga, Arranque y Batería',
        label: 'Control de caídas de tensión, bornes y masas principales',
        enabled: true,
      },

      // 💻 Diagnóstico Electrónico, Módulos y Redes
      {
        id: 'el_escaneo_modulos_ecu_bcm',
        category: '💻 Diagnóstico Electrónico, Módulos y Redes',
        label: 'Escaneo integral de módulos (ECU, BCM, ABS, Airbag/SRS)',
        enabled: true,
      },
      {
        id: 'el_redes_multiplexadas_can_lin',
        category: '💻 Diagnóstico Electrónico, Módulos y Redes',
        label: 'Diagnóstico de redes multiplexadas (CAN Bus / LIN Bus)',
        enabled: true,
      },
      {
        id: 'el_tableros_instrumentales',
        category: '💻 Diagnóstico Electrónico, Módulos y Redes',
        label: 'Reparación y programación de tableros instrumentales',
        enabled: true,
      },
      {
        id: 'el_codificacion_llaves_inmo',
        category: '💻 Diagnóstico Electrónico, Módulos y Redes',
        label: 'Codificación de llaves, inmovilizadores y telemandos',
        enabled: true,
      },
      {
        id: 'el_reparacion_testeo_banco_ecu',
        category: '💻 Diagnóstico Electrónico, Módulos y Redes',
        label: 'Reparación y testeo en banco de módulos electrónicos (ECU / BCM)',
        enabled: true,
      },

      // 🔌 Instalaciones Eléctricas y Distribución
      {
        id: 'el_cortocircuitos_ramales',
        category: '🔌 Instalaciones Eléctricas y Distribución',
        label: 'Reparación de cortocircuitos y reconstrucción de ramales',
        enabled: true,
      },
      {
        id: 'el_fusibleras_reles_bsm_bsi',
        category: '🔌 Instalaciones Eléctricas y Distribución',
        label: 'Servicio y reparación de fusibleras y cajas de relés (BSM / BSI)',
        enabled: true,
      },
      {
        id: 'el_instalacion_accesorios',
        category: '🔌 Instalaciones Eléctricas y Distribución',
        label: 'Instalación de accesorios eléctricos (alarmas, audio, rastreo, luces auxiliares)',
        enabled: true,
      },

      // 💡 Iluminación y Confort
      {
        id: 'el_iluminacion_opticas',
        category: '💡 Iluminación y Confort',
        label: 'Control y reparación de iluminación reglamentaria y ópticas',
        enabled: true,
      },
      {
        id: 'el_levantavidrios_cierre',
        category: '💡 Iluminación y Confort',
        label: 'Reparación de levantavidrios eléctricos y cierre centralizado',
        enabled: true,
      },
      {
        id: 'el_limpiaparabrisas_electro_comandos',
        category: '💡 Iluminación y Confort',
        label: 'Control de limpiaparabrisas, electroventiladores y comandos al volante',
        enabled: true,
      },
    ],
  },
  {
    id: 'frenos',
    name: 'Frenos',
    enabled: true,
    checklist: [
      // 🛑 Frenos de Disco (Delanteros y Traseros)
      {
        id: 'fr_pastillas_freno',
        category: '🛑 Frenos de Disco (Delanteros y Traseros)',
        label: 'Reemplazo de pastillas de freno',
        enabled: true,
      },
      {
        id: 'fr_discos_freno_rectificado',
        category: '🛑 Frenos de Disco (Delanteros y Traseros)',
        label: 'Reemplazo o rectificado de discos de freno',
        enabled: true,
      },
      {
        id: 'fr_calipers_mordazas',
        category: '🛑 Frenos de Disco (Delanteros y Traseros)',
        label: 'Reparación y limpieza de cálipers / mordazas (pistones, guardapolvos y pernos guía)',
        enabled: true,
      },
      {
        id: 'fr_flexibles_canerias',
        category: '🛑 Frenos de Disco (Delanteros y Traseros)',
        label: 'Reemplazo de flexibles y cañerías rígidas de freno',
        enabled: true,
      },

      // 🥁 Frenos a Tambor / Campana y Estacionamiento
      {
        id: 'fr_cintas_patines',
        category: '🥁 Frenos a Tambor / Campana y Estacionamiento',
        label: 'Reemplazo de cintas / patines de freno',
        enabled: true,
      },
      {
        id: 'fr_campanas_rectificado',
        category: '🥁 Frenos a Tambor / Campana y Estacionamiento',
        label: 'Reemplazo o rectificado de campanas de freno',
        enabled: true,
      },
      {
        id: 'fr_cilindros_rueda',
        category: '🥁 Frenos a Tambor / Campana y Estacionamiento',
        label: 'Reemplazo o reparación de cilindros de rueda',
        enabled: true,
      },
      {
        id: 'fr_freno_mano_epb',
        category: '🥁 Frenos a Tambor / Campana y Estacionamiento',
        label: 'Regulación y reemplazo de cables y mecanismo de freno de mano (mecánico o eléctrico EPB)',
        enabled: true,
      },

      // 💧 Circuito Hidráulico y Asistencia
      {
        id: 'fr_purga_liquido_dot',
        category: '💧 Circuito Hidráulico y Asistencia',
        label: 'Purga y reemplazo integral de líquido de frenos (DOT 3 / DOT 4 / DOT 5.1)',
        enabled: true,
      },
      {
        id: 'fr_bomba_principal_deposito',
        category: '💧 Circuito Hidráulico y Asistencia',
        label: 'Reparación o reemplazo de bomba principal de freno y depósito',
        enabled: true,
      },
      {
        id: 'fr_servofreno_depresor_vacio',
        category: '💧 Circuito Hidráulico y Asistencia',
        label: 'Control y reemplazo de servofreno (depresor / vacío) y válvula antirretorno',
        enabled: true,
      },
      {
        id: 'fr_valvula_compensadora',
        category: '💧 Circuito Hidráulico y Asistencia',
        label: 'Control y reemplazo de válvula compensadora / repartidora de frenado',
        enabled: true,
      },

      // 💻 Frenos Electrónicos (ABS / ESP / EBD)
      {
        id: 'fr_escaneo_modulo_abs_esp',
        category: '💻 Frenos Electrónicos (ABS / ESP / EBD)',
        label: 'Escaneo y diagnóstico de módulo ABS / control de estabilidad (ESP)',
        enabled: true,
      },
      {
        id: 'fr_sensores_velocidad_abs',
        category: '💻 Frenos Electrónicos (ABS / ESP / EBD)',
        label: 'Control y reemplazo de sensores de velocidad de rueda (captadores ABS) y pistas magnéticas',
        enabled: true,
      },
      {
        id: 'fr_purga_electronica_abs',
        category: '💻 Frenos Electrónicos (ABS / ESP / EBD)',
        label: 'Purga electrónica de bloque hidráulico ABS por escáner',
        enabled: true,
      },

      // 🚛 Frenos Neumáticos / de Aire (Vehículos Pesados)
      {
        id: 'fr_compresor_gobernadora_secador',
        category: '🚛 Frenos Neumáticos / de Aire (Vehículos Pesados)',
        label: 'Servicio de compresor de aire, válvula gobernadora y secador de aire (cartucho)',
        enabled: true,
      },
      {
        id: 'fr_pulmones_spring_brake',
        category: '🚛 Frenos Neumáticos / de Aire (Vehículos Pesados)',
        label: 'Reemplazo de pulmones de freno (spring brake) y diafragmas',
        enabled: true,
      },
      {
        id: 'fr_registros_levas_scam_ebs',
        category: '🚛 Frenos Neumáticos / de Aire (Vehículos Pesados)',
        label: 'Regulación y reemplazo de registros de levas (S-cam), patines pesados y válvulas moduladoras EBS',
        enabled: true,
      },
    ],
  },
  {
    id: 'suspension',
    name: 'Suspensión y Tren Delantero',
    enabled: true,
    checklist: [
      // 🚗 Tren Delantero y Articulaciones
      {
        id: 'su_extremos_precaps',
        category: '🚗 Tren Delantero y Articulaciones',
        label: 'Reemplazo de extremos de dirección y precaps (axiales)',
        enabled: true,
      },
      {
        id: 'su_rotulas_sup_inf',
        category: '🚗 Tren Delantero y Articulaciones',
        label: 'Reemplazo de rótulas superiores e inferiores',
        enabled: true,
      },
      {
        id: 'su_parrillas_bujes',
        category: '🚗 Tren Delantero y Articulaciones',
        label: 'Reemplazo de parrillas de suspensión y bujes (parrilla, barra estabilizadora, araña)',
        enabled: true,
      },
      {
        id: 'su_bieletas_topes_barra',
        category: '🚗 Tren Delantero y Articulaciones',
        label: 'Reemplazo de bieletas y topes de barra estabilizadora',
        enabled: true,
      },
      {
        id: 'su_arana_subchasis',
        category: '🚗 Tren Delantero y Articulaciones',
        label: 'Control y ajuste de araña / subchasis delantero',
        enabled: true,
      },

      // 🔩 Suspensión Delantera y Trasera
      {
        id: 'su_amortiguadores_del_tras',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Reemplazo de amortiguadores delanteros y traseros',
        enabled: true,
      },
      {
        id: 'su_cazoletas_crapodinas_fuelles',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Reemplazo de cazoletas, crapodinas, fuelles y topes de amortiguador',
        enabled: true,
      },
      {
        id: 'su_espirales_resortes',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Reemplazo o suplementado de espirales / resortes de suspensión',
        enabled: true,
      },
      {
        id: 'su_elasticos_gemelos_pernos',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Servicio de elásticos (ballestas), gemelos, pernos y bujes (utilitarios y pesados)',
        enabled: true,
      },
      {
        id: 'su_barras_torsion_eje_trasero',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Control y reemplazo de barras de torsión y eje trasero (puente)',
        enabled: true,
      },
      {
        id: 'su_suspension_neumatica_pulmones',
        category: '🔩 Suspensión Delantera y Trasera',
        label: 'Control y reparación de suspensión neumática (pulmones/fuelles de aire y válvulas niveladoras)',
        enabled: true,
      },

      // 🧭 Sistema de Dirección
      {
        id: 'su_caja_cremallera_direccion',
        category: '🧭 Sistema de Dirección',
        label: 'Reparación o reemplazo de caja / cremallera de dirección (mecánica o hidráulica)',
        enabled: true,
      },
      {
        id: 'su_bomba_direccion_hidraulica',
        category: '🧭 Sistema de Dirección',
        label: 'Reparación o reemplazo de bomba de dirección hidráulica, mangueras y fluido',
        enabled: true,
      },
      {
        id: 'su_direccion_asistida_electrica_eps',
        category: '🧭 Sistema de Dirección',
        label: 'Diagnóstico y calibración de dirección asistida eléctrica (EPS / sensor de ángulo de giro)',
        enabled: true,
      },
      {
        id: 'su_crucetas_columna_direccion',
        category: '🧭 Sistema de Dirección',
        label: 'Reemplazo de crucetas y columna de dirección',
        enabled: true,
      },

      // ⚙️ Rodamientos, Tracción y Geometría
      {
        id: 'su_rulemanes_mazas_rueda',
        category: '⚙️ Rodamientos, Tracción y Geometría',
        label: 'Reemplazo de rulemanes / mazas de rueda (delanteros y traseros)',
        enabled: true,
      },
      {
        id: 'su_semiejes_homocineticas_fuelles',
        category: '⚙️ Rodamientos, Tracción y Geometría',
        label: 'Reparación o reemplazo de semiejes, juntas homocinéticas y fuelles',
        enabled: true,
      },
      {
        id: 'su_alineacion_computarizada',
        category: '⚙️ Rodamientos, Tracción y Geometría',
        label: 'Alineación computarizada (comba, avance y convergencia)',
        enabled: true,
      },
      {
        id: 'su_balanceo_estatico_dinamico',
        category: '⚙️ Rodamientos, Tracción y Geometría',
        label: 'Balanceo estático y dinámico de neumáticos (livianos y pesados)',
        enabled: true,
      },
      {
        id: 'su_rotacion_desgaste_neumaticos',
        category: '⚙️ Rodamientos, Tracción y Geometría',
        label: 'Rotación de neumáticos y control de desgaste irregular',
        enabled: true,
      },
    ],
  },
  {
    id: 'inyeccion',
    name: 'Inyección Electrónica y Diagnóstico (OBD2)',
    enabled: true,
    checklist: [
      // 💻 Diagnóstico Computarizado, Programación y Redes
      {
        id: 'in_escaneo_obd2_dtc',
        category: '💻 Diagnóstico Computarizado, Programación y Redes',
        label: 'Escaneo integral OBD2 y lectura de DTC',
        enabled: true,
      },
      {
        id: 'in_parametros_live_data',
        category: '💻 Diagnóstico Computarizado, Programación y Redes',
        label: 'Análisis de parámetros en tiempo real (Live Data)',
        enabled: true,
      },
      {
        id: 'in_osciloscopio',
        category: '💻 Diagnóstico Computarizado, Programación y Redes',
        label: 'Diagnóstico con osciloscopio automotriz',
        enabled: true,
      },
      {
        id: 'in_adaptacion_aprendizaje',
        category: '💻 Diagnóstico Computarizado, Programación y Redes',
        label: 'Adaptación y aprendizaje electrónico',
        enabled: true,
      },
      {
        id: 'in_alimentacion_masas_redes',
        category: '💻 Diagnóstico Computarizado, Programación y Redes',
        label: 'Control de alimentación, masas y redes',
        enabled: true,
      },

      // ⛽ Sistema de Alimentación e Inyección (Nafta y Diésel)
      {
        id: 'in_limpieza_banco_inyectores',
        category: '⛽ Sistema de Alimentación e Inyección (Nafta y Diésel)',
        label: 'Limpieza y prueba en banco de inyectores',
        enabled: true,
      },
      {
        id: 'in_presion_caudal_combustible',
        category: '⛽ Sistema de Alimentación e Inyección (Nafta y Diésel)',
        label: 'Medición de presión y caudal de combustible',
        enabled: true,
      },
      {
        id: 'in_common_rail_diagnostico',
        category: '⛽ Sistema de Alimentación e Inyección (Nafta y Diésel)',
        label: 'Inyección diésel Common Rail (diagnóstico)',
        enabled: true,
      },
      {
        id: 'in_cuerpo_aceleracion',
        category: '⛽ Sistema de Alimentación e Inyección (Nafta y Diésel)',
        label: 'Control y limpieza de cuerpo de aceleración electrónico',
        enabled: true,
      },

      // 📡 Sensores, Encendido y Gestión de Mezcla
      {
        id: 'in_sensores_aire_carga',
        category: '📡 Sensores, Encendido y Gestión de Mezcla',
        label: 'Verificación de sensores de aire y carga (MAF / MAP / IAT)',
        enabled: true,
      },
      {
        id: 'in_sensores_posicion_sincronismo',
        category: '📡 Sensores, Encendido y Gestión de Mezcla',
        label: 'Control de sensores de posición y sincronismo (CKP / CMP)',
        enabled: true,
      },
      {
        id: 'in_sondas_lambda_mezcla',
        category: '📡 Sensores, Encendido y Gestión de Mezcla',
        label: 'Diagnóstico de sondas lambda y mezcla',
        enabled: true,
      },
      {
        id: 'in_encendido_electronico',
        category: '📡 Sensores, Encendido y Gestión de Mezcla',
        label: 'Sistema de encendido electrónico',
        enabled: true,
      },

      // 💨 Admisión y Control de Emisiones
      {
        id: 'in_fugas_admision_vacio',
        category: '💨 Admisión y Control de Emisiones',
        label: 'Detección de fugas en admisión y vacío',
        enabled: true,
      },
      {
        id: 'in_sistemas_anticontaminacion',
        category: '💨 Admisión y Control de Emisiones',
        label: 'Control de sistemas anticontaminación (EGR / EVAP / DPF)',
        enabled: true,
      },
    ],
  },
  {
    id: 'lubricentro',
    name: 'Service y Lubricentro (Aceite y Filtros)',
    enabled: true,
    checklist: [
      // 🛢️ Lubricación de Motor (Livianos y Pesados)
      {
        id: 'lu_cambio_aceite_motor',
        category: '🛢️ Lubricación de Motor (Livianos y Pesados)',
        label: 'Cambio de aceite de motor (mineral, semisintético o sintético)',
        unit: 'SAE',
        placeholder: '5W-30 Sintético',
        enabled: true,
      },
      {
        id: 'lu_filtro_aceite',
        category: '🛢️ Lubricación de Motor (Livianos y Pesados)',
        label: 'Reemplazo de filtro de aceite (unidad sellada o elemento ecológico)',
        enabled: true,
      },
      {
        id: 'lu_arandela_tapon_carter',
        category: '🛢️ Lubricación de Motor (Livianos y Pesados)',
        label: 'Reemplazo de arandela / tapón magnético de cárter y control de rosca',
        enabled: true,
      },
      {
        id: 'lu_aditivo_antifriccion_flush',
        category: '🛢️ Lubricación de Motor (Livianos y Pesados)',
        label: 'Aplicación de aditivo antifricción / mejorador de viscosidad o limpiador interno (engine flush)',
        enabled: true,
      },
      {
        id: 'lu_reseteo_indicador_servicio',
        category: '🛢️ Lubricación de Motor (Livianos y Pesados)',
        label: 'Reseteo de indicador digital de servicio / intervalo de cambio de aceite en tablero',
        enabled: true,
      },

      // 🌬️ Filtración Integral
      {
        id: 'lu_filtro_aire_caja_filtrera',
        category: '🌬️ Filtración Integral',
        label: 'Reemplazo de filtro de aire de motor y limpieza de caja filtrera',
        enabled: true,
      },
      {
        id: 'lu_filtro_combustible_trampa_agua',
        category: '🌬️ Filtración Integral',
        label: 'Reemplazo de filtro de combustible (nafta / diésel primario y trampa de agua)',
        enabled: true,
      },
      {
        id: 'lu_filtro_habitaculo_antipolen',
        category: '🌬️ Filtración Integral',
        label: 'Reemplazo de filtro de habitáculo / antipolen (común o carbón activado)',
        enabled: true,
      },
      {
        id: 'lu_filtro_secador_aire_pesados',
        category: '🌬️ Filtración Integral',
        label: 'Reemplazo de filtro secador de aire (vehículos pesados / frenos neumáticos)',
        enabled: true,
      },

      // ⚙️ Fluidos de Transmisión y Diferencial
      {
        id: 'lu_aceite_caja_manual_valvulina',
        category: '⚙️ Fluidos de Transmisión y Diferencial',
        label: 'Control de nivel o reemplazo de aceite de caja manual (valvulina)',
        enabled: true,
      },
      {
        id: 'lu_fluido_caja_automatica_atf',
        category: '⚙️ Fluidos de Transmisión y Diferencial',
        label: 'Control de nivel o reemplazo de fluido de caja automática (ATF / CVT / DSG)',
        enabled: true,
      },
      {
        id: 'lu_aceite_diferencial_transferencia',
        category: '⚙️ Fluidos de Transmisión y Diferencial',
        label: 'Control de nivel o reemplazo de aceite de diferencial delantero / trasero y caja de transferencia (4x4)',
        enabled: true,
      },
      {
        id: 'lu_engrase_crucetas_cardan_chasis',
        category: '⚙️ Fluidos de Transmisión y Diferencial',
        label: 'Engrase de crucetas, cardán, extremos y puntos de lubricación de chasis (utilitarios y pesados)',
        enabled: true,
      },

      // 💧 Refrigeración, Frenos y Dirección (Control y Reposición)
      {
        id: 'lu_liquido_refrigerante_anticongelante',
        category: '💧 Refrigeración, Frenos y Dirección (Control y Reposición)',
        label: 'Control de densidad/punto de congelación, reposición o reemplazo de líquido refrigerante / anticongelante',
        enabled: true,
      },
      {
        id: 'lu_liquido_frenos_humedad_dot',
        category: '💧 Refrigeración, Frenos y Dirección (Control y Reposición)',
        label: 'Control de nivel y estado de humedad del líquido de frenos (DOT 3 / DOT 4)',
        enabled: true,
      },
      {
        id: 'lu_fluido_direccion_hidraulica',
        category: '💧 Refrigeración, Frenos y Dirección (Control y Reposición)',
        label: 'Control de nivel y reposición de fluido de dirección hidráulica',
        enabled: true,
      },
      {
        id: 'lu_liquido_limpiaparabrisas_sapito',
        category: '💧 Refrigeración, Frenos y Dirección (Control y Reposición)',
        label: 'Control y reposición de líquido limpiaparabrisas / sapito',
        enabled: true,
      },

      // 🔍 Inspección Preventiva Rápida (Check-up de Cortesía)
      {
        id: 'lu_presion_estado_neumaticos_auxilio',
        category: '🔍 Inspección Preventiva Rápida (Check-up de Cortesía)',
        label: 'Control de presión de inflado y estado visual de neumáticos (incluido auxilio)',
        enabled: true,
      },
      {
        id: 'lu_carga_bateria_estado_bornes',
        category: '🔍 Inspección Preventiva Rápida (Check-up de Cortesía)',
        label: 'Control de carga de batería y estado de bornes',
        enabled: true,
      },
      {
        id: 'lu_revision_correa_poliv_mangueras_perdidas',
        category: '🔍 Inspección Preventiva Rápida (Check-up de Cortesía)',
        label: 'Revisión visual de correa poli-V, mangueras y posibles pérdidas de fluidos',
        enabled: true,
      },
      {
        id: 'lu_escobillas_iluminacion_reglamentaria',
        category: '🔍 Inspección Preventiva Rápida (Check-up de Cortesía)',
        label: 'Control de escobillas limpiaparabrisas e iluminación exterior reglamentaria',
        enabled: true,
      },
    ],
  },
  {
    id: 'transmision',
    name: 'Transmisión / Embrague / Caja',
    enabled: true,
    checklist: [
      // 🔄 Sistema de Embrague (Livianos y Pesados)
      {
        id: 'tr_kit_embrague_crapodina',
        category: '🔄 Sistema de Embrague (Livianos y Pesados)',
        label: 'Reemplazo de kit de embrague (placa, disco y rulemán de empuje / crapodina)',
        enabled: true,
      },
      {
        id: 'tr_volante_motor_bimasa',
        category: '🔄 Sistema de Embrague (Livianos y Pesados)',
        label: 'Rectificado o reemplazo de volante motor (rígido o bimasa)',
        enabled: true,
      },
      {
        id: 'tr_bomba_bombin_hidraulico',
        category: '🔄 Sistema de Embrague (Livianos y Pesados)',
        label: 'Purga, reparación o reemplazo de bomba y bombín hidráulico de embrague',
        enabled: true,
      },
      {
        id: 'tr_cable_horquilla_pedalera',
        category: '🔄 Sistema de Embrague (Livianos y Pesados)',
        label: 'Reemplazo de cable de embrague, horquilla y bujes de pedalera',
        enabled: true,
      },
      {
        id: 'tr_calibracion_embrague_robotizado',
        category: '🔄 Sistema de Embrague (Livianos y Pesados)',
        label: 'Calibración y aprendizaje de embrague pilotado / robotizado (Easytronic / I-Motion / Dualogic)',
        enabled: true,
      },

      // ⚙️ Caja de Velocidades Manual
      {
        id: 'tr_aceite_caja_manual_valvulina',
        category: '⚙️ Caja de Velocidades Manual',
        label: 'Reemplazo de aceite de caja manual (valvulina) y control de nivel',
        enabled: true,
      },
      {
        id: 'tr_reparacion_interna_caja_manual',
        category: '⚙️ Caja de Velocidades Manual',
        label: 'Reparación interna de caja (sincronizados, engranajes, horquillas y rulemanes)',
        enabled: true,
      },
      {
        id: 'tr_retenes_directa_semiejes_selectora',
        category: '⚙️ Caja de Velocidades Manual',
        label: 'Reemplazo de retenes de directa, salida de semiejes y selectora',
        enabled: true,
      },
      {
        id: 'tr_varillaje_cables_torre_selectora',
        category: '⚙️ Caja de Velocidades Manual',
        label: 'Reparación o regulación de varillaje, cables y torre selectora de cambios',
        enabled: true,
      },

      // 🤖 Caja de Velocidades Automática (AT / CVT / DSG)
      {
        id: 'tr_mantenimiento_caja_automatica_atf',
        category: '🤖 Caja de Velocidades Automática (AT / CVT / DSG)',
        label: 'Servicio de mantenimiento de caja automática (reemplazo de fluido ATF/CVT y filtro interno/externo)',
        enabled: true,
      },
      {
        id: 'tr_dialisis_lavado_circuito_at',
        category: '🤖 Caja de Velocidades Automática (AT / CVT / DSG)',
        label: 'Diálisis / lavado integral del circuito de transmisión automática y enfriador de aceite',
        enabled: true,
      },
      {
        id: 'tr_diagnostico_electronico_tcu',
        category: '🤖 Caja de Velocidades Automática (AT / CVT / DSG)',
        label: 'Diagnóstico electrónico de transmisión (escaneo de módulo TCU, electroválvulas y sensores de velocidad)',
        enabled: true,
      },
      {
        id: 'tr_cuerpo_valvulas_mecatronica_convertidor',
        category: '🤖 Caja de Velocidades Automática (AT / CVT / DSG)',
        label: 'Reparación o reemplazo de cuerpo de válvulas, mecatrónica y convertidor de par',
        enabled: true,
      },
      {
        id: 'tr_adaptacion_embragues_dobles_dsg',
        category: '🤖 Caja de Velocidades Automática (AT / CVT / DSG)',
        label: 'Adaptación, reseteo de valores autoadaptativos y calibración de embragues dobles (DSG / Powershift)',
        enabled: true,
      },

      // ⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)
      {
        id: 'tr_aceite_diferencial_pinon_corona',
        category: '⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)',
        label: 'Reemplazo de aceite de diferencial y control de juego de piñón y corona',
        enabled: true,
      },
      {
        id: 'tr_reparacion_diferencial_satelites',
        category: '⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)',
        label: 'Reparación de diferencial (satélites, planetarios, rulemanes y retenes de piñón/palier)',
        enabled: true,
      },
      {
        id: 'tr_caja_transferencia_reductora_4x4',
        category: '⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)',
        label: 'Servicio de caja de transferencia (reductora 4x4), acople y motor actuador',
        enabled: true,
      },
      {
        id: 'tr_crucetas_puente_cardan_balanceo',
        category: '⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)',
        label: 'Reemplazo de crucetas, puente de cardán, manchón elástico y balanceo de barra cardánica',
        enabled: true,
      },
      {
        id: 'tr_palieres_cubos_magicos_pto',
        category: '⛓️ Diferencial, Cardán y Tracción Integral (4x4 / Pesados)',
        label: 'Reparación de palieres, cubos mágicos y toma de fuerza (PTO)',
        enabled: true,
      },
    ],
  },
  {
    id: 'aire_acondicionado',
    name: 'Aire Acondicionado Automotriz',
    enabled: false,
    checklist: [
      // ❄️ Diagnóstico, Carga y Estanqueidad
      {
        id: 'aa_presiones_rendimiento',
        category: '❄️ Diagnóstico, Carga y Estanqueidad',
        label: 'Control de presiones de alta/baja y rendimiento térmico',
        enabled: true,
      },
      {
        id: 'aa_deteccion_fugas',
        category: '❄️ Diagnóstico, Carga y Estanqueidad',
        label: 'Detección de fugas (nitrógeno, contraste UV o detector electrónico)',
        enabled: true,
      },
      {
        id: 'aa_recuperacion_vacio_carga_gas',
        category: '❄️ Diagnóstico, Carga y Estanqueidad',
        label: 'Recuperación, vacío profundo y carga de gas refrigerante (R134a / R1234yf / R404A)',
        enabled: true,
      },
      {
        id: 'aa_barrido_flushing',
        category: '❄️ Diagnóstico, Carga y Estanqueidad',
        label: 'Barrido y limpieza interna del circuito (flushing)',
        enabled: true,
      },

      // ⚙️ Componentes Mecánicos y Cañerías
      {
        id: 'aa_compresor_embrague',
        category: '⚙️ Componentes Mecánicos y Cañerías',
        label: 'Reparación o reemplazo de compresor y embrague electromagnético',
        enabled: true,
      },
      {
        id: 'aa_condensador_electroventiladores',
        category: '⚙️ Componentes Mecánicos y Cañerías',
        label: 'Limpieza o reemplazo de condensador y electroventiladores',
        enabled: true,
      },
      {
        id: 'aa_valvula_expansion_filtro',
        category: '⚙️ Componentes Mecánicos y Cañerías',
        label: 'Reemplazo de válvula de expansión / tubo de orificio y filtro deshidratador',
        enabled: true,
      },
      {
        id: 'aa_fabricacion_prensado_mangueras',
        category: '⚙️ Componentes Mecánicos y Cañerías',
        label: 'Fabricación, prensado y reparación de mangueras y cañerías',
        enabled: true,
      },

      // 🔥 Calefacción, Climatizador y Confort
      {
        id: 'aa_radiador_calefaccion_grifo',
        category: '🔥 Calefacción, Climatizador y Confort',
        label: 'Limpieza o reemplazo de radiador de calefacción y grifo',
        enabled: true,
      },
      {
        id: 'aa_actuadores_compuertas_climatizador',
        category: '🔥 Calefacción, Climatizador y Confort',
        label: 'Diagnóstico y calibración de actuadores/compuertas de climatizador automático',
        enabled: true,
      },
      {
        id: 'aa_sanitizacion_filtro_habitaculo',
        category: '🔥 Calefacción, Climatizador y Confort',
        label: 'Sanitización antibacteriana de conductos y cambio de filtro de habitáculo',
        enabled: true,
      },

      // 🚛 Transporte Pesado y Equipos de Frío
      {
        id: 'aa_equipos_techo_buses_maquinaria',
        category: '🚛 Transporte Pesado y Equipos de Frío',
        label: 'Servicio de equipos de techo (buses, minibuses y maquinaria vial/agrícola)',
        enabled: true,
      },
      {
        id: 'aa_equipos_frio_transporte_refrigerado',
        category: '🚛 Transporte Pesado y Equipos de Frío',
        label: 'Control y reparación de equipos de frío para transporte refrigerado',
        enabled: true,
      },
    ],
  },
  {
    id: 'gomeria',
    name: 'Gomería / Alineación y Balanceo',
    enabled: false,
    checklist: [
      // 🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)
      {
        id: 'go_reparacion_pinchaduras_vulcanizado',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Reparación de pinchaduras con parche en frío / vulcanizado en caliente / tarugo',
        enabled: true,
      },
      {
        id: 'go_armado_desarmado_montaje_runflat',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Armado, desarmado y montaje de neumáticos en llanta (convencionales y run-flat)',
        enabled: true,
      },
      {
        id: 'go_reemplazo_valvulas_inflado',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Reemplazo de válvulas de inflado (comunes, metálicas o de alta presión)',
        enabled: true,
      },
      {
        id: 'go_sellado_talon_llanta',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Sellado de talón de llanta por pérdida lenta / oxidación',
        enabled: true,
      },
      {
        id: 'go_rotacion_neumaticos',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Rotación de neumáticos (cruzada o lineal según tipo de tracción y dibujo)',
        enabled: true,
      },
      {
        id: 'go_control_presion_nitrogeno_aire',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Control y calibración de presión de neumáticos con nitrógeno o aire seco (incluido auxilio)',
        unit: 'PSI',
        placeholder: '32',
        enabled: true,
      },
      {
        id: 'go_profundidad_dibujo_desgaste',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Control de profundidad de dibujo (surco) y detección de desgaste irregular o deformaciones',
        enabled: true,
      },
      {
        id: 'go_reparacion_centrado_rectificado_llantas',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Reparación / centrado / rectificado de llantas de chapa y aleación',
        enabled: true,
      },
      {
        id: 'go_servicio_neumaticos_pesados_agro',
        category: '🛞 Gomería, Neumáticos y Llantas (Livianos y Pesados)',
        label: 'Servicio de neumáticos pesados y agro (desarme con aro, cambio de cámara/protector y recapado)',
        enabled: true,
      },

      // ⚖️ Balanceo de Ruedas
      {
        id: 'go_balanceo_computarizado_dinamico_estatico',
        category: '⚖️ Balanceo de Ruedas',
        label: 'Balanceo computarizado dinámico y estático con contrapesos (adhesivos o de golpe)',
        enabled: true,
      },
      {
        id: 'go_balanceo_utilitarios_camiones_pesados',
        category: '⚖️ Balanceo de Ruedas',
        label: 'Balanceo de ruedas de utilitarios, camiones y transporte pesado (microesferas o contrapesos)',
        enabled: true,
      },
      {
        id: 'go_control_ovalizacion_salto_radial',
        category: '⚖️ Balanceo de Ruedas',
        label: 'Control de ovalización y salto radial de neumático / llanta en balanceadora',
        enabled: true,
      },

      // 📐 Alineación Computarizada y Geometría
      {
        id: 'go_alineacion_computarizada_delantera',
        category: '📐 Alineación Computarizada y Geometría',
        label: 'Alineación computarizada delantera (convergencia / divergencia)',
        enabled: true,
      },
      {
        id: 'go_alineacion_integral_4_ruedas',
        category: '📐 Alineación Computarizada y Geometría',
        label: 'Alineación integral en las 4 ruedas (comba, avance y convergencia delantera/trasera)',
        enabled: true,
      },
      {
        id: 'go_centrado_volante_calibracion_sas_eps',
        category: '📐 Alineación Computarizada y Geometría',
        label: 'Centrado de volante y calibración de sensor de ángulo de giro (SAS / dirección eléctrica EPS)',
        enabled: true,
      },
      {
        id: 'go_geometria_ejes_pesados_laser',
        category: '📐 Alineación Computarizada y Geometría',
        label: 'Control y ajuste de geometría en ejes pesados / semirremolques (alineación láser)',
        enabled: true,
      },

      // 📡 Sensores TPMS y Control Preventivo
      {
        id: 'go_diagnostico_clonacion_tpms',
        category: '📡 Sensores TPMS y Control Preventivo',
        label: 'Diagnóstico, clonación y programación de sensores de presión de neumáticos (TPMS)',
        enabled: true,
      },
      {
        id: 'go_reemplazo_bateria_valvula_tpms',
        category: '📡 Sensores TPMS y Control Preventivo',
        label: 'Reemplazo de batería, válvula o sensor TPMS dañado y reseteo en tablero',
        enabled: true,
      },
      {
        id: 'go_control_juego_tren_delantero_previo',
        category: '📡 Sensores TPMS y Control Preventivo',
        label: 'Control de juego en extremos, precaps, rótulas y rulemanes previo a alinear',
        enabled: true,
      },
      {
        id: 'go_ajuste_bulones_llave_dinamometrica',
        category: '📡 Sensores TPMS y Control Preventivo',
        label: 'Ajuste final de bulones / tuercas de rueda con llave dinamométrica (torque especificado)',
        enabled: true,
      },
    ],
  },
  {
    id: 'chapa_pintura',
    name: 'Chapa y Pintura',
    enabled: false,
    checklist: [
      // 🔨 Chapistería, Desabollado y Cuadratura
      {
        id: 'cp_desabollado_reparacion_paneles',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Desabollado y reparación artesanal de paneles de chapa (guardabarros, puertas, capot y portón)',
        enabled: true,
      },
      {
        id: 'cp_reemplazo_paneles_soldados',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Reemplazo de paneles exteriores o estructurales soldados (zócalos, guardabarros traseros, frente o techo)',
        enabled: true,
      },
      {
        id: 'cp_estirado_escuadre_bancada',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Estirado y escuadre estructural de chasis / carrocería monocasco en bancada',
        enabled: true,
      },
      {
        id: 'cp_alineacion_regulacion_encastre',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Alineación, regulación de luces y encastre de puertas, capot, baúl y paragolpes',
        enabled: true,
      },
      {
        id: 'cp_soldadura_especializada_mig_aluminio',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Soldadura especializada de carrocería (MIG/MAG, punto por resistencia o aluminio)',
        enabled: true,
      },
      {
        id: 'cp_reparacion_corrosion_oxido_parcheado',
        category: '🔨 Chapistería, Desabollado y Cuadratura',
        label: 'Reparación de corrosión / picaduras por óxido y parcheado de chapa',
        enabled: true,
      },

      // 🧩 Reparación de Plásticos, Fibra y Paragolpes
      {
        id: 'cp_soldadura_plastica_paragolpes_opticas',
        category: '🧩 Reparación de Plásticos, Fibra y Paragolpes',
        label: 'Soldadura plástica y reconstrucción de paragolpes, punteras y soportes de ópticas',
        enabled: true,
      },
      {
        id: 'cp_reparacion_fibra_vidrio_prfv',
        category: '🧩 Reparación de Plásticos, Fibra y Paragolpes',
        label: 'Reparación de piezas en fibra de vidrio (PRFV) o plástico reforzado (utilitarios, camiones y motos)',
        enabled: true,
      },
      {
        id: 'cp_reemplazo_almas_absorbedores_rejillas',
        category: '🧩 Reparación de Plásticos, Fibra y Paragolpes',
        label: 'Reemplazo de almas de paragolpes, absorbedores de impacto y rejillas frontales',
        enabled: true,
      },

      // 🎨 Preparación de Superficie y Cabina de Pintura
      {
        id: 'cp_decapado_lijado_masillado',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Decapado, lijado escalonado y masillado técnico (poliéster / fibra / acabado fino)',
        enabled: true,
      },
      {
        id: 'cp_primer_2k_wash_promotor',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Aplicación de primer / impresión de alto espesor (2K), wash primer o promotor de adherencia para plásticos',
        enabled: true,
      },
      {
        id: 'cp_sellado_juntas_antigravilla_protex',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Sellado de juntas de carrocería y aplicación de recubrimiento subcarrocería (antigravilla / protex / texturado)',
        enabled: true,
      },
      {
        id: 'cp_formulacion_colorimetrica_codigo',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Formulación y ajuste colorimétrico por código original (tricapa, perlado, metalizado o bicapa sólido)',
        unit: 'Cód',
        placeholder: 'LY9B',
        enabled: true,
      },
      {
        id: 'cp_base_color_barniz_hs_uhs_cabina',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Aplicación de base color y barniz / laca poliuretánica de altos sólidos (HS / UHS) en cabina presurizada',
        enabled: true,
      },
      {
        id: 'cp_pintura_llantas_calipers_accesorios',
        category: '🎨 Preparación de Superficie y Cabina de Pintura',
        label: 'Pintura de llantas, cálipers y accesorios plásticos (espejos, molduras, manijas)',
        enabled: true,
      },

      // ✨ Terminación, Armado y Control de Calidad
      {
        id: 'cp_lijado_fino_pulido_nivelacion',
        category: '✨ Terminación, Armado y Control de Calidad',
        label: 'Lijado fino de impurezas y pulido técnico de nivelación post-pintura',
        enabled: true,
      },
      {
        id: 'cp_armado_final_paneles_burletes_insignias',
        category: '✨ Terminación, Armado y Control de Calidad',
        label: 'Armado final de paneles, burletes, baguetas, cerraduras e insignias',
        enabled: true,
      },
      {
        id: 'cp_control_estanqueidad_filtraciones',
        category: '✨ Terminación, Armado y Control de Calidad',
        label: 'Control de estanqueidad (prueba de filtraciones de agua y viento en puertas, baúl y cristales)',
        enabled: true,
      },
      {
        id: 'cp_reemplazo_pegado_parabrisas_cristales',
        category: '✨ Terminación, Armado y Control de Calidad',
        label: 'Reemplazo y pegado de parabrisas, lunetas y cristales laterales con poliuretano estructural',
        enabled: true,
      },
    ],
  },
  {
    id: 'estetica_automotriz',
    name: 'Estética Automotriz',
    enabled: false,
    checklist: [
      // 🚿 Lavado Técnico y Descontaminación Exterior
      {
        id: 'ea_lavado_detallado_dos_baldes',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Lavado detallado de carrocería (técnica de dos baldes / espuma activa pH neutro)',
        enabled: true,
      },
      {
        id: 'ea_descontaminacion_ferrica_quimica',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Descontaminación férrica y química de pintura (eliminación de brea, resina y partículas metálicas)',
        enabled: true,
      },
      {
        id: 'ea_descontaminacion_clay_bar',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Descontaminación mecánica con clay bar (barra descontaminadora)',
        enabled: true,
      },
      {
        id: 'ea_limpieza_llantas_pasarruedas_mordazas',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Limpieza detallada de llantas, pasarruedas y mordazas de freno',
        enabled: true,
      },
      {
        id: 'ea_limpieza_vano_motor',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Limpieza y acondicionamiento de vano motor (sin riesgo electrónico)',
        enabled: true,
      },
      {
        id: 'ea_restauracion_plasticos_burletes_neumaticos',
        category: '🚿 Lavado Técnico y Descontaminación Exterior',
        label: 'Restauración y acondicionamiento de plásticos exteriores, burletes y neumáticos',
        enabled: true,
      },

      // ✨ Corrección de Pintura y Pulido (Detailing)
      {
        id: 'ea_medicion_espesor_laca_micronmetro',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Medición de espesor de laca / barniz con micrónmetro digital',
        enabled: true,
      },
      {
        id: 'ea_abrillantado_1_paso',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Abrillantado / realce de brillo (pulido en 1 paso)',
        enabled: true,
      },
      {
        id: 'ea_correccion_barniz_media_2_pasos',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Corrección de barniz media (pulido en 2 pasos: corte medio y refinado)',
        enabled: true,
      },
      {
        id: 'ea_correccion_barniz_severa_3_pasos',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Corrección de barniz severa (pulido en 3 pasos: eliminación de swirls, hologramas y rayas profundas)',
        enabled: true,
      },
      {
        id: 'ea_lijado_agua_wet_sanding',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Lijado al agua / wet sanding para eliminación de piel de naranja o rayones puntuales',
        enabled: true,
      },
      {
        id: 'ea_restauracion_pulido_opticas_uv',
        category: '✨ Corrección de Pintura y Pulido (Detailing)',
        label: 'Restauración y pulido de ópticas (policarbonato amarillento u opaco) con sellado UV',
        enabled: true,
      },

      // 🛡️ Protección y Sellado de Superficies
      {
        id: 'ea_cera_sintetica_sellador_acrilico',
        category: '🛡️ Protección y Sellado de Superficies',
        label: 'Aplicación de cera sintética o sellador acrílico / polimérico de alta duración',
        enabled: true,
      },
      {
        id: 'ea_tratamiento_ceramico_sio2_grafeno',
        category: '🛡️ Protección y Sellado de Superficies',
        label: 'Aplicación de tratamiento cerámico (coating SiO2 / grafeno) en carrocería',
        enabled: true,
      },
      {
        id: 'ea_sellado_ceramico_llantas_plasticos_cristales',
        category: '🛡️ Protección y Sellado de Superficies',
        label: 'Sellado cerámico específico para llantas, plásticos exteriores y cristales (repelente de agua)',
        enabled: true,
      },
      {
        id: 'ea_instalacion_ppf',
        category: '🛡️ Protección y Sellado de Superficies',
        label: 'Instalación de película protectora de pintura (PPF - Paint Protection Film) parcial o completo',
        enabled: true,
      },
      {
        id: 'ea_laminas_polarizado_antivandalico',
        category: '🛡️ Protección y Sellado de Superficies',
        label: 'Aplicación de láminas de polarizado / control solar o antivandálico',
        enabled: true,
      },

      // 🛋️ Estética Interior, Tapizados y Sanitización
      {
        id: 'ea_aspirado_profundo_habitaculo_baul',
        category: '🛋️ Estética Interior, Tapizados y Sanitización',
        label: 'Aspirado profundo de habitáculo, baúl y conductos',
        enabled: true,
      },
      {
        id: 'ea_limpieza_extraccion_tapizados_tela',
        category: '🛋️ Estética Interior, Tapizados y Sanitización',
        label: 'Limpieza y extracción profunda de tapizados de tela, alfombras y techo (inyección-extracción / vapor)',
        enabled: true,
      },
      {
        id: 'ea_limpieza_hidratacion_cuero_uv',
        category: '🛋️ Estética Interior, Tapizados y Sanitización',
        label: 'Limpieza profunda, hidratación y protección UV de tapizados de cuero',
        enabled: true,
      },
      {
        id: 'ea_acondicionamiento_satinado_torpedo_paneles',
        category: '🛋️ Estética Interior, Tapizados y Sanitización',
        label: 'Limpieza, desinfección y acondicionamiento satinado de torpedo, paneles de puerta y consola',
        enabled: true,
      },
      {
        id: 'ea_sanitizacion_ozono_nebulizacion',
        category: '🛋️ Estética Interior, Tapizados y Sanitización',
        label: 'Sanitización y desodorización de habitáculo y conductos de A/A (ozono / nebulización antibacteriana)',
        enabled: true,
      },

      // 🔨 Sacabollos y Retoques Estéticos
      {
        id: 'ea_sacabollos_dsp_granizo',
        category: '🔨 Sacabollos y Retoques Estéticos',
        label: 'Reparación de abolladuras sin dañar pintura (técnica DSP / varillaje) por granizo o golpes de estacionamiento',
        enabled: true,
      },
      {
        id: 'ea_retoque_puntual_touch_up',
        category: '🔨 Sacabollos y Retoques Estéticos',
        label: 'Retoque puntual de pintura (touch-up / pincelado de piedra o saltaduras)',
        enabled: true,
      },
    ],
  },
  {
    id: 'cerrajeria',
    name: 'Cerrajería',
    enabled: false,
    checklist: [
      // 🔑 Llaves, Telemandos y Carcasas
      {
        id: 'ce_tallado_duplicado_llaves',
        category: '🔑 Llaves, Telemandos y Carcasas',
        label: 'Tallado y duplicado de llaves mecánicas y tipo mapa (pantográficas)',
        enabled: true,
      },
      {
        id: 'ce_confeccion_llave_cero',
        category: '🔑 Llaves, Telemandos y Carcasas',
        label: 'Confección de llave desde cero por cerradura o código mecánico (sin muestra)',
        enabled: true,
      },
      {
        id: 'ce_carcasa_espadin_pila',
        category: '🔑 Llaves, Telemandos y Carcasas',
        label: 'Reemplazo de carcasa, espadín, pulsadores y pila de telemando',
        enabled: true,
      },
      {
        id: 'ce_reparacion_plaqueta_frecuencia',
        category: '🔑 Llaves, Telemandos y Carcasas',
        label: 'Reparación de plaqueta electrónica de control remoto y emisión de frecuencia',
        enabled: true,
      },

      // 💻 Cerrajería Electrónica, Transponders e Inmovilizadores
      {
        id: 'ce_clonacion_programacion_transponder',
        category: '💻 Cerrajería Electrónica, Transponders e Inmovilizadores',
        label: 'Clonación o programación de chip transponder',
        enabled: true,
      },
      {
        id: 'ce_programacion_keyless_smartkey',
        category: '💻 Cerrajería Electrónica, Transponders e Inmovilizadores',
        label: 'Programación y hermanado de llave con presencia (Keyless / Smart Key)',
        enabled: true,
      },
      {
        id: 'ce_lectura_pin_eeprom_mcu',
        category: '💻 Cerrajería Electrónica, Transponders e Inmovilizadores',
        label: 'Lectura de código PIN / lectura de memorias (EEPROM / MCU) en banco',
        enabled: true,
      },
      {
        id: 'ce_inmo_off_virginizacion_modulos',
        category: '💻 Cerrajería Electrónica, Transponders e Inmovilizadores',
        label: 'Desinmovilización (Inmo Off) o virginización de módulos (ECU / BSI / BCM / UCH)',
        enabled: true,
      },
      {
        id: 'ce_traba_volante_elv_esl',
        category: '💻 Cerrajería Electrónica, Transponders e Inmovilizadores',
        label: 'Reparación de traba de volante eléctrica (ELV / ESL)',
        enabled: true,
      },

      // 🚪 Cerraduras, Tambor de Arranque y Mecanismos
      {
        id: 'ce_tambor_arranque_ignicion',
        category: '🚪 Cerraduras, Tambor de Arranque y Mecanismos',
        label: 'Reparación o reemplazo de tambor de arranque (ignición)',
        enabled: true,
      },
      {
        id: 'ce_cerraduras_puertas_baul',
        category: '🚪 Cerraduras, Tambor de Arranque y Mecanismos',
        label: 'Reparación o reemplazo de cerraduras de puertas, baúl y tapa de combustible',
        enabled: true,
      },
      {
        id: 'ce_unificacion_combinaciones',
        category: '🚪 Cerraduras, Tambor de Arranque y Mecanismos',
        label: 'Unificación de combinaciones de cerraduras (amaestramiento a una sola llave)',
        enabled: true,
      },
      {
        id: 'ce_extraccion_llave_partida',
        category: '🚪 Cerraduras, Tambor de Arranque y Mecanismos',
        label: 'Extracción de llave partida en tambor o cerradura',
        enabled: true,
      },

      // 🚨 Aperturas y Cierre Centralizado
      {
        id: 'ce_apertura_vehiculo_sin_danos',
        category: '🚨 Aperturas y Cierre Centralizado',
        label: 'Apertura de vehículo sin daños (puertas o baúl)',
        enabled: true,
      },
      {
        id: 'ce_motores_cierre_centralizado_actuadores',
        category: '🚨 Aperturas y Cierre Centralizado',
        label: 'Reparación de motores de cierre centralizado, varillaje y actuadores',
        enabled: true,
      },
    ],
  },
];

export function normalizeRubrosWithDefaults(storedRubros?: RubroConfig[]): RubroConfig[] {
  const base = Array.isArray(storedRubros) && storedRubros.length > 0 ? storedRubros : DEFAULT_RUBROS;
  const storedIds = new Set(base.map((r) => r.id));
  const combined = [...base, ...DEFAULT_RUBROS.filter((r) => !storedIds.has(r.id))];

  const upgradedRubroIds = new Set([
    'mecanica_general',
    'inyeccion',
    'electricidad',
    'aire_acondicionado',
    'cerrajeria',
    'suspension',
    'transmision',
    'frenos',
    'estetica_automotriz',
    'lubricentro',
    'gomeria',
    'chapa_pintura',
  ]);

  return combined.map((rubro) => {
    if (upgradedRubroIds.has(rubro.id)) {
      const defaultRubro = DEFAULT_RUBROS.find((r) => r.id === rubro.id);
      if (!defaultRubro) return rubro;
      const existingById = new Map((rubro.checklist || []).map((item) => [item.id, item]));
      const customItems = (rubro.checklist || []).filter((item) => item.custom);
      const upgradedBuiltIns = defaultRubro.checklist.map((defItem) => {
        const prev = existingById.get(defItem.id);
        if (prev?.edited) {
          return {
            ...defItem,
            ...prev,
            enabled: prev.enabled !== false,
          };
        }
        return {
          ...defItem,
          enabled: prev !== undefined ? prev.enabled !== false : true,
        };
      });
      return {
        ...rubro,
        checklist: [...upgradedBuiltIns, ...customItems],
      };
    }
    return rubro;
  });
}

