import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  Lock,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Budget, BudgetLineItem, BudgetStatus } from '../types';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  extractCorrelativeNumber,
  formatCurrency,
  formatDateES,
  generateId,
  getMaxCorrelativeNumber,
  nextCorrelativeNumber,
  openExternalLink,
} from '../utils/formatters';
import { buildBudgetPdf } from '../utils/pdfGenerator';

const BUDGET_STATUSES: BudgetStatus[] = ['Borrador', 'Enviado', 'Aprobado', 'Rechazado'];

export const PresupuestosView: React.FC = () => {
  const { db, updateDb, requestConfirm, notify } = useApp();
  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<Budget, 'id'>>({
    number: 'PRE-26-0001',
    date: new Date().toISOString().split('T')[0],
    validUntil: '',
    clientId: '',
    vehicleId: '',
    rubroId: enabledRubros[0]?.id || 'mecanica_general',
    items: [],
    discountPercent: 0,
    total: 0,
    status: 'Borrador',
    notes: '',
  });

  const clientVehicles = useMemo(
    () => (form.clientId ? db.vehicles.filter((v) => v.clientId === form.clientId) : []),
    [db.vehicles, form.clientId]
  );

  const unassignedVehicles = useMemo(
    () =>
      db.vehicles.filter(
        (v) => !v.clientId || !db.clients.some((c) => c.id === v.clientId)
      ),
    [db.vehicles, db.clients]
  );

  const selectedVehicleObj = useMemo(
    () => db.vehicles.find((v) => v.id === form.vehicleId),
    [db.vehicles, form.vehicleId]
  );

  const selectedVehicleIsUnassigned = useMemo(() => {
    if (!selectedVehicleObj) return false;
    return !selectedVehicleObj.clientId || !db.clients.some((c) => c.id === selectedVehicleObj.clientId);
  }, [selectedVehicleObj, db.clients]);

  const filteredBudgets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.budgets
      .filter((b) => {
        if (!q) return true;
        const c = db.clients.find((x) => x.id === b.clientId);
        const v = db.vehicles.find((x) => x.id === b.vehicleId);
        return `${b.number} ${c?.name || ''} ${v?.plate || ''} ${b.status}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.number.localeCompare(a.number));
  }, [db.budgets, db.clients, db.vehicles, search]);

  const subtotal = form.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const finalTotal = Math.max(0, subtotal * (1 - (form.discountPercent || 0) / 100));

  const openNew = () => {
    const firstClient = db.clients[0];
    const firstVehicle = firstClient
      ? db.vehicles.find((v) => v.clientId === firstClient.id)
      : undefined;
    const todayIso = new Date().toISOString().split('T')[0];
    const valid = new Date();
    valid.setDate(valid.getDate() + 15);
    setEditingId(null);
    setForm({
      number: nextCorrelativeNumber(
        'PRE',
        db.budgets.map((b) => b.number),
        db.settings.lastBudgetNumber || 0,
        db.settings.budgetSeriesStartNumber || 1,
        todayIso
      ),
      date: todayIso,
      validUntil: valid.toISOString().split('T')[0],
      clientId: firstClient?.id || '',
      vehicleId: firstVehicle?.id || '',
      rubroId: enabledRubros[0]?.id || 'mecanica_general',
      items: [
        { id: generateId('bi'), type: 'Repuesto', description: '', quantity: 1, unitPrice: 0 },
        { id: generateId('bi'), type: 'Mano de Obra', description: '', quantity: 1, unitPrice: 0 },
      ],
      discountPercent: 0,
      total: 0,
      status: 'Borrador',
      notes: 'Presupuesto sujeto a verificación al desarmar. Validez 15 días.',
    });
    setModalOpen(true);
  };

  const openEdit = (b: Budget) => {
    setEditingId(b.id);
    setForm({ ...b });
    setModalOpen(true);
  };

  const addItem = (type: BudgetLineItem['type']) => {
    setForm((p) => ({
      ...p,
      items: [...p.items, { id: generateId('bi'), type, description: '', quantity: 1, unitPrice: 0 }],
    }));
  };

  const updateItem = (id: string, patch: Partial<BudgetLineItem>) => {
    setForm((p) => ({
      ...p,
      items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
    }));
  };

  const removeItem = (id: string) => {
    setForm((p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const existingBudget = editingId ? db.budgets.find((b) => b.id === editingId) : null;
    const assignedNumber = existingBudget
      ? existingBudget.number
      : nextCorrelativeNumber(
          'PRE',
          db.budgets.map((b) => b.number),
          db.settings.lastBudgetNumber || 0,
          db.settings.budgetSeriesStartNumber || 1,
          form.date
        );

    const record: Budget = {
      ...form,
      id: editingId || generateId('bud'),
      number: assignedNumber,
      total: Math.round(finalTotal),
    };
    updateDb((prev) => {
      const nextBudgets = editingId
        ? prev.budgets.map((b) => (b.id === editingId ? { ...record, number: b.number } : b))
        : [record, ...prev.budgets];

      const nextLastBudgetNumber = Math.max(
        prev.settings.lastBudgetNumber || 0,
        extractCorrelativeNumber(assignedNumber),
        getMaxCorrelativeNumber(nextBudgets.map((b) => b.number))
      );

      return {
        ...prev,
        budgets: nextBudgets,
        vehicles: prev.vehicles.map((v) => {
          if (v.id !== record.vehicleId) return v;
          const hasNoOwner = !v.clientId || !prev.clients.some((c) => c.id === v.clientId);
          return hasNoOwner && record.clientId ? { ...v, clientId: record.clientId } : v;
        }),
        settings: {
          ...prev.settings,
          lastBudgetNumber: nextLastBudgetNumber,
        },
      };
    });
    setModalOpen(false);
    notify('success', `Presupuesto ${record.number} guardado.`);
  };

  const handleDelete = async (b: Budget) => {
    const confirmed = await requestConfirm({
      title: `Eliminar presupuesto ${b.number}`,
      description: `¿Confirmás la eliminación de esta cotización? El número ${b.number} quedará reservado para mantener la correlatividad.`,
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    updateDb((prev) => {
      const preservedLastBudgetNumber = getMaxCorrelativeNumber(
        [b.number, ...prev.budgets.map((x) => x.number)],
        prev.settings.lastBudgetNumber || 0
      );
      return {
        ...prev,
        budgets: prev.budgets.filter((x) => x.id !== b.id),
        settings: {
          ...prev.settings,
          lastBudgetNumber: preservedLastBudgetNumber,
        },
      };
    });
    notify('info', 'Presupuesto eliminado.');
  };

  const handleDownloadPdf = (b: Budget) => {
    const client = db.clients.find((c) => c.id === b.clientId);
    const vehicle = db.vehicles.find((v) => v.id === b.vehicleId);
    const doc = buildBudgetPdf(b, client, vehicle, db.settings);
    doc.save(`${b.number}_${(vehicle?.plate || 'presupuesto').replace(/\s+/g, '_')}.pdf`);
  };

  const handleShareWhatsApp = (b: Budget) => {
    const client = db.clients.find((c) => c.id === b.clientId);
    const vehicle = db.vehicles.find((v) => v.id === b.vehicleId);
    const lines = b.items
      .map((i) => `• [${i.type}] ${i.description} x${i.quantity}: ${formatCurrency(i.quantity * i.unitPrice)}`)
      .join('\n');
    const workshopFooter = buildWorkshopWhatsAppFooter(db.settings);
    const msg = [
      `Hola ${client?.name || ''}, te enviamos el presupuesto ${b.number} desde ${db.settings.workshopName}:`,
      `Vehículo: ${vehicle ? `${vehicle.brand} ${vehicle.model} (${vehicle.plate})` : '-'}`,
      lines,
      b.discountPercent > 0 ? `Descuento aplicado: ${b.discountPercent}%` : '',
      `TOTAL: ${formatCurrency(b.total)}`,
      `Válido hasta: ${formatDateES(b.validUntil)}`,
      workshopFooter ? `\n${workshopFooter}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    openExternalLink(buildWhatsAppUrl(client?.phone || '', msg));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar presupuesto por N°, cliente o patente..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Presupuesto</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredBudgets.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No hay presupuestos cargados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4 whitespace-nowrap">Número / Fecha</th>
                  <th className="py-3 px-4">Cliente y Vehículo</th>
                  <th className="py-3 px-4">Rubro</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Total</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredBudgets.map((b) => {
                  const client = db.clients.find((c) => c.id === b.clientId);
                  const vehicle = db.vehicles.find((v) => v.id === b.vehicleId);
                  const rubroName = db.settings.rubros.find((r) => r.id === b.rubroId)?.name || b.rubroId;

                  return (
                    <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {b.number}
                        </div>
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-400">
                          Válido: {formatDateES(b.validUntil)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          <span className="font-mono">{vehicle?.plate || '-'}</span> · {client?.name || '-'}
                        </div>
                        <div className="text-xs text-slate-700 dark:text-slate-400">
                          {vehicle ? `${vehicle.brand} ${vehicle.model}` : '-'} · {b.items.length} ítem(s)
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 dark:text-slate-300">
                        {rubroName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <select
                          value={b.status}
                          onChange={(e) =>
                            updateDb((prev) => ({
                              ...prev,
                              budgets: prev.budgets.map((x) =>
                                x.id === b.id ? { ...x, status: e.target.value as BudgetStatus } : x
                              ),
                            }))
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white"
                        >
                          {BUDGET_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap tabular-nums">
                        {formatCurrency(b.total)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(b)}
                            title="Descargar PDF"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareWhatsApp(b)}
                            title="Enviar por WhatsApp"
                            className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(b)}
                            title="Editar"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(b)}
                            title="Eliminar"
                            className="rounded-lg p-1.5 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? `Editar Presupuesto ${form.number}` : `Nuevo Presupuesto ${form.number}`}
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
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Cliente
                  </label>
                  <select
                    required
                    value={form.clientId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      const keepUnassigned = selectedVehicleIsUnassigned && form.vehicleId;
                      const fv = keepUnassigned
                        ? selectedVehicleObj
                        : db.vehicles.find((v) => v.clientId === cid);
                      setForm((p) => ({ ...p, clientId: cid, vehicleId: fv?.id || '' }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar...</option>
                    {db.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Vehículo
                  </label>
                  <select
                    required
                    value={form.vehicleId}
                    onChange={(e) => setForm((p) => ({ ...p, vehicleId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Seleccionar...</option>
                    {clientVehicles.length > 0 && (
                      <optgroup label="Vehículos del cliente">
                        {clientVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} — {v.brand} {v.model}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {unassignedVehicles.length > 0 && (
                      <optgroup label="Sin titular asignado (reincorporar)">
                        {unassignedVehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.plate} — {v.brand} {v.model} (Sin titular)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Rubro Principal
                  </label>
                  <select
                    value={form.rubroId}
                    onChange={(e) => setForm((p) => ({ ...p, rubroId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {enabledRubros.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    <span>N° Correlativo</span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="h-3 w-3" />
                      No editable
                    </span>
                  </label>
                  <div
                    aria-label="Número correlativo de presupuesto bloqueado"
                    title="Numeración correlativa automática con 2 cifras de año, configurable desde Ajustes"
                    className="flex items-center justify-between w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 px-3 py-2 font-mono text-sm font-bold text-slate-700 dark:text-slate-200 cursor-not-allowed select-none"
                  >
                    <span>{form.number}</span>
                    <Lock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setForm((p) => ({
                        ...p,
                        date: nextDate,
                        number: editingId
                          ? p.number
                          : nextCorrelativeNumber(
                              'PRE',
                              db.budgets.map((b) => b.number),
                              db.settings.lastBudgetNumber || 0,
                              db.settings.budgetSeriesStartNumber || 1,
                              nextDate
                            ),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Válido hasta
                  </label>
                  <input
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm((p) => ({ ...p, validUntil: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Descuento (%)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={form.discountPercent > 0 ? String(form.discountPercent) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setForm((p) => ({
                        ...p,
                        discountPercent: Math.min(100, Math.max(0, digits ? parseInt(digits, 10) : 0)),
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Detalle de Repuestos y Mano de Obra
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => addItem('Repuesto')}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      + Repuesto
                    </button>
                    <button
                      type="button"
                      onClick={() => addItem('Mano de Obra')}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      + Mano de Obra
                    </button>
                  </div>
                </div>

                {form.items.map((item) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={item.type}
                      onChange={(e) =>
                        updateItem(item.id, { type: e.target.value as BudgetLineItem['type'] })
                      }
                      className="col-span-12 sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="Repuesto">Repuesto</option>
                      <option value="Mano de Obra">Mano de Obra</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Descripción"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      className="col-span-12 sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(item.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-sm text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Precio unit."
                      value={item.unitPrice > 0 ? String(item.unitPrice) : ''}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^\d]/g, '');
                        updateItem(item.id, { unitPrice: digits ? parseInt(digits, 10) : 0 });
                      }}
                      className="col-span-6 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 font-mono text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="col-span-2 sm:col-span-1 flex justify-center rounded-lg p-2 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center justify-between rounded-lg bg-slate-100 dark:bg-slate-800 px-4 py-3">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    TOTAL ESTIMADO
                  </span>
                  <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(Math.round(finalTotal))}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Notas / Condiciones
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 hover:bg-amber-700 px-5 py-2 text-sm font-semibold text-white"
                >
                  Guardar Presupuesto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
