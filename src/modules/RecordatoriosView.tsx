import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, Check, MessageCircle, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  formatDateES,
  formatNumber,
  getDaysDifference,
  openExternalLink,
} from '../utils/formatters';

export const RecordatoriosView: React.FC = () => {
  const { db, updateSettings, notify } = useApp();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'alertas' | 'vencidos' | 'todos'>('alertas');

  const daysThreshold = db.settings.reminderDaysThreshold || 30;
  const kmThreshold = db.settings.reminderKmThreshold || 1000;

  const [daysDraft, setDaysDraft] = useState(String(daysThreshold));
  const [kmDraft, setKmDraft] = useState(String(kmThreshold));

  useEffect(() => {
    setDaysDraft(String(daysThreshold));
  }, [daysThreshold]);

  useEffect(() => {
    setKmDraft(String(kmThreshold));
  }, [kmThreshold]);

  const parsedDays = Number(daysDraft);
  const parsedKm = Number(kmDraft);
  const hasThresholdChanges =
    (Number.isFinite(parsedDays) && parsedDays !== daysThreshold) ||
    (Number.isFinite(parsedKm) && parsedKm !== kmThreshold);

  const handleSaveThresholds = (e: React.FormEvent) => {
    e.preventDefault();
    const nextDays = Math.max(1, Math.round(Number(daysDraft) || 30));
    const nextKm = Math.max(100, Math.round(Number(kmDraft) || 1000));
    setDaysDraft(String(nextDays));
    setKmDraft(String(nextKm));
    updateSettings((prev) => ({
      ...prev,
      reminderDaysThreshold: nextDays,
      reminderKmThreshold: nextKm,
    }));
    notify(
      'success',
      `Aviso anticipado actualizado: ${nextDays} días / ${formatNumber(nextKm)} km.`
    );
  };

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.vehicles
      .map((v) => {
        const client = db.clients.find((c) => c.id === v.clientId);
        const daysLeft = getDaysDifference(v.nextServiceDate);
        const kmLeft = (v.nextServiceKm || 0) - (v.currentKm || 0);
        const isOverdue = daysLeft < 0 || (v.nextServiceKm > 0 && kmLeft <= 0);
        const isDueSoon =
          (Boolean(v.nextServiceDate) && daysLeft <= daysThreshold) ||
          (v.nextServiceKm > 0 && kmLeft <= kmThreshold);
        return { vehicle: v, client, daysLeft, kmLeft, isOverdue, isDueSoon };
      })
      .filter((row) => {
        if (filter === 'alertas' && (!row.isDueSoon || !row.client)) return false;
        if (filter === 'vencidos' && (!row.isOverdue || !row.client)) return false;
        if (!q) return true;
        return `${row.vehicle.plate} ${row.vehicle.brand} ${row.vehicle.model} ${row.client?.name || 'sin titular'}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [db.vehicles, db.clients, daysThreshold, kmThreshold, filter, search]);

  const sendPreventiveWhatsApp = (row: (typeof items)[number]) => {
    const { vehicle, client, isOverdue } = row;
    const body = isOverdue
      ? `Hola ${client?.name || ''}, te escribimos desde ${db.settings.workshopName}. Vemos en nuestro legajo que tu ${vehicle.brand} ${vehicle.model} (${vehicle.plate}) ya alcanzó la fecha/kilometraje de service preventivo (${formatDateES(vehicle.nextServiceDate)} / ${formatNumber(vehicle.nextServiceKm)} km). ¿Querés que te reservemos un turno esta semana?`
      : `Hola ${client?.name || ''}, te escribimos desde ${db.settings.workshopName}. Te recordamos de forma preventiva que tu ${vehicle.brand} ${vehicle.model} (${vehicle.plate}) tiene próximo service el ${formatDateES(vehicle.nextServiceDate)} o a los ${formatNumber(vehicle.nextServiceKm)} km. ¡Quedamos a disposición para agendar turno!`;
    const workshopFooter = buildWorkshopWhatsAppFooter(db.settings);
    const msg = workshopFooter ? `${body}\n\n${workshopFooter}` : body;
    openExternalLink(buildWhatsAppUrl(client?.phone || '', msg));
  };

  return (
    <div className="space-y-5">
      {/* Workshop-configurable reminder thresholds */}
      <form
        onSubmit={handleSaveThresholds}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 p-2 text-amber-700 dark:text-amber-400 shrink-0">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Configuración de Aviso Anticipado
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-400">
              Definí con cuántos días o kilómetros de anticipación se muestran las alertas de próximo service en Recordatorios e Inicio.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 shrink-0">
          <div className="w-36">
            <label
              htmlFor="reminder-days-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
            >
              Aviso anticipado (Días)
            </label>
            <div className="relative">
              <input
                id="reminder-days-input"
                type="text"
                inputMode="numeric"
                value={daysDraft}
                onChange={(e) => setDaysDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 4))}
                placeholder="30"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-3 pr-11 py-1.5 font-mono text-sm text-slate-900 dark:text-white focus:border-amber-600 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">
                días
              </span>
            </div>
          </div>

          <div className="w-40">
            <label
              htmlFor="reminder-km-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
            >
              Aviso anticipado (Km)
            </label>
            <div className="relative">
              <input
                id="reminder-km-input"
                type="text"
                inputMode="numeric"
                value={kmDraft}
                onChange={(e) => setKmDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="1000"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-3 pr-9 py-1.5 font-mono text-sm text-slate-900 dark:text-white focus:border-amber-600 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-medium text-slate-500">
                km
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!hasThresholdChanges}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 dark:disabled:text-slate-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            <span>Guardar</span>
          </button>
        </div>
      </form>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por patente, cliente o modelo..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
          {(
            [
              ['alertas', `Próximos (${daysThreshold}d / ${formatNumber(kmThreshold)} km)`],
              ['vencidos', 'Solo vencidos'],
              ['todos', 'Todo el parque'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                filter === val
                  ? 'bg-slate-900 text-white dark:bg-amber-600'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No hay vehículos en esta categoría de recordatorios.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4">Vehículo y Cliente</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kilometraje</th>
                  <th className="py-3 px-4 whitespace-nowrap">Próximo Service</th>
                  <th className="py-3 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Aviso Preventivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {items.map((row) => (
                  <tr key={row.vehicle.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono">{row.vehicle.plate}</span> ·{' '}
                        {row.vehicle.brand} {row.vehicle.model}{' '}
                        <span className="text-xs font-normal text-slate-600 dark:text-slate-400">
                          ({row.vehicle.type})
                        </span>
                      </div>
                      <div className="text-xs text-slate-700 dark:text-slate-300">
                        {row.client ? (
                          `${row.client.name} · ${row.client.phone || 'Sin teléfono'}`
                        ) : (
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            Sin titular asignado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums">
                      <div>Actual: {formatNumber(row.vehicle.currentKm)} km</div>
                      <div className="text-slate-600 dark:text-slate-400">
                        Service: {formatNumber(row.vehicle.nextServiceKm)} km
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatDateES(row.vehicle.nextServiceDate)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs font-bold tabular-nums">
                      <span
                        className={
                          row.isOverdue
                            ? 'text-red-700 dark:text-red-400'
                            : row.isDueSoon
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {row.daysLeft < 0
                          ? `Vencido hace ${Math.abs(row.daysLeft)} d`
                          : row.daysLeft === 0
                            ? 'Vence hoy'
                            : `En ${row.daysLeft} días`}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {row.client ? (
                        <button
                          type="button"
                          onClick={() => sendPreventiveWhatsApp(row)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Enviar WhatsApp</span>
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Sin titular
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
