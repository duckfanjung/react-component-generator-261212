// provider 스트리밍 응답을 파싱하고 클라이언트용 이벤트로 직렬화하는 순수 함수들.
// 부수효과(Bun.serve 등)가 없어 단위 테스트가 가능하다.

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

/** SSE 응답 본문에서 `data:` 값을 순서대로 꺼낸다. `[DONE]` 표식은 건너뛴다. */
export async function* parseSseData(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const readEvents = function* (flush: boolean) {
    const normalized = buffer.replace(/\r\n/g, '\n');
    const blocks = normalized.split('\n\n');
    buffer = flush ? '' : (blocks.pop() ?? '');
    for (const block of flush ? blocks.filter(Boolean) : blocks) {
      const data = block
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data && data !== '[DONE]') yield data;
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    yield* readEvents(false);
  }
  buffer += decoder.decode();
  yield* readEvents(true);
}

/** Anthropic `content_block_delta` 이벤트에서 텍스트 조각을 꺼낸다. */
export function extractAnthropicDelta(json: unknown): string {
  const event = json as { type?: string; delta?: { type?: string; text?: string } };
  if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return event.delta.text ?? '';
  }
  return '';
}

/** Google 스트림 청크에서 텍스트 조각과 출력 잘림(MAX_TOKENS) 여부를 꺼낸다. */
export function extractGoogleDelta(json: unknown): { text: string; truncated: boolean } {
  const chunk = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  };
  const candidate = chunk.candidates?.[0];
  return {
    text: candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '',
    truncated: candidate?.finishReason === 'MAX_TOKENS',
  };
}

/** 이벤트를 한 줄 JSON(NDJSON)으로 직렬화한다. */
export function encodeStreamEvent(event: StreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}
