import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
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
      expect(fetchMock.mock.calls.some(([url]) => url === '/api/generate/stream')).toBe(true),
    );
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/generate/stream')!;
    const body = JSON.parse(String(call[1]?.body));
    expect(body).not.toHaveProperty('apiKey');
  });
});

describe('App 스트리밍 생성', () => {
  it('생성 중에는 결과 섹션에 코드 탭으로 코드가 실시간 표시되고, 완료되면 미리보기 탭으로 전환된다', async () => {
    const encoder = new TextEncoder();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });
    const send = (event: object) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (input) =>
        String(input) === '/api/config'
          ? Response.json({ envKeys: { anthropic: false, google: true } })
          : new Response(body),
      ),
    );
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('.env 키가 연결되어 있습니다.');

    await user.type(screen.getByRole('textbox'), '프로필 카드');
    await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

    await act(async () => send({ type: 'delta', text: 'const ProfileCard = () => null;' }));
    expect(await screen.findByText('const ProfileCard = () => null;')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '코드' })).toHaveClass('tab--active');
    expect(screen.getByRole('status')).toHaveTextContent('코드 생성 중');

    await act(async () => {
      send({ type: 'done', code: 'const ProfileCard = () => <p>완성</p>;\nrender(<ProfileCard />);' });
      controller.close();
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '미리보기' })).toHaveClass('tab--active'),
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getAllByText('프로필 카드').length).toBeGreaterThan(0);
  });
});
