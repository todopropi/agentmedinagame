import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerPushServiceWorker } from './utils/pushNotifications';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FranjaAuditoria } from './micro/FranjaAuditoria';

// Registre immediat del Service Worker per al suport de notificacions natives a la barra d'Android
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerPushServiceWorker().catch(console.warn);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <FranjaAuditoria />
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
