import { useNavigate, useParams } from 'react-router-dom';
import { BRAND } from '../../config/brand';
import { PreviewProvider, usePreview } from '../../services/PreviewContext';
import { DashboardLayout } from './DashboardLayout';
import { UnifiedDashboardViews, normalizeSectionSlug } from './UnifiedDashboardViews';

function PreviewDashboardInner({ sectionSlug }: { sectionSlug?: string }) {
  const navigate = useNavigate();
  const preview = usePreview();
  const activeSection = normalizeSectionSlug(sectionSlug);

  return (
    <DashboardLayout activeSection={activeSection}>
      <UnifiedDashboardViews
        mode="preview"
        activeSection={activeSection}
        onNavigate={(next) => navigate(next === 'home' ? '/html-dev' : `/html-dev/${next}`)}
        baseUrl={`http://${BRAND.loopbackHost}:${BRAND.defaultPort}`}
        identity={null}
        installation={preview.installation}
        system={preview.system}
        volumes={preview.volumes}
        inventory={preview.inventory}
        clients={preview.clients}
        tools={preview.tools}
        resources={[]}
        approvals={preview.approvals}
        toolCalls={preview.toolCalls}
        policy={preview.policy}
        network={preview.network}
        roots={preview.roots}
        processes={preview.processes}
        audit={preview.audit}
        logs={preview.logs}
        connectionTests={preview.connectionTests}
        configJson={preview.configJson}
        onDecideApproval={preview.decideApproval}
        onSimulateApproval={preview.simulateApprovalRequest}
        onTestClient={preview.testClientConnection}
        onCreateClient={preview.createClient}
        onRotateClientToken={preview.rotateClientToken}
        onUpdateClientStatus={preview.updateClientStatus}
        onOpenLocation={() =>
          preview.pushNotice(
            'info',
            'Preview sandbox cannot open folders on your computer. Connect your live local agent at /live.'
          )
        }
        onBrowseDirectory={preview.browseDirectory}
        onSimulateConcurrencyBurst={preview.simulateConcurrencyBurst}
        onSimulateWriteCheck={preview.simulateWriteCheck}
        onCancelToolCall={preview.cancelToolCall}
        onScanAndSync={(opts) => preview.startInventoryScan(opts)}
        onCancelScan={preview.cancelInventoryScan}
        onAddRoot={preview.addRoot}
        onRemoveRoot={preview.removeRoot}
        onToggleRootAccess={preview.toggleRootAccess}
        onToggleRootDelete={preview.toggleRootDelete}
        onTerminateProcess={preview.terminateProcess}
        onUpdatePolicy={preview.updatePolicy}
        onUpdateNetwork={preview.updateNetwork}
        onStartTunnel={preview.startTunnel}
        onStopTunnel={preview.stopTunnel}
        onSaveConfigJson={preview.saveConfigJson}
      />
    </DashboardLayout>
  );
}

export function DashboardPage() {
  const { section } = useParams<{ section?: string }>();
  return (
    <PreviewProvider>
      <PreviewDashboardInner sectionSlug={section} />
    </PreviewProvider>
  );
}
