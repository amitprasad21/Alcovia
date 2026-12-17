'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/ToastProvider';
import { ApiError, apiFetch, setAuthToken } from '@/lib/api';

interface StudentMeResponse {
  student: {
    id: string;
    name: string;
    currentStage: string;
    firstLoginAt: string | null;
    grade: string | null;
    schoolName: string | null;
  };
  flow: {
    questions: {
      id: string;
      key: string;
      prompt: string;
      helpText: string | null;
      type: string;
      options: { id: string; label: string; value: string }[];
    }[];
    answers: Record<string, string>;
    isComplete: boolean;
  };
  studyLogs: {
    id: string;
    minutesStudied: number;
    notes: string | null;
    logDate: string;
  }[];
}

export default function StudentPortalPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [minutes, setMinutes] = useState(45);
  const [notes, setNotes] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['student-me'],
    queryFn: () => apiFetch<StudentMeResponse>('/api/student/me'),
    retry: false,
  });

  const answerMutation = useMutation({
    mutationFn: (answers: Record<string, string>) =>
      apiFetch('/api/student/onboarding/answers', {
        method: 'POST',
        body: JSON.stringify({ answers }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['student-me'] });
      showToast('Answer saved');
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to save answer', 'error');
    },
  });

  const studyLogMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/student/study-logs', {
        method: 'POST',
        body: JSON.stringify({ minutesStudied: Number(minutes), notes }),
      }),
    onSuccess: () => {
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['student-me'] });
      showToast('Daily study log saved');
    },
    onError: (err) => {
      showToast(err instanceof Error ? err.message : 'Failed to log study session', 'error');
    },
  });

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      setAuthToken(null);
      router.push('/login');
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9f7] text-sm text-[#5c6660]">
        Loading student portal...
      </div>
    );
  }

  const isAuthError =
    error instanceof ApiError && (error.status === 401 || error.status === 403);

  if (error || !data?.student) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#f8f9f7] p-6">
        <div className="bg-white border border-[#e2e6e1] rounded-lg p-8 max-w-md w-full text-center">
          <h1 className="text-lg font-semibold mb-2">
            {isAuthError || !error ? 'Student Sign-In Required' : 'Unable to Load Student Portal'}
          </h1>
          <p className="text-sm text-[#5c6660] mb-5">
            {isAuthError || !error
              ? 'Sign in with your student credentials to complete your first login and adaptive onboarding.'
              : error instanceof Error
                ? error.message
                : 'A network error occurred.'}
          </p>
          {isAuthError || !error ? (
            <Link
              href="/login"
              className="inline-block px-4 py-2 bg-[#1b4332] text-white text-sm font-medium rounded-md"
            >
              Go to Login
            </Link>
          ) : (
            <button
              onClick={() => refetch()}
              className="inline-block px-4 py-2 bg-[#1b4332] text-white text-sm font-medium rounded-md"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const { student, flow, studyLogs } = data;

  return (
    <div className="min-h-screen bg-[#f8f9f7]">
      <header className="bg-white border-b border-[#e2e6e1] px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#1b4332] text-white flex items-center justify-center font-bold text-sm">
            A
          </div>
          <div>
            <div className="text-sm font-semibold text-[#1a1f1c]">Welcome, {student.name}</div>
            <div className="text-xs text-[#5c6660]">
              Stage: <span className="font-medium text-[#1b4332]">{student.currentStage}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => logoutMutation.mutate()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e2e6e1] rounded-md hover:bg-[#f8f9f7] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </header>

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        {/* Adaptive Onboarding Section */}
        <section className="bg-white border border-[#e2e6e1] rounded-lg p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#1a1f1c]">
                Adaptive Onboarding Questions
              </h2>
              <p className="text-xs text-[#5c6660]">
                Questions adapt deterministically to your answers (e.g. exam prep is skipped if you select No).
              </p>
            </div>
            {flow.isComplete && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#d8f3dc] text-[#1b4332] text-xs font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Completed
              </span>
            )}
          </div>

          <div className="space-y-4">
            {flow.questions.map((q) => {
              const selected = flow.answers[q.key];
              return (
                <div key={q.id} className="p-4 rounded-md border border-[#e2e6e1] bg-[#f8f9f7]/50">
                  <div className="text-sm font-medium text-[#1a1f1c] mb-1">{q.prompt}</div>
                  {q.helpText && <div className="text-xs text-[#5c6660] mb-3">{q.helpText}</div>}
                  {q.options.length > 0 ? (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {q.options.map((opt) => (
                        <button
                          key={opt.id}
                          onClick={() => answerMutation.mutate({ [q.key]: opt.value })}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            selected === opt.value
                              ? 'bg-[#1b4332] text-white border-[#1b4332]'
                              : 'bg-white text-[#1a1f1c] border-[#e2e6e1] hover:bg-[#f8f9f7]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input
                      defaultValue={selected ?? ''}
                      onBlur={(e) => {
                        if (e.target.value.trim()) {
                          answerMutation.mutate({ [q.key]: e.target.value.trim() });
                        }
                      }}
                      placeholder="Type your answer and click outside to save..."
                      className="mt-2 w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md bg-white"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Daily Study Log Section (Stage 6) */}
        <section className="bg-white border border-[#e2e6e1] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#1b4332]" />
            <h2 className="text-base font-semibold text-[#1a1f1c]">Deep-Work &amp; Daily Study Log</h2>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              studyLogMutation.mutate();
            }}
            className="flex flex-wrap gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-medium mb-1">Minutes Studied</label>
              <input
                type="number"
                min={5}
                max={720}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="w-32 px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>
            <div className="flex-1 min-w-48">
              <label className="block text-xs font-medium mb-1">Topics Covered</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Algebra practice + physics notes"
                className="w-full px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={studyLogMutation.isPending}
              className="px-4 py-1.5 text-sm font-medium bg-[#1b4332] text-white rounded-md hover:bg-[#143325] cursor-pointer"
            >
              Log Study
            </button>
          </form>

          {studyLogs.length > 0 && (
            <div className="divide-y divide-[#e2e6e1] text-xs pt-2">
              {studyLogs.map((l) => (
                <div key={l.id} className="py-2 flex justify-between">
                  <span className="font-medium">{l.minutesStudied} minutes</span>
                  <span className="text-[#5c6660]">{l.notes || '—'}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
