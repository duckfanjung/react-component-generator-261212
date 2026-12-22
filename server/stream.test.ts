import { describe, it, expect } from 'vitest';
import {
  parseSseData,
  extractAnthropicDelta,
  extractGoogleDelta,
  encodeStreamEvent,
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

describe('extractAnthropicDelta', () => {
  it('content_block_delta 의 text_delta 에서 텍스트를 꺼낸다', () => {
    const json = { type: 'content_block_delta', delta: { type: 'text_delta', text: 'const A' } };
    expect(extractAnthropicDelta(json)).toBe('const A');
  });

  it('텍스트가 없는 이벤트는 빈 문자열을 반환한다', () => {
    expect(extractAnthropicDelta({ type: 'message_start' })).toBe('');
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
