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

test("agent creation preserves explicitly empty tool permissions", { timeout: 20000 }, async () => {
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

    const input = { name: 'Restricted', role: 'Reader', adapter: state.agents[0].adapter };
    const restricted = await request('POST', '/api/agents', { ...input, tools: [], mcpServers: [] });
    assert.equal(restricted.status, 201);
    assert.deepEqual(restricted.data.tools, []);
    assert.deepEqual(restricted.data.mcpServers, []);
    const defaults = await request('POST', '/api/agents', input);
    assert.equal(defaults.status, 201);
    assert.ok(defaults.data.tools.length > 0);
    assert.ok(defaults.data.mcpServers.length > 0);
    const custom = await request('POST', '/api/agents', { ...input, tools: ['trace.emit'], mcpServers: [] });
    assert.deepEqual(custom.data.tools, ['trace.emit']);
    assert.deepEqual(custom.data.mcpServers, []);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'aether-state.json'), 'utf8'));
    assert.deepEqual(saved.agents.find((a) => a.id === restricted.data.id).tools, []);

  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
