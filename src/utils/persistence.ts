import type { GeneratedComponent, Provider } from '../types';

export const HISTORY_LIMIT = 20;
export const COMPONENTS_LIMIT = 50;

const PROVIDERS: Provider[] = ['anthropic', 'google'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** localStorage 에서 읽은 값을 GeneratedComponent[] 로 복원한다. 형식이 틀린 항목은 버린다. */
export function reviveComponents(raw: unknown): GeneratedComponent[] | undefined {
  if (!Array.isArray(raw)) return undefined;

  const result: GeneratedComponent[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const { id, prompt, code, createdAt } = item;
    if (typeof id !== 'string' || typeof prompt !== 'string' || typeof code !== 'string') continue;
    if (typeof createdAt !== 'string') continue;
    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) continue;
    result.push({ id, prompt, code, createdAt: date });
  }
  return result.slice(0, COMPONENTS_LIMIT);
}

/** 최근 사용한 프롬프트를 맨 앞에 두고, 중복을 제거하고, 최대 개수를 지킨다. */
export function addToHistory(history: string[], prompt: string, limit = HISTORY_LIMIT): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return history;
  return [trimmed, ...history.filter((item) => item !== trimmed)].slice(0, limit);
}

export function reviveApiKeys(raw: unknown): Record<Provider, string> | undefined {
  if (!isRecord(raw)) return undefined;
  const keys = { anthropic: '', google: '' } satisfies Record<Provider, string>;
  for (const provider of PROVIDERS) {
    const value = raw[provider];
    if (value === undefined) continue;
    if (typeof value !== 'string') return undefined;
    keys[provider] = value;
  }
  return keys;
}

export function reviveProvider(raw: unknown): Provider | undefined {
  return PROVIDERS.find((provider) => provider === raw);
}

export function reviveHistory(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw) || !raw.every((item) => typeof item === 'string')) return undefined;
  const cleaned = raw.map((item: string) => item.trim()).filter(Boolean);
  return [...new Set(cleaned)].slice(0, HISTORY_LIMIT);
}

export const STORAGE_KEYS = {
  apiKeys: 'rcg:apiKeys',
  provider: 'rcg:provider',
  promptHistory: 'rcg:promptHistory',
  components: 'rcg:components',
} as const;
