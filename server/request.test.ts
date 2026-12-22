import { describe, it, expect } from 'vitest';
import { parseGenerateRequest, MAX_PROMPT_LENGTH } from './request';

const noEnv = { anthropic: undefined, google: undefined };

describe('parseGenerateRequest', () => {
  it('올바른 요청은 prompt, provider, 클라이언트 키를 돌려준다', () => {
    expect(parseGenerateRequest({ prompt: '카드', apiKey: 'AIza-abc_1.2', provider: 'google' }, noEnv)).toEqual({
      ok: true,
      prompt: '카드',
      apiKey: 'AIza-abc_1.2',
      provider: 'google',
    });
  });

  it('provider 를 생략하면 anthropic 으로 처리한다', () => {
    const result = parseGenerateRequest({ prompt: '카드', apiKey: 'sk-ant-1' }, noEnv);
    expect(result).toMatchObject({ ok: true, provider: 'anthropic' });
  });

  it('클라이언트 키가 없으면 해당 provider 의 서버 환경 키를 쓴다', () => {
    const env = { anthropic: 'env-anthropic', google: 'env-google' };
    expect(parseGenerateRequest({ prompt: '카드', provider: 'google' }, env)).toMatchObject({
      ok: true,
      apiKey: 'env-google',
    });
  });

  it('클라이언트 키가 있으면 서버 환경 키보다 우선한다', () => {
    const env = { anthropic: 'env-anthropic', google: 'env-google' };
    expect(parseGenerateRequest({ prompt: '카드', apiKey: 'mine', provider: 'google' }, env)).toMatchObject({
      apiKey: 'mine',
    });
  });

  it('빈 문자열 키는 없는 것으로 보고 서버 환경 키를 쓴다', () => {
    expect(parseGenerateRequest({ prompt: '카드', apiKey: '', provider: 'google' }, { ...noEnv, google: 'env-google' })).toMatchObject({
      apiKey: 'env-google',
    });
  });

  it('키가 어디에도 없으면 400 과 키 안내를 돌려준다', () => {
    expect(parseGenerateRequest({ prompt: '카드', provider: 'google' }, noEnv)).toEqual({
      ok: false,
      status: 400,
      error: 'API key is required. Set GOOGLE_API_KEY in .env or enter it manually.',
    });
    expect(parseGenerateRequest({ prompt: '카드' }, noEnv)).toMatchObject({
      status: 400,
      error: 'API key is required. Set ANTHROPIC_API_KEY in .env or enter it manually.',
    });
  });

  it.each([undefined, null, 'text', 42, ['a']])('본문이 JSON 객체가 아니면 400 이다 (%j)', (body) => {
    expect(parseGenerateRequest(body, noEnv)).toMatchObject({ ok: false, status: 400 });
  });

  it.each(['constructor', '__proto__', 'toString', 'openai', '', 7])(
    '허용되지 않은 provider 는 400 이다 (%j)',
    (provider) => {
      const result = parseGenerateRequest({ prompt: '카드', apiKey: 'k', provider }, { anthropic: 'x', google: 'y' });
      expect(result).toEqual({ ok: false, status: 400, error: '지원하지 않는 provider 입니다.' });
    },
  );

  it.each([undefined, '', '   ', 123, { a: 1 }, ['x']])('prompt 가 비었거나 문자열이 아니면 400 이다 (%j)', (prompt) => {
    expect(parseGenerateRequest({ prompt, apiKey: 'k' }, noEnv)).toEqual({
      ok: false,
      status: 400,
      error: 'Prompt is required',
    });
  });

  it('prompt 가 최대 길이를 넘으면 400 이다', () => {
    const result = parseGenerateRequest({ prompt: 'a'.repeat(MAX_PROMPT_LENGTH + 1), apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('prompt 가 최대 길이이면 통과한다', () => {
    const result = parseGenerateRequest({ prompt: 'a'.repeat(MAX_PROMPT_LENGTH), apiKey: 'k' }, noEnv);
    expect(result).toMatchObject({ ok: true });
  });

  it.each([123, { a: 1 }, ['k'], 'x&alt=json#', 'a b', 'k\nX-Evil: 1', 'a'.repeat(513)])(
    '문자열이 아니거나 형식이 올바르지 않은 apiKey 는 400 이다 (%j)',
    (apiKey) => {
      expect(parseGenerateRequest({ prompt: '카드', apiKey, provider: 'google' }, noEnv)).toEqual({
        ok: false,
        status: 400,
        error: 'API 키 형식이 올바르지 않습니다.',
      });
    },
  );
});
