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
  cpuCoresPhysical: number;
  cpuUsagePercent: number;
  memoryTotalBytes: number;
  memoryUsedBytes: number;
  uptimeSeconds: number;
  windowsUser: string;
  elevationState: 'standard' | 'elevated';
  agentVersion: string;
  detectedRuntimes: DetectedRuntime[];
  collectedAt: string;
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
  filesystem: 'NTFS' | 'ReFS' | 'exFAT' | 'FAT32';
  busType: 'NVMe' | 'SATA' | 'USB' | 'Virtual';
  totalBytes: number;
  usedBytes: number;
  freeBytes: number;
  healthStatus: 'Healthy' | 'Warning' | 'Degraded';
  bitLockerEnabled: boolean;
  readSpeedMBps: number;
  writeSpeedMBps: number;
  allowlistedRootCount: number;
}
