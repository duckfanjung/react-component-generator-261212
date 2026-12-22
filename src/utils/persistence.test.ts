import { describe, it, expect } from 'vitest';
import {
  reviveComponents,
  addToHistory,
  reviveApiKeys,
  reviveProvider,
  reviveHistory,
  HISTORY_LIMIT,
  COMPONENTS_LIMIT,
} from './persistence';

describe('reviveComponents', () => {
  it('JSON 으로 저장된 createdAt(문자열)을 Date 로 복원한다', () => {
    const raw = [{ id: '1', prompt: 'p', code: 'c', createdAt: '2026-01-02T03:04:05.000Z' }];
    const [item] = reviveComponents(raw)!;
    expect(item.createdAt).toBeInstanceOf(Date);
    expect(item.createdAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(item).toMatchObject({ id: '1', prompt: 'p', code: 'c' });
  });

  it('형식이 맞지 않는 항목은 버리고 나머지만 반환한다', () => {
    const raw = [
      { id: '1', prompt: 'p', code: 'c', createdAt: '2026-01-02T03:04:05.000Z' },
      { id: 2, prompt: 'p', code: 'c', createdAt: '2026-01-02T03:04:05.000Z' },
      { id: '3', prompt: 'p', code: 'c', createdAt: 'not-a-date' },
      null,
    ];
    expect(reviveComponents(raw)!.map((c) => c.id)).toEqual(['1']);
  });

  it('배열이 아니면 undefined 를 반환한다', () => {
    expect(reviveComponents({ a: 1 })).toBeUndefined();
  });
});

describe('addToHistory', () => {
  it('새 프롬프트를 맨 앞에 추가한다', () => {
    expect(addToHistory(['a'], 'b')).toEqual(['b', 'a']);
  });

  it('이미 있는 프롬프트는 중복 없이 맨 앞으로 옮긴다', () => {
    expect(addToHistory(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b']);
  });

  it('앞뒤 공백을 제거하고, 비어 있으면 추가하지 않는다', () => {
    expect(addToHistory(['a'], '  b  ')).toEqual(['b', 'a']);
    expect(addToHistory(['a'], '   ')).toEqual(['a']);
  });

  it('최대 개수를 넘으면 오래된 항목부터 버린다', () => {
    expect(addToHistory(['b', 'a'], 'c', 2)).toEqual(['c', 'b']);
  });
});

describe('reviveApiKeys', () => {
  it('provider 별 문자열 키 객체를 그대로 복원한다', () => {
    expect(reviveApiKeys({ anthropic: 'a', google: 'g' })).toEqual({ anthropic: 'a', google: 'g' });
  });

  it('없는 provider 는 빈 문자열로 채운다', () => {
    expect(reviveApiKeys({ google: 'g' })).toEqual({ anthropic: '', google: 'g' });
  });

  it('객체가 아니거나 값이 문자열이 아니면 undefined 를 반환한다', () => {
    expect(reviveApiKeys('x')).toBeUndefined();
    expect(reviveApiKeys({ google: 1 })).toBeUndefined();
  });
});

describe('reviveProvider', () => {
  it('유효한 provider 만 복원한다', () => {
    expect(reviveProvider('anthropic')).toBe('anthropic');
    expect(reviveProvider('google')).toBe('google');
    expect(reviveProvider('openai')).toBeUndefined();
  });
});

describe('reviveHistory', () => {
  it('문자열 배열만 복원한다', () => {
    expect(reviveHistory(['a', 'b'])).toEqual(['a', 'b']);
    expect(reviveHistory(['a', 1])).toBeUndefined();
    expect(reviveHistory('a')).toBeUndefined();
  });

});

describe('reviveHistory 정리', () => {
  it('중복과 빈 문자열을 제거하고 공백을 다듬는다 (먼저 나온 순서 유지)', () => {
    expect(reviveHistory(['a', ' b ', 'a', '', '  '])).toEqual(['a', 'b']);
  });

  it('최대 개수를 넘는 항목은 잘라낸다', () => {
    const many = Array.from({ length: 30 }, (_, i) => `p${i}`);
    expect(reviveHistory(many)).toHaveLength(HISTORY_LIMIT);
    expect(reviveHistory(many)![0]).toBe('p0');
  });
});

describe('reviveComponents 상한', () => {
  it('최대 개수를 넘으면 앞쪽(최신) 항목만 남긴다', () => {
    const raw = Array.from({ length: COMPONENTS_LIMIT + 5 }, (_, i) => ({
      id: String(i),
      prompt: 'p',
      code: 'c',
      createdAt: '2026-01-02T03:04:05.000Z',
    }));
    const result = reviveComponents(raw)!;
    expect(result).toHaveLength(COMPONENTS_LIMIT);
    expect(result[0].id).toBe('0');
  });
});
