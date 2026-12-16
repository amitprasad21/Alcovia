'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { AdminShell } from '@/components/AdminShell';
import { useToast } from '@/components/ToastProvider';
import { apiFetch } from '@/lib/api';

interface NeedsAttentionResponse {
  failedNotifications: {
    id: string;
    channel: string;
    recipientAddress: string;
    failureReason: string | null;
    student: { id: string; name: string; currentStage: string };
  }[];
  expiredTokens: {
    id: string;
    expiresAt: string;
    student: { id: string; name: string; currentStage: string };
  }[];
  escalatedProcesses: {
    id: string;
    reminderCount: number;
    escalatedAt: string;
    student: {
      id: string;
      name: string;
      currentStage: string;
      assignedCro: { name: string } | null;
    };
  }[];
}

export default function NeedsAttentionPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-needs-attention'],
    queryFn: () => apiFetch<NeedsAttentionResponse>('/api/admin/needs-attention'),
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/notifications/${id}/retry`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      showToast('Retry executed — check Outbox for updated status');
    },
  });

  const resolveMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/notifications/${id}/resolve`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      showToast('Issue marked as resolved');
    },
  });

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-[#1a1f1c]">Needs Attention Center</h1>
          <p className="text-sm text-[#5c6660]">
            Failed notifications, invalid contacts, expired onboarding links, and escalated students.
          </p>
        </div>

        {isLoading ? (
          <div className="p-8 bg-white border border-[#e2e6e1] rounded-lg text-sm text-[#5c6660]">
            Checking workflow exceptions...
          </div>
        ) : (
          <>
            <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#1a1f1c] mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#dc2626]" />
                Failed Notifications ({data?.failedNotifications.length ?? 0})
              </h2>
              {!data?.failedNotifications.length ? (
                <div className="text-xs text-[#5c6660] py-4 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#1b4332]" /> No unresolved notification failures.
                </div>
              ) : (
                <div className="divide-y divide-[#e2e6e1]">
                  {data.failedNotifications.map((n) => (
                    <div key={n.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <Link href={`/admin/students/${n.student.id}`} className="font-semibold text-[#1b4332] hover:underline">
                          {n.student.name}
                        </Link>{' '}
                        <span className="text-[#5c6660]">
                          • {n.channel} ({n.recipientAddress})
                        </span>
                        <div className="text-[#dc2626] mt-0.5">{n.failureReason}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => retryMutation.mutate(n.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#e2e6e1] rounded hover:bg-[#f8f9f7] cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Retry
                        </button>
                        <button
                          onClick={() => resolveMutation.mutate(n.id)}
                          className="px-2.5 py-1 bg-[#1b4332] text-white rounded hover:bg-[#143325] cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#1a1f1c] mb-3">
                Escalated Stuck Students ({data?.escalatedProcesses.length ?? 0})
              </h2>
              {!data?.escalatedProcesses.length ? (
                <p className="text-xs text-[#5c6660]">No escalated students right now.</p>
              ) : (
                <div className="divide-y divide-[#e2e6e1] text-xs">
                  {data.escalatedProcesses.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <Link href={`/admin/students/${p.student.id}`} className="font-semibold text-[#1b4332] hover:underline">
                          {p.student.name}
                        </Link>
                        <span className="text-[#5c6660] ml-2">
                          Stage: {p.student.currentStage} • {p.reminderCount} reminders sent
                        </span>
                      </div>
                      <span className="text-[#5c6660]">CRO: {p.student.assignedCro?.name ?? 'Unassigned'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#1a1f1c] mb-3">
                Expired Onboarding Links ({data?.expiredTokens.length ?? 0})
              </h2>
              {!data?.expiredTokens.length ? (
                <p className="text-xs text-[#5c6660]">No expired links.</p>
              ) : (
                <div className="divide-y divide-[#e2e6e1] text-xs">
                  {data.expiredTokens.map((t) => (
                    <div key={t.id} className="py-2.5 flex items-center justify-between">
                      <Link href={`/admin/students/${t.student.id}`} className="font-semibold text-[#1b4332] hover:underline">
                        {t.student.name}
                      </Link>
                      <span className="text-[#5c6660]">Open student profile to resend fresh link</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
