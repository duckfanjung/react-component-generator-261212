# src/AGENTS.md

React 19 + Vite 프론트엔드. 프롬프트 입력, provider/키 설정, 생성된 컴포넌트의 미리보기와 코드 보기를 제공한다. 루트 규칙은 `../AGENTS.md` 참고.

## Tech Stack & Constraints

- 스타일은 `App.css` 하나와 클래스명 기반 CSS. CSS 모듈, CSS-in-JS, Tailwind 를 도입하지 않는다.
- 디자인 토큰은 `App.css` 의 `:root` 변수 (`--ink`, `--plat`, `--pink`, `--blue`, `--hard` 등). 색을 하드코딩하지 말고 변수를 쓴다.
- 테마는 레트로 데스크톱(창 + 줄무늬 제목 표시줄). 모서리는 직각(`border-radius` 없음), 그림자는 오프셋 하드 섀도(`--hard`, `--hard-sm`). 부드러운 blur 그림자와 둥근 모서리를 넣지 않는다.
- 폰트는 Galmuri(픽셀 폰트)를 `index.html` 의 CDN 링크로 로드하고 `index.css` 의 `--font-pixel`, `--font-code` 로 참조한다.
- API 호출은 상대 경로 `/api/...` 만 쓴다. Vite 가 3002 로 프록시한다 (`../vite.config.ts:9-14`). 서버 주소를 하드코딩하지 않는다.

## Implementation Patterns

- 패널은 `.titlebar` (`.close-box` + `.titlebar-title`) 로 시작하는 창 구조를 따른다 (`App.tsx` 의 composer, settings, empty-state 참고). 새 패널도 같은 구조를 쓴다.
- 서버 통신과 목록 상태는 `hooks/useComponentGenerator.ts` 에 모은다. 컴포넌트에서 직접 `fetch('/api/generate')` 하지 않는다. 예외로 `App.tsx:25` 는 `/api/config` 를 직접 호출한다.
- 생성 코드 미리보기는 `LivePreview` 의 `LiveProvider noInline` 으로 렌더한다 (`components/LivePreview.tsx:14`). 미리보기 새로고침은 `key` 변경으로 리마운트하는 방식이다 (`components/ComponentCard.tsx:70`).

## Testing Strategy

```bash
bun run test src
```

- Testing Library + `userEvent`. 공통 설정은 `test/setup.ts` (각 테스트 후 `cleanup`).
- 쿼리는 역할과 접근 가능한 이름 기준이다. 버튼 문구 `컴포넌트 생성`, `생성 중...` 은 테스트 계약이다 (`components/PromptInput.test.tsx:9`, `:27`). 문구를 바꾸면 테스트를 같이 수정한다.
- 테스트가 있는 곳: `PromptInput`, `App`(API 키 입력), `utils/`, `hooks/`(영속화 훅, `useComponentGenerator`). `ComponentCard`, `LivePreview`, `CodeView` 는 테스트가 없다.

## Local Golden Rules

- Do: 타입 import 는 `import type` 을 쓴다 (`verbatimModuleSyntax`, `../tsconfig.app.json:13`).
- Don't: `enum`, `namespace`, 생성자 파라미터 프로퍼티를 쓰지 않는다 (`erasableSyntaxOnly`, `../tsconfig.app.json:22`).
- Don't: 사용하지 않는 변수나 파라미터를 남기지 않는다. 빌드가 실패한다 (`../tsconfig.app.json:20-21`).
- Do: 새로고침 후 유지할 상태는 `usePersistentState` 로 `localStorage` 에 저장한다. 키 이름은 `utils/persistence.ts` 의 `STORAGE_KEYS`(`rcg:` 접두사)에서만 정의한다. 저장값은 신뢰하지 말고 `revive*` 함수로 형식을 검증한다.
- Do: API 키는 `useProviderSettings` 가 provider 별로 따로, `sessionStorage` 에만 저장한다. 한 provider 의 키를 다른 provider 호출에 보내지 않는다 (Google 은 키가 URL 에 들어간다).
- Don't: API 키를 `localStorage` 에 저장하지 않는다. 생성 컴포넌트 코드는 react-live 로 같은 오리진에서 실행되어 `localStorage` 를 읽을 수 있다. 민감한 값은 `usePersistentState` 의 storage 인자로 `sessionStorage` 를 넘긴다.
- Do: 저장 개수에 상한을 둔다 (`HISTORY_LIMIT`, `COMPONENTS_LIMIT`). 용량 초과 시 저장이 조용히 실패한다.
- Don't: 서버에서 받은 `envKeys` 외의 방법으로 서버 키 존재 여부를 추측하지 않는다 (`App.tsx:24-31`).
- Do: 버튼에는 `type="button"` 을 명시한다. `form` 안에서 의도치 않게 submit 되는 것을 막는다 (`components/ComponentCard.tsx:55-66`).
