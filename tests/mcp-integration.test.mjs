#!/usr/bin/env node
/**
 * Real end-to-end integration test suite for the local Hostline MCP agent.
 * Spawns `agent/hostline-agent.mjs` on an ephemeral loopback port in a temporary directory
 * and verifies auth, CSRF, Origin policy, MCP handshake, identity/icons, tools, resources,
 * path confinement, permission scopes, live SSE events, approval-gated writes (approve/deny),
 * cancellation, reconnect replay (Last-Event-ID), command blocking, and audit logging.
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

fs.mkdirSync(allowRoot, { recursive: true });
fs.mkdirSync(outsideDir, { recursive: true });
fs.writeFileSync(path.join(allowRoot, 'hello.txt'), 'hostline test file\n', 'utf8');
fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'do not read\n', 'utf8');

function waitForFile(filePath, timeoutMs = 6000) {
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
          // Wait until file write finishes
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

async function runTests() {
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
      tokenFile,
      '--approval-timeout-ms',
      '5000',
      '--quiet',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let stderrBuf = '';
  child.stderr.on('data', (d) => {
    stderrBuf += d.toString('utf8');
  });

  const results = [];
  const pass = (name) => {
    results.push({ name, ok: true });
    console.log(`  PASS  ${name}`);
  };

  try {
    const creds = await waitForFile(tokenFile);
    const { baseUrl, mcpEndpoint, operatorToken, csrfToken, clientTokens } = creds;
    const claudeToken = clientTokens['claude-desktop'];
    const codexToken = clientTokens['codex-cli']; // Allowed: system, filesystem (NOT terminal)

    const opHeaders = (extra = {}) => ({
      Authorization: `Bearer ${operatorToken}`,
      'X-Hostline-CSRF': csrfToken,
      'Content-Type': 'application/json',
      ...extra,
    });

    const mcpCall = async (token, id, method, params = {}) => {
      const res = await fetch(mcpEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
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
      assert.equal(body.data.protocolVersion, '2025-11-05');
      pass('health endpoint reports healthy status and protocol revision');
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
      pass('unauthenticated dashboard and /mcp requests are rejected with 401');
    }

    // 3. Disallowed Origin rejected with 403
    {
      const res = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, 'ORIGIN_REJECTED');
      pass('disallowed browser Origin is rejected with 403 ORIGIN_REJECTED');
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
      pass('mutation without X-Hostline-CSRF is rejected with 403 CSRF_INVALID');
    }

    // 5. Real MCP initialize handshake & Hostline identity/icons
    {
      const { status, headers, json } = await mcpCall(claudeToken, 1, 'initialize', {
        protocolVersion: '2025-11-05',
        clientInfo: { name: 'test-client', version: '1.0.0' },
        capabilities: {},
      });
      assert.equal(status, 200);
      assert.ok(headers.get('mcp-session-id'));
      assert.equal(json.result.serverInfo.name, 'hostline-windows-agent');
      assert.equal(json.result.serverInfo.websiteUrl, 'https://hostline.vercel.app/');
      assert.ok(Array.isArray(json.result.serverInfo.icons) && json.result.serverInfo.icons.length >= 2);
      assert.equal(json.result.capabilities.resources.listChanged, false);
      pass('MCP initialize returns Hostline identity, website URL, icons, and capabilities');
    }

    // 6. Tool discovery & resource discovery
    {
      const t = await mcpCall(claudeToken, 2, 'tools/list');
      assert.equal(t.status, 200);
      const names = t.json.result.tools.map((tool) => tool.name);
      assert.ok(names.includes('sys.snapshot'));
      assert.ok(names.includes('fs.list_directory'));
      assert.ok(names.includes('fs.write_file'));
      assert.ok(names.includes('term.exec'));

      const r = await mcpCall(claudeToken, 3, 'resources/list');
      assert.ok(r.json.result.resources.some((res) => res.uri === 'hostline://setup/walkthrough'));

      const w = await mcpCall(claudeToken, 4, 'resources/read', { uri: 'hostline://setup/walkthrough' });
      assert.ok(w.json.result.contents[0].text.includes('Hostline Setup Walkthrough'));

      const appCard = await mcpCall(claudeToken, 5, 'resources/read', { uri: 'hostline://apps/setup-card' });
      assert.equal(appCard.json.result.contents[0].mimeType, 'text/html;profile=mcp-app');
      assert.ok(appCard.json.result.contents[0].text.includes('Hostline Local MCP Agent'));
      pass('MCP tools/list, resources/list, walkthrough markdown, and MCP App card succeed');
    }

    // 7. Safe read tool calls succeed inside allowlist
    {
      const snap = await mcpCall(claudeToken, 6, 'tools/call', { name: 'sys.snapshot', arguments: {} });
      assert.equal(snap.json.result.isError, false);
      const snapData = JSON.parse(snap.json.result.content[0].text);
      assert.equal(snapData.agentVersion, '0.4.2-preview');

      const ls = await mcpCall(claudeToken, 7, 'tools/call', {
        name: 'fs.list_directory',
        arguments: { path: allowRoot },
      });
      assert.equal(ls.json.result.isError, false);
      const lsData = JSON.parse(ls.json.result.content[0].text);
      assert.ok(lsData.entries.some((e) => e.name === 'hello.txt'));
      pass('safe read tools (sys.snapshot, fs.list_directory) execute inside allowlist');
    }

    // 8. Path traversal & outside-allowlist blocked
    {
      const outsideRead = await mcpCall(claudeToken, 8, 'tools/call', {
        name: 'fs.read_file',
        arguments: { path: path.join(allowRoot, '..', 'outside', 'secret.txt') },
      });
      assert.equal(outsideRead.json.result.isError, true);
      const payload = JSON.parse(outsideRead.json.result.content[0].text);
      assert.equal(payload.code, 'PATH_OUTSIDE_ALLOWLIST');
      pass('path traversal outside allowlisted root is denied with PATH_OUTSIDE_ALLOWLIST');
    }

    // 9. Out-of-scope tool denied for Codex client (no terminal category)
    {
      const deniedScope = await mcpCall(codexToken, 9, 'tools/call', {
        name: 'term.exec',
        arguments: { executable: process.execPath, args: ['-v'] },
      });
      assert.equal(deniedScope.json.result.isError, true);
      const payload = JSON.parse(deniedScope.json.result.content[0].text);
      assert.equal(payload.code, 'PERMISSION_DENIED');
      pass('out-of-scope tool call is denied with PERMISSION_DENIED');
    }

    // 10. Direct shell interpreter blocked by command safety policy
    {
      const shellBlocked = await mcpCall(claudeToken, 10, 'tools/call', {
        name: 'term.exec',
        arguments: { executable: 'bash', args: ['-c', 'echo hi'] },
      });
      assert.equal(shellBlocked.json.result.isError, true);
      const payload = JSON.parse(shellBlocked.json.result.content[0].text);
      assert.equal(payload.code, 'COMMAND_POLICY_BLOCKED');
      pass('direct shell interpreter execution is blocked with COMMAND_POLICY_BLOCKED');
    }

    // 11. Live SSE stream + Approval-gated fs.write_file (APPROVED)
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
      const writePromise = mcpCall(claudeToken, 11, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: approvedPath, content: 'approved content' },
      });

      await Promise.race([
        sseReaderTask,
        new Promise((_, reject) => setTimeout(() => reject(new Error('SSE approval.requested timed out')), 4000)),
      ]);
      assert.ok(receivedApprovalEvent?.payload?.approvalId);
      assert.equal(fs.existsSync(approvedPath), false, 'File must not exist before operator approves');

      const decisionRes = await fetch(
        `${baseUrl}/api/v1/approvals/${receivedApprovalEvent.payload.approvalId}/decision`,
        {
          method: 'POST',
          headers: opHeaders(),
          body: JSON.stringify({ decision: 'approve', note: 'Reviewed by integration test' }),
        }
      );
      assert.equal(decisionRes.status, 200);

      const writeOutcome = await writePromise;
      assert.equal(writeOutcome.json.result.isError, false);
      const writeData = JSON.parse(writeOutcome.json.result.content[0].text);
      assert.equal(writeData.approval.decision, 'approved');
      assert.equal(fs.readFileSync(approvedPath, 'utf8'), 'approved content');
      sseController.abort();

      // Test Last-Event-ID reconnect replay
      assert.ok(lastEventId);
      const replayController = new AbortController();
      const replayRes = await fetch(`${baseUrl}/api/v1/events`, {
        headers: {
          Authorization: `Bearer ${operatorToken}`,
          Accept: 'text/event-stream',
          'Last-Event-ID': String(Math.max(0, Number(lastEventId) - 1)),
        },
        signal: replayController.signal,
      });
      assert.equal(replayRes.status, 200);
      const rReader = replayRes.body.getReader();
      const chunk = await rReader.read();
      const replayedText = decoder.decode(chunk.value || new Uint8Array());
      assert.ok(replayedText.includes('approval.requested') || replayedText.includes('approval.resolved'));
      replayController.abort();

      pass('approval-gated write waits for SSE approval, creates file after approval, and replays events on reconnect');
    }

    // 12. Approval-gated fs.write_file (DENIED)
    {
      const deniedPath = path.join(allowRoot, 'denied-note.txt');
      const writePromise = mcpCall(claudeToken, 12, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: deniedPath, content: 'should never be written' },
      });

      let pendingApproval = null;
      for (let i = 0; i < 40; i += 1) {
        const res = await fetch(`${baseUrl}/api/v1/approvals`, {
          headers: { Authorization: `Bearer ${operatorToken}` },
        });
        const body = await res.json();
        pendingApproval = body.data.find((a) => a.status === 'pending' && a.targetSummary.includes('denied-note.txt'));
        if (pendingApproval) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      assert.ok(pendingApproval, 'Expected pending approval for denied-note.txt');

      const denyRes = await fetch(`${baseUrl}/api/v1/approvals/${pendingApproval.approvalId}/decision`, {
        method: 'POST',
        headers: opHeaders(),
        body: JSON.stringify({ decision: 'deny', note: 'Denied by policy check' }),
      });
      assert.equal(denyRes.status, 200);

      const writeOutcome = await writePromise;
      assert.equal(writeOutcome.json.result.isError, true);
      const errData = JSON.parse(writeOutcome.json.result.content[0].text);
      assert.equal(errData.code, 'APPROVAL_DENIED');
      assert.equal(errData.decision, 'denied');
      assert.equal(fs.existsSync(deniedPath), false, 'Denied file must never be created');
      pass('denied approval leaves filesystem untouched and returns APPROVAL_DENIED to MCP client');
    }

    // 13. Cancellation of pending approval request
    {
      const cancelPath = path.join(allowRoot, 'cancelled-note.txt');
      const writePromise = mcpCall(claudeToken, 13, 'tools/call', {
        name: 'fs.write_file',
        arguments: { path: cancelPath, content: 'cancelled' },
      });

      let pendingApproval = null;
      for (let i = 0; i < 40; i += 1) {
        const res = await fetch(`${baseUrl}/api/v1/approvals`, {
          headers: { Authorization: `Bearer ${operatorToken}` },
        });
        const body = await res.json();
        pendingApproval = body.data.find((a) => a.status === 'pending' && a.targetSummary.includes('cancelled-note.txt'));
        if (pendingApproval) break;
        await new Promise((r) => setTimeout(r, 40));
      }
      assert.ok(pendingApproval);

      const cancelRes = await fetch(`${baseUrl}/api/v1/mcp/activity/${pendingApproval.requestId}/cancel`, {
        method: 'POST',
        headers: opHeaders(),
      });
      assert.equal(cancelRes.status, 200);

      const outcome = await writePromise;
      assert.equal(outcome.json.result.isError, true);
      const data = JSON.parse(outcome.json.result.content[0].text);
      assert.equal(data.code, 'CANCELLED');
      assert.equal(fs.existsSync(cancelPath), false);
      pass('operator cancellation aborts pending approval and returns CANCELLED');
    }

    // 14. Client connection test endpoint & revoked token rejection
    {
      const testRes = await fetch(`${baseUrl}/api/v1/mcp/clients/claude-desktop/test`, {
        method: 'POST',
        headers: opHeaders(),
      });
      const testBody = await testRes.json();
      assert.equal(testBody.ok, true);
      assert.equal(testBody.data.handshakeOk, true);
      assert.ok(testBody.data.toolsDiscovered.includes('fs.list_directory'));

      // Revoke Codex token and verify MCP auth rejection
      await fetch(`${baseUrl}/api/v1/mcp/clients/codex-cli/status`, {
        method: 'PATCH',
        headers: opHeaders(),
        body: JSON.stringify({ status: 'revoked' }),
      });
      const revokedCall = await mcpCall(codexToken, 14, 'ping');
      assert.equal(revokedCall.status, 401);
      assert.equal(revokedCall.json.error.code, 'AUTH_REVOKED');
      pass('connection test reports discovered tools and revoked client token is rejected');
    }

    // 15. Append-only audit log written to disk
    {
      const auditPath = path.join(dataDir, 'audit.jsonl');
      assert.ok(fs.existsSync(auditPath));
      const lines = fs
        .readFileSync(auditPath, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l));
      assert.ok(lines.some((e) => e.action === 'mcp.initialize'));
      assert.ok(lines.some((e) => e.action === 'approval.approved'));
      assert.ok(lines.some((e) => e.action === 'approval.denied'));
      assert.ok(lines.some((e) => e.action === 'origin.rejected'));
      pass('append-only audit.jsonl captures handshakes, approvals, denials, and blocked origins');
    }

    console.log(`\nAll ${results.length} Hostline MCP integration tests passed.`);
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
    if (stderrBuf.trim()) {
      console.log('\nAgent stderr summary:\n' + stderrBuf.trim());
    }
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('\nMCP integration test FAILED:', err);
  process.exit(1);
});
