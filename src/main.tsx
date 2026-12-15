import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ApkGoogleAuthBridge } from './components/minehost/ApkGoogleAuthBridge.tsx';
import { ErrorBoundary } from './components/minehost/ErrorBoundary.tsx';
import { isNativeAndroidBridgeAvailable } from './lib/firebaseClient.ts';
import './index.css';

const searchParams = new URLSearchParams(window.location.search);
const isApkBrowserAuthBridge =
  searchParams.get('apkAuth') === '1' && !isNativeAndroidBridgeAvailable();
const apkAuthNonce = searchParams.get('nonce') || '';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isApkBrowserAuthBridge ? <ApkGoogleAuthBridge nonce={apkAuthNonce} /> : <App />}
  </ErrorBoundary>,
);
