#!/usr/bin/env node
/**
 * Hostline v0.5.0 End-to-End & Adversarial MCP Integration Test Suite.
 * Spawns `agent/hostline-agent.mjs` on ephemeral loopback ports in temp directories
 * and verifies:
 * - Auth, CSRF, Origin policy, unforgeable self-test nonce
 * - MCP Streamable HTTP (2025-11-05): POST, GET SSE (406/200), DELETE, negotiation,
 *   generic notifications (202), malformed JSON (400 -32700), strict Mcp-Session-Id (404)
 * - Filesystem security: allowlist confinement, traversal, ADS, UNC, symlinks,
 *   TOCTOU symlink-swap during pending approval, exclusive atomic writes, rename
 * - Terminal execution security: empty default allowlist, shell interpreter rejection,
 *   explicit allowlist with shell: false (literal args), exact approval details,
 *   output truncation, timeout and process-tree termination
 * - Credential lifecycle: rotation, revocation, expiration, persistence across restart,
 *   vault-only default startup (no silent plaintext duplicate), and secret redaction
 *   across audit.jsonl, agent.log, vault.dpapi.json, and API responses
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const AGENT_SCRIPT = path.resolve('agent/hostline-agent.mjs');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hostline-mcp-test-'));
const dataDir = path.join(tmpRoot, 'data');
const allowRoot = path.join(tmpRoot, 'workspace');
const outsideDir = path.join(tmpRoot, 'outside');
const tokenFile = path.join(tmpRoot, 'credentials.json');
const tokenFileRestart = path.join(tmpRoot, 'credentials-restart.json');

fs.mkdirSync(allowRoot, { recursive: true });
fs.mkdirSync(outsideDir, { recursive: true });
fs.writeFileSync(path.join(allowRoot, 'hello.txt'), 'hostline test file\n', 'utf8');
fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'do not touch\n', 'utf8');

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
          // Wait until atomic write completes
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

function spawnAgent(extraArgs, targetTokenFile) {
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
      allowRoot,
      '--token-file',
      targetTokenFile,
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

async function waitForPendingApproval(baseUrl, operatorToken, predicate, timeoutMs = 4000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const res = await fetch(`${baseUrl}/api/v1/approvals`, {
      headers: { Authorization: `Bearer ${operatorToken}` },
    });
    const body = await res.json();
    const match = Array.isArray(body.data) ? body.data.find((a) => a.status === 'pending' && predicate(a)) : null;
    if (match) return match;
    await new Promise((r) => setTimeout(r, 35));
  }
  return null;
}

async function runTests() {
  const results = [];
  const pass = (name) => {
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  };

  let agent = spawnAgent([], tokenFile);

  try {
    const creds = await waitForFile(tokenFile);
    const { baseUrl, mcpEndpoint, operatorToken, csrfToken, clientTokens } = creds;
    const claudeToken = clientTokens['claude-desktop'];
    const codexToken = clientTokens['codex-cli']; // Allowed: system, filesystem (NOT terminal)
    const chatgptToken = clientTokens['chatgpt-desktop'];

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

    // 1. Health endpoint
    {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      const body = await res.json();
      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.data.status, 'healthy');
      assert.equal(body.data.version, '0.5.0');
      assert.equal(body.data.protocolVersion, '2025-11-05');
      const polRes = await fetch(`${baseUrl}/api/v1/security/policy`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(polRes.status, 200);
      const polBody = await polRes.json();
      assert.equal(polBody.data.plaintextCredentialsExported, true, 'Opt-in --token-file run must report plaintextCredentialsExported: true');
      pass('1. health and security/policy endpoints report v0.5.0 healthy status and honest plaintext export flag');
    }

    // 2. Unauthenticated rejections
    {
      const r1 = await fetch(`${baseUrl}/api/v1/mcp/clients`);
      assert.equal(r1.status, 401);
      const r2 = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      });
      assert.equal(r2.status, 401);
      pass('2. unauthenticated dashboard and /mcp requests are rejected with 401');
    }

    // 3. Disallowed Origin rejected with 403
    {
      const res = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, 'ORIGIN_REJECTED');
      pass('3. disallowed browser Origin is rejected with 403 ORIGIN_REJECTED');
    }

    // 4. Missing CSRF rejected on state-changing operator endpoint
    {
      const res = await fetch(`${baseUrl}/api/v1/mcp/clients/claude-desktop/test`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, 'CSRF_INVALID');
      pass('4. mutation without X-Hostline-CSRF is rejected with 403 CSRF_INVALID');
    }

    // 5. Real MCP self-test does NOT falsely mark externalClientVerified
    {
      const testRes = await fetch(`${baseUrl}/api/v1/mcp/clients/claude-desktop/test`, {
        method: 'POST',
        headers: opHeaders(),
      });
      const testBody = await testRes.json();
      assert.equal(testBody.ok, true);
      assert.equal(testBody.data.agentHealthy, true);
      assert.equal(testBody.data.reachable, true);
      assert.equal(testBody.data.authValid, true);
      assert.equal(testBody.data.handshakeOk, true);
      assert.equal(testBody.data.externalClientVerified, false, 'Self-test must not fake external client verification');
      assert.ok(testBody.data.toolsDiscovered.includes('fs.list_directory'));
      assert.ok(testBody.data.resourcesDiscovered.includes('hostline://setup/walkthrough'));
      pass('5. real MCP self-test verifies endpoint/auth/tools without faking externalClientVerified');
    }

    // 6. Real MCP initialize handshake (with spoofed X-Hostline-Self-Test: 1 rejected!)
    {
      const { status, headers, json } = await mcpCall(
        claudeToken,
        1,
        'initialize',
        {
          protocolVersion: '2025-11-05',
          clientInfo: { name: 'test-client', version: '1.0.0' },
          capabilities: {},
        },
        { 'X-Hostline-Self-Test': '1' }
      );
      assert.equal(status, 200);
      assert.ok(headers.get('mcp-session-id'));
      assert.equal(json.result.serverInfo.name, 'hostline-windows-agent');
      assert.equal(json.result.serverInfo.websiteUrl, 'https://hostline.vercel.app/');
      assert.ok(Array.isArray(json.result.serverInfo.icons) && json.result.serverInfo.icons.length >= 2);
      assert.equal(json.result.capabilities.resources.listChanged, false);

      const clientsRes = await fetch(`${baseUrl}/api/v1/mcp/clients`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      const clientsBody = await clientsRes.json();
      const claude = clientsBody.data.find((c) => c.clientId === 'claude-desktop');
      assert.equal(claude.externalClientVerified, true, 'Spoofed self-test header must not hide real initialize');
      assert.ok(claude.lastExternalInitializeAt);
      pass('6. MCP initialize returns identity/icons and ignores spoofed X-Hostline-Self-Test header');
    }

    // 7. Tool discovery, resources, and MCP App card
    {
      const t = await mcpCall(claudeToken, 2, 'tools/list');
      assert.equal(t.status, 200);
      const names = t.json.result.tools.map((tool) => tool.name);
      assert.ok(names.includes('sys.snapshot'));
      assert.ok(names.includes('fs.list_directory'));
      assert.ok(names.includes('fs.write_file'));
      assert.ok(names.includes('fs.rename_entry'));
      assert.ok(names.includes('term.exec'));

      const r = await mcpCall(claudeToken, 3, 'resources/list');
      assert.ok(r.json.result.resources.some((res) => res.uri === 'hostline://setup/walkthrough'));
      assert.ok(r.json.result.resources.some((res) => res.uri === 'hostline://policy/summary'));

      const w = await mcpCall(claudeToken, 4, 'resources/read', { uri: 'hostline://setup/walkthrough' });
      assert.ok(w.json.result.contents[0].text.includes('Hostline Setup Walkthrough'));

      const appCard = await mcpCall(claudeToken, 5, 'resources/read', { uri: 'hostline://apps/setup-card' });
      assert.equal(appCard.json.result.contents[0].mimeType, 'text/html;profile=mcp-app');
      assert.ok(appCard.json.result.contents[0].text.includes('Hostline Local MCP Agent'));
      pass('7. MCP tools/list, resources/list, walkthrough markdown, and MCP App card succeed');
    }

    // 8. Safe read tool calls succeed inside allowlist
    {
      const snap = await mcpCall(claudeToken, 6, 'tools/call', { name: 'sys.snapshot', arguments: {} });
      assert.equal(snap.json.result.isError, false);
      const snapData = JSON.parse(snap.json.result.content[0].text);
      assert.equal(snapData.agentVersion, '0.5.0');

      const ls = await mcpCall(claudeToken, 7, 'tools/call', {
        name: 'fs.list_directory',
        arguments: { path: allowRoot },
      });
      assert.equal(ls.json.result.isError, false);
      const lsData = JSON.parse(ls.json.result.content[0].text);
      assert.ok(lsData.entries.some((e) => e.name === 'hello.txt'));
      pass('8. safe read tools (sys.snapshot, fs.list_directory) execute inside allowlist');
    }

    // 9. Path traversal, ADS, and UNC paths blocked
    {
      const cases = [
        path.join(allowRoot, '..', 'outside', 'secret.txt'),
        path.join(allowRoot, 'hello.txt:ads-stream'),
        '\\\\evil-server\\share\\payload.txt',
      ];
      for (const badPath of cases) {
        const res = await mcpCall(claudeToken, 8, 'tools/call', {
          name: 'fs.read_file',
          arguments: { path: badPath },
        });
        assert.equal(res.json.result.isError, true);
        const payload = JSON.parse(res.json.result.content[0].text);
        assert.equal(payload.code, 'PATH_OUTSIDE_ALLOWLIST', `Expected PATH_OUTSIDE_ALLOWLIST for ${badPath}`);
      }
      pass('9. path traversal, ADS, and UNC paths are denied with PATH_OUTSIDE_ALLOWLIST');
    }

    // 10. Symlink escape blocked on read & delete (POSIX symlink test)
    {
      const linkPath = path.join(allowRoot, 'evil-link.txt');
      fs.symlinkSync(path.join(outsideDir, 'secret.txt'), linkPath);

      const readSym = await mcpCall(claudeToken, 10, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: linkPath },
      });
      assert.equal(readSym.json.result.isError, true);
      assert.equal(JSON.parse(readSym.json.result.content[0].text).code, 'SYMLINK_FORBIDDEN');

      const delSym = await mcpCall(claudeToken, 11, 'tools/call', {
        name: 'fs.delete_entry',
        arguments: { path: linkPath },
      });
      assert.equal(delSym.json.result.isError, true);
      assert.equal(JSON.parse(delSym.json.result.content[0].text).code, 'SYMLINK_FORBIDDEN');

      fs.unlinkSync(linkPath);
      pass('10. symlink escapes are rejected on read and delete with SYMLINK_FORBIDDEN');
    }

    // 11. Out-of-scope tool denied for Codex client (no terminal category)
    {
      const deniedScope = await mcpCall(codexToken, 12, 'tools/call', {
        name: 'term.exec',
        arguments: { executable: process.execPath, args: ['-v'] },
      });
      assert.equal(deniedScope.json.result.isError, true);
      const payload = JSON.parse(deniedScope.json.result.content[0].text);
      assert.equal(payload.code, 'PERMISSION_DENIED');
      pass('11. out-of-scope tool call is denied with PERMISSION_DENIED');
    }

    // 12. Shell interpreter blocked AND unallowlisted binary blocked by default empty allowlist
    {
      const shellBlocked = await mcpCall(claudeToken, 13, 'tools/call', {
        name: 'term.exec',
        arguments: { executable: 'bash', args: ['-c', 'echo hi'] },
      });
      assert.equal(shellBlocked.json.result.isError, true);
      assert.equal(JSON.parse(shellBlocked.json.result.content[0].text).code, 'COMMAND_POLICY_BLOCKED');

      const notAllowlisted = await mcpCall(claudeToken, 14, 'tools/call', {
        name: 'term.exec',
        arguments: { executable: process.execPath, args: ['-v'] },
      });
      assert.equal(notAllowlisted.json.result.isError, true);
      assert.equal(JSON.parse(notAllowlisted.json.result.content[0].text).code, 'EXECUTABLE_NOT_ALLOWLISTED');
      pass('12. shell interpreter blocked (COMMAND_POLICY_BLOCKED) and unallowlisted executable blocked (EXECUTABLE_NOT_ALLOWLISTED)');
    }

    // 13. Live SSE + approval-gated atomic write (APPROVED) + reconnect replay
    {
      const sseController = new AbortController();
      const sseRes = await fetch(`${baseUrl}/api/v1/events`, {
        headers: { Authorization: `Bearer ${operatorToken}`, Accept: 'text/event-stream' },
        signal: sseController.signal,
      });
      assert.equal(sseRes.status, 200);
      const reader = sseRes.body.getReader();
      const decoder = new TextDecoder();
      let receivedApprovalEvent = null;
      let lastEventId = null;

      const sseReaderTask = (async () => {
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() || '';
          for (const frame of frames) {
            const idLine = frame.split('\n').find((l) => l.startsWith('id: '));
            const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
            if (idLine) lastEventId = idLine.slice(4).trim();
            if (dataLine) {
              const evt = JSON.parse(dataLine.slice(6));
              if (evt.type === 'approval.requested') {
                receivedApprovalEvent = evt;
                return;
              }
            }
          }
        }
      })();

      const approvedPath = path.join(allowRoot, 'approved-note.txt');
      const writePromise = mcpCall(claudeToken, 15, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: approvedPath, content: 'approved content' },
      });

      await Promise.race([
        sseReaderTask,
        new Promise((_, reject) => setTimeout(() => reject(new Error('SSE approval.requested timed out')), 4000)),
      ]);
      assert.ok(receivedApprovalEvent?.payload?.approvalId);
      assert.equal(fs.existsSync(approvedPath), false);

      const decisionRes = await fetch(
        `${baseUrl}/api/v1/approvals/${receivedApprovalEvent.payload.approvalId}/decision`,
        {
          method: 'POST',
          headers: opHeaders(),
          body: JSON.stringify({ decision: 'approve', note: 'Reviewed by test' }),
        }
      );
      assert.equal(decisionRes.status, 200);

      const writeOutcome = await writePromise;
      assert.equal(writeOutcome.json.result.isError, false);
      const writeData = JSON.parse(writeOutcome.json.result.content[0].text);
      assert.equal(writeData.mode, 'atomic-replace');
      assert.equal(fs.readFileSync(approvedPath, 'utf8'), 'approved content');
      sseController.abort();

      // Reconnect replay
      const replayController = new AbortController();
      const replayRes = await fetch(`${baseUrl}/api/v1/events`, {
        headers: {
          Authorization: `Bearer ${operatorToken}`,
          Accept: 'text/event-stream',
          'Last-Event-ID': String(Math.max(0, Number(lastEventId) - 1)),
        },
        signal: replayController.signal,
      });
      const rReader = replayRes.body.getReader();
      const chunk = await rReader.read();
      const replayedText = decoder.decode(chunk.value || new Uint8Array());
      assert.ok(replayedText.includes('approval.requested') || replayedText.includes('approval.resolved'));
      replayController.abort();

      pass('13. approval-gated atomic write waits for SSE approval and replays on reconnect');
    }

    // 14. Exclusive create rejects existing file with CONFLICT
    {
      const existingPath = path.join(allowRoot, 'approved-note.txt');
      const writePromise = mcpCall(claudeToken, 16, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: existingPath, content: 'overwrite attempt', exclusive: true },
      });
      const pending = await waitForPendingApproval(baseUrl, operatorToken, (a) => a.targetSummary.includes('approved-note.txt'));
      assert.ok(pending);
      await fetch(`${baseUrl}/api/v1/approvals/${pending.approvalId}/decision`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ decision: 'approve' }),
      });
      const out = await writePromise;
      assert.equal(out.json.result.isError, true);
      assert.equal(JSON.parse(out.json.result.content[0].text).code, 'CONFLICT');
      assert.equal(fs.readFileSync(existingPath, 'utf8'), 'approved content');
      pass('14. exclusive fs.write_file rejects existing file with CONFLICT without modifying it');
    }

    // 15. ADVERSARIAL TOCTOU race: target swapped to symlink WHILE approval is pending
    {
      const racePath = path.join(allowRoot, 'toctou-target.txt');
      fs.writeFileSync(racePath, 'initial regular file\n', 'utf8');
      const secretFile = path.join(outsideDir, 'secret.txt');
      const secretBefore = fs.readFileSync(secretFile, 'utf8');

      const writePromise = mcpCall(claudeToken, 17, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: racePath, content: 'OVERWRITTEN BY TOCTOU ATTACK' },
      });

      const pending = await waitForPendingApproval(baseUrl, operatorToken, (a) => a.targetSummary.includes('toctou-target.txt'));
      assert.ok(pending, 'Expected pending approval for TOCTOU test');

      // Attacker swaps the regular file for a symlink pointing outside allowlist during approval window
      fs.unlinkSync(racePath);
      fs.symlinkSync(secretFile, racePath);

      // Operator approves based on the original safe path check
      const approveRes = await fetch(`${baseUrl}/api/v1/approvals/${pending.approvalId}/decision`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ decision: 'approve', note: 'Approved before symlink swap detected' }),
      });
      assert.equal(approveRes.status, 200);

      const writeOutcome = await writePromise;
      assert.equal(writeOutcome.json.result.isError, true);
      const errData = JSON.parse(writeOutcome.json.result.content[0].text);
      assert.equal(errData.code, 'SYMLINK_FORBIDDEN');
      assert.equal(fs.readFileSync(secretFile, 'utf8'), secretBefore, 'Outside secret must remain untouched');
      fs.unlinkSync(racePath);
      pass('15. TOCTOU symlink substitution during pending approval is blocked with SYMLINK_FORBIDDEN');
    }

    // 16. Denied approval & operator cancellation
    {
      const deniedPath = path.join(allowRoot, 'denied-note.txt');
      const denyPromise = mcpCall(claudeToken, 18, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: deniedPath, content: 'never' },
      });
      const pendingDeny = await waitForPendingApproval(baseUrl, operatorToken, (a) => a.targetSummary.includes('denied-note.txt'));
      assert.ok(pendingDeny);
      await fetch(`${baseUrl}/api/v1/approvals/${pendingDeny.approvalId}/decision`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ decision: 'deny' }),
      });
      const denyOut = await denyPromise;
      assert.equal(JSON.parse(denyOut.json.result.content[0].text).code, 'APPROVAL_DENIED');
      assert.equal(fs.existsSync(deniedPath), false);

      const cancelPath = path.join(allowRoot, 'cancelled-note.txt');
      const cancelPromise = mcpCall(claudeToken, 19, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: cancelPath, content: 'cancelled' },
      });
      const pendingCancel = await waitForPendingApproval(baseUrl, operatorToken, (a) => a.targetSummary.includes('cancelled-note.txt'));
      assert.ok(pendingCancel);
      await fetch(`${baseUrl}/api/v1/mcp/activity/${pendingCancel.requestId}/cancel`, {
        method: 'POST',
        headers: opHeaders(),
      });
      const cancelOut = await cancelPromise;
      assert.equal(JSON.parse(cancelOut.json.result.content[0].text).code, 'CANCELLED');
      assert.equal(fs.existsSync(cancelPath), false);
      pass('16. denied approval returns APPROVAL_DENIED and operator cancel returns CANCELLED');
    }

    // 17. Approval-gated fs.rename_entry inside allowlist & blocks outside destination
    {
      const src = path.join(allowRoot, 'rename-src.txt');
      const dst = path.join(allowRoot, 'rename-dst.txt');
      fs.writeFileSync(src, 'movable', 'utf8');

      const badRename = await mcpCall(claudeToken, 20, 'tools/call', {
        name: 'fs.rename_entry',
        arguments: { sourcePath: src, destinationPath: path.join(outsideDir, 'escaped.txt') },
      });
      assert.equal(JSON.parse(badRename.json.result.content[0].text).code, 'PATH_OUTSIDE_ALLOWLIST');

      const okPromise = mcpCall(claudeToken, 21, 'tools/call', {
        name: 'fs.rename_entry',
        arguments: { sourcePath: src, destinationPath: dst },
      });
      const pending = await waitForPendingApproval(baseUrl, operatorToken, (a) => a.toolName === 'fs.rename_entry');
      assert.ok(pending?.details?.destinationPath?.endsWith('rename-dst.txt'));
      await fetch(`${baseUrl}/api/v1/approvals/${pending.approvalId}/decision`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ decision: 'approve' }),
      });
      const okOut = await okPromise;
      assert.equal(okOut.json.result.isError, false);
      assert.equal(fs.existsSync(src), false);
      assert.equal(fs.readFileSync(dst, 'utf8'), 'movable');
      pass('17. approval-gated fs.rename_entry allows inside-root move and blocks outside escape');
    }

    // 18. Streamable HTTP compatibility: GET 406/200, notification 202, malformed JSON 400, negotiation, DELETE 404
    {
      const getNoAccept = await fetch(mcpEndpoint, {
        method: 'GET',
        headers: { Authorization: `Bearer ${claudeToken}`, Accept: 'application/json' },
      });
      assert.equal(getNoAccept.status, 406);

      const badJsonRes = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${claudeToken}`, 'Content-Type': 'application/json' },
        body: '{not valid json',
      });
      assert.equal(badJsonRes.status, 400);
      const badJsonBody = await badJsonRes.json();
      assert.equal(badJsonBody.error.code, -32700);

      const notifRes = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${claudeToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/ping', params: {} }),
      });
      assert.equal(notifRes.status, 202);
      assert.equal((await notifRes.text()).length, 0);

      const neg = await mcpCall(claudeToken, 22, 'initialize', {
        protocolVersion: '2025-06-18',
        clientInfo: { name: 'legacy-rev-client', version: '1.0' },
        capabilities: {},
      });
      assert.equal(neg.json.result.protocolVersion, '2025-06-18');
      const sid = neg.headers.get('mcp-session-id');

      const sseCtrl = new AbortController();
      const getSse = await fetch(mcpEndpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${claudeToken}`,
          Accept: 'text/event-stream',
          'Mcp-Session-Id': sid,
        },
        signal: sseCtrl.signal,
      });
      assert.equal(getSse.status, 200);
      assert.ok(getSse.headers.get('content-type')?.includes('text/event-stream'));
      sseCtrl.abort();

      const delRes = await fetch(mcpEndpoint, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${claudeToken}`, 'Mcp-Session-Id': sid },
      });
      assert.equal(delRes.status, 200);

      const afterDel = await mcpCall(claudeToken, 23, 'ping', {}, { 'Mcp-Session-Id': sid });
      assert.equal(afterDel.status, 404);
      pass('18. Streamable HTTP enforces 406/200 SSE, 202 notifications, -32700 JSON, negotiation, and 404 after DELETE');
    }

    // 19. Credential lifecycle: rotation, revocation, expiry, persistence across restart, redaction
    {
      // Rotate ChatGPT token -> old token immediately rejected
      const rotRes = await fetch(`${baseUrl}/api/v1/mcp/clients/chatgpt-desktop/rotate-token`, {
        method: 'POST',
        headers: opHeaders(),
      });
      const rotBody = await rotRes.json();
      assert.equal(rotRes.status, 200);
      const newChatgptToken = rotBody.data.issuedToken;
      assert.notEqual(newChatgptToken, chatgptToken);

      const oldTokenCall = await mcpCall(chatgptToken, 24, 'ping');
      assert.equal(oldTokenCall.status, 401);
      assert.equal(oldTokenCall.json.error.code, 'AUTH_REVOKED');

      const newTokenCall = await mcpCall(newChatgptToken, 25, 'ping');
      assert.equal(newTokenCall.status, 200);

      // Expire ChatGPT token -> AUTH_EXPIRED
      await fetch(`${baseUrl}/api/v1/mcp/clients/chatgpt-desktop/expiry`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ tokenExpiresAt: '2020-01-01T00:00:00.000Z' }),
      });
      const expiredCall = await mcpCall(newChatgptToken, 26, 'ping');
      assert.equal(expiredCall.status, 401);
      assert.equal(expiredCall.json.error.code, 'AUTH_EXPIRED');

      // Revoke Codex token
      await fetch(`${baseUrl}/api/v1/mcp/clients/codex-cli/status`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ status: 'revoked' }),
      });

      // Verify zero raw secrets leak into audit.jsonl, agent.log, state.json, or GET /clients
      const auditText = fs.readFileSync(path.join(dataDir, 'audit.jsonl'), 'utf8');
      const logText = fs.readFileSync(path.join(dataDir, 'logs', 'agent.log'), 'utf8');
      const stateText = fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8');
      const clientsListText = await (
        await fetch(`${baseUrl}/api/v1/mcp/clients`, { headers: { Authorization: `Bearer ${operatorToken}` } })
      ).text();
      for (const secret of [operatorToken, csrfToken, claudeToken, codexToken, chatgptToken, newChatgptToken]) {
        assert.equal(auditText.includes(secret), false, 'Secret leaked into audit.jsonl');
        assert.equal(logText.includes(secret), false, 'Secret leaked into agent.log');
        assert.equal(stateText.includes(secret), false, 'Secret leaked into state.json');
        assert.equal(clientsListText.includes(secret), false, 'Secret leaked into GET /mcp/clients');
      }

      // Restart agent on same dataDir WITH --allow-exec and tight limits for remaining tests!
      await agent.stop();
      agent = spawnAgent(
        ['--allow-exec', process.execPath, '--command-timeout-ms', '600', '--max-output-bytes', '1024'],
        tokenFileRestart
      );
      const restarted = await waitForFile(tokenFileRestart);

      // Confirm revoked Codex & old rotated ChatGPT tokens stay invalid across restart!
      const codexAfterRestart = await fetch(restarted.mcpEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${codexToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 27, method: 'ping' }),
      });
      assert.equal(codexAfterRestart.status, 401);
      assert.equal((await codexAfterRestart.json()).error.code, 'AUTH_REVOKED');

      const oldChatgptAfterRestart = await fetch(restarted.mcpEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${chatgptToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 28, method: 'ping' }),
      });
      assert.equal(oldChatgptAfterRestart.status, 401);
      assert.equal((await oldChatgptAfterRestart.json()).error.code, 'AUTH_REVOKED');

      const expiredAfterRestart = await fetch(restarted.mcpEndpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${newChatgptToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 29, method: 'ping' }),
      });
      assert.equal(expiredAfterRestart.status, 401);
      assert.equal((await expiredAfterRestart.json()).error.code, 'AUTH_EXPIRED');

      pass('19. rotation, revocation, expiration persist across restart with zero plaintext secret leakage');

      // 20. Explicit executable allowlist: literal args (no shell interpolation), approval details, output truncation, timeout/tree kill
      const rOpHeaders = {
        Authorization: `Bearer ${restarted.operatorToken}`,
        'X-Hostline-CSRF': restarted.csrfToken,
        'Content-Type': 'application/json',
      };
      const rMcp = async (id, method, params = {}) => {
        const res = await fetch(restarted.mcpEndpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${claudeToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        });
        return res.json();
      };

      // 20a. Literal argument handling (shell injection attempt stays literal text)
      const injPromise = rMcp(30, 'tools/call', {
        name: 'term.exec',
        arguments: {
          executable: process.execPath,
          args: ['-e', 'console.log(process.argv[1])', '; echo PWNED && whoami'],
          cwd: allowRoot,
        },
      });
      const injPending = await waitForPendingApproval(
        restarted.baseUrl,
        restarted.operatorToken,
        (a) => a.toolName === 'term.exec' && a.details?.args?.includes('; echo PWNED && whoami')
      );
      assert.ok(injPending, 'Expected exact executable/args/cwd details in approval request');
      assert.equal(injPending.details.resolvedExecutable, fs.realpathSync(process.execPath));
      assert.equal(injPending.details.cwd, fs.realpathSync(allowRoot));
      await fetch(`${restarted.baseUrl}/api/v1/approvals/${injPending.approvalId}/decision`, {
        method: 'POST',
        headers: rOpHeaders,
        body: JSON.stringify({ decision: 'approve' }),
      });
      const injOut = await injPromise;
      assert.equal(injOut.result.isError, false);
      const injData = JSON.parse(injOut.result.content[0].text);
      assert.equal(injData.stdout.trim(), '; echo PWNED && whoami');

      // 20b. Output truncation limit (maxOutputBytes = 1024)
      const truncPromise = rMcp(31, 'tools/call', {
        name: 'term.exec',
        arguments: {
          executable: process.execPath,
          args: ['-e', 'process.stdout.write("A".repeat(8000))'],
          cwd: allowRoot,
        },
      });
      const truncPending = await waitForPendingApproval(
        restarted.baseUrl,
        restarted.operatorToken,
        (a) => a.toolName === 'term.exec' && a.targetSummary.includes('repeat(8000)')
      );
      assert.ok(truncPending);
      await fetch(`${restarted.baseUrl}/api/v1/approvals/${truncPending.approvalId}/decision`, {
        method: 'POST',
        headers: rOpHeaders,
        body: JSON.stringify({ decision: 'approve' }),
      });
      const truncOut = await truncPromise;
      assert.equal(truncOut.result.isError, false);
      const truncData = JSON.parse(truncOut.result.content[0].text);
      assert.equal(truncData.truncated, true);
      assert.ok(Buffer.byteLength(truncData.stdout, 'utf8') <= 1024);

      // 20c. Timeout & process-tree kill (commandTimeoutMs = 600)
      const hangPromise = rMcp(32, 'tools/call', {
        name: 'term.exec',
        arguments: {
          executable: process.execPath,
          args: ['-e', 'setInterval(() => {}, 1000)'],
          cwd: allowRoot,
        },
      });
      const hangPending = await waitForPendingApproval(
        restarted.baseUrl,
        restarted.operatorToken,
        (a) => a.toolName === 'term.exec' && a.targetSummary.includes('setInterval')
      );
      assert.ok(hangPending);
      await fetch(`${restarted.baseUrl}/api/v1/approvals/${hangPending.approvalId}/decision`, {
        method: 'POST',
        headers: rOpHeaders,
        body: JSON.stringify({ decision: 'approve' }),
      });
      const hangOut = await hangPromise;
      assert.equal(hangOut.result.isError, true);
      assert.equal(JSON.parse(hangOut.result.content[0].text).code, 'TIMEOUT');

      pass('20. allowlisted term.exec enforces literal args, approval details, output truncation, and timeout tree kill');
    }

    // 21. Default startup (NO --token-file / --export-plaintext-credentials) writes NO plaintext duplicate
    {
      const vaultOnlyDataDir = path.join(tmpRoot, 'vault-only-data');
      const vaultFile = path.join(vaultOnlyDataDir, 'vault.dpapi.json');
      const plaintextDup = path.join(vaultOnlyDataDir, 'runtime-credentials.json');
      const stdoutChunks = [];
      const child = spawn(
        process.execPath,
        [
          AGENT_SCRIPT,
          '--host',
          '127.0.0.1',
          '--port',
          '0',
          '--data-dir',
          vaultOnlyDataDir,
          '--allow-root',
          allowRoot,
        ],
        { stdio: ['ignore', 'pipe', 'pipe'] }
      );
      child.stdout.on('data', (d) => stdoutChunks.push(d.toString('utf8')));
      try {
        const started = Date.now();
        while (!fs.existsSync(vaultFile) && Date.now() - started < 6000) {
          await new Promise((r) => setTimeout(r, 40));
        }
        assert.equal(fs.existsSync(vaultFile), true, 'Expected vault.dpapi.json to be created on default startup');
        assert.equal(fs.existsSync(plaintextDup), false, 'Default startup must NOT write plaintext runtime-credentials.json');

        const vaultJson = JSON.parse(fs.readFileSync(vaultFile, 'utf8'));
        assert.equal(vaultJson.schemaVersion, 2);
        assert.equal(vaultJson.operatorToken, undefined, 'Vault metadata must not expose plaintext operatorToken');
        assert.equal(vaultJson.csrfToken, undefined, 'Vault metadata must not expose plaintext csrfToken');
        if (process.platform !== 'win32') {
          assert.equal(vaultJson.protected, false, 'Non-Windows host must report protected: false honestly');
          assert.equal(vaultJson.method, 'posix-0600');
        }

        // Wait briefly for startup banner to confirm credentials were NOT exported to plaintext
        const bannerWait = Date.now();
        let sawNoExportMsg = false;
        while (Date.now() - bannerWait < 4000) {
          const out = stdoutChunks.join('');
          if (out.includes('Not exported to plaintext') || out.includes('Sealed in')) {
            sawNoExportMsg = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 40));
        }
        assert.equal(sawNoExportMsg, true, 'Expected startup stdout to state credentials were not exported to plaintext');
        assert.equal(fs.existsSync(plaintextDup), false, 'Default startup must still NOT have written runtime-credentials.json');
      } finally {
        if (child.exitCode === null) {
          child.kill('SIGTERM');
          await new Promise((resolve) => {
            child.once('exit', resolve);
            setTimeout(resolve, 1500);
          });
        }
      }
      pass('21. default startup creates schemaVersion 2 vault with no plaintext runtime-credentials.json duplicate');
    }

    console.log(`\nAll ${results.length} Hostline v0.5.0 MCP & adversarial security tests passed.`);
  } finally {
    await agent.stop();
    if (agent.getStderr().trim()) {
      console.log('\nAgent stderr summary:\n' + agent.getStderr().trim());
    }
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('\nMCP integration test FAILED:', err);
  process.exit(1);
});
