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

test("task updates validate text fields and protect identity", { timeout: 20000 }, async () => {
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
    const task = state.tasks[0];
    const route = '/api/tasks/' + task.id;
    for (const bad of [{ title: { x: 1 } }, { title: 42 }, { title: '   ' }, { description: ['a'] }, { assigneeId: 7 }]) {
      assert.equal((await request('PATCH', route, bad)).status, 400, JSON.stringify(bad));
    }
    const result = await request('PATCH', route, {
      id: 'zzz',
      code: 'AET-999',
      actualCostUsd: 0,
      tokensUsed: 0,
      createdAt: 'yesterday',
      title: 'Renamed task',
    });
    assert.equal(result.status, 200);
    const after = (await request('GET', '/api/state')).data;
    assert.ok(after.tasks.some((t) => t.id === task.id), 'task id must stay unchanged');
    assert.ok(!after.tasks.some((t) => t.id === 'zzz'));
    const current = after.tasks.find((t) => t.id === task.id);
    assert.equal(current.title, 'Renamed task');
    assert.equal(current.code, task.code);
    assert.equal(current.actualCostUsd, task.actualCostUsd);
    assert.equal(current.tokensUsed, task.tokensUsed);
    assert.equal(current.createdAt, task.createdAt);
    const moved = await request('PATCH', route, { status: 'done' });
    assert.equal(moved.status, 200);
    assert.equal(moved.data.status, 'done');
  } finally {
    if (child.exitCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
