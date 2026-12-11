import type { DoctorOwnProfile } from '@healthbooker/shared';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** The signed-in doctor's own profile, hours and days off. */
export const ownProfileQuery = queryOptions({
  queryKey: ['doctor', 'profile'],
  queryFn: async () => (await api.get<{ profile: DoctorOwnProfile }>('/doctor/me')).profile,
});
