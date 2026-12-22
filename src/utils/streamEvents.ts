import type { StreamEvent } from '../types';

function parseEvent(line: string): StreamEvent {
  try {
    return JSON.parse(line) as StreamEvent;
  } catch {
    throw new Error('서버 응답을 해석할 수 없습니다.');
  }
}

/** 서버가 보내는 NDJSON(한 줄에 이벤트 하나) 응답 본문을 이벤트로 읽는다. 중간에 멈추면 연결을 닫는다. */
export async function* readStreamEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.trim()) yield parseEvent(line);
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) yield parseEvent(buffer);
  } finally {
    await reader.cancel().catch(() => {});
  }
}
