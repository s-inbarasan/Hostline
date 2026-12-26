/**
 * Hostline Extensible System-Wide Tool & Dependency Inventory Engine.
 *
 * Zero external npm dependencies; runs strictly locally inside the Hostline agent:
 * - Built-in declarative tool registry covering Node.js, npm, Bun, Python, pip,
 *   Git, Git LFS, PowerShell, Windows Terminal, Java, .NET, C/C++ compilers,
 *   VS Build Tools, CMake, Ninja, Rust/Cargo, Android SDK/ADB, Gradle,
 *   Docker, FFmpeg, Edge, and Chrome.
 * - Loads optional custom user definitions from <dataDir>/config/tool-registry.json.
 * - Supports multi-drive Windows discovery (via hostline-inventory.ps1) and
 *   multi-root POSIX discovery for Linux/macOS and automated integration tests.
 * - Reports real access-denied / inaccessible folders into skippedLocations and
 *   marks partial: true rather than pretending nothing exists or swallowing errors.
 * - Supports cancellation via AbortController, prevents duplicate concurrent scans,
 *   persists inventory-cache.json atomically, detects stale caches (>24h), and
 *   recovers interrupted scans cleanly on agent startup.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';

const CACHE_STALE_MS = 24 * 60 * 60 * 1000;

export const BUILTIN_TOOL_REGISTRY = [
  {
    id: 'nodejs',
    displayName: 'Node.js',
    category: 'runtime',
    description: 'JavaScript runtime used by Hostline agent and MCP integrations.',
    executables: ['node.exe', 'node'],
    versionArgs: ['-v'],
    envVars: [],
    windowsRegistryDisplayPatterns: ['Node.js'],
    requiredDependencies: [],
    capabilities: ['mcp-agent-runtime', 'javascript', 'es-modules'],
    minVersion: '20.0.0',
    recommended: true,
  },
  {
    id: 'npm',
    displayName: 'npm',
    category: 'package-manager',
    description: 'Node package manager for script execution and package management.',
    executables: ['npm.cmd', 'npm.exe', 'npm'],
    versionArgs: ['-v'],
    requiredDependencies: ['nodejs'],
    capabilities: ['package-manager', 'npm-scripts'],
    minVersion: '9.0.0',
    recommended: true,
  },
  {
    id: 'bun',
    displayName: 'Bun',
    category: 'package-manager',
    description: 'Fast JavaScript runtime and locked-dependency installer matching CI.',
    executables: ['bun.exe', 'bun'],
    versionArgs: ['--version'],
    envVars: ['BUN_INSTALL'],
    requiredDependencies: [],
    capabilities: ['frozen-lockfile-install', 'js-runtime'],
    minVersion: '1.0.0',
    recommended: false,
  },
  {
    id: 'python',
    displayName: 'Python',
    category: 'runtime',
    description: 'Python interpreter for scripts, automation, and AI tooling.',
    executables: ['python.exe', 'python3', 'python', 'py.exe'],
    versionArgs: ['--version'],
    envVars: ['PYTHON_HOME', 'PYTHONPATH'],
    windowsRegistryDisplayPatterns: ['Python 3'],
    requiredDependencies: [],
    capabilities: ['python-runtime', 'scripting'],
    minVersion: '3.9.0',
    recommended: false,
  },
  {
    id: 'pip',
    displayName: 'pip',
    category: 'package-manager',
    description: 'Python package installer for local libraries and CLI tools.',
    executables: ['pip.exe', 'pip3', 'pip'],
    versionArgs: ['--version'],
    requiredDependencies: ['python'],
    capabilities: ['python-packages'],
    recommended: false,
  },
  {
    id: 'git',
    displayName: 'Git',
    category: 'vcs',
    description: 'Distributed version control system for repositories and updates.',
    executables: ['git.exe', 'git'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['Git'],
    requiredDependencies: [],
    capabilities: ['version-control', 'diff-status'],
    minVersion: '2.30.0',
    recommended: true,
  },
  {
    id: 'git-lfs',
    displayName: 'Git LFS',
    category: 'vcs',
    description: 'Git Large File Storage extension for binary repository assets.',
    executables: ['git-lfs.exe', 'git-lfs'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['Git LFS'],
    requiredDependencies: ['git'],
    capabilities: ['large-file-storage'],
    recommended: false,
  },
  {
    id: 'powershell',
    displayName: 'Windows PowerShell',
    category: 'shell',
    description: 'Built-in Windows automation shell used for safe lifecycle and DPAPI checks.',
    executables: ['powershell.exe'],
    versionArgs: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'],
    requiredDependencies: [],
    capabilities: ['windows-lifecycle', 'dpapi-protection'],
    minVersion: '5.1',
    recommended: true,
  },
  {
    id: 'pwsh',
    displayName: 'PowerShell 7+',
    category: 'shell',
    description: 'Modern cross-platform PowerShell runtime.',
    executables: ['pwsh.exe', 'pwsh'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['PowerShell 7'],
    requiredDependencies: [],
    capabilities: ['modern-powershell', 'interactive-shell'],
    minVersion: '7.0.0',
    recommended: false,
  },
  {
    id: 'windows-terminal',
    displayName: 'Windows Terminal',
    category: 'shell',
    description: 'Tabbed Windows terminal host for shells and developer workflows.',
    executables: ['wt.exe'],
    versionArgs: [],
    windowsRegistryDisplayPatterns: ['Windows Terminal'],
    requiredDependencies: [],
    capabilities: ['terminal-host'],
    recommended: false,
  },
  {
    id: 'java',
    displayName: 'Java JDK / JRE',
    category: 'runtime',
    description: 'Java runtime and compiler required for JVM, Gradle, and Android builds.',
    executables: ['java.exe', 'java'],
    versionArgs: ['-version'],
    envVars: ['JAVA_HOME'],
    windowsRegistryDisplayPatterns: ['Java', 'OpenJDK', 'Temurin', 'Adoptium'],
    requiredDependencies: [],
    capabilities: ['jvm-runtime', 'android-prerequisite'],
    recommended: false,
  },
  {
    id: 'dotnet',
    displayName: '.NET SDK / Runtime',
    category: 'sdk',
    description: '.NET CLI and runtime for C#, F#, and Windows native builds.',
    executables: ['dotnet.exe', 'dotnet'],
    versionArgs: ['--version'],
    envVars: ['DOTNET_ROOT'],
    windowsRegistryDisplayPatterns: ['Microsoft .NET'],
    requiredDependencies: [],
    capabilities: ['dotnet-build', 'csharp'],
    recommended: false,
  },
  {
    id: 'c-cpp-compiler',
    displayName: 'C / C++ Compiler',
    category: 'compiler',
    description: 'Native C/C++ compiler toolchain (MSVC cl.exe, Clang, or GCC).',
    executables: ['cl.exe', 'clang.exe', 'clang', 'gcc.exe', 'gcc', 'g++.exe', 'g++'],
    versionArgs: ['--version'],
    requiredDependencies: [],
    capabilities: ['native-compilation'],
    recommended: false,
  },
  {
    id: 'vs-build-tools',
    displayName: 'Visual Studio Build Tools',
    category: 'compiler',
    description: 'Microsoft Visual Studio / Build Tools locator (vswhere) and native SDKs.',
    executables: ['vswhere.exe'],
    versionArgs: ['-latest', '-property', 'installationVersion'],
    windowsRegistryDisplayPatterns: ['Visual Studio', 'Build Tools'],
    requiredDependencies: [],
    capabilities: ['msvc-toolchain', 'windows-sdk'],
    recommended: false,
  },
  {
    id: 'cmake',
    displayName: 'CMake',
    category: 'compiler',
    description: 'Cross-platform build system generator for C/C++ projects.',
    executables: ['cmake.exe', 'cmake'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['CMake'],
    requiredDependencies: [],
    capabilities: ['cpp-build-generation'],
    recommended: false,
  },
  {
    id: 'ninja',
    displayName: 'Ninja',
    category: 'compiler',
    description: 'Small, high-speed build runner commonly paired with CMake.',
    executables: ['ninja.exe', 'ninja'],
    versionArgs: ['--version'],
    requiredDependencies: [],
    capabilities: ['fast-build-runner'],
    recommended: false,
  },
  {
    id: 'rust',
    displayName: 'Rust & Cargo',
    category: 'compiler',
    description: 'Rust compiler and Cargo package/build manager.',
    executables: ['cargo.exe', 'cargo', 'rustc.exe', 'rustc'],
    versionArgs: ['--version'],
    envVars: ['CARGO_HOME', 'RUSTUP_HOME'],
    requiredDependencies: [],
    capabilities: ['rust-toolchain', 'cargo-build'],
    recommended: false,
  },
  {
    id: 'android-sdk',
    displayName: 'Android SDK / ADB',
    category: 'sdk',
    description: 'Android Debug Bridge and platform SDK tools.',
    executables: ['adb.exe', 'adb', 'sdkmanager.bat'],
    versionArgs: ['version'],
    envVars: ['ANDROID_HOME', 'ANDROID_SDK_ROOT'],
    windowsRegistryDisplayPatterns: ['Android Studio'],
    requiredDependencies: ['java'],
    capabilities: ['android-adb', 'mobile-debugging'],
    recommended: false,
  },
  {
    id: 'gradle',
    displayName: 'Gradle',
    category: 'sdk',
    description: 'Build automation tool for JVM and Android projects.',
    executables: ['gradle.bat', 'gradle.exe', 'gradle'],
    versionArgs: ['--version'],
    envVars: ['GRADLE_HOME'],
    requiredDependencies: ['java'],
    capabilities: ['jvm-build', 'android-build'],
    recommended: false,
  },
  {
    id: 'docker',
    displayName: 'Docker / Containers',
    category: 'container',
    description: 'Docker CLI and container runtime for isolated development.',
    executables: ['docker.exe', 'docker'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['Docker Desktop'],
    requiredDependencies: [],
    capabilities: ['container-runtime', 'compose'],
    recommended: false,
  },
  {
    id: 'ffmpeg',
    displayName: 'FFmpeg',
    category: 'media',
    description: 'Audio and video processing and transcoding CLI.',
    executables: ['ffmpeg.exe', 'ffmpeg'],
    versionArgs: ['-version'],
    requiredDependencies: [],
    capabilities: ['media-transcoding'],
    recommended: false,
  },
  {
    id: 'edge',
    displayName: 'Microsoft Edge',
    category: 'browser',
    description: 'Built-in Windows browser compatible with Hostline local dashboard.',
    executables: ['msedge.exe', 'microsoft-edge'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['Microsoft Edge'],
    requiredDependencies: [],
    capabilities: ['browser-dashboard'],
    recommended: false,
  },
  {
    id: 'chrome',
    displayName: 'Google Chrome',
    category: 'browser',
    description: 'Browser supported for opening the Hostline web dashboard.',
    executables: ['chrome.exe', 'google-chrome', 'chromium'],
    versionArgs: ['--version'],
    windowsRegistryDisplayPatterns: ['Google Chrome'],
    requiredDependencies: [],
    capabilities: ['browser-dashboard'],
    recommended: false,
  },
];

function compareSemver(a, b) {
  const parse = (v) =>
    String(v || '')
      .replace(/^v/i, '')
      .split('.')
      .slice(0, 3)
      .map((n) => parseInt(n.replace(/[^\d]/g, ''), 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function extractVersion(rawText, customRegex = null) {
  const text = String(rawText || '');
  if (customRegex) {
    try {
      const m = text.match(new RegExp(customRegex));
      if (m?.[1]) return m[1];
      if (m?.[0]) return m[0];
    } catch {
      // Fallback cleanly to standard pattern
    }
  }
  const m = text.match(/\d+\.\d+(?:\.\d+)?/);
  return m ? m[0] : null;
}

const SAFE_WIN_WRAPPER_BASENAMES = new Set(['npm.cmd', 'gradle.bat', 'sdkmanager.bat', 'npx.cmd']);

function execProbe(exePath, args, signal, timeoutMs = 3000) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ ok: false, aborted: true, output: '', errorCode: 'CANCELLED' });
      return;
    }
    const ext = path.extname(exePath).toLowerCase();
    const base = path.basename(exePath).toLowerCase();
    const isWinWrapper = process.platform === 'win32' && (ext === '.cmd' || ext === '.bat');
    if (isWinWrapper && !SAFE_WIN_WRAPPER_BASENAMES.has(base)) {
      resolve({
        ok: false,
        aborted: false,
        output: '',
        errorCode: 'WRAPPER_NOT_ALLOWLISTED',
        errorMessage: `Skipped version probe for unallowlisted batch wrapper: ${base}`,
      });
      return;
    }
    try {
      const spawnBin = isWinWrapper ? (process.env.ComSpec || 'cmd.exe') : exePath;
      const spawnArgs = isWinWrapper ? ['/d', '/s', '/c', exePath, ...args.map((a) => String(a).replace(/[&|<>^%]/g, ''))] : args;
      const child = execFile(
        spawnBin,
        spawnArgs,
        {
          shell: false,
          timeout: timeoutMs,
          maxBuffer: 256 * 1024,
          windowsHide: true,
          signal,
        },
        (err, stdout, stderr) => {
          const combined = `${stdout || ''}\n${stderr || ''}`.trim();
          if (err) {
            if (err.name === 'AbortError' || signal?.aborted) {
              resolve({ ok: false, aborted: true, output: combined, errorCode: 'CANCELLED' });
              return;
            }
            resolve({
              ok: false,
              aborted: false,
              output: combined,
              errorCode: err.code || 'EXEC_FAILED',
              errorMessage: err.message,
            });
            return;
          }
          resolve({ ok: true, aborted: false, output: combined, errorCode: null });
        }
      );
      child.on('error', (err) => {
        resolve({
          ok: false,
          aborted: Boolean(signal?.aborted),
          output: '',
          errorCode: err?.code || 'SPAWN_ERROR',
          errorMessage: err?.message,
        });
      });
    } catch (err) {
      resolve({
        ok: false,
        aborted: Boolean(signal?.aborted),
        output: '',
        errorCode: err?.code || 'SPAWN_ERROR',
        errorMessage: err?.message,
      });
    }
  });
}

function loadCustomDefinitions(customRegistryPath) {
  if (!customRegistryPath || !fs.existsSync(customRegistryPath)) return [];
  try {
    const raw = fs.readFileSync(customRegistryPath, 'utf8');
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tools) ? parsed.tools : [];
    const safe = [];
    for (const item of items.slice(0, 64)) {
      if (!item || typeof item !== 'object') continue;
      const id = String(item.id || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const displayName = String(item.displayName || '').trim();
      const executables = Array.isArray(item.executables)
        ? item.executables.map((e) => String(e || '').trim()).filter((e) => e && !e.includes('/') && !e.includes('\\'))
        : [];
      if (!id || !displayName || executables.length === 0) continue;
      safe.push({
        id,
        displayName: displayName.slice(0, 80),
        category: [
          'runtime', 'package-manager', 'vcs', 'shell', 'compiler',
          'sdk', 'container', 'media', 'browser', 'editor', 'custom',
        ].includes(item.category)
          ? item.category
          : 'custom',
        description: String(item.description || 'Custom local tool definition.').slice(0, 200),
        executables: executables.slice(0, 8),
        versionArgs: Array.isArray(item.versionArgs)
          ? item.versionArgs.map((a) => String(a)).slice(0, 4)
          : ['--version'],
        versionRegex: typeof item.versionRegex === 'string' ? item.versionRegex.slice(0, 80) : undefined,
        envVars: Array.isArray(item.envVars) ? item.envVars.map((v) => String(v)).slice(0, 4) : [],
        requiredDependencies: Array.isArray(item.requiredDependencies)
          ? item.requiredDependencies.map((d) => String(d)).slice(0, 8)
          : [],
        capabilities: Array.isArray(item.capabilities)
          ? item.capabilities.map((c) => String(c)).slice(0, 8)
          : [],
        minVersion: typeof item.minVersion === 'string' ? item.minVersion.slice(0, 24) : undefined,
        recommended: Boolean(item.recommended),
        custom: true,
      });
    }
    return safe;
  } catch {
    return [];
  }
}

export function createInventoryEngine({
  dataDir,
  agentDir,
  extraRoots = [],
  writeAtomicPrivateFile,
  recordLog,
  appendAudit,
  emitEvent,
}) {
  const cacheFile = path.join(dataDir, 'inventory-cache.json');
  const customRegistryFile = path.join(dataDir, 'config', 'tool-registry.json');
  let activeAbortController = null;
  let activePromise = null;

  const emptyDiff = () => ({
    newlyInstalled: [],
    updated: [],
    missing: [],
    unavailable: [],
    alreadyAvailable: [],
  });

  const defaultState = () => ({
    scanId: null,
    status: 'idle',
    partial: false,
    stale: true,
    cacheRestored: false,
    elevationUsed: false,
    startedAt: null,
    completedAt: null,
    lastSyncedAt: null,
    progressPercent: 0,
    currentPhase: 'No system scan run yet.',
    drivesInspected: [],
    locationsScanned: 0,
    skippedLocations: [],
    tools: [],
    customRegistryLoaded: 0,
    diff: emptyDiff(),
  });

  let state = defaultState();

  function computeStale(targetState) {
    if (!targetState.lastSyncedAt) return true;
    const t = Date.parse(targetState.lastSyncedAt);
    if (!Number.isFinite(t)) return true;
    return Date.now() - t > CACHE_STALE_MS;
  }

  function saveCache() {
    try {
      const payload = { ...state, stale: computeStale(state) };
      if (writeAtomicPrivateFile) {
        writeAtomicPrivateFile(cacheFile, JSON.stringify(payload, null, 2));
      } else {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
        fs.writeFileSync(cacheFile, JSON.stringify(payload, null, 2), 'utf8');
      }
    } catch (err) {
      recordLog?.('WARN', 'inventory', `Failed to save inventory-cache.json: ${err.message}`);
    }
  }

  function loadCacheOnStartup() {
    if (!fs.existsSync(cacheFile)) return;
    try {
      const loaded = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (!loaded || typeof loaded !== 'object') return;
      const wasScanning = loaded.status === 'scanning';
      state = {
        ...defaultState(),
        ...loaded,
        cacheRestored: true,
        status: wasScanning ? 'interrupted' : loaded.status || 'idle',
        progressPercent: wasScanning ? 0 : Number(loaded.progressPercent || 0),
        currentPhase: wasScanning
          ? 'Previous scan was interrupted before completing. Run Scan & Sync to refresh.'
          : loaded.currentPhase || 'Cached inventory restored.',
        errorMessage: wasScanning
          ? 'Previous system scan was interrupted cleanly during shutdown or crash.'
          : loaded.errorMessage,
      };
      state.stale = wasScanning || computeStale(state);
      if (wasScanning) {
        saveCache();
        recordLog?.('WARN', 'inventory', 'Recovered interrupted inventory scan state from inventory-cache.json.');
      }
    } catch (err) {
      recordLog?.('WARN', 'inventory', `Ignoring corrupt inventory cache: ${err.message}`);
    }
  }

  loadCacheOnStartup();

  function getRegistryWithCustom() {
    const custom = loadCustomDefinitions(customRegistryFile);
    const merged = [...BUILTIN_TOOL_REGISTRY];
    for (const item of custom) {
      const idx = merged.findIndex((t) => t.id === item.id);
      if (idx >= 0) merged[idx] = { ...merged[idx], ...item, custom: true };
      else merged.push(item);
    }
    return { registry: merged, customCount: custom.length };
  }

  async function collectPosixAndRootCandidates(extraScanRoots, targetExeNames, signal) {
    const drivesInspected = [];
    const skippedLocations = [];
    const candidates = [];
    const seenFiles = new Set();
    const seenSkipped = new Set();
    let locationsScanned = 0;

    const addSkipped = (p, reason, code = 'ACCESS_DENIED', requiresElevation = true) => {
      if (seenSkipped.has(p)) return;
      seenSkipped.add(p);
      skippedLocations.push({ path: p, reason, code, requiresElevation });
    };

    const addFile = (filePath, source) => {
      const resolved = path.resolve(filePath);
      if (seenFiles.has(resolved)) return;
      seenFiles.add(resolved);
      candidates.push({
        name: path.basename(resolved),
        path: resolved,
        source,
      });
    };

    const targetSet = new Set(targetExeNames.map((n) => n.toLowerCase()));
    const skipDirNames = new Set(['node_modules', '.git', '.cache', 'proc', 'sys', 'dev']);

    const scanDir = (dirPath, source, depthRemaining) => {
      if (signal.aborted || depthRemaining < 0) return;
      let st;
      try {
        st = fs.lstatSync(dirPath);
      } catch (err) {
        if (err?.code === 'EACCES' || err?.code === 'EPERM') {
          addSkipped(dirPath, err.message, 'ACCESS_DENIED', true);
        }
        return;
      }
      if (st.isSymbolicLink()) {
        addSkipped(dirPath, 'Symlink skipped safely during directory scan.', 'REPARSE_POINT', false);
        return;
      }
      if (!st.isDirectory()) return;

      let entries;
      try {
        entries = fs.readdirSync(dirPath, { withFileTypes: true });
      } catch (err) {
        if (err?.code === 'EACCES' || err?.code === 'EPERM') {
          addSkipped(dirPath, err.message, 'ACCESS_DENIED', true);
        } else {
          addSkipped(dirPath, err?.message || 'Could not read directory.', 'IO_ERROR', false);
        }
        return;
      }
      locationsScanned += 1;

      for (const ent of entries) {
        if (signal.aborted) return;
        const full = path.join(dirPath, ent.name);
        if (ent.isFile() || ent.isSymbolicLink()) {
          if (targetSet.has(ent.name.toLowerCase())) {
            addFile(full, source);
          }
        } else if (ent.isDirectory() && depthRemaining > 0 && !skipDirNames.has(ent.name)) {
          scanDir(full, source, depthRemaining - 1);
        }
      }
    };

    // Inspect PATH entries
    const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    for (const pDir of pathDirs) {
      if (signal.aborted) break;
      scanDir(pDir, 'path', 0);
    }

    // Standard well-known locations
    const home = os.homedir();
    const wellKnown = [
      path.join(home, '.bun', 'bin'),
      path.join(home, '.cargo', 'bin'),
      path.join(home, '.local', 'bin'),
      path.join(home, '.dotnet'),
    ];
    for (const wk of wellKnown) {
      if (signal.aborted) break;
      if (fs.existsSync(wk)) scanDir(wk, 'well-known', 1);
    }

    // Multi-drive / extra custom roots (supports simulating multiple drives/volumes in tests)
    const configuredEnvRoots = (process.env.HOSTLINE_INVENTORY_ROOTS || '')
      .split(path.delimiter)
      .map((s) => s.trim())
      .filter(Boolean);
    const rootsToScan = Array.from(new Set([...extraScanRoots, ...configuredEnvRoots, ...extraRoots]));

    if (rootsToScan.length === 0) {
      drivesInspected.push({
        name: '/',
        label: 'System Root',
        driveType: 'Fixed',
        filesystem: process.platform === 'darwin' ? 'APFS' : 'ext4',
        totalBytes: 0,
        freeBytes: 0,
        accessible: true,
      });
    } else {
      for (const r of rootsToScan) {
        if (signal.aborted) break;
        const abs = path.resolve(r);
        let accessible = true;
        let skippedReason;
        try {
          fs.accessSync(abs, fs.constants.R_OK);
        } catch (err) {
          accessible = false;
          skippedReason = err.message;
          addSkipped(abs, err.message, 'ACCESS_DENIED', true);
        }
        drivesInspected.push({
          name: abs,
          label: path.basename(abs) || abs,
          driveType: 'MountedRoot',
          filesystem: 'Local',
          totalBytes: 0,
          freeBytes: 0,
          accessible,
          ...(skippedReason ? { skippedReason } : {}),
        });
        if (accessible) {
          scanDir(abs, 'drive-scan', 3);
        }
      }
    }

    return {
      elevated: typeof process.geteuid === 'function' ? process.geteuid() === 0 : false,
      locationsScanned,
      drives: drivesInspected,
      skippedLocations,
      candidates,
      registryApps: [],
    };
  }

  async function collectWindowsCandidates(targetExeNames, elevated, extraScanRoots, signal) {
    const scriptName = elevated ? 'hostline-elevated-scan.ps1' : 'hostline-inventory.ps1';
    const scriptPath = path.join(agentDir, scriptName);
    if (!fs.existsSync(scriptPath)) {
      return collectPosixAndRootCandidates(extraScanRoots, targetExeNames, signal);
    }

    if (elevated) {
      const tmpJson = path.join(dataDir, 'tmp', `elevated-inv-${crypto.randomBytes(6).toString('hex')}.json`);
      fs.mkdirSync(path.dirname(tmpJson), { recursive: true });
      const res = await execProbe(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-OutFile', tmpJson],
        signal,
        90000
      );
      if (fs.existsSync(tmpJson)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(tmpJson, 'utf8'));
          fs.rmSync(tmpJson, { force: true });
          return parsed;
        } catch {
          fs.rmSync(tmpJson, { force: true });
        }
      }
      // If UAC was declined or canceled, fall back to standard read-only scan and note partial permission warning
      const fallback = await collectWindowsCandidates(targetExeNames, false, extraScanRoots, signal);
      fallback.skippedLocations = [
        ...(fallback.skippedLocations || []),
        {
          path: 'Windows UAC Elevation',
          reason: res.errorMessage || 'Elevated scan prompt was declined or canceled; protected paths remain unread.',
          code: 'ACCESS_DENIED',
          requiresElevation: true,
        },
      ];
      return fallback;
    }

    const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath];
    for (const er of [...extraRoots, ...extraScanRoots]) {
      args.push('-ExtraRoots', String(er));
    }
    for (const exeName of (targetExeNames || []).slice(0, 128)) {
      const leaf = path.basename(String(exeName || '').trim());
      if (/^[a-z0-9._-]{1,80}$/i.test(leaf)) {
        args.push('-TargetExecutables', leaf);
      }
    }
    const res = await execProbe('powershell.exe', args, signal, 45000);
    if (res.aborted) {
      throw Object.assign(new Error('Scan cancelled by operator.'), { code: 'CANCELLED' });
    }
    if (res.output) {
      try {
        return JSON.parse(res.output);
      } catch {
        // Fall through cleanly
      }
    }
    return collectPosixAndRootCandidates(extraScanRoots, targetExeNames, signal);
  }

  function computeDiff(previousTools, nextTools) {
    const prevMap = new Map((previousTools || []).map((t) => [t.id, t]));
    const newlyInstalled = [];
    const updated = [];
    const missing = [];
    const unavailable = [];
    const alreadyAvailable = [];

    for (const tool of nextTools) {
      const prev = prevMap.get(tool.id);
      if (tool.available) {
        if (!prev || !prev.available) {
          newlyInstalled.push(tool.id);
        } else if (prev.version !== tool.version) {
          updated.push({
            id: tool.id,
            displayName: tool.displayName,
            from: prev.version,
            to: tool.version,
          });
        } else {
          alreadyAvailable.push(tool.id);
        }
        if (!tool.usableByCurrentUser) {
          unavailable.push(tool.id);
        }
      } else {
        if (prev?.available) {
          unavailable.push(tool.id);
        } else if (tool.recommended) {
          missing.push(tool.id);
        }
      }
    }

    return { newlyInstalled, updated, missing, unavailable, alreadyAvailable };
  }

  async function runScan({ elevated = false, customRoots = [], trigger = 'scan' } = {}) {
    if (activePromise) {
      const err = new Error('A system tool scan is already in progress.');
      err.code = 'SCAN_ALREADY_RUNNING';
      throw err;
    }

    const previousTools = Array.isArray(state.tools) ? state.tools : [];
    const scanId = `scan-${crypto.randomBytes(4).toString('hex')}`;
    const startedAt = new Date().toISOString();
    activeAbortController = new AbortController();
    const signal = activeAbortController.signal;

    const { registry, customCount } = getRegistryWithCustom();

    state = {
      ...state,
      scanId,
      status: 'scanning',
      partial: false,
      stale: false,
      cacheRestored: false,
      elevationUsed: false,
      startedAt,
      completedAt: null,
      progressPercent: 10,
      currentPhase: 'Inspecting local drives, PATH, and installation roots...',
      customRegistryLoaded: customCount,
      errorMessage: undefined,
    };
    saveCache();
    emitEvent?.('inventory.scan.started', state);

    activePromise = (async () => {
      try {
        const exeNames = Array.from(new Set(registry.flatMap((d) => d.executables || [])));
        const raw = process.platform === 'win32'
          ? await collectWindowsCandidates(exeNames, elevated, customRoots, signal)
          : await collectPosixAndRootCandidates(customRoots, exeNames, signal);

        if (signal.aborted) {
          throw Object.assign(new Error('Scan cancelled by operator.'), { code: 'CANCELLED' });
        }

        state = {
          ...state,
          elevationUsed: Boolean(raw.elevated),
          drivesInspected: Array.isArray(raw.drives) ? raw.drives : [],
          locationsScanned: Number(raw.locationsScanned || 0),
          skippedLocations: Array.isArray(raw.skippedLocations) ? raw.skippedLocations : [],
          progressPercent: 55,
          currentPhase: 'Verifying detected tool versions and current-user permissions...',
        };
        emitEvent?.('inventory.scan.progress', state);

        const candidates = Array.isArray(raw.candidates) ? raw.candidates : [];
        const registryApps = Array.isArray(raw.registryApps) ? raw.registryApps : [];
        const discoveredTools = [];

        for (let i = 0; i < registry.length; i += 1) {
          if (signal.aborted) {
            throw Object.assign(new Error('Scan cancelled by operator.'), { code: 'CANCELLED' });
          }

          const def = registry[i];
          const exeLowerSet = new Set((def.executables || []).map((e) => e.toLowerCase()));
          const matches = candidates.filter((c) => exeLowerSet.has(String(c.name || '').toLowerCase()));

          // Priority order: PATH -> env-var -> program-files -> appdata -> drive-scan -> well-known -> registry
          const sourceRank = {
            path: 1,
            'env-var': 2,
            'program-files': 3,
            appdata: 4,
            'drive-scan': 5,
            'well-known': 6,
            registry: 7,
            custom: 8,
          };
          matches.sort((a, b) => (sourceRank[a.source] || 99) - (sourceRank[b.source] || 99));

          let primary = matches[0] || null;
          let version = null;
          let usableByCurrentUser = false;
          let requiresAdditionalPermissions = false;
          let notes;

          if (primary) {
            try {
              fs.accessSync(primary.path, fs.constants.R_OK);
              if (process.platform !== 'win32') {
                fs.accessSync(primary.path, fs.constants.X_OK);
              }
              usableByCurrentUser = true;
            } catch (err) {
              usableByCurrentUser = false;
              requiresAdditionalPermissions = err?.code === 'EACCES' || err?.code === 'EPERM';
              notes = `Current user cannot execute ${primary.path}: ${err.message}`;
            }

            if (usableByCurrentUser && Array.isArray(def.versionArgs) && def.versionArgs.length > 0) {
              const probe = await execProbe(primary.path, def.versionArgs, signal, 3000);
              if (probe.aborted) {
                throw Object.assign(new Error('Scan cancelled by operator.'), { code: 'CANCELLED' });
              }
              if (probe.ok || probe.output) {
                version = extractVersion(probe.output, def.versionRegex);
              } else if (probe.errorCode === 'EACCES' || probe.errorCode === 'EPERM') {
                usableByCurrentUser = false;
                requiresAdditionalPermissions = true;
                notes = `Access denied running ${primary.path}`;
              }
            }
          } else if (Array.isArray(def.windowsRegistryDisplayPatterns) && registryApps.length > 0) {
            const regMatch = registryApps.find((app) =>
              def.windowsRegistryDisplayPatterns.some((pat) =>
                String(app.displayName || '').toLowerCase().includes(pat.toLowerCase())
              )
            );
            if (regMatch) {
              primary = {
                path: regMatch.installLocation || null,
                source: 'registry',
              };
              version = regMatch.displayVersion || null;
              notes = 'Detected via Windows Registry metadata; executable not present on PATH.';
            }
          }

          const available = Boolean(primary);
          let compatible = available;
          if (available && def.minVersion && version) {
            compatible = compareSemver(version, def.minVersion) >= 0;
            if (!compatible) {
              notes = `Detected version ${version} is older than recommended ${def.minVersion}.`;
            }
          }

          discoveredTools.push({
            id: def.id,
            displayName: def.displayName,
            category: def.category,
            description: def.description,
            version,
            executablePath: primary?.path || null,
            allDetectedPaths: Array.from(new Set(matches.map((m) => m.path))),
            source: primary ? (def.custom ? 'custom' : primary.source) : 'unavailable',
            available,
            compatible,
            ...(def.minVersion ? { minVersion: def.minVersion } : {}),
            requiredDependencies: Array.isArray(def.requiredDependencies) ? def.requiredDependencies : [],
            capabilities: Array.isArray(def.capabilities) ? def.capabilities : [],
            usableByCurrentUser,
            requiresAdditionalPermissions,
            recommended: Boolean(def.recommended),
            ...(def.custom ? { custom: true } : {}),
            ...(notes ? { notes } : {}),
          });

          const pct = Math.min(95, 55 + Math.round(((i + 1) / Math.max(1, registry.length)) * 40));
          if (i % 4 === 0 || i === registry.length - 1) {
            state = { ...state, progressPercent: pct };
            emitEvent?.('inventory.scan.progress', {
              scanId,
              progressPercent: pct,
              currentPhase: `Checked ${i + 1} / ${registry.length} tools...`,
            });
          }
        }

        // Dependency & readiness evaluation: never show Ready if a required dependency is missing.
        const availMap = new Map(discoveredTools.map((t) => [t.id, t]));
        for (const tool of discoveredTools) {
          const reqDeps = Array.isArray(tool.requiredDependencies) ? tool.requiredDependencies : [];
          const missingDependencies = reqDeps.filter((depId) => {
            const dep = availMap.get(depId);
            return !dep || !dep.available;
          });
          tool.missingDependencies = missingDependencies;
          if (!tool.available) {
            tool.readinessState = 'missing';
          } else if (tool.requiresAdditionalPermissions || !tool.usableByCurrentUser) {
            tool.readinessState = 'permission-required';
            tool.compatible = false;
          } else if (!tool.compatible) {
            tool.readinessState = 'incompatible';
          } else if (missingDependencies.length > 0) {
            tool.readinessState = 'missing-dependency';
            tool.compatible = false;
            tool.notes = tool.notes
              ? `${tool.notes} Missing required dependency: ${missingDependencies.join(', ')}.`
              : `Missing required dependency: ${missingDependencies.join(', ')}.`;
          } else {
            tool.readinessState = 'ready';
          }
        }

        const nowIso = new Date().toISOString();
        const hasSkipped =
          state.skippedLocations.length > 0 || state.drivesInspected.some((d) => !d.accessible);
        const diff = computeDiff(previousTools, discoveredTools);

        state = {
          ...state,
          status: 'completed',
          partial: hasSkipped,
          stale: false,
          completedAt: nowIso,
          lastSyncedAt: nowIso,
          progressPercent: 100,
          currentPhase: hasSkipped
            ? `Completed with ${state.skippedLocations.length} skipped location(s) due to permissions.`
            : 'System tool scan and sync completed.',
          tools: discoveredTools,
          diff,
          errorMessage: undefined,
        };
        saveCache();
        appendAudit?.(
          hasSkipped ? 'warning' : 'info',
          'operator',
          trigger === 'sync' ? 'system.inventory.sync' : 'system.inventory.scan',
          `${discoveredTools.filter((t) => t.available).length} tools detected (partial=${hasSkipped})`,
          'allowed',
          scanId
        );
        emitEvent?.(trigger === 'sync' ? 'inventory.synced' : 'inventory.scan.completed', state);
        return state;
      } catch (err) {
        if (err?.code === 'CANCELLED' || signal.aborted) {
          state = {
            ...state,
            status: 'cancelled',
            progressPercent: 0,
            completedAt: new Date().toISOString(),
            currentPhase: 'System scan cancelled.',
            errorMessage: 'Scan cancelled by operator.',
          };
          saveCache();
          emitEvent?.('inventory.scan.cancelled', state);
          return state;
        }
        state = {
          ...state,
          status: 'error',
          progressPercent: 0,
          completedAt: new Date().toISOString(),
          currentPhase: 'System scan failed.',
          errorMessage: err?.message || 'Inventory scan failed unexpectedly.',
        };
        saveCache();
        emitEvent?.('inventory.scan.failed', state);
        throw err;
      } finally {
        activeAbortController = null;
        activePromise = null;
      }
    })();

    return activePromise;
  }

  function startScanAsync(options = {}) {
    if (activePromise) {
      const err = new Error('A system tool scan is already in progress.');
      err.code = 'SCAN_ALREADY_RUNNING';
      throw err;
    }
    const promise = runScan(options);
    // Keep reference so callers can optionally await or poll via getStatus()
    return {
      accepted: true,
      getState: () => getStatus(),
      done: promise,
    };
  }

  function cancelScan() {
    if (!activeAbortController || !activePromise) {
      return { cancelled: false, state: getStatus() };
    }
    activeAbortController.abort();
    return { cancelled: true, state: getStatus() };
  }

  function getStatus() {
    return {
      ...state,
      stale: computeStale(state),
    };
  }

  return {
    getStatus,
    runScan,
    startScanAsync,
    cancelScan,
    getCacheFilePath: () => cacheFile,
    getCustomRegistryFilePath: () => customRegistryFile,
  };
}
