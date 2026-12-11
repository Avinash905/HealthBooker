import { VIDEO_JOIN_EARLY_MINUTES, VIDEO_JOIN_LATE_MINUTES, type AppointmentDto } from '@healthbooker/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

/** Everything that can change when an appointment does. */
export function useRefreshAppointments() {
  const client = useQueryClient();
  return useCallback(() => {
    for (const key of [
      'appointments',
      'appointment',
      'dashboard',
      'notifications',
      'doctor',
      'admin',
      'public',
    ]) {
      void client.invalidateQueries({ queryKey: [key] });
    }
  }, [client]);
}

export type VideoState = 'none' | 'early' | 'open' | 'over';

/** The video link opens shortly before the visit and stays open a little after it. */
export function videoState(
  a: Pick<AppointmentDto, 'mode' | 'status' | 'meetingUrl' | 'start' | 'end'>,
  now: number,
): VideoState {
  if (a.mode !== 'video' || a.status !== 'confirmed' || !a.meetingUrl) return 'none';
  if (now < Date.parse(a.start) - VIDEO_JOIN_EARLY_MINUTES * 60_000) return 'early';
  if (now > Date.parse(a.end) + VIDEO_JOIN_LATE_MINUTES * 60_000) return 'over';
  return 'open';
}

const calendarStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, '');

export function googleCalendarUrl(a: AppointmentDto) {
  const withWhom = a.viewer === 'doctor' ? a.patient.name : a.doctor.name;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Appointment with ${withWhom}`,
    dates: `${calendarStamp(a.start)}/${calendarStamp(a.end)}`,
    details: a.mode === 'video' && a.meetingUrl ? `Video visit: ${a.meetingUrl}` : 'Booked on HealthBooker',
    location:
      a.mode === 'video'
        ? 'Video call'
        : `${a.doctor.clinic.name}, ${a.doctor.clinic.address}, ${a.doctor.clinic.city}`,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export const isActive = (a: Pick<AppointmentDto, 'status'>) =>
  a.status === 'pending' || a.status === 'confirmed';
