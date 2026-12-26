#!/usr/bin/env node
/**
 * Hostline Local Windows/Cross-Platform MCP Agent v0.5.0 (Zero-dependency Node.js)
 *
 * Security invariants enforced server-side:
 * - Binds strictly to loopback (127.0.0.1 or ::1).
 * - Requires unique cryptographic Bearer tokens (timing-safe SHA-256 verification)
 *   and X-Hostline-CSRF on state-changing operator dashboard calls.
 * - Persists only hashed client tokens & revoked/rotated hashes in state.json (0600 / Windows ACL)
 *   so revoked/rotated credentials remain rejected across restarts.
 * - Applies Windows DPAPI (CurrentUser) sealing to vault.dpapi.json and restrictive icacls ACLs.
 * - Redacts secrets from logs, audit records, and error messages.
 * - Eliminates TOCTOU on filesystem operations: rejects UNC/ADS/traversal/reparse segments,
 *   revalidates canonical paths immediately before execution (after approval), reads via O_NOFOLLOW fd,
 *   and writes via exclusive temp file + fsync + atomic rename.
 * - Enforces an explicit configurable executable allowlist (empty by default), rejects shell interpreters
 *   and script hosts unless explicitly opted in, spawns with shell: false, enforces output/time limits,
 *   and terminates full process trees on timeout or cancellation.
 * - Implements MCP Streamable HTTP (2025-11-05): POST, GET SSE, DELETE session termination,
 *   protocol version negotiation, generic JSON-RPC notifications (202), and strict session validation.
 */

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createInventoryEngine } from './inventory-engine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AGENT_VERSION = '0.5.0';
const SUPPORTED_PROTOCOLS = ['2025-11-05', '2025-06-18', '2025-03-26'];
const PROTOCOL_VERSION = SUPPORTED_PROTOCOLS[0];
const WEBSITE_URL = 'https://hostline.vercel.app/';
const REPO_URL = 'https://github.com/s-inbarasan/Hostline';

const SHELL_AND_SCRIPT_HOSTS = new Set([
  'cmd', 'cmd.exe',
  'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe',
  'bash', 'sh', 'zsh', 'fish', 'dash', 'ash', 'ksh',
  'wscript', 'wscript.exe', 'cscript', 'cscript.exe',
  'mshta', 'mshta.exe', 'rundll32', 'rundll32.exe', 'regsvr32', 'regsvr32.exe',
  'wmic', 'wmic.exe', 'diskpart', 'diskpart.exe', 'reg', 'reg.exe',
  'bcdedit', 'bcdedit.exe', 'certutil', 'certutil.exe', 'bitsadmin', 'bitsadmin.exe',
]);

// --- CLI parsing ---
function parseArgs(argv) {
  const opts = {
    host: '127.0.0.1',
    port: 48721,
    dataDir:
      process.platform === 'win32'
        ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Hostline')
        : path.join(os.homedir(), '.local', 'share', 'hostline'),
    allowRoots: [],
    inventoryRoots: [],
    allowExecutables: [],
    allowScriptHosts: false,
    allowedOrigins: [],
    approvalTimeoutMs: 60000,
    commandTimeoutMs: 15000,
    maxOutputBytes: 64 * 1024,
    maxConcurrentRequests: 24,
    maxQueuedRequests: 240,
    tokenTtlDays: 90,
    tokenFile: null,
    exportPlaintextCredentials: false,
    revealVault: false,
    createPairingCode: false,
    quiet: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--data-dir' && argv[i + 1]) opts.dataDir = path.resolve(argv[++i]);
    else if (arg === '--allow-root' && argv[i + 1]) opts.allowRoots.push(path.resolve(argv[++i]));
    else if (arg === '--inventory-root' && argv[i + 1]) opts.inventoryRoots.push(path.resolve(argv[++i]));
    else if (arg === '--allow-exec' && argv[i + 1]) opts.allowExecutables.push(argv[++i]);
    else if (arg === '--allow-script-hosts') opts.allowScriptHosts = true;
    else if (arg === '--allowed-origin' && argv[i + 1]) opts.allowedOrigins.push(argv[++i]);
    else if (arg === '--approval-timeout-ms' && argv[i + 1]) {
      opts.approvalTimeoutMs = Math.max(100, Math.min(300000, Number(argv[++i]) || 60000));
    } else if (arg === '--command-timeout-ms' && argv[i + 1]) {
      opts.commandTimeoutMs = Math.max(200, Math.min(120000, Number(argv[++i]) || 15000));
    } else if (arg === '--max-output-bytes' && argv[i + 1]) {
      opts.maxOutputBytes = Math.max(256, Math.min(1024 * 1024, Number(argv[++i]) || 64 * 1024));
    } else if (arg === '--max-concurrent' && argv[i + 1]) {
      opts.maxConcurrentRequests = Math.max(4, Math.min(128, Number(argv[++i]) || 24));
    } else if (arg === '--token-ttl-days' && argv[i + 1]) {
      opts.tokenTtlDays = Math.max(1, Math.min(365, Number(argv[++i]) || 90));
    } else if (arg === '--token-file' && argv[i + 1]) opts.tokenFile = path.resolve(argv[++i]);
    else if (arg === '--export-plaintext-credentials') opts.exportPlaintextCredentials = true;
    else if (arg === '--reveal-vault') opts.revealVault = true;
    else if (arg === '--create-pairing-code') opts.createPairingCode = true;
    else if (arg === '--quiet') opts.quiet = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(`Hostline Local MCP Agent v${AGENT_VERSION}
Usage: node agent/hostline-agent.mjs [options]

Options:
  --host <127.0.0.1|::1>          Loopback bind address (default: 127.0.0.1)
  --port <number>                 TCP port (default: 48721, 0 for ephemeral)
  --data-dir <path>               Directory for config, state, logs, and audit.jsonl
  --allow-root <path>             Allowlisted filesystem root (repeatable)
  --allow-exec <name-or-path>     Explicitly allowlisted executable for term.exec (repeatable)
  --allow-script-hosts            Allow shell/script hosts if also in --allow-exec
  --allowed-origin <origin>       Additional allowed browser Origin (repeatable)
  --approval-timeout-ms <ms>      Approval expiration timeout (default: 60000)
  --command-timeout-ms <ms>       Command execution timeout (default: 15000)
  --max-output-bytes <bytes>      Max combined stdout/stderr per exec (default: 65536)
  --max-concurrent <count>        Max parallel heavy tasks (default: 24)
  --token-ttl-days <days>         Issued client token lifetime (default: 90)
  --token-file <path>             Explicit opt-in plaintext credentials export path (0600 / ACL)
  --export-plaintext-credentials  Explicit opt-in plaintext runtime-credentials.json in dataDir
  --reveal-vault                  Unseal vault.dpapi.json via Windows DPAPI and print to stdout
  --create-pairing-code           Generate a single-use 5-minute pairing code for the local dashboard
  --quiet                         Suppress informational stdout logs`);
      process.exit(0);
    }
  }

  if (opts.host !== '127.0.0.1' && opts.host !== '::1') {
    throw new Error(`Refusing non-loopback host "${opts.host}". Hostline only binds to 127.0.0.1 or ::1.`);
  }
  if (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535) {
    throw new Error(`Invalid port "${opts.port}".`);
  }
  return opts;
}

const config = parseArgs(process.argv.slice(2));

// Load optional agent.json configuration from dataDir
const configDir = path.join(config.dataDir, 'config');
const agentJsonFile = path.join(configDir, 'agent.json');
let fileConfig = {};
if (fs.existsSync(agentJsonFile)) {
  try {
    fileConfig = JSON.parse(fs.readFileSync(agentJsonFile, 'utf8')) || {};
  } catch {
    fileConfig = {};
  }
}

const cliRootsExplicit = config.allowRoots.length > 0;
if (!cliRootsExplicit) {
  const savedRoots = Array.isArray(fileConfig?.roots)
    ? fileConfig.roots.map((r) => r?.path).filter((p) => typeof p === 'string' && p.trim())
    : Array.isArray(fileConfig?.allowedRoots)
      ? fileConfig.allowedRoots.filter((p) => typeof p === 'string' && p.trim())
      : [];
  if (savedRoots.length > 0) {
    config.allowRoots.push(...savedRoots.map((p) => path.resolve(p)));
  } else {
    config.allowRoots.push(path.join(os.homedir(), 'HostlineWorkspace'));
  }
}

const configuredExecs = [
  ...(Array.isArray(fileConfig?.allowedExecutables) ? fileConfig.allowedExecutables : []),
  ...(Array.isArray(fileConfig?.execution?.allowedExecutables) ? fileConfig.execution.allowedExecutables : []),
  ...config.allowExecutables,
];

function resolveExecutableAbsolute(candidate) {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;
  const trimmed = candidate.trim();
  if (path.isAbsolute(trimmed)) {
    try {
      if (fs.existsSync(trimmed) && fs.statSync(trimmed).isFile()) {
        return fs.realpathSync(trimmed);
      }
    } catch {
      return null;
    }
    return null;
  }
  // Search PATH safely without shell
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? (process.env.PATHEXT || '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
    : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const full = path.join(dir, process.platform === 'win32' && !trimmed.toLowerCase().endsWith(ext.toLowerCase()) ? trimmed + ext : trimmed);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) {
          return fs.realpathSync(full);
        }
      } catch {
        // continue
      }
    }
  }
  return null;
}

const allowedExecutablesResolved = [];
for (const entry of configuredExecs) {
  const abs = resolveExecutableAbsolute(entry);
  if (abs) {
    const key = process.platform === 'win32' ? abs.toLowerCase() : abs;
    if (!allowedExecutablesResolved.some((e) => (process.platform === 'win32' ? e.toLowerCase() : e) === key)) {
      allowedExecutablesResolved.push(abs);
    }
  }
}

// --- Filesystem directories & restrictive permissions ---
const logsDir = path.join(config.dataDir, 'logs');
fs.mkdirSync(logsDir, { recursive: true, mode: 0o700 });
fs.mkdirSync(configDir, { recursive: true, mode: 0o700 });
const canonicalRoots = [];
const savedRootMetaMap = new Map(
  Array.isArray(fileConfig?.roots)
    ? fileConfig.roots
        .filter((r) => typeof r?.path === 'string' && r.path.trim())
        .map((r) => [path.resolve(r.path).toLowerCase(), r])
    : []
);

const explicitRootClientIdsIds = new Set();
for (const [idx, root] of config.allowRoots.entries()) {
  fs.mkdirSync(root, { recursive: true });
  const realRoot = fs.realpathSync(root);
  const meta = savedRootMetaMap.get(realRoot.toLowerCase()) || savedRootMetaMap.get(path.resolve(root).toLowerCase());
  const cmpKey = process.platform === 'win32' ? realRoot.toLowerCase() : realRoot;
  if (canonicalRoots.some((r) => (process.platform === 'win32' ? r.path.toLowerCase() : r.path) === cmpKey)) {
    continue;
  }
  const rootId = meta?.id || (canonicalRoots.length === 0 ? 'root-primary' : `root-${idx + 1}`);
  const hasExplicitClients = Array.isArray(meta?.clientIds);
  if (hasExplicitClients) explicitRootClientIdsIds.add(rootId);
  canonicalRoots.push({
    id: rootId,
    label: meta?.label || path.basename(realRoot) || realRoot,
    path: realRoot,
    access: meta?.access === 'read-only' ? 'read-only' : 'read-write',
    allowDelete: meta?.allowDelete === false ? false : true,
    clientIds: hasExplicitClients ? meta.clientIds.filter((c) => typeof c === 'string') : [],
    addedAt: meta?.addedAt || new Date().toISOString(),
  });
}

const auditFile = path.join(config.dataDir, 'audit.jsonl');
const agentLogFile = path.join(logsDir, 'agent.log');
const stateFile = path.join(config.dataDir, 'state.json');
const dpapiVaultFile = path.join(config.dataDir, 'vault.dpapi.json');
const pairingFile = path.join(config.dataDir, 'pairing.json');
const distDir = path.resolve(__dirname, '..', 'dist');
const plaintextExportEnabled = Boolean(config.tokenFile || config.exportPlaintextCredentials);
const credentialsFile = config.tokenFile
  ? config.tokenFile
  : config.exportPlaintextCredentials
    ? path.join(config.dataDir, 'runtime-credentials.json')
    : null;

function hardenFileAcl(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return;
  if (process.platform === 'win32') {
    try {
      const principal = process.env.USERDOMAIN ? `${process.env.USERDOMAIN}\\${process.env.USERNAME}` : process.env.USERNAME;
      if (principal) {
        spawnSync('icacls', [filePath, '/inheritance:r', '/grant:r', `${principal}:(F)`], {
          shell: false,
          stdio: 'ignore',
          windowsHide: true,
        });
      }
    } catch {
      // Best-effort if icacls is unavailable
    }
    return;
  }
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Non-fatal
  }
}

function sealWithDpapiIfWindows(plainText) {
  if (process.platform !== 'win32') {
    return { protected: false, method: 'posix-0600', ciphertext: null };
  }
  try {
    const res = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Add-Type -AssemblyName System.Security; $raw=[Console]::In.ReadToEnd(); $b=[Text.Encoding]::UTF8.GetBytes($raw); $enc=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($enc))",
      ],
      { input: plainText, encoding: 'utf8', shell: false, windowsHide: true, timeout: 5000 }
    );
    if (res.status === 0 && res.stdout.trim()) {
      return { protected: true, method: 'windows-dpapi-current-user', ciphertext: res.stdout.trim() };
    }
  } catch {
    // Fall through cleanly
  }
  return { protected: false, method: 'dpapi-unavailable', ciphertext: null };
}

function unsealWithDpapiIfWindows(ciphertextBase64) {
  if (process.platform !== 'win32') {
    return { ok: false, reason: 'Windows DPAPI is only available on Windows.' };
  }
  if (typeof ciphertextBase64 !== 'string' || !ciphertextBase64.trim()) {
    return { ok: false, reason: 'Vault ciphertext is empty.' };
  }
  try {
    const res = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Add-Type -AssemblyName System.Security; $b64=[Console]::In.ReadToEnd().Trim(); $enc=[Convert]::FromBase64String($b64); $dec=[Security.Cryptography.ProtectedData]::Unprotect($enc,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Text.Encoding]::UTF8.GetString($dec))",
      ],
      { input: ciphertextBase64.trim(), encoding: 'utf8', shell: false, windowsHide: true, timeout: 5000 }
    );
    if (res.status === 0 && res.stdout) {
      return { ok: true, plainText: res.stdout };
    }
    return { ok: false, reason: (res.stderr || 'DPAPI unprotect failed.').trim() };
  } catch (err) {
    return { ok: false, reason: err?.message || 'DPAPI invocation failed.' };
  }
}

function loadAndVerifyExistingVault() {
  if (!fs.existsSync(dpapiVaultFile)) return { existed: false, recovered: false, payload: null, warning: null };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(dpapiVaultFile, 'utf8'));
  } catch {
    const backup = path.join(config.dataDir, `vault.dpapi.corrupt-${Date.now()}.json`);
    try { fs.renameSync(dpapiVaultFile, backup); } catch { /* ignore */ }
    return { existed: true, recovered: false, payload: null, warning: `Corrupt vault JSON backed up to ${path.basename(backup)}; resealing fresh vault.` };
  }
  if (!parsed?.protected || !parsed?.ciphertext) {
    return { existed: true, recovered: false, payload: null, warning: null };
  }
  if (process.platform !== 'win32') {
    return { existed: true, recovered: false, payload: null, warning: 'Existing DPAPI vault cannot be unsealed on non-Windows host.' };
  }
  const unsealed = unsealWithDpapiIfWindows(parsed.ciphertext);
  if (!unsealed.ok) {
    const backup = path.join(config.dataDir, `vault.dpapi.corrupt-${Date.now()}.json`);
    try { fs.renameSync(dpapiVaultFile, backup); } catch { /* ignore */ }
    return { existed: true, recovered: false, payload: null, warning: `Could not unseal previous DPAPI vault (${unsealed.reason}); backed up to ${path.basename(backup)} and resealing.` };
  }
  try {
    return { existed: true, recovered: true, payload: JSON.parse(unsealed.plainText), warning: null };
  } catch {
    const backup = path.join(config.dataDir, `vault.dpapi.corrupt-${Date.now()}.json`);
    try { fs.renameSync(dpapiVaultFile, backup); } catch { /* ignore */ }
    return { existed: true, recovered: false, payload: null, warning: `Unsealed DPAPI vault contained invalid JSON; backed up to ${path.basename(backup)}.` };
  }
}

// Handle interactive DPAPI vault inspection before binding any TCP port
if (config.revealVault) {
  if (!fs.existsSync(dpapiVaultFile)) {
    console.error(`No vault found at ${dpapiVaultFile}. Start Hostline first.`);
    process.exit(1);
  }
  const vault = JSON.parse(fs.readFileSync(dpapiVaultFile, 'utf8'));
  if (!vault?.protected || !vault?.ciphertext) {
    console.error(`Vault at ${dpapiVaultFile} is not DPAPI-sealed (method: ${vault?.method || 'unknown'}).`);
    process.exit(1);
  }
  const result = unsealWithDpapiIfWindows(vault.ciphertext);
  if (!result.ok) {
    console.error(`Failed to unseal DPAPI vault: ${result.reason}`);
    process.exit(1);
  }
  process.stdout.write(result.plainText + '\n');
  process.exit(0);
}

// Handle single-use pairing code creation before binding any TCP port
const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIRING_TTL_MS = 5 * 60 * 1000;
const PAIRING_MAX_ATTEMPTS = 5;

function normalizePairingCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function generatePairingCodeString() {
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i += 1) {
    out += PAIRING_ALPHABET[bytes[i] % PAIRING_ALPHABET.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

function writeAtomicPrivateFile(targetPath, content) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = path.join(dir, `.${path.basename(targetPath)}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  const flags =
    fs.constants.O_WRONLY |
    fs.constants.O_CREAT |
    fs.constants.O_EXCL |
    (typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0);
  const fd = fs.openSync(tmpPath, flags, 0o600);
  try {
    const buf = Buffer.from(content, 'utf8');
    fs.writeSync(fd, buf, 0, buf.length);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmpPath, targetPath);
  hardenFileAcl(targetPath);
}

if (config.createPairingCode) {
  const code = generatePairingCodeString();
  const normalized = normalizePairingCode(code);
  const codeHash = crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
  const nowMs = Date.now();
  const record = {
    codeHash,
    createdAt: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + PAIRING_TTL_MS,
    attempts: 0,
  };
  writeAtomicPrivateFile(pairingFile, JSON.stringify(record, null, 2));
  process.stdout.write(code + '\n');
  process.exit(0);
}

// --- Secret redaction & crypto ---
const activeSecrets = new Set();

function registerSecret(secret) {
  if (typeof secret === 'string' && secret.length >= 12) {
    activeSecrets.add(secret);
  }
}

function redactSecrets(input) {
  let out = String(input ?? '');
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer [REDACTED]');
  out = out.replace(/\bhl_tok_[A-Za-z0-9._\-]+/g, '[REDACTED]');
  out = out.replace(/(["']?(?:operatorToken|csrfToken|issuedToken|token|authorization)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi, '$1[REDACTED]');
  for (const s of activeSecrets) {
    if (out.includes(s)) out = out.split(s).join('[REDACTED]');
  }
  return out;
}

function randomToken(bytes = 32) {
  const tok = crypto.randomBytes(bytes).toString('base64url');
  registerSecret(tok);
  return tok;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function timingSafeMatch(provided, expectedHashHex) {
  if (typeof provided !== 'string' || !provided || typeof expectedHashHex !== 'string') return false;
  const candidate = Buffer.from(sha256Hex(provided), 'hex');
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function makeFingerprint(token) {
  return `sha256:${sha256Hex(token).slice(0, 12)}`;
}

// Operator credentials (fresh every startup, never hardcoded, never stored plaintext in state.json)
const operatorToken = randomToken(32);
const operatorTokenHash = sha256Hex(operatorToken);
const csrfToken = randomToken(24);
const csrfTokenHash = sha256Hex(csrfToken);
const selfTestNonce = randomToken(24);
const selfTestNonceHash = sha256Hex(selfTestNonce);

function isTrustedSelfTestRequest(req) {
  const hdr = req.headers['x-hostline-self-test'];
  return typeof hdr === 'string' && hdr.length > 0 && timingSafeMatch(hdr, selfTestNonceHash);
}

const startedAtMs = Date.now();
const startedAtIso = new Date(startedAtMs).toISOString();

// --- State ---
const sseSubscribers = new Set(); // dashboard SSE subscribers
const mcpSseSubscribers = new Map(); // clientId -> Set<res>
const eventBuffer = [];
let eventSequence = 0;

const auditEntries = [];
const logEntries = [];
const toolCalls = [];
const approvals = new Map();
const pendingApprovals = new Map();
const activeExecutions = new Map(); // requestId -> { abortController, record, killTree? }
const activeSessions = new Map(); // sessionId -> { clientId, createdAt, lastSeenAt, protocolVersion, externalInitialized }
const managedProcesses = new Map(); // pid -> ProcessEntry & { killTree }

// Concurrency scheduler for high-volume multi-client tool workloads
const concurrencyState = {
  activeRequests: 0,
  queuedRequests: 0,
  maxConcurrentRequests: Math.max(
    4,
    Math.min(128, Number(fileConfig?.maxConcurrentRequests || config.maxConcurrentRequests || 24))
  ),
  maxQueuedRequests: config.maxQueuedRequests || 240,
  queue: [],
};

function acquireExecutionSlot(clientRecord) {
  return new Promise((resolve, reject) => {
    const canRunNow =
      concurrencyState.activeRequests < concurrencyState.maxConcurrentRequests &&
      clientRecord.queueDepth < Math.max(4, Math.min(32, clientRecord.maxConcurrentCalls || 8));

    if (canRunNow) {
      concurrencyState.activeRequests += 1;
      let released = false;
      resolve(() => {
        if (released) return;
        released = true;
        concurrencyState.activeRequests = Math.max(0, concurrencyState.activeRequests - 1);
        drainExecutionQueue();
      });
      return;
    }

    if (concurrencyState.queuedRequests >= concurrencyState.maxQueuedRequests) {
      const err = new Error(
        `Agent workload queue full (${concurrencyState.activeRequests} running, ${concurrencyState.queuedRequests} queued). Retry shortly.`
      );
      err.code = 'RATE_LIMITED';
      err.status = 429;
      reject(err);
      return;
    }

    concurrencyState.queuedRequests += 1;
    concurrencyState.queue.push({ clientRecord, resolve });
  });
}

function drainExecutionQueue() {
  if (concurrencyState.queue.length === 0) return;
  for (let i = 0; i < concurrencyState.queue.length; i += 1) {
    if (concurrencyState.activeRequests >= concurrencyState.maxConcurrentRequests) break;
    const item = concurrencyState.queue[i];
    const clientLimit = Math.max(4, Math.min(32, item.clientRecord.maxConcurrentCalls || 8));
    if (item.clientRecord.queueDepth < clientLimit) {
      concurrencyState.queue.splice(i, 1);
      i -= 1;
      concurrencyState.queuedRequests = Math.max(0, concurrencyState.queuedRequests - 1);
      concurrencyState.activeRequests += 1;
      let released = false;
      item.resolve(() => {
        if (released) return;
        released = true;
        concurrencyState.activeRequests = Math.max(0, concurrencyState.activeRequests - 1);
        drainExecutionQueue();
      });
    }
  }
}

// Opt-in HTTPS tunnel state (disabled by default; strictly preserves loopback binding)
const WEB_AI_DEFAULT_ORIGINS = [
  'https://chatgpt.com',
  'https://chat.openai.com',
  'https://claude.ai',
  'https://gemini.google.com',
  'https://aistudio.google.com',
];

const networkState = {
  tunnelEnabled: false,
  tunnelProvider: ['cloudflared-quick', 'custom-https'].includes(fileConfig?.tunnel?.provider)
    ? fileConfig.tunnel.provider
    : 'none',
  tunnelEndpoint: null,
  tunnelStatus: 'disabled',
  tunnelLastError: null,
  tunnelStartedAt: null,
  tunnelLastCheckedAt: null,
  tunnelLatencyMs: null,
  tunnelReachable: false,
  customTunnelUrl: typeof fileConfig?.tunnel?.customUrl === 'string' ? fileConfig.tunnel.customUrl : null,
  webAiOrigins: Array.isArray(fileConfig?.tunnel?.webAiOrigins) ? fileConfig.tunnel.webAiOrigins : [],
  childProcess: null,
  bytesInWindow: [],
  bytesOutWindow: [],
};

const currentProcessElevated = (() => {
  if (process.platform === 'win32') {
    try {
      const check = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          '([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
        ],
        { encoding: 'utf8', shell: false, windowsHide: true, timeout: 4000 }
      );
      return check.status === 0 && /^true$/i.test(String(check.stdout || '').trim());
    } catch {
      return false;
    }
  }
  return typeof process.getuid === 'function' && process.getuid() === 0;
})();

function recordTrafficBytes(bytesIn, bytesOut) {
  const now = Date.now();
  if (bytesIn > 0) networkState.bytesInWindow.push({ t: now, b: bytesIn });
  if (bytesOut > 0) networkState.bytesOutWindow.push({ t: now, b: bytesOut });
  const cutoff = now - 60000;
  while (networkState.bytesInWindow.length && networkState.bytesInWindow[0].t < cutoff) networkState.bytesInWindow.shift();
  while (networkState.bytesOutWindow.length && networkState.bytesOutWindow[0].t < cutoff) networkState.bytesOutWindow.shift();
}

function getTrafficTotalsLastMin() {
  const cutoff = Date.now() - 60000;
  const bytesIn = networkState.bytesInWindow.filter((x) => x.t >= cutoff).reduce((acc, x) => acc + x.b, 0);
  const bytesOut = networkState.bytesOutWindow.filter((x) => x.t >= cutoff).reduce((acc, x) => acc + x.b, 0);
  return { bytesInLastMin: bytesIn, bytesOutLastMin: bytesOut };
}

function resolveCloudflaredPath() {
  const onPath = resolveExecutableAbsolute('cloudflared');
  if (onPath) return onPath;
  if (process.platform === 'win32') {
    const candidates = [
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Cloudflare', 'Cloudflared', 'cloudflared.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Cloudflare', 'Cloudflared', 'cloudflared.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'cloudflared.exe'),
      path.join(os.homedir(), 'scoop', 'shims', 'cloudflared.exe'),
    ];
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
  }
  return null;
}

const policy = {
  bindAddress: config.host,
  port: config.port,
  requireOriginMatch: true,
  requireCsrfHeader: true,
  dpapiVaultSealed: false,
  dpapiVaultRecovered: false,
  plaintextCredentialsExported: plaintextExportEnabled,
  remoteTunnelEnabled: false,
  maxRequestBodyBytes: 1024 * 1024,
  defaultCommandTimeoutMs: Number(fileConfig?.defaultCommandTimeoutMs || config.commandTimeoutMs),
  maxOutputBytes: Number(fileConfig?.maxOutputBytes || config.maxOutputBytes),
  blockedCommandPatterns: Array.isArray(fileConfig?.blockedCommandPatterns) ? fileConfig.blockedCommandPatterns : [],
  confirmOnDelete: fileConfig?.confirmOnDelete !== undefined ? Boolean(fileConfig.confirmOnDelete) : true,
  confirmOnProcessTerminate: fileConfig?.confirmOnProcessTerminate !== undefined ? Boolean(fileConfig.confirmOnProcessTerminate) : true,
  confirmOnOutsideCwd: fileConfig?.confirmOnOutsideCwd !== undefined ? Boolean(fileConfig.confirmOnOutsideCwd) : true,
  confirmOnWrite: fileConfig?.confirmOnWrite !== undefined ? Boolean(fileConfig.confirmOnWrite) : true,
  confirmOnExec: fileConfig?.confirmOnExec !== undefined ? Boolean(fileConfig.confirmOnExec) : true,
  allowedRoots: canonicalRoots.map((r) => r.path),
  allowedExecutables: allowedExecutablesResolved,
  allowScriptHosts: fileConfig?.allowScriptHosts !== undefined ? Boolean(fileConfig.allowScriptHosts) : config.allowScriptHosts,
};

function buildAgentConfigSnapshot() {
  return {
    version: AGENT_VERSION,
    host: policy.bindAddress,
    port: boundPort || policy.port,
    allowedOrigins: Array.from(new Set([...(Array.isArray(fileConfig?.allowedOrigins) ? fileConfig.allowedOrigins : []), ...config.allowedOrigins])),
    allowedRoots: canonicalRoots.map((r) => r.path),
    roots: canonicalRoots.map((r) => ({
      id: r.id,
      path: r.path,
      label: r.label,
      access: r.access,
      allowDelete: r.allowDelete,
      clientIds: r.clientIds,
      addedAt: r.addedAt,
    })),
    allowedExecutables: [...policy.allowedExecutables],
    blockedCommandPatterns: [...policy.blockedCommandPatterns],
    allowScriptHosts: policy.allowScriptHosts,
    confirmOnWrite: policy.confirmOnWrite,
    confirmOnDelete: policy.confirmOnDelete,
    confirmOnExec: policy.confirmOnExec,
    confirmOnProcessTerminate: policy.confirmOnProcessTerminate,
    confirmOnOutsideCwd: policy.confirmOnOutsideCwd,
    maxRequestBodyBytes: policy.maxRequestBodyBytes,
    maxOutputBytes: policy.maxOutputBytes,
    defaultCommandTimeoutMs: policy.defaultCommandTimeoutMs,
    maxConcurrentRequests: concurrencyState.maxConcurrentRequests,
    tunnel: {
      enabled: networkState.tunnelEnabled,
      provider: networkState.tunnelProvider,
      customUrl: networkState.customTunnelUrl,
      webAiOrigins: networkState.webAiOrigins,
    },
  };
}

function persistAgentConfig() {
  try {
    const snap = buildAgentConfigSnapshot();
    writeAtomicPrivateFile(agentJsonFile, JSON.stringify(snap, null, 2));
  } catch (err) {
    recordLog('WARN', 'config', `Failed to persist config/agent.json: ${err.message}`);
  }
}

const TOOLS = [
  {
    name: 'sys.snapshot',
    category: 'system',
    description: 'Read basic local OS, CPU, memory, and uptime metadata without modifying host state.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'low',
    requiresAllowlist: false,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 5000,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'storage.volumes',
    category: 'system',
    description: 'List configured Hostline allowlisted workspace roots.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 5000,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'fs.list_directory',
    category: 'filesystem',
    description: 'List entries inside an allowlisted directory without following symlinks (paginated, non-blocking).',
    inputSchemaVersion: '1.2.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 12000,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path inside an allowlisted root, or empty for primary root.' },
        includeHidden: { type: 'boolean', description: 'Include dotfiles and hidden entries.' },
        cursor: { type: 'string', description: 'Optional pagination offset cursor.' },
        limit: { type: 'number', description: 'Max entries per page (default 500, max 1000).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'fs.read_file',
    category: 'filesystem',
    description: 'Read a UTF-8 text file inside an allowlisted directory (chunked up to 512 KB per call, O_NOFOLLOW).',
    inputSchemaVersion: '1.2.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 10000,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute file path inside an allowlisted root.' },
        offsetBytes: { type: 'number', description: 'Optional starting byte offset for large files.' },
        maxBytes: { type: 'number', description: 'Optional byte limit (default 262144, max 524288).' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'fs.write_file',
    category: 'filesystem',
    description: 'Atomically create or replace a UTF-8 text file inside an allowlisted root. Revalidates path after explicit operator approval.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'high',
    requiresAllowlist: true,
    defaultPolicy: 'confirm',
    enabled: true,
    timeoutMs: config.approvalTimeoutMs + 10000,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute file path inside an allowlisted root.' },
        content: { type: 'string', description: 'UTF-8 content to write.' },
        exclusive: { type: 'boolean', description: 'Fail if destination file already exists.' },
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'fs.rename_entry',
    category: 'filesystem',
    description: 'Rename or move a file inside allowlisted roots. Revalidates source and destination after operator approval.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'high',
    requiresAllowlist: true,
    defaultPolicy: 'confirm',
    enabled: true,
    timeoutMs: config.approvalTimeoutMs + 10000,
    inputSchema: {
      type: 'object',
      properties: {
        sourcePath: { type: 'string', description: 'Existing file path inside an allowlisted root.' },
        destinationPath: { type: 'string', description: 'Target file path inside an allowlisted root.' },
      },
      required: ['sourcePath', 'destinationPath'],
      additionalProperties: false,
    },
  },
  {
    name: 'fs.delete_entry',
    category: 'filesystem',
    description: 'Delete a single regular file (never symlinks) inside an allowlisted root. Revalidates after explicit operator approval.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'high',
    requiresAllowlist: true,
    defaultPolicy: 'confirm',
    enabled: true,
    timeoutMs: config.approvalTimeoutMs + 10000,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute file path inside an allowlisted root.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
  },
  {
    name: 'term.exec',
    category: 'terminal',
    description: 'Run an explicitly allowlisted executable with argument array (no shell interpolation) inside an allowlisted cwd after explicit operator approval.',
    inputSchemaVersion: '1.1.0',
    riskLevel: 'high',
    requiresAllowlist: true,
    defaultPolicy: 'confirm',
    enabled: true,
    timeoutMs: config.approvalTimeoutMs + config.commandTimeoutMs + 5000,
    inputSchema: {
      type: 'object',
      properties: {
        executable: { type: 'string', description: 'Allowlisted executable name or absolute path.' },
        args: { type: 'array', items: { type: 'string' }, description: 'Literal argument list passed with shell: false.' },
        cwd: { type: 'string', description: 'Optional working directory inside an allowlisted root.' },
      },
      required: ['executable'],
      additionalProperties: false,
    },
  },
];

const RESOURCES = [
  {
    uri: 'hostline://identity',
    name: 'identity',
    title: 'Hostline Server Identity',
    description: 'Server metadata, official icon assets, active capabilities, and platform UI limitations.',
    mimeType: 'application/json',
  },
  {
    uri: 'hostline://setup/walkthrough',
    name: 'setup-walkthrough',
    title: 'Hostline Setup Walkthrough',
    description: 'Step-by-step setup and verification guide that MCP clients can display in chat.',
    mimeType: 'text/markdown',
    interactiveWalkthrough: true,
  },
  {
    uri: 'hostline://apps/setup-card',
    name: 'setup-card-app',
    title: 'Hostline Interactive Setup Card',
    description: 'Self-contained HTML summary card for MCP Apps-capable clients.',
    mimeType: 'text/html;profile=mcp-app',
    interactiveWalkthrough: true,
  },
  {
    uri: 'hostline://policy/summary',
    name: 'policy-summary',
    title: 'Active Security Policy Summary',
    description: 'Read-only summary of loopback binding, allowlisted roots, allowlisted executables, and approval rules (no secrets).',
    mimeType: 'application/json',
  },
];

const PROMPTS = [
  {
    name: 'hostline_setup_walkthrough',
    title: 'Hostline Setup Walkthrough',
    description: 'Generate a concise, client-aware connection and permission verification walkthrough.',
    arguments: [
      {
        name: 'client',
        description: 'Target MCP client (claude, chatgpt, codex, antigravity, or custom).',
        required: false,
      },
    ],
  },
];

// --- Persistent hashed client store (survives restarts without saving plaintext secrets) ---
const DEFAULT_CLIENT_SPECS = [
  {
    clientId: 'claude-desktop',
    displayName: 'Claude',
    vendor: 'anthropic',
    iconSlug: 'claude',
    allowedToolCategories: ['system', 'filesystem', 'terminal'],
  },
  {
    clientId: 'antigravity-cli',
    displayName: 'Antigravity',
    vendor: 'google',
    iconSlug: 'antigravity',
    allowedToolCategories: ['system', 'filesystem', 'terminal'],
  },
  {
    clientId: 'codex-cli',
    displayName: 'Codex',
    vendor: 'codex',
    iconSlug: 'codex',
    allowedToolCategories: ['system', 'filesystem'],
  },
  {
    clientId: 'chatgpt-desktop',
    displayName: 'ChatGPT',
    vendor: 'openai',
    iconSlug: 'chatgpt',
    allowedToolCategories: ['system', 'filesystem'],
  },
];

const clients = new Map();
const initialClientCredentials = {};
// Self-test runtime map (memory only, never persisted to state.json or exposed in GET /clients)
const selfTestTokens = new Map();

function createClientEntry(spec, existingPersisted = null) {
  const now = new Date().toISOString();
  if (existingPersisted && existingPersisted.tokenHash) {
    return {
      record: {
        clientId: spec.clientId,
        displayName: existingPersisted.displayName || spec.displayName,
        vendor: existingPersisted.vendor || spec.vendor,
        iconSlug: existingPersisted.iconSlug || spec.iconSlug,
        sessionId: `sess-${crypto.randomBytes(6).toString('hex')}`,
        transport: 'streamable-http',
        status: existingPersisted.status === 'revoked' || existingPersisted.status === 'paused'
          ? existingPersisted.status
          : 'idle',
        tokenFingerprint: existingPersisted.tokenFingerprint,
        queueDepth: 0,
        maxConcurrentCalls: 4,
        allowedToolCategories: Array.isArray(existingPersisted.allowedToolCategories)
          ? existingPersisted.allowedToolCategories
          : spec.allowedToolCategories,
        allowedRootIds: [],
        lastHeartbeatAt: existingPersisted.lastHeartbeatAt || now,
        totalCalls: Number(existingPersisted.totalCalls || 0),
        errorRatePercent: Number(existingPersisted.errorRatePercent || 0),
        timeoutMs: config.approvalTimeoutMs,
        tokenExpiresAt: existingPersisted.tokenExpiresAt || new Date(Date.now() + config.tokenTtlDays * 24 * 3600 * 1000).toISOString(),
        externalClientVerified: Boolean(existingPersisted.externalClientVerified),
        lastExternalInitializeAt: existingPersisted.lastExternalInitializeAt || null,
      },
      tokenHash: existingPersisted.tokenHash,
      previousTokenHashes: Array.isArray(existingPersisted.previousTokenHashes)
        ? existingPersisted.previousTokenHashes
        : [],
      errorCount: Number(existingPersisted.errorCount || 0),
    };
  }

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + config.tokenTtlDays * 24 * 3600 * 1000).toISOString();
  selfTestTokens.set(spec.clientId, token);
  initialClientCredentials[spec.clientId] = token;
  return {
    record: {
      clientId: spec.clientId,
      displayName: spec.displayName,
      vendor: spec.vendor,
      iconSlug: spec.iconSlug,
      sessionId: `sess-${crypto.randomBytes(6).toString('hex')}`,
      transport: 'streamable-http',
      status: 'idle',
      tokenFingerprint: makeFingerprint(token),
      queueDepth: 0,
      maxConcurrentCalls: 4,
      allowedToolCategories: spec.allowedToolCategories,
      allowedRootIds: [],
      lastHeartbeatAt: now,
      totalCalls: 0,
      errorRatePercent: 0,
      timeoutMs: config.approvalTimeoutMs,
      tokenExpiresAt: expiresAt,
      externalClientVerified: false,
      lastExternalInitializeAt: null,
    },
    tokenHash: sha256Hex(token),
    previousTokenHashes: [],
    errorCount: 0,
  };
}

function loadPersistedState() {
  if (!fs.existsSync(stateFile)) return null;
  try {
    return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch {
    return null;
  }
}

function persistState() {
  const serialized = {
    schemaVersion: 2,
    agentVersion: AGENT_VERSION,
    updatedAt: new Date().toISOString(),
    clients: Array.from(clients.values()).map((c) => ({
      clientId: c.record.clientId,
      displayName: c.record.displayName,
      vendor: c.record.vendor,
      iconSlug: c.record.iconSlug,
      status: c.record.status === 'connected' ? 'idle' : c.record.status,
      tokenHash: c.tokenHash,
      previousTokenHashes: c.previousTokenHashes.slice(-20),
      tokenFingerprint: c.record.tokenFingerprint,
      tokenExpiresAt: c.record.tokenExpiresAt,
      allowedToolCategories: c.record.allowedToolCategories,
      lastHeartbeatAt: c.record.lastHeartbeatAt,
      totalCalls: c.record.totalCalls,
      errorRatePercent: c.record.errorRatePercent,
      errorCount: c.errorCount,
      externalClientVerified: Boolean(c.record.externalClientVerified),
      lastExternalInitializeAt: c.record.lastExternalInitializeAt || null,
    })),
  };
  try {
    writeAtomicPrivateFile(stateFile, JSON.stringify(serialized, null, 2));
  } catch (err) {
    recordLog('WARN', 'state', `Failed to persist state.json: ${err.message}`);
  }
}

const persistedState = loadPersistedState();
const persistedById = new Map(
  Array.isArray(persistedState?.clients) ? persistedState.clients.map((c) => [c.clientId, c]) : []
);

for (const spec of DEFAULT_CLIENT_SPECS) {
  const existing = persistedById.get(spec.clientId) || null;
  const entry = createClientEntry(spec, existing);
  clients.set(spec.clientId, entry);
  persistedById.delete(spec.clientId);
}
// Restore any custom created clients
for (const custom of persistedById.values()) {
  if (!custom?.clientId || !custom?.tokenHash) continue;
  const entry = createClientEntry(
    {
      clientId: custom.clientId,
      displayName: custom.displayName || custom.clientId,
      vendor: custom.vendor || 'custom',
      iconSlug: custom.iconSlug || 'mcp',
      allowedToolCategories: custom.allowedToolCategories || ['system'],
    },
    custom
  );
  clients.set(custom.clientId, entry);
}

// Reconcile per-client root allowlists strictly from each root's clientIds.
function syncClientAllowedRoots() {
  for (const [cid, entry] of clients.entries()) {
    entry.record.allowedRootIds = canonicalRoots
      .filter((r) => Array.isArray(r.clientIds) && r.clientIds.includes(cid))
      .map((r) => r.id);
  }
}

for (const root of canonicalRoots) {
  if (!explicitRootClientIdsIds.has(root.id)) {
    root.clientIds = Array.from(clients.keys());
  }
}
syncClientAllowedRoots();

// CPU delta sampling for honest SystemSnapshot telemetry (never hardcode 0)
function sampleCpuTotals() {
  const cpus = os.cpus();
  if (!Array.isArray(cpus) || cpus.length === 0) return null;
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const t = cpu.times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

let prevCpuSample = sampleCpuTotals();
function measureCpuUsagePercent() {
  const current = sampleCpuTotals();
  if (!current || !prevCpuSample) {
    prevCpuSample = current;
    return null;
  }
  const totalDelta = current.total - prevCpuSample.total;
  const idleDelta = current.idle - prevCpuSample.idle;
  prevCpuSample = current;
  if (totalDelta <= 0) return null;
  const pct = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

// In-memory rate limit for loopback pairing code exchanges
const pairingRateState = { failedAttempts: 0, windowStartMs: 0 };

const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.bat': 'application/octet-stream',
  '.map': 'application/json; charset=utf-8',
};

function tryServeLoopbackStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  if (pathname.startsWith('/api/') || pathname === '/mcp') return false;
  if (!fs.existsSync(path.join(distDir, 'index.html'))) return false;

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.statusCode = 400;
    res.end('Bad Request');
    return true;
  }
  if (decodedPath.includes('\0') || decodedPath.includes('\\')) {
    res.statusCode = 400;
    res.end('Bad Request');
    return true;
  }

  const normalizedRel = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const candidate = path.resolve(distDir, normalizedRel);
  if (candidate !== distDir && !candidate.startsWith(distDir + path.sep)) {
    res.statusCode = 403;
    res.end('Forbidden');
    return true;
  }

  const hasExt = path.extname(candidate).length > 0;
  let targetFile = null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    targetFile = candidate;
  } else if (!hasExt) {
    targetFile = path.join(distDir, 'index.html');
  } else {
    return false;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = STATIC_MIME_TYPES[ext] || 'application/octet-stream';
  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : normalizedRel.startsWith('assets/') ? 'public, max-age=3600' : 'no-cache');
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  const data = fs.readFileSync(targetFile);
  res.end(data);
  return true;
}

// --- Logging, audit, and SSE broadcasting ---
function recordLog(level, component, message) {
  const cleanMsg = redactSecrets(message);
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    component,
    message: cleanMsg,
  };
  logEntries.unshift(entry);
  if (logEntries.length > 300) logEntries.length = 300;
  try {
    fs.appendFileSync(agentLogFile, `${entry.timestamp} [${entry.level}] ${entry.component}: ${entry.message}\n`, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Non-fatal
  }
  if (!config.quiet && (level === 'ERROR' || level === 'WARN')) {
    console.error(`[Hostline:${level}] ${component}: ${entry.message}`);
  }
}

function appendAudit(severity, actor, action, target, outcome, requestId) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    severity,
    actor: redactSecrets(actor),
    action: redactSecrets(action),
    target: redactSecrets(target),
    outcome,
    requestId: requestId || crypto.randomUUID(),
  };
  auditEntries.unshift(entry);
  if (auditEntries.length > 400) auditEntries.length = 400;
  try {
    fs.appendFileSync(auditFile, `${JSON.stringify(entry)}\n`, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Non-fatal
  }
  emitEvent('audit.appended', entry);
  return entry;
}

function emitEvent(type, payload, meta = {}) {
  eventSequence += 1;
  const event = {
    eventId: String(eventSequence),
    type,
    timestamp: new Date().toISOString(),
    ...(meta.clientId ? { clientId: meta.clientId } : {}),
    ...(meta.sessionId ? { sessionId: meta.sessionId } : {}),
    payload,
  };
  eventBuffer.push(event);
  if (eventBuffer.length > 250) eventBuffer.shift();

  const frame = `id: ${event.eventId}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const res of sseSubscribers) {
    try {
      res.write(frame);
    } catch {
      sseSubscribers.delete(res);
    }
  }
  if (meta.clientId && mcpSseSubscribers.has(meta.clientId)) {
    for (const res of mcpSseSubscribers.get(meta.clientId)) {
      try {
        res.write(frame);
      } catch {
        mcpSseSubscribers.get(meta.clientId).delete(res);
      }
    }
  }
  return event;
}

const inventoryEngine = createInventoryEngine({
  dataDir: config.dataDir,
  agentDir: __dirname,
  extraRoots: config.inventoryRoots,
  writeAtomicPrivateFile,
  recordLog,
  appendAudit,
  emitEvent,
});

function recordToolCall(record) {
  const idx = toolCalls.findIndex((t) => t.requestId === record.requestId);
  if (idx >= 0) toolCalls[idx] = record;
  else {
    toolCalls.unshift(record);
    if (toolCalls.length > 250) toolCalls.length = 250;
  }
}

// --- Origin, Auth, CSRF, and Response helpers ---
let boundPort = config.port;

function getAllowedOriginsSet() {
  const set = new Set([
    'https://hostline.vercel.app',
    'http://127.0.0.1:3000',
    'http://localhost:3000',
    'http://127.0.0.1:4173',
    'http://localhost:4173',
    'http://127.0.0.1:5173',
    'http://localhost:5173',
    `http://127.0.0.1:${boundPort}`,
    `http://localhost:${boundPort}`,
  ]);
  for (const o of config.allowedOrigins) {
    if (o) set.add(o.replace(/\/+$/, ''));
  }
  if (Array.isArray(fileConfig?.allowedOrigins)) {
    for (const o of fileConfig.allowedOrigins) {
      if (typeof o === 'string' && o.trim()) set.add(o.trim().replace(/\/+$/, ''));
    }
  }
  for (const o of networkState.webAiOrigins) {
    if (typeof o === 'string' && o.trim()) set.add(o.trim().replace(/\/+$/, ''));
  }
  if (networkState.tunnelEnabled && networkState.tunnelEndpoint) {
    try {
      set.add(new URL(networkState.tunnelEndpoint).origin);
    } catch { /* ignore */ }
  }
  return set;
}

function applyCorsAndSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  const origin = req.headers.origin;
  if (!origin) return true;
  const normalized = String(origin).replace(/\/+$/, '');
  if (!getAllowedOriginsSet().has(normalized)) return false;
  res.setHeader('Access-Control-Allow-Origin', normalized);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-Hostline-CSRF, X-Hostline-Request-Id, Last-Event-ID, MCP-Protocol-Version, Mcp-Session-Id'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, X-Hostline-Request-Id');
  return true;
}

function sendJson(res, statusCode, payload, requestId) {
  const rid = requestId || crypto.randomUUID();
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Hostline-Request-Id', rid);
  res.end(JSON.stringify(payload));
}

function sendOk(res, data, requestId, statusCode = 200) {
  const rid = requestId || crypto.randomUUID();
  sendJson(res, statusCode, { ok: true, requestId: rid, timestamp: new Date().toISOString(), data }, rid);
}

function sendError(res, statusCode, code, message, requestId, retryable = false, details) {
  const rid = requestId || crypto.randomUUID();
  sendJson(
    res,
    statusCode,
    {
      ok: false,
      requestId: rid,
      timestamp: new Date().toISOString(),
      error: { code, message: redactSecrets(message), requestId: rid, retryable, ...(details ? { details } : {}) },
    },
    rid
  );
}

function getBearerToken(req) {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function verifyOperatorAuth(req, requireCsrf = false) {
  const token = getBearerToken(req);
  if (!token || !timingSafeMatch(token, operatorTokenHash)) {
    return { ok: false, status: 401, code: 'AUTH_REQUIRED', message: 'Valid operator Bearer token is required.' };
  }
  if (requireCsrf && policy.requireCsrfHeader) {
    const csrf = req.headers['x-hostline-csrf'];
    if (!csrf || typeof csrf !== 'string' || !timingSafeMatch(csrf, csrfTokenHash)) {
      return { ok: false, status: 403, code: 'CSRF_INVALID', message: 'Missing or invalid X-Hostline-CSRF header.' };
    }
  }
  return { ok: true };
}

function verifyClientAuth(req) {
  const token = getBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, code: 'AUTH_REQUIRED', message: 'Client Bearer token is required for /mcp.' };
  }
  for (const entry of clients.values()) {
    if (timingSafeMatch(token, entry.tokenHash)) {
      if (entry.record.status === 'revoked') {
        return { ok: false, status: 401, code: 'AUTH_REVOKED', message: `Client "${entry.record.displayName}" token is revoked.` };
      }
      const expMs = Date.parse(entry.record.tokenExpiresAt);
      if (Number.isFinite(expMs) && expMs <= Date.now()) {
        return { ok: false, status: 401, code: 'AUTH_EXPIRED', message: `Client "${entry.record.displayName}" token has expired. Rotate the token to reconnect.` };
      }
      return { ok: true, client: entry };
    }
    if (Array.isArray(entry.previousTokenHashes) && entry.previousTokenHashes.some((h) => timingSafeMatch(token, h))) {
      return { ok: false, status: 401, code: 'AUTH_REVOKED', message: `Presented token for "${entry.record.displayName}" was rotated and revoked.` };
    }
  }
  return { ok: false, status: 401, code: 'AUTH_REQUIRED', message: 'Invalid MCP client Bearer token.' };
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > policy.maxRequestBodyBytes) {
      const err = new Error('Request payload exceeds maximum configured size.');
      err.code = 'INVALID_REQUEST';
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return { empty: true, value: null };
  try {
    return { empty: false, value: JSON.parse(raw) };
  } catch {
    const err = new Error('Malformed JSON request body.');
    err.code = 'PARSE_ERROR';
    err.status = 400;
    throw err;
  }
}

// --- Hardened TOCTOU-resistant filesystem confinement ---
function assertSafeRawPathInput(rawPath) {
  if (rawPath == null || rawPath === '') return;
  if (typeof rawPath !== 'string') {
    const err = new Error('Path must be a string.');
    err.code = 'INVALID_REQUEST';
    throw err;
  }
  if (rawPath.includes('\0') || /[\r\n]/.test(rawPath)) {
    const err = new Error('Path contains illegal control characters.');
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  // Reject UNC / network / extended-length device paths
  if (/^(\\\\|\/\/)/.test(rawPath) || /^\\\\[?.]\\/.test(rawPath)) {
    const err = new Error('UNC, network, and device paths are forbidden.');
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  // Reject Windows Alternate Data Streams (e.g. file.txt:secret or C:\dir\file.txt:stream)
  const withoutDrive = rawPath.replace(/^[A-Za-z]:[\\/]/, '');
  if (withoutDrive.includes(':')) {
    const err = new Error('Alternate data streams and embedded colons in paths are forbidden.');
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  // Reject explicit traversal segments in raw input
  const segments = rawPath.split(/[\\/]+/);
  if (segments.includes('..')) {
    const err = new Error('Path traversal segments ("..") are forbidden.');
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
}

function isInsideRoot(targetPath, rootPath) {
  const normalizedTarget = process.platform === 'win32' ? targetPath.toLowerCase() : targetPath;
  const normalizedRoot = process.platform === 'win32' ? rootPath.toLowerCase() : rootPath;
  if (normalizedTarget === normalizedRoot) return true;
  const prefix = normalizedRoot.endsWith(path.sep) ? normalizedRoot : normalizedRoot + path.sep;
  return normalizedTarget.startsWith(prefix);
}

function assertNoSymlinkBelowRoot(resolvedTarget, rootPath) {
  if (!isInsideRoot(resolvedTarget, rootPath)) {
    const err = new Error(`Path is outside allowlisted root: ${resolvedTarget}`);
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  const rel = path.relative(rootPath, resolvedTarget);
  if (!rel || rel === '.') return;
  const parts = rel.split(path.sep).filter(Boolean);
  let cursor = rootPath;
  for (const part of parts) {
    cursor = path.join(cursor, part);
    let st;
    try {
      st = fs.lstatSync(cursor);
    } catch (e) {
      if (e && e.code === 'ENOENT') {
        // Remaining segments do not exist yet; keep checking stops safely at first missing segment.
        break;
      }
      throw e;
    }
    if (st.isSymbolicLink()) {
      const err = new Error(`Symlink or reparse point rejected at path segment: ${cursor}`);
      err.code = 'SYMLINK_FORBIDDEN';
      throw err;
    }
  }
}

function resolveAllowedPath(rawPath, allowedRootIds, opts = { rejectSymlinks: true }) {
  assertSafeRawPathInput(rawPath);

  const permitted = canonicalRoots.filter(
    (root) => !allowedRootIds || allowedRootIds.includes(root.id)
  );
  if (permitted.length === 0) {
    const err = new Error('No allowlisted filesystem roots are assigned to this client.');
    err.code = 'PERMISSION_DENIED';
    throw err;
  }

  const candidate = !rawPath || !String(rawPath).trim() ? permitted[0].path : path.resolve(String(rawPath));
  const matchedRootByPrefix = permitted.find((root) => isInsideRoot(candidate, root.path));
  if (!matchedRootByPrefix) {
    const err = new Error(`Path is outside allowlisted roots: ${candidate}`);
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }

  if (opts.rejectSymlinks) {
    assertNoSymlinkBelowRoot(candidate, matchedRootByPrefix.path);
  }

  // Canonicalize existing ancestor to defend against parent directory symlink/junction swaps
  let cursor = candidate;
  const missingSegments = [];
  while (true) {
    let exists = false;
    try {
      fs.lstatSync(cursor);
      exists = true;
    } catch {
      exists = false;
    }
    if (exists) break;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }

  const baseReal = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  const realCandidate = path.join(baseReal, ...missingSegments);
  const matchedRoot = permitted.find((root) => isInsideRoot(realCandidate, root.path));
  if (!matchedRoot) {
    const err = new Error(`Resolved canonical path escapes allowlisted roots: ${candidate}`);
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }

  if (opts.rejectSymlinks) {
    assertNoSymlinkBelowRoot(realCandidate, matchedRoot.path);
  }

  return { resolved: realCandidate, root: matchedRoot };
}

async function listDirectoryAsync(resolved, { includeHidden = false, cursor = '0', limit = 500 } = {}) {
  const dirents = await fs.promises.readdir(resolved, { withFileTypes: true });
  const visible = dirents.filter((d) => includeHidden || !d.name.startsWith('.'));
  const totalCount = visible.length;
  const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 500));
  const startIndex = Math.max(0, Number.isFinite(Number(cursor)) ? Math.floor(Number(cursor)) : 0);
  const slice = visible.slice(startIndex, startIndex + safeLimit);
  const entries = [];

  for (let i = 0; i < slice.length; i += 1) {
    const d = slice[i];
    const full = path.join(resolved, d.name);
    let sizeBytes = 0;
    let modifiedAt = new Date().toISOString();
    try {
      const st = await fs.promises.lstat(full);
      sizeBytes = st.isFile() ? st.size : 0;
      modifiedAt = st.mtime.toISOString();
    } catch {
      // leave defaults
    }
    entries.push({
      name: d.name,
      path: full,
      kind: d.isDirectory() ? 'directory' : d.isSymbolicLink() ? 'symlink' : 'file',
      sizeBytes,
      modifiedAt,
      hidden: d.name.startsWith('.'),
      readOnly: false,
    });
    if ((i + 1) % 50 === 0) {
      await new Promise((r) => setImmediate(r));
    }
  }

  const nextOffset = startIndex + slice.length;
  const nextCursor = nextOffset < totalCount ? String(nextOffset) : null;
  return { entries, nextCursor, totalCount };
}

function readRegularFileNoFollow(filePath, allowedRootIds, maxBytes = 256 * 1024, offsetBytes = 0) {
  const { resolved } = resolveAllowedPath(filePath, allowedRootIds, { rejectSymlinks: true });
  const flags = fs.constants.O_RDONLY | (typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0);
  const cappedMax = Math.max(1, Math.min(512 * 1024, Number(maxBytes) || 256 * 1024));
  const startOffset = Math.max(0, Math.floor(Number(offsetBytes) || 0));
  let fd;
  try {
    fd = fs.openSync(resolved, flags);
  } catch (err) {
    if (err?.code === 'ELOOP') {
      const e = new Error('Refusing to follow symlink during file read.');
      e.code = 'SYMLINK_FORBIDDEN';
      throw e;
    }
    throw err;
  }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) {
      const err = new Error('Target path is not a regular file.');
      err.code = 'INVALID_REQUEST';
      throw err;
    }
    if (startOffset === 0 && !offsetBytes && st.size > cappedMax && cappedMax <= 256 * 1024) {
      // Preserve explicit error if caller didn't request chunked offset and file exceeds default 256KB limit unless maxBytes > size
      if (maxBytes === 256 * 1024 && st.size > 256 * 1024) {
        const err = new Error(`File exceeds ${cappedMax} byte read limit. Pass offsetBytes/maxBytes to stream chunks.`);
        err.code = 'INVALID_REQUEST';
        throw err;
      }
    }
    const remaining = Math.max(0, st.size - startOffset);
    const toRead = Math.min(remaining, cappedMax);
    const buf = Buffer.alloc(toRead);
    const bytesRead = toRead > 0 ? fs.readSync(fd, buf, 0, toRead, startOffset) : 0;
    return {
      path: resolved,
      totalBytes: st.size,
      offsetBytes: startOffset,
      sizeBytes: bytesRead,
      truncated: startOffset + bytesRead < st.size,
      content: buf.subarray(0, bytesRead).toString('utf8'),
    };
  } finally {
    fs.closeSync(fd);
  }
}

function writeFileAtomicNoFollow(rawPath, content, allowedRootIds, exclusive = false) {
  // Revalidate immediately before write to close TOCTOU window after operator approval
  const { resolved } = resolveAllowedPath(rawPath, allowedRootIds, { rejectSymlinks: true });
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  // Revalidate directory after mkdirSync
  const { resolved: verifiedDir } = resolveAllowedPath(dir, allowedRootIds, { rejectSymlinks: true });
  const finalTarget = path.join(verifiedDir, path.basename(resolved));

  // Verify destination itself is not a symlink
  try {
    const st = fs.lstatSync(finalTarget);
    if (st.isSymbolicLink()) {
      const err = new Error('Destination path was replaced by a symlink.');
      err.code = 'SYMLINK_FORBIDDEN';
      throw err;
    }
    if (exclusive) {
      const err = new Error('Destination file already exists and exclusive creation was requested.');
      err.code = 'CONFLICT';
      throw err;
    }
    if (!st.isFile()) {
      const err = new Error('Destination path is not a regular file.');
      err.code = 'INVALID_REQUEST';
      throw err;
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  const bytes = Buffer.from(content, 'utf8');
  const noFollow = typeof fs.constants.O_NOFOLLOW === 'number' ? fs.constants.O_NOFOLLOW : 0;

  if (exclusive) {
    const fd = fs.openSync(finalTarget, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow, 0o600);
    try {
      fs.writeSync(fd, bytes, 0, bytes.length);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    return { path: finalTarget, bytesWritten: bytes.length, mode: 'exclusive-create' };
  }

  const tmpPath = path.join(verifiedDir, `.hl-${crypto.randomBytes(6).toString('hex')}.tmp`);
  const fd = fs.openSync(tmpPath, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | noFollow, 0o600);
  try {
    fs.writeSync(fd, bytes, 0, bytes.length);
    fs.fsyncSync(fd);
  } catch (err) {
    fs.closeSync(fd);
    try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
    throw err;
  }
  fs.closeSync(fd);

  // Final check right before rename
  try {
    const st = fs.lstatSync(finalTarget);
    if (st.isSymbolicLink()) {
      try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
      const err = new Error('Destination became a symlink before atomic replace.');
      err.code = 'SYMLINK_FORBIDDEN';
      throw err;
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      try { fs.unlinkSync(tmpPath); } catch { /* ignore */ }
      throw err;
    }
  }

  fs.renameSync(tmpPath, finalTarget);
  return { path: finalTarget, bytesWritten: bytes.length, mode: 'atomic-replace' };
}

// --- Explicit executable allowlist & process-tree execution ---
function resolveAndAuthorizeExecutable(executableInput) {
  if (typeof executableInput !== 'string' || !executableInput.trim() || /[\0\r\n]/.test(executableInput)) {
    const err = new Error('Executable must be a clean non-empty string.');
    err.code = 'INVALID_REQUEST';
    throw err;
  }
  const base = path.basename(executableInput.trim()).toLowerCase();
  if (!config.allowScriptHosts && SHELL_AND_SCRIPT_HOSTS.has(base)) {
    const err = new Error(`Shell/script host "${base}" is blocked by policy.`);
    err.code = 'COMMAND_POLICY_BLOCKED';
    throw err;
  }
  if (allowedExecutablesResolved.length === 0) {
    const err = new Error('No executables are configured in the Hostline allowlist. Pass --allow-exec or configure allowedExecutables in agent.json.');
    err.code = 'EXECUTABLE_NOT_ALLOWLISTED';
    throw err;
  }
  const resolved = resolveExecutableAbsolute(executableInput);
  if (!resolved) {
    const err = new Error(`Executable could not be resolved on disk: ${executableInput}`);
    err.code = 'EXECUTABLE_NOT_ALLOWLISTED';
    throw err;
  }
  const resolvedBase = path.basename(resolved).toLowerCase();
  if (!config.allowScriptHosts && SHELL_AND_SCRIPT_HOSTS.has(resolvedBase)) {
    const err = new Error(`Resolved target "${resolvedBase}" is a blocked shell/script host.`);
    err.code = 'COMMAND_POLICY_BLOCKED';
    throw err;
  }
  const cmp = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const authorized = allowedExecutablesResolved.some((allowed) => cmp(allowed) === cmp(resolved));
  if (!authorized) {
    const err = new Error(`Executable "${resolved}" is not in the explicit Hostline allowlist.`);
    err.code = 'EXECUTABLE_NOT_ALLOWLISTED';
    throw err;
  }
  return resolved;
}

function killProcessTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        shell: false,
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
    }
    return;
  }
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* ignore */ }
  }
  setTimeout(() => {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* ignore */ }
  }, 400).unref?.();
}

function runExecutableSafely(resolvedExecutable, args, cwd, timeoutMs, maxOutputBytes, abortSignal, onSpawn, ownerClientId = null) {
  return new Promise((resolve, reject) => {
    const child = spawn(resolvedExecutable, args, {
      cwd,
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const procKill = () => killProcessTree(child);
    onSpawn?.(procKill);
    if (child.pid) {
      managedProcesses.set(child.pid, {
        pid: child.pid,
        ppid: process.pid,
        name: path.basename(resolvedExecutable),
        executablePath: resolvedExecutable,
        user: process.env.USERNAME || process.env.USER || 'hostline',
        cpuPercent: 0,
        memoryBytes: 0,
        threads: 1,
        status: 'running',
        managedByHostline: true,
        ownerClientId,
        startedAt: new Date().toISOString(),
        commandLine: `${resolvedExecutable} ${args.join(' ')}`.trim(),
        killTree: procKill,
      });
    }

    let stdoutBuf = Buffer.alloc(0);
    let stderrBuf = Buffer.alloc(0);
    let totalBytes = 0;
    let truncated = false;
    let settled = false;

    const finishErr = (code, message) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener('abort', onAbort);
      killProcessTree(child);
      const err = new Error(message);
      err.code = code;
      reject(err);
    };

    const timer = setTimeout(() => finishErr('TIMEOUT', `Command timed out after ${timeoutMs}ms.`), timeoutMs);
    const onAbort = () => finishErr('CANCELLED', 'Execution cancelled by operator.');

    if (abortSignal) {
      if (abortSignal.aborted) {
        onAbort();
        return;
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    const appendChunk = (target, chunk) => {
      const remaining = maxOutputBytes - totalBytes;
      if (remaining <= 0) {
        truncated = true;
        return target;
      }
      const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
      if (chunk.length > remaining) truncated = true;
      totalBytes += slice.length;
      return Buffer.concat([target, slice]);
    };

    child.stdout.on('data', (chunk) => {
      stdoutBuf = appendChunk(stdoutBuf, chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderrBuf = appendChunk(stderrBuf, chunk);
    });
    child.on('error', (err) => {
      if (child.pid) managedProcesses.delete(child.pid);
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener('abort', onAbort);
      reject(err);
    });
    child.on('close', (code) => {
      if (child.pid) managedProcesses.delete(child.pid);
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener('abort', onAbort);
      resolve({
        exitCode: code ?? 0,
        stdout: stdoutBuf.toString('utf8'),
        stderr: stderrBuf.toString('utf8'),
        truncated,
      });
    });
  });
}

// --- Server identity & MCP resources ---
function buildServerIdentity() {
  const endpoint = `http://${config.host}:${boundPort}/mcp`;
  return {
    name: 'hostline-windows-agent',
    title: 'Hostline Local MCP Agent',
    description:
      'Local-first Windows/cross-platform MCP agent with TOCTOU-resistant path confinement, explicit executable allowlisting, approval gates, and live audit sync.',
    version: AGENT_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    websiteUrl: WEBSITE_URL,
    repositoryUrl: REPO_URL,
    mcpEndpoint: endpoint,
    loopbackOnly: true,
    icons: [
      { src: `${WEBSITE_URL}favicon.svg`, mimeType: 'image/svg+xml', sizes: ['any'], theme: 'any' },
      { src: `${WEBSITE_URL}hostline.ico`, mimeType: 'image/x-icon', sizes: ['16x16', '32x32', '48x48', '64x64'], theme: 'any' },
    ],
    capabilities: {
      tools: true,
      resources: true,
      prompts: true,
      mcpAppsUi: true,
      streamingHttp: true,
      sseEvents: true,
    },
    platformLimitations: [
      {
        client: 'ChatGPT',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: false,
        note: 'ChatGPT applies its own connector UI chrome and does not let local loopback agents override app icons or render custom host UI.',
      },
      {
        client: 'Claude',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: true,
        note: 'Claude consumes MCP resources and prompts. Custom sidebar icons remain controlled by Claude.',
      },
      {
        client: 'Gemini',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: false,
        note: 'Connects over Streamable HTTP where custom MCP endpoints are enabled.',
      },
      {
        client: 'Antigravity',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: false,
        note: 'Renders server metadata and walkthrough markdown cleanly as text.',
      },
      {
        client: 'Codex',
        supportsCustomIcons: false,
        supportsMcpResources: false,
        supportsInteractiveApps: false,
        note: 'Codex focuses on MCP tool execution and structured text responses.',
      },
    ],
  };
}

function renderWalkthroughMarkdown(clientName = 'your MCP client') {
  const identity = buildServerIdentity();
  return [
    '# Hostline Setup Walkthrough',
    '',
    `Connected endpoint: \`${identity.mcpEndpoint}\``,
    `Target client: ${clientName}`,
    `Protocol version: \`${PROTOCOL_VERSION}\``,
    '',
    '## 1. Verify loopback reachability',
    `- Confirm Hostline listens on \`${config.host}:${boundPort}\`.`,
    '- Keep credentials out of shell history, logs, and browser storage.',
    '',
    '## 2. Check assigned permissions',
    `- Allowlisted roots: ${canonicalRoots.map((r) => `\`${r.path}\``).join(', ')}`,
    `- Allowlisted executables: ${allowedExecutablesResolved.length ? allowedExecutablesResolved.map((e) => `\`${e}\``).join(', ') : 'none configured (strict default)'}`,
    '- Writes, renames, deletes, and command executions always require explicit operator approval and revalidate targets immediately before execution.',
    '',
    '## 3. Run a safe read check',
    '- Call `sys.snapshot` or `fs.list_directory` first.',
    '',
    '## 4. Platform limitations',
    '- Third-party AI clients control their own UI, icons, and rendering rules. Hostline cannot modify external platform interfaces.',
    '',
    `Documentation: ${WEBSITE_URL}docs/integrations`,
  ].join('\n');
}

function renderSetupAppHtml() {
  const identity = buildServerIdentity();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Hostline Setup</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; background: #fafafa; color: #111; }
  .card { max-width: 520px; border: 1px solid #e4e4e7; border-radius: 8px; background: #fff; padding: 16px; }
  h1 { font-size: 16px; margin: 0 0 6px; }
  p { font-size: 13px; color: #52525b; margin: 0 0 12px; line-height: 1.45; }
  code { font-family: ui-monospace, monospace; font-size: 12px; background: #f4f4f5; padding: 2px 5px; border-radius: 4px; }
  ul { margin: 8px 0 0; padding-left: 18px; font-size: 13px; color: #27272a; line-height: 1.6; }
</style></head>
<body><div class="card">
  <h1>${esc(identity.title)}</h1>
  <p>${esc(identity.description)}</p>
  <p>Endpoint: <code>${esc(identity.mcpEndpoint)}</code> · Version <code>${esc(identity.version)}</code></p>
  <ul>
    <li>Loopback-only transport with Bearer auth and persistent revocation</li>
    <li>TOCTOU-safe filesystem access with atomic replacement</li>
    <li>Explicit executable allowlist (${allowedExecutablesResolved.length} configured)</li>
  </ul>
</div></body></html>`;
}

function readMcpResourceByUri(uri) {
  if (uri === 'hostline://identity') {
    return { uri, mimeType: 'application/json', text: JSON.stringify(buildServerIdentity(), null, 2) };
  }
  if (uri === 'hostline://setup/walkthrough') {
    return { uri, mimeType: 'text/markdown', text: renderWalkthroughMarkdown() };
  }
  if (uri === 'hostline://apps/setup-card') {
    return { uri, mimeType: 'text/html;profile=mcp-app', text: renderSetupAppHtml() };
  }
  if (uri === 'hostline://policy/summary') {
    return {
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(
        {
          bindAddress: policy.bindAddress,
          port: boundPort,
          requireOriginMatch: policy.requireOriginMatch,
          requireCsrfHeader: policy.requireCsrfHeader,
          dpapiVaultSealed: policy.dpapiVaultSealed,
          dpapiVaultRecovered: policy.dpapiVaultRecovered,
          plaintextCredentialsExported: policy.plaintextCredentialsExported,
          confirmOnWrite: policy.confirmOnWrite,
          confirmOnDelete: policy.confirmOnDelete,
          confirmOnExec: policy.confirmOnExec,
          allowedRoots: canonicalRoots.map((r) => ({ id: r.id, label: r.label, path: r.path })),
          allowedExecutables: allowedExecutablesResolved,
          allowScriptHosts: config.allowScriptHosts,
          maxOutputBytes: config.maxOutputBytes,
          commandTimeoutMs: config.commandTimeoutMs,
        },
        null,
        2
      ),
    };
  }
  return null;
}

// --- Approval Queue ---
function requestOperatorApproval({ requestId, client, tool, targetSummary, reason, details }) {
  const approvalId = `appr-${crypto.randomUUID().slice(0, 12)}`;
  const now = Date.now();
  const reqRecord = {
    approvalId,
    requestId,
    clientId: client.clientId,
    clientName: client.displayName,
    toolName: tool.name,
    category: tool.category,
    riskLevel: tool.riskLevel,
    targetSummary,
    reason,
    ...(details ? { details } : {}),
    requestedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + config.approvalTimeoutMs).toISOString(),
    status: 'pending',
  };
  approvals.set(approvalId, reqRecord);

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (!pendingApprovals.has(approvalId)) return;
      pendingApprovals.delete(approvalId);
      reqRecord.status = 'expired';
      reqRecord.decidedAt = new Date().toISOString();
      reqRecord.decisionNote = 'Approval window expired without operator response.';
      emitEvent('approval.resolved', reqRecord, { clientId: client.clientId });
      appendAudit('warning', client.displayName, `approval.expired:${tool.name}`, targetSummary, 'blocked', requestId);
      resolve({ approved: false, code: 'APPROVAL_TIMEOUT', approval: reqRecord });
    }, config.approvalTimeoutMs);
    timer.unref?.();

    pendingApprovals.set(approvalId, {
      timer,
      settle(result) {
        clearTimeout(timer);
        pendingApprovals.delete(approvalId);
        resolve(result);
      },
    });

    emitEvent('approval.requested', reqRecord, { clientId: client.clientId });
    recordLog('INFO', 'approvals', `Approval ${approvalId} requested by ${client.displayName} for ${tool.name}`);
  });
}

function summarizeArgs(name, args) {
  if (!args || typeof args !== 'object') return '{}';
  if (name === 'fs.write_file') return `${args.path || ''} (${typeof args.content === 'string' ? args.content.length : 0} chars)`;
  if (name === 'fs.rename_entry') return `${args.sourcePath || ''} -> ${args.destinationPath || ''}`;
  if (name === 'fs.read_file' || name === 'fs.delete_entry' || name === 'fs.list_directory') return String(args.path || canonicalRoots[0].path);
  if (name === 'term.exec') return `${args.executable || ''} ${Array.isArray(args.args) ? args.args.join(' ') : ''}`.trim();
  return JSON.stringify(args).slice(0, 120);
}

// --- Tool execution ---
async function executeToolCall(clientEntry, toolName, rawArgs) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const client = clientEntry.record;
  const tool = TOOLS.find((t) => t.name === toolName && t.enabled);
  const requestId = `req-${crypto.randomUUID().slice(0, 12)}`;
  const started = Date.now();

  if (!tool) {
    return { isError: true, payload: { code: 'NOT_FOUND', message: `Unknown or disabled MCP tool: ${toolName}`, requestId } };
  }
  if (client.status === 'paused' || client.status === 'revoked' || client.status === 'disconnected') {
    appendAudit('warning', client.displayName, `tool.blocked:${tool.name}`, client.status, 'blocked', requestId);
    return { isError: true, payload: { code: 'PERMISSION_DENIED', message: `Client "${client.displayName}" is currently ${client.status}.`, requestId } };
  }
  if (!client.allowedToolCategories.includes(tool.category)) {
    clientEntry.errorCount += 1;
    client.totalCalls += 1;
    client.errorRatePercent = Number(((clientEntry.errorCount / client.totalCalls) * 100).toFixed(1));
    appendAudit('warning', client.displayName, `scope.denied:${tool.name}`, tool.category, 'blocked', requestId);
    emitEvent('error.raised', { requestId, code: 'PERMISSION_DENIED', toolName: tool.name }, { clientId: client.clientId });
    return { isError: true, payload: { code: 'PERMISSION_DENIED', message: `Client "${client.displayName}" does not have permission for "${tool.category}" tools.`, requestId } };
  }

  const callRecord = {
    requestId,
    timestamp: new Date(started).toISOString(),
    clientId: client.clientId,
    clientName: client.displayName,
    sessionId: client.sessionId,
    toolName: tool.name,
    category: tool.category,
    argumentsSummary: summarizeArgs(tool.name, args),
    status: 'queued',
    durationMs: 0,
  };

  let releaseSlot;
  try {
    releaseSlot = await acquireExecutionSlot(client);
  } catch (err) {
    clientEntry.errorCount += 1;
    client.totalCalls += 1;
    client.errorRatePercent = Number(((clientEntry.errorCount / client.totalCalls) * 100).toFixed(1));
    return { isError: true, payload: { code: err.code || 'RATE_LIMITED', message: err.message, requestId } };
  }

  callRecord.status = 'running';
  const execAbort = new AbortController();
  const activeEntry = { abortController: execAbort, record: callRecord, killTree: null };
  activeExecutions.set(requestId, activeEntry);

  client.lastHeartbeatAt = new Date().toISOString();
  client.queueDepth += 1;
  client.totalCalls += 1;
  recordToolCall(callRecord);
  emitEvent('mcp.tool_call.started', callRecord, { clientId: client.clientId, sessionId: client.sessionId });

  try {
    let resultData;
    let approvalMeta = null;

    if (tool.name === 'sys.snapshot') {
      resultData = {
        hostname: os.hostname(),
        platform: process.platform,
        arch: process.arch,
        osRelease: os.release(),
        nodeVersion: process.version,
        cpuCount: os.cpus().length,
        memoryTotalBytes: os.totalmem(),
        memoryFreeBytes: os.freemem(),
        uptimeSeconds: Math.floor(os.uptime()),
        agentVersion: AGENT_VERSION,
        activeRequests: concurrencyState.activeRequests,
        queuedRequests: concurrencyState.queuedRequests,
      };
    } else if (tool.name === 'storage.volumes') {
      resultData = canonicalRoots
        .filter((r) => client.allowedRootIds.includes(r.id))
        .map((r) => ({ id: r.id, label: r.label, path: r.path, access: r.access, allowDelete: r.allowDelete }));
    } else if (tool.name === 'fs.list_directory') {
      const { resolved } = resolveAllowedPath(args.path, client.allowedRootIds, { rejectSymlinks: true });
      const listed = await listDirectoryAsync(resolved, {
        includeHidden: Boolean(args.includeHidden),
        cursor: args.cursor,
        limit: args.limit,
      });
      resultData = { path: resolved, entries: listed.entries, nextCursor: listed.nextCursor, totalCount: listed.totalCount };
    } else if (tool.name === 'fs.read_file') {
      resultData = readRegularFileNoFollow(args.path, client.allowedRootIds, args.maxBytes ?? 256 * 1024, args.offsetBytes ?? 0);
    } else if (tool.name === 'fs.write_file') {
      if (typeof args.path !== 'string' || typeof args.content !== 'string') {
        const err = new Error('fs.write_file requires string "path" and "content".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const { resolved: initialResolved, root: initialRoot } = resolveAllowedPath(args.path, client.allowedRootIds, { rejectSymlinks: true });
      if (initialRoot.access === 'read-only') {
        const err = new Error(`Write denied: root "${initialRoot.label}" (${initialRoot.path}) is set to read-only.`);
        err.code = 'ROOT_READ_ONLY';
        throw err;
      }
      if (policy.confirmOnWrite) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: `${initialResolved} (${Buffer.byteLength(args.content, 'utf8')} bytes)`,
          reason: `${client.displayName} requested permission to ${args.exclusive ? 'exclusively create' : 'atomically write'} a file.`,
          details: { path: initialResolved, bytesLength: Buffer.byteLength(args.content, 'utf8') },
        });
        callRecord.approvalId = approvalResult.approval.approvalId;
        if (!approvalResult.approved) {
          callRecord.status = approvalResult.code === 'CANCELLED' ? 'cancelled' : 'denied';
          callRecord.errorMessage = approvalResult.approval.decisionNote || approvalResult.code;
          callRecord.durationMs = Date.now() - started;
          recordToolCall(callRecord);
          emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
          return {
            isError: true,
            payload: { code: approvalResult.code, decision: approvalResult.approval.status, approvalId: approvalResult.approval.approvalId, note: approvalResult.approval.decisionNote || 'Operation denied by operator.', requestId },
          };
        }
        approvalMeta = { approvalId: approvalResult.approval.approvalId, decision: 'approved', decidedAt: approvalResult.approval.decidedAt };
      }
      callRecord.status = 'running';
      // Revalidate raw path & write permission immediately before write to close TOCTOU window!
      const { root: finalRoot } = resolveAllowedPath(args.path, client.allowedRootIds, { rejectSymlinks: true });
      if (finalRoot.access === 'read-only') {
        const err = new Error(`Write denied: root "${finalRoot.label}" changed to read-only during approval.`);
        err.code = 'ROOT_READ_ONLY';
        throw err;
      }
      const writeResult = writeFileAtomicNoFollow(args.path, args.content, client.allowedRootIds, Boolean(args.exclusive));
      resultData = { ...writeResult, approval: approvalMeta };
    } else if (tool.name === 'fs.rename_entry') {
      if (typeof args.sourcePath !== 'string' || typeof args.destinationPath !== 'string') {
        const err = new Error('fs.rename_entry requires string "sourcePath" and "destinationPath".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const { resolved: initialSrc, root: srcRoot } = resolveAllowedPath(args.sourcePath, client.allowedRootIds, { rejectSymlinks: true });
      const { resolved: initialDst, root: dstRoot } = resolveAllowedPath(args.destinationPath, client.allowedRootIds, { rejectSymlinks: true });
      if (srcRoot.access === 'read-only' || dstRoot.access === 'read-only') {
        const err = new Error('Rename denied: source and destination roots must both allow writes.');
        err.code = 'ROOT_READ_ONLY';
        throw err;
      }
      if (policy.confirmOnWrite) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: `${initialSrc} -> ${initialDst}`,
          reason: `${client.displayName} requested permission to rename/move a file inside allowlisted roots.`,
          details: { path: initialSrc, destinationPath: initialDst },
        });
        callRecord.approvalId = approvalResult.approval.approvalId;
        if (!approvalResult.approved) {
          callRecord.status = approvalResult.code === 'CANCELLED' ? 'cancelled' : 'denied';
          callRecord.errorMessage = approvalResult.approval.decisionNote || approvalResult.code;
          callRecord.durationMs = Date.now() - started;
          recordToolCall(callRecord);
          emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
          return {
            isError: true,
            payload: { code: approvalResult.code, decision: approvalResult.approval.status, approvalId: approvalResult.approval.approvalId, note: approvalResult.approval.decisionNote || 'Rename denied by operator.', requestId },
          };
        }
        approvalMeta = { approvalId: approvalResult.approval.approvalId, decision: 'approved', decidedAt: approvalResult.approval.decidedAt };
      }
      callRecord.status = 'running';
      // Revalidate both source and destination immediately before rename!
      const { resolved: finalSrc, root: finalSrcRoot } = resolveAllowedPath(args.sourcePath, client.allowedRootIds, { rejectSymlinks: true });
      const { resolved: finalDst, root: finalDstRoot } = resolveAllowedPath(args.destinationPath, client.allowedRootIds, { rejectSymlinks: true });
      if (finalSrcRoot.access === 'read-only' || finalDstRoot.access === 'read-only') {
        const err = new Error('Rename denied: root became read-only during approval.');
        err.code = 'ROOT_READ_ONLY';
        throw err;
      }
      const srcStat = fs.lstatSync(finalSrc);
      if (srcStat.isSymbolicLink() || !srcStat.isFile()) {
        const err = new Error('Source must be a regular non-symlink file.');
        err.code = srcStat.isSymbolicLink() ? 'SYMLINK_FORBIDDEN' : 'INVALID_REQUEST';
        throw err;
      }
      try {
        const dstStat = fs.lstatSync(finalDst);
        if (dstStat.isSymbolicLink()) {
          const err = new Error('Destination cannot be a symlink.');
          err.code = 'SYMLINK_FORBIDDEN';
          throw err;
        }
      } catch (e) {
        if (e?.code !== 'ENOENT') throw e;
      }
      fs.renameSync(finalSrc, finalDst);
      resultData = { sourcePath: finalSrc, destinationPath: finalDst, approval: approvalMeta };
    } else if (tool.name === 'fs.delete_entry') {
      if (typeof args.path !== 'string') {
        const err = new Error('fs.delete_entry requires string "path".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const { resolved: initialResolved, root: delRoot } = resolveAllowedPath(args.path, client.allowedRootIds, { rejectSymlinks: true });
      if (delRoot.access === 'read-only') {
        const err = new Error(`Delete denied: root "${delRoot.label}" is read-only.`);
        err.code = 'ROOT_READ_ONLY';
        throw err;
      }
      if (!delRoot.allowDelete) {
        const err = new Error(`Delete denied: deletions are disabled on root "${delRoot.label}".`);
        err.code = 'DELETE_DISABLED';
        throw err;
      }
      if (!fs.existsSync(initialResolved)) {
        const err = new Error('Target file does not exist.');
        err.code = 'NOT_FOUND';
        throw err;
      }
      const initialStat = fs.lstatSync(initialResolved);
      if (initialStat.isSymbolicLink() || !initialStat.isFile()) {
        const err = new Error('Only single regular non-symlink files can be deleted.');
        err.code = initialStat.isSymbolicLink() ? 'SYMLINK_FORBIDDEN' : 'INVALID_REQUEST';
        throw err;
      }
      if (policy.confirmOnDelete) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: initialResolved,
          reason: `${client.displayName} requested permission to permanently delete a regular file.`,
          details: { path: initialResolved },
        });
        callRecord.approvalId = approvalResult.approval.approvalId;
        if (!approvalResult.approved) {
          callRecord.status = approvalResult.code === 'CANCELLED' ? 'cancelled' : 'denied';
          callRecord.errorMessage = approvalResult.approval.decisionNote || approvalResult.code;
          callRecord.durationMs = Date.now() - started;
          recordToolCall(callRecord);
          emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
          return {
            isError: true,
            payload: { code: approvalResult.code, decision: approvalResult.approval.status, approvalId: approvalResult.approval.approvalId, note: approvalResult.approval.decisionNote || 'Delete denied by operator.', requestId },
          };
        }
        approvalMeta = { approvalId: approvalResult.approval.approvalId, decision: 'approved', decidedAt: approvalResult.approval.decidedAt };
      }
      callRecord.status = 'running';
      // Revalidate immediately before unlink!
      const { resolved: finalTarget, root: finalDelRoot } = resolveAllowedPath(args.path, client.allowedRootIds, { rejectSymlinks: true });
      if (finalDelRoot.access === 'read-only' || !finalDelRoot.allowDelete) {
        const err = new Error('Delete denied: root permissions changed during approval.');
        err.code = finalDelRoot.access === 'read-only' ? 'ROOT_READ_ONLY' : 'DELETE_DISABLED';
        throw err;
      }
      const finalStat = fs.lstatSync(finalTarget);
      if (finalStat.isSymbolicLink() || !finalStat.isFile()) {
        const err = new Error('Target changed during approval; refusing to delete symlink or non-file.');
        err.code = finalStat.isSymbolicLink() ? 'SYMLINK_FORBIDDEN' : 'INVALID_REQUEST';
        throw err;
      }
      fs.unlinkSync(finalTarget);
      resultData = { deleted: finalTarget, approval: approvalMeta };
    } else if (tool.name === 'term.exec') {
      const executable = typeof args.executable === 'string' ? args.executable.trim() : '';
      const execArgs = Array.isArray(args.args) ? args.args.map(String) : [];
      if (execArgs.some((a) => /[\0]/.test(a))) {
        const err = new Error('Arguments cannot contain null bytes.');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const resolvedExecutable = resolveAndAuthorizeExecutable(executable);
      const { resolved: initialCwd } = resolveAllowedPath(args.cwd, client.allowedRootIds, { rejectSymlinks: true });

      if (policy.confirmOnExec) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: `${resolvedExecutable} ${execArgs.join(' ')} (cwd: ${initialCwd})`.trim(),
          reason: `${client.displayName} requested permission to execute an allowlisted binary without shell interpolation.`,
          details: {
            executable,
            resolvedExecutable,
            args: execArgs,
            cwd: initialCwd,
          },
        });
        callRecord.approvalId = approvalResult.approval.approvalId;
        if (!approvalResult.approved) {
          callRecord.status = approvalResult.code === 'CANCELLED' ? 'cancelled' : 'denied';
          callRecord.errorMessage = approvalResult.approval.decisionNote || approvalResult.code;
          callRecord.durationMs = Date.now() - started;
          recordToolCall(callRecord);
          emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
          return {
            isError: true,
            payload: { code: approvalResult.code, decision: approvalResult.approval.status, approvalId: approvalResult.approval.approvalId, note: approvalResult.approval.decisionNote || 'Command execution denied by operator.', requestId },
          };
        }
        approvalMeta = { approvalId: approvalResult.approval.approvalId, decision: 'approved', decidedAt: approvalResult.approval.decidedAt };
      }

      callRecord.status = 'running';
      // Revalidate executable & cwd immediately before spawn!
      const finalExec = resolveAndAuthorizeExecutable(resolvedExecutable);
      const { resolved: finalCwd } = resolveAllowedPath(args.cwd, client.allowedRootIds, { rejectSymlinks: true });
      const output = await runExecutableSafely(
        finalExec,
        execArgs,
        finalCwd,
        policy.defaultCommandTimeoutMs,
        policy.maxOutputBytes,
        execAbort.signal,
        (killer) => { activeEntry.killTree = killer; },
        client.clientId
      );
      callRecord.exitCode = output.exitCode;
      resultData = { ...output, executable: finalExec, args: execArgs, cwd: finalCwd, approval: approvalMeta };
    }

    callRecord.status = 'completed';
    callRecord.durationMs = Date.now() - started;
    recordToolCall(callRecord);
    appendAudit(
      approvalMeta ? 'warning' : 'info',
      client.displayName,
      `tool.exec:${tool.name}`,
      callRecord.argumentsSummary,
      approvalMeta ? 'confirmed' : 'allowed',
      requestId
    );
    emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
    return { isError: false, payload: resultData };
  } catch (err) {
    const code = err?.code || 'INTERNAL_ERROR';
    const message = err?.message || 'Tool execution failed.';
    clientEntry.errorCount += 1;
    client.errorRatePercent = Number(((clientEntry.errorCount / client.totalCalls) * 100).toFixed(1));
    callRecord.status =
      code === 'CANCELLED'
        ? 'cancelled'
        : code === 'PATH_OUTSIDE_ALLOWLIST' ||
            code === 'SYMLINK_FORBIDDEN' ||
            code === 'COMMAND_POLICY_BLOCKED' ||
            code === 'EXECUTABLE_NOT_ALLOWLISTED' ||
            code === 'PERMISSION_DENIED' ||
            code === 'ROOT_READ_ONLY' ||
            code === 'DELETE_DISABLED'
          ? 'denied'
          : 'error';
    callRecord.errorMessage = redactSecrets(message);
    callRecord.durationMs = Date.now() - started;
    recordToolCall(callRecord);
    appendAudit(
      code === 'PATH_OUTSIDE_ALLOWLIST' || code === 'SYMLINK_FORBIDDEN' || code === 'COMMAND_POLICY_BLOCKED' || code === 'EXECUTABLE_NOT_ALLOWLISTED'
        ? 'critical'
        : 'warning',
      client.displayName,
      `tool.failed:${tool.name}`,
      callRecord.argumentsSummary,
      'blocked',
      requestId
    );
    emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
    return { isError: true, payload: { code, message: redactSecrets(message), requestId } };
  } finally {
    client.queueDepth = Math.max(0, client.queueDepth - 1);
    activeExecutions.delete(requestId);
    releaseSlot();
    persistState();
  }
}

// --- Open known config locations (never arbitrary paths) ---
function resolveKnownConfigLocation(targetId) {
  const home = os.homedir();
  const appData =
    process.platform === 'win32'
      ? process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
      : process.platform === 'darwin'
        ? path.join(home, 'Library', 'Application Support')
        : path.join(home, '.config');

  const map = {
    'hostline-data': config.dataDir,
    'hostline-logs': logsDir,
    'hostline-config': agentJsonFile,
    'claude-desktop-config': path.join(appData, 'Claude', 'claude_desktop_config.json'),
    'codex-config': path.join(home, '.codex', 'config.toml'),
    'antigravity-config': path.join(home, '.antigravity', 'mcp.json'),
    'cursor-config': path.join(home, '.cursor', 'mcp.json'),
  };
  return map[targetId] || null;
}

// --- Real authenticated MCP loopback verification (never simulated!) ---
async function performRealMcpSelfTest(clientId, clientEntry) {
  const started = Date.now();
  const baseUrl = `http://${config.host}:${boundPort}`;
  const mcpUrl = `${baseUrl}/mcp`;
  let agentHealthy = false;

  try {
    const hRes = await fetch(`${baseUrl}/api/v1/health`);
    const hBody = await hRes.json();
    agentHealthy = hRes.ok && hBody?.data?.status === 'healthy';
  } catch {
    agentHealthy = false;
  }

  const token = selfTestTokens.get(clientId);
  if (!token) {
    return {
      clientId,
      checkedAt: new Date().toISOString(),
      agentHealthy,
      reachable: agentHealthy,
      authValid: false,
      handshakeOk: false,
      externalClientVerified: Boolean(clientEntry.record.externalClientVerified),
      lastExternalInitializeAt: clientEntry.record.lastExternalInitializeAt || null,
      protocolVersion: null,
      serverName: null,
      toolsDiscovered: [],
      resourcesDiscovered: [],
      latencyMs: Math.max(1, Date.now() - started),
      errorCode: 'AUTH_REQUIRED',
      errorMessage: 'No in-memory client token is held after restart. Rotate the token or test externally with the client credential.',
    };
  }

  const callMcp = async (id, method, params = {}, sessionId = null) => {
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Hostline-Self-Test': selfTestNonce,
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    const res = await fetch(mcpUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
    });
    const body = await res.json();
    return { res, body };
  };

  try {
    const init = await callMcp(1, 'initialize', {
      protocolVersion: PROTOCOL_VERSION,
      clientInfo: { name: 'hostline-self-test', version: AGENT_VERSION },
      capabilities: {},
    });

    if (init.res.status === 401) {
      return {
        clientId,
        checkedAt: new Date().toISOString(),
        agentHealthy,
        reachable: true,
        authValid: false,
        handshakeOk: false,
        externalClientVerified: Boolean(clientEntry.record.externalClientVerified),
        lastExternalInitializeAt: clientEntry.record.lastExternalInitializeAt || null,
        protocolVersion: null,
        serverName: null,
        toolsDiscovered: [],
        resourcesDiscovered: [],
        latencyMs: Math.max(1, Date.now() - started),
        errorCode: init.body?.error?.code || 'AUTH_REQUIRED',
        errorMessage: init.body?.error?.message || 'Authentication rejected by /mcp endpoint.',
      };
    }

    const sessionId = init.res.headers.get('mcp-session-id');
    const handshakeOk = init.res.ok && Boolean(init.body?.result?.protocolVersion);

    const toolsResp = await callMcp(2, 'tools/list', {}, sessionId);
    const resResp = await callMcp(3, 'resources/list', {}, sessionId);

    // Cleanly terminate self-test session so it does not linger as an active external session
    if (sessionId) {
      await fetch(mcpUrl, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Mcp-Session-Id': sessionId,
          'X-Hostline-Self-Test': selfTestNonce,
        },
      }).catch(() => {});
    }

    return {
      clientId,
      checkedAt: new Date().toISOString(),
      agentHealthy,
      reachable: true,
      authValid: true,
      handshakeOk,
      externalClientVerified: Boolean(clientEntry.record.externalClientVerified),
      lastExternalInitializeAt: clientEntry.record.lastExternalInitializeAt || null,
      protocolVersion: init.body?.result?.protocolVersion || null,
      serverName: init.body?.result?.serverInfo?.name || null,
      capabilities: init.body?.result?.capabilities || {},
      toolsDiscovered: Array.isArray(toolsResp.body?.result?.tools)
        ? toolsResp.body.result.tools.map((t) => t.name)
        : [],
      resourcesDiscovered: Array.isArray(resResp.body?.result?.resources)
        ? resResp.body.result.resources.map((r) => r.uri)
        : [],
      latencyMs: Math.max(1, Date.now() - started),
    };
  } catch (err) {
    return {
      clientId,
      checkedAt: new Date().toISOString(),
      agentHealthy,
      reachable: false,
      authValid: false,
      handshakeOk: false,
      externalClientVerified: Boolean(clientEntry.record.externalClientVerified),
      lastExternalInitializeAt: clientEntry.record.lastExternalInitializeAt || null,
      protocolVersion: null,
      serverName: null,
      toolsDiscovered: [],
      resourcesDiscovered: [],
      latencyMs: Math.max(1, Date.now() - started),
      errorCode: 'AGENT_OFFLINE',
      errorMessage: err?.message || 'Could not reach /mcp endpoint.',
    };
  }
}

// --- MCP Streamable HTTP handlers (2025-11-05) ---
async function handleMcpPost(req, res) {
  const requestId = String(req.headers['x-hostline-request-id'] || crypto.randomUUID());
  const isSelfTest = isTrustedSelfTestRequest(req);

  const auth = verifyClientAuth(req);
  if (!auth.ok) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="Hostline MCP"');
    appendAudit('warning', 'unauthenticated', 'mcp.auth_failed', auth.code, 'blocked', requestId);
    return sendError(res, auth.status, auth.code, auth.message, requestId);
  }
  const reqLen = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(reqLen) && reqLen > 0) recordTrafficBytes(reqLen, 0);

  // Validate MCP-Protocol-Version header when provided
  const protoHeader = req.headers['mcp-protocol-version'];
  if (protoHeader && !SUPPORTED_PROTOCOLS.includes(String(protoHeader))) {
    return sendJson(
      res,
      400,
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: `Unsupported MCP-Protocol-Version header: ${protoHeader}` } },
      requestId
    );
  }

  let parsed;
  try {
    parsed = await readJsonBody(req);
  } catch (err) {
    if (err?.code === 'PARSE_ERROR') {
      return sendJson(
        res,
        400,
        { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: malformed JSON body.' } },
        requestId
      );
    }
    return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
  }

  const body = parsed.value;
  if (parsed.empty || !body || typeof body !== 'object' || Array.isArray(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return sendJson(
      res,
      400,
      { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' } },
      requestId
    );
  }

  const clientEntry = auth.client;
  const client = clientEntry.record;
  const { id, method, params } = body;
  const isNotification = !Object.prototype.hasOwnProperty.call(body, 'id') || id === undefined;

  const incomingSessionId = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null;

  if (method !== 'initialize' && incomingSessionId) {
    const session = activeSessions.get(incomingSessionId);
    if (!session || session.clientId !== client.clientId) {
      return sendJson(
        res,
        404,
        { jsonrpc: '2.0', id: id ?? null, error: { code: -32001, message: 'SESSION_NOT_FOUND: Invalid or terminated Mcp-Session-Id.' } },
        requestId
      );
    }
    session.lastSeenAt = new Date().toISOString();
    res.setHeader('Mcp-Session-Id', incomingSessionId);
  }

  // Generic JSON-RPC notification handling (202 Accepted, empty body)
  if (isNotification) {
    if (method === 'notifications/initialized' && !isSelfTest) {
      client.status = 'connected';
      client.lastHeartbeatAt = new Date().toISOString();
      emitEvent('client.connected', client, { clientId: client.clientId, sessionId: incomingSessionId || client.sessionId });
    }
    res.statusCode = 202;
    res.end();
    return;
  }

  if (method === 'initialize') {
    const requestedProto = typeof params?.protocolVersion === 'string' ? params.protocolVersion : PROTOCOL_VERSION;
    const negotiatedProto = SUPPORTED_PROTOCOLS.includes(requestedProto) ? requestedProto : PROTOCOL_VERSION;
    const newSessionId = `sess-${crypto.randomBytes(12).toString('hex')}`;
    activeSessions.set(newSessionId, {
      clientId: client.clientId,
      createdAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
      protocolVersion: negotiatedProto,
      externalInitialized: !isSelfTest,
    });
    res.setHeader('Mcp-Session-Id', newSessionId);

    if (!isSelfTest) {
      client.sessionId = newSessionId;
      client.status = 'connected';
      client.lastHeartbeatAt = new Date().toISOString();
      client.externalClientVerified = true;
      client.lastExternalInitializeAt = new Date().toISOString();
      persistState();
      emitEvent('client.connected', client, { clientId: client.clientId, sessionId: newSessionId });
      appendAudit('info', client.displayName, 'mcp.initialize', negotiatedProto, 'allowed', requestId);
    }

    const identity = buildServerIdentity();
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiatedProto,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false, subscribe: false },
            prompts: { listChanged: false },
          },
          serverInfo: {
            name: identity.name,
            title: identity.title,
            version: identity.version,
            description: identity.description,
            websiteUrl: identity.websiteUrl,
            icons: identity.icons,
          },
          instructions:
            'Hostline enforces loopback-only access, TOCTOU-resistant allowlisted filesystem roots, explicit executable allowlisting, and explicit operator approval for writes, renames, deletes, and command execution.',
        },
      },
      requestId
    );
  }

  if (method === 'ping') {
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: {} }, requestId);
  }

  if (method === 'tools/list') {
    const visibleTools = TOOLS.filter((t) => t.enabled).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: {
        title: t.name,
        readOnlyHint: t.defaultPolicy === 'allow',
        destructiveHint: t.name === 'fs.delete_entry',
        requiresApproval: t.defaultPolicy === 'confirm',
        riskLevel: t.riskLevel,
      },
      _meta: {
        permittedForClient: client.allowedToolCategories.includes(t.category),
        category: t.category,
      },
    }));
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: { tools: visibleTools } }, requestId);
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments;
    if (typeof toolName !== 'string') {
      return sendJson(
        res,
        200,
        { jsonrpc: '2.0', id, error: { code: -32602, message: 'tools/call requires string params.name.' } },
        requestId
      );
    }
    const outcome = await executeToolCall(clientEntry, toolName, toolArgs);
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(outcome.payload, null, 2) }],
          isError: outcome.isError,
        },
      },
      requestId
    );
  }

  if (method === 'resources/list') {
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: { resources: RESOURCES } }, requestId);
  }

  if (method === 'resources/read') {
    const uri = params?.uri;
    const resource = typeof uri === 'string' ? readMcpResourceByUri(uri) : null;
    if (!resource) {
      return sendJson(res, 200, { jsonrpc: '2.0', id, error: { code: -32002, message: `Resource not found: ${uri}` } }, requestId);
    }
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: { contents: [resource] } }, requestId);
  }

  if (method === 'prompts/list') {
    return sendJson(res, 200, { jsonrpc: '2.0', id, result: { prompts: PROMPTS } }, requestId);
  }

  if (method === 'prompts/get') {
    const name = params?.name;
    if (name !== 'hostline_setup_walkthrough') {
      return sendJson(res, 200, { jsonrpc: '2.0', id, error: { code: -32602, message: `Prompt not found: ${name}` } }, requestId);
    }
    const targetClient = typeof params?.arguments?.client === 'string' ? params.arguments.client : client.displayName;
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id,
        result: {
          description: 'Interactive setup and permission verification walkthrough for Hostline.',
          messages: [{ role: 'user', content: { type: 'text', text: renderWalkthroughMarkdown(targetClient) } }],
        },
      },
      requestId
    );
  }

  return sendJson(res, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }, requestId);
}

function handleMcpGetSse(req, res, requestId) {
  const accept = String(req.headers.accept || '');
  if (!accept.includes('text/event-stream')) {
    res.setHeader('Allow', 'POST, GET, DELETE');
    return sendError(res, 406, 'INVALID_REQUEST', 'GET /mcp requires Accept: text/event-stream.', requestId);
  }
  const auth = verifyClientAuth(req);
  if (!auth.ok) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="Hostline MCP"');
    return sendError(res, auth.status, auth.code, auth.message, requestId);
  }

  const incomingSessionId = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null;
  if (incomingSessionId) {
    const session = activeSessions.get(incomingSessionId);
    if (!session || session.clientId !== auth.client.record.clientId) {
      return sendError(res, 404, 'SESSION_NOT_FOUND', 'Unknown or terminated Mcp-Session-Id.', requestId);
    }
  }

  const clientId = auth.client.record.clientId;
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  if (!mcpSseSubscribers.has(clientId)) mcpSseSubscribers.set(clientId, new Set());
  mcpSseSubscribers.get(clientId).add(res);

  const lastEventId = req.headers['last-event-id'];
  if (lastEventId && /^\d+$/.test(String(lastEventId))) {
    const since = Number(lastEventId);
    for (const evt of eventBuffer) {
      if (Number(evt.eventId) > since && (!evt.clientId || evt.clientId === clientId)) {
        res.write(`id: ${evt.eventId}\nevent: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`);
      }
    }
  } else {
    res.write(': hostline-mcp-stream-ready\n\n');
  }

  const heartbeat = setInterval(() => {
    try { res.write(': heartbeat\n\n'); } catch { clearInterval(heartbeat); mcpSseSubscribers.get(clientId)?.delete(res); }
  }, 15000);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    mcpSseSubscribers.get(clientId)?.delete(res);
  });
}

// --- HTTP Server ---
const server = http.createServer(async (req, res) => {
  const requestId = String(req.headers['x-hostline-request-id'] || crypto.randomUUID());

  if (!applyCorsAndSecurityHeaders(req, res)) {
    appendAudit('warning', 'browser', 'origin.rejected', String(req.headers.origin || ''), 'blocked', requestId);
    return sendError(res, 403, 'ORIGIN_REJECTED', 'Origin is not permitted by Hostline loopback policy.', requestId);
  }

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${config.host}:${boundPort}`);
  const pathname = parsedUrl.pathname;

  const hostHdr = String(req.headers.host || '');
  const isForwardedOrNonLoopbackHost =
    Boolean(req.headers['cf-connecting-ip']) ||
    Boolean(req.headers['x-forwarded-host']) ||
    (hostHdr.length > 0 && !/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(hostHdr));

  if (isForwardedOrNonLoopbackHost && pathname !== '/mcp') {
    appendAudit('warning', 'remote-tunnel', 'route.blocked', `${req.method} ${pathname}`, 'blocked', requestId);
    return sendError(
      res,
      403,
      'PERMISSION_DENIED',
      'Remote tunnel access is strictly confined to /mcp. Operator endpoints are loopback-only.',
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/health') {
    return sendOk(
      res,
      {
        status: 'healthy',
        version: AGENT_VERSION,
        protocolVersion: PROTOCOL_VERSION,
        uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
        activeRequests: concurrencyState.activeRequests,
        queuedRequests: concurrencyState.queuedRequests,
        tunnelEnabled: networkState.tunnelEnabled,
        tunnelStatus: networkState.tunnelStatus,
      },
      requestId
    );
  }

  // Loopback-only single-use pairing code exchange (keeps DPAPI vault sealed)
  if (req.method === 'POST' && pathname === '/api/v1/auth/pair') {
    if (isForwardedOrNonLoopbackHost) {
      return sendError(res, 403, 'PERMISSION_DENIED', 'Pairing is loopback-only.', requestId);
    }
    const nowMs = Date.now();
    if (nowMs - pairingRateState.windowStartMs > 60_000) {
      pairingRateState.failedAttempts = 0;
      pairingRateState.windowStartMs = nowMs;
    }
    if (pairingRateState.failedAttempts >= PAIRING_MAX_ATTEMPTS) {
      return sendError(res, 429, 'RATE_LIMITED', 'Too many invalid pairing attempts. Wait 60 seconds and generate a new pairing code.', requestId, true);
    }
    try {
      const parsed = await readJsonBody(req);
      const rawCode = normalizePairingCode(parsed.value?.code || '');
      if (!rawCode || rawCode.length !== 8) {
        pairingRateState.failedAttempts += 1;
        return sendError(res, 400, 'INVALID_REQUEST', 'Enter the 8-character pairing code from Hostline Controller.', requestId);
      }
      if (!fs.existsSync(pairingFile)) {
        pairingRateState.failedAttempts += 1;
        return sendError(res, 401, 'AUTH_REQUIRED', 'No active pairing code exists. Generate one in Hostline Controller (AI Connections or Maintenance).', requestId);
      }
      let stored;
      try {
        stored = JSON.parse(fs.readFileSync(pairingFile, 'utf8'));
      } catch {
        try { fs.unlinkSync(pairingFile); } catch { /* ignore */ }
        return sendError(res, 401, 'AUTH_REQUIRED', 'Pairing code file is invalid. Generate a new code.', requestId);
      }
      if (!stored?.codeHash || !Number.isFinite(stored?.expiresAtMs) || Date.now() > stored.expiresAtMs) {
        try { fs.unlinkSync(pairingFile); } catch { /* ignore */ }
        return sendError(res, 401, 'AUTH_EXPIRED', 'Pairing code expired. Generate a new code in Hostline Controller.', requestId);
      }
      if (!timingSafeMatch(rawCode, stored.codeHash)) {
        pairingRateState.failedAttempts += 1;
        const attempts = Number(stored.attempts || 0) + 1;
        if (attempts >= PAIRING_MAX_ATTEMPTS) {
          try { fs.unlinkSync(pairingFile); } catch { /* ignore */ }
        } else {
          try { writeAtomicPrivateFile(pairingFile, JSON.stringify({ ...stored, attempts }, null, 2)); } catch { /* ignore */ }
        }
        appendAudit('warning', 'browser', 'operator.pair_failed', 'Invalid pairing code', 'blocked', requestId);
        return sendError(res, 401, 'AUTH_REQUIRED', 'Invalid pairing code.', requestId);
      }
      // Single-use consumption
      try { fs.unlinkSync(pairingFile); } catch { /* ignore */ }
      pairingRateState.failedAttempts = 0;
      appendAudit('info', 'browser', 'operator.paired', 'One-time pairing code consumed', 'allowed', requestId);
      return sendOk(
        res,
        {
          operatorToken,
          csrfToken,
          baseUrl: `http://${config.host}:${boundPort}`,
          pairedAt: new Date().toISOString(),
        },
        requestId
      );
    } catch (err) {
      return sendError(res, err?.status || 400, err?.code || 'INVALID_REQUEST', err?.message || 'Pairing failed.', requestId);
    }
  }

  if (pathname === '/mcp') {
    if (req.method === 'POST') return handleMcpPost(req, res);
    if (req.method === 'GET') return handleMcpGetSse(req, res, requestId);
    if (req.method === 'DELETE') {
      const auth = verifyClientAuth(req);
      if (!auth.ok) return sendError(res, auth.status, auth.code, auth.message, requestId);
      const isSelfTest = isTrustedSelfTestRequest(req);
      const incomingSessionId = req.headers['mcp-session-id'] ? String(req.headers['mcp-session-id']) : null;
      if (incomingSessionId) {
        const session = activeSessions.get(incomingSessionId);
        if (!session || session.clientId !== auth.client.record.clientId) {
          return sendError(res, 404, 'SESSION_NOT_FOUND', 'Unknown or already terminated Mcp-Session-Id.', requestId);
        }
        activeSessions.delete(incomingSessionId);
      } else {
        for (const [sid, s] of activeSessions.entries()) {
          if (s.clientId === auth.client.record.clientId) activeSessions.delete(sid);
        }
      }
      if (!isSelfTest) {
        auth.client.record.status = 'disconnected';
        emitEvent('client.disconnected', auth.client.record, { clientId: auth.client.record.clientId });
      }
      return sendOk(res, { disconnected: true, sessionId: incomingSessionId }, requestId);
    }
    res.setHeader('Allow', 'POST, GET, DELETE');
    return sendError(res, 405, 'INVALID_REQUEST', 'Method not allowed on /mcp.', requestId);
  }

  // Loopback-only static hosting for the local Hostline dashboard (dist/)
  if (!isForwardedOrNonLoopbackHost && tryServeLoopbackStatic(req, res, pathname)) {
    return;
  }

  // Operator auth (and CSRF for state changes)
  const isMutation = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
  const auth = verifyOperatorAuth(req, isMutation);
  if (!auth.ok) {
    return sendError(res, auth.status, auth.code, auth.message, requestId);
  }

  // Dashboard SSE stream
  if (req.method === 'GET' && pathname === '/api/v1/events') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    sseSubscribers.add(res);

    const lastEventId = req.headers['last-event-id'];
    if (lastEventId && /^\d+$/.test(String(lastEventId))) {
      const since = Number(lastEventId);
      for (const evt of eventBuffer) {
        if (Number(evt.eventId) > since) {
          res.write(`id: ${evt.eventId}\nevent: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`);
        }
      }
    } else {
      const welcome = {
        eventId: String(eventSequence),
        type: 'health.tick',
        timestamp: new Date().toISOString(),
        payload: { status: 'healthy', version: AGENT_VERSION, connectedSubscribers: sseSubscribers.size },
      };
      res.write(`id: ${welcome.eventId}\nevent: ${welcome.type}\ndata: ${JSON.stringify(welcome)}\n\n`);
    }

    const heartbeat = setInterval(() => {
      try { res.write(': heartbeat\n\n'); } catch { clearInterval(heartbeat); sseSubscribers.delete(res); }
    }, 15000);
    heartbeat.unref?.();

    req.on('close', () => {
      clearInterval(heartbeat);
      sseSubscribers.delete(res);
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/v1/system') {
    const inv = inventoryEngine.getStatus();
    const detectedRuntimes = Array.isArray(inv?.tools)
      ? inv.tools
          .filter((t) => t.category === 'runtime')
          .slice(0, 12)
          .map((t) => ({
            id: String(t.id || t.displayName || 'runtime'),
            name: String(t.displayName || t.id || 'Runtime'),
            version: typeof t.version === 'string' ? t.version : null,
            executablePath: typeof t.executablePath === 'string' ? t.executablePath : null,
            available: Boolean(t.available),
            optional: !t.recommended,
          }))
      : [];
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const kernelVersion =
      typeof os.version === 'function' && os.version()
        ? os.version()
        : os.release();
    return sendOk(
      res,
      {
        hostname: os.hostname(),
        osName: process.platform === 'win32' ? 'Windows' : os.type(),
        osBuild: os.release(),
        kernelVersion,
        architecture: process.arch === 'arm64' ? 'arm64' : 'x64',
        uptimeSeconds: Math.floor(os.uptime()),
        cpuModel: os.cpus()[0]?.model || 'Unknown CPU',
        cpuCoresPhysical: null,
        cpuCoresLogical: os.cpus().length,
        cpuUsagePercent: measureCpuUsagePercent(),
        memoryTotalBytes: totalMem,
        memoryUsedBytes: Math.max(0, totalMem - freeMem),
        windowsUser: os.userInfo().username || process.env.USERNAME || process.env.USER || 'Unknown',
        elevationState: currentProcessElevated ? 'elevated' : 'standard',
        agentVersion: AGENT_VERSION,
        detectedRuntimes,
        activeRequests: concurrencyState.activeRequests,
        queuedRequests: concurrencyState.queuedRequests,
        maxConcurrentRequests: concurrencyState.maxConcurrentRequests,
        maxQueuedRequests: concurrencyState.maxQueuedRequests,
        sleepTimeoutMinutes: cachedSleepTimeoutMinutes,
        collectedAt: new Date().toISOString(),
      },
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/installation') {
    let installMeta = {};
    const installMetaPath = path.join(config.dataDir, 'install-state.json');
    if (fs.existsSync(installMetaPath)) {
      try { installMeta = JSON.parse(fs.readFileSync(installMetaPath, 'utf8')) || {}; } catch { installMeta = {}; }
    }
    const candidateSourceDir = path.resolve(__dirname, '..');
    const controllerCandidate = path.join(config.dataDir, 'hostline-controller.bat');
    return sendOk(
      res,
      {
        version: AGENT_VERSION,
        installRoot: config.dataDir,
        sourceDir: installMeta.sourceDir || (fs.existsSync(path.join(candidateSourceDir, 'package.json')) ? candidateSourceDir : null),
        configDir,
        configFile: agentJsonFile,
        vaultFile: dpapiVaultFile,
        logsDir,
        controllerPath: installMeta.controllerPath || (fs.existsSync(controllerCandidate) ? controllerCandidate : null),
        shortcutPath: installMeta.shortcutPath || null,
        port: boundPort,
      },
      requestId
    );
  }

  if (req.method === 'GET' && (pathname === '/api/v1/inventory' || pathname === '/api/v1/inventory/status')) {
    return sendOk(res, inventoryEngine.getStatus(), requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/inventory/scan') {
    try {
      const parsed = await readJsonBody(req);
      const elevated = Boolean(parsed.value?.elevated);
      const wait = Boolean(parsed.value?.wait);
      const customRoots = Array.isArray(parsed.value?.extraRoots)
        ? parsed.value.extraRoots.filter((r) => typeof r === 'string' && r.trim()).slice(0, 12)
        : [];
      const handle = inventoryEngine.startScanAsync({ elevated, customRoots, trigger: 'scan' });
      if (wait) {
        const finalState = await handle.done;
        return sendOk(res, finalState, requestId, 200);
      }
      handle.done.catch(() => {});
      return sendOk(res, handle.getState(), requestId, 202);
    } catch (err) {
      if (err?.code === 'SCAN_ALREADY_RUNNING') {
        return sendError(res, 409, 'SCAN_ALREADY_RUNNING', err.message, requestId);
      }
      return sendError(res, err?.status || 500, err?.code || 'INTERNAL_ERROR', err?.message || 'Failed to start inventory scan.', requestId);
    }
  }

  if (req.method === 'POST' && pathname === '/api/v1/inventory/cancel') {
    const outcome = inventoryEngine.cancelScan();
    if (!outcome.cancelled) {
      return sendError(res, 409, 'SCAN_NOT_RUNNING', 'No system tool scan is currently running.', requestId);
    }
    return sendOk(res, outcome.state, requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/inventory/sync') {
    try {
      const finalState = await inventoryEngine.runScan({ trigger: 'sync' });
      return sendOk(res, finalState, requestId);
    } catch (err) {
      if (err?.code === 'SCAN_ALREADY_RUNNING') {
        return sendError(res, 409, 'SCAN_ALREADY_RUNNING', err.message, requestId);
      }
      return sendError(res, err?.status || 500, err?.code || 'INTERNAL_ERROR', err?.message || 'Inventory sync failed.', requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/storage/volumes') {
    const inv = inventoryEngine.getStatus();
    if (Array.isArray(inv.drivesInspected) && inv.drivesInspected.length > 0) {
      return sendOk(
        res,
        inv.drivesInspected.map((d) => {
          const validFs = ['NTFS', 'ReFS', 'exFAT', 'FAT32'].includes(d.filesystem) ? d.filesystem : 'Unknown';
          const validBus = ['NVMe', 'SATA', 'USB', 'Network', 'Virtual', 'Fixed'].includes(d.driveType) ? d.driveType : 'Unknown';
          return {
            driveLetter: d.name,
            label: d.label || d.driveType || 'Local Volume',
            filesystem: validFs,
            busType: validBus,
            totalBytes: Number(d.totalBytes || 0),
            usedBytes: Math.max(0, Number(d.totalBytes || 0) - Number(d.freeBytes || 0)),
            freeBytes: Number(d.freeBytes || 0),
            healthStatus: d.accessible ? 'Unknown' : 'Warning',
            bitLockerEnabled: null,
            readSpeedMBps: null,
            writeSpeedMBps: null,
            allowlistedRootCount: canonicalRoots.filter((r) =>
              r.path.toLowerCase().startsWith(String(d.name || '').toLowerCase())
            ).length,
          };
        }),
        requestId
      );
    }
    return sendOk(
      res,
      canonicalRoots.map((r) => ({
        driveLetter: path.parse(r.path).root || r.path,
        label: r.label,
        filesystem: 'Unknown',
        busType: 'Unknown',
        totalBytes: 0,
        usedBytes: 0,
        freeBytes: 0,
        healthStatus: 'Unknown',
        bitLockerEnabled: null,
        readSpeedMBps: null,
        writeSpeedMBps: null,
        allowlistedRootCount: 1,
      })),
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/fs/list') {
    try {
      const requested = parsedUrl.searchParams.get('path') || '';
      const includeHidden = parsedUrl.searchParams.get('includeHidden') === 'true';
      const cursor = parsedUrl.searchParams.get('cursor') || '0';
      const limit = Number(parsedUrl.searchParams.get('limit') || 500);
      const { resolved, root } = resolveAllowedPath(requested, canonicalRoots.map((r) => r.id), { rejectSymlinks: true });
      const listed = await listDirectoryAsync(resolved, { includeHidden, cursor, limit });
      return sendOk(
        res,
        {
          rootId: root.id,
          currentPath: resolved,
          path: resolved,
          parentPath: isInsideRoot(path.dirname(resolved), root.path) && path.dirname(resolved) !== resolved ? path.dirname(resolved) : null,
          entries: listed.entries,
          nextCursor: listed.nextCursor,
          totalCount: listed.totalCount,
        },
        requestId
      );
    } catch (err) {
      return sendError(res, err.code === 'PATH_OUTSIDE_ALLOWLIST' || err.code === 'SYMLINK_FORBIDDEN' ? 403 : 400, err.code || 'INTERNAL_ERROR', err.message, requestId);
    }
  }

  // --- Allowlisted Folder Roots CRUD ---
  if (req.method === 'GET' && pathname === '/api/v1/roots') {
    return sendOk(
      res,
      canonicalRoots.map((r) => ({
        id: r.id,
        path: r.path,
        label: r.label,
        access: r.access,
        allowDelete: r.allowDelete,
        clientIds: r.clientIds,
        addedAt: r.addedAt,
      })),
      requestId
    );
  }

  if (req.method === 'POST' && pathname === '/api/v1/roots') {
    try {
      const parsed = await readJsonBody(req);
      const rawPath = String(parsed.value?.path || '').trim();
      if (!rawPath) return sendError(res, 400, 'INVALID_REQUEST', 'Folder path is required.', requestId);
      assertSafeRawPathInput(rawPath);
      const resolvedInput = path.resolve(rawPath);
      // Reject OS critical system directories from accidental blanket allowlisting
      const lower = resolvedInput.toLowerCase().replace(/\\+$/, '');
      const systemWinDir = (process.env.WINDIR || 'C:\\Windows').toLowerCase();
      if (lower === 'c:' || lower === systemWinDir || lower.startsWith(`${systemWinDir}\\`)) {
        return sendError(res, 403, 'PERMISSION_DENIED', 'Refusing to allowlist core Windows OS directories.', requestId);
      }
      if (!fs.existsSync(resolvedInput)) {
        fs.mkdirSync(resolvedInput, { recursive: true });
      }
      const realPath = fs.realpathSync(resolvedInput);
      const cmpKey = process.platform === 'win32' ? realPath.toLowerCase() : realPath;
      const existing = canonicalRoots.find((r) => (process.platform === 'win32' ? r.path.toLowerCase() : r.path) === cmpKey);
      if (existing) {
        return sendError(res, 409, 'CONFLICT', `Folder "${realPath}" is already allowlisted as ${existing.label}.`, requestId);
      }
      const requestedClientIds = Array.isArray(parsed.value?.clientIds)
        ? Array.from(new Set(parsed.value.clientIds.filter((c) => typeof c === 'string' && clients.has(c))))
        : Array.from(clients.keys());
      const newRoot = {
        id: `root-${crypto.randomBytes(4).toString('hex')}`,
        label: String(parsed.value?.label || path.basename(realPath) || realPath).slice(0, 80),
        path: realPath,
        access: parsed.value?.access === 'read-write' ? 'read-write' : 'read-only',
        allowDelete: parsed.value?.access === 'read-write' ? Boolean(parsed.value?.allowDelete) : false,
        clientIds: requestedClientIds,
        addedAt: new Date().toISOString(),
      };
      canonicalRoots.push(newRoot);
      policy.allowedRoots = canonicalRoots.map((r) => r.path);
      syncClientAllowedRoots();
      persistAgentConfig();
      persistState();
      appendAudit('info', 'operator', 'roots.added', `${newRoot.path} (${newRoot.access}; clients: ${newRoot.clientIds.length})`, 'allowed', requestId);
      emitEvent('roots.updated', canonicalRoots);
      return sendOk(res, newRoot, requestId, 201);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  const rootItemMatch = pathname.match(/^\/api\/v1\/roots\/([^/]+)$/);
  if (rootItemMatch && req.method === 'PATCH') {
    try {
      const rootId = decodeURIComponent(rootItemMatch[1]);
      const target = canonicalRoots.find((r) => r.id === rootId);
      if (!target) return sendError(res, 404, 'NOT_FOUND', `Root "${rootId}" not found.`, requestId);
      const parsed = await readJsonBody(req);
      const body = parsed.value || {};
      if (typeof body.label === 'string' && body.label.trim()) target.label = body.label.trim().slice(0, 80);
      if (body.access === 'read-only' || body.access === 'read-write') {
        target.access = body.access;
        if (target.access === 'read-only') target.allowDelete = false;
      }
      if (typeof body.allowDelete === 'boolean') {
        target.allowDelete = target.access === 'read-write' ? body.allowDelete : false;
      }
      if (Array.isArray(body.clientIds)) {
        target.clientIds = Array.from(new Set(body.clientIds.filter((c) => typeof c === 'string' && clients.has(c))));
        syncClientAllowedRoots();
        persistState();
      }
      persistAgentConfig();
      appendAudit('warning', 'operator', 'roots.updated', `${target.path} (${target.access}; clients: ${target.clientIds.length})`, 'allowed', requestId);
      emitEvent('roots.updated', canonicalRoots);
      return sendOk(res, target, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (rootItemMatch && req.method === 'DELETE') {
    const rootId = decodeURIComponent(rootItemMatch[1]);
    const idx = canonicalRoots.findIndex((r) => r.id === rootId);
    if (idx < 0) return sendError(res, 404, 'NOT_FOUND', `Root "${rootId}" not found.`, requestId);
    if (canonicalRoots.length <= 1) {
      return sendError(res, 409, 'CONFLICT', 'At least one allowlisted root must remain active.', requestId);
    }
    const [removed] = canonicalRoots.splice(idx, 1);
    policy.allowedRoots = canonicalRoots.map((r) => r.path);
    syncClientAllowedRoots();
    persistAgentConfig();
    persistState();
    appendAudit('warning', 'operator', 'roots.removed', removed.path, 'allowed', requestId);
    emitEvent('roots.updated', canonicalRoots);
    return sendOk(res, { removed: true, rootId }, requestId);
  }

  // --- Managed Hostline Child Processes ---
  if (req.method === 'GET' && pathname === '/api/v1/processes') {
    const list = Array.from(managedProcesses.values()).map(({ killTree: _ignored, ...rest }) => rest);
    if (networkState.childProcess && networkState.childProcess.pid) {
      list.unshift({
        pid: networkState.childProcess.pid,
        ppid: process.pid,
        name: 'cloudflared',
        executablePath: resolveCloudflaredPath() || 'cloudflared',
        user: process.env.USERNAME || process.env.USER || 'hostline',
        cpuPercent: 0,
        memoryBytes: 0,
        threads: 1,
        status: 'running',
        managedByHostline: true,
        ownerClientId: null,
        startedAt: networkState.tunnelStartedAt || startedAtIso,
        commandLine: `cloudflared tunnel --url http://${config.host}:${boundPort}`,
      });
    }
    return sendOk(res, list, requestId);
  }

  const procTermMatch = pathname.match(/^\/api\/v1\/processes\/(\d+)\/terminate$/);
  if (procTermMatch && req.method === 'POST') {
    const pid = Number(procTermMatch[1]);
    if (networkState.childProcess && networkState.childProcess.pid === pid) {
      await stopTunnelInternal('operator-terminated');
      appendAudit('warning', 'operator', 'process.terminated', `PID ${pid} (cloudflared tunnel)`, 'allowed', requestId);
      emitEvent('process.terminated', { pid });
      return sendOk(res, { pid, terminated: true }, requestId);
    }
    const managed = managedProcesses.get(pid);
    if (!managed) {
      return sendError(res, 404, 'PROCESS_NOT_FOUND', `PID ${pid} is not a running Hostline-managed child process.`, requestId);
    }
    managed.killTree?.();
    managedProcesses.delete(pid);
    appendAudit('warning', 'operator', 'process.terminated', `PID ${pid} (${managed.name})`, 'allowed', requestId);
    emitEvent('process.terminated', { pid });
    return sendOk(res, { pid, terminated: true }, requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/fs/open-location') {
    try {
      const parsed = await readJsonBody(req);
      const targetId = parsed.value?.targetId;
      const resolvedPath = resolveKnownConfigLocation(targetId);
      if (!resolvedPath) return sendError(res, 400, 'INVALID_REQUEST', 'Unknown configuration location identifier.', requestId);
      const folderToOpen = fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isDirectory() ? resolvedPath : path.dirname(resolvedPath);
      if (!fs.existsSync(folderToOpen)) {
        return sendOk(res, { supported: true, targetId, resolvedPath, opened: false, message: `Directory does not exist yet: ${folderToOpen}` }, requestId);
      }
      const opener = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
      const child = spawn(opener, [folderToOpen], { detached: true, stdio: 'ignore', shell: false });
      child.on('error', () => {});
      child.unref();
      appendAudit('info', 'operator', 'fs.open_location', folderToOpen, 'allowed', requestId);
      return sendOk(res, { supported: true, targetId, resolvedPath, opened: true, message: `Requested OS file manager for ${folderToOpen}` }, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'POST' && pathname === '/api/v1/fs/pick-folder') {
    try {
      if (process.platform === 'win32') {
        const psScript = [
          'Add-Type -AssemblyName System.Windows.Forms;',
          '$owner = New-Object System.Windows.Forms.Form;',
          '$owner.TopMost = $true;',
          '$owner.StartPosition = "Manual";',
          '$owner.Location = New-Object System.Drawing.Point(-32000, -32000);',
          '$owner.Show();',
          '$dlg = New-Object System.Windows.Forms.FolderBrowserDialog;',
          '$dlg.Description = "Select a folder or drive to share with Hostline";',
          '$dlg.ShowNewFolderButton = $true;',
          '$res = $dlg.ShowDialog($owner);',
          '$owner.Dispose();',
          'if ($res -eq [System.Windows.Forms.DialogResult]::OK -and $dlg.SelectedPath) { [Console]::Out.Write($dlg.SelectedPath) }',
        ].join(' ');
        const picked = await new Promise((resolve, reject) => {
          const child = spawn(
            'powershell.exe',
            ['-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-Command', psScript],
            { stdio: ['ignore', 'pipe', 'pipe'], shell: false, windowsHide: true }
          );
          let out = '';
          let errOut = '';
          const timer = setTimeout(() => {
            try { child.kill(); } catch {}
            reject(Object.assign(new Error('Folder picker timed out.'), { status: 504, code: 'TIMEOUT' }));
          }, 90000);
          child.stdout.on('data', (chunk) => { out += chunk.toString('utf8'); });
          child.stderr.on('data', (chunk) => { errOut += chunk.toString('utf8'); });
          child.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
          child.on('close', (code) => {
            clearTimeout(timer);
            if (code !== 0 && !out.trim()) {
              reject(Object.assign(new Error(errOut.trim() || `Folder picker exited with code ${code}`), { status: 500, code: 'DIALOG_FAILED' }));
              return;
            }
            resolve(out.trim());
          });
        });
        if (!picked) {
          return sendOk(res, { supported: true, cancelled: true, path: null }, requestId);
        }
        const normalized = /^[a-zA-Z]:$/.test(picked) ? `${picked}\\` : picked;
        assertSafeRawPathInput(normalized);
        appendAudit('info', 'operator', 'fs.pick_folder', normalized, 'allowed', requestId);
        return sendOk(res, { supported: true, cancelled: false, path: normalized }, requestId);
      }

      if (process.platform === 'darwin') {
        const picked = await new Promise((resolve, reject) => {
          const child = spawn(
            'osascript',
            ['-e', 'POSIX path of (choose folder with prompt "Select a folder to share with Hostline")'],
            { stdio: ['ignore', 'pipe', 'pipe'], shell: false }
          );
          let out = '';
          child.stdout.on('data', (chunk) => { out += chunk.toString('utf8'); });
          child.on('error', (err) => reject(err));
          child.on('close', (code) => {
            if (code !== 0) return resolve('');
            resolve(out.trim());
          });
        });
        if (!picked) {
          return sendOk(res, { supported: true, cancelled: true, path: null }, requestId);
        }
        return sendOk(res, { supported: true, cancelled: false, path: picked }, requestId);
      }

      return sendOk(
        res,
        {
          supported: false,
          cancelled: true,
          path: null,
          message: 'Native folder picker is supported on Windows and macOS desktop agents.',
        },
        requestId
      );
    } catch (err) {
      return sendError(res, err.status || 500, err.code || 'DIALOG_FAILED', err.message, requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/identity') return sendOk(res, buildServerIdentity(), requestId);
  if (req.method === 'GET' && pathname === '/api/v1/mcp/tools') return sendOk(res, TOOLS.map(({ inputSchema, ...rest }) => rest), requestId);
  if (req.method === 'GET' && pathname === '/api/v1/mcp/resources') return sendOk(res, RESOURCES, requestId);

  if (req.method === 'GET' && pathname === '/api/v1/mcp/resources/read') {
    const uri = parsedUrl.searchParams.get('uri') || '';
    const resource = readMcpResourceByUri(uri);
    if (!resource) return sendError(res, 404, 'NOT_FOUND', `Unknown MCP resource URI: ${uri}`, requestId);
    return sendOk(res, resource, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/clients') {
    return sendOk(res, Array.from(clients.values()).map((c) => c.record), requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/mcp/clients') {
    try {
      const parsed = await readJsonBody(req);
      const body = parsed.value;
      const displayName = String(body?.displayName || '').trim();
      if (!displayName) return sendError(res, 400, 'INVALID_REQUEST', 'displayName is required.', requestId);
      const slug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
      const clientId = `${slug}-${crypto.randomBytes(3).toString('hex')}`;
      const allowedCategories = Array.isArray(body?.allowedToolCategories)
        ? body.allowedToolCategories.filter((c) => ['system', 'filesystem', 'terminal', 'process', 'search'].includes(c))
        : ['system', 'filesystem'];
      const created = createClientEntry({
        clientId,
        displayName,
        vendor: ['openai', 'anthropic', 'google', 'codex', 'custom'].includes(body?.vendor) ? body.vendor : 'custom',
        iconSlug: String(body?.iconSlug || 'mcp'),
        allowedToolCategories: allowedCategories.length ? allowedCategories : ['system'],
      });
      const requestedRootIds = Array.isArray(body?.allowedRootIds)
        ? body.allowedRootIds.filter((id) => typeof id === 'string')
        : [];
      for (const root of canonicalRoots) {
        if (requestedRootIds.includes(root.id) && !root.clientIds.includes(clientId)) {
          root.clientIds.push(clientId);
        }
      }
      clients.set(clientId, created);
      syncClientAllowedRoots();
      persistAgentConfig();
      persistState();
      appendAudit('info', 'operator', 'client.created', displayName, 'allowed', requestId);
      emitEvent('client.connected', created.record, { clientId });
      return sendOk(res, { client: created.record, issuedToken: selfTestTokens.get(clientId) }, requestId, 201);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  const clientStatusMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && clientStatusMatch) {
    const clientId = decodeURIComponent(clientStatusMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const parsed = await readJsonBody(req);
    const nextStatus = parsed.value?.status;
    if (!['connected', 'idle', 'paused', 'revoked', 'disconnected'].includes(nextStatus)) {
      return sendError(res, 400, 'INVALID_REQUEST', 'Invalid client status.', requestId);
    }
    entry.record.status = nextStatus;
    if (nextStatus === 'revoked') {
      for (const [sid, s] of activeSessions.entries()) {
        if (s.clientId === clientId) activeSessions.delete(sid);
      }
      entry.record.externalClientVerified = false;
    }
    persistState();
    appendAudit(nextStatus === 'revoked' ? 'warning' : 'info', 'operator', `client.status:${nextStatus}`, entry.record.displayName, 'allowed', requestId);
    emitEvent(nextStatus === 'disconnected' || nextStatus === 'revoked' ? 'client.disconnected' : 'client.connected', entry.record, { clientId });
    return sendOk(res, entry.record, requestId);
  }

  const clientExpiryMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/expiry$/);
  if (req.method === 'PATCH' && clientExpiryMatch) {
    const clientId = decodeURIComponent(clientExpiryMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const parsed = await readJsonBody(req);
    const iso = parsed.value?.tokenExpiresAt;
    if (typeof iso !== 'string' || !Number.isFinite(Date.parse(iso))) {
      return sendError(res, 400, 'INVALID_REQUEST', 'tokenExpiresAt must be a valid ISO timestamp.', requestId);
    }
    entry.record.tokenExpiresAt = new Date(Date.parse(iso)).toISOString();
    persistState();
    appendAudit('warning', 'operator', 'client.expiry_updated', entry.record.displayName, 'allowed', requestId);
    return sendOk(res, entry.record, requestId);
  }

  const clientRotateMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/rotate-token$/);
  if (req.method === 'POST' && clientRotateMatch) {
    const clientId = decodeURIComponent(clientRotateMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    // Permanently revoke previous hash so rotated token cannot be reused even after restart
    if (entry.tokenHash) {
      entry.previousTokenHashes = [...entry.previousTokenHashes, entry.tokenHash].slice(-20);
    }
    const newToken = randomToken(32);
    entry.tokenHash = sha256Hex(newToken);
    entry.record.tokenFingerprint = makeFingerprint(newToken);
    entry.record.tokenExpiresAt = new Date(Date.now() + config.tokenTtlDays * 24 * 3600 * 1000).toISOString();
    entry.record.externalClientVerified = false;
    if (entry.record.status === 'revoked') entry.record.status = 'idle';
    selfTestTokens.set(clientId, newToken);
    for (const [sid, s] of activeSessions.entries()) {
      if (s.clientId === clientId) activeSessions.delete(sid);
    }
    persistState();
    appendAudit('warning', 'operator', 'client.token_rotated', entry.record.displayName, 'allowed', requestId);
    return sendOk(res, { client: entry.record, issuedToken: newToken }, requestId);
  }

  const clientTestMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/test$/);
  if (req.method === 'POST' && clientTestMatch) {
    const clientId = decodeURIComponent(clientTestMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const result = await performRealMcpSelfTest(clientId, entry);
    emitEvent('mcp.client.tested', result, { clientId });
    appendAudit(result.handshakeOk ? 'info' : 'warning', 'operator', 'mcp.client_test', entry.record.displayName, result.handshakeOk ? 'allowed' : 'blocked', requestId);
    return sendOk(res, result, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/activity') {
    const limit = Math.max(1, Math.min(250, Number(parsedUrl.searchParams.get('limit') || 100)));
    return sendOk(res, toolCalls.slice(0, limit), requestId);
  }

  const cancelMatch = pathname.match(/^\/api\/v1\/mcp\/activity\/([^/]+)\/cancel$/);
  if (req.method === 'POST' && cancelMatch) {
    const targetRequestId = decodeURIComponent(cancelMatch[1]);
    const active = activeExecutions.get(targetRequestId);
    if (!active) return sendError(res, 404, 'NOT_FOUND', `No active execution found for ${targetRequestId}.`, requestId);
    active.abortController.abort();
    active.killTree?.();
    for (const [aid, reqObj] of approvals.entries()) {
      if (reqObj.requestId === targetRequestId && reqObj.status === 'pending') {
        const pending = pendingApprovals.get(aid);
        if (pending) {
          reqObj.status = 'cancelled';
          reqObj.decidedAt = new Date().toISOString();
          reqObj.decisionNote = 'Cancelled by operator.';
          emitEvent('approval.resolved', reqObj, { clientId: reqObj.clientId });
          pending.settle({ approved: false, code: 'CANCELLED', approval: reqObj });
        }
      }
    }
    active.record.status = 'cancelled';
    emitEvent('mcp.tool_call.cancelled', active.record, { clientId: active.record.clientId });
    appendAudit('warning', 'operator', 'tool.cancelled', targetRequestId, 'blocked', requestId);
    return sendOk(res, active.record, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/approvals') {
    return sendOk(res, Array.from(approvals.values()).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)), requestId);
  }

  const decisionMatch = pathname.match(/^\/api\/v1\/approvals\/([^/]+)\/decision$/);
  if (req.method === 'POST' && decisionMatch) {
    const approvalId = decodeURIComponent(decisionMatch[1]);
    const reqObj = approvals.get(approvalId);
    const pending = pendingApprovals.get(approvalId);
    if (!reqObj) return sendError(res, 404, 'NOT_FOUND', `Approval "${approvalId}" not found.`, requestId);
    if (!pending || reqObj.status !== 'pending') {
      return sendError(res, 409, 'CONFLICT', `Approval "${approvalId}" is already ${reqObj.status}.`, requestId);
    }
    try {
      const parsed = await readJsonBody(req);
      const decision = parsed.value?.decision;
      if (decision !== 'approve' && decision !== 'deny') {
        return sendError(res, 400, 'INVALID_REQUEST', 'decision must be "approve" or "deny".', requestId);
      }
      const note = typeof parsed.value?.note === 'string' ? redactSecrets(parsed.value.note.slice(0, 300)) : undefined;
      reqObj.status = decision === 'approve' ? 'approved' : 'denied';
      reqObj.decidedAt = new Date().toISOString();
      reqObj.decidedBy = 'operator';
      if (note) reqObj.decisionNote = note;
      emitEvent('approval.resolved', reqObj, { clientId: reqObj.clientId });
      appendAudit(
        decision === 'approve' ? 'warning' : 'info',
        'operator',
        `approval.${reqObj.status}`,
        `${reqObj.clientName} -> ${reqObj.toolName}`,
        decision === 'approve' ? 'confirmed' : 'blocked',
        reqObj.requestId
      );
      pending.settle({ approved: decision === 'approve', code: decision === 'approve' ? 'OK' : 'APPROVAL_DENIED', approval: reqObj });
      return sendOk(res, reqObj, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/security/policy') {
    return sendOk(res, { ...policy, port: boundPort }, requestId);
  }

  if (req.method === 'PATCH' && pathname === '/api/v1/security/policy') {
    try {
      const parsed = await readJsonBody(req);
      const body = parsed.value || {};
      if (typeof body.confirmOnWrite === 'boolean') policy.confirmOnWrite = body.confirmOnWrite;
      if (typeof body.confirmOnDelete === 'boolean') policy.confirmOnDelete = body.confirmOnDelete;
      if (typeof body.confirmOnExec === 'boolean') policy.confirmOnExec = body.confirmOnExec;
      if (typeof body.confirmOnProcessTerminate === 'boolean') policy.confirmOnProcessTerminate = body.confirmOnProcessTerminate;
      if (typeof body.confirmOnOutsideCwd === 'boolean') policy.confirmOnOutsideCwd = body.confirmOnOutsideCwd;
      if (typeof body.allowScriptHosts === 'boolean') policy.allowScriptHosts = body.allowScriptHosts;
      if (typeof body.defaultCommandTimeoutMs === 'number' && Number.isFinite(body.defaultCommandTimeoutMs)) {
        policy.defaultCommandTimeoutMs = Math.max(200, Math.min(120000, Math.floor(body.defaultCommandTimeoutMs)));
      }
      if (typeof body.maxOutputBytes === 'number' && Number.isFinite(body.maxOutputBytes)) {
        policy.maxOutputBytes = Math.max(256, Math.min(1024 * 1024, Math.floor(body.maxOutputBytes)));
      }
      if (Array.isArray(body.allowedExecutables)) {
        const nextResolved = [];
        for (const candidate of body.allowedExecutables) {
          if (typeof candidate !== 'string' || !candidate.trim()) continue;
          const base = path.basename(candidate.trim()).toLowerCase();
          if (!policy.allowScriptHosts && SHELL_AND_SCRIPT_HOSTS.has(base)) {
            return sendError(res, 403, 'COMMAND_POLICY_BLOCKED', `Refusing to add blocked shell/script host "${base}" to allowlist.`, requestId);
          }
          const abs = resolveExecutableAbsolute(candidate.trim());
          if (!abs) {
            return sendError(res, 400, 'INVALID_REQUEST', `Executable "${candidate}" could not be resolved on disk.`, requestId);
          }
          const absBase = path.basename(abs).toLowerCase();
          if (!policy.allowScriptHosts && SHELL_AND_SCRIPT_HOSTS.has(absBase)) {
            return sendError(res, 403, 'COMMAND_POLICY_BLOCKED', `Resolved target "${absBase}" is a blocked shell/script host.`, requestId);
          }
          if (!nextResolved.some((e) => (process.platform === 'win32' ? e.toLowerCase() === abs.toLowerCase() : e === abs))) {
            nextResolved.push(abs);
          }
        }
        allowedExecutablesResolved.splice(0, allowedExecutablesResolved.length, ...nextResolved);
        policy.allowedExecutables = allowedExecutablesResolved;
      }
      persistAgentConfig();
      appendAudit('warning', 'operator', 'policy.updated', 'Security policy updated', 'allowed', requestId);
      emitEvent('policy.updated', { ...policy, port: boundPort });
      return sendOk(res, { ...policy, port: boundPort }, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  // --- Network & Opt-In HTTPS Tunnel Bridge ---
  if (req.method === 'GET' && pathname === '/api/v1/network') {
    return sendOk(res, buildNetworkStatusPayload(), requestId);
  }

  if (req.method === 'PATCH' && pathname === '/api/v1/network/tunnel') {
    try {
      const parsed = await readJsonBody(req);
      const body = parsed.value || {};
      if (body.tunnelProvider !== undefined) {
        if (!['none', 'cloudflared-quick', 'custom-https'].includes(body.tunnelProvider)) {
          return sendError(
            res,
            400,
            'INVALID_REQUEST',
            'Unsupported tunnel provider. Choose "none", "cloudflared-quick", or "custom-https".',
            requestId
          );
        }
        networkState.tunnelProvider = body.tunnelProvider;
      }
      if (body.customTunnelUrl !== undefined) {
        if (body.customTunnelUrl === null || body.customTunnelUrl === '') {
          networkState.customTunnelUrl = null;
        } else {
          const validated = validateHttpsTunnelUrl(String(body.customTunnelUrl));
          if (!validated.ok) return sendError(res, 400, 'INVALID_REQUEST', validated.error, requestId);
          networkState.customTunnelUrl = validated.url;
        }
      }
      if (Array.isArray(body.webAiOrigins)) {
        networkState.webAiOrigins = body.webAiOrigins
          .filter((o) => typeof o === 'string' && /^https:\/\//i.test(o.trim()))
          .map((o) => o.trim().replace(/\/+$/, ''))
          .slice(0, 20);
      }
      persistAgentConfig();
      const payload = buildNetworkStatusPayload();
      emitEvent('tunnel.updated', payload);
      emitEvent('network.changed', payload);
      return sendOk(res, payload, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'POST' && pathname === '/api/v1/network/tunnel/start') {
    try {
      const parsed = await readJsonBody(req);
      const body = parsed.value || {};
      const requestedProvider = body.provider !== undefined
        ? body.provider
        : networkState.tunnelProvider !== 'none'
          ? networkState.tunnelProvider
          : 'cloudflared-quick';

      if (!['cloudflared-quick', 'custom-https'].includes(requestedProvider)) {
        return sendError(
          res,
          400,
          'INVALID_REQUEST',
          `Tunnel provider "${String(requestedProvider)}" is not implemented. Use "cloudflared-quick" or "custom-https".`,
          requestId
        );
      }

      if (requestedProvider === 'custom-https') {
        const candidateUrl = body.customTunnelUrl || networkState.customTunnelUrl;
        const validated = validateHttpsTunnelUrl(String(candidateUrl || ''));
        if (!validated.ok) {
          return sendError(res, 400, 'INVALID_REQUEST', validated.error, requestId);
        }
        await stopTunnelInternal('reconfiguring', 'stopping');
        networkState.tunnelProvider = 'custom-https';
        networkState.customTunnelUrl = validated.url;
        networkState.tunnelEndpoint = validated.url;
        networkState.tunnelStatus = 'starting';
        networkState.tunnelLastError = null;
        emitEvent('tunnel.updated', buildNetworkStatusPayload());

        const probe = await probeCustomHttpsTunnel(validated.url);
        networkState.tunnelLastCheckedAt = new Date().toISOString();
        networkState.tunnelLatencyMs = probe.latencyMs ?? null;
        networkState.tunnelReachable = Boolean(probe.ok);
        if (!probe.ok) {
          networkState.tunnelEnabled = false;
          networkState.tunnelStatus = 'failed';
          networkState.tunnelLastError = probe.error;
          networkState.tunnelStartedAt = null;
          policy.remoteTunnelEnabled = false;
          persistAgentConfig();
          const failedPayload = buildNetworkStatusPayload();
          appendAudit('warning', 'operator', 'tunnel.failed', `custom-https -> ${validated.url} (${probe.error})`, 'blocked', requestId);
          emitEvent('tunnel.updated', failedPayload);
          emitEvent('network.changed', failedPayload);
          return sendError(res, 502, 'TUNNEL_UNREACHABLE', probe.error, requestId, true, failedPayload);
        }

        networkState.tunnelEnabled = true;
        networkState.tunnelStatus = 'connected';
        networkState.tunnelLastError = null;
        networkState.tunnelStartedAt = new Date().toISOString();
        if (networkState.webAiOrigins.length === 0) networkState.webAiOrigins = [...WEB_AI_DEFAULT_ORIGINS];
        policy.remoteTunnelEnabled = true;
        persistAgentConfig();
        const payload = buildNetworkStatusPayload();
        appendAudit('warning', 'operator', 'tunnel.started', `custom-https -> ${validated.url} (HTTP ${probe.statusCode}, ${probe.latencyMs}ms)`, 'allowed', requestId);
        emitEvent('tunnel.updated', payload);
        emitEvent('network.changed', payload);
        return sendOk(res, payload, requestId);
      }

      // cloudflared-quick
      const startedPayload = await startCloudflaredQuickTunnel();
      if (networkState.webAiOrigins.length === 0) networkState.webAiOrigins = [...WEB_AI_DEFAULT_ORIGINS];
      policy.remoteTunnelEnabled = true;
      persistAgentConfig();
      appendAudit('warning', 'operator', 'tunnel.started', `cloudflared-quick -> ${startedPayload.tunnelEndpoint || 'pending'} (${startedPayload.tunnelLatencyMs ?? '?'}ms)`, 'allowed', requestId);
      emitEvent('tunnel.updated', startedPayload);
      emitEvent('network.changed', startedPayload);
      return sendOk(res, startedPayload, requestId);
    } catch (err) {
      networkState.tunnelEnabled = false;
      networkState.tunnelStatus = 'failed';
      networkState.tunnelReachable = false;
      networkState.tunnelLatencyMs = null;
      networkState.tunnelLastError = err.message;
      networkState.tunnelLastCheckedAt = new Date().toISOString();
      policy.remoteTunnelEnabled = false;
      emitEvent('tunnel.updated', buildNetworkStatusPayload());
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'POST' && pathname === '/api/v1/network/tunnel/check') {
    if (!networkState.tunnelEndpoint) {
      networkState.tunnelReachable = false;
      networkState.tunnelLatencyMs = null;
      networkState.tunnelLastCheckedAt = new Date().toISOString();
      const payload = buildNetworkStatusPayload();
      return sendOk(res, payload, requestId);
    }
    const probe = await probeCustomHttpsTunnel(networkState.tunnelEndpoint, 5000);
    networkState.tunnelLastCheckedAt = new Date().toISOString();
    networkState.tunnelLatencyMs = probe.latencyMs ?? null;
    networkState.tunnelReachable = Boolean(probe.ok);
    if (probe.ok) {
      networkState.tunnelLastError = null;
      if (networkState.tunnelEnabled) networkState.tunnelStatus = 'connected';
      recordLog('INFO', 'tunnel', `Tunnel reachability OK (${probe.statusCode}, ${probe.latencyMs}ms).`);
    } else {
      networkState.tunnelLastError = probe.error || 'Tunnel endpoint unreachable.';
      networkState.tunnelStatus = 'failed';
      networkState.tunnelEnabled = false;
      policy.remoteTunnelEnabled = false;
      recordLog('WARN', 'tunnel', `Tunnel reachability check failed: ${networkState.tunnelLastError}`);
    }
    const payload = buildNetworkStatusPayload();
    emitEvent('tunnel.updated', payload);
    return sendOk(res, payload, requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/network/tunnel/stop') {
    await stopTunnelInternal('operator-stopped', 'stopped');
    persistAgentConfig();
    const payload = buildNetworkStatusPayload();
    appendAudit('info', 'operator', 'tunnel.stopped', 'Loopback-only restored', 'allowed', requestId);
    emitEvent('tunnel.updated', payload);
    emitEvent('network.changed', payload);
    return sendOk(res, payload, requestId);
  }

  // --- Agent Configuration JSON Read/Save ---
  if (req.method === 'GET' && pathname === '/api/v1/config') {
    return sendOk(res, buildAgentConfigSnapshot(), requestId);
  }

  if (req.method === 'PUT' && pathname === '/api/v1/config') {
    try {
      const parsed = await readJsonBody(req);
      const body = parsed.value;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendError(res, 400, 'INVALID_REQUEST', 'Config body must be a JSON object.', requestId);
      }
      if (body.host && body.host !== '127.0.0.1' && body.host !== '::1') {
        return sendError(res, 403, 'PERMISSION_DENIED', 'Refusing non-loopback host in config/agent.json.', requestId);
      }
      if (typeof body.confirmOnWrite === 'boolean') policy.confirmOnWrite = body.confirmOnWrite;
      if (typeof body.confirmOnDelete === 'boolean') policy.confirmOnDelete = body.confirmOnDelete;
      if (typeof body.confirmOnExec === 'boolean') policy.confirmOnExec = body.confirmOnExec;
      if (typeof body.confirmOnProcessTerminate === 'boolean') policy.confirmOnProcessTerminate = body.confirmOnProcessTerminate;
      if (typeof body.confirmOnOutsideCwd === 'boolean') policy.confirmOnOutsideCwd = body.confirmOnOutsideCwd;
      if (typeof body.maxConcurrentRequests === 'number' && Number.isFinite(body.maxConcurrentRequests)) {
        concurrencyState.maxConcurrentRequests = Math.max(4, Math.min(128, Math.floor(body.maxConcurrentRequests)));
      }
      if (typeof body.defaultCommandTimeoutMs === 'number' && Number.isFinite(body.defaultCommandTimeoutMs)) {
        policy.defaultCommandTimeoutMs = Math.max(200, Math.min(120000, Math.floor(body.defaultCommandTimeoutMs)));
      }
      if (Array.isArray(body.allowedOrigins)) {
        fileConfig.allowedOrigins = body.allowedOrigins.filter((o) => typeof o === 'string' && /^https?:\/\//i.test(o.trim()));
      }
      persistAgentConfig();
      const snap = buildAgentConfigSnapshot();
      appendAudit('warning', 'operator', 'config.saved', agentJsonFile, 'allowed', requestId);
      emitEvent('config.updated', snap);
      emitEvent('policy.updated', { ...policy, port: boundPort });
      return sendOk(res, snap, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/audit') {
    const limit = Math.max(1, Math.min(400, Number(parsedUrl.searchParams.get('limit') || 100)));
    return sendOk(res, auditEntries.slice(0, limit), requestId);
  }
  if (req.method === 'GET' && pathname === '/api/v1/logs') {
    const limit = Math.max(1, Math.min(300, Number(parsedUrl.searchParams.get('limit') || 150)));
    return sendOk(res, logEntries.slice(0, limit), requestId);
  }
  if (req.method === 'POST' && pathname === '/api/v1/logs/clear') {
    const cleared = logEntries.length;
    logEntries.length = 0;
    recordLog('INFO', 'console', `Operator cleared in-memory console log view (${cleared} entries). Persistent audit.jsonl preserved.`);
    return sendOk(res, { cleared }, requestId);
  }

  return sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${pathname}`, requestId);
});

// Configure socket & keepalive timeouts for sustained heavy workloads & Web AI proxies
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 300000;
server.maxRequestsPerSocket = 0;

let cachedSleepTimeoutMinutes = null;
function refreshWindowsSleepHint() {
  if (process.platform !== 'win32') return;
  try {
    const child = spawn('powercfg', ['/query', 'SCHEME_CURRENT', 'SUB_SLEEP', 'STANDBYIDLE'], {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let out = '';
    child.stdout?.on('data', (chunk) => { out += chunk.toString('utf8'); });
    child.on('close', () => {
      const m = out.match(/Current AC Power Setting Index:\s*0x([0-9a-fA-F]+)/i);
      if (m) {
        const secs = parseInt(m[1], 16);
        if (Number.isFinite(secs)) {
          cachedSleepTimeoutMinutes = secs === 0 ? 0 : Math.round(secs / 60);
        }
      }
    });
    child.on('error', () => {});
  } catch { /* ignore */ }
}

function validateHttpsTunnelUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return { ok: false, error: 'A valid https:// tunnel URL is required.' };
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Tunnel URL must be a valid URL starting with https://.' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Remote tunnel endpoint must use https:// (TLS encrypted).' };
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return { ok: false, error: 'Tunnel URL cannot include credentials, query strings, or fragments.' };
  }
  return { ok: true, url: parsed.origin };
}

function probeCustomHttpsTunnel(originUrl, timeoutMs = 4500) {
  return new Promise((resolve) => {
    let settled = false;
    const startedAt = Date.now();
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve({ ...result, latencyMs: Date.now() - startedAt });
    };
    let parsed;
    try {
      parsed = new URL('/mcp', originUrl);
    } catch {
      finish({ ok: false, error: 'Invalid HTTPS tunnel URL.' });
      return;
    }
    const req = https.request(
      {
        protocol: 'https:',
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname,
        method: 'GET',
        timeout: timeoutMs,
        headers: { 'User-Agent': `Hostline-Agent/${AGENT_VERSION}` },
      },
      (res) => {
        const statusCode = res.statusCode || 0;
        res.resume();
        if (statusCode >= 200 && statusCode < 500) {
          finish({ ok: true, statusCode });
        } else {
          finish({ ok: false, error: `HTTPS tunnel endpoint responded with HTTP ${statusCode}.` });
        }
      }
    );
    req.on('timeout', () => {
      req.destroy();
      finish({ ok: false, error: `HTTPS tunnel health check timed out after ${Math.round(timeoutMs / 1000)}s.` });
    });
    req.on('error', (err) => {
      finish({ ok: false, error: `Could not reach HTTPS tunnel endpoint (${err.code || err.message}).` });
    });
    req.end();
  });
}

async function probeTunnelWithRetries(originUrl, attempts = 4, delayMs = 1200) {
  let lastProbe = { ok: false, error: 'No reachability attempt completed.', latencyMs: null };
  for (let i = 0; i < attempts; i += 1) {
    lastProbe = await probeCustomHttpsTunnel(originUrl, 4500);
    if (lastProbe.ok) return lastProbe;
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return lastProbe;
}

function buildNetworkStatusPayload() {
  const cfPath = resolveCloudflaredPath();
  const traffic = getTrafficTotalsLastMin();
  let mcpSubs = 0;
  for (const s of mcpSseSubscribers.values()) mcpSubs += s.size;
  return {
    loopbackHost: config.host,
    port: boundPort,
    listening: server.listening,
    tlsMode: 'loopback-http',
    allowedOrigins: Array.from(getAllowedOriginsSet()),
    activeSseSubscribers: sseSubscribers.size + mcpSubs,
    tunnelEnabled: networkState.tunnelEnabled,
    tunnelProvider: networkState.tunnelProvider,
    tunnelEndpoint: networkState.tunnelEndpoint,
    tunnelStatus: networkState.tunnelStatus,
    tunnelBinaryAvailable: Boolean(cfPath),
    tunnelBinaryPath: cfPath,
    tunnelLastError: networkState.tunnelLastError,
    tunnelStartedAt: networkState.tunnelStartedAt,
    tunnelLastCheckedAt: networkState.tunnelLastCheckedAt,
    tunnelLatencyMs: networkState.tunnelLatencyMs,
    tunnelReachable: networkState.tunnelReachable,
    customTunnelUrl: networkState.customTunnelUrl,
    webAiOrigins: networkState.webAiOrigins,
    lastHealthCheckMs: 1,
    bytesInLastMin: traffic.bytesInLastMin,
    bytesOutLastMin: traffic.bytesOutLastMin,
  };
}

async function stopTunnelInternal(reason = 'stopped', finalStatus = 'disabled') {
  networkState.tunnelStatus = 'stopping';
  emitEvent('tunnel.updated', buildNetworkStatusPayload());
  const child = networkState.childProcess;
  networkState.childProcess = null;
  if (child) {
    try { killProcessTree(child); } catch { /* ignore */ }
  }
  networkState.tunnelEnabled = false;
  networkState.tunnelStatus = finalStatus === 'stopped' ? 'stopped' : 'disabled';
  networkState.tunnelEndpoint = null;
  networkState.tunnelStartedAt = null;
  networkState.tunnelLastError = null;
  networkState.tunnelLatencyMs = null;
  networkState.tunnelReachable = false;
  networkState.tunnelLastCheckedAt = new Date().toISOString();
  policy.remoteTunnelEnabled = false;
  recordLog('INFO', 'tunnel', `HTTPS tunnel stopped (${reason}).`);
}

function startCloudflaredQuickTunnel() {
  const cfPath = resolveCloudflaredPath();
  if (!cfPath) {
    const err = new Error('cloudflared is not installed or not in PATH. Install via "winget install Cloudflare.cloudflared" or configure a custom HTTPS reverse-proxy URL.');
    err.code = 'NOT_FOUND';
    err.status = 400;
    return Promise.reject(err);
  }
  return new Promise(async (resolve, reject) => {
    await stopTunnelInternal('restart', 'disabled');
    networkState.tunnelProvider = 'cloudflared-quick';
    networkState.tunnelStatus = 'starting';
    networkState.tunnelLastError = null;
    networkState.tunnelEndpoint = null;
    networkState.tunnelLatencyMs = null;
    networkState.tunnelReachable = false;
    networkState.tunnelLastCheckedAt = new Date().toISOString();

    const child = spawn(
      cfPath,
      ['tunnel', '--no-autoupdate', '--url', `http://${config.host}:${boundPort}`],
      { shell: false, windowsHide: true, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] }
    );
    networkState.childProcess = child;
    let settled = false;
    let probingUrl = null;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try { killProcessTree(child); } catch { /* ignore */ }
      if (networkState.childProcess === child) networkState.childProcess = null;
      networkState.tunnelEnabled = false;
      networkState.tunnelStatus = 'failed';
      networkState.tunnelEndpoint = null;
      networkState.tunnelStartedAt = null;
      networkState.tunnelLatencyMs = null;
      networkState.tunnelReachable = false;
      networkState.tunnelLastError = 'Timed out waiting for cloudflared to publish a reachable public HTTPS URL.';
      networkState.tunnelLastCheckedAt = new Date().toISOString();
      policy.remoteTunnelEnabled = false;
      emitEvent('tunnel.updated', buildNetworkStatusPayload());
      const err = new Error(networkState.tunnelLastError);
      err.code = 'TUNNEL_TIMEOUT';
      err.status = 504;
      reject(err);
    }, 22000);
    timer.unref?.();

    const inspectChunk = (chunk) => {
      const text = chunk.toString('utf8');
      const m = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (m && !probingUrl && !settled) {
        const candidateUrl = m[0];
        probingUrl = candidateUrl;
        networkState.tunnelEndpoint = candidateUrl;
        networkState.tunnelStatus = 'starting';
        networkState.tunnelLastCheckedAt = new Date().toISOString();
        emitEvent('tunnel.updated', buildNetworkStatusPayload());
        recordLog('INFO', 'tunnel', `cloudflared assigned ${candidateUrl}; verifying external HTTPS reachability...`);

        probeTunnelWithRetries(candidateUrl, 4, 1200).then((probe) => {
          if (settled || networkState.childProcess !== child) return;
          networkState.tunnelLastCheckedAt = new Date().toISOString();
          networkState.tunnelLatencyMs = probe.latencyMs ?? null;
          if (!probe.ok) {
            settled = true;
            clearTimeout(timer);
            try { killProcessTree(child); } catch { /* ignore */ }
            if (networkState.childProcess === child) networkState.childProcess = null;
            networkState.tunnelEnabled = false;
            networkState.tunnelStatus = 'failed';
            networkState.tunnelEndpoint = null;
            networkState.tunnelStartedAt = null;
            networkState.tunnelReachable = false;
            networkState.tunnelLastError = probe.error || 'Assigned cloudflared URL did not respond to HTTPS reachability check.';
            policy.remoteTunnelEnabled = false;
            emitEvent('tunnel.updated', buildNetworkStatusPayload());
            const err = new Error(networkState.tunnelLastError);
            err.code = 'TUNNEL_UNREACHABLE';
            err.status = 502;
            reject(err);
            return;
          }
          settled = true;
          clearTimeout(timer);
          networkState.tunnelEnabled = true;
          networkState.tunnelStatus = 'connected';
          networkState.tunnelReachable = true;
          networkState.tunnelLastError = null;
          networkState.tunnelStartedAt = new Date().toISOString();
          emitEvent('tunnel.updated', buildNetworkStatusPayload());
          resolve(buildNetworkStatusPayload());
        });
      }
    };

    child.stdout?.on('data', inspectChunk);
    child.stderr?.on('data', inspectChunk);
    child.on('error', (err) => {
      networkState.childProcess = null;
      networkState.tunnelEnabled = false;
      networkState.tunnelStatus = 'failed';
      networkState.tunnelReachable = false;
      networkState.tunnelLatencyMs = null;
      networkState.tunnelLastError = err.message;
      networkState.tunnelLastCheckedAt = new Date().toISOString();
      policy.remoteTunnelEnabled = false;
      emitEvent('tunnel.updated', buildNetworkStatusPayload());
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    child.on('close', (code) => {
      if (networkState.childProcess === child) {
        networkState.childProcess = null;
        networkState.tunnelEnabled = false;
        networkState.tunnelStatus = code && code !== 0 ? 'failed' : 'stopped';
        networkState.tunnelEndpoint = null;
        networkState.tunnelReachable = false;
        networkState.tunnelLatencyMs = null;
        networkState.tunnelLastCheckedAt = new Date().toISOString();
        policy.remoteTunnelEnabled = false;
        emitEvent('tunnel.updated', buildNetworkStatusPayload());
      }
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        const err = new Error(`cloudflared exited with code ${code ?? 'unknown'} before assigning a tunnel URL.`);
        err.status = 502;
        reject(err);
      }
    });
  });
}

server.listen(config.port, config.host, () => {
  const addr = server.address();
  boundPort = typeof addr === 'object' && addr ? addr.port : config.port;
  policy.port = boundPort;
  refreshWindowsSleepHint();

  const previousVault = loadAndVerifyExistingVault();
  if (previousVault.warning) {
    recordLog('WARN', 'vault', previousVault.warning);
  }
  policy.dpapiVaultRecovered = previousVault.recovered;

  const runtimeCredentials = {
    agentVersion: AGENT_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    baseUrl: `http://${config.host}:${boundPort}`,
    mcpEndpoint: `http://${config.host}:${boundPort}/mcp`,
    operatorToken,
    csrfToken,
    allowedRoots: canonicalRoots.map((r) => r.path),
    allowedExecutables: allowedExecutablesResolved,
    clientTokens: initialClientCredentials,
    generatedAt: startedAtIso,
  };

  const sealed = sealWithDpapiIfWindows(JSON.stringify(runtimeCredentials));
  policy.dpapiVaultSealed = sealed.protected;
  policy.plaintextCredentialsExported = false;
  try {
    writeAtomicPrivateFile(
      dpapiVaultFile,
      JSON.stringify(
        {
          schemaVersion: 2,
          method: sealed.method,
          protected: sealed.protected,
          recoveredPreviousVault: previousVault.recovered,
          updatedAt: startedAtIso,
          ...(sealed.ciphertext ? { ciphertext: sealed.ciphertext } : {}),
        },
        null,
        2
      )
    );
  } catch (err) {
    recordLog('WARN', 'vault', `Could not write vault file: ${err.message}`);
  }

  // Never silently duplicate credentials into a plaintext file alongside the vault.
  // Plaintext export occurs ONLY when explicitly opted in via --token-file or --export-plaintext-credentials.
  if (plaintextExportEnabled && credentialsFile) {
    try {
      writeAtomicPrivateFile(credentialsFile, JSON.stringify(runtimeCredentials, null, 2));
      policy.plaintextCredentialsExported = true;
      recordLog('WARN', 'vault', `Explicit opt-in plaintext credentials exported to ${credentialsFile}`);
    } catch (err) {
      recordLog('WARN', 'startup', `Could not write opt-in credentials export: ${err.message}`);
    }
  }

  persistState();
  recordLog('INFO', 'startup', `Hostline local MCP agent v${AGENT_VERSION} listening on http://${config.host}:${boundPort}`);
  appendAudit('info', 'agent', 'agent.started', `http://${config.host}:${boundPort}`, 'allowed', 'startup');
  hardenFileAcl(auditFile);
  hardenFileAcl(agentLogFile);

  if (!config.quiet) {
    console.log(`Hostline Local MCP Agent v${AGENT_VERSION}`);
    console.log(`  Dashboard API : http://${config.host}:${boundPort}/api/v1/health`);
    console.log(`  MCP Endpoint  : http://${config.host}:${boundPort}/mcp`);
    console.log(`  Allowlisted   : ${canonicalRoots.map((r) => r.path).join(', ')}`);
    console.log(`  Exec allowlist: ${allowedExecutablesResolved.length ? allowedExecutablesResolved.join(', ') : '(none - strict default)'}`);
    console.log(`  Vault sealing : ${sealed.method}${previousVault.recovered ? ' (previous vault verified)' : ''}`);
    if (policy.plaintextCredentialsExported && credentialsFile) {
      console.log(`  Plaintext exp : ENABLED (opt-in duplicate at ${credentialsFile})`);
    } else if (sealed.protected) {
      console.log(`  Credentials   : Sealed in ${dpapiVaultFile} (inspect with --reveal-vault)`);
    } else {
      console.log(`  Credentials   : Not exported to plaintext (pass --export-plaintext-credentials to write locally)`);
    }
  }
});

function shutdown(signal) {
  recordLog('INFO', 'shutdown', `Received ${signal}; closing Hostline agent cleanly.`);
  inventoryEngine.cancelScan();
  if (networkState.childProcess) {
    try { killProcessTree(networkState.childProcess); } catch { /* ignore */ }
    networkState.childProcess = null;
  }
  for (const [, active] of activeExecutions.entries()) {
    active.abortController.abort();
    active.killTree?.();
  }
  for (const [aid, pending] of pendingApprovals.entries()) {
    const reqObj = approvals.get(aid);
    if (reqObj) {
      reqObj.status = 'cancelled';
      reqObj.decisionNote = 'Agent shut down.';
    }
    pending.settle({ approved: false, code: 'CANCELLED', approval: reqObj });
  }
  for (const sub of sseSubscribers) {
    try { sub.end(); } catch { /* ignore */ }
  }
  for (const set of mcpSseSubscribers.values()) {
    for (const sub of set) {
      try { sub.end(); } catch { /* ignore */ }
    }
  }
  persistState();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref?.();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
