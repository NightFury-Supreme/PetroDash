'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Send, Loader2 } from 'lucide-react';
import { DRAWER_ACTION_BTN, DRAWER_INPUT } from './drawerTableStyles';
import { renderAnsiLine } from './ansiParser';

interface ServerConsoleTabProps {
  lines: string[];
  sendingCommand: boolean;
  actionsDisabled: boolean;
  canSendCommand?: boolean;
  onConnect: () => void;
  onSendCommand: (command: string) => Promise<boolean>;
}

export function ServerConsoleTab({
  lines,
  sendingCommand,
  actionsDisabled,
  canSendCommand = true,
  onConnect,
  onSendCommand,
}: ServerConsoleTabProps) {
  const t = useTranslations('ServerManage');
  const [command, setCommand] = useState('');
  const autoConnectedRef = useRef(false);
  const outputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (actionsDisabled) {
      autoConnectedRef.current = false;
      return;
    }
    if (!autoConnectedRef.current) {
      autoConnectedRef.current = true;
      onConnect();
    }
  }, [actionsDisabled, onConnect]);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim() || sendingCommand || actionsDisabled) return;
    const ok = await onSendCommand(command);
    if (ok) {
      setCommand('');
    }
  };

  return (
    <div className="flex w-full flex-col space-y-3">
      <div
        ref={outputRef}
        dir="ltr"
        className="h-[340px] sm:h-[460px] overflow-y-auto rounded-lg border border-foreground/[0.08] bg-[#0B0B0C] p-3 sm:p-4 font-mono text-xs leading-relaxed text-[#E5E7EB]"
      >
        {lines.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[#8E8E93]">
            {t('console.empty')}
          </div>
        ) : (
          lines.map((line, index) => (
            <div key={`${index}-${line.slice(0, 12)}`} className="whitespace-pre-wrap break-words">
              {renderAnsiLine(line)}
            </div>
          ))
        )}
      </div>

      {canSendCommand && (
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            dir="ltr"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            disabled={actionsDisabled || sendingCommand}
            placeholder={t('console.commandPlaceholder')}
            aria-label={t('console.commandPlaceholder')}
            className={`${DRAWER_INPUT} min-w-0 flex-1 font-mono`}
          />
          <button
            type="submit"
            disabled={actionsDisabled || sendingCommand || !command.trim()}
            className={`${DRAWER_ACTION_BTN} whitespace-nowrap`}
          >
            {sendingCommand ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            {t('console.send')}
          </button>
        </form>
      )}
    </div>
  );
}
