'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pause, Play, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface StudentDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  grade: string | null;
  schoolName: string | null;
  city: string | null;
  currentStage: string;
  automationPaused: boolean;
  firstLoginAt: string | null;
  assignedCro: { id: string; name: string; email: string } | null;
  parent: { name: string; email: string; phone: string } | null;
  onboardingProcess: {
    reminderCount: number;
    escalationCount: number;
    nextReminderAt: string | null;
  } | null;
  notifications: {
    id: string;
    channel: string;
    recipientType: string;
    recipientAddress: string;
    status: string;
    attemptCount: number;
    content: string;
    failureReason: string | null;
    createdAt: string;
  }[];
  activityEvents: {
    id: string;
    title: string;
    description: string;
    actorRole: string | null;
    createdAt: string;
  }[];
  workflowJobs: {
    id: string;
    jobType: string;
    status: string;
    scheduledFor: string;
  }[];
  answers: {
    id: string;
    questionKey: string;
    answerValue: string;
  }[];
}

export default function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [resentUrl, setResentUrl] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-student', id],
    queryFn: () => apiFetch<{ student: StudentDetail }>(`/api/admin/students/${id}`),
  });

  const { data: crosData } = useQuery({
    queryKey: ['admin-cros'],
    queryFn: () => apiFetch<{ cros: { id: string; name: string }[] }>('/api/admin/cros'),
  });

  const pauseMutation = useMutation({
    mutationFn: (paused: boolean) =>
      apiFetch(`/api/admin/students/${id}/${paused ? 'resume' : 'pause'}`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const resendMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ onboardingUrl?: string }>(`/api/admin/students/${id}/resend`, { method: 'POST' }),
    onSuccess: (res) => {
      setResentUrl(res.onboardingUrl ?? null);
      queryClient.invalidateQueries();
    },
  });

  const assignCroMutation = useMutation({
    mutationFn: (croId: string) =>
      apiFetch(`/api/admin/students/${id}/assign-cro`, {
        method: 'PATCH',
        body: JSON.stringify({ croId }),
      }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const s = data?.student;

  return (
    <AdminShell>
      <div className="space-y-6">
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5c6660] hover:text-[#1a1f1c]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Students
        </Link>

        {isLoading || !s ? (
          <div className="p-8 bg-white border border-[#e2e6e1] rounded-lg text-sm text-[#5c6660]">
            Loading student profile...
          </div>
        ) : (
          <>
            <div className="bg-white border border-[#e2e6e1] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-semibold text-[#1a1f1c]">{s.name}</h1>
                  <span className="px-2.5 py-0.5 text-xs rounded-full bg-[#d8f3dc] text-[#1b4332] font-medium">
                    {s.currentStage}
                  </span>
                  {s.automationPaused && (
                    <span className="px-2 py-0.5 text-xs rounded bg-amber-100 text-amber-800 font-medium">
                      Automation Paused
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#5c6660] mt-1">
                  {s.email} {s.grade ? `• ${s.grade}` : ''} {s.schoolName ? `• ${s.schoolName}` : ''}{' '}
                  {s.city ? `• ${s.city}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={s.assignedCro?.id ?? ''}
                  onChange={(e) => assignCroMutation.mutate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-[#e2e6e1] rounded-md bg-white"
                >
                  <option value="" disabled>
                    Assign CRO
                  </option>
                  {crosData?.cros.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => pauseMutation.mutate(s.automationPaused)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#e2e6e1] rounded-md hover:bg-[#f8f9f7] cursor-pointer"
                >
                  {s.automationPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {s.automationPaused ? 'Resume Automation' : 'Pause Automation'}
                </button>

                <button
                  onClick={() => resendMutation.mutate()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1b4332] text-white rounded-md hover:bg-[#143325] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Resend Current Step
                </button>
              </div>
            </div>

            {resentUrl && (
              <div className="p-3 rounded-lg bg-[#d8f3dc] text-xs text-[#1b4332]">
                Fresh onboarding link generated:{' '}
                <a href={resentUrl} target="_blank" rel="noreferrer" className="underline font-mono">
                  {resentUrl}
                </a>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white border border-[#e2e6e1] rounded-lg p-5 space-y-2 text-xs">
                <h2 className="text-sm font-semibold text-[#1a1f1c] mb-2">Parent & Process</h2>
                <div><span className="text-[#5c6660]">Parent:</span> {s.parent?.name}</div>
                <div><span className="text-[#5c6660]">Phone:</span> {s.parent?.phone}</div>
                <div><span className="text-[#5c6660]">Email:</span> {s.parent?.email}</div>
                <div className="pt-2 border-t border-[#e2e6e1]">
                  <span className="text-[#5c6660]">Reminders Sent:</span>{' '}
                  {s.onboardingProcess?.reminderCount ?? 0}
                </div>
                <div>
                  <span className="text-[#5c6660]">Escalations:</span>{' '}
                  {s.onboardingProcess?.escalationCount ?? 0}
                </div>
              </div>

              <div className="lg:col-span-2 bg-white border border-[#e2e6e1] rounded-lg p-5">
                <h2 className="text-sm font-semibold text-[#1a1f1c] mb-3">Activity Timeline</h2>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {s.activityEvents.map((ev) => (
                    <div key={ev.id} className="text-xs border-l-2 border-[#1b4332]/40 pl-3">
                      <div className="font-medium text-[#1a1f1c]">{ev.title}</div>
                      <div className="text-[#5c6660]">{ev.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
              <h2 className="text-sm font-semibold text-[#1a1f1c] mb-3">Notification History</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#e2e6e1] text-[#5c6660]">
                      <th className="pb-2">Channel</th>
                      <th className="pb-2">Recipient</th>
                      <th className="pb-2">Status</th>
                      <th className="pb-2">Attempts</th>
                      <th className="pb-2">Message / Failure</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e2e6e1]">
                    {s.notifications.map((n) => (
                      <tr key={n.id}>
                        <td className="py-2.5 font-medium">{n.channel}</td>
                        <td className="py-2.5 text-[#5c6660]">{n.recipientAddress}</td>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded font-medium ${
                              n.status === 'SENT'
                                ? 'bg-[#d8f3dc] text-[#1b4332]'
                                : n.status === 'FAILED'
                                  ? 'bg-red-100 text-[#dc2626]'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {n.status}
                          </span>
                        </td>
                        <td className="py-2.5">{n.attemptCount}</td>
                        <td className="py-2.5 text-[#5c6660]">
                          <div>{n.content}</div>
                          {n.failureReason && (
                            <div className="text-[#dc2626] mt-0.5">{n.failureReason}</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminShell>
  );
}
