import { useCallback, useEffect, useState } from 'react';
import type { AetherState, Agent, Task } from '@shared/types';
import { browserEngine } from './localEngine';

export interface ActivePulse {
  edgeId: string;
  fromAgentId: string;
  toAgentId: string;
  label: string;
  ts: number;
}

let isStaticRuntime = import.meta.env.VITE_STATIC_MODE === 'true';

export function useAetherStore() {
  const [state, setState] = useState<AetherState | null>(null);
  const [connected, setConnected] = useState(false);
  const [activePulses, setActivePulses] = useState<ActivePulse[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pushPulse = useCallback((pulse: Omit<ActivePulse, 'ts'>) => {
    const item: ActivePulse = { ...pulse, ts: Date.now() };
    setActivePulses((prev) => [...prev.slice(-6), item]);
    window.setTimeout(() => {
      setActivePulses((prev) => prev.filter((p) => p.ts !== item.ts));
    }, 2800);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    const startBrowserMode = () => {
      isStaticRuntime = true;
      setError(null);
      setConnected(true);
      cleanup = browserEngine.subscribe(
        (next) => {
          if (!cancelled) setState(next);
        },
        (pulse) => {
          if (!cancelled) pushPulse(pulse);
        }
      );
    };

    if (isStaticRuntime) {
      startBrowserMode();
      return () => {
        cancelled = true;
        cleanup?.();
      };
    }

    const startServerMode = async () => {
      try {
        const res = await fetch('/api/state');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as AetherState;
        if (cancelled) return;
        setState(data);
        setError(null);

        const es = new EventSource('/api/stream');
        es.onopen = () => setConnected(true);
        es.onerror = () => setConnected(false);

        es.addEventListener('state:snapshot', (ev) => {
          setState(JSON.parse((ev as MessageEvent).data) as AetherState);
          setConnected(true);
        });
        es.addEventListener('state:patch', (ev) => {
          setState(JSON.parse((ev as MessageEvent).data) as AetherState);
        });
        es.addEventListener('heartbeat', (ev) => {
          const { agentId, timestamp } = JSON.parse((ev as MessageEvent).data) as {
            agentId: string;
            timestamp: string;
          };
          setState((prev) =>
            prev
              ? {
                  ...prev,
                  agents: prev.agents.map((a) =>
                    a.id === agentId ? { ...a, lastHeartbeatAt: timestamp } : a
                  ),
                }
              : prev
          );
        });
        es.addEventListener('topology:pulse', (ev) => {
          pushPulse(JSON.parse((ev as MessageEvent).data) as Omit<ActivePulse, 'ts'>);
        });

        cleanup = () => es.close();
      } catch {
        // Automatically fall back to built-in Browser Control Plane Engine on static hosts (e.g. GitHub Pages)
        if (!cancelled) startBrowserMode();
      }
    };

    void startServerMode();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [pushPulse]);

  return { state, connected, activePulses, error };
}

export const api = {
  async createAgent(payload: {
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
  }) {
    if (isStaticRuntime) return browserEngine.createAgent(payload);
    const res = await fetch('/api/agents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to create agent');
    return res.json();
  },

  async updateAgent(id: string, patch: Partial<Agent>) {
    if (isStaticRuntime) return browserEngine.updateAgent(id, patch);
    const res = await fetch(`/api/agents/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update agent');
    return res.json();
  },

  async wakeAgent(id: string) {
    if (isStaticRuntime) return browserEngine.wakeAgent(id);
    const res = await fetch(`/api/agents/${id}/wake`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to wake agent');
    return res.json();
  },

  async createTask(payload: {
    title: string;
    description: string;
    priority: Task['priority'];
    assigneeId: string;
    goalId?: string;
    tags?: string[];
  }) {
    if (isStaticRuntime) return browserEngine.createTask(payload);
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to create task');
    return res.json();
  },

  async updateTask(id: string, patch: Partial<Task>) {
    if (isStaticRuntime) return browserEngine.updateTask(id, patch);
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update task');
    return res.json();
  },

  async dispatchTaskRun(id: string) {
    if (isStaticRuntime) return browserEngine.dispatchTaskRun(id);
    const res = await fetch(`/api/tasks/${id}/run`, { method: 'POST' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to dispatch run');
    }
    return res.json();
  },

  async forkRun(runId: string, spanId: string, overrideInput?: string) {
    if (isStaticRuntime) return browserEngine.forkRun(runId, spanId, overrideInput);
    const res = await fetch(`/api/runs/${runId}/fork`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spanId, overrideInput }),
    });
    if (!res.ok) throw new Error('Failed to fork run');
    return res.json();
  },

  async resolveApproval(id: string, decision: 'approved' | 'rejected', note?: string) {
    if (isStaticRuntime) return browserEngine.resolveApproval(id, decision, note);
    const res = await fetch(`/api/approvals/${id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, note }),
    });
    if (!res.ok) throw new Error('Failed to resolve approval');
    return res.json();
  },

  async updateSettings(patch: Record<string, unknown>) {
    if (isStaticRuntime) return browserEngine.updateSettings(patch);
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error('Failed to update settings');
    return res.json();
  },

  async resetDemo() {
    if (isStaticRuntime) return browserEngine.resetDemo();
    const res = await fetch('/api/reset', { method: 'POST' });
    if (!res.ok) throw new Error('Failed to reset state');
    return res.json();
  },
};

export function formatRelativeTime(iso: string): string {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return 'unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - at) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function formatTokens(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const ADAPTER_META: Record<
  Agent['adapter'],
  { label: string; short: string; color: string }
> = {
  'claude-code': { label: 'Claude Code', short: 'CC', color: '#D64927' },
  codex: { label: 'Codex CLI', short: 'CX', color: '#177853' },
  'gemini-cli': { label: 'Gemini CLI', short: 'GM', color: '#2354A0' },
  openclaw: { label: 'OpenClaw', short: 'OC', color: '#8A4F1D' },
  'openai-api': { label: 'OpenAI API', short: 'OA', color: '#1F6E58' },
  'anthropic-api': { label: 'Anthropic API', short: 'AN', color: '#B34C2C' },
  'mcp-server': { label: 'MCP Server', short: 'MC', color: '#5D4099' },
  'http-webhook': { label: 'HTTP Webhook', short: 'WH', color: '#4B5563' },
};
