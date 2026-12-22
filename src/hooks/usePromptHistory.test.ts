import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePromptHistory } from './usePromptHistory';

beforeEach(() => localStorage.clear());

describe('usePromptHistory', () => {
  it('프롬프트를 추가하면 최근 순으로 쌓이고 중복은 앞으로 옮겨진다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('a'));
    act(() => result.current.addPrompt('b'));
    act(() => result.current.addPrompt('a'));
    expect(result.current.history).toEqual(['a', 'b']);
  });

  it('새로고침 후에도 히스토리가 복원된다', () => {
    const first = renderHook(() => usePromptHistory());
    act(() => first.result.current.addPrompt('카드'));
    first.unmount();

    const second = renderHook(() => usePromptHistory());
    expect(second.result.current.history).toEqual(['카드']);
  });

  it('기록 지우기를 하면 저장소에서도 비워진다', () => {
    const { result } = renderHook(() => usePromptHistory());
    act(() => result.current.addPrompt('카드'));
    act(() => result.current.clearHistory());
    expect(result.current.history).toEqual([]);
    expect(localStorage.getItem('rcg:promptHistory')).toBe('[]');
  });
});
