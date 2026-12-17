import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import * as amplitude from '@amplitude/unified';
import App from './App.tsx';
import './index.css';

const AMPLITUDE_API_KEY = import.meta.env.VITE_AMPLITUDE_API_KEY;

if (!AMPLITUDE_API_KEY) {
  console.warn('Amplitude API key missing — analytics disabled');
} else {
  amplitude.initAll(AMPLITUDE_API_KEY, {
    analytics: { autocapture: true },
    sessionReplay: { sampleRate: 1 },
  });
  amplitude.track('Viewed Home Page', { prompt_version: 'BA400.4' });
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

