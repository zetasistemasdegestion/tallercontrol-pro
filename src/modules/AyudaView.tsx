import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Download,
  Eye,
  FileText,
  Film,
  Lightbulb,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ModuleId, ZETA_FOOTER_TEXT } from '../types';
import { buildCommercialManualPdf } from '../utils/pdfGenerator';
import { buildOnePageBrochurePdf } from '../utils/brochurePdfGenerator';
import { getCommercialDemoSnapshot } from '../data/seedData';
import { formatCurrency } from '../utils/formatters';
import { FacebookPromoVideoModal } from '../components/FacebookPromoVideoModal';

const MODULE_GUIDES: { id: ModuleId; title: string; summary: string; adminOnly?: boolean }[] = [
  {
    id: 'inicio',
    title: 'Inicio',
    summary:
      'Estado de conexión y respaldo automático en Google (en verde), turnos activos y recordatorios de service próximos.',
  },
  {
    id: 'turnos',
    title: 'Turnos & Calendario',
    summary:
      'Agenda con Google Calendar. Al pasar un turno a "Listo" podés abrir el reporte precargado y al emitirlo pasa solo a "Entregado".',
  },
  {
    id: 'admision',
    title: 'Admisión de Vehículo',
    summary:
      'Recepción con checklist de ingreso, hasta 10 fotos de calidad media, previsualización PDF, guardado en Drive (retención 5 años) y envío por WhatsApp.',
  },
  {
    id: 'reportes',
    title: 'Reportes Digitales',
    summary:
      'Órdenes OT correlativas no editables, selección por checkbox de intervenciones agrupadas por temática principal (resumen de tareas automático no editable + observaciones editables), PDF firmado y envío por Drive + WhatsApp.',
  },
  {
    id: 'intervenciones',
    title: 'Intervenciones',
    summary:
      'Selección con checkbox de las acciones técnicas y temáticas que aparecerán en el Reporte Digital para las especialidades habilitadas del taller.',
  },
  {
    id: 'clientes',
    title: 'Clientes',
    summary:
      'Ficha del cliente con vehículos asociados, opción de desvincular unidades vendidas (conservando historial), WhatsApp y Excel.',
  },
  {
    id: 'vehiculos',
    title: 'Legajo de Vehículos',
    summary:
      'Ficha técnica de autos y motos, filtro "Sin titular", consulta/descarga/reenvío de cada orden PDF y descarga del Legajo completo en PDF.',
  },
  {
    id: 'presupuestos',
    title: 'Presupuestos',
    summary:
      'Cotizaciones con repuestos, mano de obra, descuentos, reincorporación de vehículos sin titular, PDF y envío por WhatsApp.',
  },
  {
    id: 'caja',
    title: 'Caja & Finanzas',
    summary:
      'Control de ingresos y egresos por rubro y período con gráfico evolutivo de saldo acumulado.',
  },
  {
    id: 'metricas',
    title: 'Métricas',
    summary:
      'Filtros en cascada, conversión de presupuestos, curva de Pareto 80/20, estacionalidad interanual y ranking de intervenciones técnicas por temática.',
  },
  {
    id: 'mapa',
    title: 'Mapa',
    summary:
      'Geolocalización automática de domicilios de clientes en mapa interactivo al ingresar a la sección.',
  },
  {
    id: 'recordatorios',
    title: 'Recordatorios',
    summary:
      'Alertas de services vencidos o próximos (solo vehículos con titular activo) y aviso preventivo en un clic por WhatsApp.',
  },
  {
    id: 'proveedores',
    title: 'Proveedores',
    summary:
      'Agenda de casas de repuestos por especialidad con acceso rápido y exportación a Excel (.xlsx).',
  },
  {
    id: 'ajustes',
    title: 'Ajustes (Admin)',
    summary:
      'Exclusivo Administrador General: habilitación de los 12 rubros, logo, firma digital, claves PIN e integración con Google Sheets, Drive y Calendar.',
    adminOnly: true,
  },
];

export const AyudaView: React.FC = () => {
  const { db, role, setActiveModule, notify } = useApp();
  const [manualMode, setManualMode] = useState<'demo' | 'real'>('demo');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [brochurePreviewOpen, setBrochurePreviewOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);

  const visibleGuides = MODULE_GUIDES.filter((m) => !m.adminOnly || role === 'admin');
  const demo = getCommercialDemoSnapshot();

  const handleDownloadManual = () => {
    const doc = buildCommercialManualPdf(manualMode, db);
    const suffix = manualMode === 'demo' ? 'Demo_Comercial' : 'Datos_Taller';
    doc.save(`Dossier_Marketing_TallerControlPro_6pag_${suffix}.pdf`);
    notify('success', 'Dossier de Marketing PDF (6 páginas A4) descargado.');
  };

  const handleDownloadBrochure = () => {
    const doc = buildOnePageBrochurePdf(db.settings);
    doc.save('Brochure_Marketing_TallerControlPro_1pag_A4.pdf');
    notify('success', 'Brochure de Marketing PDF (1 página A4) descargado.');
  };

  return (
    <div className="space-y-6">
      {/* 3-Step Quick Start Guide */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center gap-2 mb-4">
          <BookOpen className="h-5 w-5 text-amber-600" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Guía Rápida para el Taller en 3 Pasos
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              num: '01',
              title: 'Conectá Google y verificá el aviso en verde',
              desc: 'Al iniciar sesión con Google, cada cambio se respalda automáticamente en Google Sheets. Si se corta internet, podés seguir trabajando y el sistema sincroniza apenas vuelva la señal.',
            },
            {
              num: '02',
              title: 'Gestioná Turnos -> Reporte -> Entrega',
              desc: 'Cuando un turno pasa a estado "Listo", abrí el reporte con los datos precargados. Al emitir el PDF al cliente (descarga, impresión o WhatsApp), el turno cambia solo a "Entregado".',
            },
            {
              num: '03',
              title: 'Consultá Legajos e Historial Completo',
              desc: 'Desde Legajo de Vehículos podés consultar, descargar o reenviar cualquier orden anterior, bajar el Legajo completo en PDF o desvincular vehículos vendidos sin perder su historia.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4"
            >
              <div className="font-mono text-xs font-bold text-amber-700 dark:text-amber-400">
                Paso {step.num}
              </div>
              <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                {step.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Admin-Exclusive Marketing Kit (1-Page Brochure + 6-Page Dossier) */}
      {role === 'admin' && (
        <section className="rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          {/* 1-Page A4 Commercial Brochure (Highlight) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Exclusivo Administrador · Zeta Sistemas de Gestión</span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Brochure Comercial de 1 Página A4 (PDF)
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Folleto visual en una sola hoja A4 listo para enviar por WhatsApp o imprimir: explica el <strong>Por qué</strong>, <strong>Para qué</strong> y <strong>Cómo</strong>, con 4 capturas de la app, 1 de Métricas y 1 del Mapa con epígrafes breves.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setBrochurePreviewOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Eye className="h-4 w-4" />
                <span>Previsualizar Brochure</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadBrochure}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <FileText className="h-4 w-4" />
                <span>Descargar Brochure A4 (1 pág.)</span>
              </button>
            </div>
          </div>

          {/* Facebook Promo Video & Copy (20 sec HD) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Video Corto y Texto para Facebook (20 seg. · HD 1080×1080)
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Generá y descargá el video animado promocional listo para publicar en Facebook junto al texto comercial con los datos de contacto de Zeta Sistemas de Gestión.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setVideoModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Film className="h-4 w-4" />
                <span>Abrir Video y Texto Facebook</span>
              </button>
            </div>
          </div>

          {/* 6-Page Detailed Dossier */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Dossier Completo de Marketing y Presentación (6 Páginas A4)
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                Presentación detallada de los 12 módulos, flujos operativos y puesta en marcha en Google Cloud.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setManualMode('demo')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    manualMode === 'demo'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Datos Demo Comerciales
                </button>
                <button
                  type="button"
                  onClick={() => setManualMode('real')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    manualMode === 'real'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  Datos Reales del Taller
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Eye className="h-4 w-4" />
                <span>Previsualizar Páginas</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadManual}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Descargar Dossier PDF (6 pág.)</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Module Directory with Direct Access */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          Resumen de Módulos con Acceso Directo
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleGuides.map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => setActiveModule(mod.id)}
              className="group text-left rounded-lg border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-500 dark:hover:border-amber-600 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {mod.title}
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-amber-600 transition-colors shrink-0" />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {mod.summary}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Useful Tips & Key Workflows */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center gap-2 mb-3">
          <Lightbulb className="h-5 w-5 text-amber-600" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Consejos Útiles y Flujos Clave del Taller
          </h2>
        </div>
        <ul className="space-y-2.5 text-sm text-slate-800 dark:text-slate-300 list-disc pl-5">
          <li>
            <strong>Respaldo automático en Google:</strong> mantené la sesión de Google activa (aviso en verde) para que cada modificación se respalde sola en la nube. Si te quedás sin conexión, la barra superior te indica cuántos cambios están pendientes y los sube al reconectar.
          </li>
          <li>
            <strong>Especialidades e intervenciones técnicas por temática:</strong> la habilitación de los 12 rubros principales está reservada al <em>Administrador General (Zeta Sistemas)</em>, mientras que desde el menú <em>Intervenciones</em> el taller puede tildar con checkbox qué acciones desea ver al confeccionar un reporte o agregar intervenciones propias dentro de sus especialidades habilitadas.
          </li>
          <li>
            <strong>Reportes con selección por checkbox y resumen protegido:</strong> al crear un <em>Reporte Digital</em>, marcá con checkbox las intervenciones realizadas agrupadas por temática principal (indicando estado <em>OK</em>, <em>Atención</em> o <em>Reemplazado</em> y medición opcional). El cuadro de <em>Tareas / Intervenciones Realizadas</em> se completa automáticamente en modo no editable, dejando libre el campo de <em>Observaciones / Recomendaciones</em> para notas adicionales.
          </li>
          <li>
            <strong>Turnos &rarr; Reporte &rarr; Entregado:</strong> al pasar un turno a estado <em>Listo</em>, usá la opción <em>Ir a generar reporte</em> (o el botón <em>Generar Reporte</em> del turno) para precargar todo. Apenas emitís el reporte al cliente (PDF, impresión o WhatsApp), el turno pasa automáticamente a <em>Entregado</em>.
          </li>
          <li>
            <strong>Numeración protegida de Órdenes (OT-XXXX):</strong> los números de orden son correlativos y no editables. Si eliminás un reporte, ese número queda reservado y nunca se reutiliza en nuevas órdenes.
          </li>
          <li>
            <strong>Venta de vehículos y cambio de titular:</strong> desde la ficha de un cliente podés <em>Desvincular</em> un vehículo que vendió. Su legajo e historial técnico siguen guardados como <em>Sin titular asignado</em> (sin enviar recordatorios al ex dueño) y al volver con su nuevo propietario podrás reincorporarlo asignando el nuevo titular al emitir el reporte.
          </li>
          <li>
            <strong>Legajo Completo e Historial en PDF:</strong> dentro de <em>Legajo de Vehículos &rarr; Historial</em>, podés ver, descargar o reenviar cualquier orden pasada y descargar un PDF completo con la ficha técnica y toda la historia de servicios del vehículo.
          </li>
          <li>
            <strong>Acceso rápido y seguro por rol:</strong> en la pantalla de ingreso podés tildar <em>Recordar clave en este dispositivo</em> para entrar más rápido. Usá la clave de <em>Mecánico / Técnico</em> en tablets o celulares de fosa para impedir cambios en Ajustes o desconexiones de Google.
          </li>
        </ul>
      </section>

      {/* 6-Page Marketing Dossier Preview Modal (Admin) */}
      {previewOpen && role === 'admin' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Previsualización Dossier de Marketing (6 Páginas A4) ·{' '}
                  {manualMode === 'demo' ? 'Datos Demo Comerciales' : 'Datos Reales del Taller'}
                </h3>
                <p className="text-xs text-slate-700 dark:text-slate-400">
                  Listo para enviar a talleres interesados · Pie obligatorio en cada página: {ZETA_FOOTER_TEXT}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadManual}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  page: 'Página 1 · Portada Comercial',
                  title: manualMode === 'demo' ? demo.workshopName : db.settings.workshopName,
                  body: 'Propuesta de valor de TallerControl Pro: web móvil/PC sin instalaciones, respaldo automático en Google, flujo Turno -> Reporte -> Entregado e imagen profesional.',
                },
                {
                  page: 'Página 2 · Roles y Nube Automática',
                  title: 'Administrador vs Mecánico + Google Cloud',
                  body: 'Acceso seguro por PIN (con opción de recordar clave), respaldo automático en 8 hojas de Sheets, operación offline sin interrupciones, Calendar y Drive.',
                },
                {
                  page: 'Página 3 · Rubros e Intervenciones por Temática',
                  title: `${manualMode === 'demo' ? demo.activeRubros.length : db.settings.rubros.filter((r) => r.enabled).length} Rubros Activos`,
                  body: '12 especialidades organizadas por temática principal (Mecánica General, Inyección OBD2, Electricidad, Frenos, Suspensión, Lubricentro, Transmisión, Climatización, Gomería, Chapa y Pintura, Estética y Cerrajería) con intervenciones seleccionables por checkbox.',
                },
                {
                  page: 'Página 4 · Flujo Estrella y Reportes PDF',
                  title: 'Turnos, Órdenes OT Protegidas y Legajo',
                  body: `Muestra de Inicio, orden correlativa no editable ${manualMode === 'demo' ? demo.sampleReport.number : db.reports[0]?.number || 'OT-0001'}, Drive + WhatsApp, historial PDF y cambio de titular por venta.`,
                },
                {
                  page: 'Página 5 · Suite de 12 Módulos',
                  title: `Clientes: ${manualMode === 'demo' ? demo.kpis.clients : db.clients.length} · Saldo: ${manualMode === 'demo' ? demo.kpis.netBalance : formatCurrency(db.finances.reduce((s, f) => s + (f.type === 'Ingreso' ? f.amount : -f.amount), 0))}`,
                  body: 'Cuadro de valor comercial de los 12 módulos: Clientes, Legajos, Presupuestos, Caja evolutiva, Métricas en cascada, Mapa Leaflet, Recordatorios y Proveedores.',
                },
                {
                  page: 'Página 6 · Activación y Contacto',
                  title: 'Zeta Sistemas de Gestión',
                  body: 'Puesta en marcha llave en mano en 3 pasos sin scripts, invitación a demo en vivo y tarjeta de contacto (zetasistemasdegestion@gmail.com).',
                },
              ].map((card) => (
                <div
                  key={card.page}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 flex flex-col justify-between min-h-[175px]"
                >
                  <div>
                    <div className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
                      {card.page}
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {card.body}
                    </p>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-400 truncate">
                    {ZETA_FOOTER_TEXT}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 1-Page A4 Commercial Brochure Visual Preview Modal (Admin) */}
      {brochurePreviewOpen && role === 'admin' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 overflow-y-auto"
          onClick={() => setBrochurePreviewOpen(false)}
        >
          <div
            className="w-full max-w-4xl my-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 text-white px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold">
                  Vista Previa · Brochure Comercial 1 Página A4
                </h3>
                <p className="text-[11px] text-slate-300">
                  Diseño compacto de alto impacto: Por qué, Para qué, Cómo + 6 capturas con epígrafe
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBrochure}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Descargar PDF A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrochurePreviewOpen(false)}
                  aria-label="Cerrar"
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* A4 Sheet Mockup */}
            <div className="p-4 sm:p-6 max-h-[82vh] overflow-y-auto">
              <div className="mx-auto max-w-[760px] rounded-lg bg-white text-slate-900 shadow-lg border border-slate-200 overflow-hidden">
                {/* Hero Header */}
                <div className="bg-slate-900 text-white px-6 py-5 border-b-4 border-amber-600 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-bold tracking-wider uppercase text-amber-400">
                      Zeta Sistemas de Gestión · Software para Talleres de Autos y Motos
                    </div>
                    <h4 className="mt-1 text-2xl font-extrabold tracking-tight">
                      TallerControl Pro
                    </h4>
                    <p className="mt-1 text-xs text-slate-200">
                      Control Técnico, Turnos, Legajos, Métricas y mucho más en un solo lugar.
                    </p>
                  </div>
                  <div className="rounded-lg border border-amber-500/60 bg-slate-800/80 px-3.5 py-2.5 text-[11px] font-semibold space-y-1 shrink-0">
                    <div>• 100% Web · Móvil y PC</div>
                    <div>• Respaldo Google Cloud</div>
                    <div>• Reportes PDF + WhatsApp</div>
                    <div>• Agenda Google Calendar</div>
                  </div>
                </div>

                {/* Por Qué / Para Qué / Cómo */}
                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                      <div className="h-1.5 bg-amber-600" />
                      <div className="p-3">
                        <div className="text-[11px] font-extrabold text-amber-700">¿POR QUÉ?</div>
                        <div className="mt-0.5 text-xs font-bold text-slate-900">
                          Dejá atrás el papel y los cuadernos
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-700">
                          Evitá historiales perdidos, turnos superpuestos y presupuestos olvidados. Todo ordenado y respaldado.
                        </p>
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                      <div className="h-1.5 bg-blue-700" />
                      <div className="p-3">
                        <div className="text-[11px] font-extrabold text-blue-700">¿PARA QUÉ?</div>
                        <div className="mt-0.5 text-xs font-bold text-slate-900">
                          Más confianza y clientes que vuelven
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-700">
                          Entregá reportes PDF por WhatsApp, enviá avisos de service y decidí con caja y métricas reales.
                        </p>
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                      <div className="h-1.5 bg-emerald-600" />
                      <div className="p-3">
                        <div className="text-[11px] font-extrabold text-emerald-700">¿CÓMO?</div>
                        <div className="mt-0.5 text-xs font-bold text-slate-900">
                          Simple, en la nube y a tu medida
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-700">
                          Ingresás por enlace web con tu PIN desde celular o PC, con respaldo automático en Google.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 6 Capturas Preview Grid */}
                  <div>
                    <div className="flex items-center justify-between border-b border-slate-200 pb-1.5 mb-3">
                      <span className="text-xs font-extrabold tracking-wide text-slate-900">
                        ASÍ SE VE LA APP EN ACCIÓN
                      </span>
                      <span className="text-[10px] text-slate-500">
                        4 pantallas de la app · Métricas · Mapa
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {[
                        {
                          tag: 'APP · 01',
                          title: 'Panel de Inicio y Nube',
                          caption: 'Estado de respaldo Google en verde, indicadores del día y alertas de service.',
                          tone: 'amber',
                          preview: (
                            <div className="space-y-1.5">
                              <div className="rounded bg-emerald-50 border border-emerald-200 px-2 py-1 text-[9px] font-bold text-emerald-800">
                                ● Conectado con Google · Respaldo automático activo
                              </div>
                              <div className="grid grid-cols-4 gap-1 text-center">
                                {[['Clientes', '148'], ['Vehículos', '192'], ['Turnos', '6'], ['Alertas', '9']].map(([l, v]) => (
                                  <div key={l} className="rounded bg-white border border-slate-200 py-1">
                                    <div className="text-[8px] text-slate-500">{l}</div>
                                    <div className="font-mono text-[11px] font-extrabold text-slate-900">{v}</div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ),
                        },
                        {
                          tag: 'APP · 02',
                          title: 'Turnos & Google Calendar',
                          caption: 'Agenda por estado; al pasar a Listo genera el reporte con datos precargados.',
                          tone: 'amber',
                          preview: (
                            <div className="space-y-1 text-[9px]">
                              <div className="flex items-center justify-between rounded bg-white border border-slate-200 px-2 py-1">
                                <span className="font-semibold">09:00 · AF 482 KM Corolla</span>
                                <span className="rounded bg-amber-100 text-amber-800 px-1.5 py-0.5 font-bold">En Taller</span>
                              </div>
                              <div className="flex items-center justify-between rounded bg-white border border-emerald-400 px-2 py-1">
                                <span className="font-semibold">11:30 · A190 XYZ CB500X</span>
                                <span className="rounded bg-amber-600 text-white px-1.5 py-0.5 font-bold">Generar Reporte</span>
                              </div>
                            </div>
                          ),
                        },
                        {
                          tag: 'APP · 03',
                          title: 'Reportes PDF + WhatsApp',
                          caption: 'Órdenes OT correlativas con checklist, firma digital y envío en un clic.',
                          tone: 'amber',
                          preview: (
                            <div className="grid grid-cols-3 gap-1.5 text-[9px]">
                              <div className="col-span-2 rounded bg-white border border-slate-200 p-1.5 space-y-1">
                                <div className="rounded bg-slate-900 text-white px-1.5 py-0.5 font-mono font-bold">
                                  OT-0124 · AF 482 KM
                                </div>
                                <div className="flex justify-between text-slate-700">
                                  <span>Aceite + Filtros</span>
                                  <span className="font-bold text-blue-700">REEMP.</span>
                                </div>
                                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-100 pt-0.5">
                                  <span>TOTAL</span>
                                  <span className="text-amber-700">$ 198.500</span>
                                </div>
                              </div>
                              <div className="flex flex-col gap-1 justify-center">
                                <div className="rounded bg-emerald-600 text-white text-center py-1 font-bold">WhatsApp</div>
                                <div className="rounded bg-slate-900 text-white text-center py-1 font-bold">PDF A4</div>
                              </div>
                            </div>
                          ),
                        },
                        {
                          tag: 'APP · 04',
                          title: 'Legajo de Vehículos',
                          caption: 'Historial técnico por patente, descarga de legajo PDF y cambio de titular.',
                          tone: 'amber',
                          preview: (
                            <div className="space-y-1 text-[9px]">
                              <div className="flex items-center justify-between rounded bg-white border border-slate-200 px-2 py-1">
                                <span className="font-mono font-bold bg-slate-900 text-white px-1.5 py-0.5 rounded">AF 482 KM</span>
                                <span className="font-semibold text-slate-800">Corolla · 49.400 km</span>
                                <span className="rounded bg-amber-600 text-white px-1.5 py-0.5 font-bold">Legajo PDF</span>
                              </div>
                              <div className="flex justify-between rounded bg-white border border-slate-200 px-2 py-1 text-slate-700">
                                <span className="font-mono font-bold text-amber-700">OT-0124</span>
                                <span>Service 50.000 km + Frenos</span>
                                <span className="font-bold">$ 198.500</span>
                              </div>
                            </div>
                          ),
                        },
                        {
                          tag: 'MÉTRICAS',
                          title: 'Métricas Interactivas',
                          caption: 'Gráficos cruzados por marca y rubro trabajado para detectar tus servicios clave.',
                          tone: 'blue',
                          preview: (
                            <div className="grid grid-cols-2 gap-2 text-[9px]">
                              <div className="rounded bg-white border border-slate-200 p-1.5 space-y-1">
                                <div className="font-bold text-slate-800">Parque por Marca</div>
                                <div className="h-1.5 rounded bg-amber-600 w-11/12" />
                                <div className="h-1.5 rounded bg-slate-400 w-9/12" />
                                <div className="h-1.5 rounded bg-slate-300 w-7/12" />
                              </div>
                              <div className="rounded bg-white border border-slate-200 p-1.5 flex flex-col justify-between">
                                <div className="font-bold text-slate-800">Trabajos por Rubro</div>
                                <div className="flex items-end gap-1.5 h-8 pt-1">
                                  <div className="flex-1 bg-amber-600 rounded-t h-full" />
                                  <div className="flex-1 bg-blue-600 rounded-t h-4/5" />
                                  <div className="flex-1 bg-blue-600 rounded-t h-3/5" />
                                  <div className="flex-1 bg-blue-600 rounded-t h-2/5" />
                                </div>
                              </div>
                            </div>
                          ),
                        },
                        {
                          tag: 'MAPA',
                          title: 'Mapa de Taller y Clientes',
                          caption: 'Tu taller centrado con logo en azul y todos tus clientes ubicados automáticamente.',
                          tone: 'blue',
                          preview: (
                            <div className="relative h-[58px] rounded bg-slate-200/80 border border-slate-300 overflow-hidden">
                              <div className="absolute inset-y-0 right-0 w-4 bg-blue-200/80" />
                              <div className="absolute top-2 left-3 h-4 w-7 rounded bg-emerald-200/70" />
                              <div className="absolute top-2 left-10 h-3 w-3 rounded-full bg-amber-600 border border-white" />
                              <div className="absolute bottom-2 left-16 h-3 w-3 rounded-full bg-amber-600 border border-white" />
                              <div className="absolute top-3 right-12 h-3 w-3 rounded-full bg-amber-600 border border-white" />
                              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-blue-700 border-2 border-white shadow flex items-center justify-center text-[9px] font-extrabold text-white">
                                T
                              </div>
                              <div className="absolute bottom-1 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8px] font-bold text-slate-800 flex items-center gap-1.5">
                                <span className="inline-block h-1.5 w-1.5 rounded-full bg-blue-700" /> Taller
                                <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-600" /> Clientes
                              </div>
                            </div>
                          ),
                        },
                      ].map((item) => (
                        <div key={item.tag} className="space-y-1.5">
                          <div className="rounded-lg border border-slate-300 bg-slate-100 overflow-hidden">
                            <div className="flex items-center justify-between bg-slate-900 px-2.5 py-1 text-[9px] text-slate-200">
                              <span className="font-bold">{item.title}</span>
                              <span className="text-emerald-400 font-semibold">● Google OK</span>
                            </div>
                            <div className="p-2">{item.preview}</div>
                          </div>
                          <div>
                            <span
                              className={`text-[10px] font-extrabold ${
                                item.tone === 'blue' ? 'text-blue-700' : 'text-amber-700'
                              }`}
                            >
                              {item.tag}
                            </span>
                            <span className="text-[11px] font-bold text-slate-900">
                              {' '}· {item.title}
                            </span>
                            <p className="text-[10.5px] leading-snug text-slate-600">
                              {item.caption}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Bottom CTA */}
                  <div className="rounded-lg bg-slate-900 text-white p-4 border-l-4 border-amber-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">
                        ¿Querés probar TallerControl Pro en tu taller?
                      </div>
                      <p className="text-[11px] text-slate-300">
                        Activación llave en mano con tu logo, tus rubros y carga masiva de clientes y proveedores.
                      </p>
                    </div>
                    <div className="rounded-lg bg-amber-600 px-4 py-2 text-center shrink-0">
                      <div className="text-xs font-bold">Zeta Sistemas de Gestión</div>
                      <div className="text-[11px]">zetasistemasdegestion@gmail.com</div>
                    </div>
                  </div>
                </div>

                {/* Mandatory Footer */}
                <div className="border-t border-slate-200 px-5 py-2.5 flex items-center justify-between text-[10px] text-slate-500">
                  <span>{ZETA_FOOTER_TEXT}</span>
                  <span>Brochure Comercial · 1 Página A4</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Facebook Promo Video & Copy Modal (Admin) */}
      <FacebookPromoVideoModal
        open={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
      />
    </div>
  );
};

