// provider 스트리밍 응답을 파싱하고 클라이언트용 이벤트로 변환·직렬화하는 순수 함수들.
// 부수효과(Bun.serve, fetch 등)가 없어 단위 테스트가 가능하다.
import { stripCodeFences, ensureRenderCall } from './generator';
import { mapApiError } from './errors';

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

const TRUNCATED_MESSAGE = '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.';
const BLOCKED_MESSAGE = '모델이 응답을 차단했습니다. 요청 내용을 바꿔 다시 시도해주세요.';
const EMPTY_MESSAGE = '생성된 코드가 비어 있습니다. 다시 시도해주세요.';

/** SSE 응답 본문에서 `data:` 값을 순서대로 꺼낸다. `[DONE]` 표식은 건너뛴다. 중간에 멈추면 업스트림 연결을 닫는다. */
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

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      yield* readEvents(false);
    }
    buffer += decoder.decode();
    yield* readEvents(true);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/**
 * Anthropic 스트림 이벤트에서 텍스트 조각을 꺼낸다.
 * 스트림 중간의 `error` 이벤트와 `max_tokens` 종료는 에러 메시지로 돌려준다.
 * 에러 메시지에는 서버의 503/429 분기가 읽는 상태 코드를 넣고, provider 가 준 상세 문구는 넣지 않는다.
 */
export function parseAnthropicEvent(json: unknown): { text: string; error?: string } {
  const event = json as {
    type?: string;
    delta?: { type?: string; text?: string; stop_reason?: string };
    error?: { type?: string };
  };

  if (event.type === 'error') {
    const errorType = event.error?.type ?? 'unknown';
    const code = errorType === 'overloaded_error' ? '503' : errorType === 'rate_limit_error' ? '429' : errorType;
    return { text: '', error: `Claude API error: ${code}` };
  }
  if (event.type === 'message_delta' && event.delta?.stop_reason === 'max_tokens') {
    return { text: '', error: TRUNCATED_MESSAGE };
  }
  if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return { text: event.delta.text ?? '' };
  }
  return { text: '' };
}

/** Google 스트림 청크에서 텍스트 조각과, 출력 잘림(MAX_TOKENS)·차단·에러 여부를 꺼낸다. */
export function extractGoogleDelta(json: unknown): { text: string; truncated: boolean; error?: string } {
  const chunk = json as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
    error?: { code?: number | string };
  };
  const candidate = chunk.candidates?.[0];
  const finishReason = candidate?.finishReason;
  const text = candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';

  if (chunk.error) {
    return { text, truncated: false, error: `Gemini API error: ${chunk.error.code ?? 'unknown'}` };
  }
  if (finishReason && finishReason !== 'STOP' && finishReason !== 'MAX_TOKENS') {
    return { text, truncated: false, error: BLOCKED_MESSAGE };
  }
  return { text, truncated: finishReason === 'MAX_TOKENS' };
}

/** Anthropic SSE 응답 본문을 텍스트 조각 스트림으로 변환한다. 에러 이벤트를 만나면 예외를 던진다. */
export async function* anthropicTextStream(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  for await (const data of parseSseData(body)) {
    const { text, error } = parseAnthropicEvent(JSON.parse(data));
    if (text) yield text;
    if (error) throw new Error(error);
  }
}

/** Google SSE 응답 본문을 텍스트 조각 스트림으로 변환한다. 잘림·차단·에러를 만나면 예외를 던진다. */
export async function* googleTextStream(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  for await (const data of parseSseData(body)) {
    const { text, truncated, error } = extractGoogleDelta(JSON.parse(data));
    if (text) yield text;
    if (error) throw new Error(error);
    if (truncated) throw new Error(TRUNCATED_MESSAGE);
  }
}

/**
 * 텍스트 조각을 클라이언트 이벤트(delta → done | error)로 변환한다.
 * 완료 시 코드펜스 제거와 render 호출 보강을 한 번만 수행한다.
 * 소비자가 중간에 멈추면(return) 원본 조각 스트림도 함께 정리된다.
 */
export async function* toStreamEvents(chunks: AsyncIterable<string>): AsyncGenerator<StreamEvent> {
  let full = '';
  try {
    for await (const text of chunks) {
      full += text;
      yield { type: 'delta', text };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    yield { type: 'error', error: mapApiError(message).error };
    return;
  }

  const code = ensureRenderCall(stripCodeFences(full));
  yield code.trim() ? { type: 'done', code } : { type: 'error', error: EMPTY_MESSAGE };
}

/** 이벤트를 한 줄 JSON(NDJSON)으로 직렬화한다. */
export function encodeStreamEvent(event: StreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}
