# server/AGENTS.md

Bun 기반 API 프록시. 브라우저 대신 AI provider 를 호출하고 응답을 react-live 실행 가능한 코드로 정규화한다. 루트 규칙은 `../AGENTS.md` 참고.

## Tech Stack & Constraints

- 런타임은 Bun. `Bun.serve`, `process.env` 사용. 외부 HTTP 클라이언트 라이브러리 없이 전역 `fetch` 만 사용한다 (`index.ts:69`, `:101`).
- 엔드포인트 4개: `GET /api/config`, `POST /api/generate`, `POST /api/generate/stream`(NDJSON 스트리밍: `delta`/`done`/`error` 이벤트), `OPTIONS`. 클라이언트는 `/api/generate/stream` 을 쓴다. CORS 헤더는 `CORS_HEADERS` 를 모든 응답에 붙인다 (`index.ts:51-55`). 새 응답을 추가할 때 `{ headers: CORS_HEADERS }` 를 빠뜨리지 않는다.
- 이 폴더는 `tsconfig.node.json` 범위가 아니라 `tsconfig.app.json` 의 `include: ["src"]` 밖이다. 타입 오류가 `bun run build` 에서 잡히지 않을 수 있으므로 직접 주의한다.

## Implementation Patterns

- provider 호출 함수는 `callXxx(prompt, apiKey): Promise<string>` 형태로 텍스트만 반환한다. 후처리는 호출부에서 `ensureRenderCall(stripCodeFences(text))` 로 한 번만 수행한다 (`index.ts:188`).
- 여러 모델을 시도하는 provider 는 `withModelFallback(models, attempt)` 을 쓴다 (`index.ts:135`). 모두 실패하면 마지막 에러가 던져진다 (`fallback.ts:19`).
- 사용자에게 보이는 에러 문구는 한국어 (`index.ts:124`, `:196`, `:203`).
- 새 pure 함수는 `generator.ts`, `fallback.ts` 처럼 부수효과 없는 별도 파일에 두고 같은 이름의 `.test.ts` 를 옆에 둔다.

## Testing Strategy

```bash
bun run test server
```

- `vite.config.ts:20` 의 include 에 `server/**/*.test.ts` 가 포함되어 있다.
- `index.ts` 는 import 만으로 포트 3002 를 열기 때문에 테스트에서 import 하지 않는다.

## Local Golden Rules

- Do: 두 생성 라우트의 요청 검증은 `request.ts` 의 `parseGenerateRequest` 하나로 공유한다. provider 화이트리스트, prompt 타입·길이(`MAX_PROMPT_LENGTH`), apiKey 형식을 검증하고 실패하면 400. 라우트에 검증 코드를 복사하지 않는다.
- Don't: 클라이언트에 나가는 에러 문구에 업스트림 원문(파서 에러, 네트워크 예외)을 넣지 않는다. `mapApiError` 는 우리가 만든 안내 문구(`errors.ts` 상수)와 `Claude|Gemini API error: <상태코드|타입>` 형식만 통과시키고 나머지는 고정 문구로 바꾼다. 새 안내 문구는 `errors.ts` 에 상수로 추가한다.
- Do: 스트리밍 업스트림 호출에는 `AbortSignal`(연결 끊김 + `UPSTREAM_TIMEOUT_MS`)을 넘긴다. 클라이언트가 끊으면 `toNdjsonStream` 의 `onCancel` 이 abort 해서 멈춘 업스트림의 대기 중 읽기를 풀어야 정리가 끝난다.
- Don't: 에러 메시지에 요청 URL 을 넣지 않는다. Google URL 에 API 키가 있다 (`index.ts:99`).
- Don't: 에러 메시지에서 상태 코드 숫자를 빼지 않는다. 503/429 분기가 `message.includes` 에 의존한다 (`index.ts:194`, `:201`).
- Do: provider 응답이 잘렸는지 검사한다. Google 은 `finishReason === 'MAX_TOKENS'` (`index.ts:123`), 스트리밍 경로는 Google·Anthropic 모두 `stream.ts` 가 검사한다(`max_tokens`, `error` 이벤트, 차단). 비스트리밍 `callAnthropic` 에는 아직 없다. 새 provider 를 만들 때 빠뜨리지 않는다.
- Do: 스트리밍 변환 로직(SSE 파싱, 이벤트 변환, 후처리)은 `stream.ts` 에 두고 테스트한다. `index.ts` 는 fetch 와 `ReadableStream` 연결만 맡는다. 클라이언트가 끊으면 `cancel()` 이 업스트림까지 정리한다.
- Do: `SYSTEM_PROMPT` 를 바꾸면 `generator.ts` 의 후처리와 규칙이 서로 맞는지 확인한다 (`render` 호출, 코드펜스).
- Don't: `GOOGLE_MODELS` 순서를 임의로 바꾸지 않는다. 앞 모델이 우선이고 실패 시 다음 모델로 폴백한다 (`index.ts:4-5`).
- Don't: 모델 ID 를 추측해서 바꾸지 않는다. 변경 전 해당 provider 의 공식 문서로 확인한다.
