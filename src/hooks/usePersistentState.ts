import { useState, useEffect, type Dispatch, type SetStateAction } from 'react';
import { loadJSON, saveJSON } from '../utils/storage';

/** useState 와 같은 API 로, 값을 localStorage 에 저장하고 마운트 시 복원한다. */
export function usePersistentState<T>(
  key: string,
  initial: T,
  parse?: (raw: unknown) => T | undefined,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => loadJSON(key, initial, parse));

  useEffect(() => {
    saveJSON(key, value);
  }, [key, value]);

  return [value, setValue];
}
