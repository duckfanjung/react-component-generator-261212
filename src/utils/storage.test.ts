import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadJSON, saveJSON } from './storage';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('loadJSON', () => {
  it('저장된 값이 없으면 fallback 을 반환한다', () => {
    expect(loadJSON('k', ['기본'])).toEqual(['기본']);
  });

  it('저장된 JSON 을 파싱해서 반환한다', () => {
    localStorage.setItem('k', JSON.stringify({ a: 1 }));
    expect(loadJSON('k', { a: 0 })).toEqual({ a: 1 });
  });

  it('JSON 이 깨져 있으면 fallback 을 반환한다', () => {
    localStorage.setItem('k', '{깨진');
    expect(loadJSON('k', 'fb')).toBe('fb');
  });

  it('parse 가 값을 변환해서 반환하면 그 결과를 쓴다', () => {
    localStorage.setItem('k', JSON.stringify(['a', 'b']));
    const parse = (raw: unknown) => (Array.isArray(raw) ? raw.length : undefined);
    expect(loadJSON('k', 0, parse)).toBe(2);
  });

  it('parse 가 undefined 를 반환하면(형식 불일치) fallback 을 반환한다', () => {
    localStorage.setItem('k', JSON.stringify({ not: 'array' }));
    const parse = (raw: unknown) => (Array.isArray(raw) ? raw.length : undefined);
    expect(loadJSON('k', -1, parse)).toBe(-1);
  });

  it('localStorage 접근이 throw 해도 fallback 을 반환한다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(loadJSON('k', 'fb')).toBe('fb');
  });
});

describe('saveJSON', () => {
  it('값을 JSON 문자열로 저장한다', () => {
    saveJSON('k', { a: [1, 2] });
    expect(localStorage.getItem('k')).toBe('{"a":[1,2]}');
  });

  it('용량 초과 등으로 setItem 이 throw 해도 예외를 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveJSON('k', 'v')).not.toThrow();
  });
});
