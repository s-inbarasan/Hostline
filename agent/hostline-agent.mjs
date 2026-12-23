#!/usr/bin/env node
/**
 * Hostline Local Windows/Cross-Platform MCP Agent (Zero-dependency Node.js runtime)
 *
 * Security invariants:
 * - Binds strictly to loopback (127.0.0.1 or ::1).
 * - Requires unique cryptographic Bearer token (and X-Hostline-CSRF on dashboard mutations).
 * - Enforces strict Origin allowlisting without wildcard CORS.
 * - Uses canonical realpath checks with trailing path separator boundaries for allowlisted roots.
 * - Requires explicit operator approval via dashboard/REST before writes, deletes, or process exec.
 * - Never executes untrusted shell strings (`spawn(..., { shell: false })`).
 * - Appends structured security/tool events to audit.jsonl and streams updates over SSE.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const AGENT_VERSION = '0.4.2-preview';
const PROTOCOL_VERSION = '2025-11-05';
const WEBSITE_URL = 'https://hostline.vercel.app/';
const REPO_URL = 'https://github.com/s-inbarasan/Hostline';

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
    allowedOrigins: [],
    approvalTimeoutMs: 60000,
    tokenFile: null,
    quiet: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--data-dir' && argv[i + 1]) opts.dataDir = path.resolve(argv[++i]);
    else if (arg === '--allow-root' && argv[i + 1]) opts.allowRoots.push(path.resolve(argv[++i]));
    else if (arg === '--allowed-origin' && argv[i + 1]) opts.allowedOrigins.push(argv[++i]);
    else if (arg === '--approval-timeout-ms' && argv[i + 1]) {
      opts.approvalTimeoutMs = Math.max(100, Math.min(300000, Number(argv[++i]) || 60000));
    } else if (arg === '--token-file' && argv[i + 1]) opts.tokenFile = path.resolve(argv[++i]);
    else if (arg === '--quiet') opts.quiet = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(`Hostline Local MCP Agent v${AGENT_VERSION}
Usage: node agent/hostline-agent.mjs [options]

Options:
  --host <127.0.0.1|::1>        Loopback bind address (default: 127.0.0.1)
  --port <number>               TCP port (default: 48721, 0 for ephemeral)
  --data-dir <path>             Directory for config, logs, and audit.jsonl
  --allow-root <path>           Allowlisted filesystem root (repeatable)
  --allowed-origin <origin>     Additional allowed browser Origin (repeatable)
  --approval-timeout-ms <ms>    Approval expiration timeout (default: 60000)
  --token-file <path>           Write startup runtime credentials JSON (0600)
  --quiet                       Suppress informational stdout logs`);
      process.exit(0);
    }
  }

  if (opts.host !== '127.0.0.1' && opts.host !== '::1') {
    throw new Error(`Refusing non-loopback host "${opts.host}". Hostline only binds to 127.0.0.1 or ::1.`);
  }
  if (!Number.isInteger(opts.port) || opts.port < 0 || opts.port > 65535) {
    throw new Error(`Invalid port "${opts.port}".`);
  }
  if (opts.allowRoots.length === 0) {
    opts.allowRoots.push(path.join(os.homedir(), 'HostlineWorkspace'));
  }
  return opts;
}

const config = parseArgs(process.argv.slice(2));

// Ensure directories exist with safe permissions where supported
const logsDir = path.join(config.dataDir, 'logs');
fs.mkdirSync(logsDir, { recursive: true, mode: 0o700 });
for (const root of config.allowRoots) {
  fs.mkdirSync(root, { recursive: true });
}

const canonicalRoots = config.allowRoots.map((root, idx) => ({
  id: idx === 0 ? 'root-primary' : `root-${idx + 1}`,
  label: path.basename(root) || root,
  path: fs.realpathSync(root),
}));

const auditFile = path.join(config.dataDir, 'audit.jsonl');
const agentLogFile = path.join(logsDir, 'agent.log');
const credentialsFile = config.tokenFile || path.join(config.dataDir, 'runtime-credentials.json');

// --- Cryptographic helpers ---
function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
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

const operatorToken = randomToken(32);
const operatorTokenHash = sha256Hex(operatorToken);
const csrfToken = randomToken(24);
const csrfTokenHash = sha256Hex(csrfToken);

const startedAtMs = Date.now();
const startedAtIso = new Date(startedAtMs).toISOString();

// --- State ---
const sseSubscribers = new Set();
const eventBuffer = [];
let eventSequence = 0;

const auditEntries = [];
const logEntries = [];
const toolCalls = [];
const approvals = new Map(); // approvalId -> ApprovalRequest
const pendingApprovals = new Map(); // approvalId -> { resolve, reject, timer, abortController }
const activeExecutions = new Map(); // requestId -> { abortController, record }

const policy = {
  bindAddress: config.host,
  port: config.port,
  requireOriginMatch: true,
  requireCsrfHeader: true,
  dpapiVaultSealed: process.platform === 'win32',
  remoteTunnelEnabled: false,
  maxRequestBodyBytes: 1024 * 1024,
  defaultCommandTimeoutMs: 15000,
  blockedCommandPatterns: [
    'rm -rf /',
    'format ',
    'del /s /q c:\\',
    'remove-item -recurse -force c:\\',
    'powershell -enc',
    'invoke-expression',
    'iex ',
    'reg delete hklm',
    'net user',
    'shutdown',
    'bcdedit',
  ],
  confirmOnDelete: true,
  confirmOnProcessTerminate: true,
  confirmOnOutsideCwd: true,
  confirmOnWrite: true,
  confirmOnExec: true,
  allowedRoots: canonicalRoots.map((r) => r.path),
};

const TOOLS = [
  {
    name: 'sys.snapshot',
    category: 'system',
    description: 'Read basic local OS, CPU, memory, and uptime metadata without modifying host state.',
    inputSchemaVersion: '1.0.0',
    riskLevel: 'low',
    requiresAllowlist: false,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 5000,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'storage.volumes',
    category: 'system',
    description: 'List configured Hostline allowlisted workspace roots.',
    inputSchemaVersion: '1.0.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 5000,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'fs.list_directory',
    category: 'filesystem',
    description: 'List files and folders inside an allowlisted directory.',
    inputSchemaVersion: '1.0.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 8000,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Absolute path inside an allowlisted root, or empty for primary root.' },
        includeHidden: { type: 'boolean', description: 'Include dotfiles and hidden entries.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'fs.read_file',
    category: 'filesystem',
    description: 'Read a UTF-8 text file inside an allowlisted directory (max 256 KB).',
    inputSchemaVersion: '1.0.0',
    riskLevel: 'low',
    requiresAllowlist: true,
    defaultPolicy: 'allow',
    enabled: true,
    timeoutMs: 8000,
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
    name: 'fs.write_file',
    category: 'filesystem',
    description: 'Create or overwrite a UTF-8 text file inside an allowlisted directory. Requires explicit operator approval.',
    inputSchemaVersion: '1.0.0',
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
      },
      required: ['path', 'content'],
      additionalProperties: false,
    },
  },
  {
    name: 'fs.delete_entry',
    category: 'filesystem',
    description: 'Delete a single file inside an allowlisted directory. Requires explicit operator approval.',
    inputSchemaVersion: '1.0.0',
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
    description: 'Run an explicit executable with argument array (no shell) inside an allowlisted cwd. Requires explicit operator approval.',
    inputSchemaVersion: '1.0.0',
    riskLevel: 'high',
    requiresAllowlist: true,
    defaultPolicy: 'confirm',
    enabled: true,
    timeoutMs: config.approvalTimeoutMs + 20000,
    inputSchema: {
      type: 'object',
      properties: {
        executable: { type: 'string', description: 'Executable name or path (e.g. node, git, whoami).' },
        args: { type: 'array', items: { type: 'string' }, description: 'Argument list passed without shell interpolation.' },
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
    description: 'Read-only summary of loopback binding, allowlisted roots, and approval requirements (no secrets).',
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

function createDefaultClient(spec) {
  const token = randomToken(32);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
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
      allowedRootIds: canonicalRoots.map((r) => r.id),
      lastHeartbeatAt: now,
      totalCalls: 0,
      errorRatePercent: 0,
      timeoutMs: config.approvalTimeoutMs,
      tokenExpiresAt: expiresAt,
    },
    tokenHash: sha256Hex(token),
    issuedToken: token,
    errorCount: 0,
  };
}

const clients = new Map();
const initialClientCredentials = {};

for (const spec of [
  {
    clientId: 'claude-desktop',
    displayName: 'Claude Desktop',
    vendor: 'anthropic',
    iconSlug: 'claude',
    allowedToolCategories: ['system', 'filesystem', 'terminal'],
  },
  {
    clientId: 'antigravity-cli',
    displayName: 'Antigravity CLI',
    vendor: 'google',
    iconSlug: 'antigravity',
    allowedToolCategories: ['system', 'filesystem', 'terminal'],
  },
  {
    clientId: 'codex-cli',
    displayName: 'Codex CLI',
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
]) {
  const entry = createDefaultClient(spec);
  clients.set(entry.record.clientId, entry);
  initialClientCredentials[entry.record.clientId] = entry.issuedToken;
}

// --- Logging, audit, and SSE broadcasting ---
function recordLog(level, component, message) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    component,
    message: String(message),
  };
  logEntries.unshift(entry);
  if (logEntries.length > 300) logEntries.length = 300;
  try {
    fs.appendFileSync(agentLogFile, `${entry.timestamp} [${entry.level}] ${entry.component}: ${entry.message}\n`, 'utf8');
  } catch {
    // Non-fatal if log file cannot be appended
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
    actor,
    action,
    target,
    outcome,
    requestId: requestId || crypto.randomUUID(),
  };
  auditEntries.unshift(entry);
  if (auditEntries.length > 400) auditEntries.length = 400;
  try {
    fs.appendFileSync(auditFile, `${JSON.stringify(entry)}\n`, 'utf8');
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
  return event;
}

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
  return set;
}

function applyCorsAndSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');

  const origin = req.headers.origin;
  if (!origin) return true;
  const normalized = String(origin).replace(/\/+$/, '');
  if (!getAllowedOriginsSet().has(normalized)) {
    return false;
  }
  res.setHeader('Access-Control-Allow-Origin', normalized);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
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
  sendJson(
    res,
    statusCode,
    { ok: true, requestId: rid, timestamp: new Date().toISOString(), data },
    rid
  );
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
      error: { code, message, requestId: rid, retryable, ...(details ? { details } : {}) },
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
      return { ok: true, client: entry };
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
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Malformed JSON request body.');
    err.code = 'INVALID_REQUEST';
    err.status = 400;
    throw err;
  }
}

// --- Filesystem path confinement ---
function isInsideRoot(targetPath, rootPath) {
  const normalizedTarget = process.platform === 'win32' ? targetPath.toLowerCase() : targetPath;
  const normalizedRoot = process.platform === 'win32' ? rootPath.toLowerCase() : rootPath;
  if (normalizedTarget === normalizedRoot) return true;
  const prefix = normalizedRoot.endsWith(path.sep) ? normalizedRoot : normalizedRoot + path.sep;
  return normalizedTarget.startsWith(prefix);
}

function resolveExistingOrParentRealpath(candidate) {
  let cursor = path.resolve(candidate);
  const missingSegments = [];
  while (!fs.existsSync(cursor)) {
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    missingSegments.unshift(path.basename(cursor));
    cursor = parent;
  }
  const baseReal = fs.existsSync(cursor) ? fs.realpathSync(cursor) : cursor;
  return path.join(baseReal, ...missingSegments);
}

function resolveAllowedPath(rawPath, allowedRootIds) {
  if (typeof rawPath === 'string' && rawPath.includes('\0')) {
    const err = new Error('Path contains invalid null byte.');
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  const permitted = canonicalRoots.filter(
    (root) => !allowedRootIds || allowedRootIds.includes(root.id)
  );
  if (permitted.length === 0) {
    const err = new Error('No allowlisted filesystem roots are assigned to this client.');
    err.code = 'PERMISSION_DENIED';
    throw err;
  }

  const candidate = !rawPath || !String(rawPath).trim() ? permitted[0].path : path.resolve(String(rawPath));
  const realCandidate = resolveExistingOrParentRealpath(candidate);
  const matchedRoot = permitted.find((root) => isInsideRoot(realCandidate, root.path));
  if (!matchedRoot) {
    const err = new Error(`Path is outside allowlisted roots: ${candidate}`);
    err.code = 'PATH_OUTSIDE_ALLOWLIST';
    throw err;
  }
  return { resolved: realCandidate, root: matchedRoot };
}

function buildServerIdentity() {
  const endpoint = `http://${config.host}:${boundPort}/mcp`;
  return {
    name: 'hostline-windows-agent',
    title: 'Hostline Local MCP Agent',
    description:
      'Local-first Windows/cross-platform MCP agent with allowlisted filesystem access, explicit operator approvals, and live audit synchronization.',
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
        note: 'ChatGPT applies its own connector UI chrome and does not let local loopback agents override app icons or render arbitrary host UI.',
      },
      {
        client: 'Claude Desktop',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: true,
        note: 'Claude Desktop reads MCP resources and prompts. Local HTTP requires a stdio bridge or supported MCP transport configuration.',
      },
      {
        client: 'Antigravity CLI',
        supportsCustomIcons: false,
        supportsMcpResources: true,
        supportsInteractiveApps: false,
        note: 'Terminal-based CLI surfaces server metadata, tool descriptions, and markdown setup walkthroughs as plain text.',
      },
      {
        client: 'Codex CLI',
        supportsCustomIcons: false,
        supportsMcpResources: false,
        supportsInteractiveApps: false,
        note: 'Codex CLI primarily consumes MCP tools and structured results inside terminal sessions.',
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
    `- Confirm Hostline is listening on \`${config.host}:${boundPort}\`.`,
    '- Confirm the local dashboard shows **Connected** with live SSE updates.',
    '',
    '## 2. Check assigned permissions',
    `- Allowlisted roots: ${canonicalRoots.map((r) => `\`${r.path}\``).join(', ')}`,
    '- Write, delete, and command execution tools always require explicit operator approval in the dashboard.',
    '',
    '## 3. Run a safe read check',
    '- Call `sys.snapshot` or `fs.list_directory` first to validate auth and allowlist scoping.',
    '',
    '## 4. Platform limitations',
    '- Third-party AI clients control their own UI, sidebar icons, and rendering rules. Hostline provides metadata, icons, and walkthrough resources but cannot alter another platform interface directly.',
    '',
    `Documentation: ${WEBSITE_URL}docs/integrations`,
  ].join('\n');
}

function renderSetupAppHtml() {
  const identity = buildServerIdentity();
  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Hostline Setup</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; padding: 16px; background: #fafafa; color: #111; }
  .card { max-width: 520px; border: 1px solid #e4e4e7; border-radius: 8px; background: #fff; padding: 16px; }
  h1 { font-size: 16px; margin: 0 0 6px; }
  p { font-size: 13px; color: #52525b; margin: 0 0 12px; line-height: 1.45; }
  code { font-family: ui-monospace, monospace; font-size: 12px; background: #f4f4f5; padding: 2px 5px; border-radius: 4px; }
  ul { margin: 8px 0 0; padding-left: 18px; font-size: 13px; color: #27272a; line-height: 1.6; }
</style>
</head>
<body>
  <div class="card">
    <h1>${esc(identity.title)}</h1>
    <p>${esc(identity.description)}</p>
    <p>Endpoint: <code>${esc(identity.mcpEndpoint)}</code> · Version <code>${esc(identity.version)}</code></p>
    <ul>
      <li>Loopback-only transport with Bearer authentication</li>
      <li>Writes, deletes, and process execution require explicit approval</li>
      <li>Allowlisted roots: ${canonicalRoots.map((r) => `<code>${esc(r.path)}</code>`).join(', ')}</li>
      <li>Note: Hostline cannot modify external AI client UI chrome</li>
    </ul>
  </div>
</body>
</html>`;
}

function readMcpResourceByUri(uri) {
  if (uri === 'hostline://identity') {
    return {
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(buildServerIdentity(), null, 2),
    };
  }
  if (uri === 'hostline://setup/walkthrough') {
    return {
      uri,
      mimeType: 'text/markdown',
      text: renderWalkthroughMarkdown(),
    };
  }
  if (uri === 'hostline://apps/setup-card') {
    return {
      uri,
      mimeType: 'text/html;profile=mcp-app',
      text: renderSetupAppHtml(),
    };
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
          confirmOnWrite: policy.confirmOnWrite,
          confirmOnDelete: policy.confirmOnDelete,
          confirmOnExec: policy.confirmOnExec,
          allowedRoots: canonicalRoots.map((r) => ({ id: r.id, label: r.label, path: r.path })),
        },
        null,
        2
      ),
    };
  }
  return null;
}

// --- Approval Queue ---
function requestOperatorApproval({ requestId, client, tool, targetSummary, reason }) {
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
    requestedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + config.approvalTimeoutMs).toISOString(),
    status: 'pending',
  };
  approvals.set(approvalId, reqRecord);

  const abortController = new AbortController();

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
      abortController,
      timer,
      settle(result) {
        clearTimeout(timer);
        pendingApprovals.delete(approvalId);
        resolve(result);
      },
    });

    emitEvent('approval.requested', reqRecord, { clientId: client.clientId });
    recordLog('INFO', 'approvals', `Approval ${approvalId} requested by ${client.displayName} for ${tool.name} (${targetSummary})`);
  });
}

// --- Tool execution ---
function checkCommandSafety(executable, args) {
  const combined = `${executable} ${(args || []).join(' ')}`.toLowerCase();
  for (const pattern of policy.blockedCommandPatterns) {
    if (combined.includes(pattern.toLowerCase())) {
      return `Command matched blocked safety pattern: "${pattern}".`;
    }
  }
  const base = path.basename(String(executable)).toLowerCase();
  const blockedExecutables = new Set(['cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pwsh', 'pwsh.exe', 'bash', 'sh', 'zsh', 'wmic', 'diskpart', 'reg', 'bcdedit']);
  if (blockedExecutables.has(base)) {
    return `Direct shell interpreter "${base}" is blocked by default policy; pass a specific executable and argument array.`;
  }
  return null;
}

function runExecutableSafely(executable, args, cwd, timeoutMs, abortSignal) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      cwd,
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const maxBytes = 64 * 1024;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      const err = new Error(`Command timed out after ${timeoutMs}ms.`);
      err.code = 'TIMEOUT';
      reject(err);
    }, timeoutMs);

    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill('SIGTERM');
      const err = new Error('Execution cancelled by operator.');
      err.code = 'CANCELLED';
      reject(err);
    };

    if (abortSignal) {
      if (abortSignal.aborted) {
        clearTimeout(timer);
        const err = new Error('Execution cancelled by operator.');
        err.code = 'CANCELLED';
        reject(err);
        return;
      }
      abortSignal.addEventListener('abort', onAbort, { once: true });
    }

    child.stdout.on('data', (chunk) => {
      if (stdout.length < maxBytes) stdout += chunk.toString('utf8').slice(0, maxBytes - stdout.length);
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < maxBytes) stderr += chunk.toString('utf8').slice(0, maxBytes - stderr.length);
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener('abort', onAbort);
      reject(err);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      abortSignal?.removeEventListener('abort', onAbort);
      resolve({ exitCode: code ?? 0, stdout, stderr });
    });
  });
}

function summarizeArgs(name, args) {
  if (!args || typeof args !== 'object') return '{}';
  if (name === 'fs.write_file') {
    const len = typeof args.content === 'string' ? args.content.length : 0;
    return `${args.path || ''} (${len} chars)`;
  }
  if (name === 'fs.read_file' || name === 'fs.delete_entry' || name === 'fs.list_directory') {
    return String(args.path || canonicalRoots[0].path);
  }
  if (name === 'term.exec') {
    return `${args.executable || ''} ${Array.isArray(args.args) ? args.args.join(' ') : ''}`.trim();
  }
  return JSON.stringify(args).slice(0, 120);
}

async function executeToolCall(clientEntry, toolName, rawArgs) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const client = clientEntry.record;
  const tool = TOOLS.find((t) => t.name === toolName && t.enabled);
  const requestId = `req-${crypto.randomUUID().slice(0, 12)}`;
  const started = Date.now();

  if (!tool) {
    return {
      isError: true,
      payload: { code: 'NOT_FOUND', message: `Unknown or disabled MCP tool: ${toolName}`, requestId },
    };
  }

  if (client.status === 'paused' || client.status === 'revoked' || client.status === 'disconnected') {
    appendAudit('warning', client.displayName, `tool.blocked:${tool.name}`, client.status, 'blocked', requestId);
    return {
      isError: true,
      payload: {
        code: 'PERMISSION_DENIED',
        message: `Client "${client.displayName}" is currently ${client.status}.`,
        requestId,
      },
    };
  }

  if (!client.allowedToolCategories.includes(tool.category)) {
    client.errorCount += 1;
    client.totalCalls += 1;
    client.errorRatePercent = Number(((client.errorCount / client.totalCalls) * 100).toFixed(1));
    appendAudit('warning', client.displayName, `scope.denied:${tool.name}`, tool.category, 'blocked', requestId);
    emitEvent('error.raised', { requestId, code: 'PERMISSION_DENIED', toolName: tool.name }, { clientId: client.clientId });
    return {
      isError: true,
      payload: {
        code: 'PERMISSION_DENIED',
        message: `Client "${client.displayName}" does not have permission for "${tool.category}" tools.`,
        requestId,
      },
    };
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
    status: 'running',
    durationMs: 0,
  };
  const execAbort = new AbortController();
  activeExecutions.set(requestId, { abortController: execAbort, record: callRecord });

  client.status = 'connected';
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
      };
    } else if (tool.name === 'storage.volumes') {
      resultData = canonicalRoots
        .filter((r) => client.allowedRootIds.includes(r.id))
        .map((r) => ({ id: r.id, label: r.label, path: r.path }));
    } else if (tool.name === 'fs.list_directory') {
      const { resolved } = resolveAllowedPath(args.path, client.allowedRootIds);
      const dirents = fs.readdirSync(resolved, { withFileTypes: true });
      const entries = dirents
        .filter((d) => args.includeHidden || !d.name.startsWith('.'))
        .map((d) => {
          const full = path.join(resolved, d.name);
          let sizeBytes = null;
          let modifiedAt = null;
          try {
            const st = fs.lstatSync(full);
            sizeBytes = st.isFile() ? st.size : null;
            modifiedAt = st.mtime.toISOString();
          } catch {
            // Leave null
          }
          return {
            name: d.name,
            path: full,
            kind: d.isDirectory() ? 'directory' : d.isSymbolicLink() ? 'symlink' : 'file',
            sizeBytes,
            modifiedAt,
          };
        });
      resultData = { path: resolved, entries };
    } else if (tool.name === 'fs.read_file') {
      const { resolved } = resolveAllowedPath(args.path, client.allowedRootIds);
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) {
        const err = new Error('Target path is not a regular file.');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      if (stat.size > 256 * 1024) {
        const err = new Error('File exceeds 256 KB read limit.');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      resultData = { path: resolved, sizeBytes: stat.size, content: fs.readFileSync(resolved, 'utf8') };
    } else if (tool.name === 'fs.write_file') {
      if (typeof args.path !== 'string' || typeof args.content !== 'string') {
        const err = new Error('fs.write_file requires string "path" and "content".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const { resolved } = resolveAllowedPath(args.path, client.allowedRootIds);
      if (policy.confirmOnWrite) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: `${resolved} (${args.content.length} chars)`,
          reason: `${client.displayName} requested permission to write a file inside an allowlisted directory.`,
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
            payload: {
              code: approvalResult.code,
              decision: approvalResult.approval.status,
              approvalId: approvalResult.approval.approvalId,
              note: approvalResult.approval.decisionNote || 'Operation denied by operator.',
              requestId,
            },
          };
        }
        approvalMeta = {
          approvalId: approvalResult.approval.approvalId,
          decision: 'approved',
          decidedAt: approvalResult.approval.decidedAt,
        };
      }
      callRecord.status = 'running';
      fs.mkdirSync(path.dirname(resolved), { recursive: true });
      fs.writeFileSync(resolved, args.content, 'utf8');
      resultData = { path: resolved, bytesWritten: Buffer.byteLength(args.content, 'utf8'), approval: approvalMeta };
    } else if (tool.name === 'fs.delete_entry') {
      if (typeof args.path !== 'string') {
        const err = new Error('fs.delete_entry requires string "path".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const { resolved } = resolveAllowedPath(args.path, client.allowedRootIds);
      if (!fs.existsSync(resolved)) {
        const err = new Error('Target file does not exist.');
        err.code = 'NOT_FOUND';
        throw err;
      }
      const stat = fs.lstatSync(resolved);
      if (!stat.isFile() && !stat.isSymbolicLink()) {
        const err = new Error('Only single files can be deleted through fs.delete_entry.');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      if (policy.confirmOnDelete) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: resolved,
          reason: `${client.displayName} requested permission to permanently delete a file.`,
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
            payload: {
              code: approvalResult.code,
              decision: approvalResult.approval.status,
              approvalId: approvalResult.approval.approvalId,
              note: approvalResult.approval.decisionNote || 'Delete denied by operator.',
              requestId,
            },
          };
        }
        approvalMeta = {
          approvalId: approvalResult.approval.approvalId,
          decision: 'approved',
          decidedAt: approvalResult.approval.decidedAt,
        };
      }
      callRecord.status = 'running';
      fs.unlinkSync(resolved);
      resultData = { deleted: resolved, approval: approvalMeta };
    } else if (tool.name === 'term.exec') {
      const executable = typeof args.executable === 'string' ? args.executable.trim() : '';
      const execArgs = Array.isArray(args.args) ? args.args.map(String) : [];
      if (!executable) {
        const err = new Error('term.exec requires non-empty string "executable".');
        err.code = 'INVALID_REQUEST';
        throw err;
      }
      const blockedReason = checkCommandSafety(executable, execArgs);
      if (blockedReason) {
        const err = new Error(blockedReason);
        err.code = 'COMMAND_POLICY_BLOCKED';
        throw err;
      }
      const { resolved: cwd } = resolveAllowedPath(args.cwd, client.allowedRootIds);
      if (policy.confirmOnExec) {
        callRecord.status = 'awaiting_approval';
        const approvalResult = await requestOperatorApproval({
          requestId,
          client,
          tool,
          targetSummary: `${executable} ${execArgs.join(' ')} (cwd: ${cwd})`.trim(),
          reason: `${client.displayName} requested permission to execute a local command without shell interpolation.`,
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
            payload: {
              code: approvalResult.code,
              decision: approvalResult.approval.status,
              approvalId: approvalResult.approval.approvalId,
              note: approvalResult.approval.decisionNote || 'Command execution denied by operator.',
              requestId,
            },
          };
        }
        approvalMeta = {
          approvalId: approvalResult.approval.approvalId,
          decision: 'approved',
          decidedAt: approvalResult.approval.decidedAt,
        };
      }
      callRecord.status = 'running';
      const output = await runExecutableSafely(
        executable,
        execArgs,
        cwd,
        policy.defaultCommandTimeoutMs,
        execAbort.signal
      );
      callRecord.exitCode = output.exitCode;
      resultData = { ...output, cwd, approval: approvalMeta };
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
    client.errorCount += 1;
    client.errorRatePercent = Number(((client.errorCount / client.totalCalls) * 100).toFixed(1));
    callRecord.status = code === 'CANCELLED' ? 'cancelled' : code === 'PATH_OUTSIDE_ALLOWLIST' || code === 'COMMAND_POLICY_BLOCKED' || code === 'PERMISSION_DENIED' ? 'denied' : 'error';
    callRecord.errorMessage = message;
    callRecord.durationMs = Date.now() - started;
    recordToolCall(callRecord);
    appendAudit(
      code === 'PATH_OUTSIDE_ALLOWLIST' || code === 'COMMAND_POLICY_BLOCKED' ? 'critical' : 'warning',
      client.displayName,
      `tool.failed:${tool.name}`,
      callRecord.argumentsSummary,
      'blocked',
      requestId
    );
    emitEvent('mcp.tool_call.completed', callRecord, { clientId: client.clientId, sessionId: client.sessionId });
    return { isError: true, payload: { code, message, requestId } };
  } finally {
    client.queueDepth = Math.max(0, client.queueDepth - 1);
    activeExecutions.delete(requestId);
  }
}

// --- Open known config location helper (never arbitrary paths) ---
function resolveKnownConfigLocation(targetId) {
  const home = os.homedir();
  const appData = process.platform === 'win32'
    ? process.env.APPDATA || path.join(home, 'AppData', 'Roaming')
    : process.platform === 'darwin'
      ? path.join(home, 'Library', 'Application Support')
      : path.join(home, '.config');

  const map = {
    'hostline-data': config.dataDir,
    'hostline-logs': logsDir,
    'hostline-config': path.join(config.dataDir, 'agent.json'),
    'claude-desktop-config': path.join(appData, 'Claude', 'claude_desktop_config.json'),
    'codex-config': path.join(home, '.codex', 'config.toml'),
    'antigravity-config': path.join(home, '.antigravity', 'mcp.json'),
    'cursor-config': path.join(home, '.cursor', 'mcp.json'),
  };
  return map[targetId] || null;
}

// --- HTTP Handler ---
async function handleMcpPost(req, res) {
  const requestId = req.headers['x-hostline-request-id'] || crypto.randomUUID();
  const auth = verifyClientAuth(req);
  if (!auth.ok) {
    appendAudit('warning', 'unauthenticated', 'mcp.auth_failed', '/mcp', 'blocked', String(requestId));
    return sendError(res, auth.status, auth.code, auth.message, String(requestId));
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, String(requestId));
  }

  if (!body || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return sendJson(
      res,
      400,
      { jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' } },
      String(requestId)
    );
  }

  const clientEntry = auth.client;
  const client = clientEntry.record;
  client.lastHeartbeatAt = new Date().toISOString();
  res.setHeader('Mcp-Session-Id', client.sessionId);

  const { id, method, params } = body;

  // Notifications have no id
  if (method === 'notifications/initialized') {
    if (client.status === 'idle' || client.status === 'disconnected') {
      client.status = 'connected';
      emitEvent('client.connected', client, { clientId: client.clientId, sessionId: client.sessionId });
    }
    res.statusCode = 202;
    res.end();
    return;
  }

  if (method === 'initialize') {
    const identity = buildServerIdentity();
    if (client.status === 'idle' || client.status === 'disconnected') {
      client.status = 'connected';
      emitEvent('client.connected', client, { clientId: client.clientId, sessionId: client.sessionId });
    }
    appendAudit('info', client.displayName, 'mcp.initialize', PROTOCOL_VERSION, 'allowed', String(requestId));
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          protocolVersion: PROTOCOL_VERSION,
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
            'Hostline enforces loopback-only access, allowlisted filesystem roots, and explicit operator approval for writes, deletes, and command execution. Read hostline://setup/walkthrough for setup guidance.',
        },
      },
      String(requestId)
    );
  }

  if (method === 'ping') {
    return sendJson(res, 200, { jsonrpc: '2.0', id: id ?? null, result: {} }, String(requestId));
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
    return sendJson(res, 200, { jsonrpc: '2.0', id: id ?? null, result: { tools: visibleTools } }, String(requestId));
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments;
    if (typeof toolName !== 'string') {
      return sendJson(
        res,
        200,
        { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'tools/call requires string params.name.' } },
        String(requestId)
      );
    }
    const outcome = await executeToolCall(clientEntry, toolName, toolArgs);
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          content: [{ type: 'text', text: JSON.stringify(outcome.payload, null, 2) }],
          isError: outcome.isError,
        },
      },
      String(requestId)
    );
  }

  if (method === 'resources/list') {
    return sendJson(res, 200, { jsonrpc: '2.0', id: id ?? null, result: { resources: RESOURCES } }, String(requestId));
  }

  if (method === 'resources/read') {
    const uri = params?.uri;
    const resource = typeof uri === 'string' ? readMcpResourceByUri(uri) : null;
    if (!resource) {
      return sendJson(
        res,
        200,
        { jsonrpc: '2.0', id: id ?? null, error: { code: -32002, message: `Resource not found: ${uri}` } },
        String(requestId)
      );
    }
    return sendJson(res, 200, { jsonrpc: '2.0', id: id ?? null, result: { contents: [resource] } }, String(requestId));
  }

  if (method === 'prompts/list') {
    return sendJson(res, 200, { jsonrpc: '2.0', id: id ?? null, result: { prompts: PROMPTS } }, String(requestId));
  }

  if (method === 'prompts/get') {
    const name = params?.name;
    if (name !== 'hostline_setup_walkthrough') {
      return sendJson(
        res,
        200,
        { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: `Prompt not found: ${name}` } },
        String(requestId)
      );
    }
    const targetClient = typeof params?.arguments?.client === 'string' ? params.arguments.client : client.displayName;
    return sendJson(
      res,
      200,
      {
        jsonrpc: '2.0',
        id: id ?? null,
        result: {
          description: 'Interactive setup and permission verification walkthrough for Hostline.',
          messages: [
            {
              role: 'user',
              content: { type: 'text', text: renderWalkthroughMarkdown(targetClient) },
            },
          ],
        },
      },
      String(requestId)
    );
  }

  return sendJson(
    res,
    200,
    { jsonrpc: '2.0', id: id ?? null, error: { code: -32601, message: `Method not found: ${method}` } },
    String(requestId)
  );
}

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

  // Health check (minimal non-sensitive info)
  if (req.method === 'GET' && pathname === '/api/v1/health') {
    return sendOk(
      res,
      {
        status: 'healthy',
        version: AGENT_VERSION,
        protocolVersion: PROTOCOL_VERSION,
        uptimeSeconds: Math.floor((Date.now() - startedAtMs) / 1000),
      },
      requestId
    );
  }

  // Real MCP Streamable HTTP endpoint
  if (pathname === '/mcp') {
    if (req.method === 'POST') return handleMcpPost(req, res);
    if (req.method === 'DELETE') {
      const auth = verifyClientAuth(req);
      if (!auth.ok) return sendError(res, auth.status, auth.code, auth.message, requestId);
      auth.client.record.status = 'disconnected';
      emitEvent('client.disconnected', auth.client.record, { clientId: auth.client.record.clientId });
      return sendOk(res, { disconnected: true }, requestId);
    }
    return sendError(res, 405, 'INVALID_REQUEST', 'Use POST /mcp for JSON-RPC 2.0 MCP requests.', requestId);
  }

  // All remaining /api/v1/* endpoints require operator auth (and CSRF for state changes)
  const isMutation = req.method === 'POST' || req.method === 'PATCH' || req.method === 'DELETE';
  const auth = verifyOperatorAuth(req, isMutation);
  if (!auth.ok) {
    return sendError(res, auth.status, auth.code, auth.message, requestId);
  }

  // SSE stream with Last-Event-ID replay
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
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        sseSubscribers.delete(res);
      }
    }, 15000);
    heartbeat.unref?.();

    req.on('close', () => {
      clearInterval(heartbeat);
      sseSubscribers.delete(res);
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/v1/system') {
    return sendOk(
      res,
      {
        hostname: os.hostname(),
        osName: process.platform === 'win32' ? 'Windows' : os.type(),
        osVersion: os.release(),
        buildNumber: process.version,
        architecture: process.arch === 'arm64' ? 'arm64' : 'x64',
        cpuModel: os.cpus()[0]?.model || 'Unknown CPU',
        cpuCores: os.cpus().length,
        cpuUsagePercent: 0,
        memoryTotalBytes: os.totalmem(),
        memoryUsedBytes: os.totalmem() - os.freemem(),
        uptimeSeconds: Math.floor(os.uptime()),
        agentVersion: AGENT_VERSION,
        agentStartedAt: startedAtIso,
        loopbackEndpoint: `http://${config.host}:${boundPort}`,
        detectedClients: Array.from(clients.values()).map((c) => c.record.displayName),
      },
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/storage/volumes') {
    return sendOk(
      res,
      canonicalRoots.map((r) => ({
        id: r.id,
        mountPoint: r.path,
        label: r.label,
        fileSystem: 'Local',
        totalBytes: 0,
        freeBytes: 0,
        readOnly: false,
        allowlisted: true,
        policyMode: 'confirm',
      })),
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/fs/list') {
    try {
      const requested = parsedUrl.searchParams.get('path') || '';
      const includeHidden = parsedUrl.searchParams.get('includeHidden') === 'true';
      const { resolved, root } = resolveAllowedPath(requested, canonicalRoots.map((r) => r.id));
      const dirents = fs.readdirSync(resolved, { withFileTypes: true });
      const entries = dirents
        .filter((d) => includeHidden || !d.name.startsWith('.'))
        .map((d) => {
          const full = path.join(resolved, d.name);
          let sizeBytes = 0;
          let modifiedAt = new Date().toISOString();
          try {
            const st = fs.lstatSync(full);
            sizeBytes = st.size;
            modifiedAt = st.mtime.toISOString();
          } catch {
            // Keep defaults
          }
          return {
            name: d.name,
            path: full,
            kind: d.isDirectory() ? 'directory' : d.isSymbolicLink() ? 'symlink' : 'file',
            sizeBytes,
            modifiedAt,
            hidden: d.name.startsWith('.'),
            readOnly: false,
          };
        });
      return sendOk(
        res,
        {
          path: resolved,
          parentPath: isInsideRoot(path.dirname(resolved), root.path) && path.dirname(resolved) !== resolved ? path.dirname(resolved) : null,
          entries,
          nextCursor: null,
          totalCount: entries.length,
        },
        requestId
      );
    } catch (err) {
      return sendError(res, err.code === 'PATH_OUTSIDE_ALLOWLIST' ? 403 : 400, err.code || 'INTERNAL_ERROR', err.message, requestId);
    }
  }

  if (req.method === 'POST' && pathname === '/api/v1/fs/open-location') {
    try {
      const body = await readJsonBody(req);
      const targetId = body?.targetId;
      const resolvedPath = resolveKnownConfigLocation(targetId);
      if (!resolvedPath) {
        return sendError(res, 400, 'INVALID_REQUEST', 'Unknown configuration location identifier.', requestId);
      }
      const folderToOpen = fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isDirectory()
        ? resolvedPath
        : path.dirname(resolvedPath);
      if (!fs.existsSync(folderToOpen)) {
        return sendOk(
          res,
          {
            supported: true,
            targetId,
            resolvedPath,
            opened: false,
            message: `Directory does not exist yet on this machine: ${folderToOpen}`,
          },
          requestId
        );
      }
      const opener = process.platform === 'win32' ? 'explorer.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open';
      const child = spawn(opener, [folderToOpen], { detached: true, stdio: 'ignore', shell: false });
      child.on('error', () => {
        // Headless environment may not have GUI opener
      });
      child.unref();
      appendAudit('info', 'operator', 'fs.open_location', folderToOpen, 'allowed', requestId);
      return sendOk(
        res,
        {
          supported: true,
          targetId,
          resolvedPath,
          opened: true,
          message: `Requested OS file manager for ${folderToOpen}`,
        },
        requestId
      );
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/identity') {
    return sendOk(res, buildServerIdentity(), requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/tools') {
    return sendOk(
      res,
      TOOLS.map(({ inputSchema, ...rest }) => rest),
      requestId
    );
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/resources') {
    return sendOk(res, RESOURCES, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/resources/read') {
    const uri = parsedUrl.searchParams.get('uri') || '';
    const resource = readMcpResourceByUri(uri);
    if (!resource) {
      return sendError(res, 404, 'NOT_FOUND', `Unknown MCP resource URI: ${uri}`, requestId);
    }
    return sendOk(res, resource, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/mcp/clients') {
    return sendOk(res, Array.from(clients.values()).map((c) => c.record), requestId);
  }

  if (req.method === 'POST' && pathname === '/api/v1/mcp/clients') {
    try {
      const body = await readJsonBody(req);
      const displayName = String(body?.displayName || '').trim();
      if (!displayName) return sendError(res, 400, 'INVALID_REQUEST', 'displayName is required.', requestId);
      const slug = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
      const clientId = `${slug}-${crypto.randomBytes(3).toString('hex')}`;
      const allowedCategories = Array.isArray(body?.allowedToolCategories)
        ? body.allowedToolCategories.filter((c) => ['system', 'filesystem', 'terminal', 'process', 'search'].includes(c))
        : ['system', 'filesystem'];
      const created = createDefaultClient({
        clientId,
        displayName,
        vendor: ['openai', 'anthropic', 'google', 'codex', 'custom'].includes(body?.vendor) ? body.vendor : 'custom',
        iconSlug: String(body?.iconSlug || 'mcp'),
        allowedToolCategories: allowedCategories.length ? allowedCategories : ['system'],
      });
      clients.set(clientId, created);
      appendAudit('info', 'operator', 'client.created', displayName, 'allowed', requestId);
      emitEvent('client.connected', created.record, { clientId });
      return sendOk(res, { client: created.record, issuedToken: created.issuedToken }, requestId, 201);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  const clientStatusMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/status$/);
  if (req.method === 'PATCH' && clientStatusMatch) {
    const clientId = decodeURIComponent(clientStatusMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const body = await readJsonBody(req);
    const nextStatus = body?.status;
    if (!['connected', 'idle', 'paused', 'revoked', 'disconnected'].includes(nextStatus)) {
      return sendError(res, 400, 'INVALID_REQUEST', 'Invalid client status.', requestId);
    }
    entry.record.status = nextStatus;
    appendAudit(nextStatus === 'revoked' ? 'warning' : 'info', 'operator', `client.status:${nextStatus}`, entry.record.displayName, 'allowed', requestId);
    emitEvent(nextStatus === 'disconnected' || nextStatus === 'revoked' ? 'client.disconnected' : 'client.connected', entry.record, { clientId });
    return sendOk(res, entry.record, requestId);
  }

  const clientRotateMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/rotate-token$/);
  if (req.method === 'POST' && clientRotateMatch) {
    const clientId = decodeURIComponent(clientRotateMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const newToken = randomToken(32);
    entry.tokenHash = sha256Hex(newToken);
    entry.issuedToken = newToken;
    entry.record.tokenFingerprint = makeFingerprint(newToken);
    entry.record.tokenExpiresAt = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
    if (entry.record.status === 'revoked') entry.record.status = 'idle';
    appendAudit('warning', 'operator', 'client.token_rotated', entry.record.displayName, 'allowed', requestId);
    return sendOk(res, { client: entry.record, issuedToken: newToken }, requestId);
  }

  const clientTestMatch = pathname.match(/^\/api\/v1\/mcp\/clients\/([^/]+)\/test$/);
  if (req.method === 'POST' && clientTestMatch) {
    const clientId = decodeURIComponent(clientTestMatch[1]);
    const entry = clients.get(clientId);
    if (!entry) return sendError(res, 404, 'NOT_FOUND', `Client "${clientId}" not found.`, requestId);
    const testStart = Date.now();
    const isRevoked = entry.record.status === 'revoked';
    const result = {
      clientId,
      checkedAt: new Date().toISOString(),
      reachable: true,
      authValid: !isRevoked,
      handshakeOk: !isRevoked,
      protocolVersion: !isRevoked ? PROTOCOL_VERSION : null,
      serverName: !isRevoked ? 'hostline-windows-agent' : null,
      toolsDiscovered: !isRevoked
        ? TOOLS.filter((t) => t.enabled && entry.record.allowedToolCategories.includes(t.category)).map((t) => t.name)
        : [],
      resourcesDiscovered: !isRevoked ? RESOURCES.map((r) => r.uri) : [],
      latencyMs: Math.max(1, Date.now() - testStart),
      ...(isRevoked ? { errorMessage: 'Client token is revoked. Rotate token before reconnecting.' } : {}),
    };
    entry.record.lastHeartbeatAt = result.checkedAt;
    emitEvent('mcp.client.tested', result, { clientId });
    appendAudit(isRevoked ? 'warning' : 'info', 'operator', 'mcp.client_test', entry.record.displayName, isRevoked ? 'blocked' : 'allowed', requestId);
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
    if (!active) {
      return sendError(res, 404, 'NOT_FOUND', `No active execution found for ${targetRequestId}.`, requestId);
    }
    active.abortController.abort();
    // Also cancel any pending approval belonging to this requestId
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
    const list = Array.from(approvals.values()).sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return sendOk(res, list, requestId);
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
      const body = await readJsonBody(req);
      const decision = body?.decision;
      if (decision !== 'approve' && decision !== 'deny') {
        return sendError(res, 400, 'INVALID_REQUEST', 'decision must be "approve" or "deny".', requestId);
      }
      const note = typeof body?.note === 'string' ? body.note.slice(0, 300) : undefined;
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
      pending.settle({
        approved: decision === 'approve',
        code: decision === 'approve' ? 'OK' : 'APPROVAL_DENIED',
        approval: reqObj,
      });
      return sendOk(res, reqObj, requestId);
    } catch (err) {
      return sendError(res, err.status || 400, err.code || 'INVALID_REQUEST', err.message, requestId);
    }
  }

  if (req.method === 'GET' && pathname === '/api/v1/security/policy') {
    return sendOk(res, { ...policy, port: boundPort }, requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/audit') {
    const limit = Math.max(1, Math.min(400, Number(parsedUrl.searchParams.get('limit') || 100)));
    return sendOk(res, auditEntries.slice(0, limit), requestId);
  }

  if (req.method === 'GET' && pathname === '/api/v1/logs') {
    const limit = Math.max(1, Math.min(300, Number(parsedUrl.searchParams.get('limit') || 150)));
    return sendOk(res, logEntries.slice(0, limit), requestId);
  }

  return sendError(res, 404, 'NOT_FOUND', `Route not found: ${req.method} ${pathname}`, requestId);
});

server.listen(config.port, config.host, () => {
  const addr = server.address();
  boundPort = typeof addr === 'object' && addr ? addr.port : config.port;
  policy.port = boundPort;

  const runtimeCredentials = {
    agentVersion: AGENT_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    baseUrl: `http://${config.host}:${boundPort}`,
    mcpEndpoint: `http://${config.host}:${boundPort}/mcp`,
    operatorToken,
    csrfToken,
    allowedRoots: canonicalRoots.map((r) => r.path),
    clientTokens: initialClientCredentials,
    generatedAt: startedAtIso,
  };

  try {
    fs.writeFileSync(credentialsFile, JSON.stringify(runtimeCredentials, null, 2), { mode: 0o600 });
  } catch (err) {
    recordLog('WARN', 'startup', `Could not write runtime credentials file: ${err.message}`);
  }

  recordLog('INFO', 'startup', `Hostline local MCP agent v${AGENT_VERSION} listening on http://${config.host}:${boundPort}`);
  appendAudit('info', 'agent', 'agent.started', `http://${config.host}:${boundPort}`, 'allowed', 'startup');

  if (!config.quiet) {
    console.log(`Hostline Local MCP Agent v${AGENT_VERSION}`);
    console.log(`  Dashboard API : http://${config.host}:${boundPort}/api/v1/health`);
    console.log(`  MCP Endpoint  : http://${config.host}:${boundPort}/mcp`);
    console.log(`  Allowlisted   : ${canonicalRoots.map((r) => r.path).join(', ')}`);
    console.log(`  Credentials   : ${credentialsFile} (mode 0600, contains operator & per-client tokens)`);
  }
});

function shutdown(signal) {
  recordLog('INFO', 'shutdown', `Received ${signal}; closing Hostline agent cleanly.`);
  for (const [aid, pending] of pendingApprovals.entries()) {
    const reqObj = approvals.get(aid);
    if (reqObj) {
      reqObj.status = 'cancelled';
      reqObj.decisionNote = 'Agent shut down.';
    }
    pending.settle({ approved: false, code: 'CANCELLED', approval: reqObj });
  }
  for (const sub of sseSubscribers) {
    try {
      sub.end();
    } catch {
      // Ignore
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref?.();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
