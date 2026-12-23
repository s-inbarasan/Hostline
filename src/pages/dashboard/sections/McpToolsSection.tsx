import { useState } from 'react';
import { Play, Search } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import type { McpToolDefinition, PermissionMode } from '../../../../packages/protocol';

const CATEGORIES: ('all' | McpToolDefinition['category'])[] = [
  'all',
  'filesystem',
  'search',
  'terminal',
  'process',
  'system',
];

export function McpToolsSection() {
  const { tools, toggleToolEnabled, updateToolPolicy, runSimulatedToolCall } = usePreview();
  const [category, setCategory] = useState<'all' | McpToolDefinition['category']>('all');
  const [search, setSearch] = useState('');

  const filtered = tools.filter((t) => {
    const matchCat = category === 'all' || t.category === category;
    const q = search.trim().toLowerCase();
    const matchQ = !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-semibold text-ink">MCP tool registry</h1>
        <p className="mt-0.5 text-xs text-ink-muted">
          Enable or disable tools, adjust default confirmation policy, and dispatch simulated test calls.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md border border-line bg-canvas p-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                category === cat ? 'bg-surface-subtle text-ink' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tools..."
            className="w-full rounded-md border border-line bg-canvas py-1.5 pr-3 pl-8 text-xs text-ink focus:border-accent focus:outline-none sm:w-56"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-line bg-canvas">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-line bg-surface text-ink-subtle">
              <tr>
                <th className="px-4 py-2.5 font-medium">Tool name</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Risk</th>
                <th className="px-4 py-2.5 font-medium">Policy</th>
                <th className="px-4 py-2.5 font-medium">Enabled</th>
                <th className="px-4 py-2.5 text-right font-medium">Simulate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((tool) => (
                <tr key={tool.name} className="hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <p className="font-mono font-medium text-ink">{tool.name}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{tool.description}</p>
                  </td>
                  <td className="px-4 py-3 capitalize text-ink-muted">{tool.category}</td>
                  <td className={`px-4 py-3 font-medium capitalize ${
                    tool.riskLevel === 'high' ? 'text-status-err' : tool.riskLevel === 'medium' ? 'text-status-warn' : 'text-ink-muted'
                  }`}>
                    {tool.riskLevel}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Policy for ${tool.name}`}
                      value={tool.defaultPolicy}
                      onChange={(e) => updateToolPolicy(tool.name, e.target.value as PermissionMode)}
                      className="rounded border border-line bg-surface px-2 py-1 text-xs text-ink"
                    >
                      <option value="allow">Allow</option>
                      <option value="confirm">Confirm</option>
                      <option value="deny">Deny</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={tool.enabled}
                      onClick={() => toggleToolEnabled(tool.name)}
                      className={`rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        tool.enabled
                          ? 'border-status-ok/40 bg-status-ok/10 text-status-ok'
                          : 'border-line bg-surface text-ink-subtle'
                      }`}
                    >
                      {tool.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => runSimulatedToolCall(tool.name)}
                      className="inline-flex items-center gap-1 rounded border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-ink hover:bg-surface"
                    >
                      <Play className="h-3 w-3" />
                      <span>Test</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-ink-subtle">
                    No tools match the active filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
