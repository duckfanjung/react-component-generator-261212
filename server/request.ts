// /api/generate, /api/generate/stream 요청 본문을 검증하고 사용할 API 키를 결정하는 순수 함수.
// 두 라우트가 같은 검증을 공유한다.

export const MAX_PROMPT_LENGTH = 2000;

const PROVIDERS = ['anthropic', 'google'] as const;
type Provider = (typeof PROVIDERS)[number];

// API 키는 URL(Google)과 헤더(Anthropic)에 들어가므로 안전한 문자만 허용한다.
const API_KEY_PATTERN = /^[A-Za-z0-9_.-]{1,512}$/;

const ENV_NAMES: Record<Provider, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  google: 'GOOGLE_API_KEY',
};

export type ParsedGenerateRequest =
  | { ok: true; prompt: string; apiKey: string; provider: Provider }
  | { ok: false; status: 400; error: string };

const fail = (error: string): ParsedGenerateRequest => ({ ok: false, status: 400, error });

export function parseGenerateRequest(
  body: unknown,
  envKeys: Record<Provider, string | undefined>,
): ParsedGenerateRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return fail('요청 본문이 올바른 JSON 객체가 아닙니다.');
  }
  const { prompt, apiKey, provider = 'anthropic' } = body as Record<string, unknown>;

  if (!PROVIDERS.includes(provider as Provider)) {
    return fail('지원하지 않는 provider 입니다.');
  }
  const selected = provider as Provider;

  if (apiKey !== undefined && apiKey !== '') {
    if (typeof apiKey !== 'string' || !API_KEY_PATTERN.test(apiKey)) {
      return fail('API 키 형식이 올바르지 않습니다.');
    }
  }
  const resolvedKey = (typeof apiKey === 'string' && apiKey) || envKeys[selected];
  if (!resolvedKey) {
    return fail(`API key is required. Set ${ENV_NAMES[selected]} in .env or enter it manually.`);
  }

  if (typeof prompt !== 'string' || !prompt.trim()) {
    return fail('Prompt is required');
  }
  if ([...prompt].length > MAX_PROMPT_LENGTH) {
    return fail(`프롬프트는 ${MAX_PROMPT_LENGTH}자 이하로 입력해주세요.`);
  }

  return { ok: true, prompt, apiKey: resolvedKey, provider: selected };
}
