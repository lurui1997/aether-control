# Aether — The Control Plane for Autonomous Agent Organizations

**Live Demo (GitHub Pages)**: https://lurui1997.github.io/aether-control/

**Unifying org governance, live agent topology, parallel worktree Kanban, OpenTelemetry span waterfalls, time-travel replay, and budget circuit-breakers in one refined workspace.**

> **中文简介**：**Aether** 是一个开源多 Agent 控制平面（Multi-Agent Control Plane）。基于对 GitHub 头部 11 个多 Agent 平台（Dify、Paperclip、DeerFlow、Ruflo、MetaGPT、AutoGen、CrewAI、LangGraph、Codewhale、Langfuse、Vibe Kanban）的深度调研，融合各自最强的架构抽象，打造兼具瑞士编辑级视觉美学与真实全栈执行能力的多 Agent 管理平台。

---

## Architectural Synthesis

Aether distills the five highest-leverage patterns from the open-source multi-agent ecosystem (see full benchmark in [`docs/RESEARCH.md`](docs/RESEARCH.md)):

| Capability | Inspired By | How Aether Implements It |
| --- | --- | --- |
| **Org Chart, Budgets & Governance** | `paperclipai/paperclip` | Hierarchical agent roster, adapter-agnostic runtimes (`Claude Code`, `Codex`, `Gemini CLI`, `OpenClaw`, `OpenAI / Anthropic API`, `MCP Server`, `HTTP Webhook`), heartbeat wakeups, 80% spend warnings, 100% hard circuit-breakers, and a Human-in-the-Loop Approval Inbox. |
| **Parallel Worktree Kanban** | `BloopAI/vibe-kanban` | 5-stage Mission Board (`Backlog → Queued → Running → Review → Done`) with isolated git branch/worktree badges, inline mission composer, and 1-click agent dispatch. |
| **Live Agent Topology Canvas** | `langgenius/dify` & `langchain-ai/langgraph` | Interactive SVG + Node mesh displaying reporting lines, delegation edges, review loops, animated real-time SSE message packets, and a side inspector for system charter, tools, and MCP servers. |
| **OTel Span Waterfall & Time-Travel** | `langfuse/langfuse` & `langchain-ai/langgraph` | Hierarchical span waterfall (`orchestrator → llm → tool → checkpoint → guardrail`) with millisecond offsets, token/cost attribution, live console logs, and **Time-Travel Fork** from any checkpoint span with state/prompt overrides. |
| **Cryptographic Session Receipts** | `codewhale-hq/Codewhale` | Every completed run seals an immutable SHA-256 receipt hash covering task code, span tree, token count, and cost ledger. |

---

## Visual Philosophy

Aether intentionally rejects cluttered neon-on-black dashboards in favor of a **Swiss Editorial / Precision Instrument** aesthetic:
- **Warm Alabaster Light Mode** (default) with an optional **Obsidian Ink Dark Mode** toggle.
- Editorial typography pairing **`Instrument Serif`** (display headers), **`Plus Jakarta Sans`** (interface body), and tabular **`JetBrains Mono`** (telemetry readouts, trace IDs, latency, and receipts).
- Architectural 1px hairlines, progressive disclosure, inline composers instead of modal spam, and a global **`⌘K` Command Palette**.

---

## Quickstart

Requires **Node.js ≥ 20** (tested on Node 22).

```bash
git clone https://github.com/lurui1997/aether-control.git
cd aether-control
npm install
npm run dev
```

- **UI**: `http://localhost:5173`
- **Control Plane API & SSE**: `http://localhost:3140`

### Production Build & Single-Process Start

```bash
npm run build
npm start
```

Serves both the REST/SSE Control Plane API and the compiled frontend on `http://localhost:3140`.

### Optional: Live LLM Execution

Aether ships with a built-in zero-key streaming multi-agent runtime so you can explore live SSE spans, topology packet pulses, budget circuit-breakers, and time-travel forks immediately.

To execute real LLM reasoning spans on `openai-api` / `codex` agents, either configure your key in **Settings → Live OpenAI-Compatible Runtime** or export:

```bash
export OPENAI_API_KEY="sk-..."
export OPENAI_BASE_URL="https://api.openai.com/v1" # or OpenRouter / DeepSeek / Ollama
```

---

## Architecture

```text
aether-control/
├── docs/
│   └── RESEARCH.md          # Survey of 11 top open-source multi-agent platforms
├── shared/
│   └── types.ts             # Shared TypeScript domain contracts (Agent, Task, RunTrace, Span, Approval)
├── server/
│   ├── index.ts             # Hono REST API + Server-Sent Events (/api/stream) + static server
│   ├── store.ts             # Persistent reactive store, FinOps circuit-breaker, execution engine
│   └── seed.ts              # Initial autonomous organization seed data
└── src/
    ├── App.tsx              # Architectural shell, SSE subscription, theme & ⌘K palette
    ├── lib/api.ts           # Typed API client & live EventSource hook
    └── components/
        ├── OverviewView.tsx     # Executive brief, OKRs, fleet spend & live control ledger
        ├── TopologyView.tsx     # Interactive SVG mesh with live packet pulses & inspector
        ├── KanbanView.tsx       # 5-column worktree mission board & inline composer
        ├── AgentsView.tsx       # Adapter-agnostic org roster & hire form
        ├── TracesView.tsx       # OTel span waterfall, session receipts & time-travel fork
        ├── GovernanceView.tsx   # Human-in-the-loop approval queue & audit trail
        ├── SettingsView.tsx     # FinOps guardrails & live OpenAI-compatible runtime config
        └── CommandPalette.tsx   # Global ⌘K launcher
```

## Control Plane API

| Endpoint | Description |
| --- | --- |
| `GET /api/state` | Full control plane snapshot |
| `GET /api/stream` | Real-time SSE stream (`state:patch`, `heartbeat`, `topology:pulse`, `run:log`) |
| `POST /api/agents` | Provision / hire a new agent on any adapter |
| `PATCH /api/agents/:id` | Update status, budget cap, model, or charter |
| `POST /api/agents/:id/wake` | Send immediate heartbeat wakeup ping |
| `POST /api/tasks` | Create & queue a mission with isolated worktree branch |
| `PATCH /api/tasks/:id` | Move Kanban status or reassign mission |
| `POST /api/tasks/:id/run` | Dispatch live multi-span agent run (enforces budget circuit-breaker) |
| `POST /api/runs/:id/fork` | Time-travel fork & replay from any checkpoint span |
| `POST /api/approvals/:id/resolve` | Approve or reject a governance gate (mutates live org/budget/deploy state) |

## License

MIT © 2026
