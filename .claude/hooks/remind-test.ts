// PostToolUse 훅: src/ 아래 코드 파일을 수정·생성했는데 같은 이름의 *.test.* 파일이 없으면 stderr 로 한 줄 경고한다.
// PostToolUse 시점에는 도구가 이미 실행됐으므로 작업은 되돌려지지 않고 그대로 진행된다.
// 종료 코드 1 = 비차단 경고(stderr 는 사용자에게만 표시). 종료 코드 2 는 쓰지 않는다.
import { existsSync, readdirSync } from 'node:fs'
import { basename, dirname, extname, relative, resolve } from 'node:path'

const input = JSON.parse(await Bun.stdin.text()) as {
  tool_input?: { file_path?: string }
}
const filePath = input.tool_input?.file_path
if (!filePath) process.exit(0)

const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd())
const rel = relative(root, resolve(filePath)).replaceAll('\\', '/')

// src/ 아래 코드 파일만 대상 (테스트 파일, 타입 선언 파일 제외)
const isSource =
  rel.startsWith('src/') &&
  /\.(ts|tsx|js|jsx)$/.test(rel) &&
  !/\.test\./.test(rel) &&
  !rel.endsWith('.d.ts')
if (!isSource) process.exit(0)

const dir = dirname(resolve(filePath))
const name = basename(filePath, extname(filePath))
const hasTest = existsSync(dir) && readdirSync(dir).some((f) => f.startsWith(`${name}.test.`))

if (!hasTest) {
  console.error(`[remind-test] ${rel} 와 같은 이름의 ${name}.test.* 파일이 없습니다. 테스트 작성이 필요한지 확인하세요.`)
  process.exit(1)
}
process.exit(0)
