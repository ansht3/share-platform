import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      gcTime: 5 * 60_000,
      retry: 1,
    },
  },
});

export const queryKeys = {
  me: ['me'] as const,
  feed: (radiusMeters: number, category?: string) => ['feed', radiusMeters, category ?? 'all'] as const,
  listing: (id: string) => ['listing', id] as const,
  myClaims: ['claims', 'mine'] as const,
  messages: (claimId: string) => ['chat', claimId] as const,
};
