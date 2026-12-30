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

test("settings updates validate types before mutating state", { timeout: 20000 }, async () => {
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

    for (const field of ['organizationName', 'openaiBaseUrl', 'openaiApiKey', 'defaultModel']) {
      for (const value of [null, 42, {}, []]) {
        const result = await request('PATCH', '/api/settings', { organizationName: 'Changed', ...{[field]: value} });
        assert.equal(result.status, 400, field);
      }
    }
    for (const field of ['autoCircuitBreaker', 'simulationPulseEnabled']) {
      for (const value of [null, 'false', 0]) {
        assert.equal((await request('PATCH', '/api/settings', { [field]: value })).status, 400, field);
      }
    }
    assert.deepEqual((await request('GET', '/api/state')).data.settings, state.settings);

    const patch = {
      organizationName: 'Updated organization',
      openaiBaseUrl: '',
      openaiApiKey: '',
      defaultModel: 'test-model',
      autoCircuitBreaker: false,
      simulationPulseEnabled: true,
    };
    const result = await request('PATCH', '/api/settings', patch);
    assert.equal(result.status, 200);
    for (const [key, value] of Object.entries(patch)) {
      if (key !== 'openaiApiKey') assert.equal(result.data[key], value);
    }
    assert.equal(result.data.openaiApiKeyConfigured, false);

  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
