'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pause, Play, RefreshCw, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { useToast } from '@/components/ToastProvider';
import { apiFetch } from '@/lib/api';

interface StudentRow {
  id: string;
  name: string;
  email: string | null;
  currentStage: string;
  stuckMinutes: number;
  automationPaused: boolean;
  isSampleData: boolean;
  parent: { name: string; phone: string; email: string } | null;
  assignedCro: { id: string; name: string } | null;
  onboardingProcess: { reminderCount: number } | null;
}

const STAGES = [
  '',
  'PARENT_LINK_SENT',
  'APP_LINK_SENT',
  'FIRST_LOGIN_COMPLETED',
  'ACTIVE',
];

export default function AdminStudentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stage, setStage] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['admin-students', debouncedSearch, stage],
    queryFn: () => {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (stage) params.set('stage', stage);
      return apiFetch<{ students: StudentRow[]; total: number }>(`/api/admin/students?${params.toString()}`);
    },
    placeholderData: keepPreviousData,
  });

  const pauseMutation = useMutation({
    mutationFn: ({ id, paused }: { id: string; paused: boolean }) =>
      apiFetch(`/api/admin/students/${id}/${paused ? 'resume' : 'pause'}`, { method: 'POST' }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      showToast(vars.paused ? 'Automation resumed for student' : 'Automation paused for student');
    },
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ onboardingUrl?: string }>(`/api/admin/students/${id}/resend`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
      showToast('Step notification resent and logged in Outbox');
    },
  });

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#1a1f1c]">Students & Pipeline</h1>
            <p className="text-sm text-[#5c6660]">
              Search students, filter by onboarding stage, pause/resume automation, or manually resend steps.
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 bg-white p-3 rounded-lg border border-[#e2e6e1]">
          <div className="relative flex-1 min-w-56">
            <Search className="w-4 h-4 text-[#5c6660] absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student or parent name / email..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md focus:outline-none focus:ring-2 focus:ring-[#1b4332]"
            />
          </div>
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value)}
            className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
          >
            <option value="">All Stages</option>
            {STAGES.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#dc2626]">
            Failed to load students: {error instanceof Error ? error.message : 'Unknown error'}
          </div>
        )}

        {/* Table */}
        <div className={`bg-white border border-[#e2e6e1] rounded-lg overflow-x-auto transition-opacity ${isFetching && !isLoading ? 'opacity-75' : 'opacity-100'}`}>
          {isLoading ? (
            <div className="p-8 text-center text-sm text-[#5c6660]">Loading students...</div>
          ) : !data?.students.length ? (
            <div className="p-8 text-center text-sm text-[#5c6660]">No students match your filter.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e6e1] bg-[#f8f9f7] text-[#5c6660]">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Parent</th>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">CRO</th>
                  <th className="px-4 py-3 font-medium">Stuck</th>
                  <th className="px-4 py-3 font-medium">Reminders</th>
                  <th className="px-4 py-3 font-medium text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e6e1]">
                {data.students.map((s) => (
                  <tr key={s.id} className="hover:bg-[#f8f9f7]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/students/${s.id}`}
                        className="font-semibold text-[#1b4332] hover:underline"
                      >
                        {s.name}
                      </Link>
                      {s.isSampleData && (
                        <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-600 rounded">
                          Sample
                        </span>
                      )}
                      {s.automationPaused && (
                        <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-800 rounded">
                          Paused
                        </span>
                      )}
                      <div className="text-[11px] text-[#5c6660]">{s.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{s.parent?.name ?? '—'}</div>
                      <div className="text-[11px] text-[#5c6660]">{s.parent?.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full bg-[#d8f3dc] text-[#1b4332] font-medium">
                        {s.currentStage}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#5c6660]">{s.assignedCro?.name ?? 'Unassigned'}</td>
                    <td className="px-4 py-3 font-mono">{s.stuckMinutes}m</td>
                    <td className="px-4 py-3">{s.onboardingProcess?.reminderCount ?? 0}</td>
                    <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => pauseMutation.mutate({ id: s.id, paused: s.automationPaused })}
                        className="inline-flex items-center gap-1 px-2 py-1 border border-[#e2e6e1] rounded hover:bg-white cursor-pointer"
                        title={s.automationPaused ? 'Resume automation' : 'Pause automation'}
                      >
                        {s.automationPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                        {s.automationPaused ? 'Resume' : 'Pause'}
                      </button>
                      {(s.currentStage === 'PARENT_LINK_SENT' || s.currentStage === 'APP_LINK_SENT') && (
                        <button
                          onClick={() => resendMutation.mutate(s.id)}
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#e2e6e1] rounded hover:bg-white cursor-pointer"
                          title="Manually resend current step"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Resend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
