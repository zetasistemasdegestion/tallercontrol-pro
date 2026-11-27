import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit2,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Supplier } from '../types';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  exportRowsToExcel,
  generateId,
  openExternalLink,
} from '../utils/formatters';
import { BulkSupplierImportModal } from '../components/BulkSupplierImportModal';

export const ProveedoresView: React.FC = () => {
  const { db, role, googleConnected, googleEmail, updateDb, requestConfirm, notify } = useApp();
  const isZetaOwner =
    role === 'admin' &&
    googleConnected &&
    googleEmail?.trim().toLowerCase() === 'zetasistemasdegestion@gmail.com';
  const [search, setSearch] = useState('');
  const [rubroFilter, setRubroFilter] = useState('Todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [form, setForm] = useState<Omit<Supplier, 'id'>>({
    name: '',
    rubroId: db.settings.rubros.find((r) => r.enabled)?.id || 'mecanica_general',
    contactName: '',
    phone: '',
    email: '',
    address: '',
    locality: '',
    notes: '',
  });

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.suppliers
      .filter((s) => {
        if (rubroFilter !== 'Todos' && s.rubroId !== rubroFilter) return false;
        if (!q) return true;
        return `${s.name} ${s.contactName} ${s.phone} ${s.address} ${s.locality} ${s.notes}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [db.suppliers, rubroFilter, search]);

  const openNew = () => {
    setEditingId(null);
    setForm({
      name: '',
      rubroId: db.settings.rubros.find((r) => r.enabled)?.id || 'mecanica_general',
      contactName: '',
      phone: '',
      email: '',
      address: '',
      locality: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditingId(s.id);
    setForm({ ...s });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (editingId) {
      updateDb((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === editingId ? { ...form, id: editingId } : s)),
      }));
      notify('success', 'Proveedor actualizado.');
    } else {
      updateDb((prev) => ({
        ...prev,
        suppliers: [{ ...form, id: generateId('sup') }, ...prev.suppliers],
      }));
      notify('success', 'Proveedor agregado.');
    }
    setModalOpen(false);
  };

  const handleDelete = async (s: Supplier) => {
    const confirmed = await requestConfirm({
      title: `Eliminar proveedor ${s.name}`,
      description: '¿Seguro que deseás eliminar esta casa de repuestos de la agenda?',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    updateDb((prev) => ({
      ...prev,
      suppliers: prev.suppliers.filter((x) => x.id !== s.id),
    }));
    notify('info', 'Proveedor eliminado.');
  };

  const handleExportExcel = () => {
    const rows = filteredSuppliers.map((s) => ({
      Proveedor: s.name,
      'Rubro / Especialidad': db.settings.rubros.find((r) => r.id === s.rubroId)?.name || s.rubroId,
      Contacto: s.contactName,
      Teléfono: s.phone,
      Email: s.email,
      Dirección: s.address,
      Localidad: s.locality,
      Notas: s.notes,
    }));
    exportRowsToExcel(rows, 'Proveedores', `Proveedores_TallerControl_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('success', 'Planilla Excel de proveedores descargada.');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar casa de repuestos, contacto o localidad..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:border-amber-600 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filtrar por especialidad"
            value={rubroFilter}
            onChange={(e) => setRubroFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="Todos">Rubro: Todos</option>
            {db.settings.rubros.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isZetaOwner && (
            <button
              type="button"
              onClick={() => setBulkImportOpen(true)}
              title="Uso exclusivo Zeta Sistemas (zetasistemasdegestion@gmail.com)"
              className="inline-flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2 text-sm font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/80 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>Carga Masiva</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Proveedor</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filteredSuppliers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-700 dark:text-slate-300">
            No se encontraron proveedores.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <th className="py-3 px-4">Casa de Repuestos</th>
                  <th className="py-3 px-4">Rubro / Especialidad</th>
                  <th className="py-3 px-4">Contacto / Teléfono</th>
                  <th className="py-3 px-4">Dirección</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredSuppliers.map((s) => {
                  const rubroName = db.settings.rubros.find((r) => r.id === s.rubroId)?.name || s.rubroId;
                  return (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{s.name}</div>
                        {s.notes && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                            {s.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {rubroName}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {s.contactName || '-'}
                        </div>
                        <div className="font-mono text-slate-700 dark:text-slate-400">
                          {s.phone || '-'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 dark:text-slate-300">
                        <div>{s.address || '-'}</div>
                        <div className="text-slate-600 dark:text-slate-400">{s.locality}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {s.phone && (
                            <button
                              type="button"
                              onClick={() => {
                                const footer = buildWorkshopWhatsAppFooter(db.settings);
                                const body = `Hola ${s.contactName || s.name}, les consulto por repuestos desde ${db.settings.workshopName}.`;
                                openExternalLink(
                                  buildWhatsAppUrl(
                                    s.phone,
                                    footer ? `${body}\n\n${footer}` : body
                                  )
                                );
                              }}
                              title="Consultar por WhatsApp"
                              className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(s)}
                            title="Editar"
                            className="rounded-lg p-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(s)}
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
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                {editingId ? 'Editar Proveedor' : 'Nuevo Proveedor / Repuestera'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Nombre / Razón Social
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Rubro / Especialidad
                  </label>
                  <select
                    value={form.rubroId}
                    onChange={(e) => setForm((p) => ({ ...p, rubroId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  >
                    {db.settings.rubros.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Persona de Contacto
                  </label>
                  <input
                    type="text"
                    value={form.contactName}
                    onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Dirección
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Localidad
                  </label>
                  <input
                    type="text"
                    value={form.locality}
                    onChange={(e) => setForm((p) => ({ ...p, locality: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Email y Notas
                </label>
                <input
                  type="email"
                  placeholder="Email de pedidos"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className="mb-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  placeholder="Condiciones, envíos, descuentos..."
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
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
                  className="rounded-lg bg-amber-600 hover:bg-amber-700 px-5 py-2 text-sm font-semibold text-white"
                >
                  Guardar Proveedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isZetaOwner && (
        <BulkSupplierImportModal open={bulkImportOpen} onClose={() => setBulkImportOpen(false)} />
      )}
    </div>
  );
};
