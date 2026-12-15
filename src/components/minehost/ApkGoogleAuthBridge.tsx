import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import {
  checkGoogleRedirectForApkBridge,
  startGooglePopupForApkBridge,
} from '../../lib/firebaseClient';

interface ApkGoogleAuthBridgeProps {
  nonce: string;
}

export function ApkGoogleAuthBridge({ nonce }: ApkGoogleAuthBridgeProps) {
  const [status, setStatus] = useState<'ready' | 'signing_in' | 'completing' | 'done' | 'error'>('ready');
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const deliverTokensToApk = useCallback(
    async (idToken: string | null, accessToken: string | null, email: string | null) => {
      if (!nonce) {
        setStatus('error');
        setErrorMessage('Sign-in link expired. Go back to the MineHost app and tap Continue with Google again.');
        return;
      }
      if (!idToken && !accessToken) {
        setStatus('error');
        setErrorMessage('Google did not return a login token. Please try tapping Continue with Google again.');
        return;
      }
      setStatus('completing');
      setErrorMessage(null);
      try {
        const res = await fetch('/__apk_auth_complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nonce,
            idToken: idToken || '',
            accessToken: accessToken || '',
          }),
        });
        if (!res.ok) {
          throw new Error('Could not return login to the MineHost app. Go back to MineHost and try again.');
        }
        setSignedInEmail(email);
        setStatus('done');
        // Deep-link straight back into the MineHost Android APK
        window.location.href = 'minehost://auth-done';
      } catch (err) {
        setStatus('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to finish sign-in. Return to the MineHost app and try again.',
        );
      }
    },
    [nonce],
  );

  // If browser fell back to redirect mode, complete it automatically on return
  useEffect(() => {
    let active = true;
    void checkGoogleRedirectForApkBridge()
      .then((res) => {
        if (!active || !res) return;
        void deliverTokensToApk(res.idToken, res.accessToken, res.email);
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
      });
    return () => {
      active = false;
    };
  }, [deliverTokensToApk]);

  const handleContinueGoogle = async () => {
    setErrorMessage(null);
    setStatus('signing_in');
    try {
      const result = await startGooglePopupForApkBridge();
      if (result.redirected) {
        return;
      }
      await deliverTokensToApk(result.idToken, result.accessToken, result.email);
    } catch (err) {
      setStatus('error');
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage('Google sign-in was cancelled. Tap the button below to try again.');
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl bg-[#111827] border border-slate-800 p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
            {status === 'done' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            ) : status === 'signing_in' || status === 'completing' ? (
              <Loader2 className="w-6 h-6 text-emerald-400 animate-spin" />
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="w-6 h-6 text-emerald-400"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
                <path d="M12 22V12" />
                <path d="M12 12L3 7" />
                <path d="M12 12l9-5" />
              </svg>
            )}
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            {status === 'done' ? 'Signed in to MineHost' : 'MineHost Android Login'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
            {status === 'done'
              ? signedInEmail
                ? `Logged in as ${signedInEmail}. Opening the MineHost app now...`
                : 'Google login verified! Opening the MineHost app now...'
              : 'Tap below to choose your Google account. Once signed in, you will return directly to the MineHost Android app.'}
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {status === 'done' ? (
          <a
            href="minehost://auth-done"
            className="w-full min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to MineHost App</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => void handleContinueGoogle()}
            disabled={status === 'signing_in' || status === 'completing'}
            className="w-full min-h-[48px] px-5 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 disabled:opacity-60 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-3 cursor-pointer transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
              />
            </svg>
            <span>
              {status === 'completing'
                ? 'Returning to MineHost App...'
                : status === 'signing_in'
                ? 'Opening Google...'
                : 'Continue with Google'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
