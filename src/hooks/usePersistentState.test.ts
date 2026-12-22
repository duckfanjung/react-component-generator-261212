import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePersistentState } from './usePersistentState';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('usePersistentState', () => {
  it('저장된 값이 없으면 초기값을 쓴다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init'));
    expect(result.current[0]).toBe('init');
  });

  it('마운트 시 저장된 값을 복원한다 (새로고침 시나리오)', () => {
    localStorage.setItem('k', JSON.stringify('저장됨'));
    const { result } = renderHook(() => usePersistentState('k', 'init'));
    expect(result.current[0]).toBe('저장됨');
  });

  it('값을 바꾸면 localStorage 에 저장한다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init'));
    act(() => result.current[1]('변경'));
    expect(result.current[0]).toBe('변경');
    expect(localStorage.getItem('k')).toBe('"변경"');
  });

  it('함수형 업데이트도 저장한다', () => {
    const { result } = renderHook(() => usePersistentState<number[]>('k', []));
    act(() => result.current[1]((prev) => [...prev, 1]));
    act(() => result.current[1]((prev) => [...prev, 2]));
    expect(localStorage.getItem('k')).toBe('[1,2]');
  });

  it('parse 로 형식이 틀린 저장값은 초기값으로 대체한다', () => {
    localStorage.setItem('k', JSON.stringify({ broken: true }));
    const parse = (raw: unknown) => (Array.isArray(raw) ? (raw as string[]) : undefined);
    const { result } = renderHook(() => usePersistentState<string[]>('k', ['기본'], parse));
    expect(result.current[0]).toEqual(['기본']);
  });

  it('storage 를 지정하면 그 저장소에만 저장하고 복원한다', () => {
    sessionStorage.setItem('k', JSON.stringify('세션값'));
    const { result } = renderHook(() =>
      usePersistentState('k', 'init', undefined, sessionStorage),
    );
    expect(result.current[0]).toBe('세션값');

    act(() => result.current[1]('변경'));
    expect(sessionStorage.getItem('k')).toBe('"변경"');
    expect(localStorage.getItem('k')).toBeNull();
  });
});
