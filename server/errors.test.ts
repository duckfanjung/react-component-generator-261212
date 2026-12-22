import { describe, it, expect } from 'vitest';
import { mapApiError } from './errors';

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

  it('그 외 메시지는 그대로 500 상태로 전달한다', () => {
    expect(mapApiError('생성된 코드가 너무 길어 잘렸습니다.')).toEqual({
      status: 500,
      error: '생성된 코드가 너무 길어 잘렸습니다.',
    });
  });
});
