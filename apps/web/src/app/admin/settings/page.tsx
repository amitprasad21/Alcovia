'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface ConfigResponse {
  config: {
    reminderIntervalMinutes: number;
    quietStartHour: number;
    quietEndHour: number;
    maxReminders: number;
    escalationPolicy: 'NOTIFY_CRO' | 'PAUSE_AND_FLAG' | 'NOTIFY_ADMIN_AND_CRO';
    apkDownloadUrl: string;
  };
  auditLogs: {
    id: string;
    actorEmail: string | null;
    action: string;
    createdAt: string;
  }[];
}

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-config'],
    queryFn: () => apiFetch<ConfigResponse>('/api/admin/config'),
  });

  const [interval, setInterval] = useState(240);
  const [quietStart, setQuietStart] = useState(20);
  const [quietEnd, setQuietEnd] = useState(8);
  const [maxReminders, setMaxReminders] = useState(3);
  const [policy, setPolicy] = useState<'NOTIFY_CRO' | 'PAUSE_AND_FLAG' | 'NOTIFY_ADMIN_AND_CRO'>('NOTIFY_CRO');
  const [apkUrl, setApkUrl] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (data?.config) {
      setInterval(data.config.reminderIntervalMinutes);
      setQuietStart(data.config.quietStartHour);
      setQuietEnd(data.config.quietEndHour);
      setMaxReminders(data.config.maxReminders);
      setPolicy(data.config.escalationPolicy);
      setApkUrl(data.config.apkDownloadUrl);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/config', {
        method: 'PUT',
        body: JSON.stringify({
          reminderIntervalMinutes: Number(interval),
          quietStartHour: Number(quietStart),
          quietEndHour: Number(quietEnd),
          maxReminders: Number(maxReminders),
          escalationPolicy: policy,
          apkDownloadUrl: apkUrl,
        }),
      }),
    onSuccess: () => {
      setSavedMsg('Settings saved to PostgreSQL and active immediately.');
      queryClient.invalidateQueries();
    },
  });

  const engagementMutation = useMutation({
    mutationFn: () => apiFetch<{ nudgedCount: number; deferred?: boolean }>('/api/admin/engagement/check', { method: 'POST' }),
    onSuccess: (res) => {
      setSavedMsg(
        res.deferred
          ? 'Engagement check deferred: currently inside IST quiet hours.'
          : `Engagement check completed: ${res.nudgedCount} active student(s) nudged for missing study logs.`,
      );
      queryClient.invalidateQueries();
    },
  });

  return (
    <AdminShell>
      <div className="space-y-6 max-w-3xl">
        <div>
          <h1 className="text-xl font-semibold text-[#1a1f1c]">Automation Settings & Rules</h1>
          <p className="text-sm text-[#5c6660]">
            Configure IST quiet hours, reminder intervals, escalation policy, and APK download URL.
          </p>
        </div>

        {savedMsg && (
          <div className="p-3 rounded-md bg-[#d8f3dc] text-xs font-medium text-[#1b4332]">
            {savedMsg}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="bg-white border border-[#e2e6e1] rounded-lg p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Reminder Interval (minutes)</label>
              <input
                type="number"
                min={15}
                max={1440}
                value={interval}
                onChange={(e) => setInterval(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Max Reminders Before Escalation</label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxReminders}
                onChange={(e) => setMaxReminders(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Quiet Hours Start (IST Hour 0–23)</label>
              <input
                type="number"
                min={0}
                max={23}
                value={quietStart}
                onChange={(e) => setQuietStart(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Quiet Hours End (IST Hour 0–23)</label>
              <input
                type="number"
                min={0}
                max={23}
                value={quietEnd}
                onChange={(e) => setQuietEnd(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Escalation Policy</label>
            <select
              value={policy}
              onChange={(e) => setPolicy(e.target.value as typeof policy)}
              className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md bg-white"
            >
              <option value="NOTIFY_CRO">Notify Assigned CRO</option>
              <option value="NOTIFY_ADMIN_AND_CRO">Notify Admin & CRO</option>
              <option value="PAUSE_AND_FLAG">Pause Automation & Flag Needs Attention</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Student App APK Download URL</label>
            <input
              type="url"
              required
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#e2e6e1] rounded-md"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => engagementMutation.mutate()}
              className="px-3.5 py-2 text-xs font-medium border border-[#e2e6e1] rounded-md hover:bg-[#f8f9f7] cursor-pointer"
            >
              Run Stage 6 Study-Log Check Now
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-4 py-2 text-sm font-medium bg-[#1b4332] text-white rounded-md hover:bg-[#143325] cursor-pointer"
            >
              {saveMutation.isPending ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        </form>

        <div className="bg-white border border-[#e2e6e1] rounded-lg p-5">
          <h2 className="text-sm font-semibold mb-3">Configuration Audit Log</h2>
          {!data?.auditLogs.length ? (
            <p className="text-xs text-[#5c6660]">No configuration changes recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#e2e6e1] text-xs">
              {data.auditLogs.map((log) => (
                <div key={log.id} className="py-2 flex justify-between">
                  <span className="font-medium">{log.action}</span>
                  <span className="text-[#5c6660]">{log.actorEmail}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
