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

test("settings updates reject coercible non-numeric budget values", { timeout: 20000 }, async () => {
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

    assert.equal((await request('PATCH', '/api/settings', { monthlyOrgBudgetUsd: '1200', budgetAlertThresholdPct: 75 })).status, 200);
    for (const field of ['monthlyOrgBudgetUsd', 'budgetAlertThresholdPct']) {
      for (const value of [null, false, true, '', '   ', [], [5], {}]) {
        const response = await request('PATCH', '/api/settings', { organizationName: 'Should not persist', [field]: value });
        assert.equal(response.status, 400, field + ': ' + JSON.stringify(value));
      }
    }
    let settings = (await request('GET', '/api/state')).data.settings;
    assert.equal(settings.monthlyOrgBudgetUsd, 1200);
    assert.equal(settings.budgetAlertThresholdPct, 75);
    assert.notEqual(settings.organizationName, 'Should not persist');

    assert.equal((await request('PATCH', '/api/settings', { monthlyOrgBudgetUsd: 0, budgetAlertThresholdPct: 0 })).status, 200);
    settings = (await request('GET', '/api/state')).data.settings;
    assert.equal(settings.monthlyOrgBudgetUsd, 0);
    assert.equal(settings.budgetAlertThresholdPct, 0);
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
