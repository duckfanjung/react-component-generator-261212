import { useCallback } from 'react';
import { usePersistentState } from './usePersistentState';
import { STORAGE_KEYS, addToHistory, reviveHistory } from '../utils/persistence';

export function usePromptHistory() {
  const [history, setHistory] = usePersistentState<string[]>(
    STORAGE_KEYS.promptHistory,
    [],
    reviveHistory,
  );

  const addPrompt = useCallback(
    (prompt: string) => setHistory((prev) => addToHistory(prev, prompt)),
    [setHistory],
  );
  const clearHistory = useCallback(() => setHistory([]), [setHistory]);

  return { history, addPrompt, clearHistory };
}
