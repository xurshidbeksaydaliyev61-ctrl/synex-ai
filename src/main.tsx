import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import {
  installNativeApiFetchBridge,
  isCapacitorNativeShell,
} from './utils/mobileBridge';

installNativeApiFetchBridge();

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  !isCapacitorNativeShell()
) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore registration errors in restricted preview/http contexts
      },
    });
  } catch {
    // Keep app boot resilient
  }
}

createRoot(document.getElementById('root')!).render(<App />);
