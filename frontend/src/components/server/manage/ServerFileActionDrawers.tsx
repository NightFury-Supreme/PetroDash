'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import {
  DRAWER_FOOTER_SECONDARY_BTN,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_PRIMARY_BTN,
} from './drawerTableStyles';

export type FileModalState =
  | { kind: 'mkdir' }
  | { kind: 'newfile' }
  | { kind: 'chmod'; name: string; mode: string }
  | { kind: 'pull' }
  | null;

interface ServerFileActionDrawersProps {
  modal: FileModalState;
  busy: boolean;
  onClose: () => void;
  onCreateFolder: (name: string) => Promise<void>;
  onCreateFile: (name: string) => Promise<void>;
  onChmod: (file: string, mode: string) => Promise<void>;
  onPull: (url: string, filename: string) => Promise<void>;
}

export function ServerFileActionDrawers({
  modal,
  busy,
  onClose,
  onCreateFolder,
  onCreateFile,
  onChmod,
  onPull,
}: ServerFileActionDrawersProps) {
  const t = useTranslations('ServerManage');
  const primaryInputId = useId();
  const extraInputId = useId();
  const [value, setValue] = useState(() =>
    modal?.kind === 'chmod' ? (modal.mode || '0644') : ''
  );
  const [extra, setExtra] = useState('');
  const [prevModal, setPrevModal] = useState<FileModalState>(modal);

  if (prevModal !== modal) {
    setPrevModal(modal);
    if (!modal) {
      setValue('');
      setExtra('');
    } else if (modal.kind === 'chmod') {
      setValue(modal.mode || '0644');
      setExtra('');
    } else {
      setValue('');
      setExtra('');
    }
  }

  const title = !modal
    ? ''
    : modal.kind === 'mkdir'
    ? t('files.newFolder')
    : modal.kind === 'newfile'
    ? t('files.newFile')
    : modal.kind === 'chmod'
    ? t('files.chmod')
    : t('files.pull');

  const label = !modal
    ? ''
    : modal.kind === 'mkdir'
    ? t('files.folderName')
    : modal.kind === 'newfile'
    ? t('files.fileName')
    : modal.kind === 'chmod'
    ? t('files.modeLabel')
    : t('files.urlLabel');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal || !value.trim() || busy) return;
    if (modal.kind === 'mkdir') await onCreateFolder(value.trim());
    else if (modal.kind === 'newfile') await onCreateFile(value.trim());
    else if (modal.kind === 'chmod') await onChmod(modal.name, value.trim());
    else if (modal.kind === 'pull') await onPull(value.trim(), extra.trim());
  };

  return (
    <Drawer
      isOpen={Boolean(modal)}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className={DRAWER_FOOTER_SECONDARY_BTN}
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            form="file-action-form"
            disabled={busy || !value.trim()}
            className={DRAWER_PRIMARY_BTN}
          >
            {busy && <Loader2 size={14} className="animate-spin shrink-0" />}
            {t('common.save')}
          </button>
        </div>
      }
    >
      <form id="file-action-form" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={primaryInputId} className={DRAWER_LABEL}>{label}</label>
          <input
            id={primaryInputId}
            type="text"
            dir="ltr"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={`${DRAWER_INPUT} font-mono`}
          />
        </div>
        {modal?.kind === 'pull' && (
          <div>
            <label htmlFor={extraInputId} className={DRAWER_LABEL}>{t('files.pullFilename')}</label>
            <input
              id={extraInputId}
              type="text"
              dir="ltr"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              className={`${DRAWER_INPUT} font-mono`}
            />
          </div>
        )}
      </form>
    </Drawer>
  );
}
