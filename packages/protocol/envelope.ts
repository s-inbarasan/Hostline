/**
 * Shared RPC/HTTP envelope, request correlation, and structured error contracts
 * for communication between the Hostline web dashboard and the native Windows agent.
 */

export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'AUTH_REVOKED'
  | 'AUTH_EXPIRED'
  | 'CSRF_INVALID'
  | 'ORIGIN_REJECTED'
  | 'PERMISSION_DENIED'
  | 'PATH_OUTSIDE_ALLOWLIST'
  | 'SYMLINK_FORBIDDEN'
  | 'COMMAND_POLICY_BLOCKED'
  | 'EXECUTABLE_NOT_ALLOWLISTED'
  | 'CONFIRMATION_REQUIRED'
  | 'APPROVAL_DENIED'
  | 'APPROVAL_TIMEOUT'
  | 'CANCELLED'
  | 'CLIENT_QUEUE_FULL'
  | 'SESSION_NOT_FOUND'
  | 'PROCESS_NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'NOT_FOUND'
  | 'TIMEOUT'
  | 'CONFLICT'
  | 'SCAN_ALREADY_RUNNING'
  | 'SCAN_NOT_RUNNING'
  | 'INTERNAL_ERROR'
  | 'AGENT_OFFLINE'
  | 'RATE_LIMITED'
  | 'ROOT_READ_ONLY'
  | 'DELETE_DISABLED';

export interface StructuredError {
  code: ErrorCode;
  message: string;
  requestId: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

export interface ApiResponse<T> {
  ok: true;
  requestId: string;
  timestamp: string;
  data: T;
}

export interface ApiErrorResponse {
  ok: false;
  requestId: string;
  timestamp: string;
  error: StructuredError;
}

export type ResultEnvelope<T> = ApiResponse<T> | ApiErrorResponse;

export type ConnectionState = 'online' | 'offline' | 'reconnecting' | 'error';

export type AgentEventType =
  | 'health.tick'
  | 'process.updated'
  | 'process.terminated'
  | 'terminal.output'
  | 'terminal.exit'
  | 'mcp.tool_call.started'
  | 'mcp.tool_call.completed'
  | 'mcp.tool_call.cancelled'
  | 'mcp.client.tested'
  | 'approval.requested'
  | 'approval.resolved'
  | 'policy.updated'
  | 'roots.updated'
  | 'tunnel.updated'
  | 'config.updated'
  | 'client.connected'
  | 'client.disconnected'
  | 'audit.appended'
  | 'error.raised'
  | 'network.changed'
  | 'inventory.scan.started'
  | 'inventory.scan.progress'
  | 'inventory.scan.completed'
  | 'inventory.scan.cancelled'
  | 'inventory.scan.failed'
  | 'inventory.synced';

export interface AgentEvent<TPayload = unknown> {
  eventId: string;
  type: AgentEventType;
  timestamp: string;
  clientId?: string;
  sessionId?: string;
  payload: TPayload;
}
