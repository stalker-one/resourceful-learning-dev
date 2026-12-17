import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

import { FeatureFlagsProvider } from './core/features';
import { SessionProvider } from './core/session';
import { ToastProvider } from './ui/Toast/ToastProvider';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000, // 30 seconds
      retry: 1,
    },
  },
});

async function bootstrap(): Promise<void> {
  // Sprint 1 tool UIs can run without the server/engine: MSW serves the fixtures in src/mock.
  if (import.meta.env.VITE_MOCK_API === 'true') {
    const { startMockWorker } = await import('./mock/browser');
    await startMockWorker();
  }

  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Root element #root was not found');
  }

  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <SessionProvider>
          <FeatureFlagsProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </FeatureFlagsProvider>
        </SessionProvider>
      </QueryClientProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
