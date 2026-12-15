import React from 'react';
import { AlertCircle, BellRing, Gamepad2, ShieldCheck } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface GoogleSignInGateProps {
  signingIn: boolean;
  errorMessage?: string | null;
  infoMessage?: string | null;
  onSignInGoogle: () => void;
}

export function GoogleSignInGate({
  signingIn,
  errorMessage,
  infoMessage,
  onSignInGoogle,
}: GoogleSignInGateProps) {
  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Clean minimal header — zero GitHub login clutter */}
      <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <svg
            viewBox="0 0 24 24"
            className="w-6 h-6 text-emerald-400 shrink-0"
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
          <span className="text-base font-bold tracking-tight text-white">MineHost SMP</span>
        </div>
        <PWAInstallButton variant="header" />
      </header>

      {/* Main Centered Google Sign-In Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-md space-y-6">
          <section className="rounded-2xl bg-[#111827] border border-slate-800 p-6 sm:p-8 shadow-2xl shadow-black/40 space-y-6">
            <div className="space-y-2.5 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center mx-auto">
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
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                Sign in with Google
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Sign in once with your Google account. The owner automatically enters the Main Admin panel, and friends enter the Player Portal.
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

            {!errorMessage && infoMessage && (
              <div
                role="status"
                className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2.5"
              >
                <BellRing className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={signingIn}
              className="w-full min-h-[48px] px-5 rounded-xl bg-white hover:bg-slate-100 active:bg-slate-200 disabled:opacity-60 text-slate-950 text-sm font-semibold inline-flex items-center justify-center gap-3 cursor-pointer transition-colors shadow-sm"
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
              <span>{signingIn ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>

            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Main Admin (Owner)</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Sign in with your admin Gmail to manage the server and approve friends with 1 tap.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Friends &amp; Players</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Sign in with Google, enter your Name &amp; Minecraft Player ID, and wait for live approval.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                  <BellRing className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Instant Live Unlock</p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    As soon as the Main Admin taps Allow, live Bedrock &amp; Java IP unlock automatically.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
