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

test("agent updates reject fields with the wrong type", { timeout: 20000 }, async () => {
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
    for (const patch of [
      { model: 42 },
      { systemPrompt: {} },
      { webhookUrl: 5 },
      { adapter: 'bogus' },
      { heartbeatSeconds: 'soon' },
      { heartbeatSeconds: 0 },
      { position: 'x' },
      { position: { x: 10 } },
      { position: { x: 'a', y: 2 } },
    ]) {
      const result = await request('PATCH', route, patch);
      assert.equal(result.status, 400, JSON.stringify(patch));
    }
    const unchanged = (await request('GET', '/api/state')).data.agents.find((a) => a.id === agent.id);
    assert.equal(unchanged.model, agent.model);
    assert.equal(unchanged.adapter, agent.adapter);
    assert.equal(unchanged.heartbeatSeconds, agent.heartbeatSeconds);
    assert.deepEqual(unchanged.position, agent.position);
    const ok = await request('PATCH', route, {
      model: 'new-model',
      adapter: 'codex',
      heartbeatSeconds: 15,
      position: { x: 12.5, y: 40 },
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.model, 'new-model');
    assert.equal(ok.data.adapter, 'codex');
    assert.equal(ok.data.heartbeatSeconds, 15);
    assert.deepEqual(ok.data.position, { x: 12.5, y: 40 });
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
