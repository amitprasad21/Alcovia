'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { useToast } from '@/components/ToastProvider';
import { apiFetch } from '@/lib/api';

interface DashboardResponse {
  metrics: {
    totalStudents: number;
    awaitingParentForm: number;
    awaitingAppInstall: number;
    notLoggedIn: number;
    completedOnboarding: number;
    activeStudents: number;
    failedNotifications: number;
    needsAttentionCount: number;
  };
  stageCounts: Record<string, number>;
  notificationSummary: { status: string; _count: { _all: number } }[];
  stuckStudents: {
    id: string;
    name: string;
    currentStage: string;
    stuckMinutes: number;
    automationPaused: boolean;
    reminderCount: number;
    escalatedAt: string | null;
    croName: string;
  }[];
  recentActivity: {
    id: string;
    title: string;
    description: string;
    eventType: string;
    createdAt: string;
    student: { id: string; name: string };
  }[];
}

const STAGE_LABELS: Record<string, string> = {
  TRIGGERED: 'Triggered',
  PARENT_LINK_SENT: 'Awaiting Parent Form',
  PARENT_FORM_COMPLETED: 'Form Completed',
  APP_LINK_SENT: 'Awaiting First Login',
  FIRST_LOGIN_COMPLETED: 'First Login Done',
  ADAPTIVE_ONBOARDING_COMPLETED: 'Adaptive Done',
  ACTIVE: 'Active',
};

function formatDuration(mins: number) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [modalMode, setModalMode] = useState<'trial' | 'webhook' | null>(null);
  const [studentName, setStudentName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [lastLink, setLastLink] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isFetching, dataUpdatedAt, error, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<DashboardResponse>('/api/admin/dashboard'),
    refetchInterval: 30_000,
  });

  const triggerMutation = useMutation({
    mutationFn: async () => {
      if (modalMode === 'trial') {
        return apiFetch<{ onboardingUrl?: string }>('/api/admin/students/trial', {
          method: 'POST',
          body: JSON.stringify({
            studentName,
            studentPhone: studentPhone || undefined,
            parentName,
            parentEmail,
            parentPhone,
            idempotencyKey: `trial-ui-${Date.now()}`,
          }),
        });
      }
      return apiFetch<{ onboardingUrl?: string }>('/api/webhooks/payment', {
        method: 'POST',
        body: JSON.stringify({
          eventId: `evt_ui_${Date.now()}`,
          eventType: 'payment.captured',
          studentName,
          studentPhone: studentPhone || undefined,
          parentName,
          parentEmail,
          parentPhone,
          amountInr: 14999,
        }),
      });
    },
    onSuccess: (res) => {
      setLastLink(res.onboardingUrl ?? null);
      showToast(
        modalMode === 'trial'
          ? 'Trial granted & onboarding link generated'
          : 'Payment webhook processed & onboarding started',
      );
      setModalMode(null);
      setStudentName('');
      setStudentPhone('');
      setParentName('');
      setParentEmail('');
      setParentPhone('');
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Failed to trigger onboarding');
    },
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#1a1f1c]">Onboarding Operations</h1>
            <p className="text-sm text-[#5c6660]">
              Real-time pipeline visibility, IST reminder automation, and exception handling.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              title={dataUpdatedAt ? `Last updated ${new Date(dataUpdatedAt).toLocaleTimeString()}` : 'Refresh dashboard'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#e2e6e1] bg-white hover:bg-[#eef2ed] text-[#5c6660] hover:text-[#1a1f1c]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              {dataUpdatedAt ? `Updated ${new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Refresh'}
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setModalMode('webhook');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-md border border-[#e2e6e1] bg-white hover:bg-[#eef2ed] hover:border-[#1b4332]/40 text-[#1a1f1c]"
            >
              <CreditCard className="w-4 h-4 text-[#1b4332]" />
              Simulate Payment
            </button>
            <button
              onClick={() => {
                setFormError(null);
                setModalMode('trial');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-md bg-[#1b4332] hover:bg-[#143325] hover:shadow-xs text-white"
            >
              <Plus className="w-4 h-4" />
              Grant Trial
            </button>
          </div>
        </div>

        {lastLink && (
          <div className="p-4 rounded-lg bg-[#d8f3dc] border border-[#1b4332]/20 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#1b4332]">
              <span className="font-semibold">Onboarding triggered!</span> Secure parent link:{' '}
              <a
                href={lastLink}
                target="_blank"
                rel="noreferrer"
                className="underline font-mono text-xs break-all"
              >
                {lastLink}
              </a>
            </div>
            <button
              onClick={() => setLastLink(null)}
              className="text-xs font-medium text-[#1b4332] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {isLoading && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 bg-white border border-[#e2e6e1] rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-[#dc2626]">
            Failed to load dashboard: {error instanceof Error ? error.message : 'Unknown error'}
          </div>
        )}

        {data && (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#e2e6e1] rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-[#5c6660] mb-1">
                  <span>Total Students</span>
                  <Users className="w-4 h-4 text-[#1b4332]" />
                </div>
                <div className="text-2xl font-semibold text-[#1a1f1c]">
                  {data.metrics.totalStudents}
                </div>
                <div className="text-xs text-[#5c6660] mt-1">
                  {data.metrics.activeStudents} active
                </div>
              </div>

              <div className="bg-white border border-[#e2e6e1] rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-[#5c6660] mb-1">
                  <span>Awaiting Parent Form</span>
                  <Send className="w-4 h-4 text-[#d97706]" />
                </div>
                <div className="text-2xl font-semibold text-[#1a1f1c]">
                  {data.metrics.awaitingParentForm}
                </div>
                <div className="text-xs text-[#5c6660] mt-1">Stage 2-3 follow-ups</div>
              </div>

              <div className="bg-white border border-[#e2e6e1] rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-[#5c6660] mb-1">
                  <span>Awaiting App Install</span>
                  <Clock className="w-4 h-4 text-[#1b4332]" />
                </div>
                <div className="text-2xl font-semibold text-[#1a1f1c]">
                  {data.metrics.awaitingAppInstall}
                </div>
                <div className="text-xs text-[#5c6660] mt-1">
                  {data.metrics.completedOnboarding} completed login+
                </div>
              </div>

              <Link
                href="/admin/needs-attention"
                className="bg-white border border-[#e2e6e1] hover:border-[#dc2626]/40 rounded-lg p-4 transition-colors block"
              >
                <div className="flex items-center justify-between text-xs text-[#5c6660] mb-1">
                  <span>Needs Attention</span>
                  <AlertCircle className="w-4 h-4 text-[#dc2626]" />
                </div>
                <div className="text-2xl font-semibold text-[#dc2626]">
                  {data.metrics.needsAttentionCount}
                </div>
                <div className="text-xs text-[#5c6660] mt-1">
                  {data.metrics.failedNotifications} failed notifications
                </div>
              </Link>
            </div>

            {/* Stage Distribution & Notification Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-white border border-[#e2e6e1] rounded-lg p-5">
                <h2 className="text-sm font-semibold text-[#1a1f1c] mb-4">
                  Onboarding Stage Distribution
                </h2>
                <div className="space-y-3">
                  {Object.entries(data.stageCounts).map(([stage, count]) => {
                    const pct =
                      data.metrics.totalStudents > 0
                        ? Math.round((count / data.metrics.totalStudents) * 100)
                        : 0;
                    return (
                      <div key={stage} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-[#1a1f1c]">
                            {STAGE_LABELS[stage] ?? stage}
                          </span>
                          <span className="text-[#5c6660]">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 bg-[#f8f9f7] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#1b4332] rounded-full transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
                <h2 className="text-sm font-semibold text-[#1a1f1c] mb-4">
                  Notification Delivery Summary
                </h2>
                {data.notificationSummary.length === 0 ? (
                  <p className="text-xs text-[#5c6660]">No notifications dispatched yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.notificationSummary.map((row) => (
                      <div
                        key={row.status}
                        className="flex items-center justify-between py-1.5 border-b border-[#e2e6e1] last:border-0 text-xs"
                      >
                        <span className="font-medium text-[#1a1f1c]">{row.status}</span>
                        <span className="px-2 py-0.5 rounded bg-[#f8f9f7] font-semibold">
                          {row._count._all}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Stuck Students & Recent Activity */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-[#1a1f1c]">
                    Students in Pipeline (Stuck Duration)
                  </h2>
                  <Link href="/admin/students" className="text-xs text-[#1b4332] hover:underline">
                    View all
                  </Link>
                </div>
                {data.stuckStudents.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[#5c6660]">
                    <CheckCircle2 className="w-6 h-6 text-[#1b4332] mx-auto mb-2" />
                    All students have completed onboarding!
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#e2e6e1] text-[#5c6660]">
                          <th className="pb-2 font-medium">Student</th>
                          <th className="pb-2 font-medium">Stage</th>
                          <th className="pb-2 font-medium">Stuck</th>
                          <th className="pb-2 font-medium">Reminders</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2e6e1]">
                        {data.stuckStudents.map((s) => (
                          <tr key={s.id} className="hover:bg-[#f8f9f7]">
                            <td className="py-2.5 font-medium">
                              <Link
                                href={`/admin/students/${s.id}`}
                                className="text-[#1b4332] hover:underline"
                              >
                                {s.name}
                              </Link>
                              {s.automationPaused && (
                                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-800 rounded">
                                  Paused
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-[#5c6660]">
                              {STAGE_LABELS[s.currentStage] ?? s.currentStage}
                            </td>
                            <td className="py-2.5 font-mono text-[#1a1f1c]">
                              {formatDuration(s.stuckMinutes)}
                            </td>
                            <td className="py-2.5 text-[#5c6660]">{s.reminderCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-semibold text-[#1a1f1c]">Recent Activity</h2>
                  <Activity className="w-4 h-4 text-[#5c6660]" />
                </div>
                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                  {data.recentActivity.map((ev) => (
                    <div
                      key={ev.id}
                      className="text-xs border-l-2 border-[#1b4332]/40 pl-3 py-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#1a1f1c]">
                          {ev.student.name} — {ev.title}
                        </span>
                      </div>
                      <p className="text-[#5c6660] mt-0.5">{ev.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Grant Trial / Simulate Payment Modal */}
      {modalMode && (
        <div className="t-backdrop fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="t-modal bg-white border border-[#e2e6e1] rounded-lg max-w-md w-full p-6 shadow-lg">
            <h2 className="text-base font-semibold text-[#1a1f1c] mb-1">
              {modalMode === 'trial' ? 'Grant Student Trial' : 'Simulate Payment Webhook'}
            </h2>
            <p className="text-xs text-[#5c6660] mb-4">
              Triggers Stage 1–3 onboarding automatically with idempotency protection.
            </p>

            {formError && (
              <div className="mb-3 p-2.5 rounded bg-red-50 border border-red-200 text-xs text-[#dc2626]">
                {formError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                triggerMutation.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-medium mb-1">Student Name *</label>
                <input
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Student Phone (optional)</label>
                <input
                  value={studentPhone}
                  onChange={(e) => setStudentPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Name *</label>
                <input
                  required
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="e.g. Suresh Verma"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Email *</label>
                <input
                  type="email"
                  required
                  value={parentEmail}
                  onChange={(e) => setParentEmail(e.target.value)}
                  placeholder="suresh@example.com"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Parent Phone *</label>
                <input
                  required
                  value={parentPhone}
                  onChange={(e) => setParentPhone(e.target.value)}
                  placeholder="+919876500001 (use 0000 to test failure)"
                  className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-3.5 py-1.5 text-xs font-medium border border-[#e2e6e1] rounded-md hover:bg-[#f8f9f7] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={triggerMutation.isPending}
                  className="px-4 py-1.5 text-xs font-medium bg-[#1b4332] text-white rounded-md hover:bg-[#143325] cursor-pointer disabled:opacity-50"
                >
                  {triggerMutation.isPending ? 'Triggering...' : 'Start Onboarding'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
