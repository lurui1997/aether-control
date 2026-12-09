import { useState } from 'react';
import {
  Activity,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AdapterKind, AetherState, Agent } from '@shared/types';
import { ADAPTER_META, formatRelativeTime, formatTokens } from '../lib/api';

interface AgentsViewProps {
  state: AetherState;
  onCreateAgent: (payload: {
    name: string;
    callsign: string;
    role: string;
    department: Agent['department'];
    managerId: string | null;
    adapter: AdapterKind;
    model: string;
    monthlyBudgetUsd: number;
    systemPrompt: string;
    webhookUrl?: string;
  }) => Promise<void>;
  onWakeAgent: (id: string) => void;
  onTogglePause: (agent: Agent) => void;
  onUpdateBudget: (agentId: string, monthlyBudgetUsd: number) => void;
}

const ADAPTERS: AdapterKind[] = [
  'claude-code',
  'codex',
  'gemini-cli',
  'openclaw',
  'openai-api',
  'anthropic-api',
  'mcp-server',
  'http-webhook',
];

export function AgentsView({
  state,
  onCreateAgent,
  onWakeAgent,
  onTogglePause,
  onUpdateBudget,
}: AgentsViewProps) {
  const [hireOpen, setHireOpen] = useState(false);
  const [name, setName] = useState('');
  const [callsign, setCallsign] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState<Agent['department']>('Engineering');
  const [managerId, setManagerId] = useState<string>(state.agents[0]?.id ?? '');
  const [adapter, setAdapter] = useState<AdapterKind>('claude-code');
  const [model, setModel] = useState('claude-4.5-sonnet');
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(150);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleHire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !role.trim()) return;
    setSubmitting(true);
    try {
      await onCreateAgent({
        name: name.trim(),
        callsign: callsign.trim() || `AGT-0${state.agents.length + 1}`,
        role: role.trim(),
        department,
        managerId: managerId || null,
        adapter,
        model: model.trim() || 'claude-4.5-sonnet',
        monthlyBudgetUsd,
        systemPrompt:
          systemPrompt.trim() ||
          `Operate autonomously as ${role.trim()} under budget guardrails and emit verified session receipts.`,
      });
      setName('');
      setCallsign('');
      setRole('');
      setSystemPrompt('');
      setHireOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
            Adapter-Agnostic Roster · Paperclip Org Pattern
          </div>
          <h1 className="font-display text-4xl leading-none font-normal">
            Organization &amp; Agent Fleet
          </h1>
        </div>
        <button
          onClick={() => setHireOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer self-start sm:self-auto"
        >
          {hireOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {hireOpen ? 'Close Form' : 'Hire Agent'}
        </button>
      </div>

      {/* Inline Hire Form */}
      {hireOpen && (
        <form
          onSubmit={handleHire}
          className="surface rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4 animate-reveal"
        >
          <div className="md:col-span-4 space-y-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Agent Name
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Mira Solis"
                required
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Callsign
                </label>
                <input
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="SEC-07"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Monthly Cap ($)
                </label>
                <input
                  type="number"
                  min={20}
                  max={5000}
                  value={monthlyBudgetUsd}
                  onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          <div className="md:col-span-4 space-y-3">
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                Role Title
              </label>
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g., Security & Compliance Auditor"
                required
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Adapter
                </label>
                <select
                  value={adapter}
                  onChange={(e) => setAdapter(e.target.value as AdapterKind)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs focus:outline-none focus:border-[var(--accent)]"
                >
                  {ADAPTERS.map((ad) => (
                    <option key={ad} value={ad}>
                      {ADAPTER_META[ad].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Model
                </label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          </div>

          <div className="md:col-span-4 space-y-3 flex flex-col justify-between">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Department
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value as Agent['department'])}
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs"
                >
                  {['Executive', 'Architecture', 'Engineering', 'Research', 'Quality', 'Operations'].map(
                    (d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[var(--ink-muted)] mb-1">
                  Reports To
                </label>
                <select
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs"
                >
                  <option value="">None (Top Level)</option>
                  {state.agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.callsign})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Provisioning…' : 'Provision & Bind Heartbeat'}
            </button>
          </div>
        </form>
      )}

      {/* High-density Architectural Table */}
      <div className="surface rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="hairline-b text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] bg-[var(--bg-subtle)]/40">
                <th className="py-3 px-4 font-semibold">Agent / Role</th>
                <th className="py-3 px-4 font-semibold">Adapter &amp; Model</th>
                <th className="py-3 px-4 font-semibold">Status &amp; Heartbeat</th>
                <th className="py-3 px-4 font-semibold">Monthly Budget</th>
                <th className="py-3 px-4 font-semibold">Throughput</th>
                <th className="py-3 px-4 font-semibold text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
              {state.agents.map((agent) => {
                const adapterInfo = ADAPTER_META[agent.adapter];
                const utilPct = Math.min(100, (agent.spentUsd / agent.monthlyBudgetUsd) * 100);
                const manager = state.agents.find((m) => m.id === agent.managerId);

                return (
                  <tr
                    key={agent.id}
                    className="hover:bg-[var(--bg-subtle)]/35 transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                          {agent.callsign}
                        </span>
                        <div>
                          <div className="font-semibold text-[var(--ink-primary)]">{agent.name}</div>
                          <div className="text-xs text-[var(--ink-secondary)]">
                            {agent.role}
                            {manager ? ` · reports to ${manager.callsign}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: adapterInfo.color }}
                        />
                        {adapterInfo.label}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {agent.model}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium capitalize">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              agent.status === 'throttled'
                                ? 'var(--crimson)'
                                : agent.status === 'paused'
                                  ? 'var(--ink-muted)'
                                  : agent.status === 'running'
                                    ? 'var(--accent)'
                                    : 'var(--emerald)',
                          }}
                        />
                        {agent.status}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)] mt-0.5">
                        ping {formatRelativeTime(agent.lastHeartbeatAt)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 min-w-[180px]">
                      <div className="flex items-center justify-between text-xs font-mono-tabular mb-1">
                        <span>${agent.spentUsd.toFixed(2)}</span>
                        <button
                          onClick={() => onUpdateBudget(agent.id, agent.monthlyBudgetUsd + 50)}
                          title="Increase monthly budget cap by $50"
                          className="text-[var(--ink-muted)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          / ${agent.monthlyBudgetUsd} (+50)
                        </button>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${utilPct}%`,
                            backgroundColor:
                              utilPct >= 100
                                ? 'var(--crimson)'
                                : utilPct >= 80
                                  ? 'var(--amber)'
                                  : 'var(--emerald)',
                          }}
                        />
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono-tabular text-xs">
                      <div className="text-[var(--ink-primary)]">
                        {agent.tasksCompleted} runs · {agent.successRate}%
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {formatTokens(agent.tokensUsed)} tokens
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => onWakeAgent(agent.id)}
                          title="Send immediate heartbeat wakeup"
                          className="p-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--emerald)] hover:border-[var(--emerald)] cursor-pointer"
                        >
                          <Activity className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onTogglePause(agent)}
                          title={agent.status === 'paused' ? 'Resume agent' : 'Pause agent'}
                          className="p-1.5 rounded-lg border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          {agent.status === 'paused' ? (
                            <Play className="w-3.5 h-3.5" />
                          ) : (
                            <Pause className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 hairline-t bg-[var(--bg-subtle)]/30 flex items-center justify-between text-xs text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--emerald)]" />
            Auto circuit-breaker {state.settings.autoCircuitBreaker ? 'armed' : 'disabled'} at 100% spend cap
          </span>
          <span className="font-mono-tabular">
            Warning line: {state.settings.budgetAlertThresholdPct}%
          </span>
        </div>
      </div>
    </div>
  );
}
