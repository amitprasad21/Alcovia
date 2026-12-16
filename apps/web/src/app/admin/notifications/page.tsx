'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface NotificationRow {
  id: string;
  studentId: string;
  recipientType: string;
  recipientAddress: string;
  channel: string;
  templateKey: string;
  content: string;
  status: string;
  attemptCount: number;
  failureReason: string | null;
  relatedStage: string;
  createdAt: string;
  student: { id: string; name: string };
}

export default function NotificationOutboxPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-notifications', statusFilter, channelFilter],
    queryFn: () => {
      const p = new URLSearchParams();
      if (statusFilter) p.set('status', statusFilter);
      if (channelFilter) p.set('channel', channelFilter);
      return apiFetch<{ notifications: NotificationRow[] }>(`/api/admin/notifications?${p.toString()}`);
    },
  });

  const retryMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/admin/notifications/${id}/retry`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  return (
    <AdminShell>
      <div className="space-y-5">
        <div>
          <h1 className="text-xl font-semibold text-[#1a1f1c]">Notification Outbox</h1>
          <p className="text-sm text-[#5c6660]">
            Persistent record of all simulated SMS, WhatsApp, Email, and In-App dispatches.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 bg-white p-3 rounded-lg border border-[#e2e6e1]">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
          >
            <option value="">All Statuses</option>
            <option value="SENT">SENT</option>
            <option value="FAILED">FAILED</option>
            <option value="PENDING">PENDING</option>
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
          >
            <option value="">All Channels</option>
            <option value="WHATSAPP">WHATSAPP</option>
            <option value="SMS">SMS</option>
            <option value="EMAIL">EMAIL</option>
            <option value="IN_APP">IN_APP</option>
          </select>
        </div>

        <div className="bg-white border border-[#e2e6e1] rounded-lg overflow-x-auto">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-[#5c6660]">Loading outbox...</div>
          ) : !data?.notifications.length ? (
            <div className="p-8 text-center text-sm text-[#5c6660]">No notifications found.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#e2e6e1] bg-[#f8f9f7] text-[#5c6660]">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Channel</th>
                  <th className="px-4 py-3 font-medium">Recipient</th>
                  <th className="px-4 py-3 font-medium">Content</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e6e1]">
                {data.notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-[#f8f9f7]">
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/admin/students/${n.student.id}`} className="text-[#1b4332] hover:underline">
                        {n.student.name}
                      </Link>
                      <div className="text-[11px] text-[#5c6660]">{n.relatedStage}</div>
                    </td>
                    <td className="px-4 py-3 font-medium">{n.channel}</td>
                    <td className="px-4 py-3 text-[#5c6660]">
                      <div>{n.recipientType}</div>
                      <div className="font-mono text-[11px]">{n.recipientAddress}</div>
                    </td>
                    <td className="px-4 py-3 max-w-md">
                      <div className="text-[#1a1f1c] break-words">{n.content}</div>
                      {n.failureReason && (
                        <div className="text-[#dc2626] mt-0.5">{n.failureReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          n.status === 'SENT'
                            ? 'bg-[#d8f3dc] text-[#1b4332]'
                            : n.status === 'FAILED'
                              ? 'bg-red-100 text-[#dc2626]'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {n.status} ({n.attemptCount})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {n.status === 'FAILED' && (
                        <button
                          onClick={() => retryMutation.mutate(n.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#e2e6e1] rounded hover:bg-white cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" /> Retry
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
