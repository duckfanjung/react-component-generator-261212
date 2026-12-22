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

  it('해석할 수 없는 줄이 오면 한국어 에러를 던진다', async () => {
    const stream = toStream(['not json\n']);
    await expect(collect(readStreamEvents(stream))).rejects.toThrow('서버 응답을 해석할 수 없습니다.');
  });

  it('소비자가 중간에 멈추면 응답 본문 reader 를 cancel 한다', async () => {
    let cancelled = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"type":"delta","text":"a"}\n{"type":"delta","text":"b"}\n'));
      },
      cancel() {
        cancelled = true;
      },
    });
    for await (const event of readStreamEvents(stream)) {
      expect(event).toEqual({ type: 'delta', text: 'a' });
      break;
    }
    expect(cancelled).toBe(true);
  });

  it.each([
    ['알 수 없는 type', '{"type":"nope"}'],
    ['type 이 없는 객체', '{"text":"a"}'],
    ['JSON 객체가 아닌 값', '42'],
    ['text 가 문자열이 아닌 delta', '{"type":"delta","text":1}'],
    ['code 가 없는 done', '{"type":"done"}'],
    ['code 가 문자열이 아닌 done', '{"type":"done","code":null}'],
    ['error 가 문자열이 아닌 error', '{"type":"error","error":{"a":1}}'],
  ])('형식이 올바르지 않은 이벤트(%s)는 한국어 에러를 던진다', async (_name, line) => {
    const stream = toStream([`${line}\n`]);
    await expect(collect(readStreamEvents(stream))).rejects.toThrow('서버 응답을 해석할 수 없습니다.');
  });
});
