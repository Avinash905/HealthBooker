import type { PublicConfig, Role, SessionUser, SpecialtyDto } from '@healthbooker/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, ApiError } from './api';

/**
 * `user` is null both when signed out and when the check itself failed, so public pages just show.
 * Pages that need an account look at `failed` and offer a retry instead of acting signed out.
 */
export function useAuth() {
  const query = useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return (await api.get<{ user: SessionUser | null }>('/auth/me')).user;
      } catch (error) {
        // A refusal is an answer: signed out. Anything else means we still don't know.
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    staleTime: 60_000,
    // The first failure shows the page at once; useRecoverSignIn asks again in the background.
    retry: false,
    // Layouts and cards mount and unmount with the page; that must not re-send a failed request.
    retryOnMount: false,
  });
  return {
    user: query.data ?? null,
    // Only the first answer counts as loading: a later retry must not swap the page for a loader.
    isLoading: !query.isFetched,
    failed: query.data === undefined && query.isFetched,
    isFetching: query.isFetching,
    error: query.error,
    failures: query.errorUpdateCount,
    refetch: query.refetch,
  };
}

// Waits before asking again, after each failure. Then it stops until the person asks, or comes
// back to the tab.
const SIGN_IN_WAITS_MS = [1_000, 4_000, 15_000];

/** Mount once. Re-sends a sign-in check that got no answer, a few times and further apart. */
export function useRecoverSignIn() {
  const { error, failures, refetch } = useAuth();
  useEffect(() => {
    if (!(error instanceof ApiError)) return;
    // Only where the next answer could differ: no connection, "slow down", or a server fault.
    if (error.status !== 0 && error.status !== 429 && error.status < 500) return;
    const wait = SIGN_IN_WAITS_MS[failures - 1];
    if (wait === undefined) return;
    const timer = setTimeout(() => void refetch(), Math.max(wait, error.retryAfter * 1000));
    return () => clearTimeout(timer);
  }, [error, failures, refetch]);
}

export const homeFor = (role: Role) => (role === 'admin' ? '/admin' : '/app');

/** Swaps the signed-in user and drops every cached response that belonged to the old one. */
export function useSetUser() {
  const client = useQueryClient();
  return useCallback(
    (user: SessionUser | null) => {
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' && q.queryKey[0] !== 'public' });
      client.setQueryData(['me'], user);
    },
    [client],
  );
}

export const useSpecialties = () =>
  useQuery({
    queryKey: ['public', 'specialties'],
    queryFn: async () => (await api.get<{ items: SpecialtyDto[] }>('/specialties')).items,
    staleTime: 5 * 60_000,
  });

export const useConfig = () =>
  useQuery({
    queryKey: ['public', 'config'],
    queryFn: () => api.get<PublicConfig>('/config'),
    staleTime: Infinity,
  });

/** A copy of `value` that only updates once typing pauses. */
export function useDebounced<T>(value: T, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Re-renders every `ms` so time-based buttons (like "Join video visit") switch on by themselves. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(timer);
  }, [ms]);
  return now;
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Search, filters and page number kept in the address bar, so lists survive a refresh and the back button. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (values: Record<string, string>) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          if (!('page' in values)) next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { params, set, page: Number(params.get('page')) || 1 };
}
