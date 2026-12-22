// PostToolUse 훅: src/ 또는 server/ 코드 파일을 수정·생성하면 세션별 마커 파일을 만든다.
// Stop 훅(call-evaluator.ts)이 이 마커를 보고 evaluator 호출 여부를 판단한다.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const input = JSON.parse(await Bun.stdin.text()) as {
  session_id?: string
  tool_input?: { file_path?: string }
}
const filePath = input.tool_input?.file_path
if (!filePath || !input.session_id) process.exit(0)

const root = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd())
const rel = relative(root, resolve(filePath)).replaceAll('\\', '/')

const isCode = /^(src|server)\//.test(rel) && /\.(ts|tsx|js|jsx)$/.test(rel)
if (!isCode) process.exit(0)

const dir = join(tmpdir(), 'claude-evaluator')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, `${input.session_id}.pending`), rel)
process.exit(0)
