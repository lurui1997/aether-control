import { useEffect, useState } from 'react';
import { Activity, ArrowRight, Play, Search } from 'lucide-react';
import type { AetherState } from '@shared/types';

interface CommandPaletteProps {
  open: boolean;
  state: AetherState;
  onClose: () => void;
  onNavigate: (tab: string) => void;
  onWakeAgent: (id: string) => void;
  onRunTask: (id: string) => void;
}

export function CommandPalette({
  open,
  state,
  onClose,
  onNavigate,
  onWakeAgent,
  onRunTask,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const q = query.toLowerCase().trim();
  const views = [
    { id: 'overview', label: 'Command Center — Fleet Telemetry' },
    { id: 'topology', label: 'Agent Topology Canvas — Live Mesh' },
    { id: 'kanban', label: 'Mission Board — Parallel Worktree Kanban' },
    { id: 'agents', label: 'Organization & Agent Fleet' },
    { id: 'traces', label: 'Execution Traces & Time-Travel Replay' },
    { id: 'governance', label: 'Governance & Human Approvals' },
    { id: 'settings', label: 'Control Plane Settings & Adapters' },
  ].filter((v) => !q || v.label.toLowerCase().includes(q));

  const agents = state.agents
    .filter(
      (a) =>
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.callsign.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q)
    )
    .slice(0, 4);

  const tasks = state.tasks
    .filter(
      (t) =>
        t.status !== 'done' &&
        (!q || t.title.toLowerCase().includes(q) || t.code.toLowerCase().includes(q))
    )
    .slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] px-4 bg-black/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl surface-elevated rounded-2xl shadow-2xl overflow-hidden animate-reveal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 hairline-b">
          <Search className="w-4 h-4 text-[var(--ink-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, wake agent, or dispatch mission…"
            className="flex-1 bg-transparent text-sm text-[var(--ink-primary)] focus:outline-none"
          />
          <kbd className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[380px] overflow-y-auto p-2 space-y-3">
          {views.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Navigate
              </div>
              {views.map((v) => (
                <button
                  key={v.id}
                  onClick={() => {
                    onNavigate(v.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span>{v.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                </button>
              ))}
            </div>
          )}

          {agents.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Wake Agent Heartbeat
              </div>
              {agents.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    onWakeAgent(a.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-[var(--emerald)]" />
                    <span className="font-medium">{a.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                      {a.callsign}
                    </span>
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">Send Ping</span>
                </button>
              ))}
            </div>
          )}

          {tasks.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                Dispatch Mission Run
              </div>
              {tasks.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    onRunTask(t.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Play className="w-3 h-3 text-[var(--accent)] fill-current shrink-0" />
                    <span className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                      {t.code}
                    </span>
                    <span className="truncate">{t.title}</span>
                  </span>
                  <span className="text-[11px] text-[var(--accent)] shrink-0 ml-2">Run</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
