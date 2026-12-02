import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { inject } from '@vercel/analytics';
import * as Sentry from '@sentry/react';
import './styles/app.css';

if (window.location.hostname !== 'localhost') {
  Sentry.init({
    dsn: 'https://e3f3c0ec5b9bfaa8e245b07d9b6ba430@o4512051062374400.ingest.de.sentry.io/4512051072204880',
    release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
    // Tunnel via /api/monitoring: sortea adblockers que bloquean *.sentry.io.
    tunnel: '/api/monitoring',
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration()],
    // Ruido de extensiones del navegador (MetaMask/LavaMoat, wallets, adblockers…)
    ignoreErrors: [
      /Can't find variable: CONFIG/i,
      /CONFIG is not defined/i,
      /LavaMoat/i,
      /chrome\.runtime/i,
      /Extension context invalidated/i,
      /ResizeObserver loop/i,
    ],
    denyUrls: [
      /^chrome-extension:\/\//i,
      /^moz-extension:\/\//i,
      /^safari-web-extension:\/\//i,
      /^extension:\/\//i,
    ],
    beforeSend(event, hint) {
      const err = hint?.originalException;
      if (err && typeof err === 'object' && !(err instanceof Error) && err.code && err.message) {
        // PostgREST error shape: { code, details, hint, message } — no es Error, Sentry lo agrupaba todo junto.
        event.exception = { values: [{ type: `PostgREST ${err.code}`, value: String(err.message), stacktrace: event.exception?.values?.[0]?.stacktrace }] };
        event.fingerprint = ['postgrest', String(err.code), String(err.message).slice(0, 80)];
        event.tags = { ...(event.tags || {}), pgrst_code: err.code };
        event.extra = { ...(event.extra || {}), pgrst_details: err.details, pgrst_hint: err.hint };
      }
      return event;
    },
  });
}

inject();

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
