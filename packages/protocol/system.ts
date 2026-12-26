/**
 * System discovery, hardware telemetry, and storage volume metadata contracts.
 */

export interface SystemSnapshot {
  hostname: string;
  osName: string;
  osBuild: string;
  architecture: 'x64' | 'arm64';
  kernelVersion: string;
  cpuModel: string;
  cpuCoresLogical: number;
  cpuCoresPhysical: number | null;
  cpuUsagePercent: number | null;
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  uptimeSeconds: number;
  windowsUser: string;
  elevationState: 'standard' | 'elevated';
  agentVersion: string;
  detectedRuntimes: DetectedRuntime[];
  collectedAt: string;
  activeRequests?: number;
  queuedRequests?: number;
  maxConcurrentRequests?: number;
  maxQueuedRequests?: number;
  sleepTimeoutMinutes?: number | null;
}

export interface DetectedRuntime {
  id: string;
  name: string;
  version: string | null;
  executablePath: string | null;
  available: boolean;
  optional: boolean;
}

export interface StorageVolume {
  driveLetter: string;
  label: string;
  filesystem: 'NTFS' | 'ReFS' | 'exFAT' | 'FAT32' | 'Unknown';
  busType: 'NVMe' | 'SATA' | 'USB' | 'Virtual' | 'Fixed' | 'Unknown';
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  healthStatus: 'Healthy' | 'Warning' | 'Degraded' | 'Unknown';
  bitLockerEnabled: boolean | null;
  readSpeedMBps: number | null;
  writeSpeedMBps: number | null;
  allowlistedRootCount: number;
}

export type ToolInventoryCategory =
  | 'runtime'
  | 'package-manager'
  | 'vcs'
  | 'shell'
  | 'compiler'
  | 'sdk'
  | 'container'
  | 'media'
  | 'browser'
  | 'editor'
  | 'custom';

export type ToolInventorySource =
  | 'path'
  | 'registry'
  | 'program-files'
  | 'appdata'
  | 'env-var'
  | 'drive-scan'
  | 'well-known'
  | 'custom'
  | 'unavailable';

export interface ToolRegistryDefinition {
  id: string;
  displayName: string;
  category: ToolInventoryCategory;
  description: string;
  executables: string[];
  versionArgs?: string[];
  versionRegex?: string;
  envVars?: string[];
  windowsProgramFilesPaths?: string[];
  windowsLocalAppDataPaths?: string[];
  windowsAppDataPaths?: string[];
  windowsRegistryDisplayPatterns?: string[];
  requiredDependencies?: string[];
  capabilities?: string[];
  minVersion?: string;
  recommended?: boolean;
  custom?: boolean;
}

export interface DiscoveredToolRecord {
  id: string;
  displayName: string;
  category: ToolInventoryCategory;
  description: string;
  version: string | null;
  executablePath: string | null;
  allDetectedPaths: string[];
  source: ToolInventorySource;
  available: boolean;
  compatible: boolean;
  readinessState?: 'ready' | 'missing-dependency' | 'incompatible' | 'permission-required' | 'missing';
  missingDependencies?: string[];
  minVersion?: string;
  requiredDependencies: string[];
  capabilities: string[];
  usableByCurrentUser: boolean;
  requiresAdditionalPermissions: boolean;
  recommended: boolean;
  custom?: boolean;
  notes?: string;
}

export interface SkippedLocationRecord {
  path: string;
  reason: string;
  code: 'ACCESS_DENIED' | 'REPARSE_POINT' | 'NOT_FOUND' | 'IO_ERROR' | 'DEPTH_LIMIT';
  requiresElevation: boolean;
}

export interface InventoryDriveInfo {
  name: string;
  label: string;
  driveType: string;
  filesystem: string;
  totalBytes: number;
  freeBytes: number;
  accessible: boolean;
  skippedReason?: string;
}

export interface InventorySyncDiff {
  newlyInstalled: string[];
  updated: Array<{ id: string; displayName: string; from: string | null; to: string | null }>;
  missing: string[];
  unavailable: string[];
  alreadyAvailable: string[];
}

export interface InventoryScanState {
  scanId: string | null;
  status: 'idle' | 'scanning' | 'completed' | 'cancelled' | 'error' | 'interrupted';
  partial: boolean;
  stale: boolean;
  cacheRestored: boolean;
  elevationUsed: boolean;
  startedAt: string | null;
  completedAt: string | null;
  lastSyncedAt: string | null;
  progressPercent: number;
  currentPhase: string;
  drivesInspected: InventoryDriveInfo[];
  locationsScanned: number;
  skippedLocations: SkippedLocationRecord[];
  tools: DiscoveredToolRecord[];
  customRegistryLoaded: number;
  diff: InventorySyncDiff;
  errorMessage?: string;
}

export interface InstallationIdentity {
  version: string;
  installRoot: string;
  sourceDir: string | null;
  configDir: string;
  configFile: string;
  vaultFile: string;
  logsDir: string;
  controllerPath: string | null;
  shortcutPath: string | null;
  port: number;
}

