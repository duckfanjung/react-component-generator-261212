import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

function stubFetch(envKeys = { anthropic: false, google: true }) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const body = String(input) === '/api/config' ? { envKeys } : { code: 'render(<div />);' };
    return Response.json(body);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('App API 키 입력', () => {
  it('"지우기"를 누르면 입력한 API 키가 비워지고 저장소에서도 지워진다', async () => {
    stubFetch();
    const user = userEvent.setup();
    render(<App />);

    const keyInput = screen.getByLabelText('API Key');
    await user.type(keyInput, 'AIza-stale');
    expect(keyInput).toHaveValue('AIza-stale');

    await user.click(screen.getByRole('button', { name: '지우기' }));
    expect(keyInput).toHaveValue('');
    expect(sessionStorage.getItem('rcg:apiKeys')).not.toContain('AIza-stale');
  });

  it('공백뿐인 API 키는 서버로 보내지 않아 서버(.env) 키를 덮어쓰지 않는다', async () => {
    const fetchMock = stubFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('.env 키가 연결되어 있습니다.');

    await user.type(screen.getByLabelText('API Key'), '   ');
    await user.type(screen.getByRole('textbox'), '프로필 카드');
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/generate')).toBe(true),
    );
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/generate')!;
    const body = JSON.parse(String(call[1]?.body));
    expect(body).not.toHaveProperty('apiKey');
  });
});
