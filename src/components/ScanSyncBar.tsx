import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import type { InventoryScanState } from '../../packages/protocol';

interface ScanSyncButtonProps {
  inventory: InventoryScanState | null;
  disabled?: boolean;
  onScanAndSync: () => void | Promise<void>;
  onCancelScan: () => void | Promise<void>;
}

export function ScanSyncHeaderControl({
  inventory,
  disabled,
  onScanAndSync,
  onCancelScan,
}: ScanSyncButtonProps) {
  const isScanning = inventory?.status === 'scanning';

  if (isScanning) {
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="hidden items-center gap-1.5 rounded-[5px] border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink sm:inline-flex tabular-nums">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-ink-muted" strokeWidth={2} />
          <span>Scanning {inventory.progressPercent}%</span>
        </span>
        <button
          type="button"
          onClick={() => void onCancelScan()}
          className="hl-btn-secondary hl-btn-sm"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>Cancel</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => void onScanAndSync()}
      title="Scan drives, PATH, Program Files, and Windows Registry to sync installed tools"
      className="hl-btn-secondary hl-btn-sm px-2.5 sm:px-3.5"
    >
      <RefreshCw className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} />
      <span className="sm:hidden">Scan</span>
      <span className="hidden sm:inline">
        {inventory?.stale ? 'Scan & Sync (Stale)' : 'Scan & Sync'}
      </span>
    </button>
  );
}

interface ScanSyncBannerProps {
  inventory: InventoryScanState | null;
  onScanAndSync: () => void | Promise<void>;
  onElevatedScan?: () => void | Promise<void>;
  onOpenToolsTab?: () => void;
}

export function ScanSyncBanner({
  inventory,
  onScanAndSync,
  onElevatedScan,
  onOpenToolsTab,
}: ScanSyncBannerProps) {
  if (!inventory) return null;

  const isScanning = inventory.status === 'scanning';
  const showInterrupted = inventory.status === 'interrupted' || inventory.status === 'cancelled';
  const showError = inventory.status === 'error';
  const showStale = !isScanning && inventory.stale;
  const showPartial = !isScanning && inventory.partial && inventory.skippedLocations.length > 0;

  if (!isScanning && !showInterrupted && !showError && !showStale) {
    return null;
  }

  return (
    <div className="border-b border-line bg-canvas px-3 py-2.5 text-xs sm:px-4 lg:px-6">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {isScanning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-ink-muted" strokeWidth={2} />
          ) : showError ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-status-err" strokeWidth={1.75} />
          ) : showInterrupted || showStale ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-status-warn" strokeWidth={1.75} />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-status-ok" strokeWidth={1.75} />
          )}

          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {isScanning
                ? inventory.currentPhase || 'Scanning workstation...'
                : showError
                  ? inventory.errorMessage || 'Last system scan failed.'
                  : inventory.status === 'interrupted'
                    ? 'Previous tool scan was interrupted before completion.'
                    : inventory.status === 'cancelled'
                      ? 'System scan was cancelled. Cached inventory remains visible.'
                      : 'Tool inventory may be out of date (>24h since last Scan & Sync).'}
            </p>
            {isScanning && (
              <div className="mt-1.5 h-1.5 w-48 overflow-hidden rounded-[2px] bg-surface-subtle sm:w-64">
                <div
                  className="h-full bg-ink transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(8, inventory.progressPercent))}%` }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showPartial && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-status-warn">
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
              {inventory.skippedLocations.length} folder(s) skipped (permissions)
            </span>
          )}
          {!isScanning && (
            <button
              type="button"
              onClick={() => void onScanAndSync()}
              className="hl-btn-secondary hl-btn-sm"
            >
              Rescan now
            </button>
          )}
          {showPartial && onElevatedScan && (
            <button
              type="button"
              onClick={() => void onElevatedScan()}
              className="hl-btn-secondary hl-btn-sm"
            >
              Scan with elevation (UAC)
            </button>
          )}
          {onOpenToolsTab && (
            <button
              type="button"
              onClick={onOpenToolsTab}
              className="hl-link-glide text-xs font-medium text-ink-muted hover:text-ink whitespace-nowrap"
            >
              View Tools →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
