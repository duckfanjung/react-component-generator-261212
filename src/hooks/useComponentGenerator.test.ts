import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';
import { COMPONENTS_LIMIT } from '../utils/persistence';

const encoder = new TextEncoder();

function ndjson(events: object[]): string {
  return events.map((event) => `${JSON.stringify(event)}\n`).join('');
}

function streamResponse(body: string): Response {
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } });
}

function mockFetchOnce(code: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(async () =>
      streamResponse(ndjson([{ type: 'delta', text: code }, { type: 'done', code }])),
    ),
  );
}

// 테스트가 이벤트를 하나씩 밀어 넣을 수 있는 스트림 응답
function mockControlledStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)));
  return {
    push: (event: object) => controller.enqueue(encoder.encode(ndjson([event]))),
    close: () => controller.close(),
  };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('useComponentGenerator 스트리밍', () => {
  it('스트림 조각이 도착할 때마다 streaming.code 가 누적된다', async () => {
    const stream = mockControlledStream();
    const { result } = renderHook(() => useComponentGenerator());

    let pending!: Promise<void>;
    act(() => {
      pending = result.current.generate('카드', undefined, 'google');
    });
    expect(result.current.isLoading).toBe(true);

    await act(async () => stream.push({ type: 'delta', text: 'const A' }));
    await waitFor(() => expect(result.current.streaming?.code).toBe('const A'));
    await act(async () => stream.push({ type: 'delta', text: ' = 1;' }));
    await waitFor(() => expect(result.current.streaming?.code).toBe('const A = 1;'));
    expect(result.current.streaming?.prompt).toBe('카드');
    expect(result.current.components).toHaveLength(0);

    await act(async () => {
      stream.push({ type: 'done', code: 'const A = 1;\nrender(<A />);' });
      stream.close();
      await pending;
    });
  });

  it('완료되면 같은 id 의 컴포넌트가 추가되고 streaming 은 비워진다', async () => {
    const stream = mockControlledStream();
    const { result } = renderHook(() => useComponentGenerator());

    let pending!: Promise<void>;
    act(() => {
      pending = result.current.generate('카드', undefined, 'google');
    });
    await act(async () => stream.push({ type: 'delta', text: 'x' }));
    await waitFor(() => expect(result.current.streaming).not.toBeNull());
    const streamingId = result.current.streaming!.id;

    await act(async () => {
      stream.push({ type: 'done', code: 'render(<div />);' });
      stream.close();
      await pending;
    });

    expect(result.current.streaming).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.components[0]).toMatchObject({
      id: streamingId,
      prompt: '카드',
      code: 'render(<div />);',
    });
  });

  it('스트림 도중 error 이벤트가 오면 에러를 표시하고 컴포넌트는 추가하지 않는다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        streamResponse(
          ndjson([{ type: 'delta', text: 'const A' }, { type: 'error', error: '코드가 잘렸습니다.' }]),
        ),
      ),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('코드가 잘렸습니다.');
    expect(result.current.streaming).toBeNull();
    expect(result.current.components).toHaveLength(0);
  });

  it('완료 이벤트 없이 스트림이 끊기면 에러를 표시하고 컴포넌트는 추가하지 않는다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(streamResponse(ndjson([{ type: 'delta', text: 'const A' }]))),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('생성이 중간에 끊겼습니다. 다시 시도해주세요.');
    expect(result.current.streaming).toBeNull();
    expect(result.current.components).toHaveLength(0);
  });

  it('스트림이 시작되기 전 HTTP 에러는 서버 메시지를 에러로 표시한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ error: '요청이 너무 많습니다.' }, { status: 429 })),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('요청이 너무 많습니다.');
    expect(result.current.streaming).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it('알 수 없는 이벤트를 받으면 컴포넌트를 저장하지 않고 에러를 표시한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(streamResponse(ndjson([{ type: 'nope' }]))),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('서버 응답을 해석할 수 없습니다.');
    expect(result.current.components).toHaveLength(0);
    expect(localStorage.getItem('rcg:components')).not.toContain('undefined');
  });

  it('생성 중에 다시 generate 를 호출하면 무시하고 먼저 시작한 생성만 완료한다', async () => {
    const stream = mockControlledStream();
    const { result } = renderHook(() => useComponentGenerator());

    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.generate('첫 번째', undefined, 'google');
      second = result.current.generate('두 번째', undefined, 'google');
    });
    await act(async () => {
      stream.push({ type: 'done', code: 'render(<div />);' });
      stream.close();
      await Promise.all([first, second]);
    });

    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    expect(result.current.components).toHaveLength(1);
    expect(result.current.components[0].prompt).toBe('첫 번째');
  });

  it('에러가 난 뒤 다시 생성하면 이전 에러가 지워진다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(Response.json({ error: '요청이 너무 많습니다.' }, { status: 429 })),
    );
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', undefined, 'google'));
    expect(result.current.error).toBe('요청이 너무 많습니다.');

    mockFetchOnce('render(<div />);');
    await act(() => result.current.generate('카드', undefined, 'google'));
    expect(result.current.error).toBeNull();
    expect(result.current.components).toHaveLength(1);
  });

  it('스트리밍 엔드포인트로 provider 와 함께 요청한다', async () => {
    mockFetchOnce('render(<div />);');
    const { result } = renderHook(() => useComponentGenerator());
    await act(() => result.current.generate('카드', 'AIza-key', 'google'));

    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('/api/generate/stream');
    expect(JSON.parse(String(init?.body))).toEqual({ prompt: '카드', apiKey: 'AIza-key', provider: 'google' });
  });
});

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
