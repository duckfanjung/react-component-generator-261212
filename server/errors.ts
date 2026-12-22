// provider 에러 메시지를 클라이언트 응답(상태 코드 + 한국어 안내)으로 변환하는 순수 함수.
// 분기는 메시지에 포함된 HTTP 상태 코드 문자열에 의존한다. 메시지에 요청 URL(API 키 포함)을 넣지 않는다.
export function mapApiError(message: string): { status: number; error: string } {
  if (message.includes('503')) {
    return { status: 503, error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' };
  }
  if (message.includes('429')) {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  return { status: 500, error: message };
}
