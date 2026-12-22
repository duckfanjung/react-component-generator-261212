import { useState, useCallback, useRef } from 'react';
import { usePersistentState } from './usePersistentState';
import { STORAGE_KEYS, COMPONENTS_LIMIT, reviveComponents } from '../utils/persistence';
import { readStreamEvents } from '../utils/streamEvents';
import type { GeneratedComponent, Provider } from '../types';

/** 생성 중인 컴포넌트. 완료되면 같은 id 로 components 에 추가된다. */
export type StreamingComponent = GeneratedComponent;

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  streaming: StreamingComponent | null;
  isLoading: boolean;
  error: string | null;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = usePersistentState<GeneratedComponent[]>(
    STORAGE_KEYS.components,
    [],
    reviveComponents,
  );
  const [streaming, setStreaming] = useState<StreamingComponent | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 진행 중인 생성이 있으면 새 호출을 무시한다. 상태(streaming, isLoading)가 하나라서 겹치면 서로 지운다.
  const inFlight = useRef(false);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsLoading(true);
    setError(null);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const createdAt = new Date();
    let accumulated = '';
    let completed = false;

    try {
      const res = await fetch('/api/generate/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      // 스트림이 시작되기 전의 실패는 일반 JSON 에러 응답이다.
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to generate component');
      }

      for await (const event of readStreamEvents(res.body)) {
        if (event.type === 'delta') {
          accumulated += event.text;
          setStreaming({ id, prompt, code: accumulated, createdAt });
        } else if (event.type === 'error') {
          throw new Error(event.error);
        } else {
          const newComponent: GeneratedComponent = { id, prompt, code: event.code, createdAt };
          setComponents((prev) => [newComponent, ...prev].slice(0, COMPONENTS_LIMIT));
          setStreaming(null);
          completed = true;
        }
      }

      if (!completed) {
        throw new Error('생성이 중간에 끊겼습니다. 다시 시도해주세요.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      inFlight.current = false;
      setStreaming(null);
      setIsLoading(false);
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return { components, streaming, isLoading, error, generate, removeComponent, clearAll };
}
