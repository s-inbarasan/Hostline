import type { ComponentType } from 'react';
import { useParams } from 'react-router-dom';
import { PreviewProvider } from '../../services/PreviewContext';
import { DashboardLayout } from './DashboardLayout';
import { OverviewSection } from './sections/OverviewSection';
import { SystemDiscoverySection } from './sections/SystemDiscoverySection';
import { DrivesStorageSection } from './sections/DrivesStorageSection';
import { FilesystemSection } from './sections/FilesystemSection';
import { TerminalSection } from './sections/TerminalSection';
import { McpConnectionsSection } from './sections/McpConnectionsSection';
import { McpToolsSection } from './sections/McpToolsSection';
import { ClientsSection } from './sections/ClientsSection';
import { ProcessesSection } from './sections/ProcessesSection';
import { ActivitySection } from './sections/ActivitySection';
import { SecurityPermissionsSection } from './sections/SecurityPermissionsSection';
import { NetworkTunnelSection } from './sections/NetworkTunnelSection';
import { ConfigurationSection } from './sections/ConfigurationSection';
import { LogsDiagnosticsSection } from './sections/LogsDiagnosticsSection';
import { UpdatesMaintenanceSection } from './sections/UpdatesMaintenanceSection';
import { BackupUninstallSection } from './sections/BackupUninstallSection';

const SECTION_MAP: Record<string, ComponentType> = {
  overview: OverviewSection,
  system: SystemDiscoverySection,
  storage: DrivesStorageSection,
  filesystem: FilesystemSection,
  terminals: TerminalSection,
  'mcp-connections': McpConnectionsSection,
  tools: McpToolsSection,
  clients: ClientsSection,
  processes: ProcessesSection,
  activity: ActivitySection,
  security: SecurityPermissionsSection,
  network: NetworkTunnelSection,
  configuration: ConfigurationSection,
  logs: LogsDiagnosticsSection,
  updates: UpdatesMaintenanceSection,
  backup: BackupUninstallSection,
};

export function DashboardPage() {
  const { section } = useParams<{ section?: string }>();
  const activeKey = section && SECTION_MAP[section] ? section : 'overview';
  const ActiveSection = SECTION_MAP[activeKey];

  return (
    <PreviewProvider>
      <DashboardLayout activeSection={activeKey}>
        <ActiveSection />
      </DashboardLayout>
    </PreviewProvider>
  );
}
