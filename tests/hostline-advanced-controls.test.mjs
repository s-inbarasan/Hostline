#!/usr/bin/env node
/**
 * Hostline v0.5.0 Advanced Controls, Write-Auth, Tunnel Isolation, Pagination & Concurrency Test Suite.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const AGENT_SCRIPT = path.resolve('agent/hostline-agent.mjs');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hostline-advanced-test-'));
const dataDir = path.join(tmpRoot, 'data');
const primaryRoot = path.join(tmpRoot, 'primary');
const secondaryRoot = path.join(tmpRoot, 'secondary');
const tokenFile = path.join(tmpRoot, 'credentials.json');

fs.mkdirSync(primaryRoot, { recursive: true });
fs.mkdirSync(secondaryRoot, { recursive: true });

for (let i = 0; i < 15; i += 1) {
  fs.writeFileSync(path.join(primaryRoot, `item-${String(i).padStart(2, '0')}.txt`), `entry-${i}\n`, 'utf8');
}
fs.writeFileSync(path.join(primaryRoot, 'chunked.txt'), '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', 'utf8');

function waitForFile(filePath, timeoutMs = 8000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (fs.existsSync(filePath)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          if (parsed.baseUrl && parsed.operatorToken) {
            resolve(parsed);
            return;
          }
        } catch {
          // Wait for atomic write
        }
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error(`Timed out waiting for credentials file ${filePath}`));
        return;
      }
      setTimeout(tick, 40);
    };
    tick();
  });
}

function spawnAgent(extraArgs = []) {
  let stderrBuf = '';
  const child = spawn(
    process.execPath,
    [
      AGENT_SCRIPT,
      '--host',
      '127.0.0.1',
      '--port',
      '0',
      '--data-dir',
      dataDir,
      '--allow-root',
      primaryRoot,
      '--token-file',
      tokenFile,
      '--approval-timeout-ms',
      '6000',
      '--quiet',
      ...extraArgs,
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  child.stderr.on('data', (d) => {
    stderrBuf += d.toString('utf8');
  });
  const stop = async () => {
    if (child.exitCode !== null) return;
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
  };
  return { child, stop, getStderr: () => stderrBuf };
}

async function runTests() {
  const results = [];
  const pass = (name) => {
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  };

  const agent = spawnAgent();
  try {
    const creds = await waitForFile(tokenFile);
    const { baseUrl, mcpEndpoint, operatorToken, csrfToken, clientTokens } = creds;
    const claudeToken = clientTokens['claude-desktop'];

    const opHeaders = (extra = {}) => ({
      Authorization: `Bearer ${operatorToken}`,
      'X-Hostline-CSRF': csrfToken,
      'Content-Type': 'application/json',
      ...extra,
    });

    const mcpCall = async (token, id, method, params = {}, extraHeaders = {}) => {
      const res = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          ...extraHeaders,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      });
      const json = await res.json();
      return { status: res.status, headers: res.headers, json };
    };

    // 1. Roots CRUD, read-only & allowDelete enforcement, and last-root guard
    {
      const listBefore = await fetch(`${baseUrl}/api/v1/roots`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(listBefore.status, 200);
      const listBeforeBody = await listBefore.json();
      assert.equal(listBeforeBody.data.length, 1);
      const primaryId = listBeforeBody.data[0].id;

      // Reject deleting last remaining root
      const delLast = await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(primaryId)}`, {
        method: 'DELETE',
        headers: opHeaders(),
      });
      assert.equal(delLast.status, 409);

      // Add secondary root as read-only
      const addRes = await fetch(`${baseUrl}/api/v1/roots`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ path: secondaryRoot, label: 'Secondary', access: 'read-only' }),
      });
      assert.equal(addRes.status, 201);
      const addBody = await addRes.json();
      const secondaryId = addBody.data.id;
      assert.equal(addBody.data.access, 'read-only');
      assert.equal(addBody.data.allowDelete, false);

      // Attempt write inside read-only secondary root -> ROOT_READ_ONLY
      const roWrite = await mcpCall(claudeToken, 101, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: path.join(secondaryRoot, 'blocked.txt'), content: 'nope' },
      });
      assert.equal(roWrite.json.result.isError, true);
      assert.equal(JSON.parse(roWrite.json.result.content[0].text).code, 'ROOT_READ_ONLY');

      // Upgrade secondary root to read-write with allowDelete=false
      const patchRw = await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(secondaryId)}`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ access: 'read-write', allowDelete: false }),
      });
      assert.equal(patchRw.status, 200);
      const patchRwBody = await patchRw.json();
      assert.equal(patchRwBody.data.access, 'read-write');
      assert.equal(patchRwBody.data.allowDelete, false);

      // Attempt delete on allowDelete=false root -> DELETE_DISABLED
      const delTarget = path.join(secondaryRoot, 'keep-me.txt');
      fs.writeFileSync(delTarget, 'important', 'utf8');
      const delBlocked = await mcpCall(claudeToken, 102, 'tools/call', {
        name: 'fs.delete_entry',
        arguments: { path: delTarget },
      });
      assert.equal(delBlocked.json.result.isError, true);
      assert.equal(JSON.parse(delBlocked.json.result.content[0].text).code, 'DELETE_DISABLED');
      assert.equal(fs.existsSync(delTarget), true);

      // Remove secondary root cleanly
      const delSec = await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(secondaryId)}`, {
        method: 'DELETE',
        headers: opHeaders(),
      });
      assert.equal(delSec.status, 200);
      pass('1. roots CRUD enforces ROOT_READ_ONLY, DELETE_DISABLED, and last-root removal protection');
    }

    // 2. Security policy PATCH & executable allowlist validation
    {
      const badExec = await fetch(`${baseUrl}/api/v1/security/policy`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ allowedExecutables: ['powershell.exe'] }),
      });
      assert.equal(badExec.status, 403);
      assert.equal((await badExec.json()).error.code, 'COMMAND_POLICY_BLOCKED');

      const goodPolicy = await fetch(`${baseUrl}/api/v1/security/policy`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({
          confirmOnWrite: false,
          confirmOnDelete: true,
          confirmOnExec: true,
          confirmOnProcessTerminate: false,
          confirmOnOutsideCwd: true,
          allowedExecutables: [process.execPath],
        }),
      });
      assert.equal(goodPolicy.status, 200);
      const polBody = await goodPolicy.json();
      assert.equal(polBody.data.confirmOnWrite, false);
      assert.equal(polBody.data.confirmOnProcessTerminate, false);
      assert.ok(polBody.data.allowedExecutables.includes(fs.realpathSync(process.execPath)));

      // Restore confirmOnWrite=true
      const restorePol = await fetch(`${baseUrl}/api/v1/security/policy`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ confirmOnWrite: true, allowedExecutables: [] }),
      });
      assert.equal(restorePol.status, 200);
      pass('2. PATCH /api/v1/security/policy updates confirm gates/allowlist and rejects shell interpreters');
    }

    // 3. Config JSON GET/PUT validation & loopback enforcement
    {
      const cfgGet = await fetch(`${baseUrl}/api/v1/config`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(cfgGet.status, 200);
      const cfgBefore = (await cfgGet.json()).data;

      const badHost = await fetch(`${baseUrl}/api/v1/config`, {
        method: 'PUT',
        headers: opHeaders(),
        body: JSON.stringify({ ...cfgBefore, host: '0.0.0.0' }),
      });
      assert.equal(badHost.status, 403);
      assert.equal((await badHost.json()).error.code, 'PERMISSION_DENIED');

      const goodPut = await fetch(`${baseUrl}/api/v1/config`, {
        method: 'PUT',
        headers: opHeaders(),
        body: JSON.stringify({ ...cfgBefore, host: '127.0.0.1', maxConcurrentRequests: 48 }),
      });
      assert.equal(goodPut.status, 200);
      const cfgAfter = (await goodPut.json()).data;
      assert.equal(cfgAfter.maxConcurrentRequests, 48);
      pass('3. GET/PUT /api/v1/config enforces loopback host and persists concurrency limits');
    }

    // 4. Network tunnel state, custom-https validation, start/stop, and remote proxy header confinement
    {
      const netGet = await fetch(`${baseUrl}/api/v1/network`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(netGet.status, 200);
      const netData = (await netGet.json()).data;
      assert.equal(netData.tunnelEnabled, false);

      const badStart = await fetch(`${baseUrl}/api/v1/network/tunnel/start`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ provider: 'custom-https', customTunnelUrl: 'http://insecure.example.com' }),
      });
      assert.equal(badStart.status, 400);

      const okStart = await fetch(`${baseUrl}/api/v1/network/tunnel/start`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ provider: 'custom-https', customTunnelUrl: 'https://bridge.example.com' }),
      });
      assert.equal(okStart.status, 200);
      const startedBody = (await okStart.json()).data;
      assert.equal(startedBody.tunnelEnabled, true);
      assert.equal(startedBody.tunnelStatus, 'connected');
      assert.equal(startedBody.tunnelEndpoint, 'https://bridge.example.com');

      // Forwarded proxy requests to /api/v1/* must be strictly blocked with 403
      const blockedHealth = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { 'x-forwarded-host': 'chatgpt.com' },
      });
      assert.equal(blockedHealth.status, 403);
      assert.equal((await blockedHealth.json()).error.code, 'PERMISSION_DENIED');

      // Unauthenticated remote /mcp must return 401 + WWW-Authenticate header
      const unauthRemoteMcp = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-host': 'chatgpt.com' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 201, method: 'ping' }),
      });
      assert.equal(unauthRemoteMcp.status, 401);
      assert.ok((unauthRemoteMcp.headers.get('www-authenticate') || '').includes('Bearer realm="Hostline MCP"'));

      // Authenticated remote /mcp must succeed
      const authRemoteMcp = await mcpCall(
        claudeToken,
        202,
        'tools/call',
        { name: 'sys.snapshot', arguments: {} },
        { 'x-forwarded-host': 'chatgpt.com' }
      );
      assert.equal(authRemoteMcp.status, 200);
      assert.equal(authRemoteMcp.json.result.isError, false);

      const stopRes = await fetch(`${baseUrl}/api/v1/network/tunnel/stop`, {
        method: 'POST',
        headers: opHeaders(),
      });
      assert.equal(stopRes.status, 200);
      assert.equal((await stopRes.json()).data.tunnelEnabled, false);
      pass('4. HTTPS tunnel lifecycle & remote /mcp-only proxy isolation work end-to-end');
    }

    // 5. Paginated fs.list_directory & chunked fs.read_file
    {
      const page1 = await mcpCall(claudeToken, 301, 'tools/call', {
        name: 'fs.list_directory',
        arguments: { path: primaryRoot, limit: 5, cursor: '0' },
      });
      const p1Data = JSON.parse(page1.json.result.content[0].text);
      assert.equal(p1Data.entries.length, 5);
      assert.equal(p1Data.nextCursor, '5');
      assert.ok(p1Data.totalCount >= 16);

      const page2 = await mcpCall(claudeToken, 302, 'tools/call', {
        name: 'fs.list_directory',
        arguments: { path: primaryRoot, limit: 5, cursor: p1Data.nextCursor },
      });
      const p2Data = JSON.parse(page2.json.result.content[0].text);
      assert.equal(p2Data.entries.length, 5);
      assert.equal(p2Data.nextCursor, '10');

      const chunk1 = await mcpCall(claudeToken, 303, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(primaryRoot, 'chunked.txt'), offsetBytes: 0, maxBytes: 10 },
      });
      const c1 = JSON.parse(chunk1.json.result.content[0].text);
      assert.equal(c1.content, '0123456789');
      assert.equal(c1.truncated, true);

      const chunk2 = await mcpCall(claudeToken, 304, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(primaryRoot, 'chunked.txt'), offsetBytes: 10, maxBytes: 10 },
      });
      const c2 = JSON.parse(chunk2.json.result.content[0].text);
      assert.equal(c2.content, 'ABCDEFGHIJ');
      assert.equal(c2.offsetBytes, 10);
      pass('5. paginated fs.list_directory and offsetBytes/maxBytes chunked fs.read_file succeed');
    }

    // 6. High-concurrency multi-client burst (30 simultaneous calls)
    {
      const burst = Array.from({ length: 30 }, (_, idx) => {
        if (idx % 2 === 0) {
          return mcpCall(claudeToken, 400 + idx, 'tools/call', { name: 'sys.snapshot', arguments: {} });
        }
        return mcpCall(claudeToken, 400 + idx, 'tools/call', {
          name: 'fs.list_directory',
          arguments: { path: primaryRoot, limit: 10 },
        });
      });
      const responses = await Promise.all(burst);
      for (const item of responses) {
        assert.equal(item.status, 200);
        assert.equal(item.json.result.isError, false);
      }
      pass('6. 30 simultaneous multi-client MCP requests complete cleanly under concurrency scheduler');
    }

    console.log(`\nAll ${results.length} Hostline advanced control & concurrency tests passed.`);
  } finally {
    await agent.stop();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('\nAdvanced controls test FAILED:', err);
  process.exit(1);
});
