import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Edit2,
  ListChecks,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { RubroChecklistTemplate } from '../types';
import { generateId } from '../utils/formatters';

interface SubconjuntoGroup {
  name: string;
  items: RubroChecklistTemplate[];
}

function groupChecklistBySubconjunto(
  checklist: RubroChecklistTemplate[],
  fallbackRubroName: string
): SubconjuntoGroup[] {
  const hasCategories = checklist.some((x) => Boolean(x.category));
  const groupsMap = new Map<string, RubroChecklistTemplate[]>();
  const order: string[] = [];

  for (const item of checklist) {
    const groupName =
      item.category?.trim() ||
      (item.custom && hasCategories
        ? '🔧 Intervenciones Personalizadas del Taller'
        : `📋 ${fallbackRubroName}`);
    if (!groupsMap.has(groupName)) {
      groupsMap.set(groupName, []);
      order.push(groupName);
    }
    groupsMap.get(groupName)!.push(item);
  }

  return order.map((name) => ({
    name,
    items: groupsMap.get(name) || [],
  }));
}

export const IntervencionesView: React.FC = () => {
  const { db, role, updateSettings, notify } = useApp();
  const isAdmin = role === 'admin';

  const enabledRubros = useMemo(
    () => db.settings.rubros.filter((r) => r.enabled),
    [db.settings.rubros]
  );

  const [expandedRubroIds, setExpandedRubroIds] = useState<string[]>(() =>
    enabledRubros.length > 0 ? [enabledRubros[0].id] : []
  );
  const [search, setSearch] = useState('');

  // Per-subconjunto inline add state: key = `${rubroId}::${subconjuntoName}`
  const [activeAddKey, setActiveAddKey] = useState<string | null>(null);
  const [subconjuntoDrafts, setSubconjuntoDrafts] = useState<
    Record<string, { label: string; unit: string }>
  >({});

  // Admin inline edit state: key = `${rubroId}::${itemId}`
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    label: string;
    category: string;
    unit: string;
  }>({ label: '', category: '', unit: '' });

  const toggleExpandRubro = (rubroId: string) => {
    setExpandedRubroIds((prev) =>
      prev.includes(rubroId) ? prev.filter((id) => id !== rubroId) : [...prev, rubroId]
    );
  };

  const toggleAllExpanded = () => {
    if (expandedRubroIds.length === enabledRubros.length) {
      setExpandedRubroIds([]);
    } else {
      setExpandedRubroIds(enabledRubros.map((r) => r.id));
    }
  };

  const toggleRubroIntervention = (rubroId: string, itemId: string) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) =>
            item.id === itemId
              ? { ...item, enabled: !(item.enabled !== false) }
              : item
          ),
        };
      }),
    }));
  };

  const setAllRubroInterventions = (rubroId: string, enabled: boolean) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) => ({ ...item, enabled })),
        };
      }),
    }));
  };

  const handleAddToSubconjunto = (rubroId: string, rubroName: string, subconjuntoName: string) => {
    const key = `${rubroId}::${subconjuntoName}`;
    const draft = subconjuntoDrafts[key] || { label: '', unit: '' };
    const cleanLabel = draft.label.trim();
    const cleanUnit = draft.unit.trim();
    if (!cleanLabel) {
      notify('error', 'Escribí el nombre de la acción o intervención técnica a agregar.');
      return;
    }

    const newItem: RubroChecklistTemplate = {
      id: generateId('chk'),
      category: subconjuntoName,
      label: cleanLabel,
      ...(cleanUnit ? { unit: cleanUnit } : {}),
      enabled: true,
      custom: true,
    };

    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        // Insert right after the last item of this subconjunto so order stays clean
        const list = [...r.checklist];
        let lastIdx = -1;
        for (let i = 0; i < list.length; i++) {
          if ((list[i].category?.trim() || '') === subconjuntoName) {
            lastIdx = i;
          }
        }
        if (lastIdx >= 0) {
          list.splice(lastIdx + 1, 0, newItem);
        } else {
          list.push(newItem);
        }
        return { ...r, checklist: list };
      }),
    }));

    setSubconjuntoDrafts((prev) => ({
      ...prev,
      [key]: { label: '', unit: '' },
    }));
    setActiveAddKey(null);
    notify(
      'success',
      `Intervención "${cleanLabel}" agregada en ${subconjuntoName} (${rubroName}).`
    );
  };

  const startEditingItem = (rubroId: string, item: RubroChecklistTemplate, fallbackCat: string) => {
    if (!isAdmin) return;
    setEditingKey(`${rubroId}::${item.id}`);
    setEditDraft({
      label: item.label,
      category: item.category || fallbackCat,
      unit: item.unit || '',
    });
  };

  const handleSaveEditItem = (rubroId: string, itemId: string) => {
    if (!isAdmin) return;
    const cleanLabel = editDraft.label.trim();
    const cleanCat = editDraft.category.trim();
    const cleanUnit = editDraft.unit.trim();
    if (!cleanLabel) {
      notify('error', 'El nombre de la intervención no puede quedar vacío.');
      return;
    }

    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.map((item) => {
            if (item.id !== itemId) return item;
            const updated: RubroChecklistTemplate = {
              ...item,
              label: cleanLabel,
              edited: true,
            };
            if (cleanCat) updated.category = cleanCat;
            else delete updated.category;
            if (cleanUnit) updated.unit = cleanUnit;
            else delete updated.unit;
            return updated;
          }),
        };
      }),
    }));

    setEditingKey(null);
    notify('success', 'Intervención técnica actualizada correctamente.');
  };

  const removeCustomRubroIntervention = (rubroId: string, itemId: string) => {
    updateSettings((prev) => ({
      ...prev,
      rubros: prev.rubros.map((r) => {
        if (r.id !== rubroId) return r;
        return {
          ...r,
          checklist: r.checklist.filter((item) => !(item.id === itemId && item.custom)),
        };
      }),
    }));
    notify('info', 'Intervención técnica personalizada eliminada del rubro.');
  };

  const normalizedQuery = search.trim().toLowerCase();

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-600/15 text-amber-700 dark:text-amber-400">
              <ListChecks className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Selección de Intervenciones para el Reporte
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-400 mt-0.5">
                Tildá con checkbox las acciones técnicas que querés ver al confeccionar un{' '}
                <strong>Reporte Digital</strong> o agregá nuevas intervenciones directamente dentro de cada subconjunto ({enabledRubros.length}{' '}
                {enabledRubros.length === 1 ? 'especialidad activa' : 'especialidades activas'}).
                {isAdmin && (
                  <span className="ml-1 font-semibold text-amber-700 dark:text-amber-400">
                    Como Administrador podés editar cualquier intervención.
                  </span>
                )}
              </p>
            </div>
          </div>

          {enabledRubros.length > 0 && (
            <button
              type="button"
              onClick={toggleAllExpanded}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <CheckSquare className="h-3.5 w-3.5 text-amber-600" />
              <span>
                {expandedRubroIds.length === enabledRubros.length
                  ? 'Contraer especialidades'
                  : 'Desplegar todas'}
              </span>
            </button>
          )}
        </div>

        {/* Quick Search Filter */}
        {enabledRubros.length > 0 && (
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar intervención técnica o subconjunto (ej. frenos, embrague, OBD2)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* Enabled Specialties List */}
      {enabledRubros.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No hay especialidades habilitadas para este taller.
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Solicitá al Administrador General la activación de los rubros correspondientes.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {enabledRubros.map((r) => {
            const totalItems = r.checklist.length;
            const enabledItemsCount = r.checklist.filter((item) => item.enabled !== false).length;
            const filteredChecklist = normalizedQuery
              ? r.checklist.filter(
                  (item) =>
                    item.label.toLowerCase().includes(normalizedQuery) ||
                    (item.category || '').toLowerCase().includes(normalizedQuery) ||
                    r.name.toLowerCase().includes(normalizedQuery)
                )
              : r.checklist;

            if (normalizedQuery && filteredChecklist.length === 0) {
              return null;
            }

            const isExpanded = normalizedQuery ? true : expandedRubroIds.includes(r.id);
            const subconjuntos = groupChecklistBySubconjunto(filteredChecklist, r.name);
            const allRubroCategories = Array.from(
              new Set(
                r.checklist
                  .map((c) => c.category?.trim())
                  .filter((c): c is string => Boolean(c))
              )
            );
            const catDatalistId = `cat-list-${r.id}`;

            return (
              <section
                key={r.id}
                className="rounded-xl border border-amber-500/60 bg-white dark:bg-slate-900 overflow-hidden shadow-xs"
              >
                {isAdmin && (
                  <datalist id={catDatalistId}>
                    {allRubroCategories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                )}

                {/* Rubro Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50/50 dark:bg-amber-950/20 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleExpandRubro(r.id)}
                    className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <span className="inline-flex h-2.5 w-2.5 rounded-full bg-amber-600 shrink-0" />
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {r.name}
                    </span>
                    <span className="rounded-md bg-white dark:bg-slate-800 border border-amber-300/80 dark:border-amber-800 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900 dark:text-amber-300 shrink-0">
                      {enabledItemsCount}/{totalItems} activas
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleExpandRubro(r.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      isExpanded
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    <span>{isExpanded ? 'Ocultar lista' : 'Seleccionar intervenciones'}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {/* Subconjuntos Body */}
                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Marcá las intervenciones visibles en el Reporte Digital o agregá nuevas en cada subconjunto:
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAllRubroInterventions(r.id, true)}
                          className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Marcar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllRubroInterventions(r.id, false)}
                          className="rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Desmarcar todas
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {subconjuntos.map((group) => {
                        const addKey = `${r.id}::${group.name}`;
                        const isAddingHere = activeAddKey === addKey;
                        const draft = subconjuntoDrafts[addKey] || { label: '', unit: '' };
                        const activeInGroup = group.items.filter(
                          (it) => it.enabled !== false
                        ).length;

                        return (
                          <div
                            key={addKey}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden"
                          >
                            {/* Subconjunto Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800/90 px-3.5 py-2 border-b border-slate-200 dark:border-slate-700">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-300 truncate">
                                  {group.name}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-slate-400 shrink-0">
                                  ({activeInGroup}/{group.items.length})
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveAddKey(isAddingHere ? null : addKey)
                                }
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition-colors cursor-pointer shrink-0 ${
                                  isAddingHere
                                    ? 'border-slate-400 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                                    : 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                                }`}
                              >
                                {isAddingHere ? (
                                  <>
                                    <X className="h-3 w-3" />
                                    <span>Cerrar</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" />
                                    <span>Agregar en este subconjunto</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {/* Items inside Subconjunto */}
                            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {group.items.map((item) => {
                                const isChecked = item.enabled !== false;
                                const itemEditKey = `${r.id}::${item.id}`;
                                const isEditingThis = isAdmin && editingKey === itemEditKey;

                                if (isEditingThis) {
                                  return (
                                    <div
                                      key={item.id}
                                      className="bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2"
                                    >
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                        <input
                                          type="text"
                                          value={editDraft.label}
                                          onChange={(e) =>
                                            setEditDraft((d) => ({ ...d, label: e.target.value }))
                                          }
                                          placeholder="Nombre de la intervención..."
                                          className="sm:col-span-6 rounded-md border border-amber-400 dark:border-amber-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-white"
                                        />
                                        <input
                                          type="text"
                                          list={catDatalistId}
                                          value={editDraft.category}
                                          onChange={(e) =>
                                            setEditDraft((d) => ({
                                              ...d,
                                              category: e.target.value,
                                            }))
                                          }
                                          placeholder="Subconjunto / temática"
                                          className="sm:col-span-4 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                                        />
                                        <input
                                          type="text"
                                          value={editDraft.unit}
                                          onChange={(e) =>
                                            setEditDraft((d) => ({ ...d, unit: e.target.value }))
                                          }
                                          placeholder="Unidad (opc.)"
                                          className="sm:col-span-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                                        />
                                      </div>
                                      <div className="flex justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setEditingKey(null)}
                                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                                        >
                                          <X className="h-3 w-3" />
                                          <span>Cancelar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleSaveEditItem(r.id, item.id)}
                                          className="inline-flex items-center gap-1 rounded-md bg-amber-600 hover:bg-amber-700 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                                        >
                                          <Check className="h-3 w-3" />
                                          <span>Guardar</span>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={item.id}
                                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors ${
                                      isChecked
                                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                                        : 'bg-slate-50/70 dark:bg-slate-900/40 text-slate-400 dark:text-slate-500'
                                    }`}
                                  >
                                    <label className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleRubroIntervention(r.id, item.id)}
                                        className="h-4 w-4 rounded accent-amber-600 shrink-0 cursor-pointer"
                                      />
                                      <span
                                        className={`font-medium leading-snug ${
                                          isChecked ? '' : 'line-through'
                                        }`}
                                      >
                                        {item.label}
                                      </span>
                                    </label>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {item.unit && (
                                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-400">
                                          Medición: {item.unit}
                                        </span>
                                      )}
                                      {item.custom && (
                                        <span className="rounded bg-amber-100 dark:bg-amber-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                          Taller
                                        </span>
                                      )}
                                      {isAdmin && (
                                        <button
                                          type="button"
                                          onClick={() => startEditingItem(r.id, item, group.name)}
                                          title="Editar intervención (Administrador)"
                                          className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                          <Edit2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                      {item.custom && (
                                        <button
                                          type="button"
                                          onClick={() => removeCustomRubroIntervention(r.id, item.id)}
                                          title="Eliminar intervención agregada por el taller"
                                          className="rounded p-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            {/* Inline Add Form for THIS Subconjunto */}
                            {isAddingHere && (
                              <div className="border-t border-dashed border-amber-400/80 dark:border-amber-700/70 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-2">
                                <span className="block text-[11px] font-bold text-amber-950 dark:text-amber-200">
                                  + Nueva intervención en &ldquo;{group.name}&rdquo;
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                  <input
                                    type="text"
                                    autoFocus
                                    value={draft.label}
                                    onChange={(e) =>
                                      setSubconjuntoDrafts((prev) => ({
                                        ...prev,
                                        [addKey]: { ...draft, label: e.target.value },
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddToSubconjunto(r.id, r.name, group.name);
                                      }
                                    }}
                                    placeholder="Describí la acción o intervención técnica..."
                                    className="sm:col-span-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                                  />
                                  <input
                                    type="text"
                                    value={draft.unit}
                                    onChange={(e) =>
                                      setSubconjuntoDrafts((prev) => ({
                                        ...prev,
                                        [addKey]: { ...draft, unit: e.target.value },
                                      }))
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddToSubconjunto(r.id, r.name, group.name);
                                      }
                                    }}
                                    placeholder="Unidad opc. (PSI, mm, V)"
                                    className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddToSubconjunto(r.id, r.name, group.name)
                                    }
                                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Agregar</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
