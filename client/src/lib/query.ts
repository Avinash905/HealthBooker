import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError } from './api';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { silent?: boolean };
  }
}

/** An expired or revoked session shows up as a 401: sign the user out everywhere at once. */
function handleSignedOut(error: unknown) {
  if (error instanceof ApiError && error.status === 401 && queryClient.getQueryData(['me'])) {
    queryClient.setQueryData(['me'], null);
    toast.info('Your session ended. Please sign in again.');
  }
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleSignedOut }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _context, mutation) => {
      handleSignedOut(error);
      const expired = error instanceof ApiError && error.status === 401;
      if (!mutation.meta?.silent && !expired) toast.error(error.message);
    },
  }),
  defaultOptions: {
    // Send straight away even when offline, so the button gets an answer instead of spinning.
    mutations: { networkMode: 'always' },
    queries: {
      staleTime: 30_000,
      // Retrying a 4xx never helps.
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});
