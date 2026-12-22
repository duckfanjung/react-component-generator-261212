import { useCallback } from 'react';
import type { Provider } from '../types';
import { usePersistentState } from './usePersistentState';
import { STORAGE_KEYS, reviveApiKeys, reviveProvider } from '../utils/persistence';

const EMPTY_KEYS: Record<Provider, string> = { anthropic: '', google: '' };

/**
 * 선택한 provider 와 provider 별 API 키를 localStorage 에 유지한다.
 * 키를 provider 별로 따로 저장해, 다른 provider 의 키가 엉뚱한 API 로 전송되지 않게 한다.
 */
export function useProviderSettings() {
  const [provider, setProvider] = usePersistentState<Provider>(
    STORAGE_KEYS.provider,
    'google',
    reviveProvider,
  );
  const [apiKeys, setApiKeys] = usePersistentState<Record<Provider, string>>(
    STORAGE_KEYS.apiKeys,
    EMPTY_KEYS,
    reviveApiKeys,
  );

  const setApiKey = useCallback(
    (key: string) => setApiKeys((prev) => ({ ...prev, [provider]: key })),
    [provider, setApiKeys],
  );

  return { provider, setProvider, apiKey: apiKeys[provider], setApiKey };
}
