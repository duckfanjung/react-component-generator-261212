import { describe, it, expect } from 'vitest';
import { readStreamEvents } from './streamEvents';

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

describe('readStreamEvents', () => {
  it('줄 단위 JSON 을 이벤트로 순서대로 읽는다', async () => {
    const stream = toStream(['{"type":"delta","text":"a"}\n{"type":"done","code":"b"}\n']);
    expect(await collect(readStreamEvents(stream))).toEqual([
      { type: 'delta', text: 'a' },
      { type: 'done', code: 'b' },
    ]);
  });

  it('청크 경계에서 줄이 잘려도 이어 붙여 읽는다', async () => {
    const stream = toStream(['{"type":"del', 'ta","text":"한글"}\n']);
    expect(await collect(readStreamEvents(stream))).toEqual([{ type: 'delta', text: '한글' }]);
  });

  it('마지막 줄에 개행이 없어도 읽는다', async () => {
    const stream = toStream(['{"type":"error","error":"x"}']);
    expect(await collect(readStreamEvents(stream))).toEqual([{ type: 'error', error: 'x' }]);
  });
});
