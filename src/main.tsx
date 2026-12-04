import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// ─────────────────────────────────────────────────────────────────────────────
// ERROR HANDLING
// FIX: the old global handlers replaced the WHOLE page with a red error dump on ANY error,
// including harmless browser noise like "ResizeObserver loop completed..." — in production a
// recruiter could have landed on a red debug screen instead of the portfolio.
// Now: the red overlay only appears while developing (npm run dev). On the live site, a real
// React crash shows a friendly fallback with a reload button instead.
// ─────────────────────────────────────────────────────────────────────────────
const IS_DEV = (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV ?? false;
const IGNORED = /ResizeObserver loop|^Script error\.?$/i;

function showDevOverlay(title: string, details: string) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:999999;overflow:auto;padding:20px;background:#fff;color:#b00020;font:13px/1.5 monospace';
  const h = document.createElement('h2');
  h.textContent = title;
  const pre = document.createElement('pre');
  pre.style.whiteSpace = 'pre-wrap';
  pre.textContent = details; // textContent, so error text can never inject HTML
  box.append(h, pre);
  document.body.appendChild(box);
}

if (IS_DEV) {
  window.addEventListener('error', (e) => {
    if (IGNORED.test(String(e.message))) return;
    showDevOverlay('Global Error', `${e.message}\n${e.error?.stack ?? ''}`);
  });
  window.addEventListener('unhandledrejection', (e) => {
    showDevOverlay('Unhandled Promise Rejection', String(e.reason?.stack || e.reason));
  });
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111', color: '#d1fae5', fontFamily: 'monospace', padding: 24 }}>
          <div style={{ maxWidth: 560, textAlign: 'center' }}>
            <p style={{ color: '#10b981', letterSpacing: '0.3em', fontSize: 11 }}>ERR // SHORT_CIRCUIT</p>
            <h1 style={{ fontSize: 28, margin: '12px 0', color: '#fff' }}>Something short-circuited.</h1>
            <p style={{ opacity: 0.6, marginBottom: 20 }}>A reload usually clears it.</p>
            <button onClick={() => location.reload()} style={{ padding: '10px 22px', border: '1px solid #10b981', background: 'transparent', color: '#10b981', cursor: 'pointer', borderRadius: 6 }}>
              Reboot
            </button>
            {IS_DEV && (
              <pre style={{ textAlign: 'left', whiteSpace: 'pre-wrap', marginTop: 24, color: '#fca5a5', fontSize: 12 }}>{this.state.error?.stack}</pre>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
