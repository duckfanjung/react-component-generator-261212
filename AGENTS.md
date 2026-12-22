# AGENTS.md

프롬프트를 받아 AI가 React 컴포넌트 코드를 생성하고 react-live로 미리보기하는 도구. 소개와 실행 방법은 `README.md` 참고.

Tech Stack: Bun (API 서버), React 19, TypeScript, Vite, Vitest, react-live.

## Operational Commands

패키지 매니저와 런타임은 bun 고정. npm, yarn, pnpm 사용 금지 (`bun.lock`, 서버가 `Bun.serve` 사용).

```bash
bun install
bun run dev        # API 서버(:3002) + Vite 동시 실행
bun run test       # vitest run
bun run lint       # eslint .
bun run build      # tsc -b && vite build
```

- 테스트는 반드시 `bun run test` 로 실행한다. `bun test` 는 Bun 자체 러너를 호출하며, 이 프로젝트의 테스트는 `vitest` 에서 import 하므로 설정(`vite.config.ts:16-21`의 jsdom, setupFiles)이 적용되지 않는다.
- 작업 완료 전 `bun run lint`, `bun run test`, `bun run build` 를 모두 통과시킨다.
- 개발 서버 포트: API 3002 (`server/index.ts:139`, `vite.config.ts:11` 프록시와 반드시 일치), Vite 5173.

## Golden Rules

### Immutable

- API 키 값은 클라이언트로 내려보내지 않는다. `/api/config` 는 키 존재 여부(boolean)만 반환한다 (`server/index.ts:147-156`). 키 문자열을 응답, 로그, 에러 메시지에 넣지 않는다.
- Google 호출 URL 에는 키가 쿼리스트링으로 포함된다 (`server/index.ts:99`). 이 URL 이나 `response.url` 을 에러 메시지에 넣지 않는다. 에러 메시지는 catch 에서 그대로 클라이언트에 전달된다 (`server/index.ts:192-211`). 현재 메시지는 상태 코드만 사용한다 (`:85`, `:112`).
- `.env` 는 커밋하지 않는다 (`.gitignore:32`).
- 민감 파일은 읽거나 수정하거나 접근하지 않는다. `.claude/settings.json` 의 `permissions.deny` 가 이를 차단한다. 차단 대상: `.env`, `.env.local`, `.env.development`, `.env.production`, `.env.test`, `.env.*.local`, `*credential*`, `*secret*`, `*.pem`, `*.key`, SSH 키, `.npmrc`, `.aws/`, `.ssh/`.
  - Read/Edit 도구뿐 아니라 `cat`, `type`, `Get-Content`, `grep` 같은 셸 명령으로 우회하지 않는다.
  - 키가 필요하면 값을 읽지 않고 변수 이름(`ENV_KEYS`)만 다룬다. 값이 필요한 작업은 사용자에게 직접 요청한다.
  - 차단 대상을 추가하거나 완화할 때는 `permissions.deny` 와 이 목록을 함께 수정한다.

### Do

- 서버의 에러 응답 분기는 에러 메시지 문자열에 `503`, `429` 가 포함되는지로 판단한다 (`server/index.ts:194`, `:201`). 새 provider 를 추가하면 에러 메시지에 HTTP 상태 코드를 같은 방식으로 포함시킨다.
- provider 를 추가하거나 바꿀 때 서버 `Provider` 타입(`server/index.ts:57`), `src/types/index.ts:1`, UI의 `PROVIDER_CONFIG`(`src/App.tsx:8-11`), `ENV_KEYS` 를 함께 수정한다.
- 클라이언트는 항상 `provider` 를 명시해서 보낸다 (`src/hooks/useComponentGenerator.ts:26`). 서버 기본값은 `anthropic` (`server/index.ts:161`), UI 기본값은 `google` (`src/App.tsx:16`)으로 서로 다르다.
- 순수 로직은 부수효과 없는 모듈(`server/generator.ts`, `server/fallback.ts`)에 두고 테스트를 함께 작성한다 (`server/generator.ts:1-2` 주석).

### Don't

- 시스템 프롬프트의 후처리 보강 로직을 "프롬프트가 이미 금지하니까" 하고 제거하지 않는다. 같은 위험을 프롬프트와 코드 두 곳에서 막고 있다.
  - 코드펜스: 프롬프트 `server/index.ts:16` 와 `stripCodeFences` (`server/generator.ts:5`)
  - `render()` 호출: 프롬프트 `server/index.ts:12` 와 `ensureRenderCall` (`server/generator.ts:16`)
- 생성 코드 규칙(import 금지, TypeScript 문법 금지, inline style 전용; `server/index.ts:9-20`)을 완화하지 않는다. 미리보기는 react-live `noInline` 모드로 실행되어 `render(...)` 호출이 없거나 TS 문법이 있으면 렌더에 실패한다 (`src/components/LivePreview.tsx:14`).
- `server/index.ts` 에 테스트하고 싶은 로직을 직접 쓰지 않는다. import 하는 순간 `Bun.serve` 가 실행되어 테스트할 수 없다 (`server/index.ts:138`).

### 알려진 비대칭 (수정 시 양쪽 확인)

- 출력 잘림(`MAX_TOKENS`) 검사는 스트리밍 경로(`server/stream.ts`)에는 두 provider 모두 있지만, 비스트리밍 `/api/generate` 는 Google 에만 있다 (`server/index.ts:123`). `callAnthropic` 은 `stop_reason` 을 확인하지 않는다 (`:68-96`).
- 모델 폴백은 Google 에만 적용된다 (`GOOGLE_MODELS`, `server/index.ts:5`, `:135`). Anthropic 은 단일 모델 하드코딩 (`:77`).

## Test Boundary

테스트가 있는 곳: `server/generator.ts`, `server/fallback.ts`, `src/utils/`, `src/hooks/`, `src/components/PromptInput.tsx`, `src/App.tsx`(API 키 입력).
테스트가 없는 곳: `server/index.ts`(HTTP 핸들러, provider 호출), `ComponentCard`, `LivePreview`, `CodeView`. 이 영역을 수정하면 수동으로 `bun run dev` 로 동작을 확인하거나 테스트를 추가한다.

## Standards

- 한국어: UI 문자열, 코드 주석, 커밋 메시지는 한국어. 식별자는 영어.
- Git: 기본 브랜치(`master`)에 직접 커밋하지 않고 `feat/...` 등 브랜치를 만든다. 커밋 메시지는 `feat|fix|refactor|chore: 요약` 형식의 한국어. 커밋은 `.claude/skills/commit` 스킬을 따른다.
- 자동 커밋: 파일을 수정하는 작업이 끝나면 요청이 없어도 commit 스킬로 바로 커밋한다(승인 단계 없음). 테스트·린트·빌드가 실패하면 커밋하지 않는다. 푸시는 하지 않는다.
- TypeScript 엄격 옵션 (`tsconfig.app.json:19-22`): `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`. 타입은 `import type` 으로 가져온다 (`verbatimModuleSyntax`, `:13`).

## Context Map

- **[API 서버 수정 (Bun)](./server/AGENTS.md)** — provider 호출, 프롬프트, 응답 후처리, 폴백 로직을 고칠 때.
- **[프론트엔드/UI 수정 (React)](./src/AGENTS.md)** — 컴포넌트, 훅, 스타일, 테마를 고칠 때.

## Maintenance Policy

이 파일의 규칙과 코드가 어긋난 것을 발견하면 작업을 마친 뒤 `AGENTS.md` 수정을 제안한다. 근거로 적은 파일·라인이 이동했으면 갱신한다.
