import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  GitFork,
  Layers,
  Terminal,
} from 'lucide-react';
import type { AetherState, RunTrace, TraceSpan } from '@shared/types';
import { formatRelativeTime, formatTokens } from '../lib/api';

interface TracesViewProps {
  state: AetherState;
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  onForkRun: (runId: string, spanId: string, overrideInput?: string) => Promise<void>;
}

const SPAN_COLORS: Record<TraceSpan['kind'], string> = {
  orchestrator: 'var(--ink-primary)',
  llm: 'var(--accent)',
  tool: 'var(--cobalt)',
  handoff: 'var(--amber)',
  checkpoint: 'var(--emerald)',
  guardrail: '#6D48A8',
};

export function TracesView({
  state,
  selectedRunId,
  onSelectRun,
  onForkRun,
}: TracesViewProps) {
  const activeRun: RunTrace | null =
    state.runs.find((r) => r.id === selectedRunId) ?? state.runs[0] ?? null;

  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  const [overrideInput, setOverrideInput] = useState('');
  const [forking, setForking] = useState(false);

  const selectedSpan =
    activeRun?.spans.find((s) => s.id === selectedSpanId) ??
    activeRun?.spans[0] ??
    null;

  const maxDuration = Math.max(
    1,
    activeRun?.totalDurationMs ?? 0,
    ...(activeRun?.spans.map((s) => s.startOffsetMs + s.durationMs) ?? [1])
  );

  const handleFork = async () => {
    if (!activeRun || !selectedSpan) return;
    setForking(true);
    try {
      await onForkRun(
        activeRun.id,
        selectedSpan.id,
        overrideInput.trim() || undefined
      );
      setOverrideInput('');
    } finally {
      setForking(false);
    }
  };

  return (
    <div className="space-y-6 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
            OpenTelemetry Span Waterfall · LangGraph Time-Travel &amp; Codewhale Receipts
          </div>
          <h1 className="font-display text-4xl leading-none font-normal">
            Execution Traces &amp; Replay
          </h1>
        </div>
        <div className="font-mono-tabular text-xs text-[var(--ink-muted)]">
          {state.runs.length} recorded sessions
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Run Selector List (3 cols) */}
        <div className="xl:col-span-3 space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
          {state.runs.map((run) => {
            const isSelected = activeRun?.id === run.id;
            return (
              <button
                key={run.id}
                onClick={() => {
                  onSelectRun(run.id);
                  setSelectedSpanId(null);
                }}
                className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  isSelected
                    ? 'surface-elevated border-[var(--accent)]'
                    : 'surface hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-mono-tabular mb-1">
                  <span className="font-semibold text-[var(--ink-primary)]">{run.taskCode}</span>
                  <span
                    className="uppercase text-[10px] font-semibold"
                    style={{
                      color:
                        run.status === 'running'
                          ? 'var(--accent)'
                          : run.status === 'awaiting_approval'
                            ? 'var(--amber)'
                            : 'var(--emerald)',
                    }}
                  >
                    {run.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-xs font-medium text-[var(--ink-primary)] line-clamp-2">
                  {run.taskTitle}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] font-mono-tabular text-[var(--ink-muted)]">
                  <span>{run.spans.length} spans · ${run.totalCostUsd.toFixed(3)}</span>
                  <span>{formatRelativeTime(run.startedAt)}</span>
                </div>
                {run.forkedFromRunId && (
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono-tabular text-[var(--cobalt)]">
                    <GitFork className="w-3 h-3" /> forked from {run.forkedFromRunId.slice(-6)}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Waterfall & Live Log Console (9 cols) */}
        {activeRun && (
          <div className="xl:col-span-9 space-y-5">
            {/* Run Header & Session Receipt */}
            <div className="surface rounded-2xl p-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 hairline-b">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono-tabular text-[var(--ink-muted)]">
                    <span>{activeRun.id}</span>
                    <span>·</span>
                    <span>{activeRun.taskCode}</span>
                    {activeRun.forkedFromRunId && (
                      <>
                        <span>·</span>
                        <span className="text-[var(--cobalt)]">
                          Time-Travel Fork ({activeRun.forkedFromSpanId})
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                    {activeRun.taskTitle}
                  </h2>
                </div>
                <div className="flex items-center gap-5 font-mono-tabular text-xs shrink-0">
                  <div>
                    <div className="text-[10px] uppercase text-[var(--ink-muted)]">Duration</div>
                    <div className="font-semibold">
                      {(activeRun.totalDurationMs / 1000).toFixed(2)}s
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[var(--ink-muted)]">Tokens</div>
                    <div className="font-semibold">{formatTokens(activeRun.totalTokens)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[var(--ink-muted)]">Cost</div>
                    <div className="font-semibold">${activeRun.totalCostUsd.toFixed(3)}</div>
                  </div>
                </div>
              </div>

              {/* Cryptographic Session Receipt Strip */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[var(--ink-secondary)] bg-[var(--bg-subtle)]/60 rounded-lg px-3 py-2">
                <span className="inline-flex items-center gap-1.5">
                  <Fingerprint className="w-3.5 h-3.5 text-[var(--emerald)]" />
                  <span>Session Receipt:</span>
                  <strong className="text-[var(--ink-primary)]">{activeRun.receiptHash}</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-[var(--emerald)]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verifiable Ledger
                </span>
              </div>

              {/* Span Waterfall Timeline */}
              <div className="mt-5 space-y-2">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--ink-muted)] px-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" /> Span Waterfall
                  </span>
                  <span className="font-mono-tabular">0ms — {maxDuration}ms</span>
                </div>

                {activeRun.spans.map((span) => {
                  const leftPct = Math.min(92, (span.startOffsetMs / maxDuration) * 100);
                  const widthPct = Math.max(4, (span.durationMs / maxDuration) * 100);
                  const agent = state.agents.find((a) => a.id === span.agentId);
                  const isSelected = selectedSpan?.id === span.id;

                  return (
                    <button
                      key={span.id}
                      onClick={() => setSelectedSpanId(span.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer grid grid-cols-12 items-center gap-3 ${
                        isSelected
                          ? 'bg-[var(--bg-subtle)]/80 border-[var(--accent)]'
                          : 'border-transparent hover:bg-[var(--bg-subtle)]/40'
                      }`}
                    >
                      <div className="col-span-5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: SPAN_COLORS[span.kind] }}
                          />
                          <span className="font-mono-tabular text-xs font-medium text-[var(--ink-primary)] truncate">
                            {span.name}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[var(--ink-muted)] pl-4">
                          {agent?.callsign ?? span.agentId} · {span.kind} · ${span.costUsd.toFixed(3)}
                        </div>
                      </div>

                      <div className="col-span-5">
                        <div className="relative h-5 rounded bg-[var(--bg-canvas)] overflow-hidden">
                          <div
                            className="absolute top-1 bottom-1 rounded"
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.min(100 - leftPct, widthPct)}%`,
                              backgroundColor: SPAN_COLORS[span.kind],
                              opacity: span.status === 'interrupted' ? 0.55 : 0.88,
                            }}
                          />
                        </div>
                      </div>

                      <div className="col-span-2 text-right font-mono-tabular text-xs text-[var(--ink-secondary)]">
                        {span.durationMs}ms
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Grid: Span Inspector + Time-Travel Fork | Live Execution Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Span Inspector & Time-Travel Fork */}
              {selectedSpan && (
                <div className="lg:col-span-7 surface rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
                        Span Inspector &amp; Checkpoint
                      </div>
                      <h3 className="font-mono-tabular text-sm font-semibold text-[var(--ink-primary)] mt-0.5">
                        {selectedSpan.name}
                      </h3>
                    </div>
                    <span className="font-mono-tabular text-xs text-[var(--ink-muted)] inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> +{selectedSpan.startOffsetMs}ms
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-[var(--bg-subtle)]/60 rounded-lg p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                        Input Payload
                      </div>
                      <p className="text-[var(--ink-primary)] leading-relaxed">
                        {selectedSpan.inputSummary}
                      </p>
                    </div>
                    <div className="bg-[var(--bg-subtle)]/60 rounded-lg p-3">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                        Output Summary
                      </div>
                      <p className="text-[var(--ink-primary)] leading-relaxed">
                        {selectedSpan.outputSummary}
                      </p>
                    </div>
                  </div>

                  {selectedSpan.checkpointState && (
                    <pre className="font-mono-tabular text-[11px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-lg p-3 overflow-x-auto text-[var(--ink-secondary)]">
                      {JSON.stringify(selectedSpan.checkpointState, null, 2)}
                    </pre>
                  )}

                  {/* Time-Travel Fork Controls */}
                  <div className="pt-3 hairline-t space-y-2.5">
                    <div className="text-[11px] uppercase tracking-wider text-[var(--cobalt)] font-semibold flex items-center gap-1.5">
                      <GitFork className="w-3.5 h-3.5" /> Time-Travel Fork from this Checkpoint
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={overrideInput}
                        onChange={(e) => setOverrideInput(e.target.value)}
                        placeholder="Optional state / prompt override for forked replay..."
                        className="flex-1 px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs focus:outline-none focus:border-[var(--cobalt)]"
                      />
                      <button
                        onClick={handleFork}
                        disabled={forking}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-[var(--cobalt)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {forking ? 'Forking…' : 'Fork & Replay'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Live Streaming Run Logs */}
              <div className="lg:col-span-5 surface rounded-2xl p-5 flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" /> Execution Console
                  </span>
                  <span className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                    {activeRun.logs.length} lines
                  </span>
                </div>
                <div className="flex-1 space-y-2 font-mono-tabular text-[11px] max-h-[300px] overflow-y-auto">
                  {activeRun.logs.map((line) => {
                    const agent = state.agents.find((a) => a.id === line.agentId);
                    return (
                      <div
                        key={line.id}
                        className="p-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
                      >
                        <div className="flex items-center justify-between text-[10px] text-[var(--ink-muted)] mb-0.5">
                          <span className="font-semibold text-[var(--ink-secondary)]">
                            {agent?.callsign ?? line.agentId} · {line.level.toUpperCase()}
                          </span>
                          <span>{formatRelativeTime(line.timestamp)}</span>
                        </div>
                        <div className="text-[var(--ink-primary)] leading-relaxed">
                          {line.message}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
