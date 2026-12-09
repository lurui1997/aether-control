import type {
  AetherState,
  Agent,
  ApprovalRequest,
  RunLogLine,
  RunTrace,
  Task,
  TraceSpan,
} from '@shared/types';
import { createSeedState } from '../../server/seed';

const STORAGE_KEY = 'aether-control-state-v1';

type StateListener = (state: AetherState) => void;
type PulseListener = (pulse: {
  edgeId: string;
  fromAgentId: string;
  toAgentId: string;
  label: string;
}) => void;

function randHex(len = 6): string {
  const arr = new Uint8Array(Math.ceil(len / 2));
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
}

async function sha256Hex(input: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(input);
    const hash = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  } catch {
    return randHex(32);
  }
}

class BrowserAetherEngine {
  private state: AetherState;
  private stateListeners = new Set<StateListener>();
  private pulseListeners = new Set<PulseListener>();
  private pulseTimer: number | null = null;
  private openAiKey: string | null = null;

  constructor() {
    this.state = this.load();
  }

  private load(): AetherState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AetherState;
        if (parsed && Array.isArray(parsed.agents) && Array.isArray(parsed.tasks)) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return createSeedState();
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
  }

  private emit() {
    const snapshot = structuredClone(this.state);
    this.persist();
    for (const fn of this.stateListeners) fn(snapshot);
  }

  public startPulse() {
    if (this.pulseTimer !== null) return;
    this.pulseTimer = window.setInterval(() => {
      if (!this.state.settings.simulationPulseEnabled) return;
      const active = this.state.agents.filter(
        (a) => a.status === 'active' || a.status === 'running'
      );
      if (active.length === 0) return;
      const picked = active[Math.floor(Math.random() * active.length)];
      picked.lastHeartbeatAt = new Date().toISOString();

      const outgoing = this.state.edges.filter((e) => e.fromAgentId === picked.id);
      if (outgoing.length > 0) {
        const edge = outgoing[Math.floor(Math.random() * outgoing.length)];
        edge.messageCount += 1;
        for (const fn of this.pulseListeners) {
          fn({
            edgeId: edge.id,
            fromAgentId: edge.fromAgentId,
            toAgentId: edge.toAgentId,
            label: edge.label,
          });
        }
      }
      this.emit();
    }, 5200);
  }

  public stopPulse() {
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
  }

  public subscribe(onState: StateListener, onPulse: PulseListener): () => void {
    this.stateListeners.add(onState);
    this.pulseListeners.add(onPulse);
    onState(structuredClone(this.state));
    this.startPulse();
    return () => {
      this.stateListeners.delete(onState);
      this.pulseListeners.delete(onPulse);
      if (this.stateListeners.size === 0) this.stopPulse();
    };
  }

  private pushActivity(
    kind: AetherState['activity'][number]['kind'],
    title: string,
    detail: string,
    agentId?: string
  ) {
    this.state.activity.unshift({
      id: `act-${randHex(8)}`,
      timestamp: new Date().toISOString(),
      kind,
      agentId,
      title,
      detail,
    });
    if (this.state.activity.length > 40) {
      this.state.activity = this.state.activity.slice(0, 40);
    }
  }

  public createAgent(input: {
    name: string;
    callsign: string;
    role: string;
    department: Agent['department'];
    managerId: string | null;
    adapter: Agent['adapter'];
    model: string;
    monthlyBudgetUsd: number;
    systemPrompt: string;
    webhookUrl?: string;
  }): Agent {
    const id = `agent-${randHex(6)}`;
    const idx = this.state.agents.length;
    const agent: Agent = {
      id,
      name: input.name,
      callsign: input.callsign.toUpperCase(),
      role: input.role,
      department: input.department,
      managerId: input.managerId,
      adapter: input.adapter,
      model: input.model,
      status: 'active',
      heartbeatSeconds: 30,
      lastHeartbeatAt: new Date().toISOString(),
      monthlyBudgetUsd: input.monthlyBudgetUsd,
      spentUsd: 0,
      tokensUsed: 0,
      tasksCompleted: 0,
      successRate: 100,
      systemPrompt: input.systemPrompt,
      tools: ['shell.exec', 'git.worktree', 'trace.emit'],
      mcpServers: ['github-mcp'],
      webhookUrl: input.webhookUrl,
      position: { x: 18 + ((idx * 19) % 66), y: input.managerId ? 78 : 22 },
    };
    this.state.agents.push(agent);
    if (input.managerId) {
      this.state.edges.push({
        id: `edge-${randHex(6)}`,
        fromAgentId: input.managerId,
        toAgentId: id,
        label: 'Direct Reporting',
        kind: 'reporting',
        active: true,
        messageCount: 1,
      });
    }
    this.pushActivity(
      'system',
      `Hired ${agent.name} (${agent.callsign})`,
      `Provisioned on ${agent.adapter} · ${agent.model} with $${agent.monthlyBudgetUsd}/mo cap.`,
      agent.id
    );
    this.emit();
    return agent;
  }

  public updateAgent(id: string, patch: Partial<Agent>): Agent | null {
    const agent = this.state.agents.find((a) => a.id === id);
    if (!agent) return null;
    Object.assign(agent, patch);
    if (patch.status === 'active') agent.lastHeartbeatAt = new Date().toISOString();
    this.pushActivity(
      'heartbeat',
      `Updated ${agent.name} (${agent.callsign})`,
      patch.status
        ? `Status transitioned to ${patch.status}.`
        : patch.monthlyBudgetUsd !== undefined
          ? `Monthly budget cap set to $${patch.monthlyBudgetUsd}.`
          : 'Configuration updated.',
      agent.id
    );
    this.emit();
    return agent;
  }

  public wakeAgent(id: string): Agent | null {
    const agent = this.state.agents.find((a) => a.id === id);
    if (!agent) return null;
    if (this.state.settings.autoCircuitBreaker && agent.spentUsd >= agent.monthlyBudgetUsd) {
      agent.status = 'throttled';
      this.emit();
      return agent;
    }
    agent.status = 'active';
    agent.lastHeartbeatAt = new Date().toISOString();
    this.pushActivity(
      'heartbeat',
      `Manual heartbeat sent to ${agent.name}`,
      `Adapter ${agent.adapter} acknowledged wakeup ping.`,
      agent.id
    );
    this.emit();
    return agent;
  }

  public createTask(input: {
    title: string;
    description: string;
    priority: Task['priority'];
    assigneeId: string;
    goalId?: string;
    tags?: string[];
  }): Task {
    const nextNum = 101 + this.state.tasks.length;
    const code = `AET-${nextNum}`;
    const slug = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);
    const now = new Date().toISOString();
    const task: Task = {
      id: `task-${randHex(6)}`,
      code,
      title: input.title,
      description: input.description,
      status: 'queued',
      priority: input.priority,
      assigneeId: input.assigneeId,
      goalId: input.goalId || this.state.goals[0]?.id || 'goal-1',
      branch: `feat/${slug || code.toLowerCase()}`,
      worktreePath: `.worktrees/${code.toLowerCase()}`,
      estimatedCostUsd: 1.25,
      actualCostUsd: 0,
      tokensUsed: 0,
      createdAt: now,
      updatedAt: now,
      tags: input.tags?.length ? input.tags : ['autonomous'],
    };
    this.state.tasks.unshift(task);
    const assignee = this.state.agents.find((a) => a.id === input.assigneeId);
    this.pushActivity(
      'task',
      `Created ${task.code}: ${task.title}`,
      `Assigned to ${assignee?.name ?? input.assigneeId} on branch ${task.branch}.`,
      input.assigneeId
    );
    this.emit();
    return task;
  }

  public updateTask(id: string, patch: Partial<Task>): Task | null {
    const task = this.state.tasks.find((t) => t.id === id);
    if (!task) return null;
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    if (patch.status) {
      this.pushActivity(
        'task',
        `${task.code} moved to ${patch.status.toUpperCase()}`,
        task.title,
        task.assigneeId
      );
    }
    this.emit();
    return task;
  }

  public async dispatchTaskRun(
    taskId: string,
    options?: { forkFromRunId?: string; forkFromSpanId?: string; overrideInput?: string }
  ): Promise<RunTrace> {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Task not found');
    const agent = this.state.agents.find((a) => a.id === task.assigneeId) ?? this.state.agents[0];
    if (!agent) throw new Error('Agent not found');

    if (this.state.settings.autoCircuitBreaker && agent.spentUsd >= agent.monthlyBudgetUsd) {
      agent.status = 'throttled';
      const proposed = Math.ceil(agent.monthlyBudgetUsd * 1.35);
      const apr: ApprovalRequest = {
        id: `apr-${randHex(6)}`,
        category: 'budget_override',
        title: `Circuit breaker tripped: raise ${agent.name} (${agent.callsign}) cap to $${proposed}`,
        rationale: `Blocked dispatch of ${task.code} because spend ($${agent.spentUsd.toFixed(2)}) reached cap ($${agent.monthlyBudgetUsd}).`,
        requestedByAgentId: agent.id,
        taskId: task.id,
        estimatedImpactUsd: proposed - agent.monthlyBudgetUsd,
        status: 'pending',
        createdAt: new Date().toISOString(),
        payload: { agentId: agent.id, currentCapUsd: agent.monthlyBudgetUsd, proposedCapUsd: proposed },
      };
      this.state.approvals.unshift(apr);
      this.emit();
      throw new Error(`Circuit breaker halted ${agent.callsign} — approval filed in Governance.`);
    }

    const runId = `run-${randHex(8)}`;
    const rootSpanId = `sp-${randHex(6)}`;
    const startedAt = new Date().toISOString();

    const run: RunTrace = {
      id: runId,
      taskId: task.id,
      taskCode: task.code,
      taskTitle: task.title,
      rootAgentId: agent.id,
      status: 'running',
      startedAt,
      totalDurationMs: 0,
      totalTokens: 0,
      totalCostUsd: 0,
      receiptHash: 'pending',
      forkedFromRunId: options?.forkFromRunId,
      forkedFromSpanId: options?.forkFromSpanId,
      spans: [
        {
          id: rootSpanId,
          parentSpanId: null,
          name: options?.forkFromRunId ? 'orchestrator.time_travel_fork' : 'orchestrator.dispatch',
          kind: 'orchestrator',
          agentId: agent.id,
          status: 'running',
          startOffsetMs: 0,
          durationMs: 220,
          tokensIn: 620,
          tokensOut: 140,
          costUsd: 0.008,
          inputSummary:
            options?.overrideInput ||
            `Dispatch ${task.code} (${task.title}) via ${agent.adapter} · ${agent.model}`,
          outputSummary: 'Executing multi-step agent pipeline…',
          checkpointState: { branch: task.branch, adapter: agent.adapter },
        },
      ],
      logs: [
        {
          id: `log-${randHex(6)}`,
          timestamp: startedAt,
          agentId: agent.id,
          level: 'info',
          message: options?.forkFromRunId
            ? `Time-travel fork initiated from ${options.forkFromRunId} (${options.forkFromSpanId}).`
            : `Dispatched ${task.code} to ${agent.name} (${agent.callsign}) on ${agent.adapter}.`,
        },
      ],
    };

    task.status = 'running';
    task.latestRunId = runId;
    task.updatedAt = startedAt;
    agent.status = 'running';
    agent.lastHeartbeatAt = startedAt;
    this.state.runs.unshift(run);
    this.emit();

    void this.runPipeline(run, task, agent, rootSpanId, options?.overrideInput);
    return structuredClone(run);
  }

  private async runPipeline(
    run: RunTrace,
    task: Task,
    agent: Agent,
    rootSpanId: string,
    overrideInput?: string
  ) {
    const startWall = Date.now();
    const qaAgent = this.state.agents.find((a) => a.department === 'Quality') ?? agent;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const pushLog = (agentId: string, level: RunLogLine['level'], message: string) => {
      run.logs.push({
        id: `log-${randHex(6)}`,
        timestamp: new Date().toISOString(),
        agentId,
        level,
        message,
      });
    };

    await sleep(950);
    const llmSpan: TraceSpan = {
      id: `sp-${randHex(6)}`,
      parentSpanId: rootSpanId,
      name: `llm.${agent.model.replace(/[^a-z0-9]/gi, '_')}`,
      kind: 'llm',
      agentId: agent.id,
      status: 'ok',
      startOffsetMs: 260,
      durationMs: 980,
      tokensIn: 4820,
      tokensOut: 1410,
      costUsd: 0.041,
      inputSummary: overrideInput || `${task.code}: ${task.description}`,
      outputSummary: `Synthesized plan for ${task.code} in ${task.worktreePath || '.worktrees/main'}; verified module contracts.`,
      checkpointState: { step: 'plan', verifiedContract: true },
    };
    run.spans.push(llmSpan);
    pushLog(agent.id, 'info', `Plan synthesized for ${task.code} (${agent.model}).`);
    this.emit();

    await sleep(1100);
    const toolSpan: TraceSpan = {
      id: `sp-${randHex(6)}`,
      parentSpanId: rootSpanId,
      name: 'tool.worktree_execute',
      kind: 'tool',
      agentId: agent.id,
      status: 'ok',
      startOffsetMs: 1290,
      durationMs: 1150,
      tokensIn: 3120,
      tokensOut: 890,
      costUsd: 0.042,
      inputSummary: `Execute ${agent.tools[0] || 'git.worktree'} in ${task.worktreePath || 'sandbox'}`,
      outputSummary: 'Patch applied (+114 -18), typecheck & unit tests green (14/14 passing).',
      checkpointState: { testsPassed: 14, testsFailed: 0 },
    };
    run.spans.push(toolSpan);
    pushLog(agent.id, 'tool', `${agent.tools[0] || 'git.worktree'} passed · 14/14 checks green.`);
    this.emit();

    await sleep(900);
    const checkpointSpan: TraceSpan = {
      id: `sp-${randHex(6)}`,
      parentSpanId: rootSpanId,
      name: 'checkpoint.seal_state',
      kind: 'checkpoint',
      agentId: agent.id,
      status: 'ok',
      startOffsetMs: 2490,
      durationMs: 340,
      tokensIn: 480,
      tokensOut: 160,
      costUsd: 0.008,
      inputSummary: 'Snapshot deterministic state for time-travel replay',
      outputSummary: `Checkpoint #${run.id.slice(-4)} indexed.`,
      checkpointState: { forkable: true, branch: task.branch },
    };
    const guardrailSpan: TraceSpan = {
      id: `sp-${randHex(6)}`,
      parentSpanId: rootSpanId,
      name: 'guardrail.finops_and_diff_audit',
      kind: 'guardrail',
      agentId: qaAgent.id,
      status: 'ok',
      startOffsetMs: 2860,
      durationMs: 520,
      tokensIn: 920,
      tokensOut: 240,
      costUsd: 0.014,
      inputSummary: 'Audit diff safety, secret hygiene, and monthly spend cap',
      outputSummary: 'PASS — Zero policy violations; SHA-256 session receipt sealed.',
      checkpointState: { policy: 'pass', auditedBy: qaAgent.callsign },
    };
    run.spans.push(checkpointSpan, guardrailSpan);

    const totalDurationMs = Date.now() - startWall;
    const totalTokens = run.spans.reduce((acc, s) => acc + s.tokensIn + s.tokensOut, 0);
    const totalCostUsd = Number(run.spans.reduce((acc, s) => acc + s.costUsd, 0).toFixed(4));
    const receiptHash = `sha256:${await sha256Hex(`${run.id}:${task.code}:${totalTokens}:${Date.now()}`)}`;

    run.spans[0].status = 'ok';
    run.spans[0].durationMs = totalDurationMs;
    run.spans[0].outputSummary = `Completed ${run.spans.length} spans · ${totalTokens.toLocaleString()} tokens · $${totalCostUsd.toFixed(3)}`;
    run.status = 'completed';
    run.completedAt = new Date().toISOString();
    run.totalDurationMs = totalDurationMs;
    run.totalTokens = totalTokens;
    run.totalCostUsd = totalCostUsd;
    run.receiptHash = receiptHash;

    agent.spentUsd = Number((agent.spentUsd + totalCostUsd).toFixed(2));
    agent.tokensUsed += totalTokens;
    agent.tasksCompleted += 1;
    agent.lastHeartbeatAt = run.completedAt;
    agent.status =
      this.state.settings.autoCircuitBreaker && agent.spentUsd >= agent.monthlyBudgetUsd
        ? 'throttled'
        : 'active';

    task.actualCostUsd = Number((task.actualCostUsd + totalCostUsd).toFixed(3));
    task.tokensUsed += totalTokens;
    task.status = 'review';
    task.updatedAt = run.completedAt;

    pushLog(
      qaAgent.id,
      'receipt',
      `Session receipt sealed: ${receiptHash.slice(0, 23)} · ${totalTokens.toLocaleString()} tokens · $${totalCostUsd.toFixed(3)}.`
    );
    this.pushActivity(
      'task',
      `${task.code} ready for review`,
      `${agent.name} finished in ${(totalDurationMs / 1000).toFixed(1)}s ($${totalCostUsd.toFixed(3)}).`,
      agent.id
    );
    this.emit();
  }

  public async forkRun(runId: string, spanId: string, overrideInput?: string): Promise<RunTrace> {
    const existing = this.state.runs.find((r) => r.id === runId);
    if (!existing) throw new Error('Run not found');
    return this.dispatchTaskRun(existing.taskId, {
      forkFromRunId: existing.id,
      forkFromSpanId: spanId,
      overrideInput,
    });
  }

  public resolveApproval(id: string, decision: 'approved' | 'rejected', note?: string) {
    const approval = this.state.approvals.find((a) => a.id === id);
    if (!approval || approval.status !== 'pending') return null;

    approval.status = decision;
    approval.resolvedAt = new Date().toISOString();
    approval.resolvedBy = 'Operator (You)';
    approval.resolutionNote = note || (decision === 'approved' ? 'Approved via Control Plane' : 'Rejected');

    if (decision === 'approved') {
      if (approval.category === 'budget_override') {
        const agent = this.state.agents.find((a) => a.id === String(approval.payload.agentId || ''));
        const proposed = Number(approval.payload.proposedCapUsd || 0);
        if (agent && proposed > 0) {
          agent.monthlyBudgetUsd = proposed;
          if (agent.status === 'throttled') agent.status = 'active';
        }
      } else if (approval.category === 'agent_hire') {
        this.createAgent({
          name: String(approval.payload.name || 'Dorian Hale'),
          callsign: String(approval.payload.callsign || 'SEC-07'),
          role: String(approval.payload.role || 'Security Auditor'),
          department: 'Quality',
          managerId: approval.requestedByAgentId,
          adapter: (approval.payload.adapter as Agent['adapter']) || 'claude-code',
          model: String(approval.payload.model || 'claude-4.5-sonnet'),
          monthlyBudgetUsd: Number(approval.payload.monthlyBudgetUsd || 120),
          systemPrompt: 'Run adversarial security audits and verify MCP tool boundaries.',
        });
      } else if (approval.category === 'production_deploy' && approval.taskId) {
        const task = this.state.tasks.find((t) => t.id === approval.taskId);
        if (task) {
          task.status = 'done';
          task.updatedAt = new Date().toISOString();
        }
      }
    }

    this.pushActivity(
      'approval',
      `${decision === 'approved' ? 'Approved' : 'Rejected'}: ${approval.title}`,
      approval.resolutionNote,
      approval.requestedByAgentId
    );
    this.emit();
    return approval;
  }

  public updateSettings(patch: Record<string, unknown>) {
    if (typeof patch.organizationName === 'string') {
      this.state.settings.organizationName = patch.organizationName;
      this.state.organization.name = patch.organizationName;
    }
    if (typeof patch.monthlyOrgBudgetUsd === 'number') {
      this.state.settings.monthlyOrgBudgetUsd = patch.monthlyOrgBudgetUsd;
      this.state.organization.monthlyBudgetUsd = patch.monthlyOrgBudgetUsd;
    }
    if (typeof patch.budgetAlertThresholdPct === 'number') {
      this.state.settings.budgetAlertThresholdPct = patch.budgetAlertThresholdPct;
    }
    if (typeof patch.autoCircuitBreaker === 'boolean') {
      this.state.settings.autoCircuitBreaker = patch.autoCircuitBreaker;
    }
    if (typeof patch.simulationPulseEnabled === 'boolean') {
      this.state.settings.simulationPulseEnabled = patch.simulationPulseEnabled;
    }
    if (typeof patch.openaiBaseUrl === 'string') {
      this.state.settings.openaiBaseUrl = patch.openaiBaseUrl;
    }
    if (typeof patch.openaiApiKey === 'string') {
      this.openAiKey = patch.openaiApiKey.trim() || null;
      this.state.settings.openaiApiKeyConfigured = Boolean(this.openAiKey);
    }
    if (typeof patch.defaultModel === 'string') {
      this.state.settings.defaultModel = patch.defaultModel;
    }
    this.emit();
    return this.state.settings;
  }

  public resetDemo() {
    this.state = createSeedState();
    this.emit();
    return this.state;
  }
}

export const browserEngine = new BrowserAetherEngine();
