import { useState } from 'react';
import {
  Activity,
  Cpu,
  Pause,
  Play,
  Radio,
  Server,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { AetherState, Agent } from '@shared/types';
import { ADAPTER_META, type ActivePulse, formatRelativeTime, formatTokens } from '../lib/api';

interface TopologyViewProps {
  state: AetherState;
  activePulses: ActivePulse[];
  onWakeAgent: (id: string) => void;
  onTogglePause: (agent: Agent) => void;
  onDispatchToAgent: (agentId: string) => void;
}

export function TopologyView({
  state,
  activePulses,
  onWakeAgent,
  onTogglePause,
  onDispatchToAgent,
}: TopologyViewProps) {
  const [selectedId, setSelectedId] = useState<string>(state.agents[0]?.id ?? '');
  const selectedAgent =
    state.agents.find((a) => a.id === selectedId) ?? state.agents[0] ?? null;

  const agentById = new Map(state.agents.map((a) => [a.id, a]));
  const pulsingEdgeIds = new Set(activePulses.map((p) => p.edgeId));

  return (
    <div className="space-y-6 animate-reveal">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 hairline-b">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
            Live Execution Graph · Org &amp; Delegation Mesh
          </div>
          <h1 className="font-display text-4xl leading-none font-normal">
            Agent Topology Canvas
          </h1>
        </div>
        <div className="flex items-center gap-5 text-xs text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[var(--ink-primary)] inline-block" /> Reporting
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[var(--accent)] inline-block" /> Delegation
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-[var(--cobalt)] inline-block" /> Review / Audit
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Interactive Canvas (8 cols) */}
        <div className="xl:col-span-8 surface rounded-2xl relative overflow-hidden min-h-[540px]">
          {/* Subtle architectural dot matrix background */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              backgroundImage:
                'radial-gradient(var(--border-strong) 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />

          {/* Top-left telemetry overlay */}
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 px-3 py-1.5 rounded-full surface-elevated text-[11px] font-mono-tabular text-[var(--ink-secondary)]">
            <Radio className="w-3.5 h-3.5 text-[var(--emerald)]" />
            <span>{state.agents.length} nodes</span>
            <span>·</span>
            <span>{state.edges.length} channels</span>
            <span>·</span>
            <span className="text-[var(--accent)]">
              {activePulses.length > 0 ? `${activePulses.length} active packet` : 'listening'}
            </span>
          </div>

          {/* SVG Bezier Edges */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 1000 580"
            preserveAspectRatio="none"
          >
            {state.edges.map((edge) => {
              const from = agentById.get(edge.fromAgentId);
              const to = agentById.get(edge.toAgentId);
              if (!from || !to) return null;

              const x1 = (from.position.x / 100) * 1000;
              const y1 = (from.position.y / 100) * 580;
              const x2 = (to.position.x / 100) * 1000;
              const y2 = (to.position.y / 100) * 580;
              const midY = (y1 + y2) / 2;
              const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;

              const isPulsing = pulsingEdgeIds.has(edge.id);
              const isRelated =
                selectedAgent &&
                (edge.fromAgentId === selectedAgent.id || edge.toAgentId === selectedAgent.id);

              const strokeColor =
                edge.kind === 'delegation'
                  ? 'var(--accent)'
                  : edge.kind === 'review'
                    ? 'var(--cobalt)'
                    : 'var(--ink-muted)';

              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isPulsing ? 2.5 : isRelated ? 2 : 1.25}
                    strokeOpacity={isPulsing ? 0.95 : isRelated ? 0.7 : 0.32}
                  />
                  {(edge.active || isPulsing) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isPulsing ? 'var(--accent)' : strokeColor}
                      strokeWidth={isPulsing ? 3 : 2}
                      className="edge-flowing"
                      strokeOpacity={0.9}
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Interactive Agent Nodes */}
          <div className="relative w-full h-[540px]">
            {state.agents.map((agent) => {
              const isSelected = selectedAgent?.id === agent.id;
              const adapter = ADAPTER_META[agent.adapter];
              const utilPct = Math.min(100, (agent.spentUsd / agent.monthlyBudgetUsd) * 100);
              const isRunning = agent.status === 'running';
              const isThrottled = agent.status === 'throttled';
              const isPaused = agent.status === 'paused';

              return (
                <button
                  key={agent.id}
                  onClick={() => setSelectedId(agent.id)}
                  style={{
                    left: `${agent.position.x}%`,
                    top: `${agent.position.y}%`,
                    transform: 'translate(-50%, -50%)',
                    borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
                  }}
                  className="absolute z-10 w-[205px] text-left rounded-xl surface-elevated p-3 transition-all duration-200 hover:-translate-y-[calc(50%+2px)] cursor-pointer shadow-[0_6px_22px_rgba(24,22,20,0.05)]"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`relative w-2 h-2 rounded-full shrink-0 ${
                          isRunning ? 'pulse-dot' : ''
                        }`}
                        style={{
                          backgroundColor: isThrottled
                            ? 'var(--crimson)'
                            : isPaused
                              ? 'var(--ink-muted)'
                              : isRunning
                                ? 'var(--accent)'
                                : 'var(--emerald)',
                          color: isRunning ? 'var(--accent)' : 'var(--emerald)',
                        }}
                      />
                      <span className="font-mono-tabular text-[10px] font-semibold text-[var(--ink-muted)]">
                        {agent.callsign}
                      </span>
                    </div>
                    <span
                      className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded font-medium"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: adapter.color,
                      }}
                    >
                      {adapter.label}
                    </span>
                  </div>

                  <div className="text-sm font-semibold text-[var(--ink-primary)] truncate">
                    {agent.name}
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)] truncate">
                    {agent.role}
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono-tabular text-[var(--ink-muted)]">
                    <span>{agent.model}</span>
                    <span>${agent.spentUsd.toFixed(0)}/{agent.monthlyBudgetUsd}</span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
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
                </button>
              );
            })}
          </div>
        </div>

        {/* Agent Inspector Panel (4 cols) */}
        <div className="xl:col-span-4 surface rounded-2xl p-5 flex flex-col justify-between">
          {selectedAgent ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 hairline-b">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] mb-1">
                    <span className="font-mono-tabular font-semibold">{selectedAgent.callsign}</span>
                    <span>·</span>
                    <span>{selectedAgent.department}</span>
                  </div>
                  <h2 className="font-display text-3xl leading-tight font-normal">
                    {selectedAgent.name}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">{selectedAgent.role}</p>
                </div>
                <span
                  className="text-[10px] uppercase tracking-wider font-mono-tabular font-semibold px-2 py-1 rounded-full"
                  style={{
                    backgroundColor:
                      selectedAgent.status === 'throttled'
                        ? 'var(--crimson-soft)'
                        : selectedAgent.status === 'paused'
                          ? 'var(--bg-subtle)'
                          : 'var(--emerald-soft)',
                    color:
                      selectedAgent.status === 'throttled'
                        ? 'var(--crimson)'
                        : selectedAgent.status === 'paused'
                          ? 'var(--ink-muted)'
                          : 'var(--emerald)',
                  }}
                >
                  {selectedAgent.status}
                </span>
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onWakeAgent(selectedAgent.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  Send Heartbeat
                </button>
                <button
                  onClick={() => onTogglePause(selectedAgent)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {selectedAgent.status === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </>
                  )}
                </button>
                <button
                  onClick={() => onDispatchToAgent(selectedAgent.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Assign
                </button>
              </div>

              {/* Telemetry Specs */}
              <div className="grid grid-cols-2 gap-3 py-3.5 hairline-y border-y border-[var(--border-hairline)] text-xs">
                <div>
                  <div className="text-[var(--ink-muted)] text-[11px]">Adapter / Runtime</div>
                  <div className="mt-0.5 font-medium flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" />
                    {ADAPTER_META[selectedAgent.adapter].label}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--ink-muted)] text-[11px]">Primary Model</div>
                  <div className="mt-0.5 font-mono-tabular font-medium">{selectedAgent.model}</div>
                </div>
                <div>
                  <div className="text-[var(--ink-muted)] text-[11px]">Last Heartbeat</div>
                  <div className="mt-0.5 font-mono-tabular">
                    {formatRelativeTime(selectedAgent.lastHeartbeatAt)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--ink-muted)] text-[11px]">Success / Tokens</div>
                  <div className="mt-0.5 font-mono-tabular">
                    {selectedAgent.successRate}% · {formatTokens(selectedAgent.tokensUsed)}
                  </div>
                </div>
              </div>

              {/* System Charter */}
              <div>
                <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1.5">
                  System Charter
                </div>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed bg-[var(--bg-subtle)]/60 rounded-lg p-3">
                  {selectedAgent.systemPrompt}
                </p>
              </div>

              {/* Tools & MCP Servers */}
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1.5 flex items-center gap-1.5">
                    <Wrench className="w-3 h-3" /> Bound Tools
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAgent.tools.map((tool) => (
                      <span
                        key={tool}
                        className="font-mono-tabular text-[11px] px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] mb-1.5 flex items-center gap-1.5">
                    <Server className="w-3 h-3" /> Connected MCP Servers
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAgent.mcpServers.map((mcp) => (
                      <span
                        key={mcp}
                        className="font-mono-tabular text-[11px] px-2 py-0.5 rounded border border-[var(--border-strong)] text-[var(--cobalt)]"
                      >
                        {mcp}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
