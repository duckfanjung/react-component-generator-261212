import { describe, it, expect } from 'vitest';
import { mapApiError, TRUNCATED_MESSAGE, BLOCKED_MESSAGE, EMPTY_MESSAGE } from './errors';

describe('mapApiError', () => {
  it('503 이 포함된 메시지는 과부하 안내와 503 상태로 변환한다', () => {
    expect(mapApiError('Gemini API error: 503')).toEqual({
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('429 가 포함된 메시지는 요청 과다 안내와 429 상태로 변환한다', () => {
    expect(mapApiError('Claude API error: 429')).toEqual({
      status: 429,
      error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it.each([TRUNCATED_MESSAGE, BLOCKED_MESSAGE, EMPTY_MESSAGE])(
    '우리가 만든 안내 문구는 그대로 500 상태로 전달한다 (%s)',
    (message) => {
      expect(mapApiError(message)).toEqual({ status: 500, error: message });
    },
  );

  it('상태 코드만 담은 provider 에러 메시지는 그대로 500 상태로 전달한다', () => {
    expect(mapApiError('Claude API error: 401')).toEqual({ status: 500, error: 'Claude API error: 401' });
    expect(mapApiError('Gemini API error: api_error')).toEqual({
      status: 500,
      error: 'Gemini API error: api_error',
    });
  });

  it('JSON 파싱 에러 원문 같은 알 수 없는 메시지는 고정 문구로 바꾼다', () => {
    expect(mapApiError('JSON Parse error: Unexpected identifier "<html>"')).toEqual({
      status: 500,
      error: '요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('요청 URL 과 키가 섞인 네트워크 에러 메시지는 내용을 노출하지 않는다', () => {
    const leaked = 'Unable to connect: https://generativelanguage.googleapis.com/v1beta/x?key=AIza-secret';
    const result = mapApiError(leaked);
    expect(result.error).not.toContain('AIza-secret');
    expect(result.error).not.toContain('https://');
  });

  it('형식이 비슷해도 provider 이름 뒤에 임의 문자열이 붙으면 고정 문구로 바꾼다', () => {
    expect(mapApiError('Claude API error: <script>alert(1)</script>').error).toBe(
      '요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.',
    );
  });
});
