import { useState, useEffect } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { useProviderSettings } from './hooks/useProviderSettings';
import { usePromptHistory } from './hooks/usePromptHistory';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  const { provider, setProvider, apiKey, setApiKey } = useProviderSettings();
  const { history, addPrompt, clearHistory } = usePromptHistory();
  const [showKey, setShowKey] = useState(false);
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, streaming, isLoading, error, generate, removeComponent, clearAll } =
    useComponentGenerator();
  // 생성 중인 카드를 맨 앞에 둔다. 완료되면 같은 id 의 저장된 컴포넌트가 그 자리를 이어받아 카드가 유지된다.
  const cards = streaming ? [streaming, ...components] : components;

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const hasEnvKey = envKeys[provider];

  const handleGenerate = (prompt: string) => {
    if (!apiKey.trim() && !hasEnvKey) {
      alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
      return;
    }
    addPrompt(prompt);
    generate(prompt, apiKey.trim() || undefined, provider);
  };

  // provider 별로 키가 따로 저장되므로, 전환해도 다른 provider 의 키가 전송되지 않는다.
  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
  };

  const activeProvider = PROVIDER_CONFIG[provider].label;

  return (
    <>
      <nav className="menubar" aria-label="현재 작업 상태">
        <span className="brand-mark" aria-hidden="true">RC</span>
        <span className="menubar-name">React 컴포넌트 생성기</span>
        <span className="menubar-spacer" />
        <span className="menubar-item">
          모델 제공자 <strong>{activeProvider}</strong>
        </span>
        <span className="menubar-item">
          컴포넌트 <strong>{components.length}개</strong>
        </span>
      </nav>

    <div className="app">
      <header className="app-header">
        <div className="titlebar">
          <span className="close-box" aria-hidden="true" />
          <span className="titlebar-title">읽어보세요.txt</span>
        </div>
        <div className="header-copy">
          <h1>프롬프트로 만드는 UI 워크벤치</h1>
          <p>요청을 입력하면 React 컴포넌트가 새 창으로 열립니다. 바로 미리보고, 코드로 확인하세요.</p>
        </div>
      </header>

      <main className="workspace">
        <section className="composer-panel" aria-label="컴포넌트 생성">
          <div className="titlebar">
            <span className="close-box" aria-hidden="true" />
            <span className="titlebar-title">새 컴포넌트</span>
          </div>
          <PromptInput
            onGenerate={handleGenerate}
            isLoading={isLoading}
            history={history}
            onClearHistory={clearHistory}
          />
        </section>

        <aside className="settings-panel" aria-label="실행 설정">
          <div className="titlebar">
            <span className="close-box" aria-hidden="true" />
            <span className="titlebar-title">실행 설정</span>
          </div>
          <div className="settings-body">
          <div className="provider-select">
            <label htmlFor="provider">Provider</label>
            <select
              id="provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as Provider)}
            >
              {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="api-key-input">
            <label htmlFor="api-key">
              API Key
            </label>
            <div className="api-key-field">
              <input
                id="api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  hasEnvKey
                    ? '서버 키 사용 중 (직접 입력으로 덮어쓰기 가능)'
                    : PROVIDER_CONFIG[provider].placeholder
                }
              />
              <button
                className="btn-toggle-key"
                onClick={() => setShowKey(!showKey)}
                type="button"
              >
                {showKey ? '숨기기' : '보기'}
              </button>
              <button
                className="btn-toggle-key"
                onClick={() => setApiKey('')}
                type="button"
                disabled={!apiKey}
              >
                지우기
              </button>
            </div>
            <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
              {hasEnvKey ? '.env 키가 연결되어 있습니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
            </p>
          </div>
          </div>
        </aside>
      </main>

      {error && (
        <div className="error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">!</span>
          <p>{error}</p>
        </div>
      )}

      <section className="results-section">
        {cards.length > 0 && (
          <div className="results-header">
            <h2>생성된 컴포넌트</h2>
            <button className="btn-clear" onClick={clearAll}>
              전체 삭제
            </button>
          </div>
        )}

        {cards.length === 0 && !isLoading && (
          <div className="empty-state">
            <div className="titlebar">
              <span className="close-box" aria-hidden="true" />
              <span className="titlebar-title">비어 있음</span>
            </div>
            <div className="empty-body">
              <div className="empty-preview" aria-hidden="true">
                <div className="empty-canvas">
                  <div className="empty-card empty-card--primary" />
                  <div className="empty-card" />
                  <div className="empty-card empty-card--wide" />
                </div>
              </div>
              <div className="empty-copy">
                <h2>새 컴포넌트를 생성해보세요.</h2>
                <p>프롬프트 창에 요청을 쓰거나 예시를 골라 시작하세요.</p>
              </div>
            </div>
          </div>
        )}

        {isLoading && !streaming && (
          <div className="loading-card" role="status">
            <p>컴포넌트를 생성하고 있습니다...</p>
            <div className="loading-bar" aria-hidden="true" />
          </div>
        )}

        <div className="results-grid">
          {cards.map((component) => (
            <ComponentCard
              key={component.id}
              component={component}
              onRemove={removeComponent}
              onRegenerate={handleGenerate}
              isLoading={isLoading}
              isStreaming={component.id === streaming?.id}
            />
          ))}
        </div>
      </section>
    </div>
    </>
  );
}

export default App;
