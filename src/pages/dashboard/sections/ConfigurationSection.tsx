import { useState } from 'react';
import { Check, Save } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';

export function ConfigurationSection() {
  const { configJson, saveConfigJson } = usePreview();
  const [draft, setDraft] = useState(configJson);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    const res = saveConfigJson(draft);
    if (!res.ok) {
      setError(res.error ?? 'Invalid JSON');
      setSaved(false);
      return;
    }
    setError(null);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">Configuration</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Preview editor for <code className="font-mono text-ink">%LOCALAPPDATA%\Hostline\config\agent.json</code>. Secrets remain sealed in DPAPI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft(configJson);
              setError(null);
            }}
            className="rounded-md border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover"
          >
            {saved ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saved ? 'Saved' : 'Validate & save'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-status-err/40 bg-status-err/10 px-4 py-2.5 font-mono text-xs text-status-err">
          JSON validation error: {error}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="border-b border-line bg-surface px-4 py-2 font-mono text-[11px] text-ink-subtle">
          agent.json (preview)
        </div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          spellCheck={false}
          rows={18}
          aria-label="Agent configuration JSON"
          className="hl-scroll w-full resize-y bg-canvas p-4 font-mono text-xs leading-relaxed text-ink focus:outline-none"
        />
      </div>
    </div>
  );
}
