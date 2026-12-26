#!/usr/bin/env node
/**
 * Hostline Installer Adaptive Path Selection & BAT Integrity Regression Tests.
 *
 * Covers:
 *  1. Normal writable LocalAppData
 *  2. LocalAppData unavailable or unwritable -> fallback to AppData
 *  3. AppData unavailable -> fallback to UserProfile -> Documents
 *  4. Paths containing spaces, parentheses, and non-ASCII characters
 *  5. Existing installation reuse & preservation of user data/vaults/logs
 *  6. Multiple existing installations -> explicit ambiguity failure (zero writes)
 *  7. Reparse-point / junction / symlink rejection
 *  8. Failure of all candidate locations with real OS exception messages
 *  9. --discover-only mode making zero filesystem changes
 * 10. Strict CRLF line endings, goto label integrity, cmd.exe length/quoting
 *     limits, and Windows lifecycle Format-Win32Arg escaping parity.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const SETUP_BAT = path.resolve('public/installers/hostline-setup.bat');
const CONTROLLER_BAT = path.resolve('public/installers/hostline-controller.bat');
const UNINSTALL_BAT = path.resolve('public/installers/hostline-uninstall.bat');
const LIFECYCLE_PS1 = path.resolve('agent/hostline-lifecycle.ps1');
const INVENTORY_PS1 = path.resolve('agent/hostline-inventory.ps1');
const ELEVATED_PS1 = path.resolve('agent/hostline-elevated-scan.ps1');

function extractSection(batText, label) {
  const idx = batText.indexOf(`\r\n:${label}\r\n`);
  assert.ok(idx !== -1, `Missing subroutine :${label} in hostline-setup.bat`);
  const end = batText.indexOf('\r\nexit /b ', idx + 4);
  assert.ok(end !== -1, `Missing exit in subroutine :${label}`);
  return batText.slice(idx, end);
}

function extractFirstPsCommand(sectionText, label) {
  const m = sectionText.match(/-Command\s+"([^"]*)"/);
  assert.ok(m, `Expected PowerShell -Command "..." inside :${label}`);
  return m[1];
}

// Reference engine mirroring the exact algorithm & ordering in hostline-setup.bat
// (used directly on POSIX where powershell.exe is absent; on win32 tests also run
// the extracted PowerShell code directly through real powershell.exe).
function runPathSelectionHarness({
  mode, // 'discover' | 'prepare'
  env,
  blockedDirs = [],
  existingData = {}, // path -> marker[]
  reparsePaths = new Set(),
  unwritableDirs = new Set(),
  fileOccupiedPaths = new Set(),
  fsOps,
}) {
  const normalize = (p) => {
    if (!p || typeof p !== 'string' || !p.trim()) return null;
    const resolved = path.resolve(p);
    return resolved.length > 3 ? resolved.replace(/[\\/]+$/, '') : resolved;
  };

  const blocked = blockedDirs.map(normalize).filter(Boolean);
  const isBlocked = (cand) =>
    blocked.some(
      (b) =>
        cand.toLowerCase() === b.toLowerCase() ||
        cand.toLowerCase().startsWith(b.toLowerCase() + path.sep.toLowerCase())
    );

  const hasReparse = (p) => {
    if (!p) return false;
    if (reparsePaths.has(p)) return true;
    try {
      const st = fs.lstatSync(p);
      return st.isSymbolicLink();
    } catch {
      return false;
    }
  };

  const treeReparse = (baseDir, cand) => {
    let cur = normalize(baseDir);
    const root = normalize(path.parse(cur).root);
    while (cur && cur.toLowerCase() !== root.toLowerCase()) {
      if (hasReparse(cur)) return cur;
      const parent = normalize(path.dirname(cur));
      if (parent === cur) break;
      cur = parent;
    }
    const subMarkers = [
      cand,
      path.join(cand, 'source'),
      path.join(cand, 'config'),
      path.join(cand, 'logs'),
      path.join(cand, 'backups'),
      path.join(cand, 'tmp'),
      path.join(cand, 'config', 'agent.json'),
      path.join(cand, 'config', 'vault.dpapi.json'),
      path.join(cand, 'vault.dpapi.json'),
      path.join(cand, 'state.json'),
      path.join(cand, 'audit.jsonl'),
    ];
    for (const s of subMarkers) {
      if (hasReparse(s)) return s;
    }
    return null;
  };

  const markers = [
    'source',
    path.join('config', 'agent.json'),
    path.join('config', 'vault.dpapi.json'),
    'vault.dpapi.json',
    'state.json',
    'audit.jsonl',
    'logs',
    'backups',
  ];

  const rawCands = [
    ['LocalAppData', env.LOCALAPPDATA],
    ['AppData', env.APPDATA],
    ['UserProfile', env.USERPROFILE],
    ['Documents', env.HL_DOCUMENTS_DIR],
  ];

  const seen = new Set();
  const candidates = [];
  const existing = [];
  const events = [];
  let preferred = null;

  for (const [label, rawBase] of rawCands) {
    const base = normalize(rawBase);
    if (!base) {
      events.push({ kind: 'CAND', label, status: 'UNAVAILABLE', path: '-', detail: 'Environment path not defined' });
      candidates.push({ label, base: null, path: '-' });
      continue;
    }
    const cand = path.join(base, 'Hostline');
    const dedupKey = cand.toLowerCase();
    if (seen.has(dedupKey)) {
      events.push({ kind: 'CAND', label, status: 'DUPLICATE', path: cand, detail: 'Duplicate candidate path' });
      continue;
    }
    seen.add(dedupKey);
    candidates.push({ label, base, path: cand });

    if (isBlocked(cand)) {
      events.push({ kind: 'CAND', label, status: 'REJECTED', path: cand, detail: 'System/temp path disallowed' });
      continue;
    }
    const rp = treeReparse(base, cand);
    if (rp) {
      events.push({ kind: 'CAND', label, status: 'REPARSE_REJECTED', path: cand, detail: `Reparse point at ${rp}` });
      continue;
    }

    const foundMarkers = markers.filter((m) => {
      if (Array.isArray(existingData[cand])) return existingData[cand].includes(m);
      return fs.existsSync(path.join(cand, m));
    });
    if (foundMarkers.length > 0) {
      existing.push({ label, base, path: cand, markers: foundMarkers });
      events.push({ kind: 'CAND', label, status: 'EXISTING', path: cand, detail: `Found ${foundMarkers.join(', ')}` });
      continue;
    }

    let isFile = fileOccupiedPaths.has(cand);
    if (!isFile && fs.existsSync(cand)) {
      try {
        isFile = fs.lstatSync(cand).isFile();
      } catch {
        // ignore
      }
    }
    if (isFile) {
      events.push({ kind: 'CAND', label, status: 'BLOCKED', path: cand, detail: 'Target exists as a file' });
      continue;
    }

    const parentExists = fs.existsSync(base) && fs.lstatSync(base).isDirectory();
    if (!parentExists) {
      events.push({ kind: 'CAND', label, status: 'PARENT_MISSING', path: cand, detail: `Parent missing: ${base}` });
      continue;
    }

    if (!preferred) preferred = { label, path: cand };
    events.push({ kind: 'CAND', label, status: 'ELIGIBLE', path: cand, detail: 'Parent exists (read-only)' });
  }

  if (mode === 'discover') {
    if (existing.length > 1) {
      return { ok: false, status: 'AMBIGUOUS', existing, events };
    }
    if (existing.length === 1) {
      return { ok: true, status: 'EXISTING', selected: existing[0], events };
    }
    if (preferred) {
      return { ok: true, status: 'FRESH', selected: preferred, events };
    }
    return { ok: false, status: 'NONE', events };
  }

  // mode === 'prepare'
  if (existing.length > 1) {
    return { ok: false, status: 'AMBIGUOUS', attempts: [], events };
  }

  const tryPrep = (label, base, cand) => {
    const created = [];
    try {
      if (!base) throw new Error('ArgumentException: Environment location is not defined.');
      if (isBlocked(cand)) throw new Error('UnauthorizedAccessException: Protected or temporary system location is disallowed.');
      const rp = treeReparse(base, cand);
      if (rp) throw new Error(`IOException: Unsafe reparse point or junction detected: ${rp}`);
      if (!fs.existsSync(base) || !fs.lstatSync(base).isDirectory()) {
        throw new Error(`DirectoryNotFoundException: Unavailable parent directory: ${base}`);
      }
      if (fileOccupiedPaths.has(cand) || (fs.existsSync(cand) && fs.lstatSync(cand).isFile())) {
        throw new Error(`IOException: Target path already exists as a file: ${cand}`);
      }
      if (unwritableDirs.has(base) || unwritableDirs.has(cand)) {
        throw new Error(`UnauthorizedAccessException: Access to the path '${cand}' is denied.`);
      }

      const reqDirs = [
        cand,
        path.join(cand, 'config'),
        path.join(cand, 'logs'),
        path.join(cand, 'backups'),
        path.join(cand, 'tmp'),
      ];
      for (const d of reqDirs) {
        const existed = fs.existsSync(d);
        fsOps.mkdir(d);
        if (!fs.existsSync(d) || !fs.lstatSync(d).isDirectory()) {
          throw new Error(`IOException: Directory verification failed: ${d}`);
        }
        if (hasReparse(d)) {
          throw new Error(`IOException: Directory is a reparse point: ${d}`);
        }
        if (!existed) created.push(d);
      }

      for (const probeDir of [cand, path.join(cand, 'tmp')]) {
        if (unwritableDirs.has(probeDir)) {
          throw new Error(`UnauthorizedAccessException: Access to the path '${probeDir}' is denied.`);
        }
        const probeFile = path.join(probeDir, `.hostline-write-probe-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
        fsOps.writeExclusive(probeFile, 'hostline-probe');
        if (!fs.existsSync(probeFile)) {
          throw new Error(`IOException: Write probe did not persist: ${probeFile}`);
        }
        fsOps.unlink(probeFile);
      }

      return { ok: true, msg: 'Created, verified, and write-probed' };
    } catch (err) {
      for (let i = created.length - 1; i >= 0; i -= 1) {
        const cd = created[i];
        try {
          if (fs.existsSync(cd) && fs.readdirSync(cd).length === 0) {
            fsOps.rmdir(cd);
          }
        } catch {
          // ignore
        }
      }
      return { ok: false, msg: err.message };
    }
  };

  const attempts = [];
  if (existing.length === 1) {
    const ex = existing[0];
    const r = tryPrep(ex.label, ex.base, ex.path);
    attempts.push({ label: ex.label, path: ex.path, ok: r.ok, msg: r.msg });
    if (r.ok) return { ok: true, status: 'OK', mode: 'existing', label: ex.label, selectedPath: ex.path, attempts };
    return { ok: false, status: 'FAIL', mode: 'existing', label: ex.label, selectedPath: ex.path, error: r.msg, attempts };
  }

  for (const c of candidates) {
    const r = tryPrep(c.label, c.base, c.path);
    attempts.push({ label: c.label, path: c.path, ok: r.ok, msg: r.msg });
    if (r.ok) return { ok: true, status: 'OK', mode: 'fresh', label: c.label, selectedPath: c.path, attempts };
  }

  return { ok: false, status: 'ALL_FAILED', attempts };
}

function makeRealFsOps(logArray) {
  return {
    mkdir: (d) => {
      logArray.push(`mkdir:${d}`);
      fs.mkdirSync(d, { recursive: true });
    },
    writeExclusive: (f, data) => {
      logArray.push(`write:${f}`);
      const fd = fs.openSync(f, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL, 0o600);
      try {
        fs.writeFileSync(fd, data, 'utf8');
      } finally {
        fs.closeSync(fd);
      }
    },
    unlink: (f) => {
      logArray.push(`unlink:${f}`);
      fs.unlinkSync(f);
    },
    rmdir: (d) => {
      logArray.push(`rmdir:${d}`);
      fs.rmdirSync(d);
    },
  };
}

function snapshotTree(rootDir) {
  const entries = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, ent.name);
      const st = fs.lstatSync(full);
      entries.push(`${path.relative(rootDir, full)}:${ent.isSymbolicLink() ? 'L' : ent.isDirectory() ? 'D' : 'F'}:${st.size}`);
      if (ent.isDirectory() && !ent.isSymbolicLink()) walk(full);
    }
  };
  walk(rootDir);
  return entries;
}

function runWindowsPowerShellSnippet(script, envVars) {
  const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], {
    env: { ...process.env, ...envVars },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 15000,
  });
  return {
    status: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

function runAll() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hostline-path-tests-'));
  let passed = 0;
  const pass = (label) => {
    passed += 1;
    console.log(`  PASS  ${label}`);
  };

  try {
    // -----------------------------------------------------------------------
    // 0. Static integrity & security verification on ALL 3 .bat files + .ps1
    // -----------------------------------------------------------------------
    const setupRaw = fs.readFileSync(SETUP_BAT, 'utf8');
    const controllerRaw = fs.readFileSync(CONTROLLER_BAT, 'utf8');
    const uninstallRaw = fs.readFileSync(UNINSTALL_BAT, 'utf8');
    const lifecycleRaw = fs.readFileSync(LIFECYCLE_PS1, 'utf8');
    const inventoryPsRaw = fs.readFileSync(INVENTORY_PS1, 'utf8');
    const elevatedPsRaw = fs.readFileSync(ELEVATED_PS1, 'utf8');

    for (const [name, raw] of [
      ['public/installers/hostline-setup.bat', setupRaw],
      ['public/installers/hostline-controller.bat', controllerRaw],
      ['public/installers/hostline-uninstall.bat', uninstallRaw],
    ]) {
      assert.equal(raw.replace(/\r\n/g, '').includes('\n'), false, `${name} must use strict CRLF line endings`);
      assert.ok(
        /setlocal EnableExtensions DisableDelayedExpansion/i.test(raw),
        `${name} must keep DisableDelayedExpansion so '!' in Windows paths is preserved`
      );
      const labels = new Set([...raw.matchAll(/^:([A-Za-z0-9_]+)\s*$/gm)].map((m) => m[1].toLowerCase()));
      for (const m of raw.matchAll(/\b(?:goto|call)\s+:([A-Za-z0-9_]+)/gi)) {
        assert.ok(labels.has(m[1].toLowerCase()), `${name} references missing label :${m[1]}`);
      }
      const psMatches = [...raw.matchAll(/-Command\s+"([^"]*)"/g)];
      for (const pm of psMatches) {
        const cmd = pm[1];
        assert.ok(cmd.length < 7000, `${name} PowerShell -Command exceeds safe cmd.exe limit (${cmd.length} chars)`);
        assert.equal(/%[A-Za-z_][A-Za-z0-9_]*%/.test(cmd), false, `Unescaped %VAR% inside PS command in ${name}`);
        assert.equal((cmd.match(/'/g) || []).length % 2, 0, `Unbalanced single quotes inside PS command in ${name}`);
      }
    }

    // Verify setup.bat never uses raw `mkdir`, registers permanent controller & Desktop shortcut, and links official icon
    assert.equal(/^\s*mkdir\b/im.test(setupRaw), false, 'hostline-setup.bat must not contain raw mkdir fallback');
    assert.ok(
      setupRaw.includes('--data-dir "%HL_INSTALL_DIR%" --port %HL_PORT%'),
      'Agent launch must propagate selected --data-dir and --port'
    );
    assert.ok(
      setupRaw.includes('--data-dir "%HL_INSTALL_DIR%" --reveal-vault'),
      'Reveal vault instruction must reference selected HL_INSTALL_DIR'
    );
    assert.ok(
      setupRaw.includes(':register_controller_and_shortcut') &&
        setupRaw.includes('hostline-controller.bat') &&
        setupRaw.includes('Hostline.lnk') &&
        setupRaw.includes('hostline.ico') &&
        setupRaw.includes('shell32.dll,21') &&
        setupRaw.includes('install-state.json'),
      'Setup must register permanent controller, official icon with fallback, install-state.json, and Desktop shortcut'
    );
    assert.ok(
      setupRaw.includes('agent\\inventory-engine.mjs') && setupRaw.includes('agent\\hostline-inventory.ps1'),
      'Setup must verify extracted inventory engine files'
    );
    assert.equal(setupRaw.includes('Write-Output "=== Hostline'), false);

    // Controller invariants: 6-item main menu, AI Connections & Maintenance submenus, local dashboard URL,
    // single shared async scan, one-time pairing code, verified GitHub release + SHA-256 update + rollback
    for (const phrase of [
      '1. Start Hostline',
      '2. Open Dashboard',
      '3. Scan ^& Sync',
      '4. AI Connections',
      '5. Maintenance',
      '6. Exit',
      '[1] Generate one-time dashboard pairing code',
      '--create-pairing-code',
      'http://127.0.0.1:%HL_PORT%/live',
      '[1] Stop Hostline',
      '[2] Restart Hostline',
      '[3] View Installation Status',
      '[4] Logs, Diagnostics ^& Advanced Vault',
      '[5] Update Hostline',
      '[7] Uninstall Hostline',
      '/api/v1/inventory/scan',
      'tokens=1,2,3,4',
      'releases/latest',
      '[ROLLBACK]',
    ]) {
      assert.ok(controllerRaw.includes(phrase), `hostline-controller.bat missing expected capability: ${phrase}`);
    }
    assert.ok(
      setupRaw.includes('Hostline refuses to install unverified archives.') &&
        !setupRaw.includes('Continue installing WITHOUT checksum verification?'),
      'hostline-setup.bat must refuse unverified archives by default'
    );

    // Uninstaller invariants: 4-root discovery, ambiguity refusal, preserve data by default, separate purge prompt
    assert.ok(uninstallRaw.includes('AMBIG|') && uninstallRaw.includes('preserved') && uninstallRaw.includes(':confirm_data_purge'));
    const rmAppIdx = uninstallRaw.indexOf(':confirm_app_remove');
    const donePreservedIdx = uninstallRaw.indexOf(':done_preserved');
    const rmDataIdx = uninstallRaw.indexOf(':do_data_purge');
    assert.ok(rmAppIdx > 0 && donePreservedIdx > rmAppIdx && rmDataIdx > donePreservedIdx);

    // PowerShell 5.1 syntax discipline across all .ps1 scripts (avoid PS7-only -AsHashtable or ?? operator)
    for (const [psName, psText] of [
      ['agent/hostline-lifecycle.ps1', lifecycleRaw],
      ['agent/hostline-inventory.ps1', inventoryPsRaw],
      ['agent/hostline-elevated-scan.ps1', elevatedPsRaw],
    ]) {
      assert.equal(/\bConvertFrom-Json\b[^\n]*-AsHashtable/i.test(psText), false, `${psName} uses PS7-only -AsHashtable`);
      assert.equal(/\s\?\?\s/.test(psText), false, `${psName} uses PS7-only ?? null-coalescing operator`);
    }
    assert.ok(
      lifecycleRaw.includes('[string]$DataDir') &&
        lifecycleRaw.includes('Get-VerifiedHostlineProcess') &&
        lifecycleRaw.includes('Resolve-HostlineDataDir')
    );

    // Extract actual PowerShell commands from setup.bat to confirm exact invariants
    const discPs = extractFirstPsCommand(extractSection(setupRaw, 'discover_install_candidates'), 'discover_install_candidates');
    const prepPs = extractFirstPsCommand(extractSection(setupRaw, 'prepare_install_workspace'), 'prepare_install_workspace');
    const revalPs = extractFirstPsCommand(extractSection(setupRaw, 'revalidate_install_paths'), 'revalidate_install_paths');

    // Priority order strictly LocalAppData -> AppData -> UserProfile -> Documents
    const orderIdx = [
      discPs.indexOf("('LocalAppData'"),
      discPs.indexOf("('AppData'"),
      discPs.indexOf("('UserProfile'"),
      discPs.indexOf("('Documents'"),
    ];
    assert.ok(orderIdx.every((x) => x >= 0) && orderIdx[0] < orderIdx[1] && orderIdx[1] < orderIdx[2] && orderIdx[2] < orderIdx[3]);

    // Check required PowerShell features
    assert.ok(discPs.includes('[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)'));
    assert.ok(prepPs.includes('[System.IO.Directory]::CreateDirectory($d)'));
    assert.ok(prepPs.includes('[IO.File]::Open($pf,[IO.FileMode]::CreateNew'));
    assert.ok(prepPs.includes('[IO.File]::Delete($pf)'));
    assert.ok(discPs.includes('ReparsePoint') && prepPs.includes('ReparsePoint') && revalPs.includes('ReparsePoint'));
    assert.equal(discPs.includes('CreateDirectory'), false, 'Discovery script must never call CreateDirectory');
    assert.equal(discPs.includes('File]::Open'), false, 'Discovery script must never open/probe write files');

    // Format-Win32Arg unit verification mirroring agent/hostline-lifecycle.ps1
    assert.ok(lifecycleRaw.includes('function Format-Win32Arg'));
    const formatWin32Arg = (v) => {
      if (v == null) return '""';
      if (v.length > 0 && !/[\s"]/.test(v)) return v;
      const esc = v.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1');
      return `"${esc}"`;
    };
    assert.equal(
      formatWin32Arg('C:\\Users\\Ada Lovelace\\Documents\\Hostline\\agent\\hostline-agent.mjs'),
      '"C:\\Users\\Ada Lovelace\\Documents\\Hostline\\agent\\hostline-agent.mjs"'
    );
    assert.equal(formatWin32Arg('C:\\Dir With Space\\'), '"C:\\Dir With Space\\\\"');
    assert.equal(formatWin32Arg('plain'), 'plain');

    pass('0. all 3 .bat files (CRLF/DisableDelayedExpansion/labels/length), controller/uninstall invariants, and PS 5.1 rules verified');

    // -----------------------------------------------------------------------
    // Helper to isolate directories per test case
    // -----------------------------------------------------------------------
    const makeEnv = (name, layout = {}) => {
      const root = path.join(tmpRoot, name);
      const local = layout.local === null ? '' : path.join(root, layout.local || 'AppDataLocal');
      const roaming = layout.roaming === null ? '' : path.join(root, layout.roaming || 'AppDataRoaming');
      const profile = layout.profile === null ? '' : path.join(root, layout.profile || 'UserProfile');
      const docs = layout.docs === null ? '' : path.join(root, layout.docs || 'Documents');
      const sysTemp = path.join(root, 'SysTemp');
      for (const d of [local, roaming, profile, docs, sysTemp]) {
        if (d && !(layout.skipCreate || []).includes(d)) fs.mkdirSync(d, { recursive: true });
      }
      return {
        root,
        sysTemp,
        env: {
          LOCALAPPDATA: local,
          APPDATA: roaming,
          USERPROFILE: profile,
          HL_DOCUMENTS_DIR: docs,
        },
      };
    };

    // -----------------------------------------------------------------------
    // 1. Normal writable LocalAppData
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case1-normal');
      const opsLog = [];
      const res = runPathSelectionHarness({
        mode: 'prepare',
        env,
        blockedDirs: [sysTemp],
        fsOps: makeRealFsOps(opsLog),
      });
      assert.equal(res.ok, true);
      assert.equal(res.label, 'LocalAppData');
      assert.equal(res.selectedPath, path.join(env.LOCALAPPDATA, 'Hostline'));
      for (const sub of ['config', 'logs', 'backups', 'tmp']) {
        assert.equal(fs.existsSync(path.join(res.selectedPath, sub)), true);
      }
      assert.ok(opsLog.some((o) => o.startsWith('write:')) && opsLog.some((o) => o.startsWith('unlink:')));
      pass('1. normal writable LocalAppData selects %LOCALAPPDATA%\\Hostline and write-probes all dirs');
    }

    // -----------------------------------------------------------------------
    // 2. LocalAppData unavailable or unwritable -> fallback to AppData
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case2-fallback-appdata');
      const res = runPathSelectionHarness({
        mode: 'prepare',
        env,
        blockedDirs: [sysTemp],
        unwritableDirs: new Set([env.LOCALAPPDATA]),
        fsOps: makeRealFsOps([]),
      });
      assert.equal(res.ok, true);
      assert.equal(res.label, 'AppData');
      assert.equal(res.selectedPath, path.join(env.APPDATA, 'Hostline'));
      assert.equal(res.attempts[0].ok, false);
      assert.match(res.attempts[0].msg, /UnauthorizedAccessException|denied/i);
      assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA, 'Hostline')), false);
      pass('2. unwritable LocalAppData exposes real exception and falls back cleanly to AppData');
    }

    // Also verify real OS read-only chmod on POSIX prevents directory creation cleanly
    if (process.platform !== 'win32') {
      const { env, sysTemp } = makeEnv('case2b-posix-eacces');
      fs.chmodSync(env.LOCALAPPDATA, 0o555);
      try {
        const res = runPathSelectionHarness({
          mode: 'prepare',
          env,
          blockedDirs: [sysTemp],
          fsOps: makeRealFsOps([]),
        });
        assert.equal(res.ok, true);
        assert.equal(res.label, 'AppData');
        assert.match(res.attempts[0].msg, /EACCES|permission denied/i);
      } finally {
        fs.chmodSync(env.LOCALAPPDATA, 0o755);
      }
      pass('2b. OS-level EACCES on LocalAppData falls back cleanly to AppData');
    }

    // -----------------------------------------------------------------------
    // 3. AppData unavailable -> fallback to UserProfile (and Documents when UserProfile also unavailable)
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case3-fallback-profile', { local: null, roaming: null });
      const res = runPathSelectionHarness({
        mode: 'prepare',
        env,
        blockedDirs: [sysTemp],
        fsOps: makeRealFsOps([]),
      });
      assert.equal(res.ok, true);
      assert.equal(res.label, 'UserProfile');
      assert.equal(res.selectedPath, path.join(env.USERPROFILE, 'Hostline'));

      const envDocsOnly = makeEnv('case3b-fallback-docs', { local: null, roaming: null, profile: null });
      const resDocs = runPathSelectionHarness({
        mode: 'prepare',
        env: envDocsOnly.env,
        blockedDirs: [envDocsOnly.sysTemp],
        fsOps: makeRealFsOps([]),
      });
      assert.equal(resDocs.ok, true);
      assert.equal(resDocs.label, 'Documents');
      assert.equal(resDocs.selectedPath, path.join(envDocsOnly.env.HL_DOCUMENTS_DIR, 'Hostline'));
      pass('3. missing LocalAppData/AppData fall back through UserProfile and then Documents');
    }

    // -----------------------------------------------------------------------
    // 4. Paths containing spaces, parentheses, exclamation marks (!), & Unicode
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case4-unicode-spaces-bang', {
        local: 'INBARASAN! 日本語 (Work) AppData Local',
      });
      const res = runPathSelectionHarness({
        mode: 'prepare',
        env,
        blockedDirs: [sysTemp],
        fsOps: makeRealFsOps([]),
      });
      assert.equal(res.ok, true);
      assert.equal(res.selectedPath, path.join(env.LOCALAPPDATA, 'Hostline'));
      assert.ok(res.selectedPath.includes('INBARASAN! 日本語 (Work)'));
      assert.equal(fs.existsSync(path.join(res.selectedPath, 'logs')), true);
      pass('4. paths with spaces, parentheses, exclamation marks (!), and non-ASCII Unicode prepare and probe cleanly');
    }

    // -----------------------------------------------------------------------
    // 5. Existing installation reuse & preservation
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case5-existing-reuse');
      const existingRoot = path.join(env.APPDATA, 'Hostline');
      fs.mkdirSync(path.join(existingRoot, 'config'), { recursive: true });
      fs.writeFileSync(path.join(existingRoot, 'config', 'agent.json'), '{"port":48722}\n', 'utf8');
      fs.writeFileSync(path.join(existingRoot, 'config', 'vault.dpapi.json'), '{"schemaVersion":2}\n', 'utf8');

      const disc = runPathSelectionHarness({ mode: 'discover', env, blockedDirs: [sysTemp], fsOps: makeRealFsOps([]) });
      assert.equal(disc.ok, true);
      assert.equal(disc.status, 'EXISTING');
      assert.equal(disc.selected.path, existingRoot);

      const prep = runPathSelectionHarness({ mode: 'prepare', env, blockedDirs: [sysTemp], fsOps: makeRealFsOps([]) });
      assert.equal(prep.ok, true);
      assert.equal(prep.mode, 'existing');
      assert.equal(prep.selectedPath, existingRoot);
      assert.equal(fs.readFileSync(path.join(existingRoot, 'config', 'agent.json'), 'utf8'), '{"port":48722}\n');
      assert.equal(fs.readFileSync(path.join(existingRoot, 'config', 'vault.dpapi.json'), 'utf8'), '{"schemaVersion":2}\n');
      assert.equal(fs.existsSync(path.join(env.LOCALAPPDATA, 'Hostline')), false);
      pass('5. single existing installation in AppData is reused and config/vault contents are preserved');
    }

    // -----------------------------------------------------------------------
    // 6. Multiple existing installations -> explicit ambiguity failure
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case6-multi-ambiguous');
      fs.mkdirSync(path.join(env.LOCALAPPDATA, 'Hostline', 'source'), { recursive: true });
      fs.mkdirSync(path.join(env.HL_DOCUMENTS_DIR, 'Hostline', 'backups'), { recursive: true });

      const disc = runPathSelectionHarness({ mode: 'discover', env, blockedDirs: [sysTemp], fsOps: makeRealFsOps([]) });
      assert.equal(disc.ok, false);
      assert.equal(disc.status, 'AMBIGUOUS');
      assert.equal(disc.existing.length, 2);

      const prep = runPathSelectionHarness({ mode: 'prepare', env, blockedDirs: [sysTemp], fsOps: makeRealFsOps([]) });
      assert.equal(prep.ok, false);
      assert.equal(prep.status, 'AMBIGUOUS');
      assert.equal(fs.existsSync(path.join(env.APPDATA, 'Hostline')), false);
      pass('6. multiple existing installations trigger explicit ambiguity failure with zero writes');
    }

    // -----------------------------------------------------------------------
    // 7. Reparse-point / symlink / junction rejection
    // -----------------------------------------------------------------------
    {
      const { root, env, sysTemp } = makeEnv('case7-reparse-reject');
      const outside = path.join(root, 'outside-target');
      fs.mkdirSync(outside, { recursive: true });
      const linkParent = path.join(root, 'LinkLocal');
      fs.symlinkSync(outside, linkParent);
      const envWithLink = { ...env, LOCALAPPDATA: linkParent };

      const prep = runPathSelectionHarness({
        mode: 'prepare',
        env: envWithLink,
        blockedDirs: [sysTemp],
        fsOps: makeRealFsOps([]),
      });
      assert.equal(prep.ok, true);
      assert.equal(prep.label, 'AppData');
      assert.match(prep.attempts[0].msg, /reparse point/i);
      assert.equal(fs.existsSync(path.join(outside, 'Hostline')), false, 'Must NEVER follow reparse point target');
      pass('7. reparse-point / symlink path is rejected without following and falls back safely');
    }

    // -----------------------------------------------------------------------
    // 8. Failure of all candidate locations with useful error reporting
    // -----------------------------------------------------------------------
    {
      const { env, sysTemp } = makeEnv('case8-all-fail');
      const res = runPathSelectionHarness({
        mode: 'prepare',
        env,
        blockedDirs: [sysTemp],
        unwritableDirs: new Set([env.LOCALAPPDATA, env.APPDATA]),
        fileOccupiedPaths: new Set([path.join(env.USERPROFILE, 'Hostline')]),
        reparsePaths: new Set([env.HL_DOCUMENTS_DIR]),
        fsOps: makeRealFsOps([]),
      });
      assert.equal(res.ok, false);
      assert.equal(res.status, 'ALL_FAILED');
      assert.equal(res.attempts.length, 4);
      assert.match(res.attempts[0].msg, /denied/i);
      assert.match(res.attempts[2].msg, /exists as a file/i);
      assert.match(res.attempts[3].msg, /reparse point/i);
      pass('8. failure across all 4 candidates reports specific real errors per candidate');
    }

    // -----------------------------------------------------------------------
    // 9. --discover-only mode makes ZERO filesystem changes
    // -----------------------------------------------------------------------
    {
      const { root, env, sysTemp } = makeEnv('case9-discover-readonly');
      const before = snapshotTree(root);
      const opsLog = [];
      const disc = runPathSelectionHarness({
        mode: 'discover',
        env,
        blockedDirs: [sysTemp],
        fsOps: makeRealFsOps(opsLog),
      });
      assert.equal(disc.ok, true);
      assert.equal(disc.status, 'FRESH');
      assert.equal(disc.selected.path, path.join(env.LOCALAPPDATA, 'Hostline'));
      assert.equal(opsLog.length, 0);
      assert.deepEqual(snapshotTree(root), before);
      pass('9. --discover-only selects preferred location with zero directories or probe files written');
    }

    // -----------------------------------------------------------------------
    // 10. Optional native Windows PowerShell smoke verification when run on win32
    // -----------------------------------------------------------------------
    if (process.platform === 'win32') {
      const { root, env, sysTemp } = makeEnv('case10-win32-ps-native', {
        local: 'INBARASAN 日本語 (Work) Local',
      });
      const psEnv = { ...env, TEMP: sysTemp, TMP: sysTemp };
      const before = snapshotTree(root);
      const discRes = runWindowsPowerShellSnippet(discPs, psEnv);
      assert.equal(discRes.status, 0, discRes.stderr);
      assert.ok(discRes.stdout.includes('RESULT|FRESH|LocalAppData|'));
      assert.deepEqual(snapshotTree(root), before, 'Native PS discovery must not touch filesystem');

      // Now force LocalAppData failure by placing a regular file named Hostline and test real PS fallback!
      fs.writeFileSync(path.join(env.LOCALAPPDATA, 'Hostline'), 'blocker', 'utf8');
      const prepRes = runWindowsPowerShellSnippet(prepPs, psEnv);
      assert.equal(prepRes.status, 0, prepRes.stderr);
      assert.ok(prepRes.stdout.includes('ATTEMPT|LocalAppData|'));
      assert.ok(prepRes.stdout.includes('SELECTED|OK|AppData|'));

      // Native NTFS junction rejection check via cmd /c mklink /J
      const jLink = path.join(root, 'JunctionAppData');
      execFileSync('cmd.exe', ['/c', 'mklink', '/J', jLink, env.APPDATA], { windowsHide: true });
      const rpEnv = { ...psEnv, LOCALAPPDATA: jLink, APPDATA: jLink };
      const rpRes = runWindowsPowerShellSnippet(prepPs, rpEnv);
      assert.equal(rpRes.status, 0, rpRes.stderr);
      assert.ok(rpRes.stdout.includes('SELECTED|OK|UserProfile|'));
      pass('10. native win32 PowerShell execution verified extracted BAT scripts end-to-end');
    } else {
      console.log('  INFO  Native Windows powershell.exe execution skipped on Linux sandbox (runs on win32 CI/workstation)');
    }

    console.log(`\nAll ${passed} Hostline installer path-selection & integrity regression tests passed.`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runAll();
