import { useCallback, useEffect } from 'react';
import type { Provider } from '../types';
import { usePersistentState } from './usePersistentState';
import { STORAGE_KEYS, reviveApiKeys, reviveProvider } from '../utils/persistence';

const EMPTY_KEYS: Record<Provider, string> = { anthropic: '', google: '' };

/**
 * 선택한 provider 는 localStorage 에, provider 별 API 키는 sessionStorage 에 유지한다.
 * 키는 탭을 닫으면 사라진다. 생성 코드가 같은 오리진에서 실행되어 localStorage 를
 * 읽을 수 있으므로, 키를 오래 남기지 않기 위함이다.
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
    sessionStorage,
  );

  // 이전 버전이 localStorage 에 평문으로 저장한 키를 제거한다.
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.apiKeys);
    } catch {
      // 저장소 접근이 막힌 환경에서는 무시한다.
    }
  }, []);

  const setApiKey = useCallback(
    (key: string) => setApiKeys((prev) => ({ ...prev, [provider]: key })),
    [provider, setApiKeys],
  );

  return { provider, setProvider, apiKey: apiKeys[provider], setApiKey };
}
