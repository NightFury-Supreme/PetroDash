import React, { useId, useState } from 'react';
import { useTranslations } from 'next-intl';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { useToast } from "@/components/ui/ToastProvider";
import { Drawer } from '@/components/ui/Drawer';

export function DeleteAccountDrawer({
  isOpen,
  onClose,
  onConfirm,
  loginMethod,
  hasPassword,
  tfaEnabled,
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (password?: string, tfaCode?: string, confirmation?: string) => Promise<void>;
  loginMethod?: string;
  hasPassword?: boolean;
  tfaEnabled?: boolean;
}) {
  const t = useTranslations('Profile');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const passwordId = useId();
  const tfaId = useId();
  const phraseId = useId();
  const isPasswordRequired = hasPassword ?? loginMethod === 'email';
  const [password, setPassword] = useState('');
  const [tfaCode, setTfaCode] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { showError, showSuccess } = useToast();

  const handleClose = () => {
    onClose();
    setPassword('');
    setTfaCode('');
    setConfirmPhrase('');
    setUseBackupCode(false);
  };

  const handleDelete = async () => {
    setIsLoading(true);
    try {
      await onConfirm(password, tfaCode, 'delete my account');
      showSuccess(t('accountDeletedSuccess'));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('error')));
      setIsLoading(false);
    }
  };

  const phraseMatches = confirmPhrase.trim().toLowerCase() === t('deleteMyAccount').trim().toLowerCase();
  const tfaInvalid = Boolean(tfaEnabled && (useBackupCode ? tfaCode.length !== 8 : tfaCode.length !== 6));
  const deleteDisabled = isLoading || !phraseMatches || (isPasswordRequired && !password) || tfaInvalid;

  return (
    <Drawer isOpen={isOpen} onClose={handleClose} title={t('deleteAccount')} subtitle={t('deleteAccountDesc')} icon={<AlertTriangle className="text-red-500" size={20} />}>
      <div className="grid gap-6 mt-2">
        <div className="border-s-2 border-red-500 ps-4 py-1">
          <div className="flex items-center gap-2 text-red-500 mb-2.5">
            <AlertTriangle size={15} className="shrink-0" />
            <span className="text-[13px] font-medium uppercase tracking-wider">{t('deleteIrreversible')}</span>
          </div>
          <ul className="space-y-2.5">
            <li className="flex items-start gap-2.5 text-[13px] text-fg-muted leading-relaxed">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('deleteWarning1')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-[13px] text-fg-muted leading-relaxed">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('deleteWarning2')}</span>
            </li>
            <li className="flex items-start gap-2.5 text-[13px] text-fg-muted leading-relaxed">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-red-500" />
              <span>{t('deleteWarning3')}</span>
            </li>
          </ul>
        </div>

        {isPasswordRequired && (
          <div>
            <label htmlFor={passwordId} className="block text-[11px] uppercase tracking-wider text-fg-dim mb-2 font-medium">{t('confirmPassword')}</label>
            <input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isLoading}
              className="w-full h-11 rounded-lg border border-line bg-surface-4 px-4 text-[13px] text-foreground outline-none focus:border-red-500/50 transition-colors disabled:opacity-50"
              placeholder={t('placeholderPassword')}
            />
          </div>
        )}

        {tfaEnabled && (
          <div>
            <div className="flex justify-between items-end mb-2">
              <label htmlFor={tfaId} className="block text-[11px] uppercase tracking-wider text-fg-dim font-medium">{useBackupCode ? t('backupCode') : t('tfaCode')}</label>
              <button type="button" onClick={() => { setUseBackupCode(!useBackupCode); setTfaCode(''); }} className="text-[12px] font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors">
                {useBackupCode ? t('use2faCode') : t('useBackupCode')}
              </button>
            </div>
            <input
              id={tfaId}
              type="text"
              autoComplete="one-time-code"
              maxLength={useBackupCode ? 8 : 6}
              value={tfaCode}
              onChange={(e) => setTfaCode(e.target.value.replace(useBackupCode ? /[^0-9a-fA-F]/g : /\D/g, ''))}
              disabled={isLoading}
              className="w-full h-11 rounded-lg border border-line bg-surface-4 px-4 text-[14px] text-foreground outline-none focus:border-red-500/50 transition-colors tracking-[0.2em] font-mono text-center disabled:opacity-50"
              placeholder={useBackupCode ? t('placeholderBackup') : t('placeholder123456')}
            />
          </div>
        )}

        <div className="pt-6 border-t border-foreground/[0.06]">
          <label htmlFor={phraseId} className="block text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted mb-2">{t('typeDeleteAccount')}</label>
          <div className="flex overflow-hidden rounded-lg border border-line-subtle bg-surface-4 focus-within:border-red-500 transition-colors">
            <input
              id={phraseId}
              type="text"
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              disabled={isLoading}
              className="min-w-0 flex-1 bg-transparent px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-fg-subtle font-mono disabled:opacity-50"
              placeholder={t('deleteMyAccount')}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleteDisabled}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium transition-colors disabled:cursor-not-allowed ${
              deleteDisabled ? 'bg-surface-highest text-fg-dim' :
              'bg-red-500 hover:bg-red-600 text-white'
            }`}
          >
            {isLoading ? <span className="h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" /> : <Trash2 size={14} className="shrink-0" />}
            {t('deleteAccountButton')}
          </button>
        </div>
      </div>
    </Drawer>
  );
}
