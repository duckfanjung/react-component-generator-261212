import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useProviderSettings } from './useProviderSettings';

beforeEach(() => localStorage.clear());

describe('useProviderSettings', () => {
  it('기본값은 google provider 와 빈 API 키다', () => {
    const { result } = renderHook(() => useProviderSettings());
    expect(result.current.provider).toBe('google');
    expect(result.current.apiKey).toBe('');
  });

  it('선택한 provider 를 저장하고 새로고침 후 복원한다', () => {
    const first = renderHook(() => useProviderSettings());
    act(() => first.result.current.setProvider('anthropic'));
    first.unmount();

    const second = renderHook(() => useProviderSettings());
    expect(second.result.current.provider).toBe('anthropic');
  });

  it('API 키를 현재 provider 의 키로 저장하고 새로고침 후 복원한다', () => {
    const first = renderHook(() => useProviderSettings());
    act(() => first.result.current.setApiKey('AIza-test'));
    first.unmount();

    const second = renderHook(() => useProviderSettings());
    expect(second.result.current.apiKey).toBe('AIza-test');
  });

  it('provider 를 바꾸면 그 provider 의 키가 보이고, 다른 provider 의 키는 보존된다', () => {
    const { result } = renderHook(() => useProviderSettings());
    act(() => result.current.setApiKey('google-key'));

    act(() => result.current.setProvider('anthropic'));
    expect(result.current.apiKey).toBe('');

    act(() => result.current.setApiKey('anthropic-key'));
    act(() => result.current.setProvider('google'));
    expect(result.current.apiKey).toBe('google-key');
  });
});
