import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Lock,
  Plus,
  ShoppingBag,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { FinanceRecord, FinanceType } from '../types';
import { formatCurrency, formatDateES, generateId } from '../utils/formatters';

export const AUTO_SERVICE_CATEGORY = 'Servicio Técnico Brindado (OT)';

export const MANUAL_INCOME_CATEGORIES = [
  'Servicios a Terceros',
  'Venta de Repuestos',
  'Venta de Insumos (Aceites, Filtros, etc.)',
  'Otros Ingresos',
] as const;

export const EXPENSE_CATEGORIES = [
  'Impuestos y Tasas',
  'Compras de Repuestos e Insumos',
  'Salarios y Sueldos',
  'Seguros',
  'Alarma y Seguridad',
  'Servicios y Alquiler',
  'Herramientas y Equipamiento',
  'Otras Erogaciones',
] as const;

const ALL_FILTER_CATEGORIES = [
  AUTO_SERVICE_CATEGORY,
  ...MANUAL_INCOME_CATEGORIES,
  ...EXPENSE_CATEGORIES,
];

const PAYMENT_METHODS: FinanceRecord['paymentMethod'][] = [
  'Efectivo',
  'Transferencia',
  'Tarjeta Débito',
  'Tarjeta Crédito',
  'Mercado Pago',
];

const GENERAL_ADMIN_RUBRO_ID = 'administracion_taller';

export const CajaView: React.FC = () => {
  const { db, updateDb, requestConfirm, notify } = useApp();
  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  const [periodFilter, setPeriodFilter] = useState<'todos' | '30d' | 'mes'>('todos');
  const [typeFilter, setTypeFilter] = useState<'Todos' | 'Ingreso_Auto' | 'Ingreso_Manual' | 'Egreso'>('Todos');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [rubroFilter, setRubroFilter] = useState<string>('Todos');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState<Omit<FinanceRecord, 'id'>>({
    date: new Date().toISOString().split('T')[0],
    type: 'Ingreso',
    category: MANUAL_INCOME_CATEGORIES[0],
    rubroId: enabledRubros[0]?.id || 'lubricentro',
    paymentMethod: 'Transferencia',
    description: '',
    amount: 0,
  });

  const isAutoServiceRecord = (rec: FinanceRecord): boolean => {
    return (
      rec.type === 'Ingreso' &&
      (Boolean(rec.relatedReportNumber) ||
        rec.category === AUTO_SERVICE_CATEGORY ||
        rec.category === 'Orden de Trabajo')
    );
  };

  const filteredRecords = useMemo(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const thirtyIso = thirtyDaysAgo.toISOString().split('T')[0];

    return db.finances
      .filter((f) => {
        if (periodFilter === 'mes' && !f.date.startsWith(currentMonth)) return false;
        if (periodFilter === '30d' && f.date < thirtyIso) return false;

        if (typeFilter === 'Ingreso_Auto' && !isAutoServiceRecord(f)) return false;
        if (typeFilter === 'Ingreso_Manual' && (f.type !== 'Ingreso' || isAutoServiceRecord(f))) {
          return false;
        }
        if (typeFilter === 'Egreso' && f.type !== 'Egreso') return false;

        if (categoryFilter !== 'Todas') {
          if (
            categoryFilter === AUTO_SERVICE_CATEGORY &&
            (f.category === AUTO_SERVICE_CATEGORY || f.category === 'Orden de Trabajo')
          ) {
            // match both modern and legacy OT category names
          } else if (f.category !== categoryFilter) {
            return false;
          }
        }
        if (rubroFilter !== 'Todos' && f.rubroId !== rubroFilter) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db.finances, periodFilter, typeFilter, categoryFilter, rubroFilter]);

  const totals = useMemo(() => {
    let autoServiceIncome = 0;
    let autoServiceCount = 0;
    let manualIncome = 0;
    let manualIncomeCount = 0;
    let expense = 0;
    let expenseCount = 0;

    for (const r of filteredRecords) {
      if (r.type === 'Ingreso') {
        if (isAutoServiceRecord(r)) {
          autoServiceIncome += r.amount;
          autoServiceCount += 1;
        } else {
          manualIncome += r.amount;
          manualIncomeCount += 1;
        }
      } else {
        expense += r.amount;
        expenseCount += 1;
      }
    }

    const income = autoServiceIncome + manualIncome;
    return {
      income,
      autoServiceIncome,
      autoServiceCount,
      manualIncome,
      manualIncomeCount,
      expense,
      expenseCount,
      net: income - expense,
    };
  }, [filteredRecords]);

  // Cumulative & daily evolution chart data
  const chartData = useMemo(() => {
    const byDate = new Map<string, { date: string; ingresos: number; egresos: number }>();
    const sorted = [...filteredRecords].sort((a, b) => a.date.localeCompare(b.date));
    for (const r of sorted) {
      const entry = byDate.get(r.date) || { date: formatDateES(r.date), ingresos: 0, egresos: 0 };
      if (r.type === 'Ingreso') entry.ingresos += r.amount;
      else entry.egresos += r.amount;
      byDate.set(r.date, entry);
    }
    let runningNet = 0;
    return Array.from(byDate.values()).map((item) => {
      runningNet += item.ingresos - item.egresos;
      return { ...item, saldo: runningNet };
    });
  }, [filteredRecords]);

  const openModalWithType = (targetType: FinanceType) => {
    const defaultCat =
      targetType === 'Ingreso' ? MANUAL_INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0];
    const defaultRubro =
      targetType === 'Egreso'
        ? GENERAL_ADMIN_RUBRO_ID
        : enabledRubros[0]?.id || 'lubricentro';

    setForm({
      date: new Date().toISOString().split('T')[0],
      type: targetType,
      category: defaultCat,
      rubroId: defaultRubro,
      paymentMethod: 'Transferencia',
      description: '',
      amount: 0,
    });
    setModalOpen(true);
  };

  const handleSwitchFormType = (targetType: FinanceType) => {
    const defaultCat =
      targetType === 'Ingreso' ? MANUAL_INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0];
    const defaultRubro =
      targetType === 'Egreso'
        ? GENERAL_ADMIN_RUBRO_ID
        : enabledRubros[0]?.id || 'lubricentro';

    setForm((p) => ({
      ...p,
      type: targetType,
      category: defaultCat,
      rubroId: defaultRubro,
    }));
  };

  const handleCategoryChangeInModal = (nextCat: string) => {
    setForm((p) => {
      let nextRubro = p.rubroId;
      if (p.type === 'Egreso') {
        nextRubro =
          nextCat === 'Compras de Repuestos e Insumos'
            ? enabledRubros[0]?.id || 'lubricentro'
            : GENERAL_ADMIN_RUBRO_ID;
      } else if (nextCat === 'Venta de Insumos (Aceites, Filtros, etc.)') {
        const hasLubri = enabledRubros.some((r) => r.id === 'lubricentro');
        if (hasLubri) nextRubro = 'lubricentro';
      }
      return {
        ...p,
        category: nextCat,
        rubroId: nextRubro,
      };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.description.trim() || form.amount <= 0) {
      notify('error', 'Completá la descripción y un monto mayor a 0.');
      return;
    }
    updateDb((prev) => ({
      ...prev,
      finances: [{ ...form, id: generateId('fin') }, ...prev.finances],
    }));
    setModalOpen(false);
    setForm((p) => ({ ...p, description: '', amount: 0 }));
    notify(
      'success',
      form.type === 'Ingreso'
        ? `Ingreso por "${form.category}" registrado en Caja.`
        : `Egreso por "${form.category}" registrado en Caja.`
    );
  };

  const handleUpdatePaymentMethod = (
    rec: FinanceRecord,
    nextMethod: FinanceRecord['paymentMethod']
  ) => {
    updateDb((prev) => ({
      ...prev,
      finances: prev.finances.map((f) =>
        f.id === rec.id ? { ...f, paymentMethod: nextMethod } : f
      ),
      reports: rec.relatedReportNumber
        ? prev.reports.map((r) =>
            r.number === rec.relatedReportNumber ? { ...r, paymentMethod: nextMethod } : r
          )
        : prev.reports,
    }));
    notify('info', `Medio de pago actualizado a ${nextMethod}.`);
  };

  const handleDelete = async (rec: FinanceRecord) => {
    if (isAutoServiceRecord(rec)) {
      notify(
        'info',
        `El ingreso de ${rec.relatedReportNumber || 'esta Orden de Trabajo'} se acredita automáticamente desde Reportes Técnicos.`
      );
      return;
    }
    const confirmed = await requestConfirm({
      title: 'Eliminar movimiento de caja',
      description: `¿Eliminar "${rec.description}" (${formatCurrency(rec.amount)})?`,
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    updateDb((prev) => ({
      ...prev,
      finances: prev.finances.filter((x) => x.id !== rec.id),
    }));
    notify('info', 'Movimiento eliminado.');
  };

  const getRubroLabel = (rubroId: string): string => {
    if (rubroId === GENERAL_ADMIN_RUBRO_ID) return 'Administración / Estructura General';
    return db.settings.rubros.find((r) => r.id === rubroId)?.name || rubroId;
  };

  return (
    <div className="space-y-6">
      {/* Automatic OT Income Policy Info Banner */}
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-emerald-950 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">
              Acreditación Automática de Servicios Técnicos:
            </span>{' '}
            Los ingresos por servicios brindados en el taller (Órdenes de Trabajo / Reportes Técnicos) se cargan solos en Caja sin intervención del operador. Usá los botones de carga manual únicamente para <strong>servicios a terceros, venta de repuestos o insumos (aceites, filtros, etc.)</strong> y para registrar <strong>egresos (impuestos, compras, salarios, seguros, alarma y demás erogaciones)</strong>.
          </div>
        </div>
      </div>

      {/* Top Filters + Action Buttons */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            {(
              [
                ['todos', 'Todo el historial'],
                ['30d', 'Últimos 30 días'],
                ['mes', 'Mes actual'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPeriodFilter(val)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  periodFilter === val
                    ? 'bg-slate-900 text-white dark:bg-amber-600'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filtrar por origen de movimiento"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(
                e.target.value as 'Todos' | 'Ingreso_Auto' | 'Ingreso_Manual' | 'Egreso'
              )
            }
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="Todos">Tipo: Todos los movimientos</option>
            <option value="Ingreso_Auto">Ingresos Automáticos (Servicios OT)</option>
            <option value="Ingreso_Manual">Ingresos Manuales (Terceros / Ventas)</option>
            <option value="Egreso">Egresos y Erogaciones</option>
          </select>

          <select
            aria-label="Filtrar por categoría"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="Todas">Categoría: Todas</option>
            {ALL_FILTER_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por rubro"
            value={rubroFilter}
            onChange={(e) => setRubroFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="Todos">Rubro / Área: Todos</option>
            <option value={GENERAL_ADMIN_RUBRO_ID}>Administración / Estructura General</option>
            {enabledRubros.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {/* Dedicated buttons for Manual Extra Income (Sales/Third-Party) vs. Workshop Expenses */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openModalWithType('Ingreso')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Ingreso Venta / Servicio a Terceros</span>
          </button>
          <button
            type="button"
            onClick={() => openModalWithType('Egreso')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Registrar Egreso / Erogación</span>
          </button>
        </div>
      </div>

      {/* Financial Summary Strip (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-800 dark:text-emerald-300">
            <span>Ingresos por Servicios (Automático OT)</span>
            <Wrench className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrency(totals.autoServiceIncome)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.autoServiceCount} orden(es) de trabajo acreditada(s) sola(s)
          </div>
        </div>

        <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-sky-800 dark:text-sky-300">
            <span>Terceros y Venta Repuestos / Insumos</span>
            <ShoppingBag className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-sky-700 dark:text-sky-400 tabular-nums">
            {formatCurrency(totals.manualIncome)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.manualIncomeCount} venta(s) de aceites/filtros o serv. a terceros
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-rose-800 dark:text-rose-300">
            <span>Egresos y Erogaciones del Período</span>
            <ArrowDownRight className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatCurrency(totals.expense)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {totals.expenseCount} erogación(es): impuestos, compras, salarios, seguros, alarma
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
            <span>Saldo Neto de Caja</span>
            <ArrowUpRight className="h-4 w-4 text-amber-600" />
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums ${
              totals.net >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {formatCurrency(totals.net)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Ingresos totales ({formatCurrency(totals.income)}) − Egresos
          </div>
        </div>
      </div>

      {/* Evolution Chart */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
          Evolución de Flujo y Saldo Acumulado
        </h3>
        {chartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center text-sm text-slate-700 dark:text-slate-400">
            Sin datos en el período seleccionado.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value) || 0)}
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="ingresos"
                  name="Ingresos"
                  stroke="#16a34a"
                  fill="#16a34a"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="egresos"
                  name="Egresos"
                  stroke="#dc2626"
                  fill="#dc2626"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="saldo"
                  name="Saldo Acumulado"
                  stroke="#d97706"
                  fill="#d97706"
                  fillOpacity={0.15}
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Movements Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                <th className="py-3 px-4 whitespace-nowrap">Fecha</th>
                <th className="py-3 px-4">Descripción y Origen</th>
                <th className="py-3 px-4">Categoría / Rubro</th>
                <th className="py-3 px-4 whitespace-nowrap">Medio de Pago</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Monto</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No hay movimientos registrados para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const isAutoOT = isAutoServiceRecord(rec);
                  const rubroName = getRubroLabel(rec.rubroId);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-xs text-slate-800 dark:text-slate-300">
                        {formatDateES(rec.date)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {rec.description}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                          {isAutoOT ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Acreditación Automática {rec.relatedReportNumber ? `· ${rec.relatedReportNumber}` : ''}
                            </span>
                          ) : rec.type === 'Ingreso' ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 dark:bg-sky-950/70 px-2 py-0.5 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                              Ingreso Manual (Ventas / Terceros)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 dark:bg-rose-950/70 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:text-rose-300">
                              Egreso / Erogación
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-800 dark:text-slate-300">
                        <div className="font-semibold">
                          {isAutoOT ? AUTO_SERVICE_CATEGORY : rec.category}
                        </div>
                        <div className="text-slate-600 dark:text-slate-400">{rubroName}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-800 dark:text-slate-300">
                        <select
                          aria-label="Cambiar medio de pago"
                          value={rec.paymentMethod}
                          onChange={(e) =>
                            handleUpdatePaymentMethod(
                              rec,
                              e.target.value as FinanceRecord['paymentMethod']
                            )
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200"
                        >
                          {PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap tabular-nums ${
                          rec.type === 'Ingreso'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {rec.type === 'Ingreso' ? '+' : '-'} {formatCurrency(rec.amount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAutoOT ? (
                          <span
                            title="Acreditado automáticamente desde Reportes Técnicos (se actualiza o elimina junto con la Orden de Trabajo)"
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 dark:text-slate-500 cursor-not-allowed"
                          >
                            <Lock className="h-4 w-4" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleDelete(rec)}
                            aria-label="Eliminar movimiento"
                            className="rounded-lg p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Manual Movement Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {form.type === 'Ingreso'
                  ? 'Registrar Ingreso por Ventas o Servicios a Terceros'
                  : 'Registrar Egreso / Erogación del Taller'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('Ingreso')}
                  className={`rounded-lg border py-2.5 px-3 text-xs sm:text-sm font-bold transition-colors ${
                    form.type === 'Ingreso'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  Ingreso (Terceros / Ventas)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchFormType('Egreso')}
                  className={`rounded-lg border py-2.5 px-3 text-xs sm:text-sm font-bold transition-colors ${
                    form.type === 'Egreso'
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  Egreso / Erogación
                </button>
              </div>

              {/* Contextual guidance notice */}
              {form.type === 'Ingreso' ? (
                <div className="rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 flex items-start gap-2 text-xs text-sky-950 dark:text-sky-200">
                  <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>Nota:</strong> Los servicios brindados mediante <strong>Órdenes de Trabajo (Reportes Técnicos)</strong> se cargan solos automáticamente. Cargá aquí únicamente <strong>servicios brindados a terceros</strong> o <strong>ventas directas de repuestos e insumos (aceites, filtros, aditivos, etc.)</strong>.
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25 p-3 flex items-start gap-2 text-xs text-rose-950 dark:text-rose-200">
                  <Info className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    Registrá aquí las erogaciones del taller: <strong>impuestos, compras de repuestos/insumos, salarios, seguros, alarma, alquiler/servicios</strong> y demás gastos operativos.
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Monto ($)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={form.amount || ''}
                    onChange={(e) => setForm((p) => ({ ...p, amount: Number(e.target.value) || 0 }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Categoría
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => handleCategoryChangeInModal(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                  >
                    {(form.type === 'Ingreso' ? MANUAL_INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Rubro / Área
                  </label>
                  <select
                    value={form.rubroId}
                    onChange={(e) => setForm((p) => ({ ...p, rubroId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value={GENERAL_ADMIN_RUBRO_ID}>
                      Administración / Estructura General
                    </option>
                    {enabledRubros.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Medio de pago
                  </label>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        paymentMethod: e.target.value as FinanceRecord['paymentMethod'],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder={
                    form.type === 'Ingreso'
                      ? 'Ej. Venta mostrador aceite 5W-30 y filtro / Servicio prueba de inyectores a tercero'
                      : 'Ej. Pago monotributo e IIBB / Compra filtros proveedor / Salarios / Seguro taller / Alarma'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-5 py-2 text-sm font-semibold text-white ${
                    form.type === 'Ingreso'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  Guardar {form.type}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
