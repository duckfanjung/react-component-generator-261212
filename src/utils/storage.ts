export function loadJSON<T>(
  key: string,
  fallback: T,
  parse?: (raw: unknown) => T | undefined,
): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    const raw: unknown = JSON.parse(stored);
    if (!parse) return raw as T;
    return parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 용량 초과, 저장소 차단 등. 저장 실패가 앱 동작을 막지 않도록 무시한다.
  }
}
