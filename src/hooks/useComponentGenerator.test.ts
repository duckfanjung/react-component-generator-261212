import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';
import { COMPONENTS_LIMIT } from '../utils/persistence';

function mockFetchOnce(code: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: true, json: async () => ({ code }) }),
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('useComponentGenerator 영속화', () => {
  it('생성한 컴포넌트가 새로고침 후에도 남고 createdAt 이 Date 로 복원된다', async () => {
    mockFetchOnce('render(<div />);');
    const first = renderHook(() => useComponentGenerator());
    await act(() => first.result.current.generate('카드', undefined, 'google'));
    await waitFor(() => expect(first.result.current.components).toHaveLength(1));
    first.unmount();

    const second = renderHook(() => useComponentGenerator());
    expect(second.result.current.components).toHaveLength(1);
    expect(second.result.current.components[0]).toMatchObject({
      prompt: '카드',
      code: 'render(<div />);',
    });
    expect(second.result.current.components[0].createdAt).toBeInstanceOf(Date);
  });

  it('삭제와 전체 삭제도 저장소에 반영된다', async () => {
    mockFetchOnce('render(<div />);');
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('a', undefined, 'google'));
    await act(() => result.current.generate('b', undefined, 'google'));
    expect(result.current.components).toHaveLength(2);

    act(() => result.current.removeComponent(result.current.components[0].id));
    expect(JSON.parse(localStorage.getItem('rcg:components')!)).toHaveLength(1);

    act(() => result.current.clearAll());
    expect(JSON.parse(localStorage.getItem('rcg:components')!)).toEqual([]);
  });

  it('컴포넌트는 최대 개수까지만 보관하고 오래된 것부터 버린다', async () => {
    mockFetchOnce('render(<div />);');
    const { result } = renderHook(() => useComponentGenerator());
    for (let i = 0; i < COMPONENTS_LIMIT + 2; i++) {
      await act(() => result.current.generate(`p${i}`, undefined, 'google'));
    }
    expect(result.current.components).toHaveLength(COMPONENTS_LIMIT);
    expect(result.current.components[0].prompt).toBe(`p${COMPONENTS_LIMIT + 1}`);
    expect(JSON.parse(localStorage.getItem('rcg:components')!)).toHaveLength(COMPONENTS_LIMIT);
  });
});
