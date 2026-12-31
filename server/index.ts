import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import fs from 'node:fs';
import path from 'node:path';
import { store } from './store';

const app = new Hono();

app.use('/api/*', cors());

// Health & full snapshot
app.get('/api/health', (c) =>
  c.json({ ok: true, service: 'aether-control', version: '1.0.0', timestamp: new Date().toISOString() })
);

app.get('/api/state', (c) => c.json(store.getState()));

// Real-time Server-Sent Events stream
app.get('/api/stream', (c) => {
  return streamSSE(c, async (stream) => {
    await stream.writeSSE({
      event: 'state:snapshot',
      data: JSON.stringify(store.getState()),
    });

    const unsubscribe = store.subscribe((payload) => {
      void stream.writeSSE({
        event: payload.type,
        data: JSON.stringify(payload.data),
      });
    });

    // Keepalive comment every 15s
    const keepalive = setInterval(() => {
      void stream.writeSSE({ event: 'ping', data: String(Date.now()) });
    }, 15_000);

    await new Promise<void>((resolve) => {
      stream.onAbort(() => {
        clearInterval(keepalive);
        unsubscribe();
        resolve();
      });
    });
  });
});

// Reject malformed or non-object JSON before handlers mutate application state.
app.use('/api/*', async (c, next) => {
  const method = c.req.method;
  const route = c.req.path.replace(/[/]+$/, '');
  const parts = route.split('/');
  const requiresJson =
    (method === 'POST' && (route === '/api/agents' || route === '/api/tasks')) ||
    (method === 'PATCH' &&
      (route === '/api/settings' ||
        (parts.length === 4 && parts[2] === 'agents') ||
        (parts.length === 4 && parts[2] === 'tasks'))) ||
    (method === 'POST' && parts.length === 5 && parts[2] === 'approvals' && parts[4] === 'resolve');

  if (requiresJson) {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Request body must be valid JSON' }, 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return c.json({ error: 'Request body must be a JSON object' }, 400);
    }
  }
  await next();
});

// Agents API
app.post('/api/agents', async (c) => {
  const body = await c.req.json();
  if (![body.name, body.role, body.adapter].every(
    (value) => typeof value === 'string' && value.trim().length > 0
  )) {
    return c.json({ error: 'name, role, and adapter are required' }, 400);
  }
  if (
    ![
      'claude-code',
      'codex',
      'gemini-cli',
      'openclaw',
      'openai-api',
      'anthropic-api',
      'mcp-server',
      'http-webhook',
    ].includes(body.adapter)
  ) {
    return c.json({ error: 'invalid agent adapter' }, 400);
  }
  if (
    body.department !== undefined &&
    !['Executive', 'Architecture', 'Engineering', 'Research', 'Quality', 'Operations'].includes(body.department)
  ) {
    return c.json({ error: 'invalid agent department' }, 400);
  }
  for (const field of ['callsign', 'model', 'systemPrompt', 'webhookUrl']) {
    if (body[field] !== undefined && body[field] !== null && typeof body[field] !== 'string') {
      return c.json({ error: field + ' must be a string' }, 400);
    }
  }
  const rawBudget = body.monthlyBudgetUsd;
  const budgetMissing =
    rawBudget === undefined || rawBudget === null || (typeof rawBudget === 'string' && rawBudget.trim() === '');
  // Booleans, arrays, and objects coerce to numbers (true -> 1, [] -> 0), so only numbers and numeric strings are accepted.
  const monthlyBudgetUsd = budgetMissing
    ? 150
    : typeof rawBudget === 'number' || typeof rawBudget === 'string'
      ? Number(rawBudget)
      : NaN;
  if (!Number.isFinite(monthlyBudgetUsd) || monthlyBudgetUsd < 0) {
    return c.json({ error: 'monthlyBudgetUsd must be a finite non-negative number' }, 400);
  }
  for (const field of ['tools', 'mcpServers']) {
    const value = body[field];
    if (value !== undefined && (!Array.isArray(value) || !value.every((item: unknown) => typeof item === 'string'))) {
      return c.json({ error: field + ' must be an array of strings' }, 400);
    }
  }
  if (body.managerId !== undefined && body.managerId !== null && typeof body.managerId !== 'string') {
    return c.json({ error: 'managerId must be a string or null' }, 400);
  }
  const agent = store.createAgent({
    name: String(body.name),
    callsign: String(body.callsign || body.name.slice(0, 3).toUpperCase() + '-0' + (store.getState().agents.length + 1)),
    role: String(body.role),
    department: body.department || 'Engineering',
    managerId: body.managerId ?? null,
    adapter: body.adapter,
    model: String(body.model || 'claude-4.5-sonnet'),
    monthlyBudgetUsd,
    systemPrompt: String(body.systemPrompt || 'Execute assigned tasks autonomously and report verified results.'),
    tools: Array.isArray(body.tools) ? body.tools : undefined,
    mcpServers: Array.isArray(body.mcpServers) ? body.mcpServers : undefined,
    webhookUrl: body.webhookUrl ? String(body.webhookUrl) : undefined,
  });
  return c.json(agent, 201);
});

app.patch('/api/agents/:id', async (c) => {
  const body = await c.req.json();
  if (body && body.monthlyBudgetUsd !== undefined) {
    const raw = body.monthlyBudgetUsd;
    const budget =
      typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '')
        ? Number(raw)
        : NaN;
    if (!Number.isFinite(budget) || budget < 0) {
      return c.json({ error: 'monthlyBudgetUsd must be a finite non-negative number' }, 400);
    }
    body.monthlyBudgetUsd = budget;
  }
  if (
    body.status !== undefined &&
    !['active', 'running', 'idle', 'paused', 'throttled', 'error'].includes(body.status)
  ) {
    return c.json({ error: 'invalid agent status' }, 400);
  }
  for (const field of ['model', 'systemPrompt', 'webhookUrl']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return c.json({ error: field + ' must be a string' }, 400);
    }
  }
  if (
    body.adapter !== undefined &&
    !['claude-code', 'codex', 'gemini-cli', 'openclaw', 'openai-api', 'anthropic-api', 'mcp-server', 'http-webhook'].includes(
      body.adapter
    )
  ) {
    return c.json({ error: 'invalid agent adapter' }, 400);
  }
  if (
    body.heartbeatSeconds !== undefined &&
    (typeof body.heartbeatSeconds !== 'number' || !Number.isFinite(body.heartbeatSeconds) || body.heartbeatSeconds <= 0)
  ) {
    return c.json({ error: 'heartbeatSeconds must be a positive finite number' }, 400);
  }
  if (body.position !== undefined) {
    const position = body.position;
    if (
      !position ||
      typeof position !== 'object' ||
      Array.isArray(position) ||
      typeof position.x !== 'number' ||
      typeof position.y !== 'number' ||
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y)
    ) {
      return c.json({ error: 'position must contain finite x and y numbers' }, 400);
    }
  }
  const updated = store.updateAgent(c.req.param('id'), body);
  if (!updated) return c.json({ error: 'Agent not found' }, 404);
  return c.json(updated);
});

app.post('/api/agents/:id/wake', (c) => {
  const updated = store.wakeAgent(c.req.param('id'));
  if (!updated) return c.json({ error: 'Agent not found' }, 404);
  return c.json(updated);
});

// Tasks API
app.post('/api/tasks', async (c) => {
  const body = await c.req.json();
  if (!body.title || !body.assigneeId) {
    return c.json({ error: 'title and assigneeId are required' }, 400);
  }
  for (const field of ['title', 'assigneeId', 'description']) {
    if (body[field] !== undefined && body[field] !== null && typeof body[field] !== 'string') {
      return c.json({ error: field + ' must be a string' }, 400);
    }
  }
  if (typeof body.title === 'string' && body.title.trim() === '') {
    return c.json({ error: 'title must not be blank' }, 400);
  }
  if (typeof body.assigneeId === 'string' && body.assigneeId.trim() === '') {
    return c.json({ error: 'assigneeId must not be blank' }, 400);
  }
  const priority = body.priority == null || body.priority === '' ? 'medium' : body.priority;
  if (!['urgent', 'high', 'medium', 'low'].includes(priority)) {
    return c.json({ error: 'invalid task priority' }, 400);
  }
  let estimatedCostUsd: number | undefined;
  if (body.estimatedCostUsd !== undefined && body.estimatedCostUsd !== null) {
    estimatedCostUsd = Number(body.estimatedCostUsd);
    if (
      (typeof body.estimatedCostUsd !== 'number' &&
        (typeof body.estimatedCostUsd !== 'string' || body.estimatedCostUsd.trim() === '')) ||
      !Number.isFinite(estimatedCostUsd) ||
      estimatedCostUsd < 0
    ) {
      return c.json({ error: 'estimatedCostUsd must be a finite non-negative number' }, 400);
    }
  }
  if (
    body.tags !== undefined &&
    body.tags !== null &&
    (!Array.isArray(body.tags) || !body.tags.every((tag: unknown) => typeof tag === 'string'))
  ) {
    return c.json({ error: 'tags must be an array of strings' }, 400);
  }
  if (body.goalId !== undefined && body.goalId !== null && typeof body.goalId !== 'string') {
    return c.json({ error: 'goalId must be a string' }, 400);
  }
  const task = store.createTask({
    title: String(body.title),
    description: String(body.description || ''),
    priority,
    assigneeId: String(body.assigneeId),
    goalId: body.goalId ? String(body.goalId) : undefined,
    tags: Array.isArray(body.tags) ? body.tags : undefined,
    estimatedCostUsd,
  });
  return c.json(task, 201);
});

app.patch('/api/tasks/:id', async (c) => {
  const body = await c.req.json();
  if (
    body && body.status !== undefined &&
    !['backlog', 'queued', 'running', 'review', 'done'].includes(body.status)
  ) {
    return c.json({ error: 'invalid task status' }, 400);
  }
  if (
    body && body.priority !== undefined &&
    !['urgent', 'high', 'medium', 'low'].includes(body.priority)
  ) {
    return c.json({ error: 'invalid task priority' }, 400);
  }
  for (const field of ['title', 'description', 'assigneeId']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return c.json({ error: field + ' must be a string' }, 400);
    }
  }
  if (body.title !== undefined && body.title.trim() === '') {
    return c.json({ error: 'title must not be blank' }, 400);
  }
  const updated = store.updateTask(c.req.param('id'), body);
  if (!updated) return c.json({ error: 'Task not found' }, 404);
  return c.json(updated);
});

app.post('/api/tasks/:id/run', async (c) => {
  const run = await store.dispatchTaskRun(c.req.param('id'));
  if (!run) {
    return c.json(
      { error: 'Unable to dispatch run (task not found or agent throttled by budget circuit breaker)' },
      409
    );
  }
  return c.json(run, 202);
});

// Time-travel fork from any span
app.post('/api/runs/:id/fork', async (c) => {
  const runId = c.req.param('id');
  const rawBody = await c.req.text();
  let body: any = {};
  if (rawBody.trim() !== '') {
    try {
      body = JSON.parse(rawBody);
    } catch {
      return c.json({ error: 'Request body must be valid JSON' }, 400);
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return c.json({ error: 'Request body must be a JSON object' }, 400);
  }
  const existing = store.getState().runs.find((r) => r.id === runId);
  if (!existing) return c.json({ error: 'Run not found' }, 404);

  const forked = await store.dispatchTaskRun(existing.taskId, {
    forkFromRunId: existing.id,
    forkFromSpanId: body.spanId ? String(body.spanId) : existing.spans[1]?.id,
    overrideInput: body.overrideInput ? String(body.overrideInput) : undefined,
  });
  if (!forked) return c.json({ error: 'Could not fork run' }, 409);
  return c.json(forked, 202);
});

// Governance approvals
app.post('/api/approvals/:id/resolve', async (c) => {
  const body = await c.req.json();
  const decision = body?.decision;
  if (decision !== 'approved' && decision !== 'rejected') {
    return c.json({ error: 'decision must be approved or rejected' }, 400);
  }
  if (body.note !== undefined && body.note !== null && typeof body.note !== 'string') {
    return c.json({ error: 'note must be a string' }, 400);
  }
  const resolved = store.resolveApproval(c.req.param('id'), decision, body.note ?? undefined);
  if (!resolved) return c.json({ error: 'Approval not found or already resolved' }, 404);
  return c.json(resolved);
});

// Settings & reset
app.patch('/api/settings', async (c) => {
  const body = await c.req.json();
  for (const field of ['organizationName', 'openaiBaseUrl', 'openaiApiKey', 'defaultModel']) {
    if (body[field] !== undefined && typeof body[field] !== 'string') {
      return c.json({ error: `${field} must be a string` }, 400);
    }
  }
  for (const field of ['autoCircuitBreaker', 'simulationPulseEnabled']) {
    if (body[field] !== undefined && typeof body[field] !== 'boolean') {
      return c.json({ error: `${field} must be a boolean` }, 400);
    }
  }
  if (body.monthlyOrgBudgetUsd !== undefined) {
    const raw = body.monthlyOrgBudgetUsd;
    const budget = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
    if (!Number.isFinite(budget) || budget < 0) {
      return c.json({ error: 'monthlyOrgBudgetUsd must be a finite non-negative number' }, 400);
    }
    body.monthlyOrgBudgetUsd = budget;
  }
  if (body.budgetAlertThresholdPct !== undefined) {
    const raw = body.budgetAlertThresholdPct;
    const threshold = typeof raw === 'number' || (typeof raw === 'string' && raw.trim() !== '') ? Number(raw) : NaN;
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      return c.json({ error: 'budgetAlertThresholdPct must be between 0 and 100' }, 400);
    }
    body.budgetAlertThresholdPct = threshold;
  }
  return c.json(store.updateSettings(body));
});

app.post('/api/reset', (c) => {
  return c.json(store.resetState());
});

// Serve static production build if dist/ exists
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use('/*', serveStatic({ root: './dist' }));
  app.get('*', (c) => {
    const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    return c.html(html);
  });
}

const port = Number(process.env.PORT || 3140);
console.log(`✦ Aether Control Plane API listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
