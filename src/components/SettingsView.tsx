import { useState } from 'react';
import { KeyRound, RotateCcw, Save, Shield } from 'lucide-react';
import type { AetherState } from '@shared/types';

interface SettingsViewProps {
  state: AetherState;
  onSaveSettings: (patch: Record<string, unknown>) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function SettingsView({ state, onSaveSettings, onResetDemo }: SettingsViewProps) {
  const [orgName, setOrgName] = useState(state.settings.organizationName);
  const [monthlyOrgBudgetUsd, setMonthlyOrgBudgetUsd] = useState(
    state.settings.monthlyOrgBudgetUsd
  );
  const [budgetAlertThresholdPct, setBudgetAlertThresholdPct] = useState(
    state.settings.budgetAlertThresholdPct
  );
  const [autoCircuitBreaker, setAutoCircuitBreaker] = useState(
    state.settings.autoCircuitBreaker
  );
  const [simulationPulseEnabled, setSimulationPulseEnabled] = useState(
    state.settings.simulationPulseEnabled
  );
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(state.settings.openaiBaseUrl);
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [defaultModel, setDefaultModel] = useState(state.settings.defaultModel);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        organizationName: orgName,
        monthlyOrgBudgetUsd,
        budgetAlertThresholdPct,
        autoCircuitBreaker,
        simulationPulseEnabled,
        openaiBaseUrl,
        ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
        defaultModel,
      });
      setOpenaiApiKey('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 animate-reveal max-w-4xl">
      <div className="pb-5 hairline-b">
        <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)] mb-1.5">
          FinOps Guardrails · Adapter Runtime &amp; Live LLM Gateway
        </div>
        <h1 className="font-display text-4xl leading-none font-normal">
          Control Plane Settings
        </h1>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.12em] font-semibold text-[var(--ink-muted)]">
            <Shield className="w-3.5 h-3.5 text-[var(--emerald)]" /> Organization &amp; FinOps Policy
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Organization Name
              </label>
              <input
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Monthly Org Budget ($)
              </label>
              <input
                type="number"
                value={monthlyOrgBudgetUsd}
                onChange={(e) => setMonthlyOrgBudgetUsd(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Warning Threshold (%)
              </label>
              <input
                type="number"
                min={50}
                max={99}
                value={budgetAlertThresholdPct}
                onChange={(e) => setBudgetAlertThresholdPct(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-sm font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--bg-subtle)]/50 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCircuitBreaker}
                onChange={(e) => setAutoCircuitBreaker(e.target.checked)}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <div className="text-sm font-medium">Hard Budget Circuit Breaker</div>
                <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Automatically throttle agents at 100% spend cap and file a Governance approval.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--bg-subtle)]/50 cursor-pointer">
              <input
                type="checkbox"
                checked={simulationPulseEnabled}
                onChange={(e) => setSimulationPulseEnabled(e.target.checked)}
                className="mt-1 accent-[var(--accent)]"
              />
              <div>
                <div className="text-sm font-medium">Live Heartbeat &amp; Topology Pulse</div>
                <div className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Stream periodic SSE heartbeats and inter-agent packet pulses on the canvas.
                </div>
              </div>
            </label>
          </div>
        </section>

        <section className="surface rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.12em] font-semibold text-[var(--ink-muted)]">
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" /> Live OpenAI-Compatible Runtime (Optional)
            </div>
            <span
              className="font-mono-tabular text-[11px] px-2 py-0.5 rounded-full"
              style={{
                backgroundColor: state.settings.openaiApiKeyConfigured
                  ? 'var(--emerald-soft)'
                  : 'var(--bg-subtle)',
                color: state.settings.openaiApiKeyConfigured
                  ? 'var(--emerald)'
                  : 'var(--ink-muted)',
              }}
            >
              {state.settings.openaiApiKeyConfigured ? 'Live API Key Active' : 'Sandbox Runtime Mode'}
            </span>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            Configure any OpenAI-compatible endpoint (OpenAI, DeepSeek, OpenRouter, Ollama, vLLM) to execute real LLM reasoning spans when dispatching tasks on Codex or OpenAI API adapters. Leave blank to run the built-in zero-key streaming engine.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Base URL
              </label>
              <input
                value={openaiBaseUrl}
                onChange={(e) => setOpenaiBaseUrl(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                Default Model
              </label>
              <input
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1.5">
                API Key (stored in memory only)
              </label>
              <input
                type="password"
                value={openaiApiKey}
                onChange={(e) => setOpenaiApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-strong)] text-xs font-mono-tabular"
              />
            </div>
          </div>
        </section>

        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => void onResetDemo()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-[var(--border-strong)] text-[var(--ink-secondary)] hover:text-[var(--crimson)] hover:border-[var(--crimson)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Demo State
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-semibold bg-[var(--ink-primary)] text-[var(--bg-surface)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
