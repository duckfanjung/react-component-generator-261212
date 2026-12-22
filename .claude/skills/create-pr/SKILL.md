---
name: create-pr
description: 현재 브랜치의 변경사항을 분석해 GitHub Pull Request를 생성한다. PR 본문은 references/ 의 템플릿(현재 프로젝트는 kr, 그 외 프로젝트는 en)으로 작성한다. "PR 만들어줘", "PR 생성", "풀리퀘스트 올려줘", "create a pull request", "open a PR" 처럼 PR을 만들거나 올려 달라는 요청에는 커밋·푸시 여부를 따로 묻지 않아도 반드시 이 스킬을 사용한다. 이미 열린 PR의 리뷰 처리나 머지에는 사용하지 않는다.
context: fork
---

# Create PR

현재 브랜치의 커밋을 분석해 PR 제목과 본문을 작성하고 `gh`로 PR을 생성한다. 이 스킬은 `context: fork`로 서브 에이전트에서 실행된다. 서브 에이전트는 사용자에게 되물을 수 없으므로, 아래 중단 조건에 걸리지 않으면 끝까지 진행하고 결과(PR URL)만 보고한다.

## 1. 사전 점검

다음을 확인한다. 하나라도 실패하면 PR을 만들지 말고 이유와 해결 방법을 보고하고 끝낸다.

- `git rev-parse --is-inside-work-tree` 로 저장소인지 확인한다.
- `gh auth status` 로 로그인 상태를 확인한다. 로그아웃이면 `gh auth login` 을 사용자가 직접 실행해야 한다고 알린다.
- `git remote get-url origin` 으로 원격이 있는지 확인한다.
- 커밋되지 않은 변경이 있으면(`git status --short`) PR에 포함되지 않는다는 점을 보고에 남긴다. 임의로 커밋하지 않는다.

## 2. 베이스 브랜치와 현재 브랜치 결정

- 베이스: `gh repo view --json defaultBranchRef -q .defaultBranchRef.name` (보통 `main`). 사용자가 베이스를 지정했으면 그것을 쓴다.
- 현재 브랜치: `git branch --show-current`.
- 현재 브랜치가 베이스 브랜치와 같은 이름이면 중단한다. 자기 자신으로 PR을 만들 수 없다.
- 베이스 대비 커밋이 없으면(`git log origin/<base>..HEAD` 가 비어 있음) 중단하고 "PR로 보낼 커밋이 없습니다"라고 보고한다.
- 이미 같은 브랜치의 열린 PR이 있으면(`gh pr list --head <branch> --state open`) 새로 만들지 말고 기존 PR URL을 보고한다.

## 3. 변경사항 분석

- `git log origin/<base>..HEAD --oneline` 으로 커밋 목록을 확인한다.
- `git diff origin/<base>...HEAD --stat` 으로 변경 범위를, 필요한 파일은 `git diff origin/<base>...HEAD -- <파일>` 로 내용을 읽는다.
- 커밋 메시지만 믿지 말고 실제 diff로 무엇이 왜 바뀌었는지 파악한다. 본문에는 "무엇을"보다 "왜"를 우선해서 쓴다.
- 비밀 정보 가능성이 있는 파일(`.env`, 키, 토큰)이 diff에 있으면 중단하고 보고한다. 공개 저장소에 노출되는 일은 되돌릴 수 없다.

## 4. 템플릿 선택

현재 프로젝트인지는 원격 URL로 판단한다.

```bash
git remote get-url origin
```

- URL에 `react-component-generator` 가 포함되면 현재 프로젝트다. **`references/pr-template-kr.md`** 를 읽고 본문을 한국어로 작성한다.
- 그 외 모든 프로젝트는 **`references/pr-template-en.md`** 를 읽고 본문을 영어로 작성한다.
- 판단 기준을 원격 URL로 둔 이유: 작업 디렉터리 이름은 복제 위치에 따라 바뀌지만 원격 저장소 이름은 안정적이기 때문이다.

템플릿의 섹션 제목과 순서를 그대로 유지한다. 해당 없는 섹션은 지우지 말고 `해당 없음` / `N/A` 로 채운다. 템플릿 끝의 생성 표기 줄도 그대로 남긴다.

## 5. 제목 작성

- kr 템플릿: 한국어, 커밋 컨벤션과 같은 `feat|fix|refactor|chore: 요약` 형식, 50자 안팎, 마침표 없음.
- en 템플릿: 영어, 같은 `type: summary` 형식, 명령형 현재형, 72자 이내.
- 변경이 여러 목적이면 가장 큰 목적을 제목에 쓴다.

## 6. 푸시

main 에 직접 올라가는 사고를 막기 위해 **항상 현재 브랜치와 같은 이름의 원격 브랜치로 푸시**한다.

```bash
git push -u origin HEAD:refs/heads/<현재 브랜치>
```

- `git push` 나 `git push origin HEAD:main` 처럼 대상을 생략하거나 베이스로 보내지 않는다. 이 프로젝트처럼 로컬 브랜치가 `origin/main` 을 추적하도록 설정된 경우 `git push` 가 베이스 브랜치로 향할 수 있다.
- 강제 푸시(`--force`)는 하지 않는다.
- 푸시가 거부되면 원인을 보고하고 중단한다.

## 7. PR 생성

본문은 임시 파일에 쓰고 `--body-file` 로 전달한다. 여러 줄 본문을 인라인 인자로 넘기면 따옴표와 줄바꿈이 깨지기 쉽다.

```bash
gh pr create --base <base> --head <현재 브랜치> --title "<제목>" --body-file <임시파일>
```

- 사용자가 draft 를 요청했으면 `--draft` 를 붙인다.
- 리뷰어, 라벨은 사용자가 지정한 경우에만 추가한다.
- 생성 후 임시 파일을 삭제한다.

## 8. 보고

다음만 간결하게 보고한다.

- PR URL
- 사용한 템플릿 (kr / en)과 베이스 → 헤드 브랜치
- 포함된 커밋 수
- 경고: 커밋되지 않은 변경이 남아 있는 경우 등
