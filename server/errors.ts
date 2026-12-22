// 우리가 직접 만든 사용자 안내 문구. mapApiError 는 이 문구만 그대로 통과시킨다.
export const TRUNCATED_MESSAGE = '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.';
export const BLOCKED_MESSAGE = '모델이 응답을 차단했습니다. 요청 내용을 바꿔 다시 시도해주세요.';
export const EMPTY_MESSAGE = '생성된 코드가 비어 있습니다. 다시 시도해주세요.';

const GENERIC_MESSAGE = '요청 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
const SAFE_MESSAGES = new Set([TRUNCATED_MESSAGE, BLOCKED_MESSAGE, EMPTY_MESSAGE]);
// 상태 코드나 짧은 에러 타입만 담은 provider 에러 메시지 형식
const PROVIDER_ERROR_PATTERN = /^(Claude|Gemini) API error: ([a-z_]{1,40}|\d{3})$/;

// provider 에러 메시지를 클라이언트 응답(상태 코드 + 한국어 안내)으로 변환하는 순수 함수.
// 분기는 메시지에 포함된 HTTP 상태 코드 문자열에 의존한다. 메시지에 요청 URL(API 키 포함)을 넣지 않는다.
// 알려진 형식이 아닌 메시지(파서 에러, 네트워크 예외 등)는 내용을 노출하지 않고 고정 문구로 바꾼다.
export function mapApiError(message: string): { status: number; error: string } {
  if (message.includes('503')) {
    return { status: 503, error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' };
  }
  if (message.includes('429')) {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  if (SAFE_MESSAGES.has(message) || PROVIDER_ERROR_PATTERN.test(message)) {
    return { status: 500, error: message };
  }
  return { status: 500, error: GENERIC_MESSAGE };
}
