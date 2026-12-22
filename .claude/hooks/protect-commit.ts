// PreToolUse 훅: git commit 실행 전에 전체 테스트를 돌리고, 하나라도 실패하면 명령을 차단한다.
// 종료 코드 2 = 도구 호출 차단, stderr 내용이 Claude 에게 전달된다.

const input = JSON.parse(await Bun.stdin.text()) as {
  tool_input?: { command?: string }
}
const command = input.tool_input?.command ?? ''

// `git commit`, `git -C path commit`, `git commit-tree` 가 아닌 순수 commit 만 대상
const isCommit = /\bgit\s+(?:-\S+\s+(?:\S+\s+)?)*commit(?!-)\b/.test(command)
if (!isCommit) process.exit(0)

const proc = Bun.spawn(['bun', 'run', 'test'], {
  cwd: process.env.CLAUDE_PROJECT_DIR ?? process.cwd(),
  stdout: 'pipe',
  stderr: 'pipe',
})
const [out, err, code] = await Promise.all([
  new Response(proc.stdout).text(),
  new Response(proc.stderr).text(),
  proc.exited,
])

if (code !== 0) {
  console.error('[protect-commit] 테스트 실패로 커밋을 차단했습니다. 테스트를 모두 통과시킨 뒤 다시 커밋하세요.')
  console.error(out + err)
  process.exit(2)
}
process.exit(0)
