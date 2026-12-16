'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Clock,
  GitBranch,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Settings,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode } from 'react';
import { apiFetch } from '@/lib/api';

interface ClockState {
  realTime: string;
  simulatedTime: string;
  offsetMinutes: number;
  istFormatted: string;
  isSimulated: boolean;
}

interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
}

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/students', label: 'Students & Pipeline', icon: Users },
  { href: '/admin/notifications', label: 'Notification Outbox', icon: Bell },
  { href: '/admin/needs-attention', label: 'Needs Attention', icon: AlertTriangle },
  { href: '/admin/questions', label: 'Question Builder', icon: GitBranch },
  { href: '/admin/settings', label: 'Settings & Rules', icon: Settings },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data: meData, isLoading: meLoading } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<{ user: AuthUser }>('/api/auth/me'),
    retry: false,
  });

  const { data: clockData } = useQuery({
    queryKey: ['admin-clock'],
    queryFn: () => apiFetch<{ clock: ClockState }>('/api/admin/clock'),
    enabled: !!meData?.user,
  });

  const advanceMutation = useMutation({
    mutationFn: (minutes: number) =>
      apiFetch('/api/admin/clock/advance', {
        method: 'POST',
        body: JSON.stringify({ minutes }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const jumpIstMutation = useMutation({
    mutationFn: (payload: { hour: number; forceNextDay?: boolean }) =>
      apiFetch('/api/admin/clock/jump-ist', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const resetClockMutation = useMutation({
    mutationFn: () => apiFetch('/api/admin/clock/reset', { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries();
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      router.push('/login');
    },
  });

  if (meLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9f7] text-[#5c6660] text-sm">
        Loading workspace...
      </div>
    );
  }

  if (!meData?.user || (meData.user.role !== 'ADMIN' && meData.user.role !== 'CRO')) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8f9f7] p-6 text-center">
        <div className="bg-white border border-[#e2e6e1] rounded-lg p-8 max-w-md w-full shadow-xs">
          <h1 className="text-lg font-semibold text-[#1a1f1c] mb-2">Admin Sign-In Required</h1>
          <p className="text-sm text-[#5c6660] mb-6">
            Please sign in with an Admin or CRO account to access the Alcovia Automation Console.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-md bg-[#1b4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#143325] transition-colors"
          >
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  const clock = clockData?.clock;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f8f9f7]">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-[#e2e6e1] flex flex-col justify-between shrink-0">
        <div>
          <div className="px-5 py-4 border-b border-[#e2e6e1] flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#1b4332] text-white flex items-center justify-center font-bold text-sm">
              A
            </div>
            <div>
              <div className="text-sm font-semibold text-[#1a1f1c] leading-tight">Alcovia</div>
              <div className="text-[11px] text-[#5c6660]">Zero-Touch Onboarding</div>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/admin'
                  ? pathname === '/admin'
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[#d8f3dc] text-[#1b4332]'
                      : 'text-[#5c6660] hover:bg-[#f8f9f7] hover:text-[#1a1f1c]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#e2e6e1] space-y-3">
          <div className="text-xs">
            <div className="font-medium text-[#1a1f1c] truncate">{meData.user.name}</div>
            <div className="text-[#5c6660] truncate">{meData.user.email}</div>
          </div>
          <button
            onClick={() => logoutMutation.mutate()}
            className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-[#5c6660] hover:text-[#dc2626] border border-[#e2e6e1] rounded-md hover:bg-[#f8f9f7] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Demo Clock Bar */}
        <header className="bg-white border-b border-[#e2e6e1] px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <Clock className="w-4 h-4 text-[#1b4332]" />
            <span className="font-medium text-[#1a1f1c]">
              App Clock (IST):{' '}
              <span className="font-semibold text-[#1b4332]">
                {clock?.istFormatted ?? 'Loading...'}
              </span>
            </span>
            {clock?.isSimulated && (
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                +{Math.round(clock.offsetMinutes / 60)}h simulated
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => advanceMutation.mutate(60)}
              disabled={advanceMutation.isPending}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[#e2e6e1] bg-white hover:bg-[#f8f9f7] text-[#1a1f1c] cursor-pointer disabled:opacity-50"
            >
              +1h
            </button>
            <button
              onClick={() => advanceMutation.mutate(240)}
              disabled={advanceMutation.isPending}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[#e2e6e1] bg-white hover:bg-[#f8f9f7] text-[#1a1f1c] cursor-pointer disabled:opacity-50"
            >
              +4h
            </button>
            <button
              onClick={() => jumpIstMutation.mutate({ hour: 20, forceNextDay: false })}
              disabled={jumpIstMutation.isPending}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[#e2e6e1] bg-white hover:bg-[#f8f9f7] text-[#1a1f1c] cursor-pointer disabled:opacity-50"
            >
              Jump 8 PM IST
            </button>
            <button
              onClick={() => jumpIstMutation.mutate({ hour: 8, forceNextDay: true })}
              disabled={jumpIstMutation.isPending}
              className="px-2.5 py-1 text-xs font-medium rounded border border-[#1b4332]/30 bg-[#d8f3dc]/60 hover:bg-[#d8f3dc] text-[#1b4332] cursor-pointer disabled:opacity-50"
            >
              Jump 8 AM Next Day
            </button>
            <button
              onClick={() => resetClockMutation.mutate()}
              disabled={resetClockMutation.isPending || !clock?.isSimulated}
              title="Reset demo clock to real time"
              className="px-2 py-1 text-xs font-medium rounded border border-[#e2e6e1] text-[#5c6660] hover:text-[#1a1f1c] cursor-pointer disabled:opacity-40 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
