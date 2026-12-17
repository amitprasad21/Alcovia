'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setAuthToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@alcovia.local');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token?: string; user: { role: string } }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.token) setAuthToken(res.token);
      if (res.user.role === 'STUDENT') {
        router.push('/student');
      } else {
        router.push('/admin');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8f9f7] p-4">
      <div className="w-full max-w-md bg-white border border-[#e2e6e1] rounded-lg p-8 shadow-xs">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-md bg-[#1b4332] text-white flex items-center justify-center font-bold">
            A
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#1a1f1c]">Alcovia Onboarding Engine</h1>
            <p className="text-xs text-[#5c6660]">
              Teen Mentorship (Grades 6–12) • Admin, CRO &amp; Student Portal
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-[#dc2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1a1f1c] mb-1">Email</label>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1b4332]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1a1f1c] mb-1">Password</label>
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1b4332]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#1b4332] hover:bg-[#143325] text-white text-sm font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#e2e6e1]">
          <div className="text-xs font-medium text-[#5c6660] mb-2">Quick-fill Demo Credentials</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Admin', email: 'admin@alcovia.local', pass: 'admin123' },
              { label: 'CRO', email: 'cro@alcovia.local', pass: 'cro123' },
              { label: 'Student', email: 'kabir.joshi@student.alcovia.local', pass: 'student123' },
            ].map((preset) => {
              const active = email === preset.email;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setEmail(preset.email);
                    setPassword(preset.pass);
                  }}
                  className={`px-2 py-1.5 text-xs font-medium border rounded ${
                    active
                      ? 'bg-[#d8f3dc] border-[#1b4332]/40 text-[#1b4332]'
                      : 'border-[#e2e6e1] bg-white text-[#1a1f1c] hover:bg-[#eef2ed] hover:border-[#1b4332]/30'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
