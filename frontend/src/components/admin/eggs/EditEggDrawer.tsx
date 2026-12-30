'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Egg, Trash, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Drawer } from '@/components/ui/Drawer';
import { DeleteDrawer } from '@/components/ui/DeleteDrawer';
import { SafeImage } from '@/components/ui/SafeImage';
import { useToast } from '@/components/ui/ToastProvider';
import { resolveCdnUrl } from '@/utils/cdn';
import { useAdminEggMutation } from '@/hooks/admin/eggs/useAdminEggMutation';
import { EditEggDrawerSkeleton } from './EditEggDrawerSkeleton';
import { EggFormBasicSection } from './EggFormBasicSection';
import { EggFormPanelSection } from './EggFormPanelSection';
import { EggFormPermissionsSection } from './EggFormPermissionsSection';
import type { EggCategory } from './types';

interface EditEggDrawerProps {
  isOpen?: boolean;
  eggId: string;
  onClose: () => void;
  onUpdate: () => void;
  preloadedCategories?: EggCategory[];
}

export function EditEggDrawer({
  isOpen = true,
  eggId,
  onClose,
  onUpdate,
  preloadedCategories,
}: EditEggDrawerProps) {
  const t = useTranslations('admin.eggs');
  const tCommon = useTranslations('Common');
  const tErrorBackend = useTranslations('BackendErrors');
  const { showSuccess, showError } = useToast();
  const [isDeleteDrawerOpen, setIsDeleteDrawerOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingIconFile, setPendingIconFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setPendingIconFile(null);
      setIconPreview(null);
    }
  }
  const iconPreviewRef = useRef<string | null>(null);
  useEffect(() => {
    iconPreviewRef.current = iconPreview;
  }, [iconPreview]);

  useEffect(() => {
    return () => {
      if (iconPreviewRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(iconPreviewRef.current);
      }
    };
  }, []);

  const {
    form,
    setForm,
    env,
    setEnv,
    loadingEgg,
    submitting,
    uploadingIcon,
    plans,
    loadingPlans,
    serversCount,
    updateEgg,
    deleteEgg,
  } = useAdminEggMutation(eggId, { enabled: isOpen });

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    try {
      await updateEgg(eggId, pendingIconFile);
      showSuccess(t('success.updated'));
      onUpdate();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERR_EGG_VALIDATION_FAILED';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('failed')));
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteEgg(eggId);
      showSuccess(t('success.deleted'));
      onUpdate();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'ERR_EGG_NOT_FOUND';
      showError(tErrorBackend.has(msg) ? tErrorBackend(msg) : (msg || tCommon('failed')));
    } finally {
      setDeleting(false);
    }
  };

  const isFormValid =
    form.name.trim() !== '' &&
    form.category.trim() !== '' &&
    Boolean(form.pterodactylEggId) &&
    Boolean(form.pterodactylNestId) &&
    (Boolean(pendingIconFile) || (Boolean(form.icon) && form.icon !== 'pending'));

  return (
    <>
      <Drawer
        isOpen={isOpen}
        onClose={onClose}
        title={loadingEgg ? t('editEggTitle') : form.name || t('editEggTitle')}
        subtitle={eggId ? t('eggIdSubtitle', { id: eggId }) : t('updateConfigSubtitle')}
        footer={
          !loadingEgg ? (
            <div className="flex w-full flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => (!serversCount || serversCount === 0) && setIsDeleteDrawerOpen(true)}
                disabled={serversCount > 0 || submitting || deleting}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg border border-red-500/20 bg-red-500/10 px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-red-500 transition-colors hover:bg-red-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                title={serversCount > 0 ? t('cannotDeleteEggInUse') : ''}
              >
                <Trash size={14} className="shrink-0" />
                {t('deleteEgg')}
              </button>
              <button
                type="button"
                onClick={handleUpdate}
                disabled={submitting || deleting || !isFormValid}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap rounded-lg bg-[#FF5722] px-3.5 py-2 text-xs sm:px-4 sm:text-sm font-medium text-white transition-colors hover:bg-[#ff6939] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin shrink-0" /> {t('saving')}
                  </>
                ) : (
                  t('saveChanges')
                )}
              </button>
            </div>
          ) : (
            <div className="flex w-full items-center justify-end gap-2">
              <div className="h-[34px] sm:h-[38px] w-[96px] rounded-lg bg-red-500/5 border border-red-500/10 animate-pulse" />
              <div className="h-[34px] sm:h-[38px] w-[112px] rounded-lg bg-[#FF5722]/20 animate-pulse" />
            </div>
          )
        }
      >
        <div className="flex flex-col h-full overflow-hidden">
          {loadingEgg ? (
            <EditEggDrawerSkeleton />
          ) : (
            <div className="flex-1 overflow-y-auto px-1 pb-6 space-y-8">
              <EggFormBasicSection
                form={form}
                setForm={setForm}
                pendingIconFile={pendingIconFile}
                setPendingIconFile={setPendingIconFile}
                iconPreview={iconPreview}
                setIconPreview={setIconPreview}
                uploadingIcon={uploadingIcon}
                preloadedCategories={preloadedCategories}
              />

              <EggFormPanelSection
                form={form}
                setForm={setForm}
                env={env}
                setEnv={setEnv}
              />

              <EggFormPermissionsSection
                form={form}
                setForm={setForm}
                plans={plans}
                loadingPlans={loadingPlans}
              />
            </div>
          )}
        </div>
      </Drawer>

      <DeleteDrawer
        isOpen={isDeleteDrawerOpen}
        onClose={() => setIsDeleteDrawerOpen(false)}
        onConfirm={handleDelete}
        entityType={t('deleteEgg')}
        entityName={form.name || ''}
        entitySubText={`${t('nestId')}: ${form.pterodactylNestId} · ${t('eggId')}: ${form.pterodactylEggId}`}
        icon={
          form.icon && form.icon !== 'pending' ? (
            <SafeImage
              src={resolveCdnUrl(form.icon)}
              alt={form.name}
              className="w-6 h-6 object-contain rounded"
              fallback={<Egg size={24} />}
            />
          ) : (
            <Egg size={24} />
          )
        }
        warningPoints={[
          t('deleteWarning1'),
          t('deleteWarning2'),
          t('deleteWarning3'),
        ]}
      />
    </>
  );
}
