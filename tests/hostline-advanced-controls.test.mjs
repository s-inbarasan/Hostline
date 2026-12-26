#!/usr/bin/env node
/**
 * Hostline v0.5.0 Advanced Controls, Write-Auth, Tunnel Isolation, Pagination & Concurrency Test Suite.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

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

      // Unsupported providers must be rejected cleanly
      const badProvider = await fetch(`${baseUrl}/api/v1/network/tunnel/start`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ provider: 'cloudflare-named', customTunnelUrl: 'https://127.0.0.1:1' }),
      });
      assert.equal(badProvider.status, 400);

      const badPatchProvider = await fetch(`${baseUrl}/api/v1/network/tunnel`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ tunnelProvider: 'wireguard-peer' }),
      });
      assert.equal(badPatchProvider.status, 400);

      // Unreachable custom HTTPS endpoint must FAIL honestly (never fake connected)
      const unreachableStart = await fetch(`${baseUrl}/api/v1/network/tunnel/start`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ provider: 'custom-https', customTunnelUrl: 'https://127.0.0.1:1' }),
      });
      assert.equal(unreachableStart.status, 502);
      const unreachableJson = await unreachableStart.json();
      assert.equal(unreachableJson.error.code, 'TUNNEL_UNREACHABLE');
      assert.equal(unreachableJson.error.details.tunnelEnabled, false);
      assert.equal(unreachableJson.error.details.tunnelStatus, 'failed');
      assert.ok(unreachableJson.error.details.tunnelLastCheckedAt);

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
      const stopData = (await stopRes.json()).data;
      assert.equal(stopData.tunnelEnabled, false);
      assert.equal(stopData.tunnelStatus, 'stopped');
      pass('4. HTTPS tunnel rejects unsupported providers, probes custom-https honestly, and isolates remote /mcp');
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

    // 7. Strict per-client root isolation (POST & PATCH clientIds)
    {
      const isolatedDir = path.join(tmpRoot, 'isolated-claude-only');
      fs.mkdirSync(isolatedDir, { recursive: true });
      fs.writeFileSync(path.join(isolatedDir, 'secret.txt'), 'claude-only', 'utf8');

      const codexToken = clientTokens['codex-cli'];
      const chatgptToken = clientTokens['chatgpt-desktop'];

      const addIso = await fetch(`${baseUrl}/api/v1/roots`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({
          path: isolatedDir,
          label: 'Claude Private',
          access: 'read-only',
          clientIds: ['claude-desktop'],
        }),
      });
      assert.equal(addIso.status, 201);
      const isoRootId = (await addIso.json()).data.id;

      // Allowed for claude-desktop
      const claudeRead = await mcpCall(claudeToken, 501, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(isolatedDir, 'secret.txt') },
      });
      assert.equal(claudeRead.json.result.isError, false);

      // Strictly blocked for codex-cli and chatgpt-desktop
      const codexRead = await mcpCall(codexToken, 502, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(isolatedDir, 'secret.txt') },
      });
      assert.equal(codexRead.json.result.isError, true);
      assert.equal(JSON.parse(codexRead.json.result.content[0].text).code, 'PATH_OUTSIDE_ALLOWLIST');

      const chatgptRead = await mcpCall(chatgptToken, 503, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(isolatedDir, 'secret.txt') },
      });
      assert.equal(chatgptRead.json.result.isError, true);
      assert.equal(JSON.parse(chatgptRead.json.result.content[0].text).code, 'PATH_OUTSIDE_ALLOWLIST');

      // PATCH swaps grant exclusively to codex-cli
      const swapRes = await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(isoRootId)}`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ clientIds: ['codex-cli'] }),
      });
      assert.equal(swapRes.status, 200);

      const codexReadAfter = await mcpCall(codexToken, 504, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(isolatedDir, 'secret.txt') },
      });
      assert.equal(codexReadAfter.json.result.isError, false);

      const claudeReadAfter = await mcpCall(claudeToken, 505, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(isolatedDir, 'secret.txt') },
      });
      assert.equal(claudeReadAfter.json.result.isError, true);
      assert.equal(JSON.parse(claudeReadAfter.json.result.content[0].text).code, 'PATH_OUTSIDE_ALLOWLIST');

      await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(isoRootId)}`, {
        method: 'DELETE',
        headers: opHeaders(),
      });
      pass('7. per-client folder isolation strictly enforces POST/PATCH clientIds across MCP clients');
    }

    // 8. Honest SystemSnapshot and StorageVolume telemetry contract
    {
      const sysRes = await fetch(`${baseUrl}/api/v1/system`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(sysRes.status, 200);
      const sys = (await sysRes.json()).data;
      assert.ok(typeof sys.osBuild === 'string' && sys.osBuild.length > 0);
      assert.ok(Number.isInteger(sys.cpuCoresLogical) && sys.cpuCoresLogical > 0);
      assert.equal(sys.cpuCoresPhysical, null);
      assert.ok(sys.cpuUsagePercent === null || typeof sys.cpuUsagePercent === 'number');
      assert.ok(typeof sys.windowsUser === 'string' && sys.windowsUser.length > 0);
      assert.ok(sys.elevationState === 'standard' || sys.elevationState === 'elevated');
      assert.equal(sys.agentVersion, '0.5.0');
      assert.ok(typeof sys.kernelVersion === 'string' && sys.kernelVersion.length > 0 && !/^v\d+\.\d+\.\d+$/.test(sys.kernelVersion));
      assert.ok(Array.isArray(sys.detectedRuntimes));
      for (const rt of sys.detectedRuntimes) {
        assert.equal(typeof rt, 'object');
        assert.equal(typeof rt.id, 'string');
        assert.equal(typeof rt.name, 'string');
        assert.equal(typeof rt.available, 'boolean');
        assert.equal(typeof rt.optional, 'boolean');
      }
      assert.ok(typeof sys.collectedAt === 'string');

      const volRes = await fetch(`${baseUrl}/api/v1/storage/volumes`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(volRes.status, 200);
      const vols = (await volRes.json()).data;
      assert.ok(Array.isArray(vols) && vols.length > 0);
      assert.equal(vols[0].healthStatus, 'Unknown');
      assert.equal(vols[0].bitLockerEnabled, null);
      assert.equal(vols[0].readSpeedMBps, null);
      assert.equal(vols[0].writeSpeedMBps, null);
      pass('8. GET /api/v1/system and /api/v1/storage/volumes return honest nullable/Unknown telemetry');
    }

    // 9. One-time pairing code exchange (--create-pairing-code + POST /api/v1/auth/pair)
    {
      const gen = spawnSync(process.execPath, [AGENT_SCRIPT, '--data-dir', dataDir, '--create-pairing-code'], {
        encoding: 'utf8',
      });
      assert.equal(gen.status, 0);
      const code = gen.stdout.trim();
      assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);

      // Reject wrong code
      const badPair = await fetch(`${baseUrl}/api/v1/auth/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'ZZZZ-ZZZZ' }),
      });
      assert.equal(badPair.status, 401);

      // Valid code succeeds once
      const okPair = await fetch(`${baseUrl}/api/v1/auth/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      assert.equal(okPair.status, 200);
      const pairData = (await okPair.json()).data;
      assert.equal(pairData.operatorToken, operatorToken);
      assert.equal(pairData.csrfToken, csrfToken);

      // Reuse must fail
      const reusePair = await fetch(`${baseUrl}/api/v1/auth/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      assert.equal(reusePair.status, 401);

      // Remote forwarded pair must be blocked
      const remotePair = await fetch(`${baseUrl}/api/v1/auth/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-host': 'chatgpt.com' },
        body: JSON.stringify({ code }),
      });
      assert.equal(remotePair.status, 403);
      pass('9. one-time pairing code works once on loopback and blocks reuse or remote access');
    }

    // 10. Loopback static serving & traversal guard (when dist/index.html is built)
    if (fs.existsSync(path.resolve('dist/index.html'))) {
      const liveHtml = await fetch(`${baseUrl}/live`);
      assert.equal(liveHtml.status, 200);
      assert.ok((liveHtml.headers.get('content-type') || '').includes('text/html'));

      const remoteLive = await fetch(`${baseUrl}/live`, {
        headers: { 'x-forwarded-host': 'chatgpt.com' },
      });
      assert.equal(remoteLive.status, 403);

      const traversal = await fetch(`${baseUrl}/..%2f..%2fpackage.json`);
      assert.ok(traversal.status === 400 || traversal.status === 403 || traversal.status === 401);
      pass('10. loopback agent serves built dist/ SPA routes and blocks traversal/remote access');
    } else {
      pass('10. (skipped static HTML assertion because dist/index.html is not built yet)');
    }

    // 11. Tunnel reachability check, log view clear, and client root reconciliation
    {
      const chkRes = await fetch(`${baseUrl}/api/v1/network/tunnel/check`, {
        method: 'POST',
        headers: opHeaders(),
      });
      assert.equal(chkRes.status, 200);
      const chk = (await chkRes.json()).data;
      assert.equal(chk.tunnelReachable, false);
      assert.equal(chk.tunnelLatencyMs, null);

      const clearRes = await fetch(`${baseUrl}/api/v1/logs/clear`, {
        method: 'POST',
        headers: opHeaders(),
      });
      assert.equal(clearRes.status, 200);
      const logsAfter = (await (await fetch(`${baseUrl}/api/v1/logs`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      })).json()).data;
      assert.equal(logsAfter.length, 1);
      assert.ok(logsAfter[0].message.includes('audit.jsonl preserved'));

      // Verify POST /api/v1/mcp/clients reconciles allowedRootIds cleanly
      const recDir = path.join(tmpRoot, 'reconcile-root');
      fs.mkdirSync(recDir, { recursive: true });
      const addRec = await fetch(`${baseUrl}/api/v1/roots`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ path: recDir, label: 'ReconcileRoot', access: 'read-only' }),
      });
      assert.equal(addRec.status, 201);
      const recRootId = (await addRec.json()).data.id;

      const createCli = await fetch(`${baseUrl}/api/v1/mcp/clients`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({
          displayName: 'ReconcileTestClient',
          vendor: 'custom',
          allowedToolCategories: ['filesystem'],
          allowedRootIds: [recRootId],
        }),
      });
      assert.equal(createCli.status, 201);
      const created = (await createCli.json()).data.client;
      assert.ok(created.allowedRootIds.includes(recRootId));

      await fetch(`${baseUrl}/api/v1/roots/${encodeURIComponent(recRootId)}`, {
        method: 'DELETE',
        headers: opHeaders(),
      });
      pass('11. tunnel reachability check, log view clear, and POST client root reconciliation pass');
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
