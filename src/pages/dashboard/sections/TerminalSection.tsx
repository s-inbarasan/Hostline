import { useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, X } from 'lucide-react';
import { usePreview } from '../../../services/PreviewContext';
import type { ShellKind } from '../../../../packages/protocol';
import { formatRelativeTime } from '../../../utils/format';

export function TerminalSection() {
  const { terminals, terminalLines, createTerminal, sendTerminalCommand, closeTerminal, clients } = usePreview();
  const [activeId, setActiveId] = useState(terminals[0]?.sessionId ?? '');
  const [input, setInput] = useState('');
  const [newShell, setNewShell] = useState<ShellKind>('pwsh');

  const activeSession = terminals.find((t) => t.sessionId === activeId) ?? terminals[0];
  const lines = activeSession ? terminalLines[activeSession.sessionId] ?? [] : [];

  const handleCreate = () => {
    const id = createTerminal(newShell, 'D:\\Projects');
    setActiveId(id);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeSession || !input.trim()) return;
    sendTerminalCommand(activeSession.sessionId, input);
    setInput('');
  };

  const ownerName = (ownerId: string | null) =>
    ownerId ? clients.find((c) => c.clientId === ownerId)?.displayName ?? ownerId : 'Local operator';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-ink">Terminal sessions</h1>
          <p className="mt-0.5 text-xs text-ink-muted">
            Independent simulated PowerShell and CMD buffers. No real host commands are executed.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={newShell}
            onChange={(e) => setNewShell(e.target.value as ShellKind)}
            aria-label="Shell kind"
            className="rounded-md border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink"
          >
            <option value="pwsh">PowerShell 7</option>
            <option value="powershell">Windows PowerShell</option>
            <option value="cmd">Command Prompt</option>
          </select>
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-canvas hover:bg-accent-hover whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New session</span>
          </button>
        </div>
      </div>

      {/* Session Tabs */}
      <div className="hl-scroll flex flex-nowrap items-center gap-1 overflow-x-auto border-b border-line pb-2">
        {terminals.map((term) => {
          const isActive = activeSession?.sessionId === term.sessionId;
          return (
            <div
              key={term.sessionId}
              className={`inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-1.5 text-xs ${
                isActive
                  ? 'border-line-strong bg-canvas font-medium text-ink'
                  : 'border-transparent text-ink-muted hover:bg-canvas/60 hover:text-ink'
              }`}
            >
              <button type="button" onClick={() => setActiveId(term.sessionId)} className="whitespace-nowrap">
                {term.title} <span className="font-mono text-[10px] text-ink-subtle">PID {term.pid}</span>
              </button>
              <button
                type="button"
                onClick={() => closeTerminal(term.sessionId)}
                aria-label={`Close ${term.title}`}
                className="text-ink-subtle hover:text-status-err"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </div>

      {activeSession ? (
        <div className="overflow-hidden rounded-lg border border-line bg-[#0f1115] text-[#e5e7eb]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22262e] bg-[#16191f] px-4 py-2 font-mono text-[11px] text-[#9ca3af]">
            <span>
              {activeSession.shell} · {activeSession.cwd} · PID {activeSession.pid}
            </span>
            <span>
              Owner: {ownerName(activeSession.ownerClientId)} · Last activity {formatRelativeTime(activeSession.lastActivityAt)}
            </span>
          </div>

          <div className="hl-scroll-dark h-[300px] overflow-y-auto p-3.5 font-mono text-xs leading-relaxed sm:h-[380px] sm:p-4">
            {lines.length === 0 ? (
              <p className="text-[#6b7280]">Buffer cleared. Type &quot;help&quot; for sample commands.</p>
            ) : (
              lines.map((line, i) => (
                <div key={i} className="whitespace-pre-wrap break-all">
                  {line || '\u00A0'}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-[#22262e] bg-[#16191f] px-4 py-2.5">
            <span className="shrink-0 font-mono text-xs text-[#60a5fa]">
              {activeSession.shell === 'cmd' ? '>' : 'PS>'}
            </span>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Try "help", "dir", "git status", "netstat", or "clear"...'
              className="w-full bg-transparent font-mono text-xs text-[#f3f4f6] placeholder:text-[#6b7280] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded border border-[#323844] bg-[#22262e] px-3 py-1 text-xs font-medium text-[#f3f4f6] hover:bg-[#2c313b] whitespace-nowrap shrink-0"
            >
              Send
            </button>
          </form>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-canvas p-10 text-center">
          <p className="text-sm text-ink-muted">No open terminal sessions.</p>
          <button
            type="button"
            onClick={handleCreate}
            className="mt-4 rounded-md bg-accent px-4 py-2 text-xs font-medium text-canvas hover:bg-accent-hover"
          >
            Create first session
          </button>
        </div>
      )}
    </div>
  );
}
