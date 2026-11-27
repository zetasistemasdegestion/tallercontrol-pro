import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, MessageCircle, Navigation, Wrench } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhatsAppUrl,
  buildWorkshopWhatsAppFooter,
  openExternalLink,
} from '../utils/formatters';

function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

function createClientPinIcon(label: string): L.DivIcon {
  const wrapper = document.createElement('div');
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.width = '30px';
  wrapper.style.height = '30px';
  wrapper.style.borderRadius = '9999px';
  wrapper.style.background = '#d97706';
  wrapper.style.color = '#ffffff';
  wrapper.style.fontWeight = '700';
  wrapper.style.fontSize = '12px';
  wrapper.style.border = '2px solid #ffffff';
  wrapper.style.boxShadow = '0 3px 10px rgba(15,23,42,0.35)';
  wrapper.style.fontFamily = 'Plus Jakarta Sans, sans-serif';
  wrapper.textContent = label;

  return L.divIcon({
    className: 'custom-leaflet-pin',
    html: wrapper,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
  });
}

function createWorkshopPinIcon(logoDataUrl: string, workshopName: string): L.DivIcon {
  const hasLogo = Boolean(logoDataUrl && isSafeImageSrc(logoDataUrl));

  const container = document.createElement('div');
  container.style.position = 'relative';
  container.style.width = '46px';
  container.style.height = '54px';
  container.style.display = 'flex';
  container.style.flexDirection = 'column';
  container.style.alignItems = 'center';
  container.title = workshopName || 'Mi Taller';

  const badge = document.createElement('div');
  badge.style.width = '44px';
  badge.style.height = '44px';
  badge.style.borderRadius = '9999px';
  badge.style.display = 'flex';
  badge.style.alignItems = 'center';
  badge.style.justifyContent = 'center';
  badge.style.overflow = 'hidden';
  badge.style.boxShadow = '0 6px 16px rgba(29,78,216,0.45), 0 0 0 3px rgba(255,255,255,0.95)';
  badge.style.boxSizing = 'border-box';

  if (hasLogo) {
    badge.style.background = '#ffffff';
    badge.style.border = '3px solid #1d4ed8';
    badge.style.padding = '3px';

    const img = document.createElement('img');
    img.src = logoDataUrl;
    img.alt = workshopName || 'Logo del taller';
    img.referrerPolicy = 'no-referrer';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'contain';
    img.style.borderRadius = '9999px';
    img.style.display = 'block';
    badge.appendChild(img);
  } else {
    badge.style.background = '#1d4ed8';
    badge.style.border = '3px solid #ffffff';

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', '#ffffff');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute(
      'd',
      'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z'
    );
    svg.appendChild(path);
    badge.appendChild(svg);
  }

  const pointer = document.createElement('div');
  pointer.style.width = '0';
  pointer.style.height = '0';
  pointer.style.marginTop = '-2px';
  pointer.style.borderLeft = '7px solid transparent';
  pointer.style.borderRight = '7px solid transparent';
  pointer.style.borderTop = '10px solid #1d4ed8';
  pointer.style.filter = 'drop-shadow(0 2px 3px rgba(15,23,42,0.35))';

  container.appendChild(badge);
  container.appendChild(pointer);

  return L.divIcon({
    className: 'custom-leaflet-workshop-pin',
    html: container,
    iconSize: [46, 54],
    iconAnchor: [23, 54],
    popupAnchor: [0, -52],
  });
}

export const MapaView: React.FC = () => {
  const { db, updateDb } = useApp();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const workshopMarkerRef = useRef<L.Marker | null>(null);
  const clientMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const geocodingRunningRef = useRef(false);
  const centeredWorkshopKeyRef = useRef<string | null>(null);
  const hasFittedFallbackRef = useRef(false);

  const [geocodingProgress, setGeocodingProgress] = useState<{
    active: boolean;
    processed: number;
    total: number;
  }>({ active: false, processed: 0, total: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const workshopAddressText = useMemo(
    () => [db.settings.address, db.settings.locality].filter(Boolean).join(', ').trim(),
    [db.settings.address, db.settings.locality]
  );

  const workshopGeocodeQuery = useMemo(
    () =>
      workshopAddressText
        ? [db.settings.address, db.settings.locality, 'Argentina'].filter(Boolean).join(', ')
        : '',
    [db.settings.address, db.settings.locality, workshopAddressText]
  );

  const workshopHasCoords =
    typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number';

  const workshopGeocodeAttempted =
    Boolean(workshopGeocodeQuery) && db.settings.geocodedAddress === workshopGeocodeQuery;

  const geocodedClients = useMemo(
    () => db.clients.filter((c) => typeof c.lat === 'number' && typeof c.lng === 'number'),
    [db.clients]
  );

  // Initialize Leaflet map ONCE (zero flicker), centered on the workshop if coordinates exist
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number'
        ? [db.settings.lat, db.settings.lng]
        : [-34.6037, -58.3816];
    const initialZoom =
      typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number' ? 13 : 11;

    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
    });

    if (typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number') {
      centeredWorkshopKeyRef.current = `${db.settings.lat},${db.settings.lng}`;
    }

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      workshopMarkerRef.current = null;
      clientMarkersRef.current.clear();
      centeredWorkshopKeyRef.current = null;
      hasFittedFallbackRef.current = false;
    };
  }, []);

  // Update markers cleanly without recreating the map
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    workshopMarkerRef.current = null;
    clientMarkersRef.current.clear();
    const bounds: [number, number][] = [];

    // 1. Workshop marker (distinct blue color + configured logo if available, elevated above client pins)
    if (typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number') {
      const workshopMarker = L.marker([db.settings.lat, db.settings.lng], {
        icon: createWorkshopPinIcon(db.settings.logoDataUrl, db.settings.workshopName),
        zIndexOffset: 1000,
      });

      const popupContent = document.createElement('div');
      popupContent.style.minWidth = '195px';
      popupContent.style.fontFamily = 'Plus Jakarta Sans, sans-serif';

      const tag = document.createElement('div');
      tag.style.display = 'inline-block';
      tag.style.fontSize = '10px';
      tag.style.fontWeight = '700';
      tag.style.letterSpacing = '0.06em';
      tag.style.textTransform = 'uppercase';
      tag.style.color = '#1d4ed8';
      tag.style.background = '#eff6ff';
      tag.style.border = '1px solid #bfdbfe';
      tag.style.borderRadius = '4px';
      tag.style.padding = '1px 6px';
      tag.style.marginBottom = '4px';
      tag.textContent = 'Ubicación del Taller';

      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.fontSize = '13px';
      title.style.color = '#0f172a';
      title.textContent = db.settings.workshopName || 'Mi Taller';

      const addr = document.createElement('div');
      addr.style.fontSize = '12px';
      addr.style.color = '#334155';
      addr.style.marginTop = '2px';
      addr.textContent = workshopAddressText || 'Dirección sin configurar';

      popupContent.appendChild(tag);
      popupContent.appendChild(title);
      popupContent.appendChild(addr);

      if (db.settings.phone) {
        const phone = document.createElement('div');
        phone.style.fontSize = '11px';
        phone.style.color = '#1d4ed8';
        phone.style.fontWeight = '600';
        phone.style.marginTop = '4px';
        phone.textContent = `Tel: ${db.settings.phone}`;
        popupContent.appendChild(phone);
      }

      workshopMarker.bindPopup(popupContent);
      workshopMarker.on('click', () => setSelectedId('workshop'));
      workshopMarker.addTo(layer);
      workshopMarkerRef.current = workshopMarker;
      bounds.push([db.settings.lat, db.settings.lng]);
    }

    // 2. Client markers (amber pins)
    geocodedClients.forEach((client) => {
      if (client.lat === undefined || client.lng === undefined) return;
      const vehs = db.vehicles.filter((v) => v.clientId === client.id);
      const initial = (client.name || 'C').trim().charAt(0).toUpperCase();
      const marker = L.marker([client.lat, client.lng], {
        icon: createClientPinIcon(initial),
      });

      const popupContent = document.createElement('div');
      popupContent.style.minWidth = '180px';
      popupContent.style.fontFamily = 'Plus Jakarta Sans, sans-serif';

      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.fontSize = '13px';
      title.style.color = '#0f172a';
      title.textContent = client.name;

      const addr = document.createElement('div');
      addr.style.fontSize = '12px';
      addr.style.color = '#334155';
      addr.style.marginTop = '2px';
      addr.textContent = [client.address, client.locality].filter(Boolean).join(', ');

      const info = document.createElement('div');
      info.style.fontSize = '11px';
      info.style.color = '#b45309';
      info.style.fontWeight = '600';
      info.style.marginTop = '4px';
      info.textContent = `${vehs.length} vehículo(s) · Tel: ${client.phone || '-'}`;

      popupContent.appendChild(title);
      popupContent.appendChild(addr);
      popupContent.appendChild(info);

      marker.bindPopup(popupContent);
      marker.on('click', () => setSelectedId(client.id));
      marker.addTo(layer);
      clientMarkersRef.current.set(client.id, marker);
      bounds.push([client.lat, client.lng]);
    });

    if (typeof db.settings.lat === 'number' && typeof db.settings.lng === 'number') {
      const workshopKey = `${db.settings.lat},${db.settings.lng}`;
      if (centeredWorkshopKeyRef.current !== workshopKey) {
        map.setView([db.settings.lat, db.settings.lng], 13);
        centeredWorkshopKeyRef.current = workshopKey;
      }
    } else if (bounds.length > 0 && !hasFittedFallbackRef.current) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      hasFittedFallbackRef.current = true;
    }
  }, [
    geocodedClients,
    db.vehicles,
    db.settings.lat,
    db.settings.lng,
    db.settings.logoDataUrl,
    db.settings.workshopName,
    db.settings.phone,
    workshopAddressText,
  ]);

  // Automatic background geocoding on entering Map section for workshop + missing client addresses
  useEffect(() => {
    if (geocodingRunningRef.current) return;

    type GeocodeTask =
      | { kind: 'workshop'; query: string }
      | { kind: 'client'; clientId: string; query: string };

    const queue: GeocodeTask[] = [];

    if (workshopGeocodeQuery && db.settings.geocodedAddress !== workshopGeocodeQuery) {
      queue.push({ kind: 'workshop', query: workshopGeocodeQuery });
    }

    db.clients.forEach((c) => {
      if (
        (typeof c.lat !== 'number' || typeof c.lng !== 'number') &&
        !c.geocodeAttempted &&
        Boolean((c.address || c.locality).trim())
      ) {
        queue.push({
          kind: 'client',
          clientId: c.id,
          query: [c.address, c.locality, 'Argentina'].filter(Boolean).join(', '),
        });
      }
    });

    if (queue.length === 0) return;

    let cancelled = false;
    geocodingRunningRef.current = true;
    setGeocodingProgress({ active: true, processed: 0, total: queue.length });

    const runQueue = async () => {
      for (let i = 0; i < queue.length; i++) {
        if (cancelled) break;
        const task = queue[i];
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(task.query)}`,
            { headers: { Accept: 'application/json' } }
          );
          let lat: number | undefined;
          let lng: number | undefined;
          if (res.ok) {
            const results = (await res.json()) as { lat: string; lon: string }[];
            if (results[0]) {
              lat = parseFloat(results[0].lat);
              lng = parseFloat(results[0].lon);
            }
          }

          if (!cancelled) {
            if (task.kind === 'workshop') {
              const valid = Number.isFinite(lat) && Number.isFinite(lng);
              updateDb(
                (prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    lat: valid ? lat : undefined,
                    lng: valid ? lng : undefined,
                    geocodedAddress: task.query,
                  },
                }),
                false
              );
            } else {
              updateDb(
                (prev) => ({
                  ...prev,
                  clients: prev.clients.map((c) =>
                    c.id === task.clientId
                      ? {
                          ...c,
                          lat: Number.isFinite(lat) ? lat : c.lat,
                          lng: Number.isFinite(lng) ? lng : c.lng,
                          geocodeAttempted: true,
                        }
                      : c
                  ),
                }),
                false
              );
            }
          }
        } catch {
          if (!cancelled) {
            if (task.kind === 'workshop') {
              updateDb(
                (prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    geocodedAddress: task.query,
                  },
                }),
                false
              );
            } else {
              updateDb(
                (prev) => ({
                  ...prev,
                  clients: prev.clients.map((c) =>
                    c.id === task.clientId ? { ...c, geocodeAttempted: true } : c
                  ),
                }),
                false
              );
            }
          }
        }

        if (!cancelled) {
          setGeocodingProgress({ active: true, processed: i + 1, total: queue.length });
        }

        // Polite throttle for Nominatim rate limit
        if (i < queue.length - 1 && !cancelled) {
          await new Promise((r) => window.setTimeout(r, 1100));
        }
      }

      if (!cancelled) {
        setGeocodingProgress({ active: false, processed: queue.length, total: queue.length });
      }
      geocodingRunningRef.current = false;
    };

    void runQueue();
    return () => {
      cancelled = true;
      geocodingRunningRef.current = false;
    };
  }, [db.clients.length, workshopGeocodeQuery, db.settings.geocodedAddress, updateDb]);

  const focusWorkshop = () => {
    setSelectedId('workshop');
    if (
      typeof db.settings.lat === 'number' &&
      typeof db.settings.lng === 'number' &&
      mapRef.current
    ) {
      mapRef.current.flyTo([db.settings.lat, db.settings.lng], 15, { duration: 0.7 });
      workshopMarkerRef.current?.openPopup();
    }
  };

  const focusClient = (lat?: number, lng?: number, id?: string) => {
    if (id) setSelectedId(id);
    if (typeof lat === 'number' && typeof lng === 'number' && mapRef.current) {
      mapRef.current.flyTo([lat, lng], 15, { duration: 0.7 });
      if (id) {
        clientMarkersRef.current.get(id)?.openPopup();
      }
    }
  };

  const hasWorkshopLogo = Boolean(
    db.settings.logoDataUrl && isSafeImageSrc(db.settings.logoDataUrl)
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Leaflet Map Canvas */}
      <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <MapPin className="h-4 w-4 text-amber-600" />
            <span>Ubicación Geográfica · Taller y Clientes</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Compact visual legend */}
            <div className="flex items-center gap-3 text-xs font-medium text-slate-700 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-blue-700 ring-2 ring-blue-200 dark:ring-blue-900" />
                Taller
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-amber-600 ring-2 ring-amber-200 dark:ring-amber-900" />
                Clientes
              </span>
            </div>

            <div className="text-xs text-slate-700 dark:text-slate-300 font-mono tabular-nums">
              {geocodingProgress.active
                ? `Geocodificando (${geocodingProgress.processed}/${geocodingProgress.total})...`
                : `${geocodedClients.length} de ${db.clients.length} clientes ubicados`}
            </div>
          </div>
        </div>
        <div
          ref={mapContainerRef}
          className="h-[460px] lg:h-[580px] w-full bg-slate-100 dark:bg-slate-800"
        />
      </div>

      {/* Workshop + Client Directory Sidebar */}
      <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col max-h-[632px]">
        {/* Highlighted Workshop Location Card */}
        <div
          className={`border-b border-blue-200/80 dark:border-blue-900/60 px-4 py-3.5 transition-colors ${
            selectedId === 'workshop'
              ? 'bg-blue-50 dark:bg-blue-950/50'
              : 'bg-blue-50/50 dark:bg-blue-950/25 hover:bg-blue-50 dark:hover:bg-blue-950/40'
          }`}
        >
          <div className="flex items-start justify-between gap-2.5">
            <button
              type="button"
              onClick={focusWorkshop}
              disabled={!workshopHasCoords}
              className="flex items-start gap-3 text-left min-w-0 flex-1 disabled:opacity-70"
            >
              <div className="h-10 w-10 shrink-0 rounded-full border-2 border-blue-700 bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shadow-sm">
                {hasWorkshopLogo ? (
                  <img
                    src={db.settings.logoDataUrl}
                    alt={db.settings.workshopName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-contain p-0.5"
                  />
                ) : (
                  <div className="h-full w-full bg-blue-700 text-white flex items-center justify-center">
                    <Wrench className="h-4 w-4" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Mi Taller
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {db.settings.workshopName || 'Taller sin nombre'}
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
                  {workshopAddressText || 'Sin dirección configurada en Ajustes'}
                </div>
                <div className="mt-1 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                  {workshopHasCoords
                    ? 'Ubicado en mapa · Tocá para centrar'
                    : !workshopAddressText
                      ? 'Cargá la dirección en Ajustes'
                      : workshopGeocodeAttempted
                        ? 'Domicilio no localizado · Revisá en Ajustes'
                        : 'Geocodificando ubicación...'}
                </div>
              </div>
            </button>

            {workshopHasCoords && (
              <button
                type="button"
                onClick={focusWorkshop}
                aria-label="Centrar en el taller"
                title="Centrar en el taller"
                className="rounded-lg p-1.5 text-blue-700 dark:text-blue-400 hover:bg-blue-100/80 dark:hover:bg-blue-900/60 shrink-0"
              >
                <Navigation className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Clientes en Mapa ({db.clients.length})
          </h3>
          <p className="text-xs text-slate-700 dark:text-slate-400">
            Las direcciones nuevas se geocodifican automáticamente al ingresar.
          </p>
        </div>

        <ul className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {db.clients.map((client) => {
            const hasCoords = typeof client.lat === 'number' && typeof client.lng === 'number';
            const isSelected = selectedId === client.id;
            return (
              <li
                key={client.id}
                className={`p-3.5 transition-colors ${
                  isSelected
                    ? 'bg-amber-50/70 dark:bg-amber-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => focusClient(client.lat, client.lng, client.id)}
                    disabled={!hasCoords}
                    className="text-left min-w-0 flex-1 disabled:opacity-60"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {client.name}
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
                      {[client.address, client.locality].filter(Boolean).join(', ') || 'Sin domicilio'}
                    </div>
                    <div className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {hasCoords
                        ? 'Ubicado en mapa · Tocá para centrar'
                        : client.geocodeAttempted
                          ? 'Domicilio no localizado'
                          : 'Pendiente de geocodificación'}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {hasCoords && (
                      <button
                        type="button"
                        onClick={() => focusClient(client.lat, client.lng, client.id)}
                        aria-label="Centrar en mapa"
                        className="rounded-lg p-1.5 text-amber-700 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-950/60"
                      >
                        <Navigation className="h-4 w-4" />
                      </button>
                    )}
                    {client.phone && (
                      <button
                        type="button"
                        onClick={() => {
                          const footer = buildWorkshopWhatsAppFooter(db.settings);
                          const body = `Hola ${client.name}, te escribimos desde ${db.settings.workshopName}.`;
                          openExternalLink(
                            buildWhatsAppUrl(
                              client.phone,
                              footer ? `${body}\n\n${footer}` : body
                            )
                          );
                        }}
                        aria-label="WhatsApp"
                        className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
