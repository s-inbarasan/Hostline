import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUp, File, Folder, Plus, Search, Trash2 } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import { PREVIEW_FILE_CONTENTS, PREVIEW_FILES } from '../../../data/previewData';
import { formatBytes, formatRelativeTime } from '../../../utils/format';
import { ConfirmDialog } from '../../../components/ConfirmDialog';

function isPathWithinRoot(candidate: string, root: string) {
  const normalizedCandidate = candidate.replace(/\//g, '\\\\').replace(/\\+$/, '').toLowerCase();
  const normalizedRoot = root.replace(/\//g, '\\\\').replace(/\\+$/, '').toLowerCase();
  return normalizedCandidate === normalizedRoot || normalizedCandidate.startsWith(`${normalizedRoot}\\`);
}

export function FilesystemSection() {
  const { roots, addRoot, removeRoot, toggleRootAccess } = usePreview();
  const [currentPath, setCurrentPath] = useState(roots[0]?.path ?? 'D:\\Projects');
  const [selectedFile, setSelectedFile] = useState<string | null>('D:\\Projects\\ledger-api\\package.json');
  const [search, setSearch] = useState('');
  const [newPath, setNewPath] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newAccess, setNewAccess] = useState<'read-only' | 'read-write'>('read-only');
  const [rootToDelete, setRootToDelete] = useState<string | null>(null);

  const entries = (PREVIEW_FILES[currentPath] ?? []).filter((e) =>
    e.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const parentPath = (() => {
    const isRoot = roots.some((r) => r.path === currentPath);
    if (isRoot) return null;
    const parts = currentPath.split('\\');
    if (parts.length <= 2) return null;
    return parts.slice(0, -1).join('\\');
  })();

  const handleAddRoot = (e: FormEvent) => {
    e.preventDefault();
    if (!newPath.trim()) return;
    addRoot(newPath, newLabel, newAccess);
    setNewPath('');
    setNewLabel('');
  };

  const previewText =
    selectedFile && PREVIEW_FILE_CONTENTS[selectedFile]
      ? PREVIEW_FILE_CONTENTS[selectedFile]
      : selectedFile
        ? `// Sample preview content unavailable for ${selectedFile}.\n// In production, content streams from GET /api/v1/fs/read within allowlisted roots.`
        : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">Filesystem explorer</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Access is strictly bounded to approved allowlist roots. Canonical paths are verified on every request.
        </p>
      </div>

      {/* Allowlist Root Manager */}
      <div className="rounded-lg border border-line bg-canvas p-5">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <h2 className="font-display text-sm font-semibold text-ink">Approved directory roots</h2>
          <form onSubmit={handleAddRoot} className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <input
              type="text"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="D:\Labs\sandbox"
              className="w-full rounded-md border border-line bg-surface px-2.5 py-2 font-mono text-xs text-ink focus:border-accent focus:outline-none sm:w-44 sm:py-1.5"
            />
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label"
              className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-xs text-ink focus:border-accent focus:outline-none sm:w-32 sm:py-1.5"
            />
            <div className="flex items-center gap-2">
              <select
                value={newAccess}
                onChange={(e) => setNewAccess(e.target.value as 'read-only' | 'read-write')}
                className="flex-1 rounded-md border border-line bg-surface px-2.5 py-2 text-xs text-ink sm:flex-none sm:py-1.5"
              >
                <option value="read-only">Read-only</option>
                <option value="read-write">Read-write</option>
              </select>
              <button
                type="submit"
                className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-canvas hover:opacity-90 whitespace-nowrap shrink-0 sm:min-h-0"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add root</span>
              </button>
            </div>
          </form>
        </div>

        <div className="mt-4 divide-y divide-line border-t border-line">
          {roots.length === 0 ? (
            <p className="py-4 text-xs text-ink-subtle">No directories are allowlisted. External clients cannot read any files.</p>
          ) : (
            roots.map((root) => (
              <div key={root.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <button
                  type="button"
                  onClick={() => setCurrentPath(root.path)}
                  className={`text-left hover:text-accent ${isPathWithinRoot(currentPath, root.path) ? 'font-semibold text-accent' : 'text-ink'}`}
                >
                  <span className="font-mono">{root.path}</span>
                  <span className="ml-2 text-ink-subtle">{root.label}</span>
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleRootAccess(root.id)}
                    className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink hover:border-line-strong"
                  >
                    {root.access}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRootToDelete(root.id)}
                    aria-label={`Remove ${root.path}`}
                    className="text-ink-subtle hover:text-status-err"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Browser + Inspector Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-line bg-canvas lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                disabled={!parentPath}
                onClick={() => parentPath && setCurrentPath(parentPath)}
                aria-label="Go to parent directory"
                className="rounded border border-line bg-canvas p-1 text-ink-muted hover:text-ink disabled:opacity-40"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <span className="truncate font-mono text-xs text-ink">{currentPath}</span>
            </div>
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2 text-ink-subtle" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter entries..."
                className="w-full rounded border border-line bg-canvas py-1.5 pr-2 pl-7 text-xs text-ink focus:border-accent focus:outline-none sm:w-40 sm:py-1"
              />
            </div>
          </div>

          <div className="divide-y divide-line text-xs">
            {entries.length === 0 ? (
              <div className="p-8 text-center text-ink-subtle">
                No sample entries match this view or directory path.
              </div>
            ) : (
              entries.map((entry) => (
                <button
                  key={entry.path}
                  type="button"
                  onClick={() => {
                    if (entry.kind === 'directory') {
                      if (PREVIEW_FILES[entry.path]) setCurrentPath(entry.path);
                    } else {
                      setSelectedFile(entry.path);
                    }
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-surface ${
                    selectedFile === entry.path ? 'bg-accent-soft/60' : ''
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {entry.kind === 'directory' ? (
                      <Folder className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.75} />
                    ) : (
                      <File className="h-3.5 w-3.5 shrink-0 text-ink-subtle" strokeWidth={1.75} />
                    )}
                    <span className="truncate font-mono text-ink">{entry.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-4 text-[11px] text-ink-subtle tabular-nums">
                    <span>{entry.kind === 'directory' ? 'Folder' : formatBytes(entry.sizeBytes)}</span>
                    <span className="hidden sm:inline">{formatRelativeTime(entry.modifiedAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-line bg-canvas lg:col-span-5">
          <div className="border-b border-line bg-surface px-4 py-2.5">
            <p className="truncate font-mono text-xs text-ink">
              {selectedFile ?? 'Select a file to inspect'}
            </p>
          </div>
          <pre className="hl-scroll max-h-96 overflow-auto p-4 font-mono text-xs leading-relaxed text-ink">
            {previewText ?? 'No file selected.'}
          </pre>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(rootToDelete)}
        title="Remove allowlisted root?"
        description="Connected AI clients will immediately lose access to files under this directory in the preview environment."
        detailText={roots.find((r) => r.id === rootToDelete)?.path}
        confirmLabel="Remove root"
        destructive
        onCancel={() => setRootToDelete(null)}
        onConfirm={() => {
          if (rootToDelete) removeRoot(rootToDelete);
          setRootToDelete(null);
        }}
      />
    </div>
  );
}
