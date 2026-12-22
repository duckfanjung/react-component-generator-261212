import { useState, useEffect, type Dispatch, type SetStateAction } from 'react';
import { loadJSON, saveJSON } from '../utils/storage';

/**
 * useState 와 같은 API 로, 값을 Web Storage 에 저장하고 마운트 시 복원한다.
 * storage 를 생략하면 localStorage, 탭을 닫으면 지워져야 하는 값은 sessionStorage 를 넘긴다.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  parse?: (raw: unknown) => T | undefined,
  storage: Storage = localStorage,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => loadJSON(key, initial, parse, storage));

  useEffect(() => {
    saveJSON(key, value, storage);
  }, [key, value, storage]);

  return [value, setValue];
}
