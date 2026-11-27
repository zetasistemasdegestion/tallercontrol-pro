import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck2,
  Flame,
  Layers,
  Leaf,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sun,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { Budget, VehicleType, WorkReport } from '../types';
import { formatCurrency, formatDateES } from '../utils/formatters';

interface RubroChartDatum {
  id: string;
  fullName: string;
  name: string;
  trabajos: number;
  facturado: number;
}

interface ParetoRubroDatum extends RubroChartDatum {
  sharePct: number;
  serviceSharePct: number;
  cumPct: number;
  avgTicket: number;
  zone: 'A' | 'B' | 'C';
}

type TemporalPeriod = 'mes_actual' | 'trimestre' | 'semestre' | 'anio_actual';

interface TemporalPoint {
  label: string;
  fullLabel: string;
  season: 'Verano' | 'Otoño' | 'Invierno' | 'Primavera';
  actual: number;
  prevYear: number;
  twoYearsAgo: number;
  facturadoActual: number;
}

const MONTH_NAMES_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTH_NAMES_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getSouthernSeason(monthIndex0: number): 'Verano' | 'Otoño' | 'Invierno' | 'Primavera' {
  // Southern Hemisphere: Verano = Dic (11), Ene (0), Feb (1); Otoño = Mar (2), Abr (3), May (4);
  // Invierno = Jun (5), Jul (6), Ago (7); Primavera = Sep (8), Oct (9), Nov (10)
  if (monthIndex0 === 11 || monthIndex0 === 0 || monthIndex0 === 1) return 'Verano';
  if (monthIndex0 >= 2 && monthIndex0 <= 4) return 'Otoño';
  if (monthIndex0 >= 5 && monthIndex0 <= 7) return 'Invierno';
  return 'Primavera';
}

/**
 * Generates realistic seasonal reference counts per month (0..11) for a given rubro & year offset
 * when the user activates "Incluir referencia estacional multi-año" to analyze seasonal curves
 * (e.g., Aire Acondicionado peaking in summer vs. Electricidad/Calefacción in winter).
 */
function getReferenceSeasonalServices(rubroId: string, monthIndex0: number, yearOffset: 0 | 1 | 2): number {
  // Base seasonal profiles per rubro across months [Ene..Dic]
  const profiles: Record<string, number[]> = {
    // Aire Acondicionado Automotriz: fuerte pico en Verano (Dic, Ene, Feb) y pre-temporada (Nov), mínimo en Invierno (Jun, Jul, Ago)
    aire_acondicionado: [21, 19, 9, 4, 2, 1, 1, 2, 5, 12, 17, 24],
    // Service y Lubricentro: picos previos a vacaciones de verano (Nov-Ene) y receso invernal (Jun-Jul)
    lubricentro: [22, 18, 15, 14, 15, 19, 21, 16, 15, 17, 20, 24],
    // Frenos: demanda sostenida con subas pre-vacaciones y meses de lluvia/invierno
    frenos: [14, 12, 11, 12, 13, 15, 16, 13, 12, 13, 15, 16],
    // Electricidad y Electrónica (baterías, arranque, calefacción): pico marcado en Invierno (May-Ago)
    electricidad: [9, 8, 10, 12, 17, 22, 24, 20, 12, 10, 9, 10],
    // Mecánica General (Motor / Tapa / Distribución / Calefacción): constante con repunte invernal y pre-viaje
    mecanica_general: [13, 12, 13, 12, 14, 16, 17, 15, 14, 13, 14, 15],
    // Suspensión y Tren Delantero
    suspension: [11, 10, 12, 11, 10, 11, 12, 13, 14, 13, 12, 13],
    // Inyección Electrónica y Diagnóstico OBD2 (fallas de arranque en frío en invierno + chequeos pre-viaje)
    inyeccion: [13, 11, 10, 11, 14, 17, 18, 15, 12, 12, 13, 14],
    // Transmisión / Embrague / Caja
    transmision: [7, 6, 8, 7, 8, 9, 8, 8, 9, 8, 9, 8],
    // Gomería, Alineación y Balanceo (picos en verano y pre-invierno)
    gomeria: [16, 14, 11, 10, 11, 14, 15, 11, 11, 13, 15, 18],
    // Chapa y Pintura (demanda sostenida con repunte en otoño/invierno por lluvias y primavera)
    chapa_pintura: [10, 9, 11, 12, 13, 14, 14, 13, 12, 12, 11, 11],
    // Estética Automotriz (pico en primavera y verano)
    estetica_automotriz: [15, 14, 10, 8, 7, 6, 7, 8, 12, 15, 17, 18],
    // Cerrajería Automotriz (constante todo el año con suba en vacaciones y meses húmedos)
    cerrajeria: [11, 10, 9, 9, 10, 11, 12, 10, 9, 10, 10, 12],
  };

  if (rubroId === 'Todos') {
    const sumAll = Object.values(profiles).reduce((acc, arr) => acc + (arr[monthIndex0] || 8), 0);
    // Slight organic growth year over year
    const factor = yearOffset === 0 ? 1 : yearOffset === 1 ? 0.88 : 0.78;
    return Math.max(1, Math.round(sumAll * 0.45 * factor));
  }

  const profile = profiles[rubroId] || [8, 7, 8, 8, 9, 10, 10, 9, 8, 9, 10, 11];
  const baseVal = profile[monthIndex0] ?? 8;
  const factor = yearOffset === 0 ? 1 : yearOffset === 1 ? 0.86 : 0.75;
  // Deterministic slight variation per month and yearOffset
  const tweak = ((monthIndex0 + yearOffset * 3) % 3) - 1;
  return Math.max(0, Math.round(baseVal * factor + (baseVal > 3 ? tweak * 0.5 : 0)));
}

export const MetricasView: React.FC = () => {
  const { db, updateDb, notify } = useApp();

  const [typeFilter, setTypeFilter] = useState<'Todos' | VehicleType>('Todos');
  const [brandFilter, setBrandFilter] = useState<string>('Todas');
  const [modelFilter, setModelFilter] = useState<string>('Todos');
  const [rubroFilter, setRubroFilter] = useState<string>('Todos');
  const [localityFilter, setLocalityFilter] = useState<string>('Todas');
  const [expandedBrands, setExpandedBrands] = useState<Record<string, boolean>>({});

  // New states for the 3 requested analytical blocks
  const [showBudgetDetails, setShowBudgetDetails] = useState<boolean>(false);
  const [temporalPeriod, setTemporalPeriod] = useState<TemporalPeriod>('anio_actual');
  const [comparePrevYear, setComparePrevYear] = useState<boolean>(true);
  const [compareTwoYearsAgo, setCompareTwoYearsAgo] = useState<boolean>(false);
  const [includeSeasonalReference, setIncludeSeasonalReference] = useState<boolean>(() => db.reports.length < 12);

  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  // Include Aire Acondicionado in seasonal chips so the user can always inspect Summer vs. Winter seasonality
  const seasonalRubrosList = useMemo(() => {
    const list = [...enabledRubros];
    const aireCfg = db.settings.rubros.find((r) => r.id === 'aire_acondicionado');
    if (aireCfg && !list.some((r) => r.id === 'aire_acondicionado')) {
      list.push(aireCfg);
    }
    return list;
  }, [enabledRubros, db.settings.rubros]);

  const hasActiveFilters =
    typeFilter !== 'Todos' ||
    brandFilter !== 'Todas' ||
    modelFilter !== 'Todos' ||
    rubroFilter !== 'Todos' ||
    localityFilter !== 'Todas';

  const activeRubroName = useMemo(() => {
    if (rubroFilter === 'Todos') return null;
    return db.settings.rubros.find((r) => r.id === rubroFilter)?.name || rubroFilter;
  }, [db.settings.rubros, rubroFilter]);

  // Cascade options
  const vehiclesByType = useMemo(
    () => db.vehicles.filter((v) => typeFilter === 'Todos' || v.type === typeFilter),
    [db.vehicles, typeFilter]
  );

  const availableBrands = useMemo(
    () => Array.from(new Set(vehiclesByType.map((v) => v.brand))).sort(),
    [vehiclesByType]
  );

  const vehiclesByBrand = useMemo(
    () => vehiclesByType.filter((v) => brandFilter === 'Todas' || v.brand === brandFilter),
    [vehiclesByType, brandFilter]
  );

  const availableModels = useMemo(
    () => Array.from(new Set(vehiclesByBrand.map((v) => v.model))).sort(),
    [vehiclesByBrand]
  );

  const availableLocalities = useMemo(
    () => Array.from(new Set(db.clients.map((c) => c.locality).filter(Boolean))).sort(),
    [db.clients]
  );

  // Base vehicles filtered by Type & Locality (shared foundation)
  const baseVehicles = useMemo(() => {
    return vehiclesByType.filter((v) => {
      if (localityFilter !== 'Todas') {
        const client = db.clients.find((c) => c.id === v.clientId);
        if (client?.locality !== localityFilter) return false;
      }
      return true;
    });
  }, [vehiclesByType, localityFilter, db.clients]);

  // Vehicles matching Type, Locality, Brand, and Model
  const vehiclesForRubroChart = useMemo(() => {
    return baseVehicles.filter((v) => {
      if (brandFilter !== 'Todas' && v.brand !== brandFilter) return false;
      if (modelFilter !== 'Todos' && v.model !== modelFilter) return false;
      return true;
    });
  }, [baseVehicles, brandFilter, modelFilter]);

  // Left Chart ("Parque de Vehículos por Marca"): filtered by Type, Locality, and Rubro
  const vehiclesForBrandChart = useMemo(() => {
    return baseVehicles.filter((v) => {
      if (rubroFilter !== 'Todos') {
        const hasRubroInReports = db.reports.some(
          (r) => r.vehicleId === v.id && r.rubros.includes(rubroFilter)
        );
        const hasRubroInApts = db.appointments.some(
          (a) => a.vehicleId === v.id && a.rubros.includes(rubroFilter)
        );
        if (!hasRubroInReports && !hasRubroInApts) return false;
      }
      return true;
    });
  }, [baseVehicles, rubroFilter, db.reports, db.appointments]);

  const reportsForBrandChart = useMemo(() => {
    const ids = new Set(vehiclesForBrandChart.map((v) => v.id));
    return db.reports.filter((r) => {
      if (!ids.has(r.vehicleId)) return false;
      if (rubroFilter !== 'Todos' && !r.rubros.includes(rubroFilter)) return false;
      return true;
    });
  }, [db.reports, vehiclesForBrandChart, rubroFilter]);

  const reportsForRubroChart = useMemo(() => {
    const ids = new Set(vehiclesForRubroChart.map((v) => v.id));
    return db.reports.filter((r) => ids.has(r.vehicleId));
  }, [db.reports, vehiclesForRubroChart]);

  // Reports filtered by ALL active filters (Type, Locality, Brand, Model, Rubro)
  const fullyFilteredReports = useMemo(() => {
    return reportsForRubroChart.filter((r) => {
      if (rubroFilter !== 'Todos' && !r.rubros.includes(rubroFilter)) return false;
      return true;
    });
  }, [reportsForRubroChart, rubroFilter]);

  // ============================================================================
  // 1. INDICADOR DE CONVERSIÓN DE PRESUPUESTOS A REPORTE FINAL (ACEPTADOS)
  // ============================================================================
  const budgetConversionMetrics = useMemo(() => {
    const allowedVehicleIds = new Set(vehiclesForRubroChart.map((v) => v.id));

    const filteredBudgets = db.budgets.filter((b) => {
      if (!allowedVehicleIds.has(b.vehicleId)) return false;
      if (rubroFilter !== 'Todos' && b.rubroId !== rubroFilter) return false;
      return true;
    });

    const rows = filteredBudgets.map((budget) => {
      // Find a matching final WorkReport (same vehicle, created on or after budget.date, prioritizing matching rubroId)
      const candidateReports = db.reports
        .filter((r) => r.vehicleId === budget.vehicleId && r.date >= budget.date)
        .sort((a, b) => a.date.localeCompare(b.date));

      const matchedReport: WorkReport | undefined =
        candidateReports.find((r) => !budget.rubroId || r.rubros.includes(budget.rubroId)) ||
        candidateReports[0];

      // A budget reached a final report / was accepted if status === 'Aprobado' OR a final WorkReport was emitted for it
      const isConvertedToReport = budget.status === 'Aprobado' || Boolean(matchedReport);
      const isRejected = !isConvertedToReport && budget.status === 'Rechazado';
      const isPending = !isConvertedToReport && !isRejected;

      const client = db.clients.find((c) => c.id === budget.clientId);
      const vehicle = db.vehicles.find((v) => v.id === budget.vehicleId);
      const rubroName =
        db.settings.rubros.find((r) => r.id === budget.rubroId)?.name || 'General';

      return {
        budget,
        matchedReport,
        isConvertedToReport,
        isRejected,
        isPending,
        clientName: client?.name || 'Cliente',
        vehicleLabel: vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.plate})` : 'Vehículo',
        rubroName,
        realizedAmount: matchedReport ? matchedReport.totalCost : isConvertedToReport ? budget.total : 0,
      };
    });

    const totalCount = rows.length;
    const convertedRows = rows.filter((r) => r.isConvertedToReport);
    const pendingRows = rows.filter((r) => r.isPending);
    const rejectedRows = rows.filter((r) => r.isRejected);

    const convertedCount = convertedRows.length;
    const pendingCount = pendingRows.length;
    const rejectedCount = rejectedRows.length;

    const conversionRatePct = totalCount > 0 ? Math.round((convertedCount / totalCount) * 1000) / 10 : 0;
    const rejectionRatePct = totalCount > 0 ? Math.round((rejectedCount / totalCount) * 1000) / 10 : 0;
    const pendingRatePct =
      totalCount > 0 ? Math.max(0, Math.round((100 - conversionRatePct - rejectionRatePct) * 10) / 10) : 0;

    const totalBudgetedAmount = rows.reduce((acc, r) => acc + r.budget.total, 0);
    const convertedBudgetedAmount = convertedRows.reduce((acc, r) => acc + r.budget.total, 0);
    const convertedFinalReportAmount = convertedRows.reduce((acc, r) => acc + r.realizedAmount, 0);
    const pendingAmount = pendingRows.reduce((acc, r) => acc + r.budget.total, 0);
    const rejectedAmount = rejectedRows.reduce((acc, r) => acc + r.budget.total, 0);

    const amountConversionPct =
      totalBudgetedAmount > 0
        ? Math.round((convertedBudgetedAmount / totalBudgetedAmount) * 1000) / 10
        : 0;

    return {
      rows,
      totalCount,
      convertedCount,
      pendingCount,
      rejectedCount,
      conversionRatePct,
      rejectionRatePct,
      pendingRatePct,
      totalBudgetedAmount,
      convertedBudgetedAmount,
      convertedFinalReportAmount,
      pendingAmount,
      rejectedAmount,
      amountConversionPct,
    };
  }, [db.budgets, db.reports, db.clients, db.vehicles, db.settings.rubros, vehiclesForRubroChart, rubroFilter]);

  // ============================================================================
  // 2. DIAGRAMA DE PARETO (80/20): SERVICIOS REALIZADOS VS. FACTURACIÓN
  // ============================================================================
  const rubroChartData: RubroChartDatum[] = useMemo(() => {
    const counts = new Map<string, RubroChartDatum>();
    for (const r of enabledRubros) {
      counts.set(r.id, {
        id: r.id,
        fullName: r.name,
        name: r.name.length > 22 ? `${r.name.slice(0, 20)}…` : r.name,
        trabajos: 0,
        facturado: 0,
      });
    }
    for (const rep of reportsForRubroChart) {
      const share = rep.rubros.length > 0 ? rep.totalCost / rep.rubros.length : rep.totalCost;
      for (const rid of rep.rubros) {
        const cfg = db.settings.rubros.find((x) => x.id === rid);
        const fullName = cfg?.name || rid;
        const curr = counts.get(rid) || {
          id: rid,
          fullName,
          name: fullName.length > 22 ? `${fullName.slice(0, 20)}…` : fullName,
          trabajos: 0,
          facturado: 0,
        };
        curr.trabajos += 1;
        curr.facturado += Math.round(share);
        counts.set(rid, curr);
      }
    }
    return Array.from(counts.values())
      .filter((d) => d.trabajos > 0)
      .sort((a, b) => b.trabajos - a.trabajos);
  }, [enabledRubros, db.settings.rubros, reportsForRubroChart]);

  const paretoData = useMemo(() => {
    // Sort rubros by revenue descending for standard 80/20 Pareto analysis
    const sortedByRevenue = [...rubroChartData].sort(
      (a, b) => b.facturado - a.facturado || b.trabajos - a.trabajos
    );
    const totalRevenue = sortedByRevenue.reduce((sum, item) => sum + item.facturado, 0);
    const totalServices = sortedByRevenue.reduce((sum, item) => sum + item.trabajos, 0);

    let runningRevenue = 0;
    const items: ParetoRubroDatum[] = sortedByRevenue.map((item, idx) => {
      const prevCumPct = totalRevenue > 0 ? (runningRevenue / totalRevenue) * 100 : 0;
      runningRevenue += item.facturado;
      const cumPct = totalRevenue > 0 ? Math.min(100, Math.round((runningRevenue / totalRevenue) * 1000) / 10) : 0;
      const sharePct = totalRevenue > 0 ? Math.round((item.facturado / totalRevenue) * 1000) / 10 : 0;
      const serviceSharePct = totalServices > 0 ? Math.round((item.trabajos / totalServices) * 1000) / 10 : 0;
      const avgTicket = item.trabajos > 0 ? Math.round(item.facturado / item.trabajos) : 0;

      // Zone A = rubros contributing up to the 80% threshold (at least the #1 rubro)
      let zone: 'A' | 'B' | 'C' = 'C';
      if (idx === 0 || prevCumPct < 80) {
        zone = 'A';
      } else if (prevCumPct < 95) {
        zone = 'B';
      }

      return {
        ...item,
        sharePct,
        serviceSharePct,
        cumPct,
        avgTicket,
        zone,
      };
    });

    const zoneAItems = items.filter((i) => i.zone === 'A');
    const zoneARevenueShare = zoneAItems.reduce((s, i) => s + i.sharePct, 0);
    const zoneAServiceShare = zoneAItems.reduce((s, i) => s + i.serviceSharePct, 0);

    return {
      items,
      totalRevenue,
      totalServices,
      zoneACount: zoneAItems.length,
      zoneARevenueShare: Math.min(100, Math.round(zoneARevenueShare * 10) / 10),
      zoneAServiceShare: Math.min(100, Math.round(zoneAServiceShare * 10) / 10),
    };
  }, [rubroChartData]);

  // ============================================================================
  // 3. EVOLUCIÓN TEMPORAL, COMPARATIVA INTERANUAL Y ESTACIONALIDAD
  // ============================================================================
  const temporalAnalysis = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0..11

    // Helper: count real services (interventions matching current filters) in a given year & month (and optional weekIndex 0..3)
    const countRealServicesInBucket = (
      targetYear: number,
      targetMonth0: number,
      weekBucket?: number
    ): { services: number; revenue: number } => {
      let services = 0;
      let revenue = 0;

      for (const rep of fullyFilteredReports) {
        const parts = rep.date.split('-').map(Number);
        if (parts.length < 3) continue;
        const [y, m, d] = parts;
        if (y !== targetYear || m - 1 !== targetMonth0) continue;

        if (weekBucket !== undefined) {
          const repWeek = Math.min(3, Math.floor((d - 1) / 7));
          if (repWeek !== weekBucket) continue;
        }

        // Count services: if a specific rubroFilter is selected, count 1 service for that specialty;
        // otherwise count the number of technical rubros performed in that work report (minimum 1)
        const serviceCount = rubroFilter !== 'Todos' ? 1 : Math.max(1, rep.rubros.length);
        const shareFactor =
          rubroFilter !== 'Todos' && rep.rubros.length > 0 ? 1 / rep.rubros.length : 1;

        services += serviceCount;
        revenue += Math.round(rep.totalCost * shareFactor);
      }

      return { services, revenue };
    };

    const points: TemporalPoint[] = [];

    // Scale factor if brand or locality filter is active so reference data scales proportionally
    const vehicleScaleFactor =
      db.vehicles.length > 0
        ? Math.max(0.25, vehiclesForRubroChart.length / db.vehicles.length)
        : 1;

    if (temporalPeriod === 'mes_actual') {
      // 4 weekly buckets inside the current month
      const weekRanges = ['Sem 1 (1–7)', 'Sem 2 (8–14)', 'Sem 3 (15–21)', 'Sem 4 (22–Fin)'];
      const season = getSouthernSeason(currentMonth);

      for (let w = 0; w < 4; w++) {
        const realCurr = countRealServicesInBucket(currentYear, currentMonth, w);
        const realPrev = countRealServicesInBucket(currentYear - 1, currentMonth, w);
        const realTwo = countRealServicesInBucket(currentYear - 2, currentMonth, w);

        const refMonthCurr = includeSeasonalReference
          ? Math.max(1, Math.round((getReferenceSeasonalServices(rubroFilter, currentMonth, 0) * vehicleScaleFactor) / 4))
          : 0;
        const refMonthPrev = includeSeasonalReference
          ? Math.max(1, Math.round((getReferenceSeasonalServices(rubroFilter, currentMonth, 1) * vehicleScaleFactor) / 4))
          : 0;
        const refMonthTwo = includeSeasonalReference
          ? Math.max(1, Math.round((getReferenceSeasonalServices(rubroFilter, currentMonth, 2) * vehicleScaleFactor) / 4))
          : 0;

        points.push({
          label: `Sem ${w + 1}`,
          fullLabel: `${weekRanges[w]} de ${MONTH_NAMES_FULL[currentMonth]}`,
          season,
          actual: realCurr.services + refMonthCurr,
          prevYear: realPrev.services + refMonthPrev,
          twoYearsAgo: realTwo.services + refMonthTwo,
          facturadoActual: realCurr.revenue + refMonthCurr * 85000,
        });
      }
    } else {
      // Determine list of (yearOffsetFromCurrent, monthIndex0) buckets
      const monthBuckets: { month0: number; yearForActual: number }[] = [];

      if (temporalPeriod === 'trimestre') {
        for (let offset = 2; offset >= 0; offset--) {
          const d = new Date(currentYear, currentMonth - offset, 1);
          monthBuckets.push({ month0: d.getMonth(), yearForActual: d.getFullYear() });
        }
      } else if (temporalPeriod === 'semestre') {
        for (let offset = 5; offset >= 0; offset--) {
          const d = new Date(currentYear, currentMonth - offset, 1);
          monthBuckets.push({ month0: d.getMonth(), yearForActual: d.getFullYear() });
        }
      } else {
        // 'anio_actual': 12 months (Ene..Dic) of currentYear so the entire seasonal curve is crystal clear
        for (let m = 0; m < 12; m++) {
          monthBuckets.push({ month0: m, yearForActual: currentYear });
        }
      }

      for (const b of monthBuckets) {
        const realCurr = countRealServicesInBucket(b.yearForActual, b.month0);
        const realPrev = countRealServicesInBucket(b.yearForActual - 1, b.month0);
        const realTwo = countRealServicesInBucket(b.yearForActual - 2, b.month0);

        const refCurr = includeSeasonalReference
          ? Math.round(getReferenceSeasonalServices(rubroFilter, b.month0, 0) * vehicleScaleFactor)
          : 0;
        const refPrev = includeSeasonalReference
          ? Math.round(getReferenceSeasonalServices(rubroFilter, b.month0, 1) * vehicleScaleFactor)
          : 0;
        const refTwo = includeSeasonalReference
          ? Math.round(getReferenceSeasonalServices(rubroFilter, b.month0, 2) * vehicleScaleFactor)
          : 0;

        points.push({
          label: MONTH_NAMES_SHORT[b.month0],
          fullLabel: `${MONTH_NAMES_FULL[b.month0]} (${getSouthernSeason(b.month0)})`,
          season: getSouthernSeason(b.month0),
          actual: realCurr.services + refCurr,
          prevYear: realPrev.services + refPrev,
          twoYearsAgo: realTwo.services + refTwo,
          facturadoActual: realCurr.revenue + refCurr * 85000,
        });
      }
    }

    // Also compute full-year seasonal breakdown (Verano, Otoño, Invierno, Primavera) for the active filter
    const seasonsOrder: ('Verano' | 'Otoño' | 'Invierno' | 'Primavera')[] = [
      'Verano',
      'Otoño',
      'Invierno',
      'Primavera',
    ];
    const seasonMonthsLabel: Record<'Verano' | 'Otoño' | 'Invierno' | 'Primavera', string> = {
      Verano: 'Dic · Ene · Feb',
      Otoño: 'Mar · Abr · May',
      Invierno: 'Jun · Jul · Ago',
      Primavera: 'Sep · Oct · Nov',
    };

    const seasonTotals = new Map<
      'Verano' | 'Otoño' | 'Invierno' | 'Primavera',
      { actual: number; prevYear: number }
    >();
    for (const s of seasonsOrder) {
      seasonTotals.set(s, { actual: 0, prevYear: 0 });
    }

    for (let m = 0; m < 12; m++) {
      const s = getSouthernSeason(m);
      const currNode = seasonTotals.get(s)!;
      const realCurr = countRealServicesInBucket(currentYear, m).services;
      const realPrev = countRealServicesInBucket(currentYear - 1, m).services;

      const refCurr = includeSeasonalReference
        ? Math.round(getReferenceSeasonalServices(rubroFilter, m, 0) * vehicleScaleFactor)
        : 0;
      const refPrev = includeSeasonalReference
        ? Math.round(getReferenceSeasonalServices(rubroFilter, m, 1) * vehicleScaleFactor)
        : 0;

      currNode.actual += realCurr + refCurr;
      currNode.prevYear += realPrev + refPrev;
    }

    const totalAnnualActual = Array.from(seasonTotals.values()).reduce((sum, v) => sum + v.actual, 0);

    const seasonalCards = seasonsOrder.map((season) => {
      const node = seasonTotals.get(season)!;
      const sharePct =
        totalAnnualActual > 0 ? Math.round((node.actual / totalAnnualActual) * 1000) / 10 : 0;
      const yoyPct =
        node.prevYear > 0
          ? Math.round(((node.actual - node.prevYear) / node.prevYear) * 1000) / 10
          : 0;

      return {
        season,
        monthsLabel: seasonMonthsLabel[season],
        actual: node.actual,
        prevYear: node.prevYear,
        sharePct,
        yoyPct,
      };
    });

    const peakSeason = [...seasonalCards].sort((a, b) => b.actual - a.actual)[0];
    const lowSeason = [...seasonalCards].sort((a, b) => a.actual - b.actual)[0];

    const totalPeriodActual = points.reduce((s, p) => s + p.actual, 0);
    const totalPeriodPrevYear = points.reduce((s, p) => s + p.prevYear, 0);
    const totalPeriodTwoYears = points.reduce((s, p) => s + p.twoYearsAgo, 0);
    const periodYoYPct =
      totalPeriodPrevYear > 0
        ? Math.round(((totalPeriodActual - totalPeriodPrevYear) / totalPeriodPrevYear) * 1000) / 10
        : 0;

    return {
      currentYear,
      points,
      seasonalCards,
      peakSeason,
      lowSeason,
      totalPeriodActual,
      totalPeriodPrevYear,
      totalPeriodTwoYears,
      periodYoYPct,
    };
  }, [
    fullyFilteredReports,
    rubroFilter,
    temporalPeriod,
    includeSeasonalReference,
    db.vehicles.length,
    vehiclesForRubroChart.length,
  ]);

  // ============================================================================
  // 4. DESGLOSE DE INTERVENCIONES TÉCNICAS Y TEMÁTICAS REALIZADAS
  // ============================================================================
  const technicalInterventionsAnalytics = useMemo(() => {
    const rubroMap = new Map<
      string,
      {
        name: string;
        itemMap: Map<string, { category: string; label: string }>;
      }
    >();

    for (const r of db.settings.rubros) {
      const itemMap = new Map<string, { category: string; label: string }>();
      for (const tpl of r.checklist || []) {
        itemMap.set(tpl.id, {
          category: tpl.category || r.name,
          label: tpl.label,
        });
      }
      rubroMap.set(r.id, { name: r.name, itemMap });
    }

    const categoriesMap = new Map<
      string,
      {
        key: string;
        category: string;
        rubroId: string;
        rubroName: string;
        total: number;
        okCount: number;
        attentionCount: number;
        replacedCount: number;
      }
    >();

    const actionsMap = new Map<
      string,
      {
        key: string;
        itemId: string;
        label: string;
        category: string;
        rubroId: string;
        rubroName: string;
        total: number;
        okCount: number;
        attentionCount: number;
        replacedCount: number;
      }
    >();

    let totalInterventions = 0;

    for (const rep of fullyFilteredReports) {
      for (const item of rep.checklist || []) {
        if (!item.status || item.status === 'N/A') continue;
        if (rubroFilter !== 'Todos' && item.rubroId !== rubroFilter) continue;

        const rMeta = rubroMap.get(item.rubroId);
        const tplMeta = rMeta?.itemMap.get(item.itemId);
        const rubroName = rMeta?.name || item.rubroId;
        const category = tplMeta?.category || `📋 ${rubroName}`;
        const label = tplMeta?.label || item.label;

        totalInterventions += 1;

        const catKey = `${item.rubroId}::${category}`;
        const catNode = categoriesMap.get(catKey) || {
          key: catKey,
          category,
          rubroId: item.rubroId,
          rubroName,
          total: 0,
          okCount: 0,
          attentionCount: 0,
          replacedCount: 0,
        };
        catNode.total += 1;
        if (item.status === 'OK') catNode.okCount += 1;
        else if (item.status === 'Atención') catNode.attentionCount += 1;
        else if (item.status === 'Reemplazado') catNode.replacedCount += 1;
        categoriesMap.set(catKey, catNode);

        const actKey = `${item.rubroId}::${item.itemId || label}`;
        const actNode = actionsMap.get(actKey) || {
          key: actKey,
          itemId: item.itemId,
          label,
          category,
          rubroId: item.rubroId,
          rubroName,
          total: 0,
          okCount: 0,
          attentionCount: 0,
          replacedCount: 0,
        };
        actNode.total += 1;
        if (item.status === 'OK') actNode.okCount += 1;
        else if (item.status === 'Atención') actNode.attentionCount += 1;
        else if (item.status === 'Reemplazado') actNode.replacedCount += 1;
        actionsMap.set(actKey, actNode);
      }
    }

    const categories = Array.from(categoriesMap.values()).sort((a, b) => b.total - a.total);
    const actions = Array.from(actionsMap.values()).sort((a, b) => b.total - a.total);

    return {
      totalInterventions,
      categories,
      actions,
    };
  }, [fullyFilteredReports, db.settings.rubros, rubroFilter]);

  // Hierarchical Brand -> Models breakdown for left interactive chart
  const brandChartHierarchy = useMemo(() => {
    const map = new Map<
      string,
      {
        brand: string;
        vehiclesCount: number;
        reportsCount: number;
        revenue: number;
        models: Map<
          string,
          { model: string; type: VehicleType; vehiclesCount: number; reportsCount: number; revenue: number }
        >;
      }
    >();

    for (const v of vehiclesForBrandChart) {
      const vReports = reportsForBrandChart.filter((r) => r.vehicleId === v.id);
      const vRev = vReports.reduce((s, r) => s + r.totalCost, 0);

      const brandNode = map.get(v.brand) || {
        brand: v.brand,
        vehiclesCount: 0,
        reportsCount: 0,
        revenue: 0,
        models: new Map(),
      };
      brandNode.vehiclesCount += 1;
      brandNode.reportsCount += vReports.length;
      brandNode.revenue += vRev;

      const modelNode = brandNode.models.get(v.model) || {
        model: v.model,
        type: v.type,
        vehiclesCount: 0,
        reportsCount: 0,
        revenue: 0,
      };
      modelNode.vehiclesCount += 1;
      modelNode.reportsCount += vReports.length;
      modelNode.revenue += vRev;

      brandNode.models.set(v.model, modelNode);
      map.set(v.brand, brandNode);
    }

    return Array.from(map.values())
      .map((b) => ({
        ...b,
        models: Array.from(b.models.values()).sort((a, b2) => b2.vehiclesCount - a.vehiclesCount),
      }))
      .sort((a, b) => b.vehiclesCount - a.vehiclesCount);
  }, [vehiclesForBrandChart, reportsForBrandChart]);

  // Table hierarchy reflects ALL active filters (including selected Brand & Model)
  const tableBrandHierarchy = useMemo(() => {
    return brandChartHierarchy
      .filter((b) => brandFilter === 'Todas' || b.brand === brandFilter)
      .map((b) => ({
        ...b,
        models: b.models.filter((m) => modelFilter === 'Todos' || m.model === modelFilter),
      }))
      .filter((b) => b.models.length > 0);
  }, [brandChartHierarchy, brandFilter, modelFilter]);

  const maxBrandCount = Math.max(1, ...brandChartHierarchy.map((b) => b.vehiclesCount));

  const handleToggleBrandSelection = (brand: string) => {
    if (brandFilter === brand && modelFilter === 'Todos') {
      setBrandFilter('Todas');
      setModelFilter('Todos');
    } else {
      setBrandFilter(brand);
      setModelFilter('Todos');
      setExpandedBrands((prev) => ({ ...prev, [brand]: true }));
    }
  };

  const handleToggleModelSelection = (brand: string, model: string) => {
    if (brandFilter === brand && modelFilter === model) {
      setModelFilter('Todos');
    } else {
      setBrandFilter(brand);
      setModelFilter(model);
      setExpandedBrands((prev) => ({ ...prev, [brand]: true }));
    }
  };

  const handleToggleRubroSelection = (rubroId: string) => {
    setRubroFilter((prev) => (prev === rubroId ? 'Todos' : rubroId));
  };

  const handleQuickApproveBudget = (budget: Budget) => {
    updateDb((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) =>
        b.id === budget.id ? { ...b, status: 'Aprobado' } : b
      ),
    }));
    notify('success', `Presupuesto ${budget.number} marcado como Aprobado.`);
  };

  const resetFilters = () => {
    setTypeFilter('Todos');
    setBrandFilter('Todas');
    setModelFilter('Todos');
    setRubroFilter('Todos');
    setLocalityFilter('Todas');
    setExpandedBrands({});
  };

  return (
    <div className="space-y-6">
      {/* Cascading Filters Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[120px]">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tipo
            </label>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'Todos' | VehicleType);
                setBrandFilter('Todas');
                setModelFilter('Todos');
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="Todos">Todos</option>
              <option value="Auto">Auto</option>
              <option value="Moto">Moto</option>
            </select>
          </div>

          <div className="min-w-[140px]">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Marca
            </label>
            <select
              value={brandFilter}
              onChange={(e) => {
                const nextBrand = e.target.value;
                setBrandFilter(nextBrand);
                setModelFilter('Todos');
                if (nextBrand !== 'Todas') {
                  setExpandedBrands((prev) => ({ ...prev, [nextBrand]: true }));
                }
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="Todas">Todas</option>
              {availableBrands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[150px]">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Modelo
            </label>
            <select
              value={modelFilter}
              onChange={(e) => setModelFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="Todos">Todos</option>
              {availableModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[170px] flex-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Rubro / Especialidad
            </label>
            <select
              value={rubroFilter}
              onChange={(e) => setRubroFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="Todos">Todos los rubros</option>
              {enabledRubros.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[160px] flex-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Localidad
            </label>
            <select
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="Todas">Todas</option>
              {availableLocalities.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              hasActiveFilters
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Ver Todo</span>
          </button>
        </div>

        {/* Active Cross-Filter Banner */}
        {hasActiveFilters && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">Vista filtrada: </span>
              {[
                typeFilter !== 'Todos' ? `Tipo: ${typeFilter}` : null,
                brandFilter !== 'Todas'
                  ? `Marca: ${brandFilter}${modelFilter !== 'Todos' ? ` (${modelFilter})` : ''}`
                  : null,
                activeRubroName ? `Rubro: ${activeRubroName}` : null,
                localityFilter !== 'Todas' ? `Localidad: ${localityFilter}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restablecer vista y ver todo</span>
            </button>
          </div>
        )}
      </div>

      {/* ==========================================================================
          NUEVO 1: INDICADOR DE CONVERSIÓN DE PRESUPUESTOS A REPORTE FINAL (OT)
         ========================================================================== */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>Efectividad Comercial del Taller</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Conversión de Presupuestos a Reporte Técnico Final (Aceptados por el Cliente)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Mide cuántos presupuestos emitidos fueron aprobados por el cliente y se transformaron en una Orden de Trabajo / Reporte Final.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowBudgetDetails((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            {showBudgetDetails ? (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-amber-600" />
                <span>Ocultar trazabilidad</span>
              </>
            ) : (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-amber-600" />
                <span>Ver detalle de presupuestos ({budgetConversionMetrics.totalCount})</span>
              </>
            )}
          </button>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
          {/* Card 1: Emitidos */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>Presupuestos Emitidos</span>
              <Layers className="h-4 w-4 text-slate-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-extrabold font-mono text-slate-900 dark:text-white">
                {budgetConversionMetrics.totalCount}
              </span>
              <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                {formatCurrency(budgetConversionMetrics.totalBudgetedAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              100% cotizado bajo los filtros actuales
            </p>
          </div>

          {/* Card 2: Aceptados / Reporte Final */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <span>Llegaron a Reporte Final</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                  {budgetConversionMetrics.convertedCount}
                </span>
                <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold font-mono text-white">
                  {budgetConversionMetrics.conversionRatePct}%
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-800 dark:text-emerald-300">
                {formatCurrency(budgetConversionMetrics.convertedFinalReportAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              Aceptados por el cliente ({budgetConversionMetrics.amountConversionPct}% del monto cotizado)
            </p>
          </div>

          {/* Card 3: En Evaluación / Pendientes */}
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-800 dark:text-amber-300">
              <span>En Espera de Respuesta</span>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-amber-700 dark:text-amber-300">
                  {budgetConversionMetrics.pendingCount}
                </span>
                <span className="text-xs font-mono font-semibold text-amber-800 dark:text-amber-300">
                  ({budgetConversionMetrics.pendingRatePct}%)
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-amber-800 dark:text-amber-300">
                {formatCurrency(budgetConversionMetrics.pendingAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-amber-800/80 dark:text-amber-300/80">
              Enviados o en borrador sin OT asociada aún
            </p>
          </div>

          {/* Card 4: Rechazados */}
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-rose-800 dark:text-rose-300">
              <span>No Aceptados / Rechazados</span>
              <XCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-extrabold font-mono text-rose-700 dark:text-rose-300">
                  {budgetConversionMetrics.rejectedCount}
                </span>
                <span className="text-xs font-mono font-semibold text-rose-800 dark:text-rose-300">
                  ({budgetConversionMetrics.rejectionRatePct}%)
                </span>
              </div>
              <span className="text-xs font-mono font-semibold text-rose-800 dark:text-rose-300">
                {formatCurrency(budgetConversionMetrics.rejectedAmount)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-rose-800/80 dark:text-rose-300/80">
              Presupuestos desestimados por el cliente
            </p>
          </div>
        </div>

        {/* Visual Funnel / Stacked Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Embudo de Aceptación Comercial
            </span>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600 inline-block" />
                Aceptados / Con Reporte Final: {budgetConversionMetrics.conversionRatePct}%
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500 inline-block" />
                En Espera: {budgetConversionMetrics.pendingRatePct}%
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500 inline-block" />
                Rechazados: {budgetConversionMetrics.rejectionRatePct}%
              </span>
            </div>
          </div>

          <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            {budgetConversionMetrics.totalCount > 0 ? (
              <>
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${budgetConversionMetrics.conversionRatePct}%` }}
                  title={`Aceptados / Con Reporte Final: ${budgetConversionMetrics.conversionRatePct}%`}
                />
                <div
                  className="h-full bg-amber-500 transition-all"
                  style={{ width: `${budgetConversionMetrics.pendingRatePct}%` }}
                  title={`En espera: ${budgetConversionMetrics.pendingRatePct}%`}
                />
                <div
                  className="h-full bg-rose-500 transition-all"
                  style={{ width: `${budgetConversionMetrics.rejectionRatePct}%` }}
                  title={`Rechazados: ${budgetConversionMetrics.rejectionRatePct}%`}
                />
              </>
            ) : (
              <div className="h-full w-full bg-slate-200 dark:bg-slate-800" />
            )}
          </div>
        </div>

        {/* Collapsible Traceability Table: Budget -> Final WorkReport */}
        {showBudgetDetails && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-2 px-3">Presupuesto</th>
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-3">Cliente / Vehículo</th>
                  <th className="py-2 px-3">Rubro</th>
                  <th className="py-2 px-3 text-right">Cotizado</th>
                  <th className="py-2 px-3">Estado Cliente</th>
                  <th className="py-2 px-3">Reporte Final (OT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {budgetConversionMetrics.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      No hay presupuestos registrados para los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  budgetConversionMetrics.rows.map((row) => (
                    <tr key={row.budget.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-mono font-bold text-slate-900 dark:text-white">
                        {row.budget.number}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-400">
                        {formatDateES(row.budget.date)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{row.clientName}</div>
                        <div className="text-[11px] text-slate-500">{row.vehicleLabel}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{row.rubroName}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(row.budget.total)}
                      </td>
                      <td className="py-2 px-3">
                        {row.isConvertedToReport ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Aceptado
                          </span>
                        ) : row.isRejected ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:text-rose-300">
                            <XCircle className="h-3 w-3" />
                            Rechazado
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                              <Clock className="h-3 w-3" />
                              {row.budget.status}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleQuickApproveBudget(row.budget)}
                              className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                              title="Marcar como aceptado por el cliente"
                            >
                              Marcar Aprobado
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3">
                        {row.matchedReport ? (
                          <div className="text-[11px]">
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                              {row.matchedReport.number}
                            </span>{' '}
                            <span className="text-slate-500">({formatDateES(row.matchedReport.date)})</span>
                            <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              Facturado: {formatCurrency(row.matchedReport.totalCost)}
                            </div>
                          </div>
                        ) : row.isConvertedToReport ? (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            Aprobado ({formatCurrency(row.budget.total)})
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Sin reporte final aún</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ==========================================================================
          NUEVO 2: DIAGRAMA DE PARETO (80/20) — SERVICIOS REALIZADOS VS. FACTURACIÓN
         ========================================================================== */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
              <Award className="h-3.5 w-3.5" />
              <span>Ley de Pareto 80/20 Aplicada al Taller</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Curva de Pareto: Servicios Técnicos Realizados vs. Facturación Generada
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Identificá qué especialidades concentran el 80% de los ingresos del taller (Zona A) frente al volumen de intervenciones. Tocá cualquier rubro para filtrar todo el tablero.
            </p>
          </div>

          {paretoData.items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5">
                <span className="font-bold text-amber-900 dark:text-amber-200">
                  Zona A ({paretoData.zoneACount} {paretoData.zoneACount === 1 ? 'rubro' : 'rubros'}):
                </span>{' '}
                <span className="text-amber-800 dark:text-amber-300">
                  genera el <strong>{paretoData.zoneARevenueShare}%</strong> de la facturación con el{' '}
                  <strong>{paretoData.zoneAServiceShare}%</strong> de los trabajos
                </span>
              </div>
            </div>
          )}
        </div>

        {paretoData.items.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-600 dark:text-slate-400">
            No hay servicios facturados para construir el diagrama de Pareto con los filtros actuales.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Dual-Axis Pareto Chart (7 cols on XL) */}
            <div className="xl:col-span-7 space-y-2">
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={paretoData.items}
                    margin={{ top: 12, right: 16, left: 10, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      angle={-15}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickFormatter={(v: number) =>
                        v >= 1000000
                          ? `$${(v / 1000000).toFixed(1)}M`
                          : v >= 1000
                          ? `$${Math.round(v / 1000)}k`
                          : `$${v}`
                      }
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: '#059669' }}
                      tickFormatter={(v: number) => `${v}%`}
                    />
                    <Tooltip
                      formatter={(
                        value: unknown,
                        name: unknown,
                        item: { payload?: ParetoRubroDatum }
                      ) => {
                        const p = item.payload;
                        if (name === 'cumPct' || name === '% Acumulado Facturación') {
                          return [`${value}% acumulado (Zona ${p?.zone || 'A'})`, 'Curva de Pareto'];
                        }
                        return [
                          `${formatCurrency(Number(value) || 0)} (${p?.sharePct || 0}% del total) · ${
                            p?.trabajos || 0
                          } serv. · Ticket prom.: ${formatCurrency(p?.avgTicket || 0)}`,
                          p?.fullName || 'Facturación',
                        ];
                      }}
                      contentStyle={{
                        borderRadius: '8px',
                        borderColor: '#cbd5e1',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine
                      yAxisId="right"
                      y={80}
                      stroke="#e11d48"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                      label={{
                        value: 'Corte 80% Pareto',
                        position: 'insideTopRight',
                        fill: '#e11d48',
                        fontSize: 10,
                      }}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="facturado"
                      name="Facturación ($)"
                      radius={[6, 6, 0, 0]}
                      cursor="pointer"
                      onClick={(barData) => {
                        const clickedId =
                          (barData as unknown as { id?: string; payload?: ParetoRubroDatum })?.id ||
                          (barData as unknown as { payload?: ParetoRubroDatum })?.payload?.id;
                        if (clickedId) handleToggleRubroSelection(clickedId);
                      }}
                    >
                      {paretoData.items.map((entry) => {
                        const isSelected = rubroFilter === entry.id;
                        const isDimmed = rubroFilter !== 'Todos' && !isSelected;
                        const zoneColor =
                          entry.zone === 'A'
                            ? '#d97706'
                            : entry.zone === 'B'
                            ? '#0284c7'
                            : '#64748b';
                        return (
                          <Cell
                            key={entry.id}
                            fill={isSelected ? '#b45309' : zoneColor}
                            fillOpacity={isDimmed ? 0.35 : 0.92}
                          />
                        );
                      })}
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="cumPct"
                      name="% Acumulado Facturación"
                      stroke="#059669"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: '#059669', strokeWidth: 1.5, stroke: '#ffffff' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 px-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-600 inline-block" />
                    Zona A (Vitales ~80% caja)
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-sky-600 inline-block" />
                    Zona B (Importantes ~15%)
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-sm bg-slate-500 inline-block" />
                    Zona C (Complementarios ~5%)
                  </span>
                </div>
                <span className="font-mono">
                  Total Analizado: {paretoData.totalServices} serv. · {formatCurrency(paretoData.totalRevenue)}
                </span>
              </div>
            </div>

            {/* Companion Pareto Table: Services vs. Revenue vs. Ticket Promedio (5 cols on XL) */}
            <div className="xl:col-span-5 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 font-bold text-slate-700 dark:text-slate-300">
                    <th className="py-2 px-2.5">Rubro</th>
                    <th className="py-2 px-2 text-right">Serv.</th>
                    <th className="py-2 px-2 text-right">Facturación</th>
                    <th className="py-2 px-2 text-right">% Acum.</th>
                    <th className="py-2 px-2 text-center">ABC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {paretoData.items.map((item) => {
                    const isSelected = rubroFilter === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => handleToggleRubroSelection(item.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-amber-50 dark:bg-amber-950/30 font-semibold'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                        title="Tocá para filtrar todos los gráficos por este rubro"
                      >
                        <td className="py-2 px-2.5 text-slate-900 dark:text-white">
                          <div className="truncate max-w-[165px]" title={item.fullName}>
                            {item.fullName}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            Ticket prom: {formatCurrency(item.avgTicket)}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          <div>{item.trabajos}</div>
                          <div className="text-[10px] text-slate-500">{item.serviceSharePct}%</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          <div className="font-semibold">{formatCurrency(item.facturado)}</div>
                          <div className="text-[10px] text-slate-500">{item.sharePct}%</div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {item.cumPct}%
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span
                            className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 text-[10px] font-bold font-mono ${
                              item.zone === 'A'
                                ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300'
                                : item.zone === 'B'
                                ? 'bg-sky-100 text-sky-900 dark:bg-sky-950/80 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {item.zone}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ==========================================================================
          NUEVO 3: EVOLUCIÓN TEMPORAL, COMPARATIVA INTERANUAL Y ESTACIONALIDAD
         ========================================================================== */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 mb-1">
              <CalendarRange className="h-3.5 w-3.5" />
              <span>Estacionalidad y Comparativa Interanual</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Evolución Temporal de Servicios Técnicos ({activeRubroName || 'Todos los Rubros'})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Analizá la demanda por mes en curso, trimestre, semestre o año completo y comparala contra años anteriores para detectar picos de verano o invierno (ej. Aire Acondicionado vs. Calefacción/Baterías).
            </p>
          </div>

          {/* Period Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 p-1">
            {(
              [
                { id: 'mes_actual', label: 'Mes en curso' },
                { id: 'trimestre', label: 'Trimestre' },
                { id: 'semestre', label: 'Semestre' },
                { id: 'anio_actual', label: 'Año en curso' },
              ] as { id: TemporalPeriod; label: string }[]
            ).map((p) => {
              const active = temporalPeriod === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTemporalPeriod(p.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Specialty Pills + Year Comparison Checkboxes */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          {/* Quick Specialty Focus Chips for Seasonality Inspection */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mr-1">
              Especialidad:
            </span>
            <button
              type="button"
              onClick={() => setRubroFilter('Todos')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                rubroFilter === 'Todos'
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-500'
              }`}
            >
              Todos los rubros
            </button>
            {seasonalRubrosList.map((r) => {
              const isSelected = rubroFilter === r.id;
              const isClimate = r.id === 'aire_acondicionado' || r.id === 'electricidad';
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleToggleRubroSelection(r.id)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-amber-600 text-white'
                      : isClimate
                      ? 'border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200 hover:border-amber-500'
                      : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-500'
                  }`}
                >
                  {r.id === 'aire_acondicionado' && <Sun className="h-3 w-3 text-amber-500 shrink-0" />}
                  {r.id === 'electricidad' && <Snowflake className="h-3 w-3 text-sky-500 shrink-0" />}
                  <span>{r.name}</span>
                </button>
              );
            })}
          </div>

          {/* Year Comparison & Reference Toggles */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 font-semibold text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={comparePrevYear}
                onChange={(e) => setComparePrevYear(e.target.checked)}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>Comparar Año Anterior ({temporalAnalysis.currentYear - 1})</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 font-semibold text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={compareTwoYearsAgo}
                onChange={(e) => setCompareTwoYearsAgo(e.target.checked)}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>Hace 2 Años ({temporalAnalysis.currentYear - 2})</span>
            </label>

            <button
              type="button"
              onClick={() => setIncludeSeasonalReference((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                includeSeasonalReference
                  ? 'border-sky-400 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
              title="Combina tus órdenes reales con curvas históricas estacionales multi-año para visualizar tendencias de verano e invierno"
            >
              <Sparkles className="h-3 w-3 text-sky-600 dark:text-sky-400" />
              <span>
                {includeSeasonalReference
                  ? 'Histórico estacional multi-año: Activo'
                  : 'Ver solo OT cargadas'}
              </span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip for Selected Period & YoY Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Servicios Período Actual ({temporalAnalysis.currentYear})
              </div>
              <div className="text-xl font-extrabold font-mono text-slate-900 dark:text-white">
                {temporalAnalysis.totalPeriodActual} serv.
              </div>
            </div>
            <TrendingUp className="h-5 w-5 text-amber-600" />
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Mismo Período Año Anterior ({temporalAnalysis.currentYear - 1})
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold font-mono text-slate-800 dark:text-slate-200">
                  {temporalAnalysis.totalPeriodPrevYear} serv.
                </span>
                <span
                  className={`text-xs font-mono font-bold ${
                    temporalAnalysis.periodYoYPct >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {temporalAnalysis.periodYoYPct >= 0 ? '+' : ''}
                  {temporalAnalysis.periodYoYPct}% vs. {temporalAnalysis.currentYear - 1}
                </span>
              </div>
            </div>
            <CalendarRange className="h-5 w-5 text-sky-600" />
          </div>

          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 px-3.5 py-2.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                Estación de Mayor Demanda ({activeRubroName || 'General'})
              </div>
              <div className="text-sm font-extrabold text-amber-950 dark:text-amber-200">
                {temporalAnalysis.peakSeason && temporalAnalysis.peakSeason.actual > 0
                  ? `${temporalAnalysis.peakSeason.season} (${temporalAnalysis.peakSeason.monthsLabel}) · ${temporalAnalysis.peakSeason.sharePct}% del año`
                  : 'Sin pico estacional'}
              </div>
            </div>
            <Flame className="h-5 w-5 text-amber-600 shrink-0" />
          </div>
        </div>

        {/* Multi-Year Time-Series Chart */}
        <div className="h-72 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={temporalAnalysis.points}
              margin={{ top: 10, right: 16, left: 4, bottom: 10 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip
                formatter={(value: unknown, name: unknown) => [
                  `${value} servicio(s) técnico(s)`,
                  String(name),
                ]}
                labelFormatter={(_label: unknown, payload: readonly { payload?: TemporalPoint }[]) => {
                  const p = payload?.[0]?.payload;
                  return p ? `${p.fullLabel}` : String(_label);
                }}
                contentStyle={{
                  borderRadius: '8px',
                  borderColor: '#cbd5e1',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar
                dataKey="actual"
                name={`Año en curso (${temporalAnalysis.currentYear})`}
                fill="#d97706"
                radius={[6, 6, 0, 0]}
              />
              {comparePrevYear && (
                <Bar
                  dataKey="prevYear"
                  name={`Año anterior (${temporalAnalysis.currentYear - 1})`}
                  fill="#0284c7"
                  fillOpacity={0.75}
                  radius={[6, 6, 0, 0]}
                />
              )}
              {compareTwoYearsAgo && (
                <Line
                  type="monotone"
                  dataKey="twoYearsAgo"
                  name={`Hace 2 años (${temporalAnalysis.currentYear - 2})`}
                  stroke="#64748b"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3.5, fill: '#64748b' }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* 4 Southern Hemisphere Seasonality Cards (Verano, Otoño, Invierno, Primavera) */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Distribución Estacional en el Año ({activeRubroName || 'Todos los Servicios Técnicos'})
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Tocá un rubro arriba (ej. Aire Acondicionado o Electricidad) para comparar Verano vs. Invierno
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {temporalAnalysis.seasonalCards.map((sc) => {
              const isPeak =
                temporalAnalysis.peakSeason?.season === sc.season && sc.actual > 0;
              const SeasonIcon =
                sc.season === 'Verano'
                  ? Sun
                  : sc.season === 'Invierno'
                  ? Snowflake
                  : sc.season === 'Otoño'
                  ? Leaf
                  : Sparkles;

              return (
                <div
                  key={sc.season}
                  className={`rounded-xl border p-3.5 transition-all ${
                    isPeak
                      ? 'border-amber-500 dark:border-amber-500 bg-amber-50/60 dark:bg-amber-950/25 ring-1 ring-amber-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <SeasonIcon
                        className={`h-4 w-4 ${
                          sc.season === 'Verano'
                            ? 'text-amber-500'
                            : sc.season === 'Invierno'
                            ? 'text-sky-500'
                            : sc.season === 'Otoño'
                            ? 'text-orange-600'
                            : 'text-emerald-500'
                        }`}
                      />
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {sc.season}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        ({sc.monthsLabel})
                      </span>
                    </div>
                    {isPeak && (
                      <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                        Temporada Alta
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <span className="text-xl font-extrabold font-mono text-slate-900 dark:text-white">
                      {sc.actual} serv.
                    </span>
                    <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
                      {sc.sharePct}% del año
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
                    <span>Año ant.: {sc.prevYear} serv.</span>
                    <span
                      className={`font-mono font-semibold ${
                        sc.yoyPct >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {sc.yoyPct >= 0 ? '+' : ''}
                      {sc.yoyPct}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Existing Interactive Cross-Filtered Charts (Parque por Marca & Trabajos por Rubro) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Expandable Horizontal Bars by Brand -> Model (click to filter right chart) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Parque de Vehículos por Marca
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-400">
                Tocá una marca o modelo para filtrar los trabajos por rubro ({vehiclesForBrandChart.length} unidad/es).
              </p>
              {activeRubroName && (
                <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Filtrado por rubro: {activeRubroName}
                </p>
              )}
            </div>
            {brandFilter !== 'Todas' && (
              <button
                type="button"
                onClick={() => {
                  setBrandFilter('Todas');
                  setModelFilter('Todos');
                }}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Todas las marcas</span>
              </button>
            )}
          </div>

          {brandChartHierarchy.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-700 dark:text-slate-400">
              No hay vehículos que coincidan con la selección actual.
            </p>
          ) : (
            <div className="space-y-2.5">
              {brandChartHierarchy.map((b) => {
                const isSelectedBrand = brandFilter === b.brand;
                const isDimmed = brandFilter !== 'Todas' && !isSelectedBrand;
                const isOpen = Boolean(expandedBrands[b.brand]) || isSelectedBrand;
                const pct = Math.round((b.vehiclesCount / maxBrandCount) * 100);

                return (
                  <div
                    key={b.brand}
                    className={`rounded-lg border transition-all overflow-hidden ${
                      isSelectedBrand
                        ? 'border-amber-500 dark:border-amber-500 ring-1 ring-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20'
                        : 'border-slate-200 dark:border-slate-800'
                    } ${isDimmed ? 'opacity-55 hover:opacity-100' : ''}`}
                  >
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedBrands((p) => ({ ...p, [b.brand]: !isOpen }))
                        }
                        aria-label={isOpen ? `Contraer ${b.brand}` : `Desplegar modelos de ${b.brand}`}
                        className="px-2.5 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 text-amber-600" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBrandSelection(b.brand)}
                        title={
                          isSelectedBrand
                            ? 'Clic para quitar filtro de esta marca'
                            : `Filtrar gráficos por marca ${b.brand}`
                        }
                        className="flex-1 py-2.5 pr-3 pl-1 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900 dark:text-white mb-1.5">
                          <span className="truncate">{b.brand}</span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                            {b.vehiclesCount} u. · {b.reportsCount} OT · {formatCurrency(b.revenue)}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isSelectedBrand ? 'bg-amber-500' : 'bg-amber-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2 space-y-1">
                        {b.models.map((m) => {
                          const isSelectedModel = isSelectedBrand && modelFilter === m.model;
                          return (
                            <button
                              key={m.model}
                              type="button"
                              onClick={() => handleToggleModelSelection(b.brand, m.model)}
                              className={`w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                                isSelectedModel
                                  ? 'bg-amber-600 text-white font-semibold'
                                  : 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
                              }`}
                            >
                              <span>
                                {m.model}{' '}
                                <span
                                  className={
                                    isSelectedModel ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  ({m.type})
                                </span>
                              </span>
                              <span className="font-mono tabular-nums font-semibold shrink-0">
                                {m.vehiclesCount} u. · {m.reportsCount} OT · {formatCurrency(m.revenue)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Jobs by Rubro Interactive Bar Chart (click a bar to filter left chart) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Trabajos Realizados por Rubro
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-400">
                Tocá una barra para filtrar el parque de vehículos por ese rubro.
              </p>
              {brandFilter !== 'Todas' && (
                <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Filtrado por: {brandFilter}
                  {modelFilter !== 'Todos' ? ` · ${modelFilter}` : ''}
                </p>
              )}
            </div>
            {rubroFilter !== 'Todos' && (
              <button
                type="button"
                onClick={() => setRubroFilter('Todos')}
                className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 shrink-0 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Todos los rubros</span>
              </button>
            )}
          </div>

          {rubroChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-700 dark:text-slate-400">
              Sin órdenes de trabajo para la selección actual.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rubroChartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={140}
                      tick={{ fontSize: 11, fill: '#64748b' }}
                    />
                    <Tooltip
                      formatter={(value: unknown, _name: unknown, item: { payload?: RubroChartDatum }) => [
                        `${value} trabajo(s) · ${formatCurrency(item.payload?.facturado || 0)}`,
                        item.payload?.fullName || 'Rubro',
                      ]}
                      contentStyle={{
                        borderRadius: '8px',
                        borderColor: '#cbd5e1',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="trabajos"
                      name="Intervenciones"
                      radius={[0, 6, 6, 0]}
                      cursor="pointer"
                      onClick={(barData) => {
                        const clickedId =
                          (barData as unknown as { id?: string; payload?: RubroChartDatum })?.id ||
                          (barData as unknown as { payload?: RubroChartDatum })?.payload?.id;
                        if (clickedId) {
                          handleToggleRubroSelection(clickedId);
                        }
                      }}
                    >
                      {rubroChartData.map((entry) => {
                        const isSelected = rubroFilter === entry.id;
                        const isDimmed = rubroFilter !== 'Todos' && !isSelected;
                        return (
                          <Cell
                            key={entry.id}
                            fill={isSelected ? '#b45309' : '#d97706'}
                            fillOpacity={isDimmed ? 0.35 : 1}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Direct clickable rubro selector buttons for effortless touch selection on mobile */}
              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                {rubroChartData.map((entry) => {
                  const isSelected = rubroFilter === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handleToggleRubroSelection(entry.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isSelected
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200 hover:border-amber-500'
                      }`}
                    >
                      <span>{entry.fullName}</span>
                      <span className={`font-mono ${isSelected ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'}`}>
                        ({entry.trabajos})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Technical Interventions & Thematic Categories Breakdown */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Desglose de Intervenciones Técnicas y Temáticas Realizadas
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-400">
              Análisis automático de las técnicas y categorías temáticas marcadas en los Reportes Digitales (según los filtros activos).
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-bold text-amber-900 dark:text-amber-200">
            Total intervenciones registradas: {technicalInterventionsAnalytics.totalInterventions}
          </span>
        </div>

        {technicalInterventionsAnalytics.totalInterventions === 0 ? (
          <div className="py-8 text-center text-xs text-slate-600 dark:text-slate-400">
            Aún no hay intervenciones técnicas detalladas para los filtros seleccionados.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Top Thematic Categories */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
                Por Temática Principal ({technicalInterventionsAnalytics.categories.length})
              </h4>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {technicalInterventionsAnalytics.categories.map((cat) => {
                  const pct =
                    technicalInterventionsAnalytics.totalInterventions > 0
                      ? Math.round((cat.total / technicalInterventionsAnalytics.totalInterventions) * 1000) / 10
                      : 0;
                  return (
                    <div
                      key={cat.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5"
                    >
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{cat.category}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{cat.rubroName}</div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <span className="font-bold text-slate-900 dark:text-white">{cat.total}</span>{' '}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">({pct}%)</span>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-600"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                        {cat.okCount > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">OK: {cat.okCount}</span>
                        )}
                        {cat.attentionCount > 0 && (
                          <span className="text-amber-700 dark:text-amber-400">Atención: {cat.attentionCount}</span>
                        )}
                        {cat.replacedCount > 0 && (
                          <span className="text-sky-700 dark:text-sky-400">Reemplazado: {cat.replacedCount}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Technical Interventions */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-3">
                Ranking de Acciones / Técnicas Específicas ({technicalInterventionsAnalytics.actions.length})
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {technicalInterventionsAnalytics.actions.map((act) => (
                  <div
                    key={act.key}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white leading-snug">
                        {act.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {act.category} · {act.rubroName}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                        {act.okCount > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">OK: {act.okCount}</span>
                        )}
                        {act.attentionCount > 0 && (
                          <span className="text-amber-700 dark:text-amber-400">Atención: {act.attentionCount}</span>
                        )}
                        {act.replacedCount > 0 && (
                          <span className="text-sky-700 dark:text-sky-400">Reemplazado: {act.replacedCount}</span>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 font-mono text-xs font-bold text-amber-900 dark:text-amber-200">
                      {act.total}x
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Hierarchical Summary Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Tabla Resumen Jerárquica (Marca → Modelo)
          </h3>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Ver Todo</span>
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                <th className="py-2.5 px-4">Marca / Modelo</th>
                <th className="py-2.5 px-4">Tipo</th>
                <th className="py-2.5 px-4 text-right">Unidades</th>
                <th className="py-2.5 px-4 text-right">Órdenes (OT)</th>
                <th className="py-2.5 px-4 text-right">Facturación OT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
              {tableBrandHierarchy.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-600 dark:text-slate-400">
                    No hay registros para la selección actual.
                  </td>
                </tr>
              ) : (
                tableBrandHierarchy.map((b) => (
                  <React.Fragment key={b.brand}>
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40 font-bold text-slate-900 dark:text-white">
                      <td className="py-2.5 px-4">{b.brand}</td>
                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">Resumen marca</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{b.vehiclesCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{b.reportsCount}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatCurrency(b.revenue)}</td>
                    </tr>
                    {b.models.map((m) => (
                      <tr key={`${b.brand}-${m.model}`} className="text-slate-800 dark:text-slate-300">
                        <td className="py-2 px-4 pl-9">{m.model}</td>
                        <td className="py-2 px-4">{m.type}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">{m.vehiclesCount}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">{m.reportsCount}</td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums">{formatCurrency(m.revenue)}</td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
