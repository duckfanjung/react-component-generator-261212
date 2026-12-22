import type { StreamEvent } from '../types';

const PARSE_ERROR_MESSAGE = '서버 응답을 해석할 수 없습니다.';

// 서버가 보낸 한 줄을 파싱하고 이벤트 형식(type 별 필수 문자열 필드)을 검증한다.
function parseEvent(line: string): StreamEvent {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw new Error(PARSE_ERROR_MESSAGE);
  }

  const event = value as { type?: unknown; text?: unknown; code?: unknown; error?: unknown } | null;
  if (typeof event === 'object' && event !== null) {
    if (event.type === 'delta' && typeof event.text === 'string') return { type: 'delta', text: event.text };
    if (event.type === 'done' && typeof event.code === 'string') return { type: 'done', code: event.code };
    if (event.type === 'error' && typeof event.error === 'string') return { type: 'error', error: event.error };
  }
  throw new Error(PARSE_ERROR_MESSAGE);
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
