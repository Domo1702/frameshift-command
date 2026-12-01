import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { command } from './bridge';

/** Privacy consents for sending data to an outside service. The backend enforces them on every request. */
export type ConsentKey =
  'external_opt_in' | 'spansh_opt_in' | 'ai_opt_in' | 'eddata_opt_in' | 'exobiology_canonn_opt_in';

const consentQuery = (key: ConsentKey) => ['consent', key] as const;

/**
 * The one way screens read a consent. Every reader shares one cached value, and `setConsent` updates it only after
 * the backend has stored the change, so no screen shows a consent the backend does not have.
 */
export function useConsent(key: ConsentKey) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: consentQuery(key),
    queryFn: async () => (await command<boolean | null>('get_preference', { key })) === true,
    staleTime: Infinity,
  });
  return {
    enabled: query.data === true,
    loading: query.isPending,
    error: query.error ? String(query.error) : '',
    set: (value: boolean) => setConsent(client, key, value),
  };
}

/** Stores a consent, then updates every screen. Rejects, leaving the old value shown, if the write fails. */
export async function setConsent(
  client: QueryClient,
  key: ConsentKey,
  value: boolean,
): Promise<void> {
  await command('set_preference', { key, value });
  client.setQueryData(consentQuery(key), value);
}
