'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitBranch, Plus } from 'lucide-react';
import { useState } from 'react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface QuestionRow {
  id: string;
  key: string;
  version: number;
  prompt: string;
  helpText: string | null;
  type: 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TEXT' | 'BOOLEAN';
  orderIndex: number;
  isEnabled: boolean;
  options: { id: string; label: string; value: string }[];
  branchingRules: {
    id: string;
    dependsOnQuestionKey: string;
    operator: string;
    expectedValue: string;
  }[];
}

export default function QuestionBuilderPage() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrompt, setEditPrompt] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [newDependsOn, setNewDependsOn] = useState('');
  const [newExpected, setNewExpected] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-questions'],
    queryFn: () => apiFetch<{ questions: QuestionRow[] }>('/api/admin/questions'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiFetch(`/api/admin/questions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setEditingId(null);
      queryClient.invalidateQueries();
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/questions', {
        method: 'POST',
        body: JSON.stringify({
          key: newKey,
          prompt: newPrompt,
          type: 'TEXT',
          orderIndex: (data?.questions.length ?? 0) + 1,
          isEnabled: true,
          branchingRules:
            newDependsOn && newExpected
              ? [
                  {
                    dependsOnQuestionKey: newDependsOn,
                    operator: 'EQUALS',
                    expectedValue: newExpected,
                  },
                ]
              : [],
        }),
      }),
    onSuccess: () => {
      setShowNew(false);
      setNewKey('');
      setNewPrompt('');
      setNewDependsOn('');
      setNewExpected('');
      queryClient.invalidateQueries();
    },
  });

  return (
    <AdminShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-[#1a1f1c]">Adaptive Question Builder</h1>
            <p className="text-sm text-[#5c6660]">
              Deterministic rule-based branching tree. Edits take effect immediately without redeployment.
            </p>
          </div>
          <button
            onClick={() => setShowNew(!showNew)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-md bg-[#1b4332] text-white hover:bg-[#143325] cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Question
          </button>
        </div>

        {showNew && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
            className="bg-white border border-[#e2e6e1] rounded-lg p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold">New Onboarding Question</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="Unique key (e.g. startup_idea)"
                className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
              <input
                required
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Question prompt"
                className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
              <input
                value={newDependsOn}
                onChange={(e) => setNewDependsOn(e.target.value)}
                placeholder="Branching: depends on key (optional)"
                className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
              <input
                value={newExpected}
                onChange={(e) => setNewExpected(e.target.value)}
                placeholder="Expected value (e.g. YES)"
                className="px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-3 py-1.5 text-xs border border-[#e2e6e1] rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs bg-[#1b4332] text-white rounded-md cursor-pointer"
              >
                Save Question
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {isLoading ? (
            <div className="p-8 bg-white border border-[#e2e6e1] rounded-lg text-sm text-[#5c6660]">
              Loading questions...
            </div>
          ) : (
            data?.questions.map((q) => (
              <div key={q.id} className="bg-white border border-[#e2e6e1] rounded-lg p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono px-2 py-0.5 bg-[#f8f9f7] border border-[#e2e6e1] rounded">
                        #{q.orderIndex} {q.key} (v{q.version})
                      </span>
                      <span className="text-[#5c6660]">{q.type}</span>
                      {!q.isEnabled && (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded">
                          Disabled
                        </span>
                      )}
                    </div>

                    {editingId === q.id ? (
                      <div className="flex gap-2 mt-2">
                        <input
                          value={editPrompt}
                          onChange={(e) => setEditPrompt(e.target.value)}
                          className="flex-1 px-3 py-1.5 text-sm border border-[#e2e6e1] rounded-md"
                        />
                        <button
                          onClick={() =>
                            updateMutation.mutate({ id: q.id, payload: { prompt: editPrompt } })
                          }
                          className="px-3 py-1.5 text-xs bg-[#1b4332] text-white rounded-md cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs border border-[#e2e6e1] rounded-md cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="text-sm font-medium text-[#1a1f1c] mt-1">{q.prompt}</div>
                    )}

                    {q.options.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {q.options.map((opt) => (
                          <span
                            key={opt.id}
                            className="text-xs px-2 py-0.5 rounded bg-[#f8f9f7] border border-[#e2e6e1] text-[#5c6660]"
                          >
                            {opt.label} ({opt.value})
                          </span>
                        ))}
                      </div>
                    )}

                    {q.branchingRules.length > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-[#1b4332] pt-1">
                        <GitBranch className="w-3.5 h-3.5" />
                        {q.branchingRules.map((r) => (
                          <span key={r.id}>
                            Show only if <code className="font-mono">{r.dependsOnQuestionKey}</code>{' '}
                            {r.operator} <code className="font-mono">{r.expectedValue}</code>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingId(q.id);
                        setEditPrompt(q.prompt);
                      }}
                      className="px-2.5 py-1 text-xs border border-[#e2e6e1] rounded hover:bg-[#f8f9f7] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() =>
                        updateMutation.mutate({ id: q.id, payload: { isEnabled: !q.isEnabled } })
                      }
                      className="px-2.5 py-1 text-xs border border-[#e2e6e1] rounded hover:bg-[#f8f9f7] cursor-pointer"
                    >
                      {q.isEnabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}
