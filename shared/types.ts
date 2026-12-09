export type AdapterKind =
  | 'claude-code'
  | 'codex'
  | 'gemini-cli'
  | 'openclaw'
  | 'openai-api'
  | 'anthropic-api'
  | 'mcp-server'
  | 'http-webhook';

export type AgentStatus = 'active' | 'running' | 'idle' | 'paused' | 'throttled' | 'error';

export type TaskStatus = 'backlog' | 'queued' | 'running' | 'review' | 'done';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ApprovalCategory =
  | 'production_deploy'
  | 'budget_override'
  | 'agent_hire'
  | 'external_api'
  | 'schema_migration';

export type SpanKind = 'orchestrator' | 'llm' | 'tool' | 'handoff' | 'checkpoint' | 'guardrail';

export interface Agent {
  id: string;
  name: string;
  callsign: string;
  role: string;
  department: 'Executive' | 'Architecture' | 'Engineering' | 'Research' | 'Quality' | 'Operations';
  managerId: string | null;
  adapter: AdapterKind;
  model: string;
  status: AgentStatus;
  heartbeatSeconds: number;
  lastHeartbeatAt: string;
  monthlyBudgetUsd: number;
  spentUsd: number;
  tokensUsed: number;
  tasksCompleted: number;
  successRate: number;
  systemPrompt: string;
  tools: string[];
  mcpServers: string[];
  webhookUrl?: string;
  /** Position on the topology canvas (percentage 0-100) */
  position: { x: number; y: number };
}

export interface TopologyEdge {
  id: string;
  fromAgentId: string;
  toAgentId: string;
  label: string;
  kind: 'reporting' | 'delegation' | 'review' | 'escalation';
  active?: boolean;
  messageCount: number;
}

export interface Task {
  id: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string;
  goalId: string;
  branch?: string;
  worktreePath?: string;
  estimatedCostUsd: number;
  actualCostUsd: number;
  tokensUsed: number;
  createdAt: string;
  updatedAt: string;
  latestRunId?: string;
  tags: string[];
}

export interface TraceSpan {
  id: string;
  parentSpanId: string | null;
  name: string;
  kind: SpanKind;
  agentId: string;
  status: 'running' | 'ok' | 'error' | 'interrupted';
  startOffsetMs: number;
  durationMs: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  inputSummary: string;
  outputSummary: string;
  checkpointState?: Record<string, unknown>;
}

export interface RunTrace {
  id: string;
  taskId: string;
  taskCode: string;
  taskTitle: string;
  rootAgentId: string;
  status: 'running' | 'completed' | 'failed' | 'awaiting_approval';
  startedAt: string;
  completedAt?: string;
  totalDurationMs: number;
  totalTokens: number;
  totalCostUsd: number;
  receiptHash: string;
  forkedFromRunId?: string;
  forkedFromSpanId?: string;
  spans: TraceSpan[];
  logs: RunLogLine[];
}

export interface RunLogLine {
  id: string;
  timestamp: string;
  agentId: string;
  level: 'info' | 'tool' | 'handoff' | 'warn' | 'error' | 'receipt';
  message: string;
}

export interface ApprovalRequest {
  id: string;
  category: ApprovalCategory;
  title: string;
  rationale: string;
  requestedByAgentId: string;
  taskId?: string;
  estimatedImpactUsd?: number;
  status: ApprovalStatus;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
  payload: Record<string, unknown>;
}

export interface CompanyGoal {
  id: string;
  title: string;
  metric: string;
  progress: number;
  ownerAgentId: string;
  targetDate: string;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  kind: 'heartbeat' | 'task' | 'handoff' | 'approval' | 'budget' | 'fork' | 'system';
  agentId?: string;
  title: string;
  detail: string;
}

export interface RuntimeSettings {
  organizationName: string;
  monthlyOrgBudgetUsd: number;
  budgetAlertThresholdPct: number;
  autoCircuitBreaker: boolean;
  simulationPulseEnabled: boolean;
  openaiBaseUrl: string;
  openaiApiKeyConfigured: boolean;
  defaultModel: string;
}

export interface AetherState {
  organization: {
    name: string;
    mission: string;
    monthlyBudgetUsd: number;
  };
  goals: CompanyGoal[];
  agents: Agent[];
  edges: TopologyEdge[];
  tasks: Task[];
  runs: RunTrace[];
  approvals: ApprovalRequest[];
  activity: ActivityEvent[];
  settings: RuntimeSettings;
}

export type SSEEventPayload =
  | { type: 'state:snapshot'; data: AetherState }
  | { type: 'state:patch'; data: AetherState }
  | { type: 'run:log'; data: { runId: string; log: RunLogLine } }
  | { type: 'topology:pulse'; data: { edgeId: string; fromAgentId: string; toAgentId: string; label: string } }
  | { type: 'heartbeat'; data: { agentId: string; timestamp: string } };
