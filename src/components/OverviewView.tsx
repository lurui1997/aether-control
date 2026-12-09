import {
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Play,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { AetherState } from '@shared/types';
import { ADAPTER_META, formatRelativeTime, formatTokens } from '../lib/api';

interface OverviewViewProps {
  state: AetherState;
  onNavigate: (tab: string) => void;
  onRunTask: (taskId: string) => void;
  onResolveApproval: (id: string, decision: 'approved' | 'rejected') => void;
  onSelectRun: (runId: string) => void;
}

export function OverviewView({
  state,
  onNavigate,
  onRunTask,
  onResolveApproval,
  onSelectRun,
}: OverviewViewProps) {
  const totalSpent = state.agents.reduce((sum, a) => sum + a.spentUsd, 0);
  const budgetPct = Math.min(100, (totalSpent / state.organization.monthlyBudgetUsd) * 100);
  const activeCount = state.agents.filter((a) => a.status === 'active' || a.status === 'running').length;
  const runningTasks = state.tasks.filter((t) => t.status === 'running');
  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending');
  const totalTokens = state.agents.reduce((sum, a) => sum + a.tokensUsed, 0);

  return (
    <div className="space-y-8 animate-reveal">
      {/* Editorial Hero Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 hairline-b">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2.5 text-xs uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-2.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--emerald)]" />
            <span>{state.organization.name} · Autonomous Control Plane</span>
          </div>
          <h1 className="font-display text-4xl md:text-[44px] leading-[1.05] text-[var(--ink-primary)] font-normal">
            Fleet Telemetry &amp; Executive Brief
          </h1>
          <p className="mt-2.5 text-sm text-[var(--ink-secondary)] leading-relaxed">
            {state.organization.mission}
          </p>
        </div>

        {/* High-density architectural telemetry strip (no generic KPI cards!) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-4 shrink-0">
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">Fleet Online</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono-tabular text-2xl font-semibold">{activeCount}</span>
              <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">/ {state.agents.length}</span>
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">Monthly Burn</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono-tabular text-2xl font-semibold">${totalSpent.toFixed(0)}</span>
              <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
                ({budgetPct.toFixed(0)}%)
              </span>
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">Tokens Ledger</div>
            <div className="mt-1 font-mono-tabular text-2xl font-semibold">{formatTokens(totalTokens)}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">Governance</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span
                className="font-mono-tabular text-2xl font-semibold"
                style={{ color: pendingApprovals.length > 0 ? 'var(--amber)' : 'var(--emerald)' }}
              >
                {pendingApprovals.length}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">pending</span>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Two-Column Operational Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
        {/* Left 8 cols: Strategic Goals + Active Missions + Fleet Strip */}
        <div className="xl:col-span-8 space-y-8">
          {/* Governance Gate Banner when pending */}
          {pendingApprovals.length > 0 && (
            <section className="surface rounded-xl p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[var(--amber)]" />
                  <h2 className="text-sm font-semibold tracking-tight">
                    Human-in-the-Loop Governance Queue
                  </h2>
                  <span className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)] font-medium">
                    {pendingApprovals.length} awaiting sign-off
                  </span>
                </div>
                <button
                  onClick={() => onNavigate('governance')}
                  className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1 cursor-pointer"
                >
                  Open Inbox <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {pendingApprovals.slice(0, 2).map((apr) => {
                  const requester = state.agents.find((a) => a.id === apr.requestedByAgentId);
                  return (
                    <div
                      key={apr.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] mb-0.5">
                          <span className="font-mono-tabular uppercase tracking-wider text-[10px] text-[var(--amber)] font-medium">
                            {apr.category.replace('_', ' ')}
                          </span>
                          <span>·</span>
                          <span>Requested by {requester?.name ?? apr.requestedByAgentId}</span>
                          <span>·</span>
                          <span>{formatRelativeTime(apr.createdAt)}</span>
                        </div>
                        <div className="text-sm font-medium text-[var(--ink-primary)] truncate">
                          {apr.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => onResolveApproval(apr.id, 'rejected')}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer transition-colors"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => onResolveApproval(apr.id, 'approved')}
                          className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer transition-opacity"
                        >
                          Approve
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Active Missions & Worktree Execution */}
          <section>
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
                  Active Missions &amp; Worktrees
                </h2>
                <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
                  ({runningTasks.length} running)
                </span>
              </div>
              <button
                onClick={() => onNavigate('kanban')}
                className="text-xs font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Mission Board <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="surface rounded-xl divide-y divide-[var(--border-hairline)]">
              {state.tasks.slice(0, 5).map((task) => {
                const agent = state.agents.find((a) => a.id === task.assigneeId);
                return (
                  <div
                    key={task.id}
                    className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/40 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-tabular font-semibold text-[var(--ink-muted)]">
                          {task.code}
                        </span>
                        <span
                          className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor:
                              task.status === 'running'
                                ? 'var(--emerald-soft)'
                                : task.status === 'review'
                                  ? 'var(--cobalt-soft)'
                                  : task.status === 'done'
                                    ? 'var(--bg-subtle)'
                                    : 'var(--amber-soft)',
                            color:
                              task.status === 'running'
                                ? 'var(--emerald)'
                                : task.status === 'review'
                                  ? 'var(--cobalt)'
                                  : task.status === 'done'
                                    ? 'var(--ink-muted)'
                                    : 'var(--amber)',
                          }}
                        >
                          {task.status}
                        </span>
                        {task.branch && (
                          <span className="hidden md:inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                            <GitBranch className="w-3 h-3" />
                            {task.branch}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-sm font-medium text-[var(--ink-primary)] truncate">
                        {task.title}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {agent && (
                        <div className="text-right hidden sm:block">
                          <div className="text-xs font-medium text-[var(--ink-primary)]">
                            {agent.name}
                          </div>
                          <div className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                            {ADAPTER_META[agent.adapter].label} · ${task.actualCostUsd.toFixed(2)}
                          </div>
                        </div>
                      )}
                      {task.latestRunId && (
                        <button
                          onClick={() => {
                            onSelectRun(task.latestRunId!);
                            onNavigate('traces');
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          Trace
                        </button>
                      )}
                      <button
                        onClick={() => onRunTask(task.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        Run
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Strategic Goals (OKRs) */}
          <section>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
                Strategic Objectives &amp; Alignment
              </h2>
              <button
                onClick={() => onNavigate('topology')}
                className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] inline-flex items-center gap-1 cursor-pointer"
              >
                Inspect Topology <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {state.goals.map((goal) => {
                const owner = state.agents.find((a) => a.id === goal.ownerAgentId);
                return (
                  <div key={goal.id} className="surface rounded-xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] mb-2">
                        <span className="font-mono-tabular">{owner?.callsign ?? 'EXEC'}</span>
                        <span className="font-mono-tabular">Due {goal.targetDate}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--ink-primary)] leading-snug">
                        {goal.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {goal.metric}
                      </p>
                    </div>
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="text-[var(--ink-muted)]">Progress</span>
                        <span className="font-mono-tabular font-semibold">{goal.progress}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${goal.progress}%`,
                            backgroundColor: goal.progress >= 80 ? 'var(--emerald)' : 'var(--accent)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 4 cols: Live Activity Ledger + Fleet Budget Health */}
        <div className="xl:col-span-4 space-y-6">
          {/* Fleet Spend & Circuit Breaker Health */}
          <section className="surface rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
                Agent Budget Utilization
              </h2>
              <button
                onClick={() => onNavigate('agents')}
                className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                Manage
              </button>
            </div>
            <div className="space-y-3.5">
              {state.agents.map((agent) => {
                const pct = Math.min(100, (agent.spentUsd / agent.monthlyBudgetUsd) * 100);
                const isWarn = pct >= state.settings.budgetAlertThresholdPct;
                const isTripped = pct >= 100 || agent.status === 'throttled';
                return (
                  <div key={agent.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: isTripped
                              ? 'var(--crimson)'
                              : agent.status === 'paused'
                                ? 'var(--ink-muted)'
                                : 'var(--emerald)',
                          }}
                        />
                        <span className="font-medium text-[var(--ink-primary)] truncate">
                          {agent.name}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                          {agent.callsign}
                        </span>
                      </div>
                      <span
                        className="font-mono-tabular text-[11px] shrink-0"
                        style={{
                          color: isTripped
                            ? 'var(--crimson)'
                            : isWarn
                              ? 'var(--amber)'
                              : 'var(--ink-secondary)',
                        }}
                      >
                        ${agent.spentUsd.toFixed(0)} / ${agent.monthlyBudgetUsd}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isTripped
                            ? 'var(--crimson)'
                            : isWarn
                              ? 'var(--amber)'
                              : 'var(--ink-primary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Real-Time Event Stream */}
          <section className="surface rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
                  Live Control Ledger
                </h2>
              </div>
              <span className="font-mono-tabular text-[10px] text-[var(--emerald)] uppercase tracking-wider">
                SSE Live
              </span>
            </div>
            <div className="space-y-4 max-h-[380px] overflow-y-auto pr-1">
              {state.activity.slice(0, 12).map((ev) => (
                <div key={ev.id} className="flex gap-3 text-xs">
                  <div className="mt-0.5 shrink-0">
                    {ev.kind === 'approval' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-[var(--amber)]" />
                    ) : ev.kind === 'budget' ? (
                      <Zap className="w-3.5 h-3.5 text-[var(--crimson)]" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--emerald)]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium text-[var(--ink-primary)] truncate">
                        {ev.title}
                      </span>
                      <span className="font-mono-tabular text-[10px] text-[var(--ink-muted)] shrink-0">
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[var(--ink-secondary)] leading-relaxed">{ev.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
