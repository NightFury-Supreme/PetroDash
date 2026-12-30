'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Edit2, Loader2, SlidersHorizontal } from 'lucide-react';
import { EmptyState } from '@/components/ui/EmptyState';
import { SelectDropdown } from '@/components/ui/SelectDropdown';
import { useToast } from '@/components/ui/ToastProvider';
import { serverManageRequest } from '@/hooks/server/manage';
import type { ServerClientDetails, ServerManageMode, ServerStartup } from '@/hooks/server/manage';
import { hasServerPermission } from './subuserPermissions';
import {
  DRAWER_ACTION_BTN,
  DRAWER_INPUT,
  DRAWER_LABEL,
  DRAWER_SECONDARY_BTN,
  DRAWER_SELECT_BTN,
} from './drawerTableStyles';

interface ServerStartupTabProps {
  mode: ServerManageMode;
  serverId: string;
  details: ServerClientDetails;
  actionsDisabled: boolean;
  onRefreshDetails: () => Promise<void>;
}

export function ServerStartupTab({
  mode,
  serverId,
  details,
  actionsDisabled,
  onRefreshDetails,
}: ServerStartupTabProps) {
  const t = useTranslations('ServerManage');
  const tCommon = useTranslations('Common');
  const { showError, showSuccess } = useToast();
  const [startup, setStartup] = useState<ServerStartup | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const canUpdateVar = hasServerPermission(details.access, 'startup.update');
  const canChangeImage = hasServerPermission(details.access, 'startup.docker-image');
  const targetKey = `${mode}:${serverId}`;
  const [prevKey, setPrevKey] = useState(targetKey);
  if (prevKey !== targetKey) { setPrevKey(targetKey); setLoading(true); }

  const loadStartup = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await serverManageRequest<ServerStartup>(mode, serverId, '/startup');
      setStartup(data);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [mode, serverId, showError]);

  useEffect(() => {
    let active = true;
    serverManageRequest<ServerStartup>(mode, serverId, '/startup')
      .then((data) => { if (active) setStartup(data); })
      .catch((err) => { if (active) showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [mode, serverId, showError]);

  const startEdit = (key: string, currentValue: string) => {
    setEditingKey(key);
    setDraftValue(currentValue);
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setDraftValue('');
  };

  const handleImageChange = async (image: string) => {
    try {
      await serverManageRequest(mode, serverId, '/settings/docker-image', {
        method: 'PUT',
        body: JSON.stringify({ dockerImage: image }),
      });
      showSuccess(t('startup.imageUpdated'));
      await onRefreshDetails();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    }
  };

  const handleSaveVariable = async (e: React.FormEvent, key: string) => {
    e.preventDefault();
    setSavingKey(key);
    try {
      await serverManageRequest(mode, serverId, '/startup/variable', {
        method: 'PUT',
        body: JSON.stringify({ key, value: draftValue }),
      });
      showSuccess(t('startup.saved'));
      cancelEdit();
      await loadStartup(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'ERR_CLIENT_API_FAILED');
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return <div className="py-14 text-center text-fg-dim"><Loader2 size={20} className="mx-auto animate-spin" /></div>;
  }

  const imageOptions = Object.entries(startup?.dockerImages || {}).map(([label, image]) => ({
    value: image,
    label,
  }));

  const fieldClass = `${DRAWER_INPUT} font-mono`;

  return (
    <div className="space-y-8 font-sans">
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-foreground">{t('startup.title')}</h2>

        <div>
          <span className={DRAWER_LABEL}>{t('startup.command')}</span>
          <pre dir="ltr" className="overflow-x-auto rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-3 font-mono text-xs text-fg-secondary">
            {startup?.startupCommand || details.invocation}
          </pre>
        </div>

        <div>
          <span className={DRAWER_LABEL}>{t('startup.dockerImage')}</span>
          {imageOptions.length > 0 ? (
            <SelectDropdown
              value={details.dockerImage}
              options={imageOptions}
              onChange={handleImageChange}
              disabled={actionsDisabled || !canChangeImage}
              className="w-full"
              buttonClassName={DRAWER_SELECT_BTN}
            />
          ) : (
            <div dir="ltr" className={`${fieldClass} flex items-center truncate text-xs`}>
              {details.dockerImage}
            </div>
          )}
        </div>
      </section>

      <section className="border-t border-foreground/[0.06] pt-6">
        <h2 className="text-base font-semibold text-foreground">{t('startup.variables')}</h2>

        <div className="mt-5 space-y-5">
          {!startup?.variables.length ? (
            <EmptyState icon={SlidersHorizontal} title={t('startup.empty')} className="py-10" />
          ) : (
            startup.variables.map((v) => {
              const currentValue = v.serverValue ?? v.defaultValue ?? '';
              const isEditing = editingKey === v.envVariable;
              const isSaving = savingKey === v.envVariable;

              return (
                <div key={v.envVariable}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-fg-secondary">{v.name}</span>
                    {!v.isEditable && (
                      <span className="rounded bg-foreground/[0.04] px-2 py-0.5 text-[10px] text-fg-dim">
                        {t('startup.readOnly')}
                      </span>
                    )}
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => void handleSaveVariable(e, v.envVariable)}
                      className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
                    >
                      <input
                        type="text"
                        dir="ltr"
                        autoFocus
                        disabled={isSaving}
                        aria-label={v.name || v.envVariable}
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            cancelEdit();
                          }
                        }}
                        className={`${fieldClass} min-w-0 flex-1`}
                      />
                      <button
                        type="submit"
                        disabled={isSaving}
                        className={DRAWER_ACTION_BTN}
                      >
                        {isSaving && <Loader2 size={13} className="animate-spin" />}
                        {t('common.save')}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={cancelEdit}
                        className={DRAWER_SECONDARY_BTN}
                      >
                        {t('common.cancel')}
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                      <div
                        dir="ltr"
                        title={v.envVariable}
                        className="flex h-[42px] w-full items-center truncate rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] px-3.5 font-mono text-xs text-fg-dim sm:w-2/5"
                      >
                        <span className="truncate">{v.envVariable}</span>
                      </div>
                      <div className="flex w-full gap-2 sm:w-3/5">
                        <div
                          dir="ltr"
                          title={currentValue}
                          className={`${fieldClass} flex min-w-0 flex-1 items-center truncate`}
                        >
                          <span className="truncate">{currentValue || '-'}</span>
                        </div>
                        {v.isEditable && canUpdateVar && (
                          <button
                            type="button"
                            disabled={actionsDisabled || editingKey !== null}
                            title={tCommon('edit')}
                            onClick={() => startEdit(v.envVariable, currentValue)}
                            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-foreground/[0.08] bg-foreground/[0.02] text-fg-dim transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-40"
                          >
                            <Edit2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {v.description && <p className="mt-1.5 text-[11px] leading-relaxed text-fg-dim">{v.description}</p>}
                  <p className="mt-0.5 font-mono text-[10px] text-fg-subtle">{t('startup.rules')}: {v.rules}</p>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
