import { Appointment, Client, Vehicle, WorkshopSettings } from '../types';
import { getAccessToken } from './googleAuth';

export function resolveWorkshopCalendarId(rawCalendarId?: string): string {
  const trimmed = (rawCalendarId || '').trim();
  return trimmed || 'primary';
}

export async function syncAppointmentToCalendar(
  appointment: Appointment,
  client: Client | undefined,
  vehicle: Vehicle | undefined,
  settings: WorkshopSettings
): Promise<{ eventId: string; calendarId: string }> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Conectá tu cuenta de Google para agendar turnos en Google Calendar.');
  }

  const targetCalendarId = resolveWorkshopCalendarId(
    appointment.googleCalendarId || settings.googleCalendarId
  );

  const rubroNames = appointment.rubros
    .map((id) => settings.rubros.find((r) => r.id === id)?.name || id)
    .join(', ');

  const startDateTime = new Date(`${appointment.date}T${appointment.time || '09:00'}:00`);
  const endDateTime = new Date(startDateTime.getTime() + 60 * 60 * 1000);

  const workshopLabel = settings.workshopName || 'TallerControl Pro';
  const summary = `[${workshopLabel}] ${vehicle ? `${vehicle.plate} (${vehicle.brand} ${vehicle.model})` : 'Turno'} — ${client?.name || 'Cliente'}`;
  const description = [
    `Taller: ${workshopLabel}`,
    `Cliente: ${client?.name || '-'}`,
    `Teléfono: ${client?.phone || '-'}`,
    `Vehículo: ${vehicle ? `${vehicle.type} · ${vehicle.brand} ${vehicle.model} (${vehicle.plate})` : '-'}`,
    `Rubros: ${rubroNames || '-'}`,
    `Estado: ${appointment.status}`,
    appointment.notes ? `Notas: ${appointment.notes}` : '',
    '',
    'TallerControl Pro · Desarrollo de Zeta Sistemas de Gestión',
  ]
    .filter(Boolean)
    .join('\n');

  const body = {
    summary,
    description,
    start: { dateTime: startDateTime.toISOString() },
    end: { dateTime: endDateTime.toISOString() },
    extendedProperties: {
      private: {
        workshopId: settings.workshopId || 'taller-zeta',
        workshopName: workshopLabel,
        appointmentId: appointment.id,
      },
    },
  };

  const isUpdate = Boolean(appointment.googleEventId);
  const encodedCal = encodeURIComponent(targetCalendarId);
  const endpoint = isUpdate
    ? `https://www.googleapis.com/calendar/v3/calendars/${encodedCal}/events/${encodeURIComponent(appointment.googleEventId!)}`
    : `https://www.googleapis.com/calendar/v3/calendars/${encodedCal}/events`;

  const res = await fetch(endpoint, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(
      `Error al sincronizar con Google Calendar (${res.status}). Verificá el ID de calendario en Ajustes: ${errText.slice(0, 160)}`
    );
  }

  const eventData = await res.json();
  return { eventId: eventData.id as string, calendarId: targetCalendarId };
}

export async function deleteAppointmentFromCalendar(
  googleEventId: string,
  calendarId?: string
): Promise<void> {
  const token = getAccessToken();
  if (!token || !googleEventId) return;

  const targetCalendarId = resolveWorkshopCalendarId(calendarId);
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(targetCalendarId)}/events/${encodeURIComponent(googleEventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const errText = await res.text();
    throw new Error(`No se pudo eliminar el evento de Google Calendar (${res.status}): ${errText.slice(0, 150)}`);
  }
}
