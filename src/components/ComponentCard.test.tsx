import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ComponentCard } from './ComponentCard';
import type { GeneratedComponent } from '../types';

function makeComponent(code: string): GeneratedComponent {
  return { id: 'c1', prompt: '카드', code, createdAt: new Date() };
}

function renderCard(code: string, isStreaming: boolean) {
  const props = { onRemove: vi.fn(), onRegenerate: vi.fn(), isLoading: isStreaming };
  const view = render(<ComponentCard component={makeComponent(code)} isStreaming={isStreaming} {...props} />);
  const rerender = (nextCode: string, nextStreaming: boolean) =>
    view.rerender(
      <ComponentCard
        component={makeComponent(nextCode)}
        isStreaming={nextStreaming}
        {...props}
        isLoading={nextStreaming}
      />,
    );
  return { rerender, props };
}

describe('ComponentCard 동작 버튼', () => {
  it('삭제 버튼을 누르면 컴포넌트 id 로 onRemove 를 호출한다', async () => {
    const { props } = renderCard('render(<div>hi</div>);', false);

    await userEvent.click(screen.getByRole('button', { name: '삭제' }));

    expect(props.onRemove).toHaveBeenCalledWith('c1');
  });

  it('재생성 버튼을 누르면 원래 프롬프트로 onRegenerate 를 호출한다', async () => {
    const { props } = renderCard('render(<div>hi</div>);', false);

    await userEvent.click(screen.getByRole('button', { name: '재생성' }));

    expect(props.onRegenerate).toHaveBeenCalledWith('카드');
  });
});

describe('ComponentCard 스트리밍', () => {
  it('스트리밍 중에는 코드 탭이 선택되고 생성 중인 코드가 보인다', () => {
    renderCard('const A = 1;', true);

    expect(screen.getByRole('button', { name: '코드' })).toHaveClass('tab--active');
    expect(screen.getByRole('button', { name: '미리보기' })).not.toHaveClass('tab--active');
    expect(screen.getByText('const A = 1;')).toBeInTheDocument();
  });

  it('스트리밍 중에는 코드가 생성되고 있음을 알리는 상태 표시가 보인다', () => {
    renderCard('const A', true);

    expect(screen.getByRole('status')).toHaveTextContent('코드 생성 중');
  });

  it('스트리밍 중에는 불완전한 코드를 실행하지 않도록 미리보기 탭이 비활성화된다', () => {
    const { rerender } = renderCard('const A', true);
    expect(screen.getByRole('button', { name: '미리보기' })).toBeDisabled();

    rerender('render(<div>hi</div>);', false);
    expect(screen.getByRole('button', { name: '미리보기' })).toBeEnabled();
  });

  it('스트리밍 중에는 삭제 버튼이 보이지 않고, 끝나면 나타난다', () => {
    const { rerender } = renderCard('const A', true);
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();

    rerender('render(<div>hi</div>);', false);
    expect(screen.getByRole('button', { name: '삭제' })).toBeInTheDocument();
  });

  it('스트리밍이 끝나면 미리보기 탭으로 자동 전환된다', () => {
    const { rerender } = renderCard('const A', true);

    rerender('const A = () => <div>완성</div>;\nrender(<A />);', false);

    expect(screen.getByRole('button', { name: '미리보기' })).toHaveClass('tab--active');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('스트리밍이 아니면 처음부터 미리보기 탭이 선택된다', () => {
    renderCard('render(<div>hi</div>);', false);

    expect(screen.getByRole('button', { name: '미리보기' })).toHaveClass('tab--active');
  });

  it('스트리밍이 끝난 뒤 사용자가 직접 코드 탭을 고르면 그대로 유지된다', async () => {
    const { rerender } = renderCard('const A', true);
    rerender('render(<div>hi</div>);', false);

    screen.getByRole('button', { name: '코드' }).click();
    rerender('render(<div>hi</div>);', false);

    expect(await screen.findByRole('button', { name: '코드' })).toHaveClass('tab--active');
  });
});
