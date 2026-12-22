import { describe, it, expect } from 'vitest';
import {
  parseSseData,
  parseAnthropicEvent,
  extractGoogleDelta,
  encodeStreamEvent,
  anthropicTextStream,
  googleTextStream,
  toStreamEvents,
  toNdjsonStream,
} from './stream';

function toStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = [];
  for await (const item of iterable) items.push(item);
  return items;
}

describe('parseSseData', () => {
  it('SSE 이벤트의 data 값을 순서대로 꺼낸다', async () => {
    const stream = toStream(['event: a\ndata: {"x":1}\n\n', 'data: {"x":2}\n\n']);
    expect(await collect(parseSseData(stream))).toEqual(['{"x":1}', '{"x":2}']);
  });

  it('청크 경계에서 줄이 잘려도 이어 붙여 파싱한다', async () => {
    const stream = toStream(['data: {"x"', ':1}\n\ndata: {"x":2}\n', '\n']);
    expect(await collect(parseSseData(stream))).toEqual(['{"x":1}', '{"x":2}']);
  });

  it('CRLF 줄바꿈과 [DONE] 표식을 처리한다', async () => {
    const stream = toStream(['data: {"x":1}\r\n\r\ndata: [DONE]\r\n\r\n']);
    expect(await collect(parseSseData(stream))).toEqual(['{"x":1}']);
  });
});

describe('parseAnthropicEvent', () => {
  it('content_block_delta 의 text_delta 에서 텍스트를 꺼낸다', () => {
    const json = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'const A' } };
    expect(parseAnthropicEvent(json)).toEqual({ text: 'const A' });
  });

  it('텍스트가 없는 이벤트는 빈 텍스트를 반환한다', () => {
    expect(parseAnthropicEvent({ type: 'message_start' })).toEqual({ text: '' });
  });

  it('overloaded_error 이벤트는 503 이 포함된 에러 메시지로 변환한다', () => {
    const json = { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } };
    expect(parseAnthropicEvent(json)).toEqual({ text: '', error: 'Claude API error: 503' });
  });

  it('rate_limit_error 이벤트는 429 가 포함된 에러 메시지로 변환한다', () => {
    const json = { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } };
    expect(parseAnthropicEvent(json)).toEqual({ text: '', error: 'Claude API error: 429' });
  });

  it('그 외 error 이벤트는 에러 타입만 담은 메시지로 변환한다', () => {
    const json = { type: 'error', error: { type: 'api_error', message: 'secret detail' } };
    expect(parseAnthropicEvent(json)).toEqual({ text: '', error: 'Claude API error: api_error' });
  });

  it('에러 타입에 허용되지 않은 문자가 있으면 unknown 으로 바꾼다', () => {
    const json = { type: 'error', error: { type: '<script>x</script> 503' } };
    expect(parseAnthropicEvent(json)).toEqual({ text: '', error: 'Claude API error: unknown' });
  });

  it('stop_reason 이 max_tokens 이면 잘림 에러로 변환한다', () => {
    const json = { type: 'message_delta', delta: { stop_reason: 'max_tokens' } };
    expect(parseAnthropicEvent(json)).toEqual({
      text: '',
      error: '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.',
    });
  });
});

describe('extractGoogleDelta', () => {
  it('candidates 의 parts 텍스트를 이어 붙인다', () => {
    const json = { candidates: [{ content: { parts: [{ text: 'ab' }, { text: 'cd' }] } }] };
    expect(extractGoogleDelta(json)).toEqual({ text: 'abcd', truncated: false });
  });

  it('finishReason 이 MAX_TOKENS 이면 잘림으로 표시한다', () => {
    const json = { candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }] };
    expect(extractGoogleDelta(json)).toEqual({ text: 'x', truncated: true });
  });

  it('SAFETY 같은 비정상 finishReason 은 차단 에러로 표시한다', () => {
    const json = { candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] };
    expect(extractGoogleDelta(json)).toEqual({
      text: '',
      truncated: false,
      error: '모델이 응답을 차단했습니다. 요청 내용을 바꿔 다시 시도해주세요.',
    });
  });

  it('정상 종료(STOP)는 에러가 아니다', () => {
    const json = { candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'STOP' }] };
    expect(extractGoogleDelta(json)).toEqual({ text: 'x', truncated: false });
  });

  it('청크에 error 객체가 있으면 상태 코드가 포함된 에러 메시지로 변환한다', () => {
    expect(extractGoogleDelta({ error: { code: 503, message: 'overloaded' } })).toEqual({
      text: '',
      truncated: false,
      error: 'Gemini API error: 503',
    });
  });

  it('error.code 가 숫자 3자리가 아니면 unknown 으로 바꾼다', () => {
    expect(extractGoogleDelta({ error: { code: 'x y z' } })).toEqual({
      text: '',
      truncated: false,
      error: 'Gemini API error: unknown',
    });
  });

  it('candidates 가 없으면 빈 텍스트를 반환한다', () => {
    expect(extractGoogleDelta({})).toEqual({ text: '', truncated: false });
  });
});

describe('encodeStreamEvent', () => {
  it('이벤트를 한 줄 JSON(NDJSON)으로 직렬화한다', () => {
    expect(encodeStreamEvent({ type: 'delta', text: '한글\n줄' })).toBe(
      '{"type":"delta","text":"한글\\n줄"}\n',
    );
  });
});

describe('anthropicTextStream', () => {
  const sse = (events: object[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`);

  it('텍스트 조각만 순서대로 내보낸다', async () => {
    const stream = toStream(
      sse([
        { type: 'message_start' },
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } },
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'b' } },
        { type: 'message_stop' },
      ]),
    );
    expect(await collect(anthropicTextStream(stream))).toEqual(['a', 'b']);
  });

  it('스트림 중간 error 이벤트를 만나면 앞선 조각을 내보낸 뒤 예외를 던진다', async () => {
    const stream = toStream(
      sse([
        { type: 'content_block_delta', delta: { type: 'text_delta', text: 'a' } },
        { type: 'error', error: { type: 'overloaded_error' } },
      ]),
    );
    const received: string[] = [];
    await expect(
      (async () => {
        for await (const text of anthropicTextStream(stream)) received.push(text);
      })(),
    ).rejects.toThrow('Claude API error: 503');
    expect(received).toEqual(['a']);
  });
});

describe('googleTextStream', () => {
  const sse = (events: object[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`);
  const chunk = (text: string, finishReason?: string) => ({
    candidates: [{ content: { parts: [{ text }] }, ...(finishReason && { finishReason }) }],
  });

  it('텍스트 조각을 순서대로 내보낸다', async () => {
    const stream = toStream(sse([chunk('a'), chunk('b', 'STOP')]));
    expect(await collect(googleTextStream(stream))).toEqual(['a', 'b']);
  });

  it('MAX_TOKENS 로 끝나면 마지막 조각을 내보낸 뒤 잘림 에러를 던진다', async () => {
    const stream = toStream(sse([chunk('a'), chunk('b', 'MAX_TOKENS')]));
    const received: string[] = [];
    await expect(
      (async () => {
        for await (const text of googleTextStream(stream)) received.push(text);
      })(),
    ).rejects.toThrow('너무 길어 잘렸습니다');
    expect(received).toEqual(['a', 'b']);
  });

  it('SAFETY 로 끝나면 차단 에러를 던진다', async () => {
    const stream = toStream(sse([chunk('', 'SAFETY')]));
    await expect(collect(googleTextStream(stream))).rejects.toThrow('차단했습니다');
  });
});

describe('toStreamEvents', () => {
  it('JSON 이 아닌 SSE data 는 파서 에러 원문 대신 고정 문구의 error 이벤트가 된다', async () => {
    const body = toStream(['data: <html>502 Bad Gateway</html>\n\n']);
    const events = await collect(toStreamEvents(anthropicTextStream(body)));
    expect(events).toEqual([
      { type: 'error', error: '요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.' },
    ]);
  });

  async function* chunks(...texts: string[]) {
    for (const text of texts) yield text;
  }

  it('조각마다 delta 를 내보내고, 마지막에 후처리한 코드로 done 을 내보낸다', async () => {
    const events = await collect(toStreamEvents(chunks('```jsx\n', 'const Card = () => <div />;\n', '```')));
    expect(events.slice(0, 3)).toEqual([
      { type: 'delta', text: '```jsx\n' },
      { type: 'delta', text: 'const Card = () => <div />;\n' },
      { type: 'delta', text: '```' },
    ]);
    expect(events[3]).toEqual({
      type: 'done',
      code: 'const Card = () => <div />;\n\nrender(<Card />);',
    });
  });

  it('도중에 예외가 나면 앞선 delta 뒤에 한국어로 매핑된 error 를 내보내고 done 은 내보내지 않는다', async () => {
    async function* failing() {
      yield 'const A';
      throw new Error('Gemini API error: 503');
    }
    const events = await collect(toStreamEvents(failing()));
    expect(events).toEqual([
      { type: 'delta', text: 'const A' },
      { type: 'error', error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' },
    ]);
  });

  it('생성된 코드가 비어 있으면 done 대신 error 를 내보낸다', async () => {
    const events = await collect(toStreamEvents(chunks('   ')));
    expect(events.at(-1)).toEqual({ type: 'error', error: '생성된 코드가 비어 있습니다. 다시 시도해주세요.' });
    expect(events.some((e) => e.type === 'done')).toBe(false);
  });

  it('소비자가 중간에 멈추면 원본 조각 생성기도 정리된다', async () => {
    let cleaned = false;
    async function* source() {
      try {
        yield 'a';
        yield 'b';
      } finally {
        cleaned = true;
      }
    }
    const iterator = toStreamEvents(source())[Symbol.asyncIterator]();
    await iterator.next();
    await iterator.return?.(undefined);
    expect(cleaned).toBe(true);
  });
});

describe('parseSseData 정리', () => {
  it('소비자가 중간에 멈추면 업스트림 reader 를 cancel 한다', async () => {
    let cancelled = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: {"x":1}\n\ndata: {"x":2}\n\n'));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const data of parseSseData(stream)) {
      expect(data).toBe('{"x":1}');
      break;
    }
    expect(cancelled).toBe(true);
  });
});

describe('toNdjsonStream', () => {
  async function readAll(stream: ReadableStream<Uint8Array>): Promise<string> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text;
      text += decoder.decode(value, { stream: true });
    }
  }

  it('이벤트를 한 줄씩 NDJSON 으로 내보내고 끝나면 닫는다', async () => {
    async function* chunks() {
      yield 'const Card = () => <div />;';
    }
    const text = await readAll(toNdjsonStream(toStreamEvents(chunks()), () => {}));
    expect(text.trim().split('\n').map((line) => JSON.parse(line))).toEqual([
      { type: 'delta', text: 'const Card = () => <div />;' },
      { type: 'done', code: 'const Card = () => <div />;\n\nrender(<Card />);' },
    ]);
  });

  it('업스트림이 멈춰 있어도 취소하면 onCancel 로 연결을 끊어 정리가 끝난다', async () => {
    const controller = new AbortController();
    let cleaned = false;
    async function* hanging() {
      try {
        yield 'a';
        await new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () => reject(new Error('aborted')));
        });
      } finally {
        cleaned = true;
      }
    }
    const stream = toNdjsonStream(toStreamEvents(hanging()), () => controller.abort());
    const reader = stream.getReader();
    await reader.read(); // delta 'a'
    const pendingRead = reader.read(); // 업스트림이 멈춘 채로 대기 중인 읽기
    pendingRead.catch(() => {});

    await reader.cancel();

    expect(controller.signal.aborted).toBe(true);
    expect(cleaned).toBe(true);
  });
});
