// Stop 훅: 이번 세션에서 코드를 생성·수정했다면(마커 존재) evaluator 서브 에이전트를 호출하도록 지시한다.
// 종료 코드 2 = 정지를 막고 stderr 를 Claude 에게 전달. 마커를 먼저 지우므로 한 번만 발동하고 무한 루프가 없다.
import { existsSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const input = JSON.parse(await Bun.stdin.text()) as {
  session_id?: string
  stop_hook_active?: boolean
}
if (!input.session_id || input.stop_hook_active) process.exit(0)

const marker = join(tmpdir(), 'claude-evaluator', `${input.session_id}.pending`)
if (!existsSync(marker)) process.exit(0)
unlinkSync(marker)

console.error(
  '[call-evaluator] 코드 생성·수정이 끝났습니다. 응답을 마치기 전에 Agent 도구로 evaluator 서브 에이전트를 호출하세요. ' +
    '변경한 파일 경로와 작업 목적을 prompt 에 전달하고, 지적된 결함은 검증한 뒤 타당한 것만 수정하세요.',
)
process.exit(2)
