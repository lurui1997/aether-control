import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import type { AetherState } from '@shared/types';
import { formatRelativeTime } from '../lib/api';

interface GovernanceViewProps {
  state: AetherState;
  onResolveApproval: (id: string, decision: 'approved' | 'rejected') => void;
}

export function GovernanceView({ state, onResolveApproval }: GovernanceViewProps) {
  const pending = state.approvals.filter((a) => a.status === 'pending');
  const resolved = state.approvals.filter((a) => a.status !== 'pending');

  return (
    <div className="space-y-8 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
            Human-in-the-Loop Policy Gates · Audit Ledger
          </div>
          <h1 className="font-display text-4xl leading-none font-normal">
            Governance &amp; Approvals
          </h1>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--amber)] font-semibold">{pending.length} pending</span>
          <span className="text-[var(--ink-muted)]">{resolved.length} resolved</span>
        </div>
      </div>

      {/* Pending Approvals */}
      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
          Awaiting Operator Decision
        </h2>
        {pending.length === 0 ? (
          <div className="surface rounded-2xl p-8 text-center">
            <CheckCircle2 className="w-6 h-6 text-[var(--emerald)] mx-auto mb-2" />
            <div className="text-sm font-medium text-[var(--ink-primary)]">
              Governance inbox is clear
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">
              All pending production deploys, budget overrides, and agent hires have been resolved.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pending.map((apr) => {
              const requester = state.agents.find((a) => a.id === apr.requestedByAgentId);
              return (
                <article
                  key={apr.id}
                  className="surface rounded-2xl p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-6"
                >
                  <div className="space-y-2.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 font-mono-tabular uppercase text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--amber-soft)] text-[var(--amber)]">
                        <ShieldAlert className="w-3 h-3" />
                        {apr.category.replace('_', ' ')}
                      </span>
                      <span className="text-[var(--ink-muted)]">
                        Requested by <strong className="text-[var(--ink-primary)]">{requester?.name ?? apr.requestedByAgentId}</strong>
                      </span>
                      <span className="text-[var(--ink-muted)]">·</span>
                      <span className="font-mono-tabular text-[var(--ink-muted)]">
                        {formatRelativeTime(apr.createdAt)}
                      </span>
                      {apr.estimatedImpactUsd ? (
                        <span className="font-mono-tabular text-[11px] text-[var(--accent)] font-semibold">
                          +${apr.estimatedImpactUsd}/mo impact
                        </span>
                      ) : null}
                    </div>

                    <h3 className="text-base font-semibold text-[var(--ink-primary)]">
                      {apr.title}
                    </h3>
                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-3xl">
                      {apr.rationale}
                    </p>

                    <pre className="font-mono-tabular text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-lg p-3 overflow-x-auto text-[var(--ink-secondary)]">
                      {JSON.stringify(apr.payload, null, 2)}
                    </pre>
                  </div>

                  <div className="flex lg:flex-col gap-2 shrink-0 lg:w-36">
                    <button
                      onClick={() => onResolveApproval(apr.id, 'approved')}
                      className="flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => onResolveApproval(apr.id, 'rejected')}
                      className="flex-1 py-2.5 px-4 rounded-lg text-xs font-semibold border border-[var(--border-strong)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Resolved Audit Trail */}
      {resolved.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[var(--ink-muted)]">
            Resolved Audit Trail
          </h2>
          <div className="surface rounded-2xl divide-y divide-[var(--border-hairline)]">
            {resolved.map((apr) => (
              <div
                key={apr.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  {apr.status === 'approved' ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--emerald)] shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[var(--crimson)] shrink-0" />
                  )}
                  <div>
                    <div className="font-medium text-[var(--ink-primary)]">{apr.title}</div>
                    <div className="text-[var(--ink-muted)] mt-0.5">
                      {apr.resolvedBy} · {apr.resolutionNote}
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular text-[var(--ink-muted)]">
                  {apr.resolvedAt ? formatRelativeTime(apr.resolvedAt) : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
