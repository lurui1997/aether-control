import { useState } from 'react';
import {
  ArrowRight,
  GitBranch,
  Play,
  Plus,
  Terminal,
  X,
} from 'lucide-react';
import type { AetherState, Task, TaskPriority, TaskStatus } from '@shared/types';
import { formatTokens } from '../lib/api';

interface KanbanViewProps {
  state: AetherState;
  initialAssigneeId?: string;
  onCreateTask: (payload: {
    title: string;
    description: string;
    priority: TaskPriority;
    assigneeId: string;
    tags: string[];
  }) => Promise<void>;
  onMoveTask: (taskId: string, status: TaskStatus) => void;
  onRunTask: (taskId: string) => void;
  onOpenTrace: (runId: string) => void;
}

const COLUMNS: Array<{ status: TaskStatus; label: string; accent: string }> = [
  { status: 'backlog', label: 'Backlog', accent: 'var(--ink-muted)' },
  { status: 'queued', label: 'Queued', accent: 'var(--amber)' },
  { status: 'running', label: 'Running', accent: 'var(--emerald)' },
  { status: 'review', label: 'Review', accent: 'var(--cobalt)' },
  { status: 'done', label: 'Done', accent: 'var(--ink-primary)' },
];

const NEXT_STATUS: Record<TaskStatus, TaskStatus | null> = {
  backlog: 'queued',
  queued: 'running',
  running: 'review',
  review: 'done',
  done: null,
};

export function KanbanView({
  state,
  initialAssigneeId,
  onCreateTask,
  onMoveTask,
  onRunTask,
  onOpenTrace,
}: KanbanViewProps) {
  const [composerOpen, setComposerOpen] = useState(Boolean(initialAssigneeId));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [assigneeId, setAssigneeId] = useState(
    initialAssigneeId || state.agents[0]?.id || ''
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assigneeId) return;
    setSubmitting(true);
    try {
      await onCreateTask({
        title: title.trim(),
        description: description.trim() || 'Autonomous mission dispatched from Kanban control plane.',
        priority,
        assigneeId,
        tags: ['worktree', 'autonomous'],
      });
      setTitle('');
      setDescription('');
      setComposerOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
            Parallel Worktree Execution · Vibe Kanban Pattern
          </div>
          <h1 className="font-display text-4xl leading-none font-normal">
            Mission Board
          </h1>
        </div>
        <button
          onClick={() => setComposerOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer self-start sm:self-auto"
        >
          {composerOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {composerOpen ? 'Close Composer' : 'Dispatch New Mission'}
        </button>
      </div>

      {/* Inline Mission Composer (No lazy modal!) */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="surface rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 animate-reveal"
        >
          <div className="md:col-span-6 space-y-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Mission Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Implement zero-downtime Redis stream consumer with retry jitter"
                required
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Specification &amp; Acceptance Criteria
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Scope, tests to pass, and guardrails..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="md:col-span-4 space-y-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Assign Agent
              </label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-[var(--accent)]"
              >
                {state.agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.callsign}) — {a.adapter}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Priority
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((p) => (
                  <button
                    type="button"
                    key={p}
                    onClick={() => setPriority(p)}
                    className={`py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer border ${
                      priority === p
                        ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                        : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-2 flex flex-col justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Creating…' : 'Create & Queue'}
            </button>
          </div>
        </form>
      )}

      {/* 5-Column Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 items-start">
        {COLUMNS.map((col) => {
          const items = state.tasks.filter((t) => t.status === col.status);
          return (
            <div key={col.status} className="space-y-3">
              <div className="flex items-center justify-between px-1 pb-2 hairline-b">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: col.accent }}
                  />
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
                    {col.label}
                  </span>
                </div>
                <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
                  {items.length}
                </span>
              </div>

              <div className="space-y-3">
                {items.map((task: Task) => {
                  const agent = state.agents.find((a) => a.id === task.assigneeId);
                  const nextStatus = NEXT_STATUS[task.status];
                  return (
                    <article
                      key={task.id}
                      className="surface rounded-xl p-3.5 space-y-2.5 hover:border-[var(--border-strong)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-tabular font-semibold text-[var(--ink-muted)]">
                          {task.code}
                        </span>
                        <span
                          className="font-mono-tabular uppercase text-[10px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              task.priority === 'urgent'
                                ? 'var(--crimson-soft)'
                                : task.priority === 'high'
                                  ? 'var(--amber-soft)'
                                  : 'var(--bg-subtle)',
                            color:
                              task.priority === 'urgent'
                                ? 'var(--crimson)'
                                : task.priority === 'high'
                                  ? 'var(--amber)'
                                  : 'var(--ink-muted)',
                          }}
                        >
                          {task.priority}
                        </span>
                      </div>

                      <h3 className="text-[13px] font-semibold text-[var(--ink-primary)] leading-snug">
                        {task.title}
                      </h3>

                      {task.branch && (
                        <div className="inline-flex items-center gap-1 max-w-full font-mono-tabular text-[10px] px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)] truncate">
                          <GitBranch className="w-3 h-3 shrink-0" />
                          <span className="truncate">{task.branch}</span>
                        </div>
                      )}

                      <div className="pt-2 hairline-t flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                        <span className="truncate font-medium text-[var(--ink-secondary)]">
                          {agent?.callsign ?? 'UNASSIGNED'}
                        </span>
                        <span className="font-mono-tabular">
                          {task.tokensUsed > 0 ? formatTokens(task.tokensUsed) : `~$${task.estimatedCostUsd}`}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        {task.status !== 'done' && (
                          <button
                            onClick={() => onRunTask(task.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            Run
                          </button>
                        )}
                        {task.latestRunId && (
                          <button
                            onClick={() => onOpenTrace(task.latestRunId!)}
                            title="Inspect OpenTelemetry Trace"
                            className="p-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <Terminal className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {nextStatus && (
                          <button
                            onClick={() => onMoveTask(task.id, nextStatus)}
                            title={`Move to ${nextStatus}`}
                            className="p-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
                {items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-4 text-center text-xs text-[var(--ink-muted)]">
                    No missions in {col.label.toLowerCase()}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
