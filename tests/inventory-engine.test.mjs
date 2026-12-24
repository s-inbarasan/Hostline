#!/usr/bin/env node
/**
 * Hostline Inventory Engine & HTTP/SSE Scan & Sync Regression Suite.
 *
 * Covers:
 *  1. Interrupted scan recovery from pre-seeded inventory-cache.json on startup
 *  2. Installation identity endpoint (GET /api/v1/installation)
 *  3. Custom tool definitions via <dataDir>/config/tool-registry.json & multi-drive discovery
 *  4. Partial scan reporting when a scanned directory denies permissions (ACCESS_DENIED)
 *  5. Duplicate scan rejection (HTTP 409 SCAN_ALREADY_RUNNING)
 *  6. Scan cancellation (POST /api/v1/inventory/cancel)
 *  7. >24h cache staleness flag + POST /api/v1/inventory/sync diff calculation & persistence
 *  8. Live SSE event emission (inventory.synced)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const AGENT_SCRIPT = path.resolve('agent/hostline-agent.mjs');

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
        reject(new Error(`Timed out waiting for ${filePath}`));
        return;
      }
      setTimeout(tick, 40);
    };
    tick();
  });
}

function spawnAgent({ dataDir, allowRoot, tokenFile, extraRoots = [] }) {
  const args = [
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
    '--quiet',
  ];
  for (const r of extraRoots) {
    args.push('--inventory-root', r);
  }
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const stop = async () => {
    if (child.exitCode !== null) return;
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      child.once('exit', resolve);
      setTimeout(resolve, 1500);
    });
  };
  return { child, stop };
}

async function runTests() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hostline-inventory-test-'));
  const dataDir = path.join(tmpRoot, 'Hostline! Data (Test)');
  const allowRoot = path.join(tmpRoot, 'workspace');
  const driveMockA = path.join(tmpRoot, 'Drive_D');
  const driveMockB = path.join(tmpRoot, 'Drive_E');
  const lockedSubdir = path.join(driveMockB, 'LockedSDK');
  const customToolBinDir = path.join(driveMockA, 'CustomSDK', 'bin');
  const tokenFile = path.join(tmpRoot, 'creds.json');

  fs.mkdirSync(path.join(dataDir, 'config'), { recursive: true });
  fs.mkdirSync(allowRoot, { recursive: true });
  fs.mkdirSync(customToolBinDir, { recursive: true });
  fs.mkdirSync(lockedSubdir, { recursive: true });

  // Copy real node binary or wrapper script for custom tool testing
  const customScriptPath = path.join(customToolBinDir, 'my-custom-sdk');
  fs.writeFileSync(
    customScriptPath,
    '#!/usr/bin/env node\nconsole.log("my-custom-sdk 3.4.5");\n',
    { mode: 0o755 }
  );

  // Register custom tool in <dataDir>/config/tool-registry.json
  fs.writeFileSync(
    path.join(dataDir, 'config', 'tool-registry.json'),
    JSON.stringify(
      {
        tools: [
          {
            id: 'custom-sdk-cli',
            displayName: 'Custom SDK CLI',
            category: 'custom',
            minVersion: '2.0.0',
            executables: ['my-custom-sdk'],
            versionArgs: ['--version'],
          },
        ],
      },
      null,
      2
    ),
    'utf8'
  );

  // Seed interrupted & >24h stale scan cache before starting the agent
  const thirtyHoursAgo = new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString();
  fs.writeFileSync(
    path.join(dataDir, 'inventory-cache.json'),
    JSON.stringify(
      {
        schemaVersion: 1,
        scanId: 'scan_crashed_prior',
        status: 'scanning',
        startedAt: thirtyHoursAgo,
        completedAt: null,
        lastScannedAt: thirtyHoursAgo,
        lastSyncedAt: thirtyHoursAgo,
        stale: false,
        partial: false,
        progressPercent: 42,
        currentStep: 'Interrupted step',
        locationsScanned: 4,
        drives: [],
        skippedLocations: [],
        tools: [
          {
            id: 'nodejs',
            name: 'Node.js',
            category: 'runtime',
            required: true,
            available: true,
            compatible: true,
            usableByCurrentUser: true,
            version: '18.0.0',
            executablePath: '/old/node',
            installSource: 'path',
            checkedAt: thirtyHoursAgo,
          },
        ],
        customToolCount: 0,
        diff: { newlyInstalled: [], updated: [], missing: [], unavailable: [], alreadyAvailable: [] },
      },
      null,
      2
    ),
    'utf8'
  );

  // Make lockedSubdir unreadable on POSIX to trigger real EACCES partial scan reporting
  const chmodLocked = process.platform !== 'win32';
  if (chmodLocked) {
    fs.chmodSync(lockedSubdir, 0o000);
  }

  const agent = spawnAgent({
    dataDir,
    allowRoot,
    tokenFile,
    extraRoots: [driveMockA, driveMockB],
  });

  let sseAbort = null;
  let passed = 0;
  const pass = (msg) => {
    passed += 1;
    console.log(`  PASS  ${msg}`);
  };

  try {
    const creds = await waitForFile(tokenFile);
    const { baseUrl, operatorToken, csrfToken } = creds;
    const authHeaders = {
      Authorization: `Bearer ${operatorToken}`,
      'Content-Type': 'application/json',
      'X-Hostline-CSRF': csrfToken,
      Origin: baseUrl,
    };

    // 1. Interrupted scan recovery + >24h staleness on startup
    {
      const res = await fetch(`${baseUrl}/api/v1/inventory`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);
      assert.equal(body.data.status, 'interrupted', 'Prior "scanning" cache must recover as interrupted');
      assert.equal(body.data.stale, true, 'Interrupted + >24h cache must be marked stale');
      pass('1. interrupted scan recovers cleanly on startup with stale=true');
    }

    // 2. Installation identity endpoint (unregistered default + registered install-state.json)
    {
      const resDefault = await fetch(`${baseUrl}/api/v1/installation`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(resDefault.status, 200);
      const bodyDefault = await resDefault.json();
      assert.equal(bodyDefault.ok, true);
      assert.equal(bodyDefault.data.installRoot, path.resolve(dataDir));
      assert.ok(bodyDefault.data.configFile.endsWith('agent.json'));
      assert.ok(bodyDefault.data.vaultFile.endsWith('vault.dpapi.json'));
      assert.equal(bodyDefault.data.controllerPath, null);
      assert.equal(bodyDefault.data.shortcutPath, null);

      const expectedController = path.join(dataDir, 'hostline-controller.bat');
      const expectedShortcut = path.join(tmpRoot, 'Desktop', 'Hostline.lnk');
      fs.writeFileSync(
        path.join(dataDir, 'install-state.json'),
        JSON.stringify(
          {
            schemaVersion: 1,
            installRoot: dataDir,
            sourceDir: path.resolve('.'),
            controllerPath: expectedController,
            shortcutPath: expectedShortcut,
            port: 48721,
          },
          null,
          2
        ),
        'utf8'
      );

      const resRegistered = await fetch(`${baseUrl}/api/v1/installation`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      assert.equal(resRegistered.status, 200);
      const bodyRegistered = await resRegistered.json();
      assert.equal(bodyRegistered.ok, true);
      assert.ok(bodyRegistered.data.controllerPath.endsWith('hostline-controller.bat'));
      assert.ok(bodyRegistered.data.shortcutPath.endsWith('Hostline.lnk'));
      pass('2. GET /api/v1/installation exposes install root, controller, vault, and shortcut metadata');
    }

    // Subscribe to SSE to capture inventory.synced event
    const receivedEvents = [];
    sseAbort = new AbortController();
    const sseReady = fetch(`${baseUrl}/api/v1/events`, {
      headers: { Authorization: `Bearer ${operatorToken}` },
      signal: sseAbort.signal,
    })
      .then(async (res) => {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() ?? '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (dataLine) {
              try {
                receivedEvents.push(JSON.parse(dataLine.slice(6)));
              } catch {
                // ignore
              }
            }
          }
        }
      })
      .catch(() => {});
    void sseReady;

    // 3. Synchronous Scan & Sync -> multi-drive custom tool + partial permission skip + diff + persistence
    {
      const res = await fetch(`${baseUrl}/api/v1/inventory/sync`, {
        method: 'POST',
        headers: authHeaders,
        body: '{}',
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.ok, true);
      const inv = body.data;
      assert.equal(inv.status, 'completed');
      assert.equal(inv.stale, false);
      assert.ok(inv.locationsScanned >= 2);
      assert.equal(inv.customRegistryLoaded, 1);

      const nodeTool = inv.tools.find((t) => t.id === 'nodejs');
      assert.ok(nodeTool && nodeTool.available && nodeTool.compatible, 'Node.js >= 20 must be detected as ready');

      const customTool = inv.tools.find((t) => t.id === 'custom-sdk-cli');
      assert.ok(customTool && customTool.available && customTool.custom, 'Custom registry tool must be discovered');
      assert.equal(customTool.version, '3.4.5');

      assert.ok(
        inv.diff.updated.some((u) => u.id === 'nodejs') || inv.diff.newlyInstalled.includes('nodejs')
      );
      assert.ok(fs.existsSync(path.join(dataDir, 'inventory-cache.json')));

      if (chmodLocked) {
        assert.equal(inv.partial, true, 'Unreadable directory must set partial=true');
        assert.ok(
          inv.skippedLocations.some((s) => s.path === lockedSubdir && s.code === 'ACCESS_DENIED' && s.requiresElevation),
          'Unreadable directory must appear in skippedLocations with ACCESS_DENIED'
        );
      }

      // Confirm SSE delivery
      await new Promise((r) => setTimeout(r, 150));
      assert.ok(
        receivedEvents.some((e) => e.type === 'inventory.synced'),
        'SSE stream must emit inventory.synced event'
      );
      pass('3. POST /api/v1/inventory/sync discovers multi-drive & custom tools, reports permission skips, computes diff, and emits SSE');
    }

    // 4. Duplicate scan guard (409 SCAN_ALREADY_RUNNING) and cancel scan
    {
      const start1 = await fetch(`${baseUrl}/api/v1/inventory/scan`, {
        method: 'POST',
        headers: authHeaders,
        body: '{}',
      });
      assert.equal(start1.status, 202);

      const start2 = await fetch(`${baseUrl}/api/v1/inventory/scan`, {
        method: 'POST',
        headers: authHeaders,
        body: '{}',
      });
      assert.equal(start2.status, 409);
      const errBody = await start2.json();
      assert.equal(errBody.error.code, 'SCAN_ALREADY_RUNNING');

      const cancelRes = await fetch(`${baseUrl}/api/v1/inventory/cancel`, {
        method: 'POST',
        headers: authHeaders,
        body: '{}',
      });
      assert.ok(cancelRes.status === 200 || cancelRes.status === 409);
      let settledStatus = null;
      for (let i = 0; i < 40; i++) {
        const stRes = await fetch(`${baseUrl}/api/v1/inventory/status`, {
          headers: { Authorization: `Bearer ${operatorToken}` },
        });
        const stBody = await stRes.json();
        settledStatus = stBody.data.status;
        if (settledStatus !== 'scanning') break;
        await new Promise((r) => setTimeout(r, 50));
      }
      assert.ok(
        settledStatus === 'cancelled' || settledStatus === 'completed',
        `Scan should settle cleanly to cancelled or completed (got ${settledStatus})`
      );
      pass('4. concurrent scan returns 409 SCAN_ALREADY_RUNNING and cancel stops cleanly');
    }

    // 5. Verify audit log recorded inventory.sync
    {
      const audRes = await fetch(`${baseUrl}/api/v1/audit`, {
        headers: { Authorization: `Bearer ${operatorToken}` },
      });
      const audBody = await audRes.json();
      assert.ok(audBody.data.some((e) => e.action === 'system.inventory.sync'));
      pass('5. inventory.sync recorded in tamper-safe audit log');
    }

    console.log(`\nAll ${passed} Hostline inventory engine tests passed.`);
  } finally {
    sseAbort?.abort();
    await agent.stop();
    if (chmodLocked) {
      try {
        fs.chmodSync(lockedSubdir, 0o755);
      } catch {
        // ignore
      }
    }
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
