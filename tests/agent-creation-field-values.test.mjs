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

test("agent creation rejects unknown adapters and mistyped fields", { timeout: 20000 }, async () => {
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

    const input = { name: 'Test Agent', role: 'Engineer', adapter: 'codex' };
    const before = state.agents.length;
    for (const patch of [
      { adapter: 'not-an-adapter' },
      { department: 7 },
      { department: 'Marketing' },
      { callsign: {} },
      { model: 3 },
      { systemPrompt: ['x'] },
      { webhookUrl: 5 },
    ]) {
      assert.equal((await request('POST', '/api/agents', { ...input, ...patch })).status, 400, JSON.stringify(patch));
    }
    assert.equal((await request('GET', '/api/state')).data.agents.length, before);
    const created = await request('POST', '/api/agents', {
      ...input,
      department: 'Research',
      callsign: 'tst-1',
      model: 'gpt-5',
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.adapter, 'codex');
    assert.equal(created.data.department, 'Research');
    assert.equal(created.data.callsign, 'TST-1');
    const defaults = await request('POST', '/api/agents', { ...input, callsign: null, webhookUrl: null });
    assert.equal(defaults.status, 201);
    assert.equal(defaults.data.department, 'Engineering');

  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
