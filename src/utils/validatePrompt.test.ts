import { describe, it, expect } from 'vitest';
import { validatePrompt } from './validatePrompt';

describe('validatePrompt', () => {
  it('500자 이하이면 유효하고 길이를 반환한다', () => {
    expect(validatePrompt('프로필 카드')).toEqual({ valid: true, length: 6, max: 500 });
  });

  it('501자이면 무효이고 길이와 한도가 담긴 에러 메시지를 반환한다', () => {
    const result = validatePrompt('가'.repeat(501));
    expect(result.valid).toBe(false);
    expect(result.error).toBe('프롬프트는 500자 이하로 입력해주세요. (현재 501자)');
  });
});

describe('validatePrompt 경계 조건', () => {
  it('정확히 500자는 유효하다', () => {
    expect(validatePrompt('가'.repeat(500)).valid).toBe(true);
  });

  it('앞뒤 공백은 길이에 포함하지 않는다 (제출 시 trim 되므로)', () => {
    const result = validatePrompt(`  ${'가'.repeat(500)}  `);
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });

  it('이모지는 1자로 센다', () => {
    expect(validatePrompt('😀'.repeat(500)).valid).toBe(true);
  });
});
