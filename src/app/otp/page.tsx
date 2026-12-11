'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, ArrowLeft, RefreshCw } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

export default function OtpPage() {
  const router = useRouter();
  const { pendingOtp, verifyOtp, resendOtp } = useAuthStore();
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingOtp?.maskedEmail) {
      router.replace('/login');
    }
  }, [pendingOtp, router]);

  if (!pendingOtp?.maskedEmail) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (otp.trim().length < 6) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await verifyOtp(otp.trim());
      if (!res.success) {
        setError(res.error || 'Invalid verification code.');
        return;
      }

      const user = useAuthStore.getState().user;
      if (user?.role === 'ADMIN') {
        router.replace('/admin');
      } else {
        router.replace('/partner');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await resendOtp();
      if (res.success) {
        setInfo('A new verification code has been sent to your email.');
      } else {
        setError(res.error || 'Could not resend code.');
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] p-4">
      <div className="w-full max-w-md">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 shadow-[var(--shadow-md)]">
          <div className="flex flex-col items-center mb-6 gap-3 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[var(--red)]/10 text-[var(--red)] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="f-display font-bold text-xl text-[var(--text)]">Two-Factor Verification</h1>
              <p className="text-xs text-[var(--text-3)] mt-1">
                Enter the 6-digit code sent to <strong className="text-[var(--text)]">{pendingOtp.maskedEmail}</strong>
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-2)] uppercase tracking-wide mb-1.5">
                Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                autoFocus
                className="w-full bg-[var(--bg)] border border-[var(--border)] rounded-xl px-4 py-3 text-center tracking-[0.4em] f-mono text-lg font-bold focus:border-[var(--red)] focus:outline-none"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl text-xs font-medium bg-[var(--status-failed-bg)] text-[var(--status-failed-color)]">
                {error}
              </div>
            )}
            {info && (
              <div className="p-3 rounded-xl text-xs font-medium bg-[var(--status-success-bg)] text-[var(--status-success-color)]">
                {info}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading || otp.length < 6}
              className="w-full bg-[var(--red)] hover:bg-[var(--red-hover)] text-white font-bold rounded-xl py-3 transition-all disabled:opacity-40 cursor-pointer"
            >
              {isLoading ? 'Verifying…' : 'Verify & Sign In'}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs">
            <Link href="/login" className="text-[var(--text-3)] hover:text-[var(--red)] inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Login
            </Link>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending}
              className="text-[var(--red)] font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              Resend Code
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
