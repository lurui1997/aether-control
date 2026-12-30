import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("agent updates cannot overwrite identity or usage counters", { timeout: 20000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-api-test-'));
  const port = await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
  const env = { ...process.env, PORT: String(port) };
  delete env.OPENAI_API_KEY;
  const child = spawn(process.execPath, ['--import', path.join(root, 'node_modules/tsx/dist/loader.mjs'), path.join(root, 'server/index.ts')], {
    cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let logs = '';
  child.stdout.on('data', (data) => { logs += data; });
  child.stderr.on('data', (data) => { logs += data; });
  const base = 'http://127.0.0.1:' + port;
  async function request(method, route, body) {
    const response = await fetch(base + route, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: await response.json() };
  }
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        if ((await fetch(base + '/api/health')).ok) { ready = true; break; }
      } catch {}
      await sleep(100);
    }
    assert.ok(ready, logs || 'server did not start');

    const state = (await request('GET', '/api/state')).data;
    const agent = state.agents[0];
    const route = '/api/agents/' + agent.id;
    const result = await request('PATCH', route, {
      id: 'hijacked',
      spentUsd: 0,
      tokensUsed: 0,
      tasksCompleted: 0,
      successRate: 0,
      callsign: 'XXX',
      model: 'protected-model',
    });
    assert.equal(result.status, 200);
    const after = (await request('GET', '/api/state')).data;
    assert.ok(after.agents.some((a) => a.id === agent.id), 'agent id must stay unchanged');
    assert.ok(!after.agents.some((a) => a.id === 'hijacked'));
    const current = after.agents.find((a) => a.id === agent.id);
    assert.equal(current.spentUsd, agent.spentUsd);
    assert.equal(current.tokensUsed, agent.tokensUsed);
    assert.equal(current.tasksCompleted, agent.tasksCompleted);
    assert.equal(current.successRate, agent.successRate);
    assert.equal(current.callsign, agent.callsign);
    assert.equal(current.model, 'protected-model');
    const budget = await request('PATCH', route, { monthlyBudgetUsd: 42 });
    assert.equal(budget.status, 200);
    assert.equal(budget.data.monthlyBudgetUsd, 42);
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
