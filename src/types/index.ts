export type Provider = 'anthropic' | 'google';

export interface GeneratedComponent {
  id: string;
  prompt: string;
  code: string;
  createdAt: Date;
}

// 서버 `/api/generate/stream` 이 보내는 NDJSON 이벤트 (server/stream.ts 의 StreamEvent 와 동일한 형식)
export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };
