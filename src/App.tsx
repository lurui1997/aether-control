import { useEffect, useState } from 'react';
import {
  Activity,
  Command,
  Compass,
  GitFork,
  Kanban,
  Moon,
  Network,
  Settings,
  ShieldAlert,
  Sun,
  Users,
} from 'lucide-react';
import type { AdapterKind, Agent, TaskPriority, TaskStatus } from '@shared/types';
import { api, useAetherStore } from './lib/api';
import { OverviewView } from './components/OverviewView';
import { TopologyView } from './components/TopologyView';
import { KanbanView } from './components/KanbanView';
import { AgentsView } from './components/AgentsView';
import { TracesView } from './components/TracesView';
import { GovernanceView } from './components/GovernanceView';
import { SettingsView } from './components/SettingsView';
import { CommandPalette } from './components/CommandPalette';

type NavId =
  | 'overview'
  | 'topology'
  | 'kanban'
  | 'agents'
  | 'traces'
  | 'governance'
  | 'settings';

export function App() {
  const { state, connected, activePulses, error } = useAetherStore();
  const [activeTab, setActiveTab] = useState<NavId>('overview');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [kanbanAssignee, setKanbanAssignee] = useState<string | undefined>(undefined);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  if (!state) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6">
        <div className="font-display text-4xl">Aether</div>
        <div className="text-xs font-mono-tabular text-[var(--ink-muted)]">
          {error ? `Connection error: ${error}` : 'Connecting to Aether Control Plane…'}
        </div>
      </div>
    );
  }

  const pendingApprovals = state.approvals.filter((a) => a.status === 'pending').length;
  const totalSpent = state.agents.reduce((s, a) => s + a.spentUsd, 0);
  const budgetPct = Math.min(100, (totalSpent / state.organization.monthlyBudgetUsd) * 100);

  const navItems: Array<{ id: NavId; label: string; icon: typeof Compass; badge?: number }> = [
    { id: 'overview', label: 'Command Center', icon: Compass },
    { id: 'topology', label: 'Agent Topology', icon: Network },
    { id: 'kanban', label: 'Mission Board', icon: Kanban },
    { id: 'agents', label: 'Org & Agents', icon: Users },
    { id: 'traces', label: 'Traces & Replay', icon: GitFork },
    { id: 'governance', label: 'Governance', icon: ShieldAlert, badge: pendingApprovals },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleRunTask = async (taskId: string) => {
    try {
      const run = await api.dispatchTaskRun(taskId);
      setSelectedRunId(run.id);
      notify(`Dispatched ${run.taskCode} — streaming live OTel spans`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to dispatch run');
    }
  };

  const handleWakeAgent = async (id: string) => {
    await api.wakeAgent(id);
    notify('Heartbeat ping delivered');
  };

  const handleTogglePause = async (agent: Agent) => {
    const next = agent.status === 'paused' ? 'active' : 'paused';
    await api.updateAgent(agent.id, { status: next });
    notify(`${agent.callsign} ${next === 'paused' ? 'paused' : 'resumed'}`);
  };

  const handleResolveApproval = async (id: string, decision: 'approved' | 'rejected') => {
    await api.resolveApproval(id, decision);
    notify(`Governance request ${decision}`);
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Left Architectural Navigation Rail */}
      <aside className="hidden md:flex w-[240px] shrink-0 flex-col justify-between surface border-y-0 border-l-0 px-4 py-5 sticky top-0 h-screen">
        <div className="space-y-7">
          {/* Brand Wordmark */}
          <div className="px-2 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent)] inline-block" />
                <span className="font-display text-2xl leading-none tracking-tight">Aether</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] mt-1">
                Agent Control Plane
              </div>
            </div>
            <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
              v1.0
            </span>
          </div>

          {/* Primary Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setKanbanAssignee(undefined);
                    setActiveTab(item.id);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span
                      className={`font-mono-tabular text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        isActive
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-[var(--amber-soft)] text-[var(--amber)]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Org Budget & SSE Telemetry Footer */}
        <div className="space-y-4 pt-4 hairline-t">
          <div className="px-2">
            <div className="flex items-center justify-between text-[11px] mb-1.5">
              <span className="text-[var(--ink-muted)]">Org Monthly Cap</span>
              <span className="font-mono-tabular font-semibold">
                ${totalSpent.toFixed(0)} / ${state.organization.monthlyBudgetUsd}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${budgetPct}%`,
                  backgroundColor: budgetPct >= 80 ? 'var(--amber)' : 'var(--emerald)',
                }}
              />
            </div>
          </div>

          <div className="px-2 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: connected ? 'var(--emerald)' : 'var(--crimson)' }}
              />
              {connected ? 'SSE Stream Live' : 'Reconnecting'}
            </span>
            <button
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              title="Toggle Warm Alabaster / Obsidian Ink theme"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-20 px-5 md:px-8 py-3 bg-[var(--bg-canvas)]/90 backdrop-blur-md hairline-b flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 overflow-x-auto">
            <span className="md:hidden font-display text-xl mr-2">Aether</span>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <Activity className="w-3.5 h-3.5 text-[var(--emerald)]" />
              <span className="font-medium text-[var(--ink-primary)]">
                {state.organization.name}
              </span>
              <span>/</span>
              <span className="capitalize">{activeTab}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg surface text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Command Palette</span>
              <kbd className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)]">
                ⌘K
              </kbd>
            </button>

            <button
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="md:hidden p-2 rounded-lg surface text-[var(--ink-secondary)] cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="md:hidden flex gap-1.5 overflow-x-auto px-4 py-2 hairline-b bg-[var(--bg-surface)]">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-surface)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Active View Surface */}
        <main className="flex-1 px-5 md:px-8 py-7 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              state={state}
              onNavigate={(tab) => setActiveTab(tab as NavId)}
              onRunTask={(id) => void handleRunTask(id)}
              onResolveApproval={(id, d) => void handleResolveApproval(id, d)}
              onSelectRun={(runId) => setSelectedRunId(runId)}
            />
          )}

          {activeTab === 'topology' && (
            <TopologyView
              state={state}
              activePulses={activePulses}
              onWakeAgent={(id) => void handleWakeAgent(id)}
              onTogglePause={(a) => void handleTogglePause(a)}
              onDispatchToAgent={(agentId) => {
                setKanbanAssignee(agentId);
                setActiveTab('kanban');
              }}
            />
          )}

          {activeTab === 'kanban' && (
            <KanbanView
              state={state}
              initialAssigneeId={kanbanAssignee}
              onCreateTask={async (payload: {
                title: string;
                description: string;
                priority: TaskPriority;
                assigneeId: string;
                tags: string[];
              }) => {
                const task = await api.createTask(payload);
                notify(`Queued ${task.code}: ${task.title}`);
              }}
              onMoveTask={(taskId: string, status: TaskStatus) => {
                void api.updateTask(taskId, { status });
              }}
              onRunTask={(id) => void handleRunTask(id)}
              onOpenTrace={(runId) => {
                setSelectedRunId(runId);
                setActiveTab('traces');
              }}
            />
          )}

          {activeTab === 'agents' && (
            <AgentsView
              state={state}
              onCreateAgent={async (payload: {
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
              }) => {
                const created = await api.createAgent(payload);
                notify(`Hired ${created.name} (${created.callsign})`);
              }}
              onWakeAgent={(id) => void handleWakeAgent(id)}
              onTogglePause={(a) => void handleTogglePause(a)}
              onUpdateBudget={(id, cap) => {
                void api.updateAgent(id, { monthlyBudgetUsd: cap });
                notify(`Monthly cap updated to $${cap}`);
              }}
            />
          )}

          {activeTab === 'traces' && (
            <TracesView
              state={state}
              selectedRunId={selectedRunId}
              onSelectRun={(id) => setSelectedRunId(id)}
              onForkRun={async (runId, spanId, overrideInput) => {
                const forked = await api.forkRun(runId, spanId, overrideInput);
                setSelectedRunId(forked.id);
                notify(`Time-travel fork ${forked.id} executing…`);
              }}
            />
          )}

          {activeTab === 'governance' && (
            <GovernanceView
              state={state}
              onResolveApproval={(id, d) => void handleResolveApproval(id, d)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              onSaveSettings={async (patch) => {
                await api.updateSettings(patch);
                notify('Control plane settings saved');
              }}
              onResetDemo={async () => {
                await api.resetDemo();
                notify('Demo state restored to clean baseline');
              }}
            />
          )}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        state={state}
        onClose={() => setPaletteOpen(false)}
        onNavigate={(tab) => setActiveTab(tab as NavId)}
        onWakeAgent={(id) => void handleWakeAgent(id)}
        onRunTask={(id) => void handleRunTask(id)}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-[var(--ink-primary)] text-[var(--bg-surface)] text-xs font-medium shadow-xl animate-reveal">
          {toast}
        </div>
      )}
    </div>
  );
}
