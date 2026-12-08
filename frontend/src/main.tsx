import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from './components/error-boundary';
import { TooltipProvider } from './components/ui/tooltip';
import { App } from './app';
import { queryClient } from './lib/query-client';
import './styles/globals.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/*
      Outermost boundary. AppShell has its own, which catches anything inside a
      route and keeps the navigation usable; this one is the backstop for a
      throw in the shell, the router, or the session bootstrap.
    */}
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        {/* delayDuration: long enough that tooltips don't flicker while the
            pointer crosses a toolbar, short enough to feel responsive. */}
        <TooltipProvider delayDuration={300} skipDelayDuration={150}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
